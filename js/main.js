import { createRenderer } from './engine/renderer.js';
import { setupSelector } from './selector.js';
import { smooth } from './engine/math.js';
import { createStudio } from './studio.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.querySelector('#flower');
const cinema = document.querySelector('#cinema');
const pause = document.querySelector('#pause');
const fullscreen = document.querySelector('#fullscreen');
const status = document.querySelector('#status');

const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
let renderer, worker, scene, visible, selected, selector;
let cinematic = false, restoreStudio = false, cycleTime = 0, cameraTime = 0, cameraWeight = 0;
let generating = false;
let settings, studio, transition, orbit = 0;
let paused = reduced.matches, time = 0, last = 0, pending = 0;

function message(text = '') {
  status.textContent = text;
  status.hidden = !text;
}

function requestDraw() {
  if (!pending && !document.hidden && scene) {
    pending = requestAnimationFrame(draw);
  }
}

function draw(now) {
  pending = 0;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  if (!paused) {
    if (transition) {
      // A new choice shortens the current flight, without interrupting it.
      transition.progress += dt / (selected === transition.flower ? 2.65 : 0.48);
      if (transition.progress >= 1) arrive();
    }
    const speed = settings.speed + (transition ? (transition.settings.speed - settings.speed) * transition.progress : 0);
    time += dt * speed;
    if (visible === selected && !transition) studio.advanceBloom(dt * speed);
    if (settings.auto && !transition && !cinematic) orbit += dt * speed * 0.16;
    if (cinematic || cameraWeight > 0) cameraTime += dt;
    const cameraGoal = cinematic && !reduced.matches ? 1 : 0;
    cameraWeight += (cameraGoal - cameraWeight) * (1 - Math.exp(-2 * dt));
    if (cameraWeight < 0.0001) cameraWeight = 0;
    if (cinematic && studio.preferences.cycle && !generating && !transition) {
      cycleTime += dt;
      if (cycleTime >= 12) selector.next();
    }
  }

  // Match the reference's 5% easing at 60 Hz on variable-refresh displays.
  const ease = 1 - Math.pow(0.95, dt * 60);
  pointer.x += (pointer.tx - pointer.x) * ease;
  pointer.y += (pointer.ty - pointer.y) * ease;
  const yaw = transition ? Math.atan2(Math.sin(orbit), Math.cos(orbit)) * (1 - smooth(0, 1, transition.progress)) : orbit;
  const pan = cameraWeight * 0.54 * Math.sin(cameraTime * 0.163);
  const tilt = cameraWeight * 0.62 * Math.sin(cameraTime * 0.19);
  renderer.draw(scene, visible.view, time, pointer.x, pointer.y + tilt, settings, yaw + pan, transition);
  const moving = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.0001;
  if (!paused || moving) requestDraw();
}

function stopDrawing() {
  cancelAnimationFrame(pending);
  pending = last = 0;
}

// Keep the current plant moving while a replacement is built. Rapid key
// presses coalesce into one pending selection, with no queue of GPU uploads.
function select(flower) {
  cycleTime = 0;
  selected = flower;
  flower.settings = studio.select(flower);
  if (transition && paused) arrive();
  else generateSelected();
}

function generateSelected() {
  if (!worker || generating || transition) return;
  generating = selected !== visible;
  canvas.setAttribute('aria-busy', generating);
  if (generating) worker.postMessage(selected.id);
}

function arrive() {
  if (scene) renderer.dispose(scene);
  scene = transition.scene;
  visible = transition.flower;
  settings = visible.settings;
  transition = null;
  orbit = 0;
  canvas.setAttribute('aria-label', visible.name + ' (' + visible.species + ')');
  generateSelected();
  requestDraw();
}

function start() {
  renderer = createRenderer(canvas);
  worker = new Worker(new URL('./generate-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { catalog, id, geometry } }) => {
    if (catalog) {
      if (selected) select(selected); // Rebuild after context restoration.
      else selector = setupSelector(catalog, select);
      return;
    }
    generating = false;
    if (id !== selected.id) return generateSelected();
    transition = {
      scene: renderer.upload(geometry), flower: selected,
      view: selected.view ?? {}, settings: selected.settings, progress: 0,
    };
    if (!scene || paused || !studio.preferences.transitions) arrive();
    message();
    requestDraw();
  };
  worker.onerror = () => {
    worker.terminate();
    worker = null;
    canvas.setAttribute('aria-busy', 'false');
    message('Could not generate the flower. Check that the site is served over HTTP.');
  };
}

function updateButton(button, active, name, key) {
  button.classList.toggle('active', active);
  button.setAttribute('aria-label', name);
  button.title = name + ' (' + key + ')';
}

function togglePause() {
  paused = !paused;
  updateButton(pause, paused, paused ? 'Resume' : 'Pause', 'Space');
  last = 0;
  requestDraw();
}

function setCinema(active) {
  cinematic = active;
  cycleTime = 0;
  if (active) {
    selector?.close(false);
    restoreStudio = studio.active;
    if (restoreStudio) studio.open(false);
    document.activeElement.blur();
  }
  document.body.classList.toggle('cinematic', active);
  if (!active) {
    if (restoreStudio) studio.open(true);
    cinema.focus({ preventScroll: true });
  }
  requestDraw();
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    message('Fullscreen is unavailable in this window.');
    setTimeout(() => message(), 3000);
  }
}

function resize() {
  renderer.resize();
  requestDraw();
}

function watchPixelRatio() {
  const query = matchMedia('(resolution: ' + devicePixelRatio + 'dppx)');
  query.addEventListener('change', () => {
    watchPixelRatio();
    resize();
  }, { once: true });
}

function init() {
  studio = createStudio(key => {
    if (key === 'replay' && paused) togglePause();
    if (key === 'reset') orbit = 0;
    requestDraw();
    if (transition && !studio.preferences.transitions) arrive();
  }, resize, reduced);
  updateButton(pause, paused, paused ? 'Resume' : 'Pause', 'Space');
  reduced.addEventListener('change', () => {
    if (reduced.matches && !paused) togglePause();
  });
  start();
  watchPixelRatio();
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointermove', event => {
    const bounds = canvas.getBoundingClientRect();
    pointer.tx = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    pointer.ty = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    requestDraw();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopDrawing();
    else requestDraw();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stopDrawing();
    worker?.terminate();
    worker = null;
    generating = false;
    transition = visible = scene = null;
    message('Waiting for WebGL to recover…');
  });
  canvas.addEventListener('webglcontextrestored', start);

  cinema.addEventListener('click', () => setCinema(true));
  let tap;
  canvas.addEventListener('pointerdown', event => {
    if (cinematic) tap = event;
  });
  canvas.addEventListener('pointerup', event => {
    if (cinematic && tap && Math.hypot(tap.clientX - event.clientX, tap.clientY - event.clientY) < 6) {
      setCinema(false);
    }
    tap = null;
  });
  pause.addEventListener('click', togglePause);
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const active = Boolean(document.fullscreenElement);
    updateButton(fullscreen, active, active ? 'Exit fullscreen' : 'Enter fullscreen', 'F');
    resize();
  });
  window.addEventListener('keydown', event => {
    if (event.target.id === 'species' || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.key.toLowerCase() === 'c' || (cinematic && event.key === 'Escape')) {
      setCinema(!cinematic);
      return;
    }
    if (event.key === 'Escape' && studio.active) return studio.open(false);
    if (!cinematic && event.key.toLowerCase() === 's' && !document.querySelector('#tune').disabled) {
      studio.open(!studio.active);
      return;
    }
    if (event.target.matches('input') || event.target.closest('#studio')) return;
    if (event.key === ' ') {
      event.preventDefault();
      togglePause();
    } else if (event.key.toLowerCase() === 'f' && document.fullscreenEnabled) {
      toggleFullscreen();
    }
  });
}

try {
  init();
} catch (error) {
  message(error.message);
  console.error(error);
}
