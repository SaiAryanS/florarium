import { createRenderer } from './renderer.js';
import { requestGPU, createWebGPU } from './webgpu.js';

export const preferenceKey = 'florarium.renderer';
export function preference() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (['auto', 'webgpu', 'webgl'].includes(saved)) return saved;
  } catch { /* Storage is optional. */ }
  return 'webgl';
}

// Stable scene identities let the two studios, including an in-flight morph,
// keep their references. Remember only the worker request, not a CPU copy of
// every uploaded plant. Build the replacement before detaching the old canvas.
export function createEngine(canvas, replace, report) {
  let current, switching = false, failed = false;
  const sources = new Map();

  async function migrate(next, surface) {
    const worker = new Worker(new URL('../generate-worker.js', import.meta.url), { type: 'module' });
    const rebuilt = new Map();
    try {
      // The user can continue editing while the worker runs. Recheck the
      // live registry after each response, including newly registered scenes.
      for (const [scene, key] of sources) {
        const geometry = await new Promise((resolve, reject) => {
          worker.onmessage = ({ data }) => { if (data.geometry) resolve(data.geometry); };
          worker.onerror = () => reject(new Error('Geometry migration failed.'));
          worker.postMessage(key);
        });
        if (sources.has(scene)) rebuilt.set(scene, next.upload(geometry));
      }
      for (const [scene, data] of rebuilt) {
        if (!sources.has(scene)) { next.dispose(data); continue; }
        current.dispose(scene);
        for (const key of Object.keys(scene)) delete scene[key];
        Object.assign(scene, data);
      }
      const old = current;
      const previous = canvas;
      canvas = surface;
      current = next;
      failed = false;
      canvas.setAttribute('aria-label', previous.getAttribute('aria-label'));
      canvas.setAttribute('aria-busy', previous.getAttribute('aria-busy') || 'false');
      previous.replaceWith(canvas);
      replace(canvas);
      old.destroy();
      old.gpu?.stop();
    } finally {
      worker.terminate();
    }
  }

  async function use(choice, force = false) {
    if (switching) return;
    switching = true;
    const wantGPU = choice !== 'webgl';
    let candidate, gpu, failure;
    report('Preparing renderer…', true);
    try {
      if (!force && !failed && current && !!current.gpu === wantGPU) return;
      const surface = current ? canvas.cloneNode(false) : canvas;
      if (wantGPU) {
        gpu = await requestGPU(message => {
          if (current?.gpu !== gpu) { failure = message; return; }
          recover(message);
        });
        gpu.device.pushErrorScope('validation');
        candidate = createWebGPU(surface, gpu);
        const error = await gpu.device.popErrorScope();
        if (error || failure) throw new Error(error?.message || failure);
      } else candidate = createRenderer(surface);
      if (current) await migrate(candidate, surface);
      else current = candidate;
      if (failure) recover(failure);
    } catch (error) {
      if (candidate !== current) candidate?.destroy();
      if (current?.gpu !== gpu) gpu?.stop();
      if (!wantGPU) {
        if (!current) throw error;
        failure = 'WebGL unavailable. ' + error.message;
        return;
      }
      if (!current) {
        // Even an unsuccessful configure can claim the context type.
        const clone = canvas.cloneNode(false);
        current = createRenderer(clone);
        canvas.replaceWith(clone);
        canvas = clone;
        replace(canvas);
      }
      failure = 'WebGPU unavailable. Using WebGL. ' + error.message;
    } finally {
      switching = false;
      report(failure || '', false);
      if (!force && failed && current) recover('Graphics interrupted during renderer change.');
    }
  }

  function recover(reason) {
    failed = true;
    if (switching) return;
    const name = current.name;
    use('webgl', true).then(() => {
      report(name + ' interrupted. ' + (failed ? 'Could not recover.' : 'Restored in WebGL.') + ' ' + reason, false);
    });
  }

  function render(method, args) {
    if (failed) return;
    try { current[method](...args); }
    catch (error) {
      if (!current.gpu) throw error;
      recover(error.message);
    }
  }

  return {
    get active() { return current; },
    get switching() { return switching; },
    use, recover,
    resize() { current?.resize(); },
    upload(geometry, key) {
      const scene = current.upload(geometry);
      sources.set(scene, key);
      return scene;
    },
    dispose(scene) { sources.delete(scene); current.dispose(scene); },
    draw(...args) { render('draw', args); },
    drawGarden(...args) { render('drawGarden', args); },
    pickGarden(...args) { return failed ? null : current.pickGarden(...args); },
  };
}
