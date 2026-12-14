import { generateFlower } from './engine/geometry.js';
import { flowers } from './flowers/index.js';

// Only this worker needs the generators. Send the UI the small serializable
// part of each definition once, independently of the geometry buffers.
self.postMessage({ catalog: flowers.map(({ id, name, species, view }) => ({ id, name, species, view })) });

self.onmessage = ({ data: id }) => {
  const flower = flowers.find(entry => entry.id === id);
  const geometry = generateFlower(flower);
  self.postMessage({ id, geometry }, Object.values(geometry).map(batch => batch.buffer));
};
