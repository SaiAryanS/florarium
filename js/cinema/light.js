// Same lighting expression in the plant and airborne passes. Surface normals
// are not retained, so use radial direction and procedural striations.
export function lightCode(gpu){
  const code=`
vec3 illuminate(vec3 ink, vec3 q, vec3 p, float tissue, float seed, float species,
                vec4 sun, vec4 warmth, vec4 neon, vec4 airLight) {
  if (sun.w == 0.0) { return ink; }
  vec3 n = normalize(vec3(p.xy,0.45+0.28*p.z));
  float incidence = dot(n.xy,sun.xy);
  float rim = smoothstep(0.46,1.0,length(n.xy));
  float beam = smoothstep(-0.6,1.0,incidence);
  float edge = airLight.y*rim*(0.2+0.8*beam);
  float ambient = warmth.w*(0.42+0.3*sun.z);
  vec3 lit = ink*(ambient+sun.z*(0.11+0.4*beam)+0.29*edge)*warmth.rgb;
  vec3 haze = vec3(0.31,0.45,0.6)*warmth.rgb;
  lit += edge*(ink+vec3(0.12))*0.18*warmth.rgb;
  if (neon.w > 0.0 && tissue != 0.0) {
    float vein = pow(abs(cos(p.x*18.0+sin(p.y*6.0+species)*3.0+p.z*11.0)),18.0);
    float pulse = 0.79+0.21*sin(airLight.x*1.43+(1.0-airLight.w+2.0*floor(airLight.w*0.5))*(species+2.0*p.y));
    float intensity = 0.1+0.32*vein+0.43*rim+0.18*smoothstep(0.8,1.0,seed);
    if (tissue < 0.0) { intensity = 0.68; }
    lit += neon.rgb*neon.w*pulse*intensity*(0.22+0.78*max(ink.r,max(ink.b,ink.g)));
  }
  if (tissue > 0.0 && airLight.w >= 2.0) {
    float glint = rim*0.19+0.06;
    if (airLight.w >= 4.0) {
      glint = 0.48*pow(max(0.0,sin(airLight.x*2.3+p.y*14.0+p.x*32.0)),8.0)*smoothstep(0.92,1.0,seed);
    }
    lit += glint*vec3(0.7,0.89,1.0);
  }
  float mist = airLight.z*clamp(0.27-q.z*0.13,0.0,0.74);
  return mix(lit,haze,mist)*sun.w;
}`;
  if(!gpu)return code;
  return code.replace(/vec3 illuminate[^]*?\{/, `fn illuminate(ink:vec3f,q:vec3f,p:vec3f,tissue:f32,seed:f32,species:f32,
    sun:vec4f,warmth:vec4f,neon:vec4f,airLight:vec4f)->vec3f {`)
    .replace(/(vec3|float) (\w+) =/g,'var $2 =').replaceAll('vec3(','vec3f(');
}

// Eight overlapping grains make a tapered drop. The projected position is
// analytic, so every export tile and every frame can use the same seeds.
export function precipitation(gpu){
  const body=`
    float t = atmosphere.x;
    float v = 0.59+0.61*seed.z;
    float age = fract(seed.y+t*v*mix(0.095,1.12,rain));
    float bend = 0.035*sin(seed.x*37.0+t*1.37)*turbulence;
    float x = fract(seed.x+wind*t*0.095+wind*age*0.083+bend*(1.0-rain));
    float y = 1.0-age;
    float trail = seed.w*rain*v;
    x -= trail*0.0025*wind/aspect;
    y += trail*0.015;
    float alpha = (0.15+seed.z*0.56)*(1.0-0.82*seed.w)*(1.0-0.5*rain);
    float radius = max(1.0,height*(0.00065+0.0026*seed.z)*(1.0-0.56*rain));
    vec2 xy = vec2(x,y)*2.0-vec2(1.0);
    vec3 c = mix(vec3(0.91,0.97,1.0),vec3(0.54,0.78,1.0),rain)*warmth.rgb*sun.w*(0.64+0.36*sun.z);
  `;
  return gpu?body.replace(/(float|vec2|vec3) (\w+) =/g,'var $2 =').replaceAll('vec2(','vec2f(').replaceAll('vec3(','vec3f('):body;
}
