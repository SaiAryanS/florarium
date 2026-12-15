import { schedule } from './life/growth.js';
import { generateFlower, STRIDE } from './engine/geometry.js';
import { randomSource } from './engine/math.js';
import { flowers } from './flowers/index.js';

// Only this worker needs the generators. Send the UI the small serializable
// part of each definition once, independently of the geometry buffers.
self.postMessage({ catalog: flowers.map(({ id, name, species, view },i) => ({ id, name, species, view:{...view,signal:i+1} })) });

// Garden views need fewer points per plant. Interleave four evenly
// distributed subsets so shorter draw calls still cover the entire plant.
function gardenPoints(points) {
  const blocks = Math.floor(points.length / (8 * STRIDE));
  const result = new Float32Array(blocks * 4 * STRIDE);
  const { rand } = randomSource(519);
  // Vary the offset in every block. A fixed stride aliases both the
  // golden-ratio surface sampler and the rows of sunflower seeds.
  const phases = [0, 4, 2, 6];
  for (let block = 0; block < blocks; block++) {
    const offset = Math.floor(rand() * 8);
    for (let layer = 0; layer < phases.length; layer++) {
      const i = (8 * block + (offset + phases[layer]) % 8) * STRIDE;
      const dest = (block + blocks * layer) * STRIDE;
      for (let j = 0; j < STRIDE; j++) result[dest + j] = points[i + j];
    }
  }
  return result;
}

self.onmessage = ({ data }) => {
  const id = data.garden ?? data;
  const flower = flowers.find(entry => entry.id === id);
  const organs = {};
  const geometry = generateFlower(flower, flower.seed, organs);
  if (data.garden) schedule(geometry,id);
  if (data.garden) geometry.points = gardenPoints(geometry.points);
  const transfers = [...Object.values(geometry), ...organs.petals].map(batch => batch.buffer);
  self.postMessage({ id, geometry: { ...geometry, organs } }, transfers);
};
