import { createRenderer } from '../js/engine/renderer.js';
import { createWebGPU, requestGPU } from '../js/engine/webgpu.js';
import { gardenCamera, updateModel } from '../js/engine/garden-pass.js';
import { previewScene, defaultCamera } from '../js/engine/preview.js';
import { finish } from '../js/engine/finish.js';
import { configuration, presets, choices } from '../js/physics/settings.js';
import { composition } from '../js/compositions.js';

const result = document.querySelector('#result'), button = document.querySelector('#run');
const log = text => { result.textContent += text+'\n'; };
const check = (ok,msg) => { if (!ok) throw new Error(msg); };
const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
const settings = (name, override={}) =>
  configuration({ ...presets[name], enabled:true, quality:'High', ...override });

// Only this test reads particle storage. The app tracks scheduled lifetimes.
async function readPool(sim,gpu) {
  if (!gpu) return sim.driver.pool.slice();
  const buffer = sim.driver.buffers[1];
  const staging = gpu.device.createBuffer({size:buffer.size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const copy = gpu.device.createCommandEncoder();
  copy.copyBufferToBuffer(buffer,0,staging,0,buffer.size);
  gpu.device.queue.submit([copy.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  const pool = new Float32Array(staging.getMappedRange().slice(0));
  staging.unmap();
  staging.destroy();
  return pool;
}

async function run(gpu) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2,devicePixelRatio);
  canvas.style.cssText = 'width:'+1280/dpr+'px;height:'+720/dpr+'px';
  document.getElementById('stage').replaceChildren(canvas);
  const engine = gpu ? createWebGPU(canvas,gpu) : createRenderer(canvas);
  const gl = gpu ? null : canvas.getContext('webgl');
  const worker = new Worker(new URL('../js/generate-worker.js',import.meta.url),{type:'module'});
  const sim = engine.simulation;
  const receive = () => new Promise((resolve,reject)=>{
    worker.onmessage = e=>resolve(e.data);
    worker.onerror = ()=>reject(new Error('Worker failed'));
  });
  const { catalog } = await receive();
  async function load(flower,garden=false) {
    worker.postMessage(garden ? {garden:flower.id} : flower.id);
    const {geometry} = await receive();
    const {sites, petals} = geometry.organs;
    check(sites.length && sites.every(s=>s.position.every(Number.isFinite)),flower.id+' pollen');
    check(petals.length && petals.every(p=>p.length && p.every(Number.isFinite)),flower.id+' blades');
    return { scene:engine.upload(geometry),flower,bloom:1,zoom:1 };
  }
  async function drain() {
    if (gpu) await engine.idle();
    else {
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
      check(gl.getError()===gl.NO_ERROR,'WebGL error');
    }
  }
  const camera = gardenCamera(canvas.width/canvas.height,.12,-.1,1);
  function draw(items,time) {
    const item = items[0];
    if (item.matrix) engine.drawGarden(items,camera,time);
    else engine.draw(item.scene,item.flower.view,time,0,0,item);
  }
  function advance(items,c,time,pointer,dt=1/60) {
    sim.advance(dt,c,items,time,pointer,canvas.width*canvas.height);
  }
  function gallery(item) {
    const figure = document.createElement('figure'), image = document.createElement('canvas');
    image.width=640;
    image.height=360;
    const ctx = image.getContext('2d');
    ctx.drawImage(canvas,0,0,640,360);
    check(ctx.getImageData(0,0,640,360).data.some((c,i)=>i%4!==3 && c>60),'Blank '+item.flower.id);
    figure.append(image,engine.name+' · '+item.flower.name);
    document.querySelector('section').append(figure);
  }
  async function bench(name,items,config) {
    sim.clear();
    for (let i=0; i<40; i++) advance(items,config,i*.1,null,.1);
    const tick = n=>{
      const time = 4+n/60;
      advance(items,config,time,{x:.3*Math.sin(time*4),y:.22,dx:.5,dy:-.35});
      draw(items,time);
    };
    for (let i=0;i<20;i++) { await frame(); tick(i); }
    await drain();
    await frame();
    const start = performance.now();
    let last=start, peak=0;
    for (let i=20;i<120;i++) {
      check(!document.hidden,'Benchmark hidden');
      tick(i);
      await frame();
      const now = performance.now();
      peak = Math.max(peak,now-last);
      last = now;
    }
    await drain();
    const ms = (performance.now()-start)/100, stats = sim.stats;
    log([name,stats.pollen,stats.petals,(1000/ms).toFixed(2),ms.toFixed(2),peak.toFixed(2)].join(' | '));
  }

  log(sim.stats.backend+' · '+canvas.width+' × '+canvas.height);
  const config = settings('Petal Storm',{petals:4,wind:.48});
  for (const flower of catalog) {
    const item = await load(flower);
    sim.clear();
    for (let i=0;i<34;i++) advance([item],config,i/10,null,.1);
    draw([item],3.4);
    gallery(item);
    check(sim.stats.pollen>0 && sim.stats.petals>0,'Both pools '+flower.id);
    check(sim.motion().every(Number.isFinite) && sim.motion()[0]!==0,'Stem '+flower.id);
    const count = sim.snapshot.stems[0].shed;
    const natural = settings('Spring Breeze',{shedding:'Natural',petals:8});
    advance([item],natural,3.5,null,.1);
    advance([item],natural,3.6,null,.1);
    check(sim.motion()[9]>count && sim.stats.petals>0,'Natural shedding '+flower.id);
    item.bloom=.2;
    advance([item],natural,3.6,null,0);
    check(sim.motion()[9]===0,'Rebloom '+flower.id);
    engine.dispose(item.scene);
  }
  await drain();
  log('PASS 11 species, springs, emitters, decorative and natural shedding, rebloom');
  const lily = await load(catalog[0]);
  const single = [lily];
  const old = composition({version:2,id:'lily',wind:.4,pollen:true},catalog);
  check(!old.physics.enabled && old.settings.wind===.4 && old.settings.pollen,'v2 compatibility');
  check(composition({...old,physics:config},catalog).physics.seed===config.seed,'Seed');
  for (const name of Object.keys(presets)) {
    sim.clear();
    for(let i=0;i<20;i++) advance(single,settings(name),i/10,null,.1);
    check(sim.stats.pollen && sim.stats.pollen+sim.stats.petals<=sim.stats.budget,name);
  }
  const fields = [];
  for (const interaction of choices.interaction) {
    sim.clear();
    const c = settings('Spring Breeze',{interaction,radius:3});
    draw(single,0);
    for (let i=0;i<12;i++) {
      advance(single,c,i/10,{x:.1,y:.2,dx:.42,dy:.3},.1);
      if (!i) draw(single,.1);
    }
    fields.push((await readPool(sim,gpu)).slice(0,3));
  }
  check(new Set(fields.map(v=>v.join())).size===fields.length,'Distinct interactive forces');
  log('PASS legacy settings, seed, six presets and pointer forces');
  sim.clear();
  const auto = settings('Petal Storm',{ quality:'Auto',pollen:480 });
  for(let i=0;i<60;i++) advance(single,auto,i/30,null,1/30);
  check(sim.stats.quality==='Low','Adaptive backoff');
  for(let i=0;i<90;i++) advance(single,auto,i/60);
  check(sim.stats.quality==='Low','Adaptive cooldown');
  for(let i=90;i<300;i++) advance(single,auto,i/60);
  check(sim.stats.quality==='Medium','Adaptive recovery');
  log('PASS adaptive quality with synthetic 30 and 60 Hz frame intervals');

  sim.clear();
  const stress = settings('Petal Storm',{speed:2,wind:1,quality:'Medium',interaction:'Vortex',strength:3});
  const frames = location.search==='?soak' ? 18000 : 1200;
  for (let i=0;i<frames;i++) {
    advance(single,stress,i*.1,{x:.1,y:.2,dx:1,dy:1},.05);
    if (i%100===0) { draw(single,i*.1); await drain(); }
  }
  const pool = await readPool(sim,gpu);
  check(pool.every(Number.isFinite) && sim.snapshot.tick===frames*6,'Fixed step stability');
  check(sim.stats.pollen+sim.stats.petals<=sim.stats.budget,'Budget');
  for (const slot of sim.snapshot.ids.subarray(0,sim.stats.pollen+sim.stats.petals)) {
    const i = slot*20;
    check(Math.hypot(...pool.subarray(i+4,i+7))<3.801,'Velocity bound');
    check(pool[i+3]>=0 && pool[i+3]<=pool[i+7]+.001,'Lifetime');
  }
  log('PASS '+sim.snapshot.tick+' fixed steps, finite storage, velocity and lifetime bounds');
  log('Scene | pollen | petals | FPS | ms/frame | peak RAF gap (ms)');
  await bench('Lily pollen',single,settings('Spring Breeze',{petals:0}));
  await bench('Lily petals',single,settings('Spring Breeze',{petals:3,pollen:0}));
  await bench('Lily storm',single,settings('Petal Storm'));
  await bench('Lily vortex',single,settings('Petal Storm',{interaction:'Vortex',radius:2}));
  await bench('Lily Ultra',single,settings('Petal Storm',{quality:'Ultra',pollen:480,petals:18,maxPetals:96}));
  engine.dispose(lily.scene);
  const assets=[];
  for (const i of [0,2,3,5,8]) assets.push(await load(catalog[i],true));
  const items = Array.from({length:10},(_,i)=>{
    const item = {...assets[i%5], matrix:new Float32Array(16),x:(i%5-2)*1.8,
      y:i<5 ? .5 : -.68,z:i<5 ? -.5 : .25,rx:0,ry:i*7,rz:0,phase:i*.18,scale:.6};
    updateModel(item);
    return item;
  });
  for (const n of [5,10]) await bench(n+' mixed emitters',items.slice(0,n),settings('Wildflower Meadow'));
  const source = {gpu,simulation:sim,items:items.map(({scene,...rest})=>rest),yaw:.12,pitch:-.1,zoom:1,time:6};
  const preview = await new Promise((resolve,reject)=>{
    const p = previewScene(source,()=>resolve(p),reject);
  });
  const output = document.createElement('canvas'), times=[];
  const before = await readPool(sim,gpu);
  let saved;
  for(let i=0;i<4;i++) {
    const t=performance.now();
    const ctx = await preview.render(output,3840,2160,defaultCamera());
    finish(ctx,{background:'black'});
    const blob = await new Promise(resolve=>output.toBlob(resolve,'image/png'));
    check(blob,'PNG encoding');
    if (i) times.push(performance.now()-t);
    if (!i) saved = blob.size;
    check(saved===blob.size,'Frozen frame changed');
  }
  preview.advance(.05);
  await preview.render(output,960,540,defaultCamera());
  preview.close();
  check((await readPool(sim,gpu)).every((v,i)=>v===before[i]),'Live particle mutation during export');
  log('4K garden PNG median · '+times.sort((a,b)=>a-b)[1].toFixed(2)+' ms');
  for (const item of assets) engine.dispose(item.scene);
  engine.destroy();
  worker.terminate();
  check(!sim.stats.bytes && !engine.stats.buffers,'Tracked buffers remain');
  log('PASS frozen export, playback isolation and cleanup');
}

button.onclick = async()=>{
  button.disabled=true;
  result.textContent='';
  document.querySelector('section').replaceChildren();
  let gpu, failure;
  try {
    await run(null);
    gpu = await requestGPU(reason=>{ failure=reason; log('GPU error '+reason); });
    await run(gpu);
    check(!failure,failure);
    log('Complete');
  } catch (error) { log('Stopped · '+error.message); console.error(error); }
  finally { gpu?.stop(); button.disabled=false; }
};
if (['?run','?soak'].includes(location.search)) button.click();
