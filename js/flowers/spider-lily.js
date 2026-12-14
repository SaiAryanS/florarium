import { TAU, LIGHT, add, clamp, cross, dot, frame, mix3, norm, scale, smooth, sub } from '../engine/math.js';
import { petalSurface } from '../engine/petal.js';

export const spiderLily = {
  id: 'spider-lily',
  name: 'Red spider lily',
  species: 'Lycoris radiata',
  seed: 93842,
  pointCapacity: 310000,
  view: { halfWidth: 2.94, halfHeight: 2.7, offset: 0.06, pointSize: 1.95, lineAlpha: 0.82, fiberAlpha: 0.6 },
  generate,
};

const crimson = [0.69, 0.013, 0.12];
const scarlet = [1, 0.085, 0.12];
const coral = [1, 0.46, 0.34];
const gold = [1, 0.78, 0.27];
const shade = (color, light) => color.map(channel => clamp(channel * light));

function generate({ point, line, fiber, petals, emerge, endPart, rand, rnd, pollen }) {
  // A leafless scape divides into short stalks at a common point (the umbel).
  const hub = [0.03, -0.52, -0.06];
  const blooms = [
    // center, opening direction, petal length
    [[-0.43, 0.37, -0.37], [-0.5, 0.8, -0.36], 1.39],
    [[0.20, 0.46, -0.48], [0.28, 0.84, -0.51], 1.41],
    [[0.78, 0.08, -0.10], [0.92, 0.39, 0.04], 1.47],
    [[-0.67, -0.02, 0.07], [-0.91, 0.3, 0.18], 1.48],
    [[0.43, -0.15, 0.44], [0.65, 0.095, 0.83], 1.37],
    [[-0.23, 0.02, 0.58], [-0.36, 0.18, 0.94], 1.45],
  ];

  function stem(start, control, end, radius, count, branch) {
    const a = sub(control, start), b = sub(end, control);
    for (let i = 0; i < count; i++) {
      const t = rand(), theta = rnd(0, TAU);
      const center = mix3(mix3(start, control, t), mix3(control, end, t), t);
      const axis = norm(mix3(a, b, t));
      const side = norm(cross(axis, [0, 0, 1]));
      const normal = add(scale(side, Math.cos(theta)), scale(cross(axis, side), Math.sin(theta)));
      const r = radius * (1 - t * 0.25 + (branch ? 0.42 * smooth(0.8, 1, t) : 0));
      const light = (0.43 + 0.66 * Math.max(0, dot(normal, LIGHT))) * rnd(0.82, 1.15);
      const green = mix3([0.12, 0.32, 0.12], [0.51, 0.68, 0.19], branch ? t : t * 0.36);
      const color = branch ? mix3(green, crimson, smooth(0.7, 1, t)) : green;
      point(add(center, scale(normal, r)), shade(color, light));
    }
  }

  function petal(fr, az, length, inner) {
    const L = length * rnd(0.97, 1.18);
    petals(fr.pt([0, 0, 0]), inner ? 0.19 : 0.04, (u, v) => {
      const a = az + 0.57 * v - 0.65 * u;
      const r = L * 0.073 * Math.sin(Math.PI * u ** 1.4) ** 0.59;
      return fr.pt([r * Math.cos(a), r * Math.sin(a) + 0.08 * L * u ** 3, 0.68 * L * u]);
    });
    const width = L * rnd(0.045, 0.063) * (inner ? 0.88 : 1);
    const phase = rnd(0, TAU);
    // Accelerating the turn near the end rolls the tips back toward the throat.
    const surface = petalSurface({
      L, az,
      width: u => width * Math.sin(Math.PI * u) ** 0.52 * (1 + 0.10 * Math.sin(32 * u + phase)),
      phi0: rnd(0.18, 0.44), a1: rnd(1.2, 1.85), a2: rnd(3.05, 4.15),
      tw: rnd(-1.45, 1.45), bend: rnd(-0.13, 0.13), k: rnd(0.24, 0.5),
      ruf: rnd(0.28, 0.46), fr: rnd(27, 41), ph: phase,
    });
    const at = (u, v) => fr.pt(surface.pos(u, v));

    for (let i = 0; i < 6300; i++) {
      const u = rand(), v = rnd(-1, 1), edge = Math.abs(v);
      const p = at(u, v);
      const normal = norm(cross(sub(at(u + 0.004, v), p), sub(at(u, v + 0.004), p)));
      const lit = dot(normal, LIGHT) * (normal[2] < 0 ? -1 : 1);
      let color = mix3(crimson, scarlet, 0.15 + 0.82 * smooth(0.09, 0.77, edge));
      color = mix3(color, coral, 0.94 * smooth(0.75, 1, edge));
      color = mix3(color, [1, 0.42, 0.11], (1 - smooth(0.02, 0.24, u)) * (1 - edge));
      const ribs = 0.07 * Math.cos(23 * v + 2 * u) - 0.24 * (1 - smooth(0, 0.09, edge));
      const light = (0.50 + 0.71 * Math.max(0, lit) + ribs) * (0.74 + 0.26 * smooth(0, 0.3, u));
      point(p, shade(color, light * rnd(0.82, 1.21) * (rand() < 0.045 ? 1.7 : 1)), undefined, u, v);
    }

    for (const v of [-1, 1]) {
      const seed = rand();
      for (let i = 0; i < 110; i++) {
        line(at(i / 110, v), at((i + 1) / 110, v), scarlet, coral, seed, seed);
      }
      for (let i = 0; i < 105; i++) {
        const u = rnd(0.12, 0.99), p = at(u, v);
        const direction = norm(sub(at(u + rnd(-0.024, 0.035), 1.28 * v), p));
        fiber(p, scale(direction, L * rnd(0.01, 0.042)), scarlet, coral, u, v);
      }
    }
    endPart();
  }

  // A pair of pollen-bearing lobes, transverse to the end of the filament.
  function anther(tip, tangent, style) {
    if (!style) pollen(tip);
    const angle = rnd(-1.2, 1.2);
    const across = norm(cross(tangent, [Math.sin(angle), 0, Math.cos(angle)]));
    const side = cross(tangent, across);
    for (let i = 0; i < (style ? 45 : 220); i++) {
      const s = rnd(-1, 1), theta = rnd(0, TAU);
      const r = 0.01 * Math.sqrt(1 - s * s);
      const lobe = style ? 0 : (rand() < 0.5 ? -1 : 1) * 0.006;
      const offset = add(scale(across, s * (style ? 0.012 : 0.051)), scale(side, r * Math.sin(theta)));
      const p = add(tip, add(offset, scale(tangent, lobe + r * Math.cos(theta) - 0.011 * s * s)));
      const color = style ? coral : mix3([0.94, 0.16, 0.025], gold, rand() ** 0.7);
      point(p, shade(color, rnd(0.76, 1.2)));
    }
  }

  function filament(center, axis, length, az, style) {
    emerge(center, 0.32 + 0.095 * Math.cos(az));
    // A circular arc in a vertical plane fans outward and turns skyward.
    const heading = Math.atan2(axis[2], axis[0]) + 0.21 * Math.cos(az);
    const elevation = Math.asin(axis[1]) - 0.42 + 0.31 * Math.sin(az);
    const turn = rnd(0.98, 1.48);
    const radius = length * (style ? 1.42 : rnd(1.13, 1.42)) / turn;
    const side = 0.34 * Math.cos(az);
    const ca = Math.cos(heading), sa = Math.sin(heading);
    function at(t) {
      const phi = elevation + turn * t;
      const r = radius * (Math.sin(phi) - Math.sin(elevation));
      const h = radius * (Math.cos(elevation) - Math.cos(phi));
      const drift = side * t * t;
      return add(center, [ca * r - sa * drift, h, sa * r + ca * drift]);
    }

    const phase = rnd(0.005, 0.995);
    const tint = style ? [1, 0.34, 0.18] : [1, 0.16, 0.11];
    for (let i = 0; i < 100; i++) {
      const t = i / 100;
      const color = mix3(crimson, tint, smooth(0, 0.8, t));
      line(at(t), at(t + 0.01), color, color, phase, phase);
    }
    for (let i = 0; i < 780; i++) {
      const t = rand(), j = 0.003 * (1 - t * 0.69);
      const p = add(at(t), [rnd(-j, j), rnd(-j, j), rnd(-j, j)]);
      point(p, shade(mix3(crimson, tint, t), rnd(0.74, 1.3)), phase + rnd(-0.003, 0.003));
    }
    anther(at(1), norm(sub(at(1), at(0.99))), style);
    endPart();
  }

  stem([0.19, -3.3, -0.19], [-0.18, -1.57, 0.09], hub, 0.051, 15800, false);
  for (const [center, direction, length] of blooms) {
    const axis = norm(direction);
    const fr = frame(center, axis);
    stem(hub, sub(center, scale(axis, 0.39)), center, 0.025, 3100, true);
    const base = rnd(0, TAU);
    for (let i = 0; i < 6; i++) {
      const az = base + i * TAU / 6;
      petal(fr, az + rnd(-0.12, 0.12), length, i % 2 === 1);
      filament(center, axis, length, az + rnd(-0.18, 0.18), false);
    }
    filament(center, axis, length, rnd(0, TAU), true);
  }
}
