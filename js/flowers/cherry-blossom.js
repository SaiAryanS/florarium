import { TAU, add, frame, mix3, norm, scale, smooth, sub } from '../engine/math.js';
import { polar, curve, stem, surface, oval, stroke, fringe } from '../engine/botany.js';

const bark = [0.31, 0.16, 0.125], twig = [0.53, 0.27, 0.19];
const bud = [1, 0.44, 0.61], blush = [1, 0.88, 0.9], throat = [0.72, 0.05, 0.29];

// A spoon-shaped blade with a split lip. The same surface is used in flight.
function blade(u, v, length) {
  const span = Math.sin(Math.PI * u ** 1.34) ** 0.54;
  const notch = 0.134 * u ** 5 * Math.exp(-19 * (v * span) ** 2);
  return [length * (u - notch), length * 0.426 * span * v,
    length * (0.19 * u + 0.11 * u * u + 0.15 * span * v * v + 0.025 * Math.cos(8 * v) * u)];
}

function blossom(g, center, axis, length) {
  const fr = frame(center, axis), phase = g.rnd(0, TAU);
  oval(g, fr.pt([0, 0, -0.055]), axis, 0.054, 0.09, [0.53, 0.14, 0.2], 220);
  const delay = 0.18 * (1 + Math.sin(3 * center[0] - 2 * center[1]));
  for (let i = 0; i < 5; i++) {
    const a = phase + i * TAU / 5 + g.rnd(-0.065, 0.065);
    const l = length * g.rnd(0.89, 1.11), cup = g.rnd(-0.06, 0.09);
    const at = (u, v) => {
      const [r, side, z] = blade(u, v, l);
      return fr.pt(polar(a, r, z + cup * u * u + side * 0.19, side));
    };
    g.petals(center, delay + 0.014 * i, (u, v) => {
      const r = 0.28 * l * Math.sin(Math.PI * u ** 1.18) ** 0.62;
      return fr.pt(polar(a + 0.76 * v + 0.34 * u, r, 0.69 * l * u));
    });
    surface(g, 1550, at, (u, v) => {
      const veins = 0.08 * Math.sin(19 * v + u * 2) * (1 - u);
      const c = mix3(throat, blush, smooth(0.01, 0.56, u + veins));
      return mix3(c, [1, 0.69, 0.78], smooth(0.68, 1, Math.abs(v)) * 0.7);
    }, 0.73);
    fringe(g, at, 26, 0.019, blush);
  }
  g.emerge(center, 0.29 + delay);
  for (let i = 0; i < 23; i++) {
    const a = i * TAU / 23 + phase, r = g.rnd(0.13, 0.38) * length, h = g.rnd(0.32, 0.55) * length;
    const at = t => fr.pt(polar(a, r * t ** 1.6, h * t));
    stroke(g, at, [1, 0.92, 0.71], 6);
    g.pollen(at(1));
    oval(g, at(1), axis, 0.006, 0.01, [1, 0.7, 0.19], 20);
  }
  g.endPart();
}

export const cherryBlossom = {
  id: 'cherry-blossom', name: 'Cherry blossom', species: 'Prunus × yedoensis', seed: 40791,
  pointCapacity: 285000,
  view: { halfWidth: 2.28, halfHeight: 2.27, offset: -0.06, breeze: 0.6, pointSize: 2.45, lineAlpha: 0.88 },
  generate(g) {
    function branch(a, b, c, r, tip) {
      const at = curve(a, b, c);
      const length = Math.hypot(...sub(c, a));
      stem(g, at, r, tip, Math.ceil(length * r * 84000), bark, twig);
      for (let i = 0; i < 8; i++) {
        const t = g.rnd(0.07, 0.95);
        oval(g, at(t), sub(c, a), (r + (tip - r) * t) * 1.35, r * 0.55, bark, 55);
      }
      return c;
    }

    const fork = branch([-1.75, -3.18, -0.37], [-1.53, -1.32, -0.21], [-0.82, -0.51, -0.06], 0.105, 0.071);
    const middle = branch(fork, [-0.39, -0.02, 0], [0.26, 0.21, -0.09], 0.076, 0.049);
    const top = branch(middle, [0.67, 0.8, -0.08], [0.82, 1.34, -0.1], 0.047, 0.014);
    const right = branch(middle, [0.74, 0.19, -0.02], [1.49, 0.6, 0.01], 0.039, 0.014);
    const low = branch(fork, [-0.05, -0.88, -0.1], [0.74, -0.66, 0.09], 0.046, 0.015);
    const left = branch(fork, [-1.08, -0.19, -0.13], [-1.21, 0.48, -0.04], 0.047, 0.027);
    const high = branch(left, [-0.94, 0.92, -0.18], [-0.48, 1.19, -0.07], 0.025, 0.011);
    const groups = [[fork, 3], [middle, 4], [top, 3], [right, 3], [low, 4], [left, 4], [high, 3]];

    for (const [origin, count] of groups) {
      const phase = g.rnd(0, TAU);
      for (let i = 0; i < count + 2; i++) {
        const closed = i >= count;
        const a = phase + (i + (closed ? 0.5 : 0)) * TAU / count + g.rnd(-0.26, 0.26);
        const axis = norm(polar(a, g.rnd(0.1, 1.09), g.rnd(0.53, 1.2)));
        const center = add(origin, polar(a, closed ? 0.45 : g.rnd(0.17, 0.31), closed ? 0.05 : g.rnd(0.06, 0.42)));
        const ctrl = add(mix3(origin, center, 0.59), [0, 0.088, -0.12]);
        stem(g, curve(origin, ctrl, center), 0.013, 0.009, 370, twig, [0.69, 0.36, 0.22]);
        if (closed) {
          oval(g, center, axis, 0.061, 0.105, bud, 560);
          oval(g, sub(center, scale(axis, 0.075)), axis, 0.049, 0.05, throat, 120);
        } else {
          blossom(g, center, axis, g.rnd(0.26, 0.36));
        }
      }
    }

    [left, right, high, middle, top].forEach((anchor, i) => {
      const length = g.rnd(0.16, 0.24);
      for (let k = 0; k < 740; k++) {
        const u = g.rand(), p = blade(u, g.rnd(-1, 1), length);
        p[0] -= length * 0.5;
        g.fallingPoint(p, mix3(bud, blush, u), anchor, i / 5);
      }
    });
  },
};
