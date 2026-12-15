// Deterministic, graphics-independent soak. Run with node tests/life.mjs.
import assert from 'node:assert/strict';
import { createWorld, configuration, update, preset, presets } from '../js/life/ecosystem.js';
import { butterflies, butterflyModel } from '../js/life/butterflies.js';
import { flowers } from '../js/flowers/index.js';
import { composition } from '../js/compositions.js';
import { updateModel } from '../js/engine/garden-pass.js';
import { advanceFlight } from '../js/life/flight.js';
import { generateFlower } from '../js/engine/geometry.js';
import { schedule } from '../js/life/growth.js';

assert.equal(composition({version:2,items:['rose']},flowers).ecosystem.enabled,false);
assert.deepEqual(configuration({flock:['invalid','lime','__proto__']}).flock,['lime']);
for(const name in presets){
  const state=composition(preset(name),flowers);
  assert.deepEqual(composition(JSON.parse(JSON.stringify(state)),flowers),state);
}
for(const f of flowers){
  const organs={},model=generateFlower(f,f.seed,organs);
  schedule(model,f.id);
  assert.ok(organs.sites.length);
  let stem=0;
  for(let i=14;i<model.points.length;i+=15)if(model.points[i]<0)stem++;
  assert.ok(stem);
}
for(const b of butterflies){
  const model=butterflyModel(b.id,500);
  for(const stream of [model.points,model.lines]){
    assert.ok(stream.every(Number.isFinite));
    assert.deepEqual(new Set(stream.filter((_,i)=>i%15===8)),new Set([0,1,2]));
  }
}
const id='sunflower',flower=flowers.find(f=>f.id===id);
const organs={};
generateFlower(flower,flower.seed,organs);
const plants=[-1.7,1.7].map(x=>{
  const item={flower,x,y:0,z:0,rx:0,ry:0,rz:0,matrix:new Float32Array(16),scale:1,
    scene:{points:{organs}},phase:0,age:1,bloom:1};
  updateModel(item);return item;
});
const zero=new Float32Array(12);
const engine={gpu:true,simulation:{motion:()=>zero}};
const c=configuration({enabled:true,flock:['monarch'],attraction:3});
const world=createWorld(),states=new Set();
for(let i=0;i<7200;i++){
  update(world,c,plants,1/60,engine,i/60,()=>{});
  const a=world.agents[0];states.add(a.state);
  if(a.state==='Feed')assert.ok(Math.hypot(...a.p.map((v,k)=>v-a.target.p[k]))<.08);
}
assert.equal(states.size,7);
assert.ok(world.events>0);
console.log('120 simulated seconds',world.visits,'visits',world.events,'transfers',...states);
update(world,c,[],0,engine,120,()=>{});
assert.ok(!world.agents[0].target);
const flock=Array.from({length:50},(_,i)=>butterflies[i%5].id);
const many=configuration({enabled:true,flock});
const a=createWorld(),b=createWorld();
for(let i=0;i<12000;i++){
  for(const w of [a,b])advanceFlight(w,[],many,1/30,null,50);
  if(i%100===0)for(const agent of a.agents)assert.ok(Math.hypot(...agent.p)<9);
}
assert.deepEqual(a.agents.map(a=>a.p),b.agents.map(a=>a.p));
console.log('PASS seeded 50-agent soak × 2, 400 simulated seconds each');
const climate=configuration({enabled:true,seasons:true,season:3,botanical:true,flock:['morpho']});
const seasonal=createWorld();
const [cherry,orchid]=['cherry-blossom','cattleya'].map((id,i)=>({
  ...plants[i],flower:flowers.find(f=>f.id===id),scene:null,
}));
const winter=update(seasonal,climate,[cherry,orchid],0,engine,0,()=>{});
assert.equal(winter[0].bloom,0);
assert.ok(winter[1].bloom>.5);
climate.automatic=true;
seasonal.elapsed=32;
assert.equal(update(seasonal,climate,[cherry],0,engine,0,()=>{})[0].bloom,1);
climate.paused=true;
const before=JSON.stringify(seasonal.extras);
update(seasonal,climate,[cherry],.04,engine,0,()=>{});
assert.equal(JSON.stringify(seasonal.extras),before);
assert.equal(seasonal.elapsed,32);
console.log('PASS seasonal profiles, automatic spring and pause');
