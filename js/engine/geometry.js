import { mix3, randomSource } from './math.js';

// Mature XYZ, RGB + phase, part + closed XYZ, arc XYZ + shedding rank.
// The same four attributes can be bound twice even on 8-slot WebGL 1.
export const STRIDE = 15;
export const FIBER_STRIDE = STRIDE + 4;

class Vertices {
  constructor(stride, capacity) {
    this.stride = stride;
    this.data = new Float32Array(stride * capacity);
    this.used = 0;
  }

  push(p, c, seed, tag, closed, pivot, vector, tip) {
    const i = this.used;
    if (i === this.data.length) {
      const larger = new Float32Array(i * 2);
      larger.set(this.data);
      this.data = larger;
    }
    const data = this.data;
    data[i] = p[0];
    data[i + 1] = p[1];
    data[i + 2] = p[2];
    data[i + 3] = c[0];
    data[i + 4] = c[1];
    data[i + 5] = c[2];
    data[i + 6] = seed;
    data[i + 7] = tag;
    if (closed) {
      data.set(closed, i + 8);
      if (pivot) {
        // Bow the chord out to the mean radius at half travel. This
        // approximates rotation about the attachment even on curled lips.
        const x = p[0] - pivot[0], y = p[1] - pivot[1], z = p[2] - pivot[2];
        const a = closed[0] - pivot[0], b = closed[1] - pivot[1], d = closed[2] - pivot[2];
        const r = Math.sqrt(x*x + y*y + z*z) + Math.sqrt(a*a + b*b + d*d);
        const dx = x + a, dy = y + b, dz = z + d;
        const f = 0.5 * (r / Math.max(0.0001, Math.sqrt(dx*dx + dy*dy + dz*dz)) - 1);
        data[i + 11] = f * dx;
        data[i + 12] = f * dy;
        data[i + 13] = f * dz;
      }
    }
    if (vector) {
      data.set(vector, i + STRIDE);
      data[i + STRIDE + 3] = tip;
    }
    this.used += this.stride;
  }

  finish() {
    return this.data.subarray(0, this.used);
  }
}

// Generators only emit primitives. They need neither WebGL nor a DOM.
export function generateFlower(flower, seed = flower.seed, organs) {
  const { rand, rnd } = randomSource(seed);
  const points = new Vertices(STRIDE, flower.pointCapacity ?? 16384);
  const lines = new Vertices(STRIDE, 4096);
  const blades = [], sites = [];
  let blade, leafRoot, hinge=0, birth;
  const cursor = () => [points.used, lines.used, fibers?.used ?? 0];
  let fibers, falling, tag = 0, pivot, fold, initial;
  // The shader reads 0 for static tissue, ±1 for petals/emerging organs,
  // ±2 for late tinted/neutral details, 3 for coloured buds and 4 for
  // green immature rays. Fractions delay individual whorls and florets.
  function part(value = 0, center, closed, scale = 0) {
    if (blade) {
      blade.end = cursor();
      blade = null;
    }
    tag = value;
    pivot = center;
    fold = closed;
    initial = scale;
  }
  function emit(batch, p, c, phase, u, v, vector, tip) {
    if (leafRoot || hinge || birth !== undefined) {
      batch.push(p,c,phase,0,leafRoot ?? [hinge,0,0],null,vector,tip);
      batch.data[batch.used-batch.stride+14]=leafRoot ? -2 : birth===undefined ? 0 : -1-birth;
    } else if (fold && u !== undefined) {
      batch.push(p, c, phase, tag, fold(u, v), pivot, vector, tip);
    } else if (tag < 0 && tag > -2) {
      batch.push(p, c, phase, tag, initial ? mix3(pivot, p, initial) : pivot, null, vector, tip);
    } else {
      // Strokes without surface coordinates return as the petal opens.
      batch.push(p, c, phase, fold ? 2 : tag, null, null, vector, tip);
    }
  }
  flower.generate({
    rand, rnd,
    foliage(root) { leafRoot=root; },
    hinge(index) { hinge=index; },
    birth(time) { birth=time; },
    pollen(position) {
      if (organs) sites.push({ position, origin: tag < 0 ? pivot : position, delay: tag < 0 ? -tag - 1 : 0 });
    },
    petals(center, delay, closed, { green = false } = {}) {
      part((green ? 4 : 1) + delay, center, closed);
      if (organs) {
        blade = { start: cursor() };
        blades.push(blade);
      }
    },
    emerge(center, delay, fraction = 0, closed) {
      part(-1 - delay, center, closed, fraction);
    },
    endPart() { part(); },
    lateThreads() { part(-2); },
    colouredBud() { part(3); },
    point(position, color, phase = rand(), u, v) {
      emit(points, position, color, phase, u, v);
    },
    line(start, end, color, endColor = color, phase = rand(), endPhase = rand()) {
      emit(lines, start, color, phase);
      emit(lines, end, endColor, endPhase);
    },
    fiber(position, vector, base, tip, u, v) {
      fibers ??= new Vertices(FIBER_STRIDE, 4096);
      const phase = rand();
      emit(fibers, position, base, phase, u, v, vector, 0);
      emit(fibers, position, tip, phase, u, v, vector, 1);
    },
    // One anchor and clock per detached petal. Its grains shimmer independently.
    fallingPoint(local, color, anchor, clock) {
      falling ??= new Vertices(FIBER_STRIDE, 4096);
      falling.push(local, color, rand(), 2, null, null, anchor, -1 - clock);
    },
  });
  part();
  const batches = {
    points: points.finish(),
    lines: lines.finish(),
    fibers: fibers?.finish() ?? new Float32Array(0),
  };
  if (falling) batches.falling = falling.finish();
  if (organs) {
    // A second stream of random numbers never changes the original model.
    const { rand } = randomSource(seed ^ 721);
    if (flower.id === 'rose') blades.reverse();
    else for (let i = blades.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [blades[i], blades[j]] = [blades[j], blades[i]];
    }
    organs.sites = sites;
    organs.petals = blades.map(({ start, end }, index) => {
      // Use the arc attribute's fourth component, preserving bloom precision.
      // Keep matching strokes and hairs attached even in garden subsets.
      [batches.points, batches.lines, batches.fibers].forEach((data, part) => {
        for (let i = start[part] + 14; i < end[part]; i += part === 2 ? FIBER_STRIDE : STRIDE) {
          data[i] = index + 1;
        }
      });
      const count = (end[0] - start[0]) / STRIDE;
      // Broad petals need more samples when shed at their full size.
      const sampleCount = Math.min(count, Math.max(384, Math.min(3072, Math.ceil(count / 5))));
      const grains = new Float32Array(6 * sampleCount);
      for (let i = 0; i < grains.length; i += 6) {
        const k = start[0] + Math.floor(rand() * count) * STRIDE;
        grains.set(batches.points.subarray(k, k + 6), i);
      }
      return grains;
    });
  }
  return batches;
}
