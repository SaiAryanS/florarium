import { mix3, randomSource } from './math.js';

// Mature XYZ, RGB + phase, part + closed XYZ, and a three-axis arc.
// The same four attributes can be bound twice even on 8-slot WebGL 1.
export const STRIDE = 14;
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
export function generateFlower(flower, seed = flower.seed) {
  const { rand, rnd } = randomSource(seed);
  const points = new Vertices(STRIDE, flower.pointCapacity ?? 16384);
  const lines = new Vertices(STRIDE, 4096);
  let fibers, falling, tag = 0, pivot, fold, initial;
  // The shader reads 0 for static tissue, ±1 for petals/emerging organs,
  // ±2 for late tinted/neutral details, 3 for coloured buds and 4 for
  // green immature rays. Fractions delay individual whorls and florets.
  function part(value = 0, center, closed, scale = 0) {
    tag = value;
    pivot = center;
    fold = closed;
    initial = scale;
  }
  function emit(batch, p, c, phase, u, v, vector, tip) {
    if (fold && u !== undefined) {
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
    petals(center, delay, closed, { green = false } = {}) {
      part((green ? 4 : 1) + delay, center, closed);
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
  const batches = {
    points: points.finish(),
    lines: lines.finish(),
    fibers: fibers?.finish() ?? new Float32Array(0),
  };
  if (falling) batches.falling = falling.finish();
  return batches;
}
