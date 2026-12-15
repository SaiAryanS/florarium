import { composition, bouquets } from '../compositions.js';
import { preset as living } from '../life/ecosystem.js';
import { preset, environment } from './environment.js';
import { updateModel } from '../engine/garden-pass.js';
import { previewScene, defaultCamera } from '../engine/preview.js';
import { smooth } from '../engine/math.js';

const programme=[
  ['Porcelain · Moth orchid','phalaenopsis',null],
  ['Unfurling · Red spider lily','spider-lily',null],
  ['Crimson bouquet','Crimson dusk',null],
  ['Butterfly sanctuary','Butterfly Sanctuary','Morning Meadow'],
  ['Sakura twilight','Cherry Blossom Drift','Sakura Twilight'],
  ['Golden hour','Golden Meadow','Golden Hour'],
  ['Midnight sanctuary','Orchid Haven','Midnight Sanctuary'],
  ['Monsoon garden','Orchid trio','Monsoon Garden']
];
export function openTour(source,done,catalog){
  const dialog=document.getElementById('tour');
  const get=id=>document.getElementById('tour-'+id);
  const canvas=get('canvas'),menu=get('menu'),status=get('status');
  let index=0,scene,model,state,raf,last,time=0,ready,busy,open,dirty,closed=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wasFull=!!document.fullscreenElement;
  let playing=!reduced,quality=1;
  menu.replaceChildren(...programme.map(([name],i)=>new Option(name,i)));
  function request(){
    if(!ready||closed||document.hidden)return;
    if(busy){dirty=true;return;}
    if(!raf)raf=requestAnimationFrame(draw);
  }
  function fail(message){
    if(closed)return;
    ready=false;status.hidden=false;status.textContent=message+' · Try the next scene.';
  }
  function show(i){
    index=(i+programme.length)%programme.length;
    menu.selectedIndex=index;
    ready=false;last=0;time=0;scene?.close();
    const [name,key,look]=programme[index];
    status.textContent='Preparing '+name+'…';status.hidden=false;
    get('edit').disabled=true;
    canvas.style.opacity=0;
    const env=look?preset(look):environment();
    const raw=catalog.some(f=>f.id===key)?{id:key}:bouquets[key]?{items:bouquets[key]}:living(key);
    state=composition({...raw,environment:env},catalog);
    if(look&&state.physics.enabled){
      state.physics.wind=env.wind;
      if(index===6)state.physics.pollen=48;
    }
    model={time:0,gpu:source.gpu,environment:env,physics:state.physics};
    if(state.items){
      model.items=state.items.map(p=>{
        const item={...p,flower:catalog.find(f=>f.id===p.id),matrix:new Float32Array(16)};
        updateModel(item);return item;
      });
      Object.assign(model,{ecosystem:state.ecosystem,zoom:.96,yaw:0,pitch:0});
    }else Object.assign(model,{flower:catalog.find(f=>f.id===key),settings:state.settings,x:0,y:0,orbit:0});
    scene=previewScene(model,()=>{
      ready=true;
      for(let k=0;k<30;k++){model.time+=.05;scene.advance(.05);}
      request();
    },fail);
  }
  async function draw(now){
    raf=0;
    if(!ready||closed)return;
    const dt=last&&playing?Math.min(.08,(now-last)/1000):0;
    last=now;
    if(playing&&dt>.047)quality=Math.max(.58,quality-.015);
    else if(dt&&dt<.023)quality=Math.min(1,quality+.003);
    time+=dt;
    if(time>=13){show(index+1);return;}
    if(index===1)model.settings.bloom=reduced&&!playing?1:smooth(.2,8,time);
    model.time+=dt;
    scene.advance(dt);
    const active=scene;
    const camera=defaultCamera();
    if(!reduced){
      const k=time/13;
      // A short arc per shot. Fade before loading the next procedural asset.
      camera.yaw=.28*Math.sin(3*k-1.5);
      camera.pitch=.056*Math.cos(k*4);
      camera.zoom=index===1?1.06-.13*smooth(0,1,k):.96+.06*k;
    }
    const w=dialog.clientWidth,h=dialog.clientHeight;
    const ratio=Math.min(devicePixelRatio,(navigator.hardwareConcurrency<=4?1060:1680)/Math.max(w,h))*quality;
    const scale=Math.round(ratio*10)/10||.1;
    busy=true;
    try{
      await active.render(canvas,Math.round(w*scale),Math.round(h*scale),camera);
      if(closed||active!==scene)return;
      canvas.style.opacity=playing&&!reduced?1-smooth(12,13,time):1;
      status.hidden=true;get('edit').disabled=false;
    }catch(error){if(active===scene)fail(error.message);}
    finally{busy=false;if(playing||dirty){dirty=false;request();}}
  }
  function toggle(){
    playing=!playing;last=0;get('play').textContent=playing?'Pause':'Play';request();
  }
  get('play').textContent=playing?'Pause':'Play';
  get('play').onclick=toggle;
  get('prev').onclick=()=>show(index-1);
  get('next').onclick=()=>show(index+1);
  menu.onchange=()=>show(menu.selectedIndex);
  get('edit').onclick=()=>{open=state;dialog.close();};
  get('exit').onclick=()=>dialog.close();
  get('hide').onclick=()=>dialog.classList.add('quiet');
  canvas.onclick=()=>dialog.classList.remove('quiet');
  get('full').hidden=!document.fullscreenEnabled;
  get('full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{status.hidden=false;status.textContent='Fullscreen unavailable in this browser.';}
  };
  dialog.onkeydown=e=>{
    if(e.target===menu)return;
    if(e.key==='ArrowRight')show(index+1);
    if(e.key==='ArrowLeft')show(index-1);
    if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle();}
  };
  dialog.oncancel=e=>{
    if(dialog.classList.contains('quiet')){e.preventDefault();dialog.classList.remove('quiet');}
  };
  const resize=new ResizeObserver(request);
  resize.observe(dialog);
  document.addEventListener('visibilitychange',request);
  dialog.onclose=()=>{
    closed=true;cancelAnimationFrame(raf);resize.disconnect();
    document.removeEventListener('visibilitychange',request);
    scene?.close();canvas.width=1;dialog.classList.remove('quiet');
    if(!wasFull&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    done();if(open)source.openScene(open);
  };
  dialog.showModal();show(0);
}

export function welcome(launch){
  const get=id=>document.getElementById(id),box=get('welcome'),help=get('guide');
  try{box.hidden=!!localStorage.getItem('florarium.welcome')||!!location.hash;}catch{}
  get('later').onclick=()=>box.hidden=true;
  get('dismiss-intro').onclick=()=>{
    box.hidden=true;
    try{localStorage.setItem('florarium.welcome','off');}catch{}
  };
  get('try-tour').onclick=get('showcase').onclick=get('help-tour').onclick=()=>{
    box.hidden=true;help.close();launch();
  };
  get('guide-open').onclick=get('intro-help').onclick=()=>{box.hidden=true;help.showModal();};
  get('guide-close').onclick=()=>help.close();
  document.querySelector('main').addEventListener('pointerdown',e=>{
    if(!box.contains(e.target))box.hidden=true;
  });
  window.addEventListener('keydown',e=>{
    if(e.target instanceof Element&&e.key==='?'&&!document.querySelector('dialog[open]')&&!e.target.matches('input,select')){
      box.hidden=true;help.showModal();
    }
  });
}
