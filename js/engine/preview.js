import { climate, travel, tick } from '../cinema/environment.js';
import { composite } from '../cinema/composite.js';
import { createWorld,guests,update } from '../life/ecosystem.js';
import { spawn } from '../life/flight.js';
import { createWebGPU } from './webgpu.js';
import { createRenderer } from './renderer.js';
import { gardenCamera } from './garden-pass.js';

// Shared by the two modal views. The live studio owns a different context,
// worker and animation clock. No readback from its onscreen canvas is needed.
let shared;

function getSurface() {
  if (!shared) {
    const canvas = document.createElement('canvas');
    const renderer = createRenderer(canvas, true);
    // Bound multisampled colour and depth memory on smaller devices.
    if (navigator.deviceMemory <= 4 || matchMedia('(pointer: coarse)').matches) {
      renderer.tileLimit = Math.min(renderer.tileLimit, 1350);
    }
    shared = { canvas, renderer };
    // A lost context invalidates every buffer. Reopening should always start
    // with a working context, even if the browser never restores this one.
    canvas.addEventListener('webglcontextlost', () => {
      if (shared?.canvas === canvas) shared = null;
    });
  }
  return shared;
}

export function previewScene(source, ready, fail) {
  const assets = new Map();
  const world=createWorld();
  if(source.flight){
    world.elapsed=source.flight.elapsed;
    world.time=source.flight.time;
    world.agents=source.flight.agents.map(a=>({
      ...spawn(a.id,a.seed),...a,
      target:a.targetIndex<0?null:{key:source.items[a.targetIndex].matrix,j:a.site},
      donor:source.items[a.donorIndex]?.matrix,last:source.items[a.lastIndex]?.matrix
    }));
  }
  const owners = source.items ?? [source, source.transition].filter(Boolean);
  const queue = [...new Set(owners.map(item => item.flower.id))];
  const worker = new Worker(new URL('../generate-worker.js', import.meta.url), { type: 'module' });
  let closed = false, engine, surface;
  const gpu = source.gpu;
  const staging = gpu && document.createElement('canvas');

  function close() {
    closed = true;
    worker.terminate();
    for (const scene of assets.values()) engine.dispose(scene);
    assets.clear();
    engine?.life.clear();
    engine?.simulation.clear();
    if (gpu || source.recording) engine?.destroy();
    if (surface) surface.width = surface.height = 1;
  }

  function next() {
    const id = queue.shift();
    if (id) worker.postMessage(source.items ? { garden: id } : id);
    else {
      worker.terminate();
      for (const item of owners) item.scene = assets.get(item.flower.id);
      if (source.simulation && engine) engine.simulation.copyFrom(source.simulation);
      ready();
    }
  }

  worker.onerror = () => {
    if (!closed) fail('Could not load the procedural model.');
    worker.terminate();
  };
  worker.onmessage = ({ data: { id, geometry } }) => {
    if (closed) return;
    try {
      if (!engine && gpu) {
        surface = staging;
        engine = createWebGPU(surface, gpu, true);
        if (navigator.deviceMemory <= 4 || matchMedia('(pointer: coarse)').matches) engine.tileLimit = 1350;
      }
      if(!engine&&source.recording){
        surface=document.createElement('canvas');
        engine=createRenderer(surface,true);
      }
      if (!engine) ({ renderer: engine, canvas: surface } = getSurface());
      if (geometry) {
        assets.set(id, engine.upload(geometry));
        engine.check();
      }
      next();
    } catch (error) {
      worker.terminate();
      fail(error.message);
    }
  };

  function resize(canvas, width, height) {
    // Shrink first. Swapping long portrait and landscape axes must not
    // transiently allocate an enormous square backing store.
    if (canvas.width > width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (canvas.width !== width) canvas.width = width;
  }

  async function render(output, width, height, camera) {
    // Publish a complete frame only after all asynchronous tiles arrive.
    const canvas = staging || output;
    resize(canvas, width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx || ctx.isContextLost?.()) throw new Error('Image allocation failed. Choose a smaller resolution.');
    ctx.clearRect(0, 0, width, height);
    engine.environment=source.environment;
    const path=travel(source.environment,source.extras?.find(p=>p.fore!=null));
    const {x,y,brightness,density}=camera;
    const yaw=camera.yaw+path.yaw,pitch=camera.pitch+path.pitch,zoom=camera.zoom*path.zoom;
    const adjust = settings => ({ ...settings, zoom: settings.zoom * zoom, density: density ?? settings.density });
    let draw;
    if (source.items) {
      const view = gardenCamera(width / height, source.yaw + yaw, source.pitch + pitch, source.zoom * zoom);
      Object.assign(view, { height, density, extras:source.extras });
      draw = () => engine.drawGarden(source.items, view, source.time);
    } else {
      const target = source.transition;
      const transition = target && { ...target, settings: adjust(target.settings) };
      const settings = adjust(source.settings);
      draw = () => engine.draw(source.scene, source.flower.view, source.time, source.x,
        source.y + pitch / 0.16, settings, source.orbit + yaw, transition, canvas);
    }

    // All tiles share one projection, clock and point scale. The overlap keeps
    // large points whose centres would otherwise be clipped at a tile edge.
    const limit = engine.tileLimit;
    if (limit < 256) throw new Error('This device cannot allocate a preview surface.');
    const w = Math.min(width, limit), h = Math.min(height, limit);
    const padX = width > w ? 80 : 0, padY = height > h ? 80 : 0;
    const stepX = w - 2 * padX, stepY = h - 2 * padY;
    for (let top = 0; top < height; top += stepY) {
      for (let left = 0; left < width; left += stepX) {
        engine.startTile(w, h, width, height, left - padX - x * width, top - padY - y * height, brightness);
        draw();
        const sw = Math.min(stepX, width - left), sh = Math.min(stepY, height - top);
        // drawImage resolves multisampling and uses top-left coordinates for both canvases.
        if (gpu) {
          await engine.copyTile(ctx, padX, padY, sw, sh, left, top);
          if (closed) return null;
        } else ctx.drawImage(surface, padX, padY, sw, sh, left, top, sw, sh);
      }
    }
    engine.check();
    composite(ctx,source.environment,source.sky!==false);
    if (!gpu) return ctx;
    resize(output, width, height);
    const visible = output.getContext('2d');
    visible.globalCompositeOperation = 'copy';
    visible.drawImage(canvas, 0, 0);
    visible.globalCompositeOperation = 'source-over';
    return visible;
  }

  function visiting(){
    return source.ecosystem && !source.ecosystem.enabled && source.environment?.enabled && source.environment.visitors;
  }
  function advance(dt) {
    if(!engine)return;
    const eco=source.ecosystem;
    tick(source.environment,dt,eco?.enabled?(eco.paused?0:eco.speed):1);
    const config=climate(source.environment,source.physics??engine.simulation.config);
    const simulate=(items,shed=1)=>engine.simulation.advance(dt,config&&shed!==1?{...config,petals:config.petals*shed}:config,
      items,source.time,null,0,source.transition?.progress);
    if(eco?.enabled){
      const plants=source.items.map(p=>({...p,bloom:p.baseBloom??p.bloom}));
      source.items=update(world,eco,plants,dt,engine,source.time,simulate);
      source.extras=world.extras;
    }else {
      simulate(source.items??[{scene:source.scene,flower:source.flower,...source.settings}]);
      if(visiting()){
        update(world,guests,source.items,dt,engine,source.time,()=>{});
        source.extras=world.extras;
      }else if(eco)source.extras=[];
    }
  }
  return {render,close,advance,get simulation(){return engine?.simulation;},
    snapshot(){
      if(!source.ecosystem?.enabled&&!visiting())return;
      const index=key=>source.items.findIndex(i=>i.matrix===key);
      const agents=world.agents.map(({rand,rnd,target,last,donor,...a})=>({...a,
        targetIndex:index(target?.key),site:target?.j,lastIndex:index(last),donorIndex:index(donor)}));
      return {agents,elapsed:world.elapsed,time:world.time};
    }};
}

export function defaultCamera() {
  return { yaw: 0, pitch: 0, x: 0, y: 0, zoom: 1, brightness: 1 };
}
