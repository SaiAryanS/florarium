import { lightCode, precipitation } from '../cinema/light.js';
// The input is the worker's packed 15- or 19-float stream. Storage reads
// avoid the padding a WGSL struct containing several vec3 fields would add.
export const shader = /* wgsl */ `
${lightCode(true)}
struct Draw {
  rotation: mat3x3f,
  lens: vec4f,       // focal length, aspect, vertical offset, brightness
  crop: vec4f,
  motion: vec4f,     // pendulum, breeze, viewport width, height
  wind: vec4f,
  style: vec4f,      // alpha, depth bias, transition, pollen
  targetTint: vec4f,
  targetState: vec4f,
  counts: vec4u,     // stride, submitted, source, target
  offsets: vec4u,
  sun: vec4f, warmth: vec4f, neon: vec4f, atmosphere: vec4f,    // plant index, output base, garden, picking
}
struct Plant {
  model: mat4x4f,
  tint: vec4f,
  state: vec4f,      // bloom, density, clock, grain diameter
  pick: vec4f,
  bend: vec4f,
  ripple: vec4f,
  weather: vec4f,
}
struct Pose { clip: vec4f, ink: vec4f, diameter: f32 }
struct Mark { centre: vec4f, colour: vec4f }
struct Vertex { @builtin(position) position: vec4f, @location(0) colour: vec4f }

@group(0) @binding(0) var<uniform> d: Draw;
@group(0) @binding(1) var<storage, read> a: array<f32>;
@group(0) @binding(2) var<storage, read> b: array<f32>;
@group(0) @binding(3) var<storage, read> plants: array<Plant>;
@group(1) @binding(0) var<storage, read_write> marks: array<Mark>;

fn flow(p: vec3f, t: f32) -> vec3f {
  return vec3f(
    sin(p.y*1.9 + t*0.55) + 0.6*sin(p.z*3.1 + p.x*1.3 + t*0.37),
    sin(p.x*2.2 + t*0.47 + 1.7) + 0.6*sin(p.z*2.7 - t*0.41 + p.y*0.9),
    sin(p.x*2.9 + p.y*1.1 + t*0.43) + 0.6*sin(p.y*2.5 - t*0.52));
}
fn turn(angle: f32) -> mat2x2f {
  return mat2x2f(cos(angle), sin(angle), -sin(angle), cos(angle));
}
fn pigment(c: vec3f, part: f32, tint: vec4f, bloom: f32) -> vec3f {
  if part <= 0.0 || (tint.a == 0.0 && part < 4.0) { return c; }
  let peak = max(c.r, max(c.g, c.b));
  let chroma = 1.0 - min(c.r, min(c.g, c.b)) / max(0.001, peak);
  let dye = 0.18 + 0.82 * sqrt(chroma);
  let ink = mix(c, mix(vec3f(peak), peak * tint.rgb, dye), 0.94 * tint.a);
  if part >= 4.0 && bloom < 0.55 {
    let green = vec3f(c.g * 0.49, peak * 0.62, c.g * 0.16);
    return mix(green, ink, smoothstep(0.05, 0.55, bloom));
  }
  return ink;
}
fn unfold(p: vec3f, bud: vec4f, arc: vec3f, bloom: f32) -> vec3f {
  if bloom >= 1.0 || bud.x == 0.0 || abs(bud.x) == 2.0 || bud.x == 3.0 { return p; }
  let start = fract(abs(bud.x));
  let k = smoothstep(start, min(1.0, 0.78 + 0.7 * start), bloom);
  return mix(bud.yzw, p, k) + 4.0 * k * (1.0 - k) * arc;
}

fn pose(index: u32, copy: u32) -> Pose {
  if d.motion.x < 0.0 {
    let start=index*15u;
    let seed=vec4f(a[start],a[start+1],a[start+2],a[start+6]);
    let rain=-d.motion.x-1.0;
    let atmosphere=d.atmosphere;
    let sun=d.sun;
    let warmth=d.warmth;
    let wind=d.wind.x;
    let turbulence=d.wind.y;
    let aspect=d.lens.y;
    let height=d.motion.w*d.crop.y;
    ${precipitation(true)}
    return Pose(vec4f(xy*d.crop.xy+d.crop.zw,0.655-seed.z*0.3,1),vec4f(c*d.lens.w,alpha),radius);
  }
  let plant = plants[d.offsets.x + copy];
  let bloom = plant.state.x;
  let time = plant.state.z;
  let progress = d.style.z;
  let hidden = Pose(vec4f(2,2,2,1), vec4f(0), 0);
  let i = (index % d.counts.z) * d.counts.x;
  let pos = vec3f(a[i], a[i+1], a[i+2]);
  let colour = vec3f(a[i+3], a[i+4], a[i+5]);
  var s = a[i+6];
  let rank = a[i+14];
  let bud = vec4f(a[i+7], a[i+8], a[i+9], a[i+10]);
  let arc = vec3f(a[i+11], a[i+12], a[i+13]);
  var link = vec3f(0);
  var tip = 0.0;
  if d.counts.x == 19u {
    link = vec3f(a[i+15], a[i+16], a[i+17]);
    tip = a[i+18];
  }
  var p = unfold(pos, bud, arc, bloom);
  var ink = pigment(colour, bud.x, plant.tint, bloom);
  var opacity = d.style.x;
  if bloom < 1.0 && abs(bud.x) == 2.0 && tip >= 0.0 { opacity *= smoothstep(0.9, 1.0, bloom); }
  var size = plant.state.w;
  var visibility = step(fract(s * 239.27), plant.state.y);
  if rank > 0.0 && rank <= plant.weather.y { visibility = 0.0; }
  // Garden-only instance data. Zero bypasses all developmental effects.
  let mode = plant.model[0].w;
  if (d.offsets.z != 0u && mode < 0.0) {
    if (bud.y > 0.0) {
      let angle = mix(plant.model[1].w,plant.model[2].w,bud.y-1.0);
      let wing = turn(angle*sign(p.x)) * p.xz;
      p = vec3f(wing.x,p.y,wing.y);
      if (ink.b > ink.r) { ink *= vec3f(0.84+0.27*sin(angle),0.84+0.28*cos(angle),1.05); }
      if (plant.tint.a > 0.0) { ink = pigment(ink,1.0,plant.tint,1.0); }
    }
  }
  if (d.offsets.z != 0u && mode > 0.0) {
    let agePlant = mode-1.0;
    let onset = plant.model[1].w;
    if (rank < 0.0) {
      let birth = fract(-rank);
      let development = smoothstep(birth,birth+0.145,agePlant);
      if (agePlant < birth) { visibility = 0.0; }
      if (rank <= -2.0) {
        p = mix(bud.yzw,p,development);
        p.y += 0.27*sin(3.14159*development)*length(p-bud.yzw);
        ink = mix(ink,vec3f(0.88,0.34,0.06)*ink.g,plant.model[2].w);
      }
      ink *= mix(vec3f(1.3,1.14,0.67),vec3f(1.0),development);
    } else if (agePlant < onset+0.1) {
      let expansion = smoothstep(onset,onset+0.1,agePlant);
      if (s >= expansion || d.style.x < 1.0) { visibility = 0.0; }
      p -= (1.0-expansion)*arc;
      ink = mix(vec3f(0.22,0.38,0.09),ink,expansion);
      size *= expansion;
    }
  }
  if progress > 0.0 {
    let j = (index % d.counts.w) * 15u;
    let other = vec3f(b[j], b[j+1], b[j+2]);
    let rgb = vec3f(b[j+3], b[j+4], b[j+5]);
    let seed = b[j+6];
    let closed = vec4f(b[j+7], b[j+8], b[j+9], b[j+10]);
    let bend = vec3f(b[j+11], b[j+12], b[j+13]);
    let h = fract(vec3f(s, seed, s + seed) * vec3f(43.71,113.17,83.57) + pos.yzx * 2.89);
    let wave = 0.5 + 0.5 * sin(pos.y * 2.2 + pos.x + other.z * 0.7);
    let t = clamp((progress - 0.18 * h.z - 0.1 * wave) / 0.72, 0.0, 1.0);
    let k = smoothstep(0.0, 1.0, t);
    let cloud = 4.0 * k * (1.0 - k);
    let angle = 6.283185 * h.x + 2.6 * t;
    let z = 2.0 * h.y - 1.0;
    let ray = vec3f(cos(angle) * sqrt(1.0-z*z), z, sin(angle) * sqrt(1.0-z*z));
    p = mix(p, unfold(other, closed, bend, d.targetState.x), k);
    let eddy = flow(p * 1.3 + ray, time + t * 4.0);
    p += cloud * (ray * (0.28 + 1.43 * h.z) + 0.25 * eddy + vec3f(0, 0.23, 0));
    ink = mix(ink, pigment(rgb, closed.x, d.targetTint, d.targetState.x), k);
    ink += vec3f(cloud * (0.045 + 0.23 * h.x * h.x));
    visibility = mix(visibility, step(fract(seed * 239.27), d.targetState.y), k);
    if index >= d.counts.w { visibility *= 1.0 - k; }
    if index >= d.counts.z { visibility *= k; }
    opacity *= visibility * (1.0 - 0.74 * cloud);
    size *= 1.0 - 0.46 * cloud;
    s = mix(s, seed, k);
  }
  if d.style.w > 0.0 {
    let age = fract(s + time * (0.042 + 0.013 * sin(s * 314.0)));
    p.y += 4.6 * (age - 0.5);
    let drift = 0.21 * flow(p, time).xz + (age - 0.3) * 1.25 * d.wind.xy;
    p += vec3f(drift.x, 0, drift.y);
    opacity *= sin(3.14159 * age) * (0.65 + 0.35 * sin(time * 1.7 + 71.0 * s));
    size *= 0.86 + 0.43 * sin(s * 826.0);
  }
  if visibility <= 0.0 { return hidden; }
  if tip < 0.0 {
    let age = fract(time / 18.0 - (1.0 + tip)) * 18.0;
    if age > 7.0 { return hidden; }
    p = vec3f(p.x, turn(age * 1.8 + tip) * p.yz);
    p = vec3f(turn(age * 1.2) * p.xy, p.z);
    p *= smoothstep(0.0, 0.22, age) * (1.0 - smoothstep(6.15, 7.0, age));
    p += link + vec3f(0.22 * sin(age * 2.2) + age * 0.09, -age * 0.66 + 0.06 * sin(age * 3.7), 0.16 * sin(age * 2.9));
    tip = 0.0;
  }
  let rest = p;
  if d.motion.x > 0.0 {
    let angle = 0.97 * time + 0.85 * p.x + p.z;
    p += max(0.0, 1.44 - p.y) * d.motion.x * vec3f(sin(angle), 0, 0.52 * cos(angle));
  }
  if dot(d.wind.xy, d.wind.xy) > 0.0 {
    let reach = mix(p.y + 2.2, 1.52 - p.y, d.wind.z);
    let gust = 0.48 + 0.29 * sin(1.4 * time - p.y) + 0.19 * sin(2.3 * time + p.z + p.x);
    p += vec3f(d.wind.x, 0, d.wind.y) * gust * 0.038 * reach * reach;
  }
  p += 0.045 * d.motion.y * flow(p,time);
  p += 0.012 * d.motion.y * flow(p*3.7 + vec3f(4), time*1.9);
  p += 0.0035 * vec3f(sin(time*2.3 + s*90.0), cos(time*2.9 + s*70.0), sin(time*1.7 + s*50.0));
  if tip > 0.0 {
    var hv = link * (1.0 + 0.45 * sin(time * 0.55)) * (0.7 + 0.5*sin(time*1.4 + s*40.0));
    hv += length(link) * 0.4 * vec3f(sin(time*2.1 + s*40.0), cos(time*1.7 + s*47.0), sin(time*1.3 + s*52.0));
    p += hv;
  }
  if bloom < 0.86 && bud.x > 0.0 && progress == 0.0 && dot(link,link) > 0.0 {
    opacity *= smoothstep(0.0, 0.86, bloom);
  }
  if plant.weather.z > 0.0 {
    let reach = clamp((rest.y - plant.bend.w) * plant.weather.w, 0.0, 1.0);
    let leaf = select(select(1.0, 0.65, bud.x < 0.0), 0.42, bud.x == 0.0);
    let wave = sin(plant.weather.x * 5.2 + p.x * 5.0 + p.z * 3.0 + p.y * 1.7);
    let ripple = plant.ripple.xyz * reach + plant.ripple.w * leaf * vec3f(0.3 * wave, wave, cos(4.0*p.y + 3.7*plant.weather.x + p.z));
    p = mix(rest, p, smoothstep(0.0, 0.14, reach));
    p += plant.weather.z * reach * reach * (plant.bend.xyz + ripple);
  }
  if d.offsets.z != 0u { p = 0.5 * (plant.model * vec4f(p, 1)).xyz; }
  let q = d.rotation * p;
  let w = 6.0 - q.z;
  let xy = vec2f(q.x/d.lens.y, q.y + d.lens.z) * d.lens.x;
  // WebGPU clip depth runs from zero to w.
  let clip = vec4f(xy*d.crop.xy + d.crop.zw*w, (0.5 - 0.5*(q.z*0.15 + d.style.y))*w, w);
  let tissue=select(bud.x,bud.y,d.offsets.z!=0u && mode<0.0);
  ink=illuminate(ink,q,pos,tissue,s,d.wind.w,d.sun,d.warmth,d.neon,d.atmosphere);
  var rgba = vec4f(ink*d.lens.w, opacity * (1.0 - 0.45*tip));
  if d.offsets.w != 0u {
    if opacity < 0.01 { return hidden; }
    rgba = plant.pick;
  }
  return Pose(clip, rgba, size * 6.0 / w);
}

// A compute invocation evaluates the expensive deformation once for all four
// corners. The dispatch's second axis spans copies of the same source stream.
@compute @workgroup_size(128)
fn project(@builtin(global_invocation_id) gid: vec3u) {
  if gid.x >= d.counts.y { return; }
  let m = pose(gid.x, gid.y);
  let index = d.offsets.y + gid.y*d.counts.y + gid.x;
  let centre = m.clip.xyz / m.clip.w;
  if m.diameter <= 0.0 || any(abs(centre.xy) > vec2f(1)) {
    marks[index] = Mark(vec4f(2,2,2,0), vec4f(0));
  } else {
    marks[index] = Mark(vec4f(centre, max(1.0, m.diameter)), m.ink);
  }
}

@vertex fn grain(@builtin(vertex_index) id: u32, @location(0) centre: vec4f, @location(1) ink: vec4f) -> Vertex {
  let corner = vec2f(f32(id & 1u), f32(id >> 1u)) * 2.0 - vec2f(1);
  let delta = corner * centre.w / d.motion.zw;
  return Vertex(vec4f(centre.xy + delta, centre.z, 1), ink);
}
@vertex fn stroke(@builtin(vertex_index) id: u32, @builtin(instance_index) copy: u32) -> Vertex {
  let m = pose(id, copy);
  return Vertex(m.clip, m.ink);
}
@fragment fn fragment(v: Vertex) -> @location(0) vec4f { return v.colour; }
`;
