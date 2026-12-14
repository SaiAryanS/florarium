import { createRenderer } from '../js/engine/renderer.js';
import { createWebGPU, requestGPU } from '../js/engine/webgpu.js';
import { gardenCamera, updateModel } from '../js/engine/garden-pass.js';
import { previewScene } from '../js/engine/preview.js';
import { finish } from '../js/engine/finish.js';

const result = document.getElementById('result'), button = document.getElementById('run');
const log = line => { result.textContent += line + '\n'; };
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
const fixed = n => n.toFixed(2);

async function run(gpu) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, devicePixelRatio);
  canvas.style.cssText = 'width:' + 1280 / dpr + 'px;height:' + 720 / dpr + 'px';
  document.getElementById('stage').replaceChildren(canvas);
  const engine = gpu ? createWebGPU(canvas, gpu) : createRenderer(canvas);
  const gl = gpu ? null : canvas.getContext('webgl');
  const worker = new Worker(new URL('../js/generate-worker.js', import.meta.url), { type: 'module' });
  const receive = () => new Promise((resolve, reject) => {
    worker.onmessage = e => resolve(e.data);
    worker.onerror = () => reject(new Error('Worker failed'));
  });
  const { catalog } = await receive();
  const scenes = [];
  async function load(key) {
    worker.postMessage(key);
    const scene = engine.upload((await receive()).geometry);
    scenes.push(scene);
    return scene;
  }
  async function drain() {
    if (gpu) await engine.idle();
    else {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error');
    }
  }
  async function measure(name, draw) {
    for (let i = 0; i < 20; i++) { await frame(); draw(i / 60); }
    await drain();
    await frame();
    const start = performance.now();
    let last = start, longest = 0;
    for (let i = 0; i < 100; i++) {
      if (document.hidden) throw new Error('Keep the benchmark tab visible.');
      draw(i / 60);
      await frame();
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
    }
    await drain();
    const ms = (performance.now() - start) / 100;
    log([name, engine.stats.particles, engine.stats.calls, fixed(1000 / ms), fixed(ms), fixed(longest)].join(' | '));
  }
  log(engine.name + ' · ' + canvas.width + ' × ' + canvas.height);
  log('Scene | submitted grains | draws | FPS | ms/frame | peak RAF gap (ms)');
  const lily = catalog[0];
  const scene = await load(lily.id);
  for (const density of [0.7, 1]) {
    await measure('Lily ' + density * 100 + '%', t => engine.draw(scene, lily.view, t, 0, 0, { density }));
  }
  await measure('Wind + bloom', t => engine.draw(scene, lily.view, t, 0, 0,
    { density: 1, bloom: t * 0.6, wind: 0.65, direction: 45, pollen: true }));
  engine.dispose(scenes.pop());
  const camera = gardenCamera(canvas.width / canvas.height, 0.12, -0.1, 1);
  const varieties = [lily, catalog[2], catalog[3], catalog[5], catalog[8]];
  const assets = [];
  for (const flower of varieties) assets.push(await load({ garden: flower.id }));
  for (const mixed of [false, true]) {
    for (const count of [5, 10, 20]) {
      const items = Array.from({ length: count }, (_, i) => {
        const j = mixed ? i % varieties.length : 0;
        const row = Math.floor(i / 5);
        const plant = {
          scene: assets[j], flower: varieties[j], matrix: new Float32Array(16),
          x: (i % 5 - 2) * 1.85, y: (row - (count / 5 - 1) / 2) * 1.35, z: -row * 0.5,
          scale: count === 20 ? 0.37 : 0.61, rx: 0, ry: i * 7, rz: 0, bloom: 1, phase: i * 0.18,
        };
        updateModel(plant);
        return plant;
      });
      await measure(count + (mixed ? ' mixed' : ' lilies'), t => engine.drawGarden(items, camera, t));
    }
  }
  for (const asset of assets) engine.dispose(asset);
  engine.destroy();
  worker.terminate();
  const source = { gpu, flower: lily, x: 0, y: 0, time: 1.5, orbit: 0, settings: { density: 1, zoom: 1 } };
  const preview = await new Promise((resolve, reject) => {
    const p = previewScene(source, () => resolve(p), reject);
  });
  const output = document.createElement('canvas'), times = [];
  for (let i = 0; i < 4; i++) {
    const t = performance.now();
    const ctx = await preview.render(output, 3840, 2160, { x: 0, y: 0, yaw: 0, pitch: 0, zoom: 1, brightness: 1 });
    finish(ctx, { background: 'black' });
    const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG encoding failed');
    if (i) times.push(performance.now() - t);
  }
  preview.close();
  output.width = 1;
  log('4K PNG median · ' + fixed(times.sort((a,b) => a-b)[1]) + ' ms');
}

button.onclick = async () => {
  result.textContent = '';
  button.disabled = true;
  let gpu;
  try {
    await run(null);
    gpu = await requestGPU(message => log('Device error ' + message));
    await run(gpu);
    log('Complete');
  } catch (error) {
    log('Stopped · ' + error.message);
  } finally {
    gpu?.stop();
    button.disabled = false;
  }
};
if (location.search === '?run') button.click();
