export const vertexShader = `
#ifdef PRINT
uniform vec4 uCrop;
uniform float uBrightness;
#endif
attribute vec3 aPos;
attribute vec4 aInk;
attribute vec4 aBud, bBud;
attribute vec4 aArc, bArc;
uniform float uBloom, uToBloom;
uniform vec4 uTint;
uniform vec3 uWind;
uniform vec4 uBend, uRipple, uWeather;
uniform float uDensity;
uniform bool uPollen;
// The fourth component of aLink is a grain seed in a paired draw,
// or a tip flag when rendering an individual filament.
attribute vec4 aLink;
attribute vec3 bPos;
uniform float uProgress, uSurplus, uToDensity;
uniform vec4 uToTint;
uniform mat3 uR;
uniform bool uGarden;
uniform mat4 uModel;
uniform vec4 uPick;
uniform float uT, uF, uAsp, uOffset, uPs, uAlpha, uBias, uHair;
uniform float uSwing, uBreeze;
varying vec4 vC;

vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.y*1.9 + t*0.55) + 0.6*sin(p.z*3.1 + p.x*1.3 + t*0.37),
    sin(p.x*2.2 + t*0.47 + 1.7) + 0.6*sin(p.z*2.7 - t*0.41 + p.y*0.9),
    sin(p.x*2.9 + p.y*1.1 + t*0.43) + 0.6*sin(p.y*2.5 - t*0.52));
}

mat2 turn(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}

// Re-map petal pigment while retaining the original value, pale margins,
// flecks, veins and shading. Other tissues bypass the palette entirely.
vec3 pigment(vec3 c, float part, vec4 tint, float bloom) {
  if (part <= 0.0 || (tint.a == 0.0 && part < 4.0)) return c;
  float peak = max(c.r, max(c.g, c.b));
  float chroma = 1.0 - min(c.r, min(c.g, c.b)) / max(0.001, peak);
  float dye = 0.18 + 0.82 * sqrt(chroma);
  vec3 ink = mix(c, mix(vec3(peak), peak * tint.rgb, dye), 0.94 * tint.a);
  if (part >= 4.0 && bloom < 0.55) {
    vec3 green = vec3(c.g * 0.49, peak * 0.62, c.g * 0.16);
    ink = mix(green, ink, smoothstep(0.05, 0.55, bloom));
  }
  return ink;
}

vec3 unfold(vec3 p, vec4 bud, vec3 arc, float bloom) {
  if (bloom >= 1.0 || bud.x == 0.0 || abs(bud.x) == 2.0 || bud.x == 3.0) return p;
  float start = fract(abs(bud.x));
  float k = smoothstep(start, min(1.0, 0.78 + 0.7 * start), bloom);
  return mix(bud.yzw, p, k) + 4.0 * k * (1.0 - k) * arc;
}

void main() {
  float s = aInk.w, tip = uProgress > 0.0 ? 0.0 : aLink.w;
  float rank = aArc.w;
  vec3 p = unfold(aPos, aBud, aArc.xyz, uBloom);
  vec3 ink = pigment(aInk.rgb, aBud.x, uTint, uBloom);
  float opacity = uAlpha;
  if (uBloom < 1.0 && abs(aBud.x) == 2.0 && tip >= 0.0) opacity *= smoothstep(0.9, 1.0, uBloom);
  float size = uPs;
  float visibility = step(fract(s * 239.27), uDensity);
  if (rank > 0.0 && rank <= uWeather.y) visibility = 0.0;
  if (uProgress > 0.0) {
    // Stagger the release along a slow travelling wave. At both ends
    // the cloud radius and its derivative vanish.
    vec3 h = fract(vec3(aInk.w, aLink.w, aInk.w + aLink.w) * vec3(43.71, 113.17, 83.57) + aPos.yzx * 2.89);
    float wave = 0.5 + 0.5 * sin(aPos.y * 2.2 + aPos.x + bPos.z * 0.7);
    float t = clamp((uProgress - 0.18 * h.z - 0.1 * wave) / 0.72, 0.0, 1.0);
    float k = smoothstep(0.0, 1.0, t);
    float cloud = 4.0 * k * (1.0 - k);
    float angle = 6.283185 * h.x + 2.6 * t;
    float z = 2.0 * h.y - 1.0;
    vec3 ray = vec3(cos(angle) * sqrt(1.0 - z*z), z, sin(angle) * sqrt(1.0 - z*z));
    p = mix(p, unfold(bPos, bBud, bArc.xyz, uToBloom), k);
    vec3 eddy = flow(p * 1.3 + ray, uT + t * 4.0);
    p += cloud * (ray * (0.28 + 1.43 * h.z) + 0.25 * eddy + vec3(0.0, 0.23, 0.0));
    ink = mix(ink, pigment(aLink.rgb, bBud.x, uToTint, uToBloom), k);
    ink += cloud * (0.045 + 0.23 * h.x * h.x);
    visibility = mix(visibility, step(fract(aLink.w * 239.27), uToDensity), k);
    if (uSurplus != 0.0) visibility *= uSurplus < 0.0 ? 1.0 - k : k;
    opacity *= visibility * (1.0 - 0.74 * cloud);
    size *= 1.0 - 0.46 * cloud;
    s = mix(s, aLink.w, k);
  }
  if (uPollen) {
    float age = fract(s + uT * (0.042 + 0.013 * sin(s * 314.0)));
    p.y += 4.6 * (age - 0.5);
    p.xz += 0.21 * flow(p, uT).xz + (age - 0.3) * 1.25 * uWind.xy;
    opacity *= sin(3.14159 * age) * (0.65 + 0.35 * sin(uT * 1.7 + 71.0 * s));
    size *= 0.86 + 0.43 * sin(s * 826.0);
  }
  if (visibility <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    vC = vec4(0.0);
    return;
  }
  if (tip < 0.0) {
    // Negative flags encode an individual petal's start time. Rotate its
    // actual curved surface around the local origin before translating it.
    float age = fract(uT / 18.0 - (1.0 + tip)) * 18.0;
    if (age > 7.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      vC = vec4(0.0);
      return;
    }
    p.yz = turn(age * 1.8 + tip) * p.yz;
    p.xy = turn(age * 1.2) * p.xy;
    p *= smoothstep(0.0, 0.22, age) * (1.0 - smoothstep(6.15, 7.0, age));
    p += aLink.xyz + vec3(0.22 * sin(age * 2.2) + age * 0.09,
                          -age * 0.66 + 0.06 * sin(age * 3.7), 0.16 * sin(age * 2.0));
    tip = 0.0;
  }
  vec3 rest = p;
  if (uSwing > 0.0) {
    // Hanging clusters have an almost fixed attachment and a moving tip.
    float angle = 0.97 * uT + 0.85 * p.x + p.z;
    float drop = max(0.0, 1.44 - p.y);
    p.xz += drop * uSwing * vec2(sin(angle), 0.52 * cos(angle));
  }

  if (dot(uWind.xy, uWind.xy) > 0.0) {
    float reach = mix(p.y + 2.2, 1.52 - p.y, uWind.z);
    float gust = 0.48 + 0.29 * sin(1.4 * uT - p.y) + 0.19 * sin(2.3 * uT + p.z + p.x);
    p.xz += uWind.xy * gust * 0.038 * reach * reach;
  }
  // Breathing, surface ripple and independent grain shimmer.
  p += 0.045 * uBreeze * flow(p, uT);
  p += 0.012 * uBreeze * flow(p*3.7 + 4.0, uT*1.9);
  p += 0.0035 * vec3(sin(uT*2.3 + s*90.0), cos(uT*2.9 + s*70.0), sin(uT*1.7 + s*50.0));

  if (tip > 0.0) {
    vec3 hv = aLink.xyz * uHair * (0.7 + 0.5*sin(uT*1.4 + s*40.0));
    hv += length(aLink.xyz) * 0.4 * vec3(sin(uT*2.1 + s*61.0), cos(uT*1.7 + s*47.0), sin(uT*1.3 + s*29.0));
    p += hv;
  }
  if (uBloom < 0.86 && aBud.x > 0.0 && uProgress == 0.0 && dot(aLink.xyz, aLink.xyz) > 0.0) {
    opacity *= smoothstep(0.0, 0.86, uBloom);
  }

  // Local deformation precedes the instance transform. A shared, more
  // distant camera keeps the composition in one depth space.
  if (uWeather.z > 0.0) {
    float reach = clamp((rest.y - uBend.w) * uWeather.w, 0.0, 1.0);
    float leaf = aBud.x == 0.0 ? 0.42 : (aBud.x < 0.0 ? 0.65 : 1.0);
    float wave = sin(uWeather.x * 5.2 + p.x * 5.0 + p.z * 3.0 + p.y * 1.7);
    vec3 ripple = uRipple.xyz * reach + uRipple.w * leaf * vec3(0.3 * wave, wave, cos(4.0*p.y + 3.7*uWeather.x + p.z));
    p = mix(rest, p, smoothstep(0.0, 0.14, reach));
    p += uWeather.z * reach * reach * (uBend.xyz + ripple);
  }
  if (uGarden) p = 0.5 * (uModel * vec4(p, 1.0)).xyz;
  vec3 q = uR * p;
  float w = 6.0 - q.z;
  gl_Position = vec4(q.x*uF/uAsp, (q.y + uOffset)*uF, (-q.z*0.15 - uBias)*w, w);
  gl_PointSize = size * 6.0 / w;
  vC = vec4(ink, opacity * (1.0 - 0.45*tip));
  #ifdef PRINT
  gl_Position.xy = gl_Position.xy * uCrop.xy + uCrop.zw * gl_Position.w;
  vC.rgb *= uBrightness;
  #endif
  if (uPick.a > 0.0) {
    // Hidden veins and threads must not intercept presses on a closed bud.
    if (opacity < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vC = uPick;
  }
}`;

export const fragmentShader = `
precision mediump float;
varying vec4 vC;

void main() {
  gl_FragColor = vC;
}`;
