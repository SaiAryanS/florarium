import { STRIDE } from './geometry.js';
import { randomSource, smooth } from './math.js';

export function dimensions(canvas, limit = Infinity) {
  const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
  const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6000000 / (w * h)), limit / Math.max(w, h));
  const width = Math.max(1, Math.round(w * dpr)), height = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

export function pollenVertices() {
  const { rand, rnd } = randomSource(804);
  const points = new Float32Array(340 * STRIDE);
  for (let i = 0; i < points.length; i += STRIDE) {
    points.set([rnd(-2.5, 2.5), rnd(-0.18, 0.18), rnd(-1.5, 1.5), 1, rnd(0.72, 0.94), 0.44, rand()], i);
  }
  return points;
}

export function tint(hex) {
  const rgb = hex ? parseInt(hex.slice(1), 16) : 0;
  return [(rgb >> 16) / 255, (rgb >> 8 & 255) / 255, (rgb & 255) / 255, hex ? 1 : 0];
}

export function flowerFrame(width, height, view, settings, transition) {
  const aspect = width / height;
  const to = transition?.view ?? view;
  const next = transition?.settings ?? settings;
  const progress = transition?.progress ?? 0;
  const k = smooth(0, 1, progress);
  const mix = (a, b) => a + (b - a) * k;
  const field = (key, fallback) => mix(view[key] ?? fallback, to[key] ?? fallback);
  const zoom = mix(settings.zoom ?? 1, next.zoom ?? 1);
  const wind = (s, axis) => (s.wind ?? 0) * axis((s.direction ?? 0) * Math.PI / 180);
  return {
    aspect, to, next, progress, signal: field('signal', 0), swing: field('swing', 0), breeze: field('breeze', 1),
    wind: [mix(wind(settings, Math.cos), wind(next, Math.cos)),
      mix(wind(settings, Math.sin), wind(next, Math.sin)), mix(view.swing ? 1 : 0, to.swing ? 1 : 0)],
    focal: zoom * Math.min(6 / field('halfHeight', 2), 6 * aspect / field('halfWidth', 1.8)),
    offset: field('offset', 0.22),
    size: Math.sqrt(zoom) * Math.max(1.6, Math.min(height, width * 1.2) / 900 * field('pointSize', 2.5)),
  };
}

export function gardenFrame(count, camera, height) {
  const fraction = count > 14 ? 0.25 : count > 5 ? 0.5 : 1;
  const coverage = 1.18 / Math.pow(fraction, 0.24);
  function size(view, scale) {
    const point = (view.pointSize ?? 2.5) * (camera.height ?? height) / 900;
    return Math.max(1.35, point * Math.sqrt(scale * 2.5 / camera.half) * coverage);
  }
  return { fraction, size };
}

export const crop = (w, h, width, height, x, y) =>
  [width / w, height / h, (width - 2 * x) / w - 1, 1 - (height - 2 * y) / h];
