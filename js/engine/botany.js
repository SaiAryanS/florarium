import { TAU, LIGHT, add, sub, scale, mix3, norm, dot, cross, clamp, smooth, frame } from './math.js';

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const polar = (a, r, z, side = 0) =>
  [r * Math.cos(a) - side * Math.sin(a), r * Math.sin(a) + side * Math.cos(a), z];
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)];
export const curve = (a, b, c) => t => mix3(mix3(a, b, t), mix3(b, c, t), t);

// Continuous strokes use a common phase to keep the endpoints joined in motion.
export function stroke(g, at, color, steps = 16) {
  const seed = g.rand();
  let prev = at(0);
  for (let i = 1; i <= steps; i++) {
    const p = at(i / steps);
    g.line(prev, p, color, color, seed, seed);
    prev = p;
  }
}

// Sample both sides of an open surface. u goes from the base to the tip,
// and v runs across the blade. No triangle meshes are retained or rendered.
export function surface(g, count, at, paint, ambient = 0.53) {
  const { rand, rnd, point } = g;
  for (let i = 0; i < count; i++) {
    // A jittered golden-ratio sequence avoids clumps at low point counts.
    const u = (i + rand()) / count;
    const v = 2 * ((i * 0.61803398875 + rand() * 0.018) % 1) - 1;
    const p = at(u, v);
    const du = sub(at(Math.min(1, u + 0.003), v), p);
    const dv = sub(at(u, v + 0.004), p);
    const n = norm(cross(du, dv));
    const light = Math.max(0, dot(n, LIGHT) * (n[2] < 0 ? -1 : 1));
    const shade = (ambient + (1.12 - ambient) * light) * rnd(0.83, 1.16);
    point(p, tint(paint(u, v), shade * (rand() < 0.035 ? 1.45 : 1)), undefined, u, v);
  }
}

export function fringe(g, at, count, length, color, coordinates = (u, v) => [u, v]) {
  for (let i = 0; i < count; i++) {
    const u = g.rnd(0.13, 0.995), v = g.rand() < 0.5 ? -1 : 1;
    const p = at(u, v);
    const d = norm(sub(p, at(clamp(u + g.rnd(-0.04, 0.025)), 0.91 * v)));
    g.fiber(p, scale(d, g.rnd(0.24, 1.15) * length), color, tint(color, 1.4), ...coordinates(u, v));
  }
}

// Oriented ellipsoids for buds, pollen and individual seeds.
export function oval(g, center, axis, width, length, color, count, depth = width) {
  const fr = frame(center, axis);
  for (let i = 0; i < count; i++) {
    const z = g.rnd(-1, 1), a = g.rnd(0, TAU), r = Math.sqrt(1 - z * z);
    const x = r * Math.cos(a), y = r * Math.sin(a);
    const light = 0.56 + 0.56 * Math.max(0, dot(fr.dir([x, y, z]), LIGHT));
    g.point(fr.pt([x * width, y * depth, z * length]), tint(color, light * g.rnd(0.87, 1.22)));
  }
}

export function stem(g, at, r0, r1, count, base = [0.12, 0.33, 0.11], tip = [0.42, 0.62, 0.17]) {
  for (let i = 0; i < count; i++) {
    const t = g.rand(), angle = g.rnd(0, TAU);
    const axis = norm(sub(at(t + 0.003), at(t)));
    const x = norm(cross(axis, [0, 0, 1]));
    const n = add(scale(x, Math.cos(angle)), scale(cross(axis, x), Math.sin(angle)));
    const r = r0 + (r1 - r0) * t;
    const light = 0.46 + 0.67 * Math.max(0, dot(n, LIGHT));
    g.point(add(at(t), scale(n, r)), tint(mix3(base, tip, t), light * g.rnd(0.78, 1.2)));
  }
  if (r1 < 0.02) stroke(g, at, tip);
}

// A folded leaf with a raised rib, optional marginal teeth and paired veins.
export function leaf(g, start, end, width, count, { teeth = 0, arch = 0.09, tilt = 0, heart = false } = {}) {
  g.foliage(start);
  const axis = sub(end, start);
  const side = norm(cross(axis, [0, tilt, 1]));
  const normal = norm(cross(side, axis));
  const at = (u, v) => {
    const serration = teeth ? 1 - 0.1 * ((u * teeth) % 1) * Math.abs(v) : 1;
    const span = width * Math.sin(Math.PI * u ** (heart ? 0.62 : 0.84)) ** 0.8 * serration;
    const lobe = heart ? 0.43 * span / width * Math.abs(v) * (1 - u) ** 2 : 0;
    const mid = add(start, scale(axis, u - lobe));
    mid[1] += arch * Math.sin(Math.PI * u);
    const fold = span * (0.26 * Math.abs(v) + 0.05 * Math.sin(14 * u) * v * v);
    return add(add(mid, scale(side, span * v)), scale(normal, fold));
  };
  surface(g, count, at, (u, v) => {
    const c = mix3([0.048, 0.24, 0.11], [0.38, 0.63, 0.13], 0.22 + 0.36 * u + 0.19 * v);
    return mix3(c, [0.59, 0.76, 0.25], (1 - smooth(0, 0.06, Math.abs(v))) * 0.7);
  });
  stroke(g, t => at(t, 0), [0.63, 0.76, 0.29]);
  for (let i = 1; i <= 7; i++) for (const sign of [-1, 1]) {
    stroke(g, t => at(0.1 * i + 0.23 * t, sign * t * 0.94), [0.41, 0.58, 0.18], 7);
  }
  g.foliage();
}
