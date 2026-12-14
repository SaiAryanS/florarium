import { swatches } from './selector.js';

const defaults = {
  colour: null, bloom: 1, density: 1, speed: 1, wind: 0, direction: 0,
  zoom: 1, auto: false, pollen: false,
};
const percent = value => Math.round(value * 100) + '%';

export function createStudio(onChange, resize, reduced) {
  const toggle = document.querySelector('#tune');
  const panel = document.querySelector('#studio');
  const picker = document.querySelector('#colour');
  const preferences = { transitions: !reduced.matches, cycle: false };
  const profiles = new Map();
  const controls = new Map();
  let current, flower, replaying = false;

  function open(show) {
    panel.hidden = !show;
    toggle.classList.toggle('active', show);
    toggle.setAttribute('aria-expanded', show);
    document.body.classList.toggle('editing', show);
    if (!show && panel.contains(document.activeElement)) toggle.focus();
    resize();
  }
  toggle.onclick = () => open(panel.hidden);

  function control(group, key, title, bounds, format) {
    const state = () => key in preferences ? preferences : current;
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.id = key;
    input.type = bounds ? 'range' : 'checkbox';
    label.htmlFor = key;
    label.append(title);
    const output = document.createElement('span');
    const update = () => {
      if (bounds) {
        input.value = state()[key];
        const fraction = (input.valueAsNumber - bounds[0]) / (bounds[1] - bounds[0]);
        input.style.setProperty('--value', fraction * 100 + '%');
        output.textContent = format(state()[key]);
        input.setAttribute('aria-valuetext', output.textContent);
      } else input.checked = state()[key];
    };
    if (bounds) {
      [input.min, input.max, input.step] = bounds;
      output.setAttribute('aria-hidden', 'true');
      label.append(output);
    }
    label.append(input);
    document.getElementById(group).append(label);
    controls.set(key, update);
    input.oninput = () => {
      if (key === 'bloom') replaying = false;
      state()[key] = bounds ? input.valueAsNumber : input.checked;
      update();
      onChange(key);
    };
  }
  control('appearance', 'bloom', 'Bloom', [0, 1, 0.01], percent);
  const replay = document.createElement('button');
  replay.id = 'replay';
  replay.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v5h5M4 10a8 8 0 1 1 .2 5"/></svg>Replay bloom';
  replay.onclick = () => {
    current.bloom = 0;
    replaying = true;
    controls.get('bloom')();
    onChange('replay');
  };
  document.querySelector('#appearance').prepend(replay);

  function advanceBloom(seconds) {
    if (!replaying) return;
    const before = percent(current.bloom);
    current.bloom = Math.min(1, current.bloom + seconds / 6.5);
    if (current.bloom === 1) replaying = false;
    if (percent(current.bloom) !== before) controls.get('bloom')();
  }

  control('appearance', 'density', 'Particle density', [0.1, 1, 0.01], percent);
  control('appearance', 'zoom', 'Camera zoom', [0.55, 2.25, 0.01], percent);
  control('motion', 'speed', 'Animation speed', [0.1, 2, 0.05], v => +v.toFixed(2) + '×');
  control('motion', 'wind', 'Wind strength', [0, 1, 0.01], percent);
  control('motion', 'direction', 'Wind direction', [0, 360, 1], v => v + '°');
  control('options', 'auto', 'Auto rotation');
  control('options', 'pollen', 'Floating pollen');

  control('options', 'transitions', 'Particle transitions');
  control('options', 'cycle', 'Cycle in cinematic mode');
  reduced.addEventListener('change', () => {
    preferences.transitions = !reduced.matches;
    if (reduced.matches) {
      preferences.cycle = false;
      controls.get('cycle')();
    }
    controls.get('transitions')();
    onChange('transitions');
  });

  const presets = [
    ['Original', null], ['Carmine', '#f32c59'], ['Apricot', '#ff9967'], ['Honey', '#ffd347'],
    ['Sea glass', '#59ebc1'], ['Iris', '#8087ff'], ['Orchid', '#d87bfb'],
  ].map(([name, value]) => {
    const button = document.createElement('button');
    button.title = name;
    button.setAttribute('aria-label', name);
    button.style.setProperty('--chip', value);
    button.onclick = () => choose(value);
    return { button, value };
  });
  document.querySelector('#colours').prepend(...presets.map(p => p.button));
  function paint() {
    const value = current.colour;
    picker.value = value || swatches[flower.id];
    picker.parentElement.style.setProperty('--chip', picker.value);
    picker.parentElement.classList.toggle('chosen', !presets.some(p => p.value === value));
    for (const p of presets) p.button.setAttribute('aria-pressed', p.value === value);
  }
  function choose(value) {
    current.colour = value;
    paint();
    onChange('colour');
  }
  picker.oninput = () => choose(picker.value);
  function refresh() {
    paint();
    for (const update of controls.values()) update();
  }
  document.querySelector('#reset').onclick = () => {
    replaying = false;
    Object.assign(current, defaults);
    refresh();
    onChange('reset');
  };
  function select(species) {
    if (flower !== species) replaying = false;
    flower = species;
    if (!profiles.has(flower.id)) profiles.set(flower.id, { ...defaults });
    current = profiles.get(flower.id);
    toggle.disabled = false;
    refresh();
    return current;
  }
  function apply(values) {
    replaying = false;
    Object.assign(current, values);
    refresh();
    onChange('apply');
  }
  return { select, open, preferences, advanceBloom, apply,
    get replaying() { return replaying; }, get active() { return !panel.hidden; } };
}
