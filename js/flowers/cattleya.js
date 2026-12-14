import { mix3, smooth, TAU } from '../engine/math.js';
import { curve, leaf, stem, surface, fringe, stroke, tint, oval } from '../engine/botany.js';
import { orchidFrame } from './orchid.js';

const mauve = [0.78, 0.31, 0.94], lavender = [1, 0.78, 1], wine = [0.57, 0.009, 0.27];

function corsage(g, center) {
  const { at, radial, column } = orchidFrame(center, [-0.14, 0.14, 1], 1.47, -0.09);
  for (const [angle, broad] of [
    [Math.PI / 2, false], [-0.68, false], [Math.PI + 0.68, false],
    [0.38, true], [Math.PI - 0.38, true],
  ]) {
    const phase = g.rand() * TAU;
    const length = broad ? 1.01 : g.rnd(0.94, 1.08);
    const width = broad ? 0.46 : 0.145;
    const blade = (u, v) => {
      const span = Math.sin(Math.PI * u ** (broad ? 1.42 : 1.05)) ** (broad ? 0.57 : 0.85);
      const folds = (broad ? 1 : 0.28) * (0.034 * Math.sin(8 * v + phase + 2.3 * u)
        + 0.013 * Math.sin(18 * v - u * 3.1));
      const pleat = Math.sin(38 * u + v * 7 + phase) + 0.43 * Math.sin(70 * u - v * 14);
      const trim = (broad ? 0.035 : 0.012) * pleat * Math.abs(v) ** 2.4;
      const side = width * span * v + 0.047 * Math.sin(u * 5.3) + 0.48 * trim;
      const z = broad ? 0.19 * Math.sin(u * 2.59) - 0.21 * u ** 5 + 0.19 * v * v * span
        : -0.085 * Math.sin(3.82 * u) + 0.06 * u ** 6 + 0.45 * v * span * width;
      return radial(angle, length * u + trim, side, z + trim + folds * u);
    };
    g.petals(center, broad ? 0.19 : 0.03, (u, v) => {
      const a = angle + (broad ? 0.95 : 1.15) * v + 0.48 * u;
      return radial(a, (broad ? 0.18 : 0.24) * Math.sin(u * Math.PI) ** 0.67, 0, 0.98 * u - 0.089 * v * v);
    });
    surface(g, broad ? 59200 : 21100, blade, (u, v) => {
      const stripe = 0.07 * Math.sin(18 * v + 2 * u + phase);
      const plum = mix3(lavender, mauve, 0.91 * smooth(0, 0.96, u) + stripe);
      return tint(mix3(plum, lavender, 0.64 * smooth(0.82, 1, Math.abs(v))), broad ? 1 : 0.84);
    }, 0.55);
    for (const v of [-1, 1]) stroke(g, t => blade(t, v), lavender, 157);
    fringe(g, blade, 440, 0.023, lavender);
  }

  // Cross sections run from the deep throat to the flaring, frilled lip.
  // The lower rim hangs much further down than the hood above the column.
  const lip = (u, v) => {
    const a = Math.PI * v;
    const lower = (1 + Math.cos(a)) / 2;
    const ripple = (0.021 * Math.cos(19 * a + 1.6 * u) + 0.011 * Math.sin(44 * a + 2 * Math.sin(7 * a)))
      * (0.17 + 1.22 * lower);
    const flare = smooth(0.27, 1, u);
    const r = 0.012 + 0.138 * u + 0.163 * flare + ripple * flare ** 5;
    return at(Math.sin(a) * r * (0.69 + 0.62 * lower),
      -0.059 - 0.33 * u - r * Math.cos(a) - 0.12 * lower ** 2 * u * u,
      0.063 + 0.52 * u - 0.22 * lower * u ** 4 + ripple * 0.63 * flare);
  };
  g.emerge(center, 0.27, 0, (u, v) => at(0.081 * Math.sin(v * Math.PI), -0.052 * u, 0.45 * u));
  surface(g, 74600, lip, (u, v) => {
    const veins = 0.09 * Math.cos(50 * v + 2.7 * u);
    const gold = mix3([1, 0.48, 0.01], [1, 0.97, 0.36], smooth(0.22, 0.67, u) + veins);
    const rim = mix3(wine, [0.93, 0.038, 0.64], smooth(0.56, 0.98, u) + veins);
    const band = smooth(0.38, 0.63, u + 0.16 * Math.abs(v) + 0.033 * Math.cos(34 * v));
    return mix3(mix3(gold, rim, band), lavender, 0.78 * smooth(0.955, 1, u) + 0.5 * smooth(0.62, 1, Math.abs(v)) * (1 - u ** 12));
  }, 0.72);
  for (const sign of [-1, 1]) {
    stroke(g, t => lip(1, sign * t), lavender, 340);
    for (let j = 0; j < 16; j++) stroke(g, t => lip(0.35 + 0.62 * t, sign * j / 16), [1, 0.45, 0.7], 30);
  }
  oval(g, at(0, -0.056, 0.072), [0, 0, 1], 0.085, 0.029, [0.87, 0.34, 0.03], 1200);
  column(g, 0.93);
  g.endPart();
}

export const cattleya = {
  id: 'cattleya', name: 'Cattleya orchid', species: 'Cattleya', seed: 29385,
  pointCapacity: 320000,
  view: { halfWidth: 1.85, halfHeight: 2.47, offset: -0.09, pointSize: 2.78, breeze: 0.53, lineAlpha: 0.45 },
  generate(g) {
    const center = [0, 0.62, 0.1];
    const base = [0.1, -2.62, -0.32], joint = [-0.21, -1.43, -0.26];
    stem(g, curve(base, [0.01, -2.08, -0.56], joint), 0.072, 0.063, 5100);
    oval(g, [0, -2, -0.4], [-0.28, 1, 0.08], 0.119, 0.63, [0.34, 0.51, 0.18], 5630);
    stem(g, curve(joint, [-0.44, -0.32, -0.25], center), 0.052, 0.038, 8300);
    leaf(g, joint, [-1.53, -0.58, -0.16], 0.235, 12600, { arch: 0.12, tilt: 0.23 });
    leaf(g, joint, [1.26, -0.41, -0.35], 0.24, 14900, { arch: 0.28, tilt: -0.28 });
    leaf(g, [0.01, -2.07, -0.38], [1.63, -1.11, -0.04], 0.21, 12700, { arch: 0.18, tilt: -0.34 });
    corsage(g, center);
  },
};
