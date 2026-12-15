import { add, mix3, norm, smooth, sub } from '../engine/math.js';
import { curve, fringe, oval, stem, stroke, surface, tint } from '../engine/botany.js';
import { orchidFrame } from './orchid.js';

const pearl = [1, 0.96, 0.96], blush = [1, 0.56, 0.77], berry = [0.73, 0.025, 0.31];

function moth(g, center, axis, size, roll, delay) {
  const { at, radial, column } = orchidFrame(center, axis, size, roll);
  // The dorsal sepal sits behind the two broad, overlapping wings.
  for (const [angle, length, width, wing] of [
    [Math.PI / 2, 1.02, 0.395, false], [-0.93, 0.91, 0.37, false], [Math.PI + 0.93, 0.91, 0.37, false],
    [0.26, 1.02, 0.57, true], [Math.PI - 0.26, 1.02, 0.57, true],
  ]) {
    const a = angle + g.rnd(-0.04, 0.04);
    const phase = g.rnd(-1, 1);
    g.petals(center, delay + (wing ? 0.12 : 0), (u, v) =>
      radial(a + v * (wing ? 0.9 : 1.1), (wing ? 0.22 : 0.29) * Math.sin(Math.PI * u) ** 0.61,
        0, 0.7 * u - 0.1 * v * v * u));
    const blade = (u, v) => {
      const span = Math.sin(Math.PI * u ** (wing ? 1.36 : 1.08)) ** (wing ? 0.54 : 0.65);
      const side = width * v * span;
      const lip = 0.018 * Math.sin(8 * v + phase) * u * u;
      const z = (wing ? 0.23 : -0.025) * Math.sin(2.57 * u) + 0.12 * span * v * v
        - 0.13 * u ** 4 + 0.045 * phase * side + lip;
      return radial(a, length * u + lip, side, z);
    };
    surface(g, wing ? 13700 : 7570, blade, (u, v) => {
      const rib = Math.cos(v * 29 + phase + 1.9 * u);
      const pink = (wing ? 0.42 : 0.57) * (1 - u) + 0.15 * Math.abs(v) + 0.054 * rib;
      const c = mix3(pearl, blush, pink);
      return tint(mix3(c, berry, 0.73 * (1 - smooth(0.04, 0.31, u))), 0.94 + 0.05 * rib);
    }, 0.66);
    fringe(g, blade, 78, 0.013, pearl);
    for (let j = -4; j <= 4; j++) stroke(g, t => blade(0.14 + 0.8 * t, j * 0.18), blush, 16);
  }

  // Two spotted side lobes guard the golden callus. The forked lower lip
  // projects toward the viewer and ends in a pair of curling tendrils.
  g.emerge(center, delay + 0.25);
  for (const sign of [-1, 1]) {
    const side = (u, v) => at(sign * (0.068 + 0.102 * Math.sin(2.15 * u) + 0.05 * v),
      -0.17 + 0.22 * u + 0.06 * v, 0.16 + 0.27 * u + 0.065 * v);
    surface(g, 1760, side, (u, v) => {
      const spots = Math.sin(31 * u) * Math.sin(13 * v) > 0.51;
      return spots ? [0.39, 0.013, 0.12] : mix3([1, 0.69, 0.068], blush, u);
    }, 0.75);
    stroke(g, t => at(sign * (0.076 + 0.094 * Math.sin(3.65 * t)), -0.48 + 0.21 * t, 0.5 + 0.04 * t), pearl, 30);
  }
  surface(g, 4270, (u, v) => at(0.18 * v * Math.sin(Math.PI * u ** 1.6) ** 0.48,
    -0.074 - 0.47 * u + 0.06 * (1 - v * v) * u ** 3, 0.17 + 0.37 * Math.sin(u * 1.91) + 0.07 * v * v),
  (u, v) => mix3(berry, pearl, smooth(0.68, 1, Math.max(u, Math.abs(v)))), 0.76);
  column(g, 1);
  for (const sign of [-1, 1]) {
    oval(g, at(0.035 * sign, -0.16, 0.41), [sign * 0.25, 1, -0.4],
      0.036 * size, 0.079 * size, [1, 0.71, 0.09], 340);
  }
  g.endPart();
}

export const phalaenopsis = {
  id: 'phalaenopsis', name: 'Moth orchid', species: 'Phalaenopsis', seed: 6241,
  pointCapacity: 301000,
  view: { halfWidth: 2.19, halfHeight: 2.34, offset: 0.04, breeze: 0.56, lineAlpha: 0.28, pointSize: 2.54 },
  generate(g) {
    const root = [-0.43, -1.75, -0.23];
    const spike = curve(root, [-1.53, 2.92, -0.38], [1.81, 0.55, -0.25]);
    stem(g, spike, 0.036, 0.013, 12700, [0.2, 0.37, 0.14], [0.43, 0.53, 0.17]);
    for (const [sign, reach, rise, drop, depth] of [
      [-1, 1.25, 0.62, 0.13, 0.04], [1, 1.68, 0.52, 0.08, -0.12],
      [-1, 1.01, 0.23, 0.37, 0.58], [1, 1.26, 0.16, 0.28, 0.67], [1, 0.89, 0.81, -0.18, -0.29],
    ]) {
      const blade = (u, v) => {
        const w = 0.32 * Math.sin(Math.PI * u ** 1.31) ** 0.57;
        return add(root, [sign * reach * u, rise * Math.sin(Math.PI * 0.86 * u) - drop * u + w * (0.69 * v + v * v * 0.2),
          u * depth + w * v]);
      };
      g.foliage(root);
      surface(g, 7850, blade, (u, v) => mix3([0.028, 0.19, 0.098], [0.26, 0.58, 0.17],
        0.48 * u + 0.31 * (1 - Math.abs(v)) + 0.19 * Math.cos(3 * v)), 0.61);
      stroke(g, t => blade(t, 0), [0.47, 0.65, 0.26], 32);
      g.foliage();
    }
    const spray = [
      [0.35, [-1.19, 0.45, 0.1], [-0.51, 0.12, 1], 0.65, 0.28],
      [0.5, [-0.63, 1.35, 0.07], [-0.22, 0.25, 1], 0.66, 0.13],
      [0.72, [0.36, 1.15, 0.33], [0.27, -0.09, 1], 0.69, -0.12],
      [0.86, [1.24, 0.65, 0.21], [0.59, -0.13, 0.94], 0.58, -0.24],
    ];
    for (const [t, center, axis, size, roll] of spray) {
      const start = spike(t);
      stem(g, curve(start, add(start, [0.05, 0.2, 0.13]), center), 0.017, 0.029, 960);
      moth(g, center, axis, size, roll, (t - 0.35) * 0.57);
    }
    for (const t of [0.965, 1]) {
      const end = add(spike(t), [0.105, t === 1 ? -0.32 : -0.72, 0.12]);
      stem(g, curve(spike(t), add(spike(t), [0.1, 0, 0]), end), 0.015, 0.012, 440);
      oval(g, end, norm(sub(end, spike(t))), 0.088, 0.127, [0.68, 0.73, 0.33], 1100);
    }
  },
};
