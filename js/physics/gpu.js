import { lightCode } from '../cinema/light.js';
import { samples, tiers } from './settings.js';

const code = /* wgsl */ `
${lightCode(true)}
struct Frame {
  wind: vec4f, climate: vec4f, cursor: vec4f, ray: vec4f, brush: vec4f,
  tick: vec4f, rotation: mat3x3f, lens: vec4f, crop: vec4f, screen: vec4f, counts: vec4f,
  sun:vec4f, warmth:vec4f, neon:vec4f, atmosphere:vec4f,
}
struct Particle {
  position: vec3f, age: f32,
  velocity: vec3f, lifetime: f32,
  colour: vec3f, opacity: f32,
  mass: f32, drag: f32, seed: f32, size: f32,
  angle: f32, spin: f32, kind: f32, delay: f32,
}
struct Grain { local: vec4f, ink: vec4f }
@group(0) @binding(0) var<uniform> f: Frame;
@group(0) @binding(1) var<storage, read_write> pool: array<Particle>;
@group(0) @binding(2) var<storage, read> slots: array<u32>;
@group(0) @binding(3) var<storage, read> shapes: array<Grain>;
@group(0) @binding(4) var<storage, read> visible: array<Particle>;

fn air(p: vec3f, t: f32) -> vec3f {
  let phase = t*f.climate.x*6.283185 - p.x*.95 - p.z*.72 + p.y*.31;
  let pulse = max(0.,sin(phase));
  let speed = (.78 + clamp(p.y*.11,-.3,.32)) * (1. + f.wind.w*pulse*pulse*pulse*pulse);
  var flow = vec3f(f.wind.x,0,f.wind.y)*speed + f.wind.z*f.climate.y*vec3f(
    sin(1.8*p.z+p.y*1.17-t*1.26), .52*sin(p.x*1.68-p.z*.84+t*.87), cos(p.y*1.21-p.x*1.9+t*1.12));
  let mode = f.cursor.w;
  if mode > 0. {
    let diff = f.cursor.xyz-p;
    let offset = diff - dot(diff,f.ray.xyz)*f.ray.xyz;
    let r = length(offset);
    let gain = f.brush.w*3.6*(1.-smoothstep(0.,f.ray.w,r));
    var dir = offset/max(r,.08);
    if mode == 1. { dir = -dir; }
    if mode == 3. { dir = cross(f.ray.xyz,dir); }
    if mode == 4. { dir = f.brush.xyz; }
    flow += gain*dir;
  }
  return flow;
}

@compute @workgroup_size(128)
fn simulate(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= u32(f.tick.w) { return; }
  let slot = slots[id.x];
  var p = pool[slot];
  let dt = 1./60.;
  let blade = p.kind > 0.;
  let phase = p.seed*6.283185;
  // A newly scheduled slot carries a birth step. Initialise it in-place.
  if p.age < 0. {
    p.age = 0.;
    p.velocity = vec3f(cos(phase), .68 + .32*sin(phase*7.), sin(phase))*select(.31,.14,blade);
    p.spin = (1.35 + .55*sin(phase*5.))*select(-1.,1.,p.seed>.5)/p.mass;
  }
  for (var i = u32(p.delay); i < u32(f.tick.y); i++) {
    let flow = air(p.position, f.tick.x + dt*f32(i));
    let drag = p.drag*f.climate.w/p.mass;
    var acceleration = vec3f(0,.38-.13*f.climate.z,0);
    if blade {
      let beat = p.age*4.2+phase;
      acceleration = vec3f(.56*sin(beat),.13*cos(beat*2.),.44*cos(beat))*f.tick.z;
      acceleration.y -= 1.35*f.climate.z;
      p.angle += dt*(p.spin + f.tick.z*sin(beat));
    }
    // Implicit drag is stable even at the highest resistance setting.
    let v = (p.velocity + dt*(acceleration + flow*(drag+.25))) / (1.+dt*drag);
    p.velocity = v * min(1., 3.8/max(.001,length(v)));
    p.position = clamp(p.position + dt*p.velocity, vec3f(-48.), vec3f(48.));
    p.age += dt;
  }
  p.delay = 0.;
  let fraction = p.age/p.lifetime;
  p.opacity = smoothstep(0.,select(.055,.026,blade),fraction)*(1.-smoothstep(.68,1.,fraction));
  if p.kind == 2. { p.opacity = 1.-smoothstep(.68,1.,fraction); }
  pool[slot] = p;
}

struct Vertex { @builtin(position) clip: vec4f, @location(0) ink: vec4f }
@vertex fn draw(@builtin(vertex_index) vertex: u32, @builtin(instance_index) id: u32) -> Vertex {
  let blade = id >= u32(f.counts.x);
  let index = id - min(id,u32(f.counts.x));
  let n = u32(f.counts.y);
  let slot = slots[select(id,u32(f.counts.x)+index/n,blade)];
  let p = visible[slot];
  var pos = p.position;
  var ink = p.colour;
  var alpha = p.opacity;
  if blade {
    let grain = shapes[(slot-u32(f.counts.z))*(arrayLength(&shapes)/${tiers.WebGPU.at(-1)[1]}u) + index%n];
    let v = grain.local.xyz;
    let tilt = p.angle*.73;
    let y = v.y*cos(tilt)-v.z*sin(tilt);
    pos += vec3f(v.x*cos(p.angle)-y*sin(p.angle), v.x*sin(p.angle)+y*cos(p.angle), v.y*sin(tilt)+v.z*cos(tilt));
    ink = grain.ink.rgb;
  } else {
    alpha *= .82+.18*sin(p.age*2.2+p.seed*30.);
  }
  let q = f.rotation * (pos*f.lens.w);
  let w = 6.-q.z;
  if w <= .05 { return Vertex(vec4f(2,2,2,1),vec4f(0)); }
  let xy = vec2f(q.x/f.lens.y,q.y+f.lens.z)*f.lens.x/w;
  let corner = vec2f(f32(vertex&1u),f32(vertex>>1u))*2.-vec2f(1.);
  let size = max(1.,p.size*f.screen.z*6./w*select(1., f.counts.w, blade));
  return Vertex(vec4f(xy*f.crop.xy+f.crop.zw+corner*size/f.screen.xy, .5-.075*q.z, 1.),
    vec4f(illuminate(ink,q,pos,-1.0,p.seed,0.0,f.sun,f.warmth,f.neon,f.atmosphere)*f.screen.w, alpha));
}
@fragment fn fragment(v: Vertex) -> @location(0) vec4f { return v.ink; }
`;

export async function particlePrograms(device, format, blend) {
  const module = device.createShaderModule({ code, label:'Airborne particles' });
  const [compute, draw] = await Promise.all([
    device.createComputePipelineAsync({ layout:'auto', compute:{ module, entryPoint:'simulate' } }),
    device.createRenderPipelineAsync({
      layout:'auto', vertex:{ module, entryPoint:'draw' },
      fragment:{ module, entryPoint:'fragment', targets:[{ format, blend }] },
      primitive:{ topology:'triangle-strip' }, multisample:{ count:4 },
      depthStencil:{ format:'depth24plus', depthCompare:'less-equal', depthWriteEnabled:false },
    }),
  ]);
  return { compute, draw };
}

export function gpuDriver({ device, particles: { compute, draw } }, detail) {
  const [pollen, petals] = tiers.WebGPU.at(-1);
  const capacity = pollen + petals;
  const usage = GPUBufferUsage;
  const buffers = [];
  function allocate(size, type = usage.STORAGE) {
    if (size > Math.min(device.limits.maxBufferSize,device.limits.maxStorageBufferBindingSize))
      throw new Error('Particle allocation exceeds device limits.');
    const buffer = device.createBuffer({size, usage:type|usage.COPY_DST|usage.COPY_SRC});
    buffers.push(buffer);
    return buffer;
  }
  const uniform = allocate(272,usage.UNIFORM), pool = allocate(capacity*80);
  const ids = allocate(capacity*4), shapes = allocate(petals*samples*detail*32);
  const bind = (pipeline, list) => device.createBindGroup({
    layout:pipeline.getBindGroupLayout(0),
    entries:list.flatMap((buffer,binding)=>buffer ? [{binding,resource:{buffer}}] : []),
  });
  const update = bind(compute,[uniform,pool,ids]);
  const render = bind(draw,[uniform,null,ids,shapes,pool]);
  return {
    buffers, bytes: buffers.reduce((sum,b)=>sum+b.size,0),
    spawn(slot, birth, grains) {
      device.queue.writeBuffer(pool,slot*80,birth);
      if (grains) device.queue.writeBuffer(shapes,(slot-pollen)*samples*detail*32,grains);
    },
    copyFrom(other) {
      const cmd = device.createCommandEncoder();
      buffers.forEach((buffer,i)=>cmd.copyBufferToBuffer(other.buffers[i],0,buffer,0,buffer.size));
      device.queue.submit([cmd.finish()]);
    },
    advance(params, slots, count) {
      device.queue.writeBuffer(uniform,0,params.buffer,0,96);
      device.queue.writeBuffer(ids,0,slots.buffer,0,count*4);
      if (!params[21]) return;
      const cmd = device.createCommandEncoder();
      const pass = cmd.beginComputePass();
      pass.setPipeline(compute);
      pass.setBindGroup(0,update);
      pass.dispatchWorkgroups(Math.ceil(count/128));
      pass.end();
      device.queue.submit([cmd.finish()]);
    },
    draw(pass, params, count) {
      device.queue.writeBuffer(uniform,96,params.buffer,96,176);
      pass.setPipeline(draw);
      pass.setBindGroup(0,render);
      pass.draw(4,count);
    },
    destroy() { for (const buffer of buffers) buffer.destroy(); },
  };
}
