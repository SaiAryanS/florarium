import { gardenFrame } from './frame.js';
import { cameraRotation } from './math.js';

// Column-major T · Rz · Rx · Ry · S. Each instance owns its own matrix.
export function updateModel(item) {
  const { matrix: m, x, y, z, rx, ry, rz, scale } = item;
  const rad = Math.PI / 180;
  const a = Math.cos(rz * rad), b = Math.sin(rz * rad);
  cameraRotation(m, ry * rad, rx * rad);
  for (let i = 2; i >= 0; i--) {
    const X = m[i * 3], Y = m[i * 3 + 1], Z = m[i * 3 + 2];
    m[i * 4] = scale * (a * X - b * Y);
    m[i * 4 + 1] = scale * (b * X + a * Y);
    m[i * 4 + 2] = scale * Z;
    m[i * 4 + 3] = 0;
  }
  m[12] = x;
  m[13] = y;
  m[14] = z;
  m[15] = 1;
}

// The renderer, drag handler and selection label use the same camera.
export function gardenCamera(aspect, yaw, pitch, zoom) {
  const r = cameraRotation(new Float32Array(9), yaw, pitch);
  const half = Math.max(3.19, 4.25 / aspect) / zoom;
  function project(x, y, z) {
    const depth = 1 - (r[2] * x + r[5] * y + r[8] * z) / 12;
    return {
      x: 0.5 + (r[0] * x + r[3] * y + r[6] * z) / (2 * half * aspect * depth),
      y: 0.5 - (r[1] * x + r[4] * y + r[7] * z) / (2 * half * depth),
      depth,
    };
  }
  function drag(dx, dy, depth) {
    const k = 2 * half * depth;
    // The inverse of the camera rotation is its transpose.
    return [0, 3, 6].map(i => (r[i] * dx * aspect - r[i + 1] * dy) * k);
  }
  return { aspect, half, r, project, drag };
}

export function createGardenPass(gl, u, drawBatch, setTint, motion) {
  function drawGarden(items, camera, seconds, picking = false) {
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.uniform1i(u.Garden, 1);
    gl.uniformMatrix3fv(u.R, false, camera.r);
    gl.uniform1f(u.Asp, camera.aspect);
    gl.uniform1f(u.F, 12 / camera.half);
    gl.uniform1f(u.Offset, 0);
    gl.uniform1f(u.Progress, 0);
    const { fraction, size } = gardenFrame(items.filter(item=>!item.extra).length, camera, gl.drawingBufferHeight);
    // Draw opaque grains of every instance before any translucent details.
    for (let pass = 0; pass < 2; pass++) {
      gl.uniform1f(u.Density, pass ? 1 : (camera.density ?? 1));
      if (pass && !picking) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
      }
      for (const [index, item] of items.entries()) {
        const { scene, flower, matrix, scale, bloom, colour } = item;
        if (!scene) continue;
        const view = flower.view ?? {};
        const time = seconds + item.phase;
        const advanced = motion(index);
        gl.uniformMatrix4fv(u.Model, false, matrix);
        gl.uniform1f(u.T, time);
        gl.uniform1f(u.Hair, 1 + 0.45 * Math.sin(time * 0.55));
        gl.uniform1f(u.Signal, view.signal ?? 0);
        gl.uniform1f(u.Swing, view.swing ?? 0);
        gl.uniform1f(u.Breeze, view.breeze ?? 1);
        gl.uniform3f(u.Wind, 0, 0, 0);
        gl.uniform1f(u.Bloom, bloom);
        setTint(u.Tint, colour);
        if (picking) {
          const id = index + 1;
          gl.uniform4f(u.Pick, (id & 15) / 15, (id >> 4 & 15) / 15, (id >> 8 & 15) / 15, 1);
        }
        gl.uniform1f(u.Ps, size(view, scale));
        if (!pass) {
          drawBatch(scene.points, gl.POINTS, 1, 0, false, Math.ceil(scene.points.count * (item.extra ? 1 : fraction)), item.batch);
          if (!advanced && bloom >= 1) drawBatch(scene.falling, gl.POINTS, 1, 0, true);
        } else {
          drawBatch(scene.lines, gl.LINES, view.lineAlpha ?? 0.2, 0, false, scene.lines.count, item.batch);
          drawBatch(scene.fibers, gl.LINES, view.fiberAlpha ?? 0.7, 0.004, true);
        }
      }
    }
    gl.uniform1i(u.Garden, 0);
    gl.uniform4f(u.Pick, 0, 0, 0, 0);
  }

  // Project the actual animated grains and strokes into a tiny, single-sample
  // depth buffer around the press. This distinguishes overlapping instances,
  // including copies that share a geometry buffer.
  function pickGarden(items, camera, time, x, y) {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const d = 15, r = (d - 1) / 2;
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    function attach(format, attachment) {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, d, d);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
      return buffer;
    }
    const colour = attach(gl.RGBA4, gl.COLOR_ATTACHMENT0);
    const depth = attach(gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT);
    try {
      gl.disable(gl.DITHER);
      gl.viewport(r - Math.floor(x * w), r - Math.floor((1 - y) * h), w, h);
      drawGarden(items, camera, time, true);
      const pixels = new Uint8Array(d * d * 4);
      gl.readPixels(0, 0, d, d, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let best = Infinity, hit = null;
      for (let i = 0; i < d * d; i++) {
        const dist = (i % d - r) ** 2 + (Math.floor(i / d) - r) ** 2;
        const id = (pixels[i * 4] + 16 * pixels[i * 4 + 1] + 256 * pixels[i * 4 + 2]) / 17;
        if (id && dist < best) {
          best = dist;
          hit = items[id - 1];
        }
      }
      return hit;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.enable(gl.DITHER);
      gl.deleteRenderbuffer(colour);
      gl.deleteRenderbuffer(depth);
      gl.deleteFramebuffer(framebuffer);
    }
  }

  return { drawGarden, pickGarden };
}
