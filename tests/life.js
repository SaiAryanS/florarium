import { createRenderer } from '../js/engine/renderer.js';
import { createWebGPU, requestGPU } from '../js/engine/webgpu.js';
import { gardenCamera, updateModel } from '../js/engine/garden-pass.js';
import { defaultCamera, previewScene } from '../js/engine/preview.js';
import { configuration as physics } from '../js/physics/settings.js';
import { composition } from '../js/compositions.js';
import { configuration, presets, preset, update, createWorld } from '../js/life/ecosystem.js';
import { butterflies } from '../js/life/butterflies.js';
import { finish } from '../js/engine/finish.js';

import { presets as skies, preset as sky, tick, climate } from '../js/cinema/environment.js';
import { composite } from '../js/cinema/composite.js';
const cinema=location.search==='?cinema';
const log=s=>document.querySelector('pre').textContent+=s+'\n';
const check=(v,msg)=>{if(!v)throw Error(msg);};
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function test(gpu){
  const canvas=document.createElement('canvas');
  canvas.style.width=1280/Math.min(2,devicePixelRatio)+'px';
  canvas.style.height=720/Math.min(2,devicePixelRatio)+'px';
  document.querySelector('div').replaceChildren(canvas);
  const engine=gpu?createWebGPU(canvas,gpu):createRenderer(canvas);
  const gl=gpu?null:canvas.getContext('webgl');
  const camera=gardenCamera(1280/720,.12,-.1,1);
  const worker=new Worker(new URL('../js/generate-worker.js',import.meta.url),{type:'module'});
  function receive(){
    return new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=()=>reject(Error('Generator failed'));
    });
  }
  const {catalog}=await receive();
  const scenes=new Map();
  const drain=async()=>{
    if(gpu)await engine.idle();
    else{
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      check(gl.getError()===gl.NO_ERROR,'GL error');
    }
  };
  const p=physics({enabled:true,quality:'High',petals:3});
  let world,c,plants,items,time,e;
  const layer=document.createElement('canvas');
  layer.width=1280;layer.height=720;
  const ctx=layer.getContext('2d');
  function begin(data){
    const state=composition(data,catalog);
    c=state.ecosystem;
    world=createWorld();time=0;
    plants=state.items.map(x=>{
      const plant={...x,flower:catalog.find(f=>f.id===x.id),matrix:new Float32Array(16),scene:scenes.get(x.id)};
      updateModel(plant);return plant;
    });
    engine.simulation.clear();
  }
  function draw(){
    time+=1/60;
    if(cinema){engine.environment=e;tick(e,1/60);}
    items=update(world,c,plants,1/60,engine,time,list=>engine.simulation.advance(1/60,climate(e,p),list,time,null,1280*720));
    camera.extras=world.extras;
    engine.drawGarden(items,camera,time);
    if(e){
      ctx.globalCompositeOperation='copy';ctx.drawImage(canvas,0,0);
      ctx.globalCompositeOperation='source-over';composite(ctx,e);
    }
  }
  try{
    log(engine.name+' '+canvas.width+' × '+canvas.height);
    for(const f of catalog){
      worker.postMessage({garden:f.id});
      const {geometry}=await receive();
      check(geometry.organs.sites.length,f.id+' sites missing');
      scenes.set(f.id,engine.upload(geometry));
      begin({items:[{id:f.id}],ecosystem:{enabled:true,roots:true}});
      for(const age of [0,.26,.51,.78,.92,1]){plants[0].age=age;draw();}
      await drain();
    }
    for(const name in presets){begin(preset(name));draw();await drain();}
    log('PASS growth × 11 and presets × 6');
    if(cinema){
      for(const name in skies){e=sky(name);draw();await drain();}
      e={...sky('Monsoon Garden'),quality:'High',emission:.5,fireflies:28,cycle:true};
      log('PASS environments × 8, timed rain + mist + emission + fireflies');
    }
    for(const [count,n] of [[5,5],[5,20],[5,50],[10,20]]){
      if(!gpu&&n>24)continue;
      const flock=Array.from({length:n},(_,i)=>butterflies[i%5].id);
      const ids=['lily','rose','lotus','sunflower','phalaenopsis'];
      begin({ecosystem:{enabled:true,growth:true,flock},items:Array.from({length:count},(_,i)=>({
        id:ids[i%5],age:i%2?.62:1,growing:i%2===1,scale:.61,x:1.82*(i%5-2),y:-Math.floor(i/5)*1.21,
      }))});
      for(let i=0;i<20;i++){await frame();draw();}
      await drain();await frame();
      const start=performance.now();
      for(let i=0;i<100;i++){draw();await frame();}
      await drain();
      const ms=(performance.now()-start)/100;
      check(world.agents.length===n,'Incorrect population');
      log([count,n,(1000/ms).toFixed(1),ms.toFixed(2),engine.stats.calls].join(' | '));
    }
    const source={environment:e,items:items.map(item=>({...item})),extras:world.extras,yaw:.12,pitch:-.1,zoom:1,time,gpu,simulation:engine.simulation};
    const scene=await new Promise((resolve,reject)=>{const preview=previewScene(source,()=>resolve(preview),reject);});
    const output=document.createElement('canvas'),times=[];
    for(let i=0;i<4;i++){
      const start=performance.now();
      const ctx=await scene.render(output,3840,2160,defaultCamera());
      finish(ctx,{background:'black'});
      const blob=await new Promise(resolve=>output.toBlob(resolve));
      check(blob?.size>20000,'Empty export');
      if(i)times.push(performance.now()-start);
    }
    log('4K PNG '+times.sort((a,b)=>a-b)[1].toFixed(1)+' ms');
    scene.close();
  }finally{
    worker.terminate();
    engine.life.clear();
    for(const scene of scenes.values())engine.dispose(scene);
    engine.destroy();
    check(!engine.stats.buffers,'Buffers remain after disposal');
  }
}
const button=document.querySelector('button');
button.onclick=async()=>{
  button.disabled=true;
  document.querySelector('pre').textContent='';
  let gpu,err;
  try{
    await test(null);
    gpu=await requestGPU(e=>{err=e;log(e);});
    await test(gpu);
    check(!err,err);
    log('Complete');
  }catch(e){log('FAIL '+e.stack);}
  finally{gpu?.stop();button.disabled=false;}
};
if(cinema||location.search==='?run')button.click();
