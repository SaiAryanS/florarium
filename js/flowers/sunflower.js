import { TAU, frame, mix3, smooth } from '../engine/math.js';
import { GOLDEN_ANGLE, polar, curve, stem, leaf, surface, stroke, fringe, tint } from '../engine/botany.js';

function disk(g, fr) {
  // A Fibonacci number of disk florets with equal area per seed. The golden
  // angle exposes both families of counter-rotating parastichies.
  const count = 987;
  for (let i = 0; i < 29800; i++) {
    const u = Math.sqrt(g.rand());
    g.point(fr.pt(polar(TAU * g.rand(), 0.745 * u, 0.106 + 0.115 * (1 - u * u))),
      tint([0.15, 0.052, 0.021], g.rnd(0.65, 1.28)));
  }
  for (let i = 0; i < count; i++) {
    const u = Math.sqrt((i + 0.5) / count);
    const a = i * GOLDEN_ANGLE;
    const r = 0.736 * u, z = 0.11 + 0.115 * (1 - u ** 2);
    const opening = smooth(0.43, 0.71, u);
    const height = 0.017 + 0.024 * opening * g.rnd(0.67, 1.28);
    const base = mix3([0.75, 0.53, 0.14], [0.46, 0.24, 0.061], smooth(0.05, 0.49, u));
    const head = mix3(base, [0.98, 0.57, 0.14], opening * (1 - 0.67 * smooth(0.8, 1, u)));
    const shade = g.rnd(0.74, 1.18);
    for (let j = 0; j < 58; j++) {
      const b = g.rand() * TAU, t = g.rand();
      const radius = 0.0147 * Math.sqrt(1 - t * t);
      const lobes = Math.cos(5 * b);
      const p = polar(a, r + radius * Math.cos(b), z + t * height + opening * 0.007 * lobes, radius * Math.sin(b));
      const color = mix3([0.15, 0.042, 0.022], head, t);
      const pollen = t > 0.91 && lobes > 0.59 && u > 0.65 && u < 0.9;
      if (pollen) g.pollen(fr.pt(p));
      g.point(fr.pt(p), tint(pollen ? [1, 0.68, 0.1] : color, shade * (0.57 + 0.67 * t)));
    }
  }
}

export const sunflower = {
  id: 'sunflower', name: 'Sunflower', species: 'Helianthus annuus', seed: 74202,
  pointCapacity: 322000,
  view: { halfHeight: 2.3, halfWidth: 1.92, offset: 0.15, pointSize: 2.58, lineAlpha: 0.48, breeze: 0.53 },
  generate(g) {
    const center = [-0.052, 0.22, 0.04], fr = frame(center, [0.17, 0.27, 0.95]);
    const stalk = curve([0.18, -2.85, -0.25], [0.23, -0.19, -0.52], center);
    stem(g, stalk, 0.072, 0.099, 18300);
    for (const [t, sign] of [[0.275, -1], [0.36, 1]]) {
      const root = stalk(t);
      const joint = [sign * 0.57, root[1] + 0.09, -0.13];
      stem(g, curve(root, [0.38 * sign, root[1] + 0.24, 0], joint), 0.026, 0.017, 1820);
      leaf(g, joint, [1.48 * sign, joint[1] - 0.5, 0.13], 0.465, 19000,
        { heart: true, arch: 0.096, tilt: sign * 0.31, teeth: 21 });
    }

    for (let i = 0; i < 48; i++) {
      const outer = i < 24;
      const az = (i + (outer ? 0 : 0.5)) * TAU / 24 + g.rnd(-0.047, 0.047);
      const length = g.rnd(0.8, 1.005) * (outer ? 1 : 0.87);
      const width = g.rnd(0.119, 0.188);
      const droop = (outer ? -0.24 : 0.04) + g.rnd(-0.18, 0.15);
      const twist = g.rnd(-1, 1), curl = g.rnd(-0.14, 0.12);
      const at = (u, v) => {
        const w = width * Math.sin(Math.PI * u ** 1.08) ** 0.66;
        const rib = 0.074 * Math.cos(10 * v) + 0.42 * v * v;
        const side = w * v * Math.cos(twist * u) + curl * u * u + 0.014 * Math.sin(8 * u);
        const h = 0.09 + droop * u * u + w * (rib + v * Math.sin(twist * u)) + 0.044 * Math.sin(5 * u + az);
        return fr.pt(polar(az, 0.63 + length * u, h, side));
      };
      // The folded rays meet over the young disk, then turn outward.
      g.petals(center, (outer ? 0.05 : 0.24) + 0.042 * Math.cos(az * 3), (u, v) => {
        const span = Math.sin(Math.PI * u) ** 0.68;
        const r = (outer ? 0.48 : 0.42) * (1 - u * u) + 0.11 * span + curl * u * u * 0.5;
        return fr.pt(polar(az + 0.48 * u, r, 0.53 * length * u + 0.06 * Math.sin(az * 5), width * v * span));
      }, { green: true });
      surface(g, 3390, at, (u, v) => {
        const color = mix3([0.94, 0.33, 0.007], [1, 0.86, 0.034], smooth(0.07, 0.69, u));
        return tint(color, (outer ? 0.95 : 1.06) + 0.05 * Math.cos(v * 18));
      }, 0.64);
      for (const v of [-0.58, 0, 0.58]) stroke(g, t => at(0.1 + t * 0.88, v), [1, 0.77, 0.1], 21);
      fringe(g, at, 65, 0.03, [1, 0.81, 0.17]);
    }
    g.emerge(center, 0.04, 0.64);
    disk(g, fr);
  },
};
