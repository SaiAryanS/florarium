import { dark, drops, lighting, weather } from '../cinema/environment.js';
import { lifeAssets } from '../life/render.js';
import { createSimulation } from '../physics/simulation.js';
import { particlePrograms } from '../physics/gpu.js';
import { shader } from './wgsl.js';
import { crop, dimensions, flowerFrame, gardenFrame, pollenVertices, tint } from './frame.js';
import { STRIDE, FIBER_STRIDE } from './geometry.js';
import { rotation, smooth } from './math.js';

const depthFormat = 'depth24plus';
const limits = {
  maxBufferSize: 67108864, maxStorageBufferBindingSize: 67108864,
  maxStorageBuffersPerShaderStage: 4, maxBindGroups: 2,
  maxComputeWorkgroupSizeX: 128, maxComputeInvocationsPerWorkgroup: 128,
  maxComputeWorkgroupsPerDimension: 4096, maxTextureDimension2D: 2048,
};
const blend = {
  color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
};

export async function requestGPU(onFailure) {
  if (!navigator.gpu) throw new Error('WebGPU requires a compatible browser and secure origin.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter was available.');
  for (const [key, minimum] of Object.entries(limits)) {
    if (!(adapter.limits[key] >= minimum)) throw new Error('Insufficient WebGPU limit for ' + key);
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  const device = await adapter.requestDevice();
  let stopped = false;
  function stop() { stopped = true; device.destroy(); }
  function fail(message) {
    if (!stopped) onFailure?.(message);
  }
  device.lost.then(info => fail(info.message || 'WebGPU device lost.'));
  device.addEventListener('uncapturederror', event => fail(event.error.message));
  try {
    device.pushErrorScope('validation');
    const module = device.createShaderModule({ code: shader, label: 'Florarium' });
    const both = GPUShaderStage.VERTEX | GPUShaderStage.COMPUTE;
    const input = device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: both, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 256 } },
      ...[1, 2, 3].map(binding => ({ binding, visibility: both, buffer: { type: 'read-only-storage' } })),
    ] });
    const output = device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ] });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [input] });
    const compute = device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [input, output] }),
      compute: { module, entryPoint: 'project' },
    });
    const kinds = ['opaque', 'morph', 'overlay', 'line', 'pick', 'pickLine'];
    const pipelines = await Promise.all([compute, ...kinds.map(kind => {
      const picking = kind.startsWith('pick'), line = kind === 'line' || kind === 'pickLine';
      const translucent = kind === 'overlay' || kind === 'line';
      return device.createRenderPipelineAsync({
        label: kind, layout,
        vertex: {
          module, entryPoint: line ? 'stroke' : 'grain',
          buffers: line ? [] : [{ arrayStride: 32, stepMode: 'instance', attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x4' },
            { shaderLocation: 1, offset: 16, format: 'float32x4' },
          ] }],
        },
        fragment: { module, entryPoint: 'fragment', targets: [
          { format, blend: translucent || kind === 'morph' ? blend : undefined },
        ] },
        primitive: { topology: line ? 'line-list' : 'triangle-strip' },
        depthStencil: { format: depthFormat, depthWriteEnabled: !translucent, depthCompare: 'less-equal' },
        multisample: { count: picking ? 1 : 4 },
      });
    })]);
    const particles = await particlePrograms(device, format, blend);
    const error = await device.popErrorScope();
    if (error) throw error;
    const programs = Object.fromEntries(['project', ...kinds].map((key, i) => [key, pipelines[i]]));
    return { device, format, input, output, programs, particles, stop, features: [...adapter.features].sort(),
      limits: Object.fromEntries(Object.keys(limits).map(key => [key, device.limits[key]])) };
  } catch (error) {
    stop();
    throw error;
  }
}

// A target owns its attachments, geometry and scratch buffers. Pipelines and
// device are shared by the main canvas and temporary offscreen targets.
export function createWebGPU(canvas, gpu, print = false) {
  const { device, programs, format } = gpu;
  const context = print ? null : canvas.getContext('webgpu');
  if (!print && !context) throw new Error('Could not create a WebGPU canvas.');
  context?.configure({ device, format, alphaMode: 'premultiplied' });
  const simulation = createSimulation({ gpu });
  const stats = { buffers: 0, bytes: 0 };
  const buffers = new Set();
  const usages = GPUBufferUsage;
  let closed = false, target, selection, pollen;
  let viewport, matrix = new Float32Array(9);
  let groups = new WeakMap(), outputGroup;
  let uniform, instances, projected, floats, integers, plants;
  const alignment = Math.max(256, device.limits.minUniformBufferOffsetAlignment);
  const limit = Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize);

  function allocate(size, usage, data) {
    if (size > limit) throw new Error('Scene exceeds the WebGPU storage buffer limit.');
    const buffer = device.createBuffer({ size, usage, mappedAtCreation: !!data });
    if (data) {
      new Float32Array(buffer.getMappedRange()).set(data);
      buffer.unmap();
    }
    buffers.add(buffer);
    stats.buffers++;
    stats.bytes += size;
    return buffer;
  }
  function release(buffer) {
    if (!buffers.delete(buffer)) return;
    stats.buffers--;
    stats.bytes -= buffer.size;
    buffer.destroy();
  }
  function batch(data, stride) {
    if (!data?.length) return { count: 0 };
    return { buffer: allocate(data.byteLength, usages.STORAGE, data), stride, count: data.length / stride };
  }
  const life = lifeAssets(upload,dispose);
  function upload({ points, lines, fibers, falling, organs }) {
    return { points: { ...batch(points, STRIDE), organs }, lines: batch(lines, STRIDE),
      fibers: batch(fibers, FIBER_STRIDE), falling: batch(falling, FIBER_STRIDE) };
  }
  function dispose(scene) {
    for (const part of Object.values(scene)) release(part.buffer);
    groups = new WeakMap();
  }
  function reserve(count, copies, marks) {
    if (!uniform || uniform.size < count * alignment) {
      release(uniform);
      uniform = allocate(Math.max(count, 32) * alignment, usages.UNIFORM | usages.COPY_DST);
      floats = new Float32Array(uniform.size / 4);
      integers = new Uint32Array(floats.buffer);
      groups = new WeakMap();
    }
    if (!instances || instances.size < copies * 160) {
      release(instances);
      instances = allocate(Math.max(copies, 128) * 160, usages.STORAGE | usages.COPY_DST);
      plants = new Float32Array(instances.size / 4);
      groups = new WeakMap();
    }
    if (!projected || projected.size < marks * 32) {
      release(projected);
      projected = allocate(Math.ceil(Math.max(1, marks) / 32768) * 1048576, usages.STORAGE | usages.VERTEX);
      outputGroup = device.createBindGroup({ layout: gpu.output, entries: [{ binding: 0, resource: { buffer: projected } }] });
    }
  }
  function bindings(a, b) {
    let entry = groups.get(a);
    if (entry?.b === b) return entry.group;
    const group = device.createBindGroup({ layout: gpu.input, entries: [
      { binding: 0, resource: { buffer: uniform, size: 256 } },
      { binding: 1, resource: { buffer: a.buffer } },
      { binding: 2, resource: { buffer: b.buffer } },
      { binding: 3, resource: { buffer: instances } },
    ] });
    groups.set(a, { b, group });
    return group;
  }

  function surface(w, h, picking = false) {
    const samples = picking ? 1 : 4;
    const texture = (format, sampleCount, usage = GPUTextureUsage.RENDER_ATTACHMENT) =>
      device.createTexture({ size: [w, h], format, sampleCount, usage });
    const depth = texture(depthFormat, samples);
    const msaa = picking ? null : texture(format, samples);
    const image = print || picking ? texture(format, 1, GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC) : null;
    const pitch = Math.ceil(w * 4 / 256) * 256;
    let read;
    return {
      w, h, depth, msaa, image,
      async pixels() {
        // A dedicated staging buffer for each in-flight read. Strip row
        // padding and normalise the native format to top-left RGBA8.
        const staging = read ?? allocate(h * pitch, usages.MAP_READ | usages.COPY_DST);
        read = null;
        try {
          const cmd = device.createCommandEncoder();
          cmd.copyTextureToBuffer({ texture: image }, { buffer: staging, bytesPerRow: pitch }, [w, h]);
          device.queue.submit([cmd.finish()]);
          await staging.mapAsync(GPUMapMode.READ);
          const bytes = new Uint8Array(staging.getMappedRange());
          const pixels = new Uint8ClampedArray(w * h * 4);
          for (let row = 0; row < h; row++) {
            pixels.set(bytes.subarray(row * pitch, row * pitch + w * 4), row * w * 4);
          }
          if (format === 'bgra8unorm') {
            for (let i = 0; i < pixels.length; i += 4) {
              const blue = pixels[i];
              pixels[i] = pixels[i + 2];
              pixels[i + 2] = blue;
            }
          }
          return pixels;
        } finally {
          staging.unmap();
          if (closed || read || !buffers.has(staging)) release(staging);
          else read = staging;
        }
      },
      destroy() {
        depth.destroy();
        msaa?.destroy();
        image?.destroy();
        release(read);
      },
    };
  }
  function resize() {
    dimensions(canvas, device.limits.maxTextureDimension2D);
    viewport = { w: canvas.width, h: canvas.height, crop: [1, 1, 0, 0], brightness: 1 };
  }
  function startTile(w, h, width, height, x, y, brightness) {
    viewport = { w, h, crop: crop(w, h, width, height, x, y), brightness };
  }
  let climate, rainBatch, snowBatch;
  function drawScene(frame, jobs, count, pick) {
    const light=lighting(climate);
    const storm=!pick&&weather(climate);
    if(storm){
      const stream=storm.rain ? rainBatch??=batch(drops(true),STRIDE) : snowBatch??=batch(drops(false),STRIDE);
      job(jobs,[{item:{},time:0,size:1}],{swing:storm.rain?-2:-1},stream,'overlay',1,0,{count:storm.count,storm:true});
    }
    const port = pick ?? viewport;
    port.light=light?.uniforms??dark;
    const { w, h } = port;
    if (!pick && (target?.w !== w || target.h !== h)) {
      target?.destroy();
      target = surface(w, h);
    }
    const dest = pick ? selection : target;
    let total = 0, copies = 0;
    for (const job of jobs) {
      job.base = total;
      job.first = copies;
      copies += job.items.length;
      if (!job.line) total += job.count * job.items.length;
    }
    if (!pick) Object.assign(stats, { particles: total, instances: count, calls: jobs.length });
    reserve(jobs.length, copies, total);
    for (const [index, job] of jobs.entries()) {
      const { stream, other = stream, items, first, base, view, destination } = job;
      const off = index * alignment / 4;
      job.offset = off * 4;
      job.group = bindings(stream, other);
      const r = frame.r;
      for (let i = 0; i < 3; i++) floats.set(r.subarray(i * 3, i * 3 + 3), off + i * 4);
      floats.set([frame.focal, frame.aspect, frame.offset, port.brightness], off + 12);
      floats.set(port.crop, off + 16);
      floats.set([view.swing ?? 0, view.breeze ?? 1, w, h], off + 20);
      floats.set(port.light,off+48);
      floats.set(job.storm?[light.wind,climate.turbulence,0]:simulation.enabled ? [0,0,0] : frame.wind, off + 24);
      floats[off + 27]=view.signal ?? 0;
      floats.set([job.alpha, job.bias, job.progress ?? 0, job.pollen ? 1 : 0], off + 28);
      floats.set(tint(destination?.colour), off + 32);
      floats.set([destination?.bloom ?? 1, destination?.density ?? 1], off + 36);
      integers.set([stream.stride, job.count, stream.count, other.count], off + 40);
      integers.set([first, base, frame.garden ? 1 : 0, pick ? 1 : 0], off + 44);
      for (let i = 0; i < items.length; i++) {
        const { item, id, time, size } = items[i], start = (first + i) * 40;
        if (item.matrix) plants.set(item.matrix, start);
        plants.set(tint(item.colour), start + 16);
        const density = job.line || job.pollen ? 1 : (item.density ?? frame.density ?? 1);
        plants.set([item.bloom ?? 1, density, time, size], start + 20);
        plants.set(simulation.motion(id ? id-1 : 0), start+28);
        if (pick) plants.set([(id & 255) / 255, (id >> 8 & 255) / 255, (id >> 16 & 255) / 255, 1], start + 24);
      }
    }
    if (jobs.length) {
      device.queue.writeBuffer(uniform, 0, floats.buffer, 0, jobs.length * alignment);
      device.queue.writeBuffer(instances, 0, plants.buffer, 0, copies * 160);
    }
    const command = device.createCommandEncoder();
    if (total) {
      const pass = command.beginComputePass();
      pass.setPipeline(programs.project);
      pass.setBindGroup(1, outputGroup);
      for (const job of jobs) {
        if (job.line) continue;
        pass.setBindGroup(0, job.group, [job.offset]);
        pass.dispatchWorkgroups(Math.ceil(job.count / 128), job.items.length);
      }
      pass.end();
    }
    const output = (dest.image ?? context.getCurrentTexture()).createView();
    const pass = command.beginRenderPass({
      colorAttachments: [{
        view: dest.msaa?.createView() ?? output, resolveTarget: dest.msaa ? output : undefined,
        loadOp: 'clear', storeOp: dest.msaa ? 'discard' : 'store', clearValue: [0, 0, 0, print || pick || light ? 0 : 1],
      }],
      depthStencilAttachment: {
        view: dest.depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard',
      },
    });
    pass.setVertexBuffer(0, projected);
    for (const job of jobs) {
      const kind = pick ? (job.line ? 'pickLine' : 'pick') : job.kind;
      pass.setPipeline(programs[kind]);
      pass.setBindGroup(0, job.group, [job.offset]);
      if (job.line) pass.draw(job.count, job.items.length);
      else pass.draw(4, job.count * job.items.length, 0, job.base);
    }
    if (!pick && simulation.draw(pass,frame,port)) stats.calls++;
    pass.end();
    device.queue.submit([command.finish()]);
  }

  function job(jobs, items, view, stream, kind, alpha = 1, bias = 0, options) {
    if (stream?.count && items.length && alpha) jobs.push({
      stream, items, view, kind, alpha, bias, line: kind === 'line', count: stream.count, ...options,
    });
  }
  function lines(jobs, items, view, scene, weight = 1) {
    job(jobs, items, view, scene.lines, 'line', weight * (view.lineAlpha ?? 0.2));
    job(jobs, items, view, scene.fibers, 'line', weight * (view.fiberAlpha ?? 0.7), 0.004);
  }

  function draw(scene, view = {}, time, x, y, settings = {}, orbit = 0, transition, size = canvas) {
    const frame = flowerFrame(size.width, size.height, view, settings, transition);
    frame.r = rotation(matrix, time, x, y, orbit);
    const { progress, next, to } = frame;
    const jobs = [];
    const items = item => [{ item, time, size: frame.size }];
    if (progress > 0) {
      const other = transition.scene.points;
      job(jobs, items(settings), frame, scene.points, 'morph', 1, 0, {
        progress, other, destination: next, count: Math.max(other.count, scene.points.count),
      });
    } else {
      job(jobs, items(settings), frame, scene.points, 'opaque');
      if (!simulation.enabled && (settings.bloom ?? 1) >= 1) job(jobs, items(settings), frame, scene.falling, 'opaque');
    }
    function details(geometry, style, item, weight, falling) {
      if (!weight) return;
      const copies = items(item);
      if (falling && !simulation.enabled) job(jobs, copies, frame, geometry.falling, 'overlay', weight * smooth(0.8, 1, item.bloom ?? 1));
      lines(jobs, copies, { ...style, signal:frame.signal, swing: frame.swing, breeze: frame.breeze }, geometry, weight);
      if (item.pollen && !simulation.enabled) {
        pollen ??= batch(pollenVertices(), STRIDE);
        job(jobs, copies, frame, pollen, 'overlay', 0.84 * weight, 0, { pollen: true });
      }
    }
    details(scene, view, settings, 1 - smooth(0, 0.22, progress), progress > 0 || settings.bloom < 1);
    if (transition) details(transition.scene, to, next, smooth(0.78, 1, progress), true);
    drawScene(frame, jobs, 1);
  }

  function drawGarden(items, camera, time, pick) {
    const { fraction, size } = gardenFrame(items.length, camera, canvas.height);
    items = pick ? items : life.draw(items,camera);
    if(!pick)stats.butterflies=items.reduce((n,item)=>n+(item.insect?1:0),0);
    const grouped = new Map();
    let count = 0;
    for (const [i, item] of items.entries()) {
      if (!item.scene) continue;
      if(!item.extra)count++;
      if (!grouped.has(item.scene)) grouped.set(item.scene, []);
      grouped.get(item.scene).push({ item, id: i + 1, time: time + item.phase, size: size(item.flower.view ?? {}, item.scale) });
    }
    const jobs = [], strokes = [];
    for (const [scene, copies] of grouped) {
      const view = copies[0].item.flower.view ?? {};
      job(jobs, copies, view, scene.points, 'opaque', 1, 0, { count: Math.ceil(scene.points.count * (copies[0].item.extra ? 1 : fraction)) });
      if (!simulation.enabled && scene.falling?.count) job(jobs, copies.filter(({ item }) => item.bloom >= 1), view, scene.falling, 'opaque');
      lines(strokes, copies, view, scene);
    }
    drawScene({ r: camera.r, aspect: camera.aspect, focal: 12 / camera.half, offset: 0,
      garden: true, density: camera.density, wind: [0, 0, 0] }, jobs.concat(strokes), count, pick);
  }

  async function pickGarden(items, camera, time, x, y) {
    const d = 15, r = 7, { width, height } = canvas;
    selection ??= surface(d, d, true);
    const snapshot = items.slice();
    drawGarden(items, camera, time, { w: d, h: d, brightness: 1,
      crop: crop(d, d, width, height, Math.floor(x * width) - r, Math.floor(y * height) - r) });
    const data = await selection.pixels();
    let best = Infinity, result = null;
    for (let i = 0; i < d * d; i++) {
      const id = data[i*4] + 256 * data[i*4+1] + 65536 * data[i*4+2];
      const distance = (i % d - r) ** 2 + (Math.floor(i / d) - r) ** 2;
      if (id && distance < best) { result = snapshot[id - 1]; best = distance; }
    }
    return result;
  }

  async function copyTile(ctx, x, y, sw, sh, left, top) {
    const { w, h } = target;
    const pixels = await target.pixels();
    if (closed) return;
    // putImageData takes straight alpha. Resolve faint strokes before the
    // shared 2D background and halo passes to avoid dark fringes.
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (!alpha || alpha === 255) continue;
      const k = 255 / alpha;
      pixels[i] *= k;
      pixels[i + 1] *= k;
      pixels[i + 2] *= k;
    }
    ctx.putImageData(new ImageData(pixels, w, h), left - x, top - y, x, y, sw, sh);
  }

  function destroy() {
    life.clear();
    simulation.clear();
    closed = true;
    target?.destroy();
    selection?.destroy();
    for (const buffer of buffers) release(buffer);
    context?.unconfigure();
  }

  if (!print) resize();
  return {set environment(value){climate=value;},name: 'WebGPU', gpu, simulation, life, upload, dispose, draw, drawGarden, pickGarden, resize,
    startTile, copyTile, tileLimit: Math.min(2048, device.limits.maxTextureDimension2D), stats, destroy,
    check() { if (closed) throw new Error('This render surface was closed.'); },
    async idle() { await device.queue.onSubmittedWorkDone(); },
  };
}
