import { TAU, frame, mix3, smooth } from '../engine/math.js';
import { GOLDEN_ANGLE, polar, curve, stem, surface, oval, fringe, stroke, tint } from '../engine/botany.js';

export const lotus = {
  id: 'lotus', name: 'Lotus', species: 'Nelumbo nucifera', seed: 20247,
  pointCapacity: 333000,
  view: { halfWidth: 2.13, halfHeight: 2.18, offset: 0.08, pointSize: 2.92, breeze: 0.44, lineAlpha: 0.38 },
  generate(g) {
    const center = [0, 0.03, -0.11];
    const axis = [0.06, 0.74, 0.67];
    const fr = frame(center, axis);
    stem(g, curve([0.13, -2.7, -0.34], [-0.18, -1.32, -0.42], center), 0.044, 0.063, 13200);

    // Outer tepals spread nearly flat while the inner whorl cups the pod.
    for (const [n, reach, rise, width, phase] of [
      [9, 1.82, 0.09, 0.46, 0.14], [8, 1.49, 0.66, 0.47, 0.51], [7, 1.12, 1.04, 0.42, 0.08],
    ]) {
      for (let i = 0; i < n; i++) {
        const az = i * TAU / n + phase + g.rnd(-0.045, 0.045);
        const length = reach * g.rnd(0.95, 1.04), h = rise + g.rnd(-0.053, 0.052);
        const twist = g.rnd(-0.17, 0.17);
        const at = (u, v) => {
          const w = width * Math.sin(Math.PI * u ** 0.9) ** 0.78;
          const side = w * v;
          const r = 0.14 + (length - 0.14) * u + 0.035 * Math.sin(u * Math.PI);
          const z = h * u + 0.145 * Math.sin(TAU * u) + w * (0.63 * v * v + twist * v)
            + 0.006 * Math.cos(25 * v) * Math.sin(Math.PI * u);
          return fr.pt(polar(az, r, z, side));
        };
        const spread = t => t + 0.056 * Math.sin(TAU * t);
        g.petals(center, 0.16 * (9 - n), (t, v) => {
          const u = spread(t);
          const r = (0.34 + 0.13 * (n - 7)) * Math.sin(Math.PI * u ** 0.8) ** 0.76;
          return fr.pt(polar(az + v * 3.8 / n + 0.18 * u, r, (1.35 + 0.08 * (9 - n)) * u));
        });
        surface(g, Math.floor(8050 * length), (t, v) => at(spread(t), v), (t, v) => {
          const u = spread(t);
          const base = mix3([1, 0.81, 0.4], [1, 0.964, 0.96], smooth(0.01, 0.32, u));
          const pink = 0.86 * smooth(0.26, 1.06, u) + 0.13 * Math.abs(v) ** 3;
          return tint(mix3(base, [1, 0.18, 0.51], pink), 0.76 + 0.24 * u + 0.043 * Math.sin(42 * v) + 0.09 * Math.abs(v));
        }, 0.59);
        for (let j = -4; j <= 4; j++) {
          stroke(g, t => at(0.15 + 0.82 * t, 0.22 * j), [1, 0.81, 0.88], 20);
        }
        fringe(g, at, 85, 0.029, [1, 0.7, 0.85], (u, v) => {
          let t = u;
          for (let j = 0; j < 5; j++) t += u - spread(t);
          return [t, v];
        });
      }
    }

    g.emerge(center, 0.18, 0.14);
    // Widening receptacle, flat crown and inset seed sockets.
    surface(g, 6900, (u, v) => fr.pt(polar(v * Math.PI, 0.1 + u * 0.157, 0.52 * u)),
      (u, v) => [0.96, 0.59 + 0.28 * u + 0.046 * Math.cos(v * 48), 0.08]);
    const top = (a, r, dz = 0) => fr.pt(polar(a, r, 0.535 - 0.23 * r * r + dz));
    for (let i = 0; i < 6200; i++) {
      const r = 0.257 * Math.sqrt(g.rand());
      g.point(top(g.rand() * TAU, r), tint([1, 0.81, 0.12], g.rnd(0.84, 1.14)));
    }
    for (let i = 0; i < 19; i++) {
      const a = i * GOLDEN_ANGLE, r = Math.sqrt(i) * 0.049;
      oval(g, top(a, r, 0.003), axis, 0.031, 0.008, [0.53, 0.31, 0.038], 74);
      oval(g, top(a, r, 0.014), axis, 0.017, 0.011, [1, 1, 0.42], 43);
    }
    g.emerge(center, 0.42);
    for (let i = 0; i < 152; i++) {
      const a = i * GOLDEN_ANGLE, r = g.rnd(0.32, 0.52), h = g.rnd(0.28, 0.46);
      const at = t => fr.pt(polar(a, 0.2 + (r - 0.2) * t * t, h * t + 0.04));
      stroke(g, at, [1, 0.86, 0.25], 7);
      g.pollen(at(1));
      oval(g, at(1), fr.dir(polar(a, 0.8, 1)), 0.014, 0.054, [1, 0.81, 0.21], 78);
    }
  },
};
