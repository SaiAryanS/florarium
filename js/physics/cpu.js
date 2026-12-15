import { lightCode } from '../cinema/light.js';
import { smooth, clamp } from '../engine/math.js';
import { air } from './field.js';
import { step, samples, tiers } from './settings.js';

// WebGL 1 has no compute stage. Integrate a smaller packed pool and submit
// the visible 3D grains to a single depth-tested point draw.
export function cpuDriver(gl,detail) {
  const [pollen, petals, grains] = tiers.WebGL.at(-1);
  const pool = new Float32Array((pollen+petals)*20);
  const shapes = new Float32Array(petals*samples*detail*8);
  const points = new Float32Array((pollen+petals*grains*detail)*8);
  const flow = [0,0,0];
  const program = gl.createProgram();
  function compile(type,source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  compile(gl.VERTEX_SHADER,`
    attribute vec4 position, ink;
    ${lightCode(false)}
    uniform vec4 lens, crop, screen,sun,warmth,neon,atmosphere;
    uniform mat3 rotation;
    varying vec4 colour;
    void main() {
      vec3 q = rotation*(position.xyz*lens.w);
      float w = 6.-q.z;
      vec2 xy = vec2(q.x/lens.y,q.y+lens.z)*lens.x;
      gl_Position = vec4(xy*crop.xy+crop.zw*w,-.15*q.z*w,w);
      gl_PointSize = max(1.,position.w*screen.z*6./max(.05,w));
      colour = vec4(illuminate(ink.rgb,q,position.xyz,-1.0,0.5,0.0,sun,warmth,neon,atmosphere)*screen.w,ink.a);
    }`);
  compile(gl.FRAGMENT_SHADER,'precision mediump float; varying vec4 colour; void main(){gl_FragColor=colour;}');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const loc = name => gl.getUniformLocation(program,name);
  const lights=['sun','warmth','neon','atmosphere'].map(loc);
  const uniforms = ['lens','crop','screen'].map(loc);
  const rotation = loc('rotation');
  const attributes = ['position','ink'].map(name => gl.getAttribLocation(program,name));
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,points.byteLength,gl.DYNAMIC_DRAW);
  let ordered;

  function advance(f, slots, count) {
    ordered = slots;
    for (let n = 0; n < count; n++) {
      const i = slots[n]*20, phase = pool[i+14]*6.283185, blade = pool[i+18];
      const drag = pool[i+13]*f[7]/pool[i+12];
      if (pool[i+3]<0) {
        pool[i+3] = 0;
        const launch = blade ? .14 : .31;
        pool[i+4] = launch*Math.cos(phase);
        pool[i+5] = launch*(.68+.32*Math.sin(phase*7));
        pool[i+6] = launch*Math.sin(phase);
        pool[i+17] = (1.35+.55*Math.sin(phase*5))*(pool[i+14]>.5 ? 1 : -1)/pool[i+12];
      }
      for (let j = pool[i+19]; j < f[21]; j++) {
        air(pool[i],pool[i+1],pool[i+2],f[20]+j*step,f,flow);
        let x = 0, y = .38-.13*f[6], z = 0;
        if (blade) {
          const beat = pool[i+3]*4.2+phase;
          x = .56*Math.sin(beat)*f[22];
          y = .13*Math.cos(2*beat)*f[22]-1.35*f[6];
          z = .44*Math.cos(beat)*f[22];
          pool[i+16] += step*(pool[i+17]+f[22]*Math.sin(beat));
        }
        const gain = step*(drag+.25), d = 1+step*drag;
        const vx = (pool[i+4]+step*x+flow[0]*gain)/d;
        const vy = (pool[i+5]+step*y+flow[1]*gain)/d;
        const vz = (pool[i+6]+step*z+flow[2]*gain)/d;
        const scale = Math.min(1,3.8/Math.max(.001,Math.sqrt(vx*vx+vy*vy+vz*vz)));
        pool[i+4] = vx*scale; pool[i+5] = vy*scale; pool[i+6] = vz*scale;
        for (let k=0;k<3;k++) pool[i+k] = clamp(pool[i+k]+step*pool[i+4+k],-48,48);
        pool[i+3] += step;
      }
      pool[i+19] = 0;
      const age = pool[i+3]/pool[i+7];
      pool[i+11] = (blade===2 ? 1 : smooth(0,blade ? .026 : .055,age))*(1-smooth(.68,1,age));
    }
  }

  function draw({ main, source, matrix }, f, count) {
    let index = 0;
    for (let n = 0; n < f[23]; n++) {
      const slot = ordered[n], i = slot*20;
      const x = pool[i], y = pool[i+1], z = pool[i+2], alpha = pool[i+11];
      if (!pool[i+18]) {
        points[index++] = x; points[index++] = y; points[index++] = z;
        points[index++] = pool[i+15];
        points[index++] = pool[i+8]; points[index++] = pool[i+9]; points[index++] = pool[i+10];
        points[index++] = alpha*(.82+.18*Math.sin(pool[i+3]*2.2+pool[i+14]*30));
        continue;
      }
      const a = pool[i+16], c = Math.cos(a), s = Math.sin(a), u = Math.cos(a*.73), v = Math.sin(a*.73);
      for (let k = 0; k < f[49]; k++) {
        const j = ((slot-pollen)*samples*detail+k)*8;
        const dx = shapes[j], dy = shapes[j+1]*u-shapes[j+2]*v;
        points[index++] = x+c*dx-s*dy;
        points[index++] = y+s*dx+c*dy;
        points[index++] = z+v*shapes[j+1]+u*shapes[j+2];
        points[index++] = pool[i+15]*f[51];
        points[index++] = shapes[j+4]; points[index++] = shapes[j+5]; points[index++] = shapes[j+6];
        points[index++] = alpha;
      }
    }
    gl.useProgram(program);
    gl.uniformMatrix3fv(rotation,false,matrix);
    lights.forEach((loc,i)=>gl.uniform4fv(loc,f.subarray(52+i*4,56+i*4)));
    uniforms.forEach((location,j)=>gl.uniform4fv(location,f.subarray(36+j*4,40+j*4)));
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,points.subarray(0,index));
    attributes.forEach((a,i)=>{
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a,4,gl.FLOAT,false,32,i*16);
    });
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS,0,count);
    for (const a of attributes) if (!source.includes(a)) gl.disableVertexAttribArray(a);
    gl.useProgram(main);
  }
  return {
    advance, draw, pool, shapes, bytes:pool.byteLength+shapes.byteLength+2*points.byteLength,
    spawn(slot, birth, samplesData) {
      pool.set(birth,slot*20);
      if (samplesData) shapes.set(samplesData,(slot-pollen)*samples*detail*8);
    },
    copyFrom(other, slots) { pool.set(other.pool); shapes.set(other.shapes); ordered = slots; },
    destroy() { gl.deleteBuffer(buffer); gl.deleteProgram(program); },
  };
}
