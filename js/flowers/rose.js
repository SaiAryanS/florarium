import { TAU, frame, mix3, smooth } from '../engine/math.js';
import { GOLDEN_ANGLE, polar, curve, stem, surface, leaf, fringe, stroke, tint } from '../engine/botany.js';

export const rose = {
  id: 'rose', name: 'Rose', species: 'Rosa ‘Mister Lincoln’', seed: 1123,
  pointCapacity: 334000,
  view: { halfWidth: 1.73, halfHeight: 2.08, offset: 0.27, pointSize: 2.92, breeze: 0.64, lineAlpha: 0.48 },
  generate(g) {
    const base = [0.04, 0.03, -0.13];
    const fr = frame(base, [-0.14, 0.53, 0.86]);
    const stalk = curve([0.09, -2.7, -0.12], [-0.18, -0.95, -0.46], base);
    stem(g, stalk, 0.048, 0.034, 11300);

    for (const [t, sign] of [[0.36, -1], [0.50, 1]]) {
      const start = stalk(t);
      const rachis = curve(start, [0.46 * sign, start[1] + 0.12, -0.12], [0.86 * sign, start[1] + 0.43, -0.07]);
      stem(g, rachis, 0.018, 0.009, 1100);
      for (const h of [-1, 1]) {
        const end = [0.73 * sign, start[1] + 0.14 + h * 0.48, -0.07 + h * 0.19];
        leaf(g, rachis(0.44), end, 0.183, 5450, { teeth: 18, tilt: 0.35 * h });
      }
      leaf(g, rachis(1), [1.48 * sign, start[1] + 0.58, 0.08], 0.233, 7100, { teeth: 20, tilt: -0.34 });
    }

    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5;
      g.emerge(base, 0.02, 0, (u, v) => {
        const r = 0.54 * Math.sin(2.23 * u);
        return fr.pt(polar(a + 0.28 * v * Math.sin(Math.PI * u), r, 0.75 * u));
      });
      surface(g, 1200, (u, v) => fr.pt(polar(a, u * 0.94, -0.24 * u ** 3, v * 0.15 * Math.sin(Math.PI * u))),
        u => [0.15 + 0.21 * u, 0.4, 0.1]);
    }

    // Unroll a cone into a cup. Each petal wraps partway around its
    // neighbours, with one lip tucked in and the opposite lip rolled out.
    for (let i = 0; i < 26; i++) {
      const layer = (i + 1) / 26;
      const a = i * GOLDEN_ANGLE + g.rnd(-0.1, 0.1);
      const sweep = 1.87 - 1.08 * layer + g.rnd(-0.12, 0.12);
      const r = 0.018 + 0.92 * layer;
      const height = 1.05 - 0.59 * layer ** 2 + g.rnd(-0.065, 0.086);
      const roll = (0.04 + 0.36 * layer ** 1.7) * g.rnd(0.77, 1.2);
      const at = (u, v) => {
        const edge = Math.abs(v);
        const curl = smooth(0.63, 1.12, u);
        const az = a + sweep * v * (0.59 + 0.41 * Math.sin(2 * u)) + 0.58 * u;
        const lip = 1 - 0.84 * edge ** 2.8 + 0.1 * Math.sin(7 * v + a);
        const radial = r * (0.15 + 0.85 * Math.sin(1.63 * u)) * (1 + (0.5 - 0.27 * layer) * v - 0.15 * v * v)
          + roll * curl * lip;
        const z = height * (1 - 0.51 * edge ** 2.3) * u + 0.27 * layer * Math.sin(Math.PI * u)
          - roll * 0.5 * curl ** 3 + u * (0.078 * Math.sin(5 * v + a) + 0.021 * Math.sin(12 * v - a));
        return fr.pt(polar(az, radial, z));
      };
      if (i < 6) g.pollen(at(0.92, 0));
      // Allocate more grains to the broad, visible lip than the hidden base.
      const unfold = t => t * (1.48 - 0.48 * t);
      g.petals(base, 0.1 + 0.19 * (1 - layer), (t, v) => {
        // The outer guard petals unfurl first, leaving a furled central spiral.
        const u = unfold(t), az = a + sweep * v + 0.91 * u;
        const radius = (0.068 + 0.42 * layer) * (0.21 + 0.79 * Math.sin(2.68 * u)) * (1 + v * 0.19);
        return fr.pt(polar(az, radius, (1.13 - 0.27 * layer) * u * (1 - 0.45 * v * v)));
      });
      surface(g, Math.round(2150 + 21500 * layer ** 1.65), (t, v) => at(unfold(t), v), (t, v) => {
        const u = unfold(t);
        const edge = smooth(0.76, 1, u);
        const c = mix3([0.19, 0.005, 0.065], [0.87, 0.018, 0.16], 0.69 * u + 0.31 * edge);
        const light = 0.71 + 0.32 * smooth(0.36, 0.91, u) - 0.15 * v * v;
        return tint(mix3(c, [1, 0.22, 0.27], 0.72 * smooth(0.92, 1, u)), light);
      }, 0.48);
      stroke(g, t => at(1, t * 2 - 1), [0.93, 0.12, 0.17], 54);
      fringe(g, (u, v) => at(v * v, u * 2 - 1), 72, 0.023, [1, 0.14, 0.23], (u, v) => [v * v, u * 2 - 1]);
    }
  },
};
