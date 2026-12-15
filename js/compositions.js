import { environment } from './cinema/environment.js';
import { configuration as ecosystem } from './life/ecosystem.js';
import { configuration } from './physics/settings.js';
import { clamp } from './engine/math.js';

export const gardenKey = 'florarium.garden';
const finite = (n, fallback = 0, lo = -Infinity, hi = Infinity) => Number.isFinite(n) ? clamp(n, lo, hi) : fallback;
const colour = value => /^#[\da-f]{6}$/i.test(value) ? value : null;

export const bouquets = {
  'Orchid trio': [
    { id: 'phalaenopsis', x: -1.88, y: 0.12, z: -0.32, rz: 13 },
    { id: 'dendrobium', x: 1.97, y: 0.08, z: -0.38, scale: 0.99, rz: -15 },
    { id: 'cattleya', x: 0.1, y: -0.45, z: 0.71, scale: 0.78 },
  ],
  'Summer sun': [
    { id: 'sunflower', y: 0.55, z: -0.85, scale: 1.05 },
    { id: 'sunflower', x: -1.98, rz: 22, scale: 0.76 },
    { id: 'sunflower', x: 1.95, rz: -20, scale: 0.81 },
    { id: 'butterfly-pea', x: -0.94, y: -0.82, z: 0.42, scale: 0.59, rz: 14 },
    { id: 'butterfly-pea', x: 0.88, y: -0.94, z: 0.6, scale: 0.6, rz: -21 },
  ],
  'Crimson dusk': [
    { id: 'spider-lily', x: -1.55, y: 0.61, scale: 0.79, rz: 17 },
    { id: 'spider-lily', x: 1.57, y: 0.58, scale: 0.76, rz: -19 },
    { id: 'rose', x: -1.52, y: -0.93, scale: 0.61, z: 0.6, rz: 25 },
    { id: 'rose', x: 1.58, y: -0.8, scale: 0.62, z: 0.35, rz: -23 },
    { id: 'lily', x: 0.02, y: -0.16, scale: 0.89, z: 0.7 },
  ],
};

// Accept the flat v2 studio settings and the garden snapshot's nested
// flower, model matrix and camera fields. Never hydrate arbitrary properties.
export function composition(data, catalog) {
  if (!data || typeof data!=='object' || (data.version!=null && !/^[23](\.\d+){0,2}$/.test(data.version))) throw new Error('Unknown composition version.');
  const sky=data.environment??data.garden?.environment;
  if(sky!=null&&(typeof sky!=='object'||Array.isArray(sky)))throw Error('Invalid environment.');
  function identify(record) {
    const id = typeof record === 'string' ? record :
      record.flower?.id ?? record.flower ?? record.speciesId ?? record.species ?? record.id;
    const flower = catalog.find(f => f.id === id || f.species === id);
    if (!flower) throw new Error('Unknown flower in this composition.');
    return flower.id;
  }
  const garden = data.garden ?? data;
  const items = Array.isArray(garden) ? garden : garden.items ?? garden.instances ?? garden.flowers;
  if (Array.isArray(items)) {
    if(items.length>256)throw new Error('Garden too large.');
    const camera = garden.camera ?? garden;
    return {
      version: 3, mode: 'garden', environment:environment(data.environment??garden.environment), ecosystem:ecosystem(garden.ecosystem), physics: configuration(data.physics ?? garden.physics), selected: finite(garden.selected, items.length - 1),
      yaw: finite(camera.yaw), pitch: finite(camera.pitch, 0, -1.2, 1.2), zoom: finite(camera.zoom, 1, 0.4, 2.5),
      items: items.map((plant, i) => {
        const id = identify(plant);
        const item = {
          id, age:finite(plant.age,1,0,1), growing:plant.growing===true, name: typeof plant.name === 'string' && plant.name.trim() ? plant.name.trim().slice(0, 48) : undefined,
          scale: finite(plant.scale, 1, 0.2, 2), phase: finite(plant.phase, ((i + 1) * 1.78) % 8),
          colour: colour(plant.colour ?? plant.color), bloom: finite(plant.bloom, 1, 0, 1),
        };
        const m = plant.matrix;
        const degrees = 180 / Math.PI;
        // Invert Rz · Rx · Ry using atan2 to retain precision near ±90°.
        // At a pole the combined rotation can be represented on Y alone.
        const planar = m && Math.hypot(m[2], m[10]);
        const angles = m ? [
          Math.atan2(m[6], planar),
          planar ? Math.atan2(-m[2], m[10]) : Math.atan2(m[8], m[0]),
          planar ? Math.atan2(-m[4], m[5]) : 0,
        ] : [];
        for (const [j, axis] of ['x','y','z'].entries()) {
          item[axis] = finite(plant[axis] ?? plant.position?.[axis] ?? plant.position?.[j] ?? m?.[12+j], 0, -5, 5);
          item['r'+axis] = finite(plant['r'+axis] ?? plant.rotation?.[axis] ?? plant.rotation?.[j] ?? angles[j] * degrees, 0, -360, 360) || 0;
        }
        return item;
      }),
    };
  }
  const s = data.settings ?? data.flower?.settings ?? data;
  return {
    version: 3, mode: 'flower', environment:environment(data.environment), physics: configuration(data.physics), id: identify(data), orbit: finite(data.orbit), x: finite(data.x), y: finite(data.y),
    settings: {
      bloom: finite(s.bloom, 1, 0, 1), density: finite(s.density, 1, 0.1, 1), colour: colour(s.colour ?? s.color),
      wind: finite(s.wind, 0, 0, 1), direction: finite(s.direction, 0, 0, 360), speed: finite(s.speed, 1, 0.1, 2),
      auto: s.auto === true, pollen: s.pollen === true, zoom: finite(s.zoom, 1, 0.55, 2.25),
    },
  };
}

export function sharing(catalog, capture, restore, notice) {
  const get = id => document.getElementById(id);
  const feedback = text => { get('share-info').textContent = text; };
  const load = (text, fromLink = false) => {
    if(text.length>1000000)throw new Error("Composition exceeds size limit.");
    const state = composition(JSON.parse(text), catalog);
    restore(state, fromLink);
    notice('Opened ' + (state.mode === 'garden' ? 'garden' : 'flower') + ' composition.');
  };
  get('copy-link').onclick = async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(capture()));
    let raw = '';
    for (const value of bytes) raw += String.fromCharCode(value);
    const hash = btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const url = location.href.split('#')[0] + '#florarium=' + hash;
    try {
      await navigator.clipboard.writeText(url);
      feedback('Link copied.');
    } catch {
      const field = get('share-url');
      field.hidden = false;
      field.value = url;
      field.select();
      feedback('Copy the selected link.');
    }
  };
  get('save-json').onclick = () => {
    const state = capture();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = 'florarium-' + (state.id ?? 'garden') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  get('open-json').onclick = () => get('composition-file').click();
  get('composition-file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try { if(file.size>4000000)throw Error('File too large');load(await file.text()); }
    catch { feedback('Could not read that composition. Check the flower IDs and JSON format.'); }
    event.target.value = '';
  };
  function fromLink() {
    if (!location.hash.startsWith('#florarium=')) return;
    try {
      if(location.hash.length>3000011)throw Error('Link too large');
      const token = decodeURIComponent(location.hash.slice(11));
      if (token.startsWith('{')) load(token, true);
      else {
        const bytes = Uint8Array.from(atob(token.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
        load(new TextDecoder().decode(bytes), true);
      }
    } catch { notice('This Florarium link is invalid or incomplete.'); }
  }
  window.addEventListener('hashchange', fromLink);
  fromLink();
}
