import assert from 'node:assert/strict';
import { environment, lighting, preset, presets, paths, tick, travel, weather, drops, climate } from '../js/cinema/environment.js';
import { composition } from '../js/compositions.js';

const catalog=[{id:'lily'}];
const legacy=composition({version:2,id:'lily'},catalog);
assert.equal(lighting(legacy.environment),null);
assert.throws(()=>composition({id:'lily',environment:'bad'},catalog));
assert.throws(()=>composition({version:4,id:'lily'},catalog));
const bad=environment({weather:'Fire',sky:'url(x)',enabled:1,fireflies:999,wind:NaN,phase:-4,path:'invalid'});
assert.deepEqual(bad,{...environment(),fireflies:110});
for(const name in presets){
  const e=preset(name);
  assert.equal(e.enabled,true);
  const shared=JSON.parse(JSON.stringify({version:3,items:['lily'],environment:e}));
  assert.deepEqual(composition(shared,catalog).environment,e);
  assert.ok(lighting(e).uniforms.every(Number.isFinite));
  assert.equal(climate(e,{enabled:false}).enabled,true);
  const storm=weather(e);
  if(storm)assert.ok(storm.count*15<=drops(storm.rain).length);
}
const e={...preset('Golden Hour'),cycle:true,sync:true,hour:23.75,daySpeed:.5};
tick(e,1,0);assert.equal(e.hour,23.75);
tick(e,1,2);assert.equal(e.hour,.75);
e.hold=true;tick(e,1);assert.equal(e.hour,.75);
e.hold=false;
const midnight=lighting({...e,hour:0}),end=lighting({...e,hour:24});
assert.deepEqual(midnight.sky,end.sky);
assert.ok(midnight.uniforms.every((x,i)=>Math.abs(x-end.uniforms[i])<1e-8));
for(const path of paths){
  e.path=path;
  const first=travel(e,null,0),last=travel(e,null,36);
  for(const key in first)assert.ok(Math.abs(first[key]-last[key])<1e-8);
  for(let i=0;i<3600;i++){
    tick(e,1/30);
    assert.ok(e.hour>=0&&e.hour<24);
    assert.ok(lighting(e).uniforms.every(Number.isFinite));
    const pose=travel(e,{x:-1,y:2});
    assert.ok(pose.zoom>0&&Object.values(pose).every(Number.isFinite));
  }
}
console.log('PASS legacy and malformed data, preset round trips, midnight wrap, sync, hold and six camera loops');
