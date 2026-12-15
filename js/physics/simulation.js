import { clamp, norm, smooth } from '../engine/math.js';
import { choices, samples, step, tiers } from './settings.js';
import { newStem, bend, attachment, detach } from './field.js';
import { cpuDriver } from './cpu.js';
import { gpuDriver } from './gpu.js';

const zero = new Float32Array(12);
const MAX_STEPS = 6;

function initial(capacity, seed) {
  return {
    seed, clock:0, remainder:0, tick:0, sequence:seed, credit:[0,0], nextPetal:1, cursor:[0,0],
    expiry:new Uint32Array(capacity), ids:new Uint32Array(capacity), params:new Float32Array(68),
    stems:[], pollen:0, petals:0, tier:1, pressure:0, relief:0, cooldown:0,
  };
}

// The camera faces down -Z. Apply inverse camera rotation to the ray and
// brush vector. No depth read or picking pass is needed for a brush stroke.
function projectForce(f, pointer, config) {
  f[11] = 0;
  if (!pointer || !f[36] || config.interaction === 'Off') return;
  const back = (x,y,z) => [24,28,32].map(i=>f[i]*x+f[i+1]*y+f[i+2]*z);
  const distance = 6/f[39], scale = distance/f[36];
  f.set(back(0,-f[38]/f[39],distance),8);
  f[11] = choices.interaction.indexOf(config.interaction);
  f.set(norm(back(pointer.x*f[37]*scale,pointer.y*scale,-distance)),12);
  f[15] = config.radius;
  f.set(back(pointer.dx*f[37],pointer.dy,0),16);
  f[19] = config.strength;
}

function chooseTier(s, config, elapsed, items, pixels, budgets) {
  if (config.quality !== 'Auto') return choices.quality.indexOf(config.quality)-1;
  const constrained = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
  const ceiling = constrained ? 1 : items > 9 || pixels > 4000000 ? 2 : 3;
  const [pollen, petals] = budgets[s.tier];
  const busy = s.pollen > pollen * .7 || s.petals > petals * .65;
  s.tier = Math.min(s.tier,ceiling);
  if (elapsed <= 0 || elapsed > .2) return s.tier;
  s.cooldown -= elapsed;
  s.pressure = Math.max(0,s.pressure + (elapsed > .023 ? elapsed : -elapsed*.5));
  s.relief = Math.max(0,s.relief + (elapsed < .019 && busy ? elapsed : -elapsed*2));
  if (s.cooldown <= 0 && (s.pressure > 1.2 || s.relief > 4)) {
    s.tier = clamp(s.tier + (s.pressure > 1.2 ? -1 : 1),0,ceiling);
    s.cooldown = 3;
    s.pressure = s.relief = 0;
  }
  return s.tier;
}

export function createSimulation({ gpu, gl }) {
  const budgets = gpu ? tiers.WebGPU : tiers.WebGL;
  const [split, maxBlades] = budgets.at(-1), capacity = split+maxBlades;
  const birth = new Float32Array(20);
  let shape;
  let state, driver, keys = [], current, dispatches = 0;
  const random = () => (state.sequence = (Math.imul(state.sequence,1664525)+1013904223)>>>0)/4294967296;
  const detail = () => current.shedding === 'Natural' ? (gpu ? 8 : 5) : 1;
  const allocate = () => driver ??= gpu ? gpuDriver(gpu,detail()) : cpuDriver(gl,detail());
  function clear() {
    driver?.destroy();
    shape = driver = state = current = undefined;
    keys = [];
    dispatches = 0;
  }
  function copyFrom(other) {
    clear();
    if (!other.enabled) return;
    state = structuredClone(other.snapshot);
    current = { ...other.config };
    if (other.driver) allocate().copyFrom(other.driver,state.ids);
  }

  function emit(kind, index, item, clock, delay) {
    const s = state, config = current, stem = s.stems[index];
    const { sites, petals } = item.scene.points.organs;
    const natural = config.shedding === 'Natural';
    let info, position;
    const scale = item.scale ?? 1;
    const limit = kind ? maxBlades : split;
    let slot;
    for (let j=0; j<limit; j++) {
      const k = (s.cursor[kind]+j)%limit;
      slot = (kind ? split : 0)+k;
      if (s.expiry[slot] <= s.tick) {
        s.cursor[kind] = (k+1)%limit;
        break;
      }
    }
    if (kind) {
      const grains = petals[natural ? stem.shed : Math.floor(random()*petals.length)];
      if (!grains?.length) return false;
      shape ??= new Float32Array(samples*8*detail());
      info = detach(item,grains,natural,shape);
      position = attachment(item,stem,info,clock,true);
      if (natural) stem.motion[9] = ++stem.shed;
    } else {
      const site = sites[Math.floor(random()*sites.length)];
      if (!site || item.bloom <= site.delay) return false;
      position = attachment(item,stem,site,clock);
    }
    const lifetime = Math.ceil((kind ? 4.7+random()*3.2 : 4.5+random()*5.5)/step);
    const mass = (kind ? info.mass : .37)*(.82+.36*random());
    const size = kind ? clamp(1.45 + info.size*(natural ? 2.2 : 10),1.55,3.65)
      : (1.06+random()*2.48)*Math.sqrt(scale)*(item.matrix ? 1.25 : 1);
    birth.set(position);
    birth[3] = -1;
    birth[7] = lifetime*step;
    birth.set([1,.69+.28*random(),.31+.32*random(),0,mass,kind ? 1.56 : .72,random(),size,0,0,natural ? kind*2 : kind,delay],8);
    s.expiry[slot] = s.tick+delay+lifetime;
    allocate().spawn(slot,birth,kind ? shape : null);
    return true;
  }

  // Frame layout in floats, shared with the CPU integrator and WGSL Frame.
  // 0..7 air, 8..19 cursor ray, 20..23 substeps, 24..35 padded rotation,
  // 36..47 camera and crop, 48..51 draw counts and point coverage.
  function advance(dt, config, items, seconds, pointer, pixels, morph = 0) {
    if (!config?.enabled || !items.length) {
      if (state) clear();
      return;
    }
    if (!state || state.seed !== config.seed || current.shedding !== config.shedding) {
      clear();
      state = initial(capacity,config.seed);
    }
    current = { ...config };
    const s = state, f = s.params;
    s.tier = chooseTier(s,config,dt,items.length,pixels,budgets);
    const [dust,leaves] = budgets[s.tier];
    const caps = [Math.round(dust*Math.min(1,config.density)),Math.min(leaves,config.maxPetals)];
    s.remainder = Math.min(MAX_STEPS*step,s.remainder+clamp(dt,0,.1)*config.speed);
    const steps = Math.floor(s.remainder/step);
    s.remainder -= steps*step;
    const angle = config.direction*Math.PI/180;
    const wind = config.wind*1.08;
    const target = [wind*Math.cos(angle),wind*Math.sin(angle),config.turbulence,config.gust,config.frequency,wind];
    const ease = 1-Math.exp(-steps*step*4);
    for (let i=0;i<6;i++) f[i] += ease*(target[i]-f[i]);
    f[6] = config.gravity;
    f[7] = config.drag;
    projectForce(f,pointer,config);

    const previous = s.stems;
    s.stems = items.map((item,i)=>{
      const id = item.flower.id, old = previous[keys.length ? keys.indexOf(item.matrix ?? item.flower) : i];
      const stem = old?.id === id ? old : newStem(id);
      bend(stem,item,config,f,s.clock,steps);
      // Release the spring while the outgoing flower disperses. The new
      // stem starts at rest, including when its root hangs from above.
      stem.motion[10] = 1-smooth(0,.92,morph);
      return stem;
    });
    keys = items.map(item=>item.matrix ?? item.flower);
    const sources = morph > 0 ? [] : items.flatMap((item,i)=>item.scene?.points.organs && item.bloom > .55 ? [i] : []);
    const counts = [s.pollen,s.petals];
    for (let j=0; j<steps && sources.length; j++) {
      for (const kind of [0,1]) {
        // Scene-wide rates grow sublinearly with the number of open flowers.
        const rate = kind ? config.petals : config.pollen*config.density;
        s.credit[kind] += rate*Math.sqrt(sources.length)*step;
        // Vary the interval between detachments without changing the mean
        // rate. Spend attempts even when saturated, avoiding a later burst.
        while (s.credit[kind] >= (kind ? s.nextPetal : 1)) {
          s.credit[kind] -= kind ? s.nextPetal : 1;
          if (kind) s.nextPetal = .42 + 1.16 * random();
          if (counts[kind] >= caps[kind]) continue;
          const i = sources[Math.floor(random()*sources.length)], item = items[i];
          if (random() > smooth(kind ? .87 : .55,1,item.bloom)) continue;
          if (kind && config.shedding === 'Natural' && item.bloom < .99) continue;
          if (emit(kind,i,item,seconds,j)) counts[kind]++;
        }
      }
    }
    s.tick += steps;
    let count = 0;
    for (let i=0;i<capacity;i++) {
      if (i === split) s.pollen = count;
      if (s.expiry[i] <= s.tick) continue;
      if ((i < split ? count >= caps[0] : count-s.pollen >= caps[1])) s.expiry[i] = 0;
      else s.ids[count++] = i;
    }
    s.petals = count-s.pollen;
    f.set([s.clock,steps,config.flutter,count],20);
    s.clock += steps*step;
    if (count) {
      driver.advance(f,s.ids,count);
      if (steps && gpu) dispatches++;
    }
  }

  function draw(pass, frame, port) {
    if (!state) return false;
    const s = state, f = s.params;
    for (let i=0;i<3;i++) f.set(frame.r.subarray(i*3,i*3+3),24+i*4);
    f.set([frame.focal,frame.aspect,frame.offset,frame.garden ? .5 : 1],36);
    f.set(port.crop,40);
    const [,,n] = budgets[s.tier];
    const diameter = Math.max(.55,port.h*port.crop[1]*frame.focal*(frame.garden ? .5 : 1)/2350);
    f.set([port.w,port.h,diameter,port.brightness,s.pollen,n*detail(),split,Math.sqrt(256/n)],44);
    if (!s.pollen && !s.petals) return false;
    if(port.light)f.set(port.light,52);else f.fill(0,52);
    driver.draw(pass,f,s.pollen+s.petals*n*detail());
    return true;
  }
  return {
    advance, draw, clear, copyFrom,
    get config() { return current; }, get snapshot() { return state; }, get driver() { return driver; },
    get enabled() { return !!state; },
    motion(index = 0) { return state?.stems[index]?.motion ?? zero; },
    get stats() {
      const s = state, [dust,blades] = budgets[s?.tier ?? 0];
      return {
        backend:gpu ? 'WebGPU compute' : 'WebGL · CPU',
        pollen:s?.pollen ?? 0, petals:s?.petals ?? 0, dispatches, step,
        budget:s ? Math.round(dust*Math.min(1,current.density))+Math.min(blades,current.maxPetals) : 0,
        quality:s ? choices.quality[s.tier+1] : 'Off',
        bytes:(driver?.bytes ?? 0)+(shape?.byteLength ?? 0)+(s ? s.ids.byteLength+s.expiry.byteLength+s.params.byteLength : 0),
      };
    },
  };
}
