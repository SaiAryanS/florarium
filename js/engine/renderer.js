import { STRIDE, FIBER_STRIDE } from './geometry.js';
import { randomSource, rotation, smooth } from './math.js';
import { createGardenPass } from './garden-pass.js';
import { vertexShader, fragmentShader } from './shaders.js';

function createProgram(gl, print) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, print ? '#define PRINT\n' + source : source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program).map(shader => gl.getShaderInfoLog(shader));
    throw new Error([...logs, gl.getProgramInfoLog(program)].join('\n'));
  }
  return program;
}

export function createRenderer(canvas, print = false) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: print, premultipliedAlpha: true, depth: true });
  if (!gl) throw new Error('WebGL is unavailable. Enable hardware acceleration or try another browser.');

  const program = createProgram(gl, print);
  gl.useProgram(program);
  const attributes = names => names.map(name => gl.getAttribLocation(program, name));
  const source = attributes(['aPos', 'aInk', 'aBud', 'aArc']);
  const target = attributes(['bPos', 'aLink', 'bBud', 'bArc']);
  const link = target[1];
  const u = {};
  for (const name of ['R', 'T', 'F', 'Asp', 'Offset', 'Ps', 'Alpha', 'Bias', 'Hair', 'Swing', 'Breeze', 'Wind', 'Tint', 'Density', 'Pollen',
    'ToDensity', 'ToTint', 'Progress', 'Surplus', 'Bloom', 'ToBloom', 'Garden', 'Model', 'Pick']) {
    u[name] = gl.getUniformLocation(program, 'u' + name);
  }
  const matrix = new Float32Array(9);
  for (const location of source) gl.enableVertexAttribArray(location);
  gl.vertexAttrib4f(link, 0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, print ? 0 : 1);
  if (print) {
    u.Crop = gl.getUniformLocation(program, 'uCrop');
    u.Brightness = gl.getUniformLocation(program, 'uBrightness');
    // The transparent canvas contains premultiplied colour, including fine strokes.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  } else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    // Keep Retina detail while bounding the cost of multisampling large displays.
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(6000000 / (w * h)));
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  function uploadBatch(vertices, stride) {
    if (!vertices?.length) return { buffer: null, count: 0 };
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    return { buffer, count: vertices.length / stride, bytes: stride * Float32Array.BYTES_PER_ELEMENT };
  }

  function upload({ points, lines, fibers, falling }) {
    return {
      points: uploadBatch(points, STRIDE),
      lines: uploadBatch(lines, STRIDE),
      fibers: uploadBatch(fibers, FIBER_STRIDE),
      falling: uploadBatch(falling, FIBER_STRIDE),
    };
  }

  function release(batch) {
    if (batch.buffer) gl.deleteBuffer(batch.buffer);
    batch.buffer = null;
    batch.count = 0;
  }

  function dispose(scene) {
    for (const batch of Object.values(scene)) release(batch);
  }

  function bind({ buffer, bytes }, locations, first = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const base = first * bytes;
    gl.vertexAttribPointer(locations[0], 3, gl.FLOAT, false, bytes, base);
    gl.vertexAttribPointer(locations[1], 4, gl.FLOAT, false, bytes, base + 12);
    gl.vertexAttribPointer(locations[2], 4, gl.FLOAT, false, bytes, base + 28);
    gl.vertexAttribPointer(locations[3], 3, gl.FLOAT, false, bytes, base + 44);
  }

  function drawBatch(batch, mode, alpha, bias, animated = false, count = batch.count) {
    if (!batch.count || !alpha) return;
    bind(batch, source);
    if (animated) {
      gl.enableVertexAttribArray(link);
      gl.vertexAttribPointer(link, 4, gl.FLOAT, false, batch.bytes, STRIDE * 4);
    }
    gl.uniform1f(u.Alpha, alpha);
    gl.uniform1f(u.Bias, bias);
    gl.drawArrays(mode, 0, count);
    if (animated) gl.disableVertexAttribArray(link);
  }

  // Pair the two existing buffers directly. The tail of the larger one
  // reuses partners from the smaller one and fades in or out in flight.
  function morph(a, b, progress, settings) {
    const common = Math.min(a.count, b.count);
    const total = Math.max(a.count, b.count);
    if (!common) return;
    for (const location of target) gl.enableVertexAttribArray(location);
    gl.uniform1f(u.Progress, progress);
    gl.uniform1f(u.ToBloom, settings.bloom ?? 1);
    gl.uniform1f(u.ToDensity, settings.density ?? 1);
    setTint(u.ToTint, settings.colour);
    gl.uniform1f(u.Alpha, 1);
    gl.uniform1f(u.Bias, 0);
    for (let first = 0; first < total; first += common) {
      bind(a, source, first % a.count);
      bind(b, target, first % b.count);
      gl.uniform1f(u.Surplus, first === 0 ? 0 : Math.sign(b.count - a.count));
      gl.drawArrays(gl.POINTS, 0, Math.min(common, total - first));
    }
    gl.uniform1f(u.Progress, 0);
    for (const location of target) gl.disableVertexAttribArray(location);
  }

  function makePollen() {
    const { rand, rnd } = randomSource(804);
    const points = new Float32Array(340 * STRIDE);
    for (let i = 0; i < points.length; i += STRIDE) {
      points.set([rnd(-2.5, 2.5), rnd(-0.18, 0.18), rnd(-1.5, 1.5), 1, rnd(0.72, 0.94), 0.44, rand()], i);
    }
    return uploadBatch(points, STRIDE);
  }

  function setTint(location, hex) {
    const rgb = hex ? parseInt(hex.slice(1), 16) : 0;
    gl.uniform4f(location, (rgb >> 16) / 255, (rgb >> 8 & 255) / 255, (rgb & 255) / 255, hex ? 1 : 0);
  }

  function details(scene, view, settings, weight, includeFalling = true) {
    if (!weight) return;
    setTint(u.Tint, settings.colour);
    gl.uniform1f(u.Bloom, settings.bloom ?? 1);
    gl.uniform1f(u.Density, settings.density ?? 1);
    if (includeFalling) drawBatch(scene.falling, gl.POINTS, weight * smooth(0.8, 1, settings.bloom ?? 1), 0, true);
    gl.uniform1f(u.Density, 1);
    drawBatch(scene.lines, gl.LINES, weight * (view.lineAlpha ?? 0.2), 0);
    drawBatch(scene.fibers, gl.LINES, weight * (view.fiberAlpha ?? 0.7), 0.004, true);
    if (settings.pollen) {
      scene.pollen ??= makePollen();
      gl.uniform1i(u.Pollen, 1);
      drawBatch(scene.pollen, gl.POINTS, 0.84 * weight, 0);
      gl.uniform1i(u.Pollen, 0);
    } else if (scene.pollen) {
      release(scene.pollen);
      delete scene.pollen;
    }
  }

  function draw(scene, view = {}, time, x, y, settings = {}, orbit = 0, transition, surface = {}) {
    const width = surface.width ?? gl.drawingBufferWidth, height = surface.height ?? gl.drawingBufferHeight;
    const aspect = width / height;
    const to = transition?.view ?? view;
    const next = transition?.settings ?? settings;
    const progress = transition?.progress ?? 0;
    const k = smooth(0, 1, progress);
    const mix = (a, b) => a + (b - a) * k;
    const field = (key, fallback) => mix(view[key] ?? fallback, to[key] ?? fallback);
    const zoom = mix(settings.zoom ?? 1, next.zoom ?? 1);
    const wind = (s, axis) => (s.wind ?? 0) * axis((s.direction ?? 0) * Math.PI / 180);
    gl.uniform3f(u.Wind, mix(wind(settings, Math.cos), wind(next, Math.cos)),
      mix(wind(settings, Math.sin), wind(next, Math.sin)), mix(view.swing ? 1 : 0, to.swing ? 1 : 0));
    gl.uniform1f(u.Density, settings.density ?? 1);
    setTint(u.Tint, settings.colour);
    gl.uniformMatrix3fv(u.R, false, rotation(matrix, time, x, y, orbit));
    gl.uniform1f(u.T, time);
    gl.uniform1f(u.Swing, field('swing', 0));
    gl.uniform1f(u.Breeze, field('breeze', 1));
    gl.uniform1f(u.Asp, aspect);
    gl.uniform1f(u.Bloom, settings.bloom ?? 1);
    gl.uniform1f(u.F, zoom * Math.min(6 / field('halfHeight', 2), 6 * aspect / field('halfWidth', 1.8)));
    gl.uniform1f(u.Offset, field('offset', 0.22));
    gl.uniform1f(u.Ps, Math.sqrt(zoom) * Math.max(1.6, Math.min(height, width * 1.2) / 900 * field('pointSize', 2.5)));
    gl.uniform1f(u.Hair, 1 + 0.45 * Math.sin(time * 0.55));

    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (progress > 0) {
      gl.enable(gl.BLEND);
      morph(scene.points, transition.scene.points, progress, next);
    } else {
      gl.disable(gl.BLEND);
      drawBatch(scene.points, gl.POINTS, 1, 0);
      if ((settings.bloom ?? 1) >= 1) drawBatch(scene.falling, gl.POINTS, 1, 0, true);
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    details(scene, view, settings, 1 - smooth(0, 0.22, progress), progress > 0 || settings.bloom < 1);
    if (transition) details(transition.scene, to, next, smooth(0.78, 1, progress));
  }

  const renderer = { resize, upload, draw, dispose, ...createGardenPass(gl, u, drawBatch, setTint) };
  if (!print) resize();
  else {
    renderer.tileLimit = Math.min(2048, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    renderer.startTile = (w, h, width, height, x, y, brightness) => {
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h || gl.isContextLost()) {
        throw new Error('The graphics surface is unavailable. Close and reopen this view.');
      }
      gl.viewport(0, 0, w, h);
      // Transform clip coordinates from the full projection to this top-left tile.
      gl.uniform4f(u.Crop, width / w, height / h, (width - 2 * x) / w - 1, 1 - (height - 2 * y) / h);
      gl.uniform1f(u.Brightness, brightness);
    };
    renderer.check = () => {
      if (gl.isContextLost()) throw new Error('Graphics interrupted. Close and reopen this view.');
      if (gl.getError() !== gl.NO_ERROR) {
        throw new Error('Insufficient graphics resources. Try a smaller image or fewer plants.');
      }
    };
  }
  return renderer;
}

