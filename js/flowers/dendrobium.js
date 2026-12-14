import { add, mix3, smooth, sub } from '../engine/math.js';
import { curve, stem, surface, leaf, oval, stroke, tint } from '../engine/botany.js';
import { orchidFrame } from './orchid.js';

const violet = [0.57, 0.19, 0.87], frost = [1, 0.97, 1];

function floret(g, center, axis, size, roll, delay) {
  const { at, radial, column } = orchidFrame(center, axis, size, roll);
  for (const [a, lateral] of [
    [Math.PI / 2, false], [-0.59, false], [Math.PI + 0.59, false],
    [0.39, true], [Math.PI - 0.39, true],
  ]) {
    const length = g.rnd(0.86, 1.05), width = lateral ? 0.265 : 0.154;
    const twist = g.rnd(-0.43, 0.43);
    const blade = (u, v) => {
      const w = width * Math.sin(Math.PI * u ** (lateral ? 1.44 : 1.22)) ** (lateral ? 0.59 : 0.88);
      return radial(a, length * u, w * v + twist * u * u * 0.23,
        (lateral ? 0.155 : -0.03) * Math.sin(3 * u) + w * (0.53 * v * v + v * twist) - 0.144 * u ** 4);
    };
    g.petals(center, delay + (lateral ? 0.085 : 0), (u, v) => {
      const r = 0.24 * Math.sin(Math.PI * u ** 1.38) ** 0.77;
      return radial(a + v * 0.89, r, 0, 0.73 * u);
    });
    surface(g, lateral ? 3750 : 2250, blade, (u, v) => {
      const seam = Math.pow(Math.cos(11 * v + u), 8);
      const colour = mix3(frost, violet, 0.15 * seam + 0.76 * smooth(0.45, 1, u) + 0.068 * Math.abs(v));
      return tint(colour, lateral ? 1.04 : 0.92);
    }, 0.69);
    for (const v of [-0.5, 0, 0.5]) stroke(g, t => blade(t, v), [0.81, 0.69, 1], 12);
  }
  // A cupped, almost circular lip with a violet eye and a fine white rim.
  g.emerge(center, delay + 0.19);
  const lip = (u, v) => {
    const w = 0.336 * Math.sin(Math.PI * u ** 1.24) ** 0.56;
    return at(w * v, -0.84 * u + w * 0.21 * v * v, 0.048 + 0.41 * Math.sin(2.48 * u)
      + w * v * v * (1.24 - u) + 0.021 * Math.sin(22 * v) * u);
  };
  surface(g, 5240, lip, (u, v) => {
    const d = (u - 0.47) ** 2 * 3.7 + v * v;
    const eye = mix3([0.27, 0.018, 0.26], [0.79, 0.085, 0.72], smooth(0.07, 0.34, d));
    return mix3(eye, frost, smooth(0.26, 0.81, d + 0.054 * Math.cos(20 * v)));
  }, 0.67);
  column(g, 1.13);
  g.endPart();
}

function cane(g, root, apex, bend, segments) {
  const spine = curve(root, add(mix3(root, apex, 0.52), [bend, 0.19, -0.23]), apex);
  for (let i = 0; i < segments; i++) {
    const start = spine(i / segments), end = spine((i + 1) / segments);
    const width = 0.052 - 0.029 * i / segments;
    const joint = sub(end, start);
    stem(g, t => mix3(start, end, t), width, width * 0.91, 1060,
      [0.21, 0.38, 0.1], [0.54, 0.64, 0.22]);
    oval(g, start, joint, 1.19 * width, 0.025, [0.56, 0.49, 0.21], 280);
    if (i < 4) {
      const sign = i % 2 ? 1 : -1;
      const tip = add(start, [sign * g.rnd(0.66, 1.08), g.rnd(0.2, 0.57), g.rnd(-0.22, 0.3)]);
      leaf(g, start, tip, 0.126, 3820, { tilt: sign * 0.29, arch: 0.26 });
    }
  }
  // Short racemes alternate sides and open progressively up the canes.
  for (let i = 4; i < segments; i++) {
    const sign = (i % 2 ? 1 : -1) * Math.sign(bend);
    const root = spine(i / segments);
    const center = add(root, [sign * g.rnd(0.23, 0.38), 0.12, g.rnd(0.17, 0.38)]);
    const axis = [sign * g.rnd(0.16, 0.76), g.rnd(-0.27, 0.36), 1];
    stem(g, curve(root, add(root, [sign * 0.19, 0.15, 0.01]), center), 0.016, 0.022, 440);
    floret(g, center, axis, g.rnd(0.33, 0.434), g.rnd(-0.41, 0.41),
      0.059 * (i - 4) + (bend < 0 ? 0 : 0.16));
  }
  for (const sign of [-1, 1]) {
    const axis = [sign * (sign === -1 ? 0.45 : 1.09), 0.85, 0.16];
    const end = add(apex, [0.14 * sign, sign === -1 ? 0.18 : 0.058, 0.04]);
    stem(g, t => mix3(apex, end, t), 0.014, 0.012, 250);
    g.colouredBud();
    oval(g, end, axis, 0.06, sign === -1 ? 0.097 : 0.122, [0.83, 0.54, 0.86], 750);
    g.endPart();
  }
}

export const dendrobium = {
  id: 'dendrobium', name: 'Dendrobium orchid', species: 'Dendrobium', seed: 45512,
  pointCapacity: 305000,
  view: { halfWidth: 1.94, halfHeight: 2.55, offset: -0.045, breeze: 0.58, lineAlpha: 0.41, pointSize: 2.37 },
  generate(g) {
    cane(g, [-0.17, -2.59, -0.18], [-0.84, 1.94, -0.17], -0.46, 10);
    cane(g, [0.069, -2.54, 0.16], [0.71, 1.46, -0.11], 0.34, 9);
  },
};
