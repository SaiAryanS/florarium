import { TAU, add, sub, scale, norm, frame, mix3, smooth } from '../engine/math.js';
import { curve, stem, leaf, surface, stroke, oval, tint } from '../engine/botany.js';

const ultramarine = [0.105, 0.13, 0.84], violet = [0.39, 0.27, 0.98];
const cream = [1, 0.93, 0.52], pearl = [0.91, 0.94, 1];

function bloom(g, origin, direction, length, roll) {
  const fr = frame(origin, direction);
  const ca = Math.cos(roll), sa = Math.sin(roll);
  const local = (x, y, z) => fr.pt(scale([x * ca - y * sa, x * sa + y * ca, z], length));
  const phase = g.rand() * TAU;
  // The broad standard unfurls from a rolled tube, then the wings separate.
  const delay = (1.1 - length) * 0.76;
  g.petals(origin, delay, (u, v) => {
    const t = Math.sqrt(u), a = Math.PI * v + 1.42 * t;
    const r = 0.158 * Math.sin(Math.PI * t) ** 0.62;
    return local(r * Math.sin(a), r * Math.cos(a) - 0.44 * t * t, 0.86 * t);
  });
  // The inverted flower presents its large standard below the keel.
  // Radiating folds deepen as they approach the scalloped margin.
  const fan = (r, a) => {
    const fold = 0.028 * Math.cos(a * 21 + phase + 1.4 * r) + 0.014 * Math.cos(13 * a - r);
    const w = r * (1 + r ** 3 * (0.48 * fold + 0.021 * Math.sin(a * 7)));
    const x = w * 0.68 * Math.sin(a);
    const y = w * (0.75 * Math.cos(a) - 0.4);
    const z = 0.35 * Math.sin(r * 2.64) + fold * r ** 1.5 + 0.39 * x * x + 0.16 * y
      + 0.067 * Math.cos(4 * a + phase) * r * r;
    return local(x, y, z);
  };
  const count = Math.round(69500 * length * length);
  surface(g, count, (u, v) => fan(Math.sqrt(u), Math.PI * v), (u, v) => {
    const r = Math.sqrt(u), a = v * Math.PI;
    const seam = Math.cos(a * 21 + phase + 1.4 * r);
    const blue = mix3(ultramarine, violet, 0.19 + r * 0.48 + 0.19 * seam);
    const guide = smooth(0.73, 0.91, Math.abs(v)) * (1 - smooth(0.26, 0.59, r + 0.034 * seam));
    const throat = mix3(cream, pearl, smooth(0.11, 0.35, r));
    return tint(mix3(blue, throat, guide), 0.82 + 0.19 * r + 0.11 * seam);
  }, 0.58);
  for (let i = 0; i < 44; i++) {
    const a = i * TAU / 44;
    stroke(g, t => fan(0.19 + 0.8 * t, a + 0.038 * t), [0.53, 0.57, 1], 25);
  }
  stroke(g, t => fan(1, TAU * t), [0.61, 0.52, 1], 170);

  // Pair of folded wings and a projecting central beak.
  for (const side of [-1, 1]) {
    const wing = (u, v) => {
      const span = Math.sin(Math.PI * u) ** 0.63;
      const ridge = Math.sin(Math.PI * (v + 1) * 0.5);
      return local(side * (0.235 * span * (0.55 + 0.57 * v) + 0.028 * u),
        0.385 * u + 0.071 * ridge * span + 0.075 * v * span,
        0.14 + 0.44 * u + 0.12 * span + 0.13 * ridge * span - 0.06 * v);
    };
    g.petals(origin, 0.24 + delay, (u, v) =>
      local(side * 0.113 * Math.sin(Math.PI * u), -0.27 * u + 0.062 * v, 0.66 * u));
    surface(g, Math.round(count * 0.08), wing, (u, v) => {
      const pale = (1 - smooth(0.04, 0.72, u)) * (1 - smooth(-0.6, 0.85, v));
      return mix3(mix3(ultramarine, violet, 0.36 + 0.33 * v), pearl, pale);
    });
    stroke(g, t => wing(t, 1), violet, 28);
  }
  g.emerge(origin, 0.38 + delay);
  g.pollen(local(0, 0.15, 0.38));
  surface(g, Math.round(3600 * length), (u, v) =>
    local(0.084 * v * Math.sin(Math.PI * u) ** 0.59, 0.38 * u - 0.09 * v * v, 0.19 + u * 0.48 - v * v * 0.075),
  u => mix3(cream, violet, smooth(0.22, 0.88, u)));
  g.endPart();
}

export const butterflyPea = {
  id: 'butterfly-pea', name: 'Butterfly pea', species: 'Clitoria ternatea', seed: 27564,
  pointCapacity: 318000,
  view: { halfWidth: 1.86, halfHeight: 2.38, offset: 0.02, pointSize: 2.63, lineAlpha: 0.48, breeze: 0.58 },
  generate(g) {
    const vine = t => [0.23 * Math.sin(7.6 * t - 0.5) - 0.08, -2.71 + t * 4.55, -0.37 + 0.18 * Math.cos(t * 6)];
    stem(g, vine, 0.031, 0.012, 12300);
    const tendril = t => {
      const a = 31 * t, wide = 0.096 * (1 - smooth(0.89, 1, t));
      return add(vine(t), [wide * Math.sin(a), 0, wide * Math.cos(a)]);
    };
    stem(g, tendril, 0.014, 0.008, 3800);
    const tip = vine(1);
    oval(g, tip, [0.5, 0.8, 0.12], 0.066, 0.15, [0.29, 0.24, 0.74], 1580);
    oval(g, add(tip, [-0.044, -0.078, 0]), [0.5, 0.8, 0.12], 0.072, 0.1, [0.33, 0.58, 0.13], 870);

    for (const [t, sign] of [[0.19, -1], [0.32, 1], [0.54, -1], [0.79, 1], [0.884, -1]]) {
      const start = vine(t);
      const shoot = curve(start, add(start, [sign * 0.52, 0.43, 0]), add(start, [sign * 0.99, 0.17, 0.18]));
      stem(g, shoot, 0.015, 0.007, 880);
      for (const side of [-1, 1]) {
        const p = shoot(0.52);
        leaf(g, p, add(p, [sign * 0.39, side * 0.3, 0.13]), 0.167, 3900, { arch: 0.06, tilt: side * 0.31 });
      }
      leaf(g, shoot(1), add(shoot(1), [sign * 0.47, -0.22, 0.18]), 0.168, 4280);
    }
    for (const [t, origin, axis, size, roll] of [
      [0.82, [-0.56, 1.02, 0.09], [-0.18, 0.13, 1], 1.07, -0.25],
      [0.66, [0.64, 0.32, 0.02], [0.58, -0.03, 0.85], 0.88, 0.53],
      [0.44, [-0.38, -0.67, 0.21], [-0.29, -0.24, 0.95], 0.79, -0.36],
    ]) {
      const neck = sub(origin, scale(norm(axis), 0.2));
      stem(g, curve(vine(t), neck, origin), 0.022, 0.032, 1440);
      oval(g, neck, axis, 0.07, 0.21, [0.34, 0.56, 0.14], 1090);
      bloom(g, origin, axis, size, roll);
    }
  },
};
