export const TAU = Math.PI * 2;

// Each generation starts with an independent copy of the original lily's sequence.
export function randomSource(seed) {
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return { rand, rnd: (a, b) => a + rand() * (b - a) };
}

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mix3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function norm(v) {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

export const LIGHT = norm([-0.35, 0.55, 0.78]);

// Convert local flower coordinates to world space, with +Z along the bloom axis.
export function frame(center, axis) {
  const z = norm(axis);
  const side = cross([0, 1, 0], z);
  const x = Math.hypot(...side) < 1e-3 ? [1, 0, 0] : norm(side);
  const y = cross(z, x);
  return {
    pt: p => [
      center[0] + x[0] * p[0] + y[0] * p[1] + z[0] * p[2],
      center[1] + x[1] * p[0] + y[1] * p[1] + z[1] * p[2],
      center[2] + x[2] * p[0] + y[2] * p[1] + z[2] * p[2],
    ],
    dir: p => [
      x[0] * p[0] + y[0] * p[1] + z[0] * p[2],
      x[1] * p[0] + y[1] * p[1] + z[1] * p[2],
      x[2] * p[0] + y[2] * p[1] + z[2] * p[2],
    ],
  };
}

// Rx * Ry, in WebGL's column-major order.
export function rotation(matrix, time, x, y, orbit = 0) {
  const yaw = Math.sin(time * 0.23) * 0.10 + x * 0.28 + orbit;
  const pitch = Math.sin(time * 0.17 + 1) * 0.04 + y * 0.16;
  return cameraRotation(matrix, yaw, pitch);
}

export function cameraRotation(matrix, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  matrix[0] = cy;
  matrix[1] = sx * sy;
  matrix[2] = -cx * sy;
  matrix[3] = 0;
  matrix[4] = cx;
  matrix[5] = sx;
  matrix[6] = sy;
  matrix[7] = -sx * cy;
  matrix[8] = cx * cy;
  return matrix;
}
