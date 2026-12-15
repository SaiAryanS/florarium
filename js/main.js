import { openTour, welcome } from './cinema/showcase.js';
import { setupEnvironment } from './cinema/editor.js';
import { tick, travel, environment } from './cinema/environment.js';
import { present } from './cinema/composite.js';
import { openGrowth } from './life/studio.js';
import { createEngine, preference } from './engine/backend.js';
import { physicsPanel } from './physics/panel.js';
import { sharing } from './compositions.js';
import { setupDiagnostics } from './diagnostics.js';
import { setupSelector } from './selector.js';
import { smooth } from './engine/math.js';
import { createGarden } from './garden.js';
import { openBook } from './encyclopedia.js';
import { openWallpaper } from './wallpaper.js';
import { createStudio } from './studio.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let canvas = document.querySelector('#flower');
const cinema = document.querySelector('#cinema');
const pause = document.querySelector('#pause');
const wallpaper = document.querySelector('#wallpaper');
const encyclopedia = document.querySelector('#encyclopedia');
const fullscreen = document.querySelector('#fullscreen');
const status = document.querySelector('#status');

const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
let viewing = false, cameraPan = 0, cameraTilt = 0, cameraYaw = 0;
let diagnostics, renderer, worker, scene, visible, selected, selector;
let cinematic = false, restoreStudio = false, cycleTime = 0, cameraTime = 0, cameraWeight = 0;
let generating = false, garden, inGarden = false, restorePanel = false;
let importedOrbit;
let sky, settings, studio, physics, transition, orbit = 0;
let paused = reduced.matches, time = 0, last = 0, pending = 0;

function message(text = '') {
  status.textContent = text;
  status.hidden = !text;
}

function requestDraw() {
  if (!viewing && !pending && !document.hidden && renderer && (scene || inGarden)) {
    pending = requestAnimationFrame(draw);
  }
}

function draw(now) {
  pending = 0;
  // A workspace switch can precede the first worker response.
  if (!renderer || (!inGarden && !scene)) return;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  diagnostics.frame(now);
  if (!paused && !inGarden) {
    if (transition) {
      // A new choice shortens the current flight, without interrupting it.
      transition.progress += dt / (selected === transition.flower ? 2.65 : 0.48);
      if (transition.progress >= 1) arrive();
    }
    const speed = settings.speed + (transition ? (transition.settings.speed - settings.speed) * transition.progress : 0);
    time += dt * speed;
    if (visible === selected && !transition) studio.advanceBloom(dt * speed);
    if (settings.auto && !transition && !cinematic) orbit += dt * speed * 0.16;
  }
  if (!paused) {
    if (cinematic || cameraWeight > 0) cameraTime += dt;
    const cameraGoal = cinematic && !reduced.matches ? 1 : 0;
    cameraWeight += (cameraGoal - cameraWeight) * (1 - Math.exp(-2 * dt));
    if (cameraWeight < 0.0001) cameraWeight = 0;
    if (!inGarden && cinematic && studio.preferences.cycle && !generating && !transition) {
      cycleTime += dt;
      if (cycleTime >= 12) selector.next();
    }
  }

  const e=sky.current;
  if(!paused){
    tick(e,dt,inGarden?garden.rate:1);
    if(e.enabled){
      e.pressure=Math.min(1,Math.max(.4,(e.pressure??1)+(dt>.037?-.014:.002)));
      sky.update();
    }
  }
  renderer.active.environment=e;
  const path=travel(e,inGarden?garden.focus:null);
  const pan = cameraWeight * 0.54 * Math.sin(cameraTime * 0.163);
  const tilt = cameraWeight * 0.62 * Math.sin(cameraTime * 0.19);
  cameraPan = pan;
  cameraTilt = tilt;
  if (inGarden) {
    const populated = garden.draw(paused ? 0 : dt, pan, 0.16 * tilt,path,e);
    present(canvas,e);
    if (!paused && populated) requestDraw();
    return;
  }

  // Match the reference's 5% easing at 60 Hz on variable-refresh displays.
  const ease = 1 - Math.pow(0.95, dt * 60);
  pointer.x += (pointer.tx - pointer.x) * ease;
  pointer.y += (pointer.ty - pointer.y) * ease;
  const yaw = transition ? Math.atan2(Math.sin(orbit), Math.cos(orbit)) * (1 - smooth(0, 1, transition.progress)) : orbit;
  cameraYaw = yaw + pan;
  physics.update(paused ? 0 : dt, [{ scene, flower:visible, ...settings }], time, canvas.width*canvas.height, transition?.progress);
  const framing=s=>path.zoom===1?s:{...s,zoom:(s.zoom??1)*path.zoom};
  renderer.draw(scene, visible.view, time, pointer.x, pointer.y + tilt+path.pitch/.16, framing(settings), yaw + pan+path.yaw,
    transition&&{...transition,settings:framing(transition.settings)});
  present(canvas,e);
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
  importedOrbit = null;
  selected = flower;
  flower.settings = studio.select(flower);
  if (transition && paused) arrive();
  else generateSelected();
}

function generateSelected() {
  if (!worker || generating || transition) return;
  generating = selected !== visible;
  if (!inGarden) canvas.setAttribute('aria-busy', generating);
  if (generating) worker.postMessage(selected.id);
}

function arrive() {
  if (scene) renderer.dispose(scene);
  scene = transition.scene;
  visible = transition.flower;
  wallpaper.disabled = encyclopedia.disabled = false;
  settings = visible.settings;
  transition = null;
  orbit = importedOrbit ?? 0;
  importedOrbit = null;
  if (!inGarden) canvas.setAttribute('aria-label', visible.name + ' (' + visible.species + ')');
  generateSelected();
  requestDraw();
}

function switchMode(toGarden) {
  if (!garden || cinematic || inGarden === toGarden) return;
  inGarden = toGarden;
  wallpaper.disabled = encyclopedia.disabled = !inGarden && !visible;
  selector.close(false);
  if (inGarden) {
    restorePanel = studio.active;
    if (restorePanel) studio.open(false);
  }
  sky.switchTo(inGarden);
  physics.switchTo(inGarden);
  garden.setActive(inGarden);
  if (!inGarden) {
    if (restorePanel) studio.open(true);
    canvas.setAttribute('aria-busy', Boolean(transition || generating));
    if (visible) canvas.setAttribute('aria-label', visible.name + ' (' + visible.species + ')');
  }
  document.querySelector('#flower-mode').setAttribute('aria-pressed', !inGarden);
  document.querySelector('#garden-mode').setAttribute('aria-pressed', inGarden);
  last = 0;
  resize();
}

function openView(open, catalog) {
  if (viewing || !renderer || renderer.switching || (!inGarden && !visible && open!==openTour)) return;
  selector.close(false);
  const source = open===openTour?{}:inGarden ? garden.snapshot(cameraPan, cameraTilt * 0.16) : {
    name: transition ? visible.name + ' to ' + transition.flower.name : visible.name,
    replaying: studio.replaying, flower: visible, settings: { ...settings }, time, x: pointer.x, y: pointer.y + cameraTilt, orbit: cameraYaw,
    transition: transition && { flower: transition.flower, settings: { ...transition.settings },
      view: transition.view, progress: transition.progress },
  };
  source.addButterfly=id=>{switchMode(true);garden.addButterfly(id);};
  source.addPlant=(id,age)=>{switchMode(true);garden.addPlant(id,age);};
  source.openPlant = (id,mature=false) => {
    switchMode(false);
    selector.choose(id);
    if(mature)studio.apply({bloom:1});
    studio.open(true);
  };
  source.openScene=state=>{
    diagnostics.show(false);
    switchMode(state.mode==='garden');
    sky.restore(state.environment,false);
    physics.restore(state.physics,false);
    if(inGarden)garden.restore(state,true,false);
    else{selector.choose(state.id);studio.apply(state.settings);}
    requestDraw();
  };
  source.environment=structuredClone(sky.current);
  source.physics={...physics.config};
  source.paused = paused;
  source.gpu = renderer.active.gpu;
  if (open === openWallpaper && renderer.active.simulation.enabled) source.simulation = renderer.active.simulation;
  viewing = true;
  stopDrawing();
  function resume() {
    viewing = false;
    requestDraw();
  }
  try {
    open(source, resume, catalog);
  } catch (error) {
    resume();
    message(error.message);
  }
}

function start() {
  worker = new Worker(new URL('./generate-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { catalog, id, geometry } }) => {
    if (catalog) {
      selector = setupSelector(catalog, select, () => !inGarden && !viewing && !document.querySelector('dialog[open]') && document.getElementById('settings').hidden && !document.activeElement.closest('#physics select,#environment'));
      garden = createGarden(canvas, catalog, renderer, requestDraw, resize, diagnostics.notice, physics);
      document.getElementById('showcase').disabled=false;
      welcome(()=>openView(openTour,catalog));
      const growth=document.getElementById('growth');
      growth.disabled=false;
      growth.onclick=()=>openView(openGrowth,catalog);
      encyclopedia.onclick = () => openView(openBook, catalog);
      wallpaper.onclick = () => openView(openWallpaper, catalog);
      document.querySelector('#garden-mode').disabled = false;
      sharing(catalog, () => ({ environment:environment(sky.current),physics:physics.config, ...(inGarden ? garden.serialize() : {
        version: 3, mode: 'flower', id: selected.id, settings: selected.settings,
        orbit, x: pointer.x, y: pointer.y,
      }) }), (state, fromLink) => {
        diagnostics.show(false);
        if (cinematic) setCinema(false);
        switchMode(state.mode === 'garden');
        sky.restore(state.environment,!fromLink);
        physics.restore(state.physics,!fromLink);
        if (inGarden) garden.restore(state, true, !fromLink);
        else {
          selector.choose(state.id);
          studio.apply(state.settings);
          pointer.x = pointer.tx = state.x;
          pointer.y = pointer.ty = state.y;
          if (visible === selected && !transition) orbit = state.orbit;
          else importedOrbit = state.orbit;
        }
        requestDraw();
      }, diagnostics.notice);
      return;
    }
    generating = false;
    if (id !== selected.id) return generateSelected();
    transition = {
      scene: renderer.upload(geometry, id), flower: selected,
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
    sky.show(false);
    document.getElementById('welcome').hidden=true;
    diagnostics.show(false);
    selector?.close(false);
    restoreStudio = studio.active;
    if (restoreStudio) studio.open(false);
    document.activeElement.blur();
  }
  document.body.classList.toggle('cinematic', active);
  if (inGarden) resize();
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
  renderer?.resize();
  requestDraw();
}

function watchPixelRatio() {
  const query = matchMedia('(resolution: ' + devicePixelRatio + 'dppx)');
  query.addEventListener('change', () => {
    watchPixelRatio();
    resize();
  }, { once: true });
}

function attachCanvas(element) {
  canvas = element;
  physics.attach(element);
  garden?.attach(element);
  if (viewing) document.querySelector('#book[open], #paper[open], #tour[open], #development[open]')?.close();
  element.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (element === canvas) renderer.recover('Graphics context lost.');
  });
  canvas.addEventListener('pointermove', event => {
    if (inGarden) return;
    const bounds = canvas.getBoundingClientRect();
    pointer.tx = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    pointer.ty = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    requestDraw();
  });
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
  resize();
}

async function init() {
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
  document.querySelector('#flower-mode').onclick = () => switchMode(false);
  document.querySelector('#garden-mode').onclick = () => switchMode(true);
  diagnostics = setupDiagnostics(() => renderer?.active, choice => renderer.use(choice));
  renderer = createEngine(canvas, attachCanvas, diagnostics.report);
  sky=setupEnvironment(requestDraw,()=>!paused);
  physics = physicsPanel(() => renderer?.active, requestDraw, diagnostics.notice,()=>sky.current);
  const original = canvas;
  await renderer.use(preference());
  if (canvas === original) attachCanvas(canvas);
  start();
  watchPixelRatio();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopDrawing();
    else requestDraw();
  });
  cinema.addEventListener('click', () => setCinema(true));
  pause.addEventListener('click', togglePause);
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const active = Boolean(document.fullscreenElement);
    updateButton(fullscreen, active, active ? 'Exit fullscreen' : 'Enter fullscreen', 'F');
    resize();
  });
  window.addEventListener('keydown', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('#settings, #preferences, #environment')) return;
    if (viewing || event.target.closest('#ecosystem') || event.target.id === 'species' || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (event.target.closest('dialog[open]') || event.target.matches('#garden input')) return;
    if(event.key==='Escape'&&!document.getElementById('environment').hidden)return sky.show(false);
    if(event.key.toLowerCase()==='e'&&!cinematic&&!event.target.matches('input,select'))return document.getElementById('sky-toggle').click();
    if(event.key===' '&&event.target.closest('#welcome, #sky-toggle, #showcase'))return;
    if (event.target.closest('#physics select') && event.key !== 'Escape') return;
    if (event.key.toLowerCase() === 'c' || (cinematic && event.key === 'Escape')) {
      setCinema(!cinematic);
      return;
    }
    if (event.key === 'Escape' && physics.escape()) return;
    if (event.target.closest('#physics, #end-force')) return;
    if (event.key === 'Escape' && studio.active) return studio.open(false);
    if (!inGarden && !cinematic && event.key.toLowerCase() === 's' && !document.querySelector('#tune').disabled) {
      studio.open(!studio.active);
      return;
    }
    if (event.target.matches('input') || event.target.closest('#studio')) return;
    if (event.key === ' ' && event.target.closest('#modes [aria-pressed="false"], #modes [aria-haspopup], #garden, #layers')) return;
    if (event.key === ' ') {
      event.preventDefault();
      togglePause();
    } else if (event.key.toLowerCase() === 'f' && document.fullscreenEnabled) {
      toggleFullscreen();
    }
  });
}

init().catch(error => {
  message(error.message);
  console.error(error);
});
