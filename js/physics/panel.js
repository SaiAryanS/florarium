import { climate } from '../cinema/environment.js';
import { configuration, defaults, choices, presets, ranges } from './settings.js';
import { clamp } from '../engine/math.js';

const get = id => document.getElementById(id);
const storageKey = mode => 'florarium.physics.'+mode;
function load(mode) {
  try { return configuration(JSON.parse(localStorage.getItem(storageKey(mode)))); }
  catch { return configuration(); }
}

export function physicsPanel(engine, requestDraw, notice, environment=()=>null) {
  const profiles = { flower:load('flower'), garden:load('garden') };
  let mode = 'flower', current = profiles.flower, pointer, active, timer;
  const panel = document.createElement('details');
  panel.id = 'physics';
  panel.innerHTML = `
    <summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3"/></svg>Physics<span></span></summary>
    <label class="adjust">Advanced physics<input type="checkbox" id="physics-enabled"></label>
    <p id="physics-engine"></p>
    <div class="physics-actions"><button id="physics-clear">Clear particles</button><button id="physics-reset">Reset physics</button></div>`;
  const exit = document.createElement('button');
  exit.id = 'end-force';
  exit.title = 'Return to camera and selection (Escape)';
  get('modes').after(exit);
  const enabled = panel.querySelector('input');
  const controls = new Map();
  const menus = {};
  const summary = panel.querySelector('summary span');
  const status = panel.querySelector('p');
  function menu(parent, key, title, options) {
    const label = document.createElement('label');
    label.className = 'adjust';
    label.append(title);
    const select = document.createElement('select');
    select.id = 'physics-'+key;
    for (const value of options) select.add(new Option(value,value));
    label.append(select);
    parent.append(label);
    menus[key] = select;
    select.onchange = () => change(key,select.value);
    return select;
  }
  const preset = menu(panel,'preset','Environment',['Choose preset','Custom',...Object.keys(presets)]);
  preset.options[0].disabled = preset.options[1].disabled = true;
  preset.onchange = () => {
    if (preset.value === 'Custom') return;
    const { quality, interaction, seed } = current;
    Object.assign(current,defaults,presets[preset.value],{ enabled:true,quality,interaction,seed });
    sync(true);
  };
  menu(panel,'quality','Particle quality',choices.quality);
  const groups = [
    ['Air & movement','speed','wind','direction','turbulence','gust','frequency','flexibility'],
    ['Pollen','pollen','density'],
    ['Falling petals','shedding','petals','maxPetals','gravity','drag','flutter'],
    ['Pointer forces','interaction','radius','strength'],
  ];
  for (const [title,...keys] of groups) {
    const section = document.createElement('details');
    const header = document.createElement('summary');
    header.textContent = title;
    section.append(header);
    for (const key of keys) {
      if (choices[key]) {
        menu(section,key,key === 'interaction' ? 'Drag mode' : 'Shedding',choices[key]);
        continue;
      }
      const [name,min,max,step,unit] = ranges[key];
      const label = document.createElement('label');
      label.className = 'adjust';
      const input = document.createElement('input');
      input.id = 'physics-'+key;
      input.type = 'range';
      Object.assign(input,{ min,max,step });
      const value = document.createElement('span');
      value.setAttribute('aria-hidden','true');
      label.append(name,value,input);
      input.oninput = () => change(key,input.valueAsNumber);
      controls.set(key,()=>{
        input.value = current[key];
        input.style.setProperty('--value',100*(current[key]-min)/(max-min)+'%');
        value.textContent = (unit === '%' ? Math.round(current[key]*100) : current[key])+unit;
        input.setAttribute('aria-valuetext',value.textContent);
      });
      section.append(label);
    }
    if (title === 'Pointer forces' || title === 'Falling petals') {
      const note = document.createElement('p');
      note.textContent = title === 'Pointer forces'
        ? 'Drag on the scene to apply a force. Choose Off or press Escape to edit again.'
        : 'Natural removes petals from the bloom. Clear particles to restore them.';
      section.append(note);
    }
    panel.append(section);
  }
  panel.append(panel.querySelector('.physics-actions'));
  function sync(save = false) {
    const on = current.enabled, brush = on && current.interaction !== 'Off';
    enabled.checked = on;
    const activePreset = Object.keys(presets).find(k=>Object.entries({ ...defaults,...presets[k] })
      .every(([key,v])=>['enabled','quality','interaction','seed','radius','strength'].includes(key) || current[key]===v));
    preset.value = on ? activePreset ?? 'Custom' : 'Choose preset';
    summary.textContent = on ? preset.value : 'Off';
    for (const key in choices) menus[key].value = current[key];
    for (const update of controls.values()) update();
    document.body.classList.toggle('advanced',on);
    document.body.classList.toggle('brushing',brush);
    exit.hidden = !brush;
    exit.textContent = current.interaction+'  ×';
    if (!brush) pointer = null;
    if (save) {
      try { localStorage.setItem(storageKey(mode),JSON.stringify(current)); }
      catch { notice('Physics settings apply to this visit only.'); }
    }
    requestDraw();
  }
  function change(key,value) {
    current[key] = value;
    if (key !== 'enabled') current.enabled = true;
    sync(true);
  }
  enabled.onchange = () => {
    if (enabled.checked && mode === 'flower' && get('wind').valueAsNumber && current.wind === defaults.wind) {
      current.wind = get('wind').valueAsNumber;
      current.direction = get('direction').valueAsNumber;
    }
    change('enabled',enabled.checked);
  };
  exit.onclick = () => change('interaction','Off');
  panel.querySelector('#physics-clear').onclick = () => {
    engine()?.simulation.clear();
    requestDraw();
    notice('Particles cleared and petals restored.');
  };
  panel.querySelector('#physics-reset').onclick = () => {
    Object.assign(current,defaults);
    engine()?.simulation.clear();
    sync(true);
  };
  function report() {
    if (document.hidden || !panel.getClientRects().length) return;
    const sim = engine()?.simulation.stats;
    if (!sim) return;
    status.textContent = (sim.backend === 'WebGL · CPU' ? 'WebGL · CPU simulation, reduced limits' : 'WebGPU · Compute') +
      (current.enabled ? ' · '+sim.quality+' · '+sim.budget.toLocaleString()+' max' : '');
  }
  panel.ontoggle = () => {
    clearInterval(timer);
    if (panel.open) { report(); timer = setInterval(report,1000); }
  };
  function switchTo(garden) {
    mode = garden ? 'garden' : 'flower';
    current = profiles[mode];
    pointer = null;
    panel.open = false;
    get(garden ? 'garden-panel' : 'studio').querySelector('.studio-heading').after(panel);
    engine()?.simulation.clear();
    sync();
  }
  function attach(canvas) {
    pointer = null;
    active = null;
    const brushing = () => !exit.hidden && !document.body.classList.contains('cinematic');
    function move(event) {
      const rect = canvas.getBoundingClientRect();
      const x = 2*(event.clientX-rect.left)/rect.width-1;
      const y = 1-2*(event.clientY-rect.top)/rect.height;
      const diff = axis => pointer ? clamp((axis === 'x' ? x-pointer.x : y-pointer.y)*14,-1,1) : 0;
      pointer = { x,y,dx:diff('x'),dy:diff('y') };
    }
    canvas.addEventListener('pointerdown',event=>{
      if (!brushing() || !event.isPrimary || event.button) return;
      event.stopImmediatePropagation();
      active = event.pointerId;
      canvas.setPointerCapture(active);
      move(event);
    },true);
    canvas.addEventListener('pointermove',event=>{
      if (!brushing()) return;
      event.stopImmediatePropagation();
      if (active === event.pointerId) move(event);
    },true);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
      if (active === event.pointerId) { active = pointer = null; }
    },true);
  }
  switchTo(false);
  return {
    switchTo,attach,
    restore(settings, save) {
      Object.assign(current,configuration(settings));
      engine()?.simulation.clear();
      sync(save);
    },
    get config() { return current; },
    escape() {
      if (exit.hidden) return false;
      exit.click();
      return true;
    },
    update(dt,items,time,pixels,morph,shed=1) {
      if (pointer) {
        const decay = Math.exp(-dt*6);
        pointer.dx *= decay;
        pointer.dy *= decay;
      }
      const params=climate(environment(),current);
      engine().simulation.advance(dt,shed===1?params:{...params,petals:params.petals*shed},items,time,pointer,pixels,morph);
    },
  };
}
