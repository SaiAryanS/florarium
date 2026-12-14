import { clamp, smooth, mix3 } from '../engine/math.js';
import { step } from './settings.js';

// Root height, compliance, spring frequency, damping ratio, flutter, relative mass.
const response = {
  lily: [ -2.5, .27, 5, .68, .015, 1 ],
  'spider-lily': [ -3.3, .32, 6, .57, .034, .72 ],
  rose: [ -2.7, .19, 4.5, .76, .012, 1.24 ],
  lotus: [ -2.7, .10, 3.6, .91, .009, 1.16 ],
  'cherry-blossom': [ -3.18, .24, 7.6, .56, .031, .56 ],
  sunflower: [ -2.85, .12, 3.4, .86, .015, .94 ],
  wisteria: [ 1.60, .43, 3.8, .45, .018, .61 ],
  'butterfly-pea': [ -2.71, .33, 6.3, .65, .026, .78 ],
  phalaenopsis: [ -1.75, .32, 4.7, .6, .012, 1.07 ],
  cattleya: [ -2.62, .28, 4.2, .72, .022, 1.13 ],
  dendrobium: [ -2.59, .37, 5.3, .54, .019, .84 ],
};

export function newStem(id) {
  return { id, motion: new Float32Array(12), velocity: [0,0,0], secondary: [0,0,0], shed: 0 };
}

// Three travelling shear waves form a divergence-free eddy field. A moving
// pressure maximum adds a local gust. Keep in step with air() in gpu.js.
export function air(x, y, z, time, params, out) {
  const [wx, wz, turbulence, gust, frequency, wind] = params;
  const phase = time * frequency * 6.283185 - x * 0.95 - z * 0.72 + y * 0.31;
  const pulse = Math.max(0, Math.sin(phase));
  const speed = (0.78 + clamp(y * .11, -.3, .32)) * (1 + gust * pulse ** 4);
  const eddy = turbulence * wind;
  out[0] = wx * speed + eddy * Math.sin(1.8*z + y*1.17 - time*1.26);
  out[1] = eddy * .52 * Math.sin(x*1.68 - z*.84 + time*.87);
  out[2] = wz * speed + eddy * Math.cos(y*1.21 - x*1.9 + time*1.12);
  if (!params[11]) return;
  // Closest point on the cursor ray at this particle's depth.
  const a = params[12], b = params[13], c = params[14];
  const dx = params[8]-x, dy = params[9]-y, dz = params[10]-z;
  const v = dx*a + dy*b + dz*c;
  const i = dx - v*a, j = dy - v*b, k = dz - v*c;
  const r = Math.sqrt(i*i+j*j+k*k);
  const gain = params[19] * 3.6 * (1 - smooth(0, params[15], r));
  if (!gain) return;
  const mode = params[11], f = gain / Math.max(r, .08);
  if (mode === 4) {
    out[0] += params[16]*gain; out[1] += params[17]*gain; out[2] += params[18]*gain;
  } else if (mode === 3) {
    out[0] += (b*k-c*j)*f; out[1] += (c*i-a*k)*f; out[2] += (a*j-b*i)*f;
  } else {
    const sign = mode === 1 ? -f : f;
    out[0] += i*sign; out[1] += j*sign; out[2] += k*sign;
  }
}

const world = ([x,y,z], m) => m ? [0,1,2].map(i => m[i]*x + m[i+4]*y + m[i+8]*z + m[i+12]) : [x,y,z];
const wind = [0,0,0];
export function bend(stem, item, config, params, clock, steps) {
  const [root, compliance, omega, damping, flutter] = response[stem.id];
  const m = item.matrix, state = stem.motion;
  const pos = world([0, root > 0 ? -.75 : .72, 0], m);
  state[3] = root;
  state[10] = 1;
  state[11] = (root > 0 ? -1 : 1) / (Math.abs(root) + .62);
  for (let n = 0; n < steps; n++) {
    air(...pos, clock + n * step, params, wind);
    for (let i = 0; i < 3; i++) {
      const k = 4*i;
      const force = m ? (wind[0]*m[k]+wind[1]*m[k+1]+wind[2]*m[k+2]) / item.scale : wind[i];
      const goal = clamp(force, -1.65, 1.65) * compliance * config.flexibility;
      // Semi-implicit damped oscillators, the head follows the stem with lag.
      const v = stem.velocity[i] += step * (omega*omega*(goal - state[i]) - 2*damping*omega*stem.velocity[i]);
      state[i] += v*step;
      const w = stem.secondary[i] += step * (1.6*omega*omega*(.24*state[i] - state[i+4]) - omega*stem.secondary[i]);
      state[i+4] += w*step;
    }
    state[7] += .08 * (flutter * config.flexibility * Math.min(2, Math.hypot(...wind)) - state[7]);
  }
  state[8] = clock + steps * step;
  if (item.bloom < .5 || config.shedding !== 'Natural') stem.shed = 0;
  state[9] = stem.shed;
}

// Match the vertex shader's pendulum, breathing and spring displacement
// at a botanical site. Independent sub-pixel grain shimmer stays on the plant.
function flow(p, t, k, shift, amount) {
  const [x,y,z] = p.map(v => v*k + shift);
  p[0] += amount * (Math.sin(y*1.9+t*.55)+.6*Math.sin(z*3.1+x*1.3+t*.37));
  p[1] += amount * (Math.sin(x*2.2+t*.47+1.7)+.6*Math.sin(z*2.7-t*.41+y*.9));
  p[2] += amount * (Math.sin(x*2.9+y*1.1+t*.43)+.6*Math.sin(y*2.5-t*.52));
}
export function attachment(item, stem, site, seconds, petal = false) {
  const { origin, position, delay } = site;
  const view = item.flower.view ?? {}, t = seconds + (item.phase ?? 0);
  const p = petal ? position.slice() : mix3(origin, position, smooth(delay, Math.min(1,.78+.7*delay),item.bloom));
  const rest = p.slice();
  if (view.swing) {
    const angle = .97*t + .85*p[0] + p[2], drop = Math.max(0,1.44-p[1])*view.swing;
    p[0] += drop*Math.sin(angle);
    p[2] += drop*.52*Math.cos(angle);
  }
  flow(p,t,1,0,.045*(view.breeze ?? 1));
  flow(p,t*1.9,3.7,4,.012*(view.breeze ?? 1));
  const m = stem.motion, reach = clamp((rest[1]-m[3])*m[11]);
  const wave = Math.sin(m[8]*5.2+p[0]*5+p[2]*3+p[1]*1.7);
  const flutter = [.3*wave, wave, Math.cos(4*p[1]+3.7*m[8]+p[2])];
  for (let i = 0; i < 3; i++) {
    p[i] = rest[i]+(p[i]-rest[i])*smooth(0,.14,reach);
    p[i] += reach*reach*(m[i]+m[i+4]*reach+m[7]*(petal ? 1 : .65)*flutter[i]);
  }
  return world(p, item.matrix);
}

// Preserve the actual sampled blade, surface colour and model orientation.
export function detach(item, grains, natural, target) {
  const length = grains.length/6, center = [0,0,0], tint = item.colour && parseInt(item.colour.slice(1),16);
  for (let i = 0; i < grains.length; i += 6) for (let k = 0; k < 3; k++) center[k] += grains[i+k]/length;
  let radius = 0;
  for (let i = 0; i < grains.length; i += 6) radius = Math.max(radius,
    Math.hypot(grains[i]-center[0],grains[i+1]-center[1],grains[i+2]-center[2]));
  const scale = natural ? 1 : Math.min(1, .19 / Math.max(radius, .01));
  const from = world(center,item.matrix);
  const rgb = [(tint>>16)/255, ((tint>>8)&255)/255, (tint&255)/255];
  for (let i = 0; i < target.length; i += 8) {
    const j = (i/8 % length)*6;
    const [x,y,z,r,g,b] = grains.subarray(j,j+6);
    const p = world([x,y,z],item.matrix), peak = Math.max(r,g,b);
    const dye = .18+.82*Math.sqrt(1-Math.min(r,g,b)/Math.max(.001,peak));
    for (let k = 0; k < 3; k++) {
      target[i+k] = (p[k]-from[k])*scale;
      const c = grains[j+k+3];
      target[i+k+4] = item.colour ? .06*c + .94*peak*(1-dye+rgb[k]*dye) : c;
    }
  }
  return { position:center, mass:response[item.flower.id][5], size:scale*radius*(item.scale ?? 1) };
}
