// Minimal video-only WebM. One timecode per cluster, 1 ms ticks, VP8 or VP9.
// Blob parts keep the compressed frames separate until download.
const bytes=(...v)=>new Uint8Array(v);
function uint(value,n=Math.max(1,Math.ceil(Math.log2(value+1)/8))){
  const b=new Uint8Array(n);
  for(let i=n-1;i>=0;i--){b[i]=value%256;value=Math.floor(value/256);}
  return b;
}
function element(id,...parts){
  const body=new Blob(parts);
  const length=Math.max(1,Math.ceil(Math.log2(body.size+2)/7));
  const size=uint(body.size,length);
  size[0]|=128>>(length-1);
  return new Blob([uint(id),size,body]);
}
const field=(id,value)=>element(id,uint(value));
export function webm(config,frames,duration){
  const header=element(0x1a45dfa3,field(0x4286,1),field(0x42f7,1),field(0x42f2,4),field(0x42f3,8),
    element(0x4282,'webm'),field(0x4287,4),field(0x4285,2));
  const clock=new DataView(new ArrayBuffer(8));
  clock.setFloat64(0,duration*1000);
  const info=element(0x1549a966,field(0x2ad7b1,1000000),element(0x4489,clock),element(0x4d80,'Florarium'),element(0x5741,'Florarium'));
  const video=element(0xe0,field(0xb0,config.width),field(0xba,config.height));
  const tracks=element(0x1654ae6b,element(0xae,field(0xd7,1),field(0x73c5,1),field(0x83,1),
    element(0x86,config.codec==='vp8'?'V_VP8':'V_VP9'),field(0x23e383,Math.round(1e9/config.framerate)),video));
  const clusters=[],cues=[];
  let offset=info.size+tracks.size,start=0,blocks=[];
  function flush(){
    if(!blocks.length)return;
    const cluster=element(0x1f43b675,field(0xe7,start),...blocks);
    clusters.push(cluster);
    cues.push(element(0xbb,field(0xb3,start),element(0xb7,field(0xf7,1),field(0xf1,offset))));
    offset+=cluster.size;blocks=[];
  }
  for(const frame of frames){
    const t=Math.round(frame.timestamp/1000);
    if(frame.key){flush();start=t;}
    blocks.push(element(0xa3,bytes(129,(t-start)>>8,t-start,frame.key?128:0),frame.data));
  }
  flush();
  return new Blob([header,element(0x18538067,info,tracks,...clusters,element(0x1c53bb6b,...cues))],{type:'video/webm'});
}
