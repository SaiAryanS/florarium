import { webm } from './webm.js';
import { previewScene } from '../engine/preview.js';
import { finish } from '../engine/finish.js';
import { configuration } from '../life/ecosystem.js';
import { smooth } from '../engine/math.js';

const limit=192*1024*1024;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function formats(){
  const result=[];
  if(window.VideoEncoder?.isConfigSupported&&window.VideoFrame)result.push(['offline','WebM · frame by frame']);
  if(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream){
    for(const [type,title] of [['video/mp4;codecs=avc1.42001f','MP4 · real time'],['video/webm;codecs=vp8','WebM · real time']]){
      if(MediaRecorder.isTypeSupported(type))result.push([type,title]);
    }
  }
  return result;
}
function check(signal){
  signal.throwIfAborted();
  if(document.hidden)throw Error('Recording interrupted. Keep this tab visible during export.');
}
async function offline(canvas,options,draw,progress,signal){
  const {fps,seconds,bitrate}=options;
  const count=fps*seconds,frames=[];
  let error,config,bytes=0;
  for(const codec of ['vp09.00.51.08','vp8']){
    const settings={codec,width:canvas.width,height:canvas.height,framerate:fps,bitrate,latencyMode:'quality'};
    if((await VideoEncoder.isConfigSupported(settings)).supported){config=settings;break;}
  }
  if(!config)throw Error('No WebM encoder for this size. Choose a smaller preset or a real-time format.');
  const encoder=new VideoEncoder({error:e=>{error=e;},output:chunk=>{
    bytes+=chunk.byteLength;
    if(bytes>limit){error=Error('Recording exceeds 192 MiB. Reduce duration or quality.');return;}
    const data=new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    frames.push({data,key:chunk.type==='key',timestamp:chunk.timestamp});
  }});
  try{
    encoder.configure(config);
    for(let i=0;i<count;i++){
      check(signal);
      if(error)throw error;
      await draw(i/fps);
      check(signal);
      const timestamp=Math.round(i*1e6/fps);
      const frame=new VideoFrame(canvas,{timestamp,duration:Math.round((i+1)*1e6/fps)-timestamp});
      try{encoder.encode(frame,{keyFrame:i%(fps*2)===0});}finally{frame.close();}
      while(encoder.encodeQueueSize>4&&!error){check(signal);await wait(4);}
      if(i%3===0)await wait(0);
      progress((i+1)/count);
    }
    await encoder.flush();
    if(error)throw error;
    if(frames.length!==count)throw Error('The encoder dropped frames. Try a lower resolution.');
    return webm(config,frames,seconds);
  }finally{if(encoder.state!=='closed')encoder.close();}
}
async function realtime(canvas,options,draw,progress,signal){
  const {fps,seconds,bitrate,type}=options;
  await draw(0);
  const stream=canvas.captureStream(fps),chunks=[];
  let recorder,error,size=0;
  try{
    recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:bitrate});
    const stopped=new Promise(resolve=>recorder.onstop=resolve);
    recorder.onerror=e=>{error=e.error??Error('MediaRecorder failed');};
    recorder.ondataavailable=e=>{
      size+=e.data.size;
      if(size>limit)error=Error('Recording is too large. Try a shorter clip.');
      else if(e.data.size)chunks.push(e.data);
    };
    recorder.start(500);
    const start=performance.now();
    for(let i=0;i<fps*seconds;i++){
      check(signal);
      if(error)throw error;
      if(i)await draw(i/fps);
      progress((i+1)/(fps*seconds));
      await wait(Math.max(0,start+1000*(i+1)/fps-performance.now()));
      i=Math.max(i,Math.floor((performance.now()-start)*fps/1000)-1);
    }
    if(recorder.state!=='inactive')recorder.stop();
    await stopped;
    if(error)throw error;
    const mime=(chunks[0]?.type||recorder.mimeType).split(';')[0];
    if(!chunks.length||!['video/webm','video/mp4'].includes(mime))throw Error('Browser produced no playable video.');
    return new Blob(chunks,{type:mime});
  }finally{
    if(recorder?.state==='recording')recorder.stop();
    stream.getTracks().forEach(t=>t.stop());
  }
}

// Regenerate assets once for the recording surface. No advancing, seeking
// or replacing the user's preview, flight agents, particle pool or camera.
function copySource(s,scene){
  const {gpu,items,flower,settings,environment,ecosystem,physics,extras,time,x,y,yaw,pitch,zoom,orbit,transition,replaying,sky}=s;
  const copy=structuredClone({items:items?.map(({scene,...plant})=>plant),flower,settings,environment,ecosystem,
    physics,extras,time,x,y,yaw,pitch,zoom,orbit,replaying,sky,flight:scene.snapshot(),
    transition:transition&&{flower:transition.flower,view:transition.view,settings:transition.settings,progress:transition.progress}});
  return {...copy,gpu,recording:true,simulation:scene.simulation};
}
export async function record(source,preview,view,finishOptions,o,progress,signal){
  const {width,height,fps,seconds,quality}=o;
  if(![24,30,60].includes(fps)||![.5,1,2].includes(o.speed)||![.07,.15,.26].includes(quality))throw Error('Invalid video settings.');
  if(!Number.isInteger(seconds)||seconds<1||seconds>60)throw Error('Choose 1–60 whole seconds.');
  if(!(width>=64&&height>=64)||width%2||height%2||width*height>8294400||Math.max(width,height)>4096)
    throw Error('Use even video dimensions up to 4096 per side and 8.3 megapixels.');
  o.bitrate=Math.round(Math.max(500000,Math.min(54000000,width*height*fps*quality)));
  if(o.bitrate*seconds/8>limit*.9)throw Error('Estimated file exceeds the recording budget. Lower quality or duration.');
  const s=copySource(source,preview);
  if(o.grow){
    if(!s.items)throw Error('For a growth sequence, add a plant to Garden Studio first.');
    s.ecosystem=configuration({...s.ecosystem,enabled:true,sync:true,growth:false,paused:false,loop:false,roots:true});
  }
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  let scene,previous=0,first;
  try{
    await new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      scene=previewScene(s,resolve,msg=>reject(Error(msg)));
    });
    const initialPhase=s.environment.phase;
    async function draw(t){
      const dt=(t-previous)*o.speed;
      previous=t;
      const k=t/o.seconds;
      if(o.grow)for(const item of s.items)item.age=Math.min(1,k*1.08*o.speed);
      const steps=Math.max(1,Math.ceil(dt*30));
      for(let j=0;j<steps;j++){
        const h=dt/steps,elapsed=h*(s.settings?.speed??1);
        s.time+=elapsed;
        if(s.settings?.auto)s.orbit+=elapsed*.16;
        if(s.replaying&&s.settings)s.settings.bloom=Math.min(1,s.settings.bloom+elapsed/6.5);
        if(s.transition){
          s.transition.progress+=h/2.65;
          if(s.transition.progress>=1)Object.assign(s,s.transition,{transition:null});
        }
        if(h||o.grow)scene.advance(h);
      }
      if(o.loop)s.environment.phase=initialPhase+36*k;
      const ctx=await scene.render(canvas,width,height,view);
      finish(ctx,finishOptions);
      if(o.loop){
        if(!first){first=document.createElement('canvas');first.width=width;first.height=height;first.getContext('2d').drawImage(canvas,0,0);}
        if(k>.86){
          ctx.save();ctx.globalAlpha=smooth(.86,1-1/(fps*o.seconds),k);
          ctx.drawImage(first,0,0);ctx.restore();
        }
      }
    }
    const blob=await (o.type==='offline'?offline:realtime)(canvas,o,draw,progress,signal);
    check(signal);
    return blob;
  }finally{
    scene?.close();canvas.width=1;if(first)first.width=1;
  }
}
