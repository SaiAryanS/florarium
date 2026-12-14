import { clamp } from '../engine/math.js';

export const defaults = {
  enabled: false, seed: 10373, speed: 1, wind: 0.28, direction: 24, turbulence: 0.38,
  gust: 0.44, frequency: 0.22, gravity: 1, drag: 1, flexibility: 1,
  pollen: 45, density: 1, petals: 1.2, flutter: 1, maxPetals: 32, shedding: 'Decorative',
  interaction: 'Off', radius: 0.95, strength: 1, quality: 'Auto',
};
export const choices = {
  quality: ['Auto','Low','Medium','High','Ultra'],
  shedding: ['Decorative','Natural'],
  interaction: ['Off','Repel','Attract','Vortex','Wind Brush'],
};
export const ranges = {
  speed: ['Simulation speed', 0.1, 2, 0.01, '×'],
  wind: ['Wind strength', 0, 1, 0.01, '%'], direction: ['Direction', 0, 360, 1, '°'],
  turbulence: ['Turbulence', 0, 1, 0.01, '%'], gust: ['Gust intensity', 0, 1, 0.01, '%'],
  frequency: ['Gust frequency', 0, 1, 0.01, ' Hz'], flexibility: ['Flexibility', 0, 2, 0.05, '×'],
  pollen: ['Pollen rate', 0, 480, 1, '/s'], density: ['Pollen density', 0, 2, 0.05, '×'],
  petals: ['Petal rate', 0, 18, 0.1, '/s'], maxPetals: ['Petal limit', 0, 96, 1, ''],
  gravity: ['Gravity', 0, 2, 0.005, '×'], drag: ['Air resistance', 0, 2, 0.01, '×'],
  flutter: ['Flutter', 0, 2, 0.01, '×'], strength: ['Force strength', 0, 3, 0.05, '×'],
  radius: ['Force radius', 0.1, 3, 0.05, ''],
};
export const presets = {
  'Still Garden': { wind: 0.02, gust: 0, turbulence: 0.08, pollen: 10, petals: 0, flexibility: 0.34 },
  'Spring Breeze': {},
  'Wildflower Meadow': { wind: 0.5, direction: 160, turbulence: 0.93, gust: 0.65, frequency: 0.36, flexibility: 1.3, pollen: 165, density: 1.5, petals: 2.4 },
  'Petal Storm': { wind: 0.93, direction: 338, gust: 0.96, frequency: 0.58, turbulence: 1, petals: 13, maxPetals: 86, flutter: 1.72, pollen: 85, gravity: 1.28 },
  'Weightless Dream': { wind: 0.19, direction: 130, turbulence: 0.88, drag: 0.58, gravity: 0.035, speed: 0.66, flutter: 0.65, petals: 3, pollen: 35 },
  'Midnight Drift': { wind: 0.17, direction: 195, turbulence: 0.29, gust: 0.16, frequency: 0.09, speed: 0.42, gravity: 0.42, pollen: 82, petals: 0.4, flexibility: 0.65 },
};
export function configuration(input) {
  const result = { ...defaults, enabled: input?.enabled === true };
  if (!input) return result;
  for (const [key, [, min, max]] of Object.entries(ranges)) {
    if (Number.isFinite(input[key])) result[key] = clamp(input[key], min, max);
  }
  result.maxPetals = Math.round(result.maxPetals);
  if (Number.isSafeInteger(input.seed)) result.seed = input.seed >>> 0;
  for (const [key, values] of Object.entries(choices)) {
    if (values.includes(input[key])) result[key] = input[key];
  }
  return result;
}

export const step = 1 / 60;
export const samples = 384;
// Pollen, detached surfaces and samples per surface.
export const tiers = {
  WebGPU: [[384, 14, 96], [1050, 32, 160], [2400, 60, 256], [6000, 96, samples]],
  WebGL: [[144, 8, 72], [320, 16, 112], [620, 24, 160], [1100, 36, 224]],
};
