import { clamp, smooth, TAU, mix3, randomSource } from '../engine/math.js';
import { configuration } from '../physics/settings.js';
import { air } from '../physics/field.js';

export const paths=['Static Wallpaper','Slow Orbit','Botanical Close-up','Garden Flythrough','Butterfly Observation','Cinematic Reveal'];
export const hours={Midnight:0,Dawn:5,Sunrise:6.5,Morning:9,Midday:12,'Golden hour':17,Sunset:18.5,Twilight:20};
export const presets={
  'Golden Hour':{hour:17,temperature:.32,glow:.27,wind:.22,pollen:66,path:paths[1]},
  'Midnight Sanctuary':{hour:0,exposure:.91,emission:.52,light:'#5df5ff',fireflies:36,pollen:32,bloom:true,glow:.32,path:paths[1]},
  'Monsoon Garden':{hour:19.8,weather:'Rain',rain:.76,fog:.4,wind:.7,turbulence:.74,temperature:-.42,sky:'#172633',horizon:'#386871',custom:true,glow:.13},
  'Sakura Twilight':{hour:19.4,sky:'#211532',horizon:'#a55476',custom:true,wind:.15,petals:4.6,pollen:11,glow:.32,path:paths[2]},
  'Winter Silence':{hour:8,weather:'Snow',snow:.56,wind:.14,temperature:-.56,sky:'#101928',horizon:'#415873',custom:true,pollen:0,fog:.22,frost:true},
  'Orchid Dream':{hour:20,sky:'#180c23',horizon:'#773974',custom:true,emission:.44,light:'#ff87de',glow:.36,fog:.24,wind:.12,visitors:true,path:paths[2]},
  'Morning Meadow':{hour:7.65,sky:'#092d35',horizon:'#8c8453',custom:true,wind:.31,pollen:83,visitors:true,path:paths[3]},
  'Celestial Garden':{hour:23,exposure:.86,sky:'#070820',horizon:'#32205b',custom:true,emission:.89,light:'#bd8cff',fireflies:58,pollen:89,wind:.08,bloom:true,glow:.45,path:paths[1],pace:.45},
};
const defaults={enabled:false,preset:'Original',hour:12,cycle:false,daySpeed:.25,hold:false,sync:false,
  exposure:1,temperature:0,direction:0,ambient:1,rim:.5,glow:0,bloom:false,quality:'Auto',
  custom:false,sky:'#070e1c',horizon:'#263a47',weather:'Clear',rain:.5,snow:.5,fog:0,frost:false,splash:true,
  wind:.22,directionWind:24,turbulence:.35,pollen:0,petals:0,visitors:false,
  emission:0,light:'#68ffdb',together:false,fireflies:0,flash:false,brightness:1,
  path:paths[0],pace:1,radius:1,elapsed:0,phase:0};
export const ranges={
  hour:[0,24,.01],daySpeed:[.02,4,.02],exposure:[.25,2,.01],temperature:[-1,1,.01],direction:[-180,180,1],
  ambient:[0,2,.01],rim:[0,1,.01],glow:[0,1,.01],rain:[0,1,.01],snow:[0,1,.01],fog:[0,1,.01],
  wind:[0,1,.01],directionWind:[0,360,1],turbulence:[0,1,.01],pollen:[0,180,1],petals:[0,10,.1],
  emission:[0,1.5,.01],fireflies:[0,110,1],brightness:[0,2,.02],pace:[.1,3,.05],radius:[0,1.6,.01],
  elapsed:[0,1e7],phase:[0,1e7],
};
export const choices={weather:['Clear','Rain','Mist','Snow'],path:paths,quality:['Auto','Low','High'],preset:['Original',...Object.keys(presets)]};
export function environment(raw){
  const out={...defaults};
  if(!raw)return out;
  for(const key of Object.keys(out)){
    const v=raw[key];
    if(ranges[key]&&Number.isFinite(v))out[key]=clamp(v,...ranges[key]);
    else if(choices[key]?.includes(v))out[key]=v;
    else if(typeof out[key]==='boolean'&&typeof v==='boolean')out[key]=v;
    else if(['sky','horizon','light'].includes(key)&&typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v))out[key]=v;
  }
  out.fireflies=Math.round(out.fireflies);
  return out;
}
export function preset(name){
  return environment(Object.hasOwn(presets,name)?{enabled:true,preset:name,...presets[name]}:null);
}
export function tick(e,dt,rate=1){
  if(!e?.enabled)return;
  e.elapsed+=dt;
  e.phase+=dt*e.pace;
  if(e.cycle&&!e.hold)e.hour=(e.hour+dt*e.daySpeed*(e.sync?rate:1))%24;
}
// Smooth periodic paths, evaluated at simulation time for exports too.
export function travel(e,focus,phase=e?.phase){
  if(!e?.enabled)return {yaw:0,pitch:0,zoom:1};
  const a=phase*TAU/36,r=e.radius,s=Math.sin(a),k=.5-.5*Math.cos(a);
  let yaw=.48*s,zoom=1+.065*k,pitch=.085*Math.sin(2*a);
  switch(e.path){
    case paths[0]: yaw=0;pitch=0;zoom=1;break;
    case paths[2]: zoom=1.12+.27*k;yaw=.26*s;pitch=-.09+.08*s;break;
    case paths[3]: zoom=.88+.27*k;yaw=.66*s;pitch=.14*Math.sin(a+.3);break;
    case paths[4]: zoom=1+.15*k;yaw=.12*s-.06*(focus?.x??0);pitch=.074*(focus?.y??0);break;
    case paths[5]: zoom=1.3-.46*k;yaw=.6*Math.cos(a);break;
  }
  const pose={yaw:yaw*r,pitch:pitch*r,zoom:1+(zoom-1)*r};
  if(e.from && e.elapsed<e.from.time+1.6){
    const t=smooth(0,1.6,e.elapsed-e.from.time);
    for(const k of ['yaw','pitch','zoom'])pose[k]=e.from[k]+t*(pose[k]-e.from[k]);
  }
  return pose;
}
export function climate(e,base){
  if(!e?.enabled)return base;
  const rain=e.weather==='Rain'?e.rain:0;
  return configuration({...base,enabled:true,wind:clamp(e.wind+.13*rain),direction:e.directionWind,
    turbulence:e.turbulence,flexibility:(base?.flexibility??1)*(1+.19*rain),
    pollen:base?.enabled?base.pollen:e.pollen,petals:base?.enabled?base.petals:e.petals});
}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const palette=[
  [0,'#030516','#191743',-.78,.25],[5,'#0c1027','#62476a',-.35,.48],
  [6.5,'#291830','#be6c43',.76,.75],[9,'#0a2431','#52767b',.19,.91],
  [12,'#071623','#44627a',0,1],[17,'#221119','#9c5426',.87,.91],
  [18.5,'#250e29','#ad4041',.73,.72],[20,'#0c102b','#49346f',-.37,.46],[24,'#030516','#191743',-.78,.25]
];
export function lighting(e){
  if(!e?.enabled)return null;
  const i=palette.findLastIndex(([h])=>e.hour>=h&&h<24),a=palette[i],b=palette[i+1];
  const k=smooth(a[0],b[0],e.hour),mix=n=>a[n]+k*(b[n]-a[n]);
  const sky=e.custom?rgb(e.sky):mix3(rgb(a[1]),rgb(b[1]),k);
  const horizon=e.custom?rgb(e.horizon):mix3(rgb(a[2]),rgb(b[2]),k);
  const temp=clamp(mix(3)+e.temperature,-1,1),power=mix(4),angle=(e.hour-6)*TAU/24+e.direction*Math.PI/180;
  const fog=e.weather==='Mist'?Math.max(.37,e.fog):e.fog;
  const wind=e.wind*Math.cos(e.directionWind*Math.PI/180);
  const uniforms=[Math.cos(angle),Math.sin(angle),power,e.exposure,
    1+.28*temp,1-.095*Math.abs(temp),1-.31*temp,e.ambient,
    ...rgb(e.light),e.emission,
    e.elapsed,e.rim,fog,(e.together?1:0)+(e.weather==='Snow'&&e.frost&&e.snow?2:e.weather==='Rain'&&e.rain?4:0)];
  return {sky,horizon,fog,wind,uniforms,power,angle};
}
export function budget(e){
  if(e.quality==='Low')return .42;
  if(e.quality==='High')return 1;
  const coarse=globalThis.matchMedia?.('(pointer: coarse)').matches;
  return Math.min(e.pressure??1,coarse ? .54 : 1);
}
export function weather(e){
  if(!e?.enabled)return null;
  const rain=e.weather==='Rain',amount=rain?e.rain:e.weather==='Snow'?e.snow:0;
  if(!amount)return null;
  return {rain,count:Math.ceil(amount*budget(e)*(rain?840:2400))*(rain?8:1)};
}
const seeds=randomSource(431);
export const flies=Array.from({length:110},()=>Array.from({length:6},seeds.rand));
export function windAt(e,x,y,z,out){
  const w=e.directionWind*Math.PI/180;
  air(x,y,z,e.elapsed,[e.wind*Math.cos(w),e.wind*Math.sin(w),e.turbulence,.44,.22,e.wind],out);
}
export function drops(rain){
  const {rand}=randomSource(1049);
  const data=new Float32Array((rain?6720:2400)*15);
  for(let i=0;i<data.length;){
    const seed=[rand(),rand(),rand()];
    for(let j=0;j<(rain?8:1);j++,i+=15){
      data.set(seed,i);data[i+6]=j/8;
    }
  }
  return data;
}
export const dark=new Float32Array(16);
