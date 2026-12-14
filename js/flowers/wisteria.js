import { TAU, add, frame, mix3, scale, smooth } from '../engine/math.js';
import { GOLDEN_ANGLE, curve, stem, leaf, surface, oval, stroke, tint } from '../engine/botany.js';

const lavender = [0.8, 0.65, 1], violet = [0.48, 0.21, 0.82];

function floret(g, center, axis, size, light, drop) {
  const fr = frame(center, axis);
  const at = (x, y, z) => fr.pt([x * size, y * size, z * size]);
  // Upright standard with a pale nectar guide. The two smaller wings
  // turn down around a much darker projecting keel.
  const standard = (u, v) => {
    const span = Math.sin(Math.PI * u ** 1.27) ** 0.53;
    return at(0.69 * span * v, u, 0.24 * span * (1 - v * v) - 0.29 * u ** 3);
  };
  const delay = 0.65 * drop;
  g.petals(center, delay, (u, v) => {
    const r = 0.25 * Math.sin(Math.PI * u) ** 0.6;
    return at(r * Math.sin(v * 2.7), r * Math.cos(v * 2.7) - 0.23 * u, 0.77 * u);
  });
  surface(g, Math.round(3900 * size), standard, (u, v) => {
    const center = (1 - smooth(0.15, 0.63, u)) * (1 - smooth(0.08, 0.64, Math.abs(v)));
    const c = mix3(lavender, [0.54, 0.31, 0.93], 0.54 * Math.abs(v) + 0.2 * u);
    return tint(mix3(c, [1, 0.98, 0.69], center), light);
  }, 0.7);
  for (const sign of [-1, 1]) {
    const wing = (u, v) => {
      const span = Math.sin(Math.PI * u) ** 0.66;
      return at(sign * (0.14 + 0.18 * v) * span, -0.59 * u, 0.69 * u + 0.2 * span * v);
    };
    g.petals(center, 0.1 + delay, (u, v) =>
      at(sign * 0.13 * Math.sin(Math.PI * u), -u * 0.24, 0.6 * u + 0.07 * v));
    surface(g, Math.round(900 * size), wing, (u, v) =>
      tint(mix3([0.31, 0.08, 0.7], lavender, 0.52 * u + 0.25 * v), light));
  }
  g.emerge(center, 0.12 + delay);
  g.pollen(at(0, -0.31, 0.34));
  oval(g, at(0, -0.31, 0.34), fr.dir([0, -0.6, 1]), size * 0.17, size * 0.41, violet, 96);
}

export const wisteria = {
  id: 'wisteria', name: 'Wisteria', species: 'Wisteria floribunda', seed: 88942,
  pointCapacity: 338000,
  view: { halfWidth: 2.48, halfHeight: 2.45, offset: -0.04, pointSize: 2.44, lineAlpha: 0.7, swing: 0.051, breeze: 0.47 },
  generate(g) {
    const vine = curve([-2.1, 1.6, -0.28], [-0.4, 0.98, 0.12], [1.88, 1.56, -0.25]);
    stem(g, vine, 0.062, 0.019, 13300, [0.25, 0.14, 0.07], [0.4, 0.52, 0.18]);
    for (const [t, sign] of [[0.19, 1], [0.41, -1], [0.59, 1], [0.82, -1], [0.935, -1]]) {
      const root = vine(t);
      const shoot = curve(root, add(root, [0.17 * sign, 0.39, 0.12]), add(root, [0.61 * sign, 0.29, 0.19]));
      stem(g, shoot, 0.014, 0.006, 630);
      for (let j = 1; j < 4; j++) for (const side of [-1, 1]) {
        const p = shoot(j * 0.28);
        leaf(g, p, add(p, [sign * 0.29, side * 0.15, g.rnd(-0.18, 0.16)]), 0.081, 1060,
          { arch: side * 0.029, tilt: side * 0.5 });
      }
    }

    // Racemes open from the top down. The lowest buds stay tightly closed.
    for (const [t, length, depth, bend] of [
      [0.14, 1.92, -0.21, -0.21], [0.3, 2.65, 0.15, 0.08], [0.46, 1.86, -0.28, -0.05],
      [0.62, 2.76, 0.32, -0.2], [0.77, 2.32, -0.25, 0.06], [0.9, 1.56, 0.28, 0.18],
    ]) {
      const root = vine(t), phase = g.rand() * TAU;
      const at = u => add(root, [bend * u + 0.043 * Math.sin(u * 7), -length * u, depth * Math.sin(u * 2.24)]);
      stem(g, at, 0.008, 0.003, Math.ceil(700 * length), [0.31, 0.44, 0.1], [0.6, 0.65, 0.27]);
      const n = Math.round(length * 20);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.6) / n, a = phase + i * GOLDEN_ANGLE + g.rnd(-0.24, 0.24);
        const axis = [Math.cos(a), -0.24 - u * 0.7, Math.sin(a)];
        const size = 0.252 * (1 - 0.48 * u) * g.rnd(0.77, 1.15);
        const origin = at(u);
        const center = add(origin, scale(axis, (1 - u * u) * 0.212 + 0.047));
        const stalk = curve(origin, add(mix3(origin, center, 0.62), [0, 0.043, 0]), center);
        stroke(g, stalk, [0.61, 0.64, 0.28], 6);
        g.colouredBud();
        if (u > 0.81) {
          oval(g, center, axis, 0.32 * size, 0.57 * size, mix3(violet, lavender, g.rand()), 335);
        } else {
          floret(g, center, axis, size, g.rnd(0.79, 1.11) + 0.19 * axis[2], u);
        }
        g.endPart();
      }
    }
  },
};
