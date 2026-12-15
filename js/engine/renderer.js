import { dark, drops, lighting, weather } from '../cinema/environment.js';
import { lifeAssets } from '../life/render.js';
import { createSimulation } from '../physics/simulation.js';
import { STRIDE, FIBER_STRIDE } from './geometry.js';
import { dimensions, pollenVertices, tint, flowerFrame, crop } from './frame.js';
import { rotation, smooth } from './math.js';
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
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, depth: true });
  if (!gl) throw new Error('WebGL is unavailable. Enable hardware acceleration or try another browser.');

  const simulation = createSimulation({ gl });
  let port;
  const stats = { buffers: 0, bytes: 0 };
  let climate, rainBatch, snowBatch;
  function beginFrame(instances) {
    const values=lighting(climate)?.uniforms??dark;
    port.light=values;
    for(const [i,key] of ['sun','warmth','neon','atmosphere'].entries()){
      gl.uniform4fv(u[key],values.slice(i*4,i*4+4));
    }
    gl.clearColor(0,0,0,print||climate?.enabled?0:1);
    Object.assign(stats, { instances, calls: 0, particles: 0 });
  }
  const program = createProgram(gl, print);
  gl.useProgram(program);
  const attributes = names => names.map(name => gl.getAttribLocation(program, name));
  const source = attributes(['aPos', 'aInk', 'aBud', 'aArc']);
  const target = attributes(['bPos', 'aLink', 'bBud', 'bArc']);
  const link = target[1];
  const u = {};
  for (const name of ['R', 'T', 'F', 'Asp', 'Offset', 'Ps', 'Alpha', 'Bias', 'Hair', 'Swing', 'Signal', 'Breeze', 'Wind', 'Tint', 'Density', 'Pollen',
    'ToDensity', 'ToTint', 'Progress', 'Surplus', 'Bloom', 'ToBloom', 'Garden', 'Model', 'Pick', 'Bend', 'Ripple', 'Weather']) {
    u[name] = gl.getUniformLocation(program, 'u' + name);
  }
  for(const key of ['sun','warmth','neon','atmosphere','uStorm'])u[key]=gl.getUniformLocation(program,key);
  const matrix = new Float32Array(9);
  for (const location of source) gl.enableVertexAttribArray(location);
  gl.vertexAttrib4f(link, 0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, print ? 0 : 1);
  if (print) {
    u.Crop = gl.getUniformLocation(program, 'uCrop');
    u.Brightness = gl.getUniformLocation(program, 'uBrightness');
  }
  // Keep opaque black opaque and accumulate coverage for sky and export layers.
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function motion(index) {
    const m = simulation.motion(index);
    gl.uniform4fv(u.Bend,m.subarray(0,4));
    gl.uniform4fv(u.Ripple,m.subarray(4,8));
    gl.uniform4fv(u.Weather,m.subarray(8,12));
    return simulation.enabled;
  }
  function airborne(frame) {
    const storm=weather(climate);
    if(storm){
      const stream=storm.rain ? rainBatch??=uploadBatch(drops(true),STRIDE) : snowBatch??=uploadBatch(drops(false),STRIDE);
      gl.uniform4f(u.uStorm,storm.rain?2:1,lighting(climate).wind,climate.turbulence,port.h*port.crop[1]);
      drawBatch(stream,gl.POINTS,1,0,false,storm.count);
      gl.uniform4f(u.uStorm,0,0,0,0);
    }
    if (simulation.draw({ main:program, source, matrix:frame.r },frame,port)) stats.calls++;
  }

  function resize() {
    dimensions(canvas);
    port = { w:canvas.width, h:canvas.height, crop:[1,1,0,0], brightness:1 };
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  function uploadBatch(vertices, stride) {
    if (!vertices?.length) return { buffer: null, count: 0 };
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    stats.buffers++;
    stats.bytes += vertices.byteLength;
    return { buffer, count: vertices.length / stride, bytes: stride * Float32Array.BYTES_PER_ELEMENT };
  }

  const assets = lifeAssets(upload,dispose);
  const instancing = gl.getExtension('ANGLE_instanced_arrays');
  let transforms;
  function clearTransforms() {
    if (transforms) release(transforms);
    transforms = undefined;
  }
  const life = {
    clear() { assets.clear(); clearTransforms(); },
    draw(items, camera) {
      const all = assets.draw(items, camera);
      stats.butterflies = all.filter(item => item.insect).length;
      if (!instancing || stats.butterflies < 2) {
        clearTransforms();
        return all;
      }
      const groups = new Map(), result = [];
      for (const item of all) {
        if (!item.insect) { result.push(item); continue; }
        if (!groups.has(item.scene)) groups.set(item.scene, []);
        groups.get(item.scene).push(item);
      }
      const data = new Float32Array(stats.butterflies * 15);
      let offset = 0;
      for (const copies of groups.values()) {
        const matrix = copies[0].matrix.slice();
        matrix[3] = -2;
        result.push({ ...copies[0], matrix, batch: { offset, count: copies.length } });
        for (const item of copies) {
          data.set(item.matrix.subarray(12,15),offset);
          data.set(item.matrix.subarray(0,12),offset + 3);
          offset += 15;
        }
      }
      if (!transforms || transforms.count !== stats.butterflies) {
        clearTransforms();
        transforms = uploadBatch(data, STRIDE);
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, transforms.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      }
      return result;
    }
  };
  function upload({ points, lines, fibers, falling, organs }) {
    return {
      points: { ...uploadBatch(points, STRIDE), organs },
      lines: uploadBatch(lines, STRIDE),
      fibers: uploadBatch(fibers, FIBER_STRIDE),
      falling: uploadBatch(falling, FIBER_STRIDE),
    };
  }

  function release(batch) {
    if (batch.buffer) {
      gl.deleteBuffer(batch.buffer);
      stats.buffers--;
      stats.bytes -= batch.count * batch.bytes;
    }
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
    gl.vertexAttribPointer(locations[3], 4, gl.FLOAT, false, bytes, base + 44);
  }

  function drawBatch(batch, mode, alpha, bias, animated = false, count = batch.count, instances) {
    if (!batch.count || !alpha) return;
    bind(batch, source);
    if (animated) {
      gl.enableVertexAttribArray(link);
      gl.vertexAttribPointer(link, 4, gl.FLOAT, false, batch.bytes, STRIDE * 4);
    }
    gl.uniform1f(u.Alpha, alpha);
    gl.uniform1f(u.Bias, bias);
    stats.calls++;
    if (mode === gl.POINTS) stats.particles += count;
    if (instances) {
      bind(transforms, target, instances.offset / STRIDE);
      for (const location of target) {
        gl.enableVertexAttribArray(location);
        instancing.vertexAttribDivisorANGLE(location, 1);
      }
      instancing.drawArraysInstancedANGLE(mode, 0, count, instances.count);
      if (mode === gl.POINTS) stats.particles += count * (instances.count - 1);
      for (const location of target) {
        instancing.vertexAttribDivisorANGLE(location, 0);
        gl.disableVertexAttribArray(location);
      }
    } else gl.drawArrays(mode, 0, count);
    if (animated) gl.disableVertexAttribArray(link);
  }

  // Pair the two existing buffers directly. The tail of the larger one
  // reuses partners from the smaller one and fades in or out in flight.
  function morph(a, b, progress, settings) {
    const common = Math.min(a.count, b.count);
    const total = Math.max(a.count, b.count);
    if (!common) return;
    stats.particles += total;
    stats.calls += Math.ceil(total / common);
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

  function setTint(location, hex) {
    gl.uniform4f(location, ...tint(hex));
  }

  function details(scene, view, settings, weight, includeFalling = true) {
    if (!weight) return;
    setTint(u.Tint, settings.colour);
    gl.uniform1f(u.Bloom, settings.bloom ?? 1);
    gl.uniform1f(u.Density, settings.density ?? 1);
    if (includeFalling && !simulation.enabled) drawBatch(scene.falling, gl.POINTS, weight * smooth(0.8, 1, settings.bloom ?? 1), 0, true);
    gl.uniform1f(u.Density, 1);
    drawBatch(scene.lines, gl.LINES, weight * (view.lineAlpha ?? 0.2), 0);
    drawBatch(scene.fibers, gl.LINES, weight * (view.fiberAlpha ?? 0.7), 0.004, true);
    if (settings.pollen && !simulation.enabled) {
      scene.pollen ??= uploadBatch(pollenVertices(), STRIDE);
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
    const frame = flowerFrame(width, height, view, settings, transition);
    const { aspect, to, next, progress } = frame;
    beginFrame(1);
    gl.uniform3f(u.Wind, ...(motion(0) ? [0,0,0] : frame.wind));
    gl.uniform1f(u.Density, settings.density ?? 1);
    setTint(u.Tint, settings.colour);
    gl.uniformMatrix3fv(u.R, false, rotation(matrix, time, x, y, orbit));
    gl.uniform1f(u.T, time);
    gl.uniform1f(u.Signal, frame.signal);
    gl.uniform1f(u.Swing, frame.swing);
    gl.uniform1f(u.Breeze, frame.breeze);
    gl.uniform1f(u.Asp, aspect);
    gl.uniform1f(u.Bloom, settings.bloom ?? 1);
    gl.uniform1f(u.F, frame.focal);
    gl.uniform1f(u.Offset, frame.offset);
    gl.uniform1f(u.Ps, frame.size);
    gl.uniform1f(u.Hair, 1 + 0.45 * Math.sin(time * 0.55));

    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (progress > 0) {
      gl.enable(gl.BLEND);
      morph(scene.points, transition.scene.points, progress, next);
    } else {
      gl.disable(gl.BLEND);
      drawBatch(scene.points, gl.POINTS, 1, 0);
      if (!simulation.enabled && (settings.bloom ?? 1) >= 1) drawBatch(scene.falling, gl.POINTS, 1, 0, true);
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    details(scene, view, settings, 1 - smooth(0, 0.22, progress), progress > 0 || settings.bloom < 1);
    if (transition) details(transition.scene, to, next, smooth(0.78, 1, progress));
    airborne({ ...frame, r: matrix });
  }

  const garden = createGardenPass(gl, u, drawBatch, setTint, motion);
  const renderer = {
    set environment(value){climate=value;},
    name: 'WebGL', simulation, life, resize, upload, draw, dispose, stats,
    pickGarden(...args) {
      const { calls, particles } = stats;
      try { return garden.pickGarden(...args); }
      finally { Object.assign(stats, { calls, particles }); }
    },
    drawGarden(items, camera, seconds) {
      beginFrame(items.filter(item => item.scene).length);
      const all=life.draw(items,camera);
      garden.drawGarden(all, camera, seconds);
      airborne({ r:camera.r, focal:12/camera.half, aspect:camera.aspect, garden:true, offset:0 });
    },
    destroy() {
      if(rainBatch)release(rainBatch);
      if(snowBatch)release(snowBatch);
      life.clear();
      simulation.clear();
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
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
      port = { w,h,crop:crop(w,h,width,height,x,y),brightness };
      gl.uniform4f(u.Crop, ...port.crop);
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

