import { advanceFlight, flowersInReach, poses } from './flight.js';
import { butterflies, byId } from './butterflies.js';
import { profiles, develop } from './growth.js';
import { clamp, smooth } from '../engine/math.js';

export const seasons=['Spring','Summer','Autumn','Winter'];
export const ranges={
  speed:['Simulation speed',.25,3,.25], limit:['Population limit',1,50,1],
  activity:['Activity',0,2,.1], flightSpeed:['Flight speed',.4,2,.1], wings:['Wing motion',0,1.35,.05],
  attraction:['Flower attraction',0,3,.1], size:['Wing size',.1,.56,.01],growthSpeed:['Growth speed',.1,4,.1],
};
export function configuration(input={}){
  const c={enabled:false,paused:false,flight:true,pollination:true,botanical:false,growth:false,sync:false,
    loop:false,automatic:false,seasons:false,roots:false,speed:1,activity:1,flightSpeed:1,wings:1,
    attraction:1,size:.26,growthSpeed:1,limit:50,seed:3343,season:0,colour:null,flock:[]};
  if(!input)return c;
  for(const k in c)if(typeof c[k]==='boolean')c[k]=input[k]===undefined?c[k]:input[k]===true;
  for(const [k,[,a,b]] of Object.entries(ranges))if(Number.isFinite(input[k]))c[k]=clamp(input[k],a,b);
  c.limit=Math.round(c.limit);
  if(Number.isInteger(input.seed))c.seed=input.seed>>>0;
  if(Number.isInteger(input.season))c.season=clamp(input.season,0,3);
  if(typeof input.colour==='string'&&/^#[a-f0-9]{6}$/i.test(input.colour))c.colour=input.colour;
  if(Array.isArray(input.flock))c.flock=input.flock.filter(id=>typeof id==='string'&&Object.hasOwn(byId,id)).slice(0,50);
  return c;
}
export const guests=configuration({enabled:true,flock:['jezebel','morpho'],activity:.8,pollination:false});
export const presets={
  'Butterfly Sanctuary':[['sunflower','rose','lily','sunflower','lotus'],{attraction:2.8,flightSpeed:.78},.17,45,1],
  'Orchid Haven':[['cattleya','phalaenopsis','dendrobium'],{flock:['jezebel','morpho'],activity:.64},.07,26,.3],
  'Spring Awakening':[['rose','sunflower','lily'],{growth:true,seasons:true,flock:['monarch','peacock']},.21,56,1],
  'Cherry Blossom Drift':[['cherry-blossom','cherry-blossom'],{flock:['peacock','jezebel'],flightSpeed:.72},.31,22,6],
  'Golden Meadow':[['sunflower','butterfly-pea','sunflower','lily','sunflower'],{activity:1.32,attraction:2},.39,151,2],
  'Eternal Garden':[['rose','lily','wisteria','lotus','rose'],{growth:true,loop:true,seasons:true,automatic:true},.26,65,3],
};
export function preset(name){
  const [ids,options,wind,pollen,petals]=presets[name];
  const ecosystem=configuration({enabled:true,flock:butterflies.map(b=>b.id),...options});
  return {ecosystem,physics:{enabled:true,wind,pollen,petals},items:ids.map((id,i)=>({
    id,x:(i-(ids.length-1)/2)*(ids.length>3?1.4:2),y:i%2?-.69:.2,z:i%2?.63:-.65,
    scale:ids.length>3?.7:.87,rz:(i-(ids.length-1)/2)*-7,
    age:options.loop?.14+i*.18:options.growth?.09+i*.08:1,growing:!!options.growth,
  }))};
}
export function createWorld(){
  return {time:0,elapsed:0,agents:[],visits:0,events:0,nectar:new WeakMap(),ages:new WeakMap(),
    budget:50,slow:0,extras:[],stats:{}};
}
export function update(world,c,plants,dt,renderer,time,physics){
  const start=performance.now();
  const step=c.paused?0:Math.min(dt,.05)*c.speed;
  world.elapsed+=step;
  const phase=c.season+(c.automatic?world.elapsed/32:0),season=Math.floor(phase)%4;
  world.season=season;
  const amount=values=>c.seasons?values[season]+(values[(season+1)%4]-values[season])*
    (c.automatic?smooth(.68,1,phase%1):0):1;
  const extras=[];
  let growing=0;
  const items=plants.map((p,i)=>{
    const id=p.flower.id,profile=profiles[id];
    const weight=amount(profile[4]),availability=c.botanical?weight:.68+.32*weight;
    let age=world.ages.get(p.matrix)??p.age;
    if(c.growth&&p.growing){
      const rate=c.sync?1:.84+(i%5)*.083;
      age+=step*c.growthSpeed*rate*(c.botanical?weight:.65+.35*weight)/32;
      if(c.loop&&age>1.32)age=0;
      if(!c.loop)age=Math.min(age,1);
      if(age<1)growing++;
      world.ages.set(p.matrix,age);
    }
    const item={...p,baseBloom:p.bloom};
    const temperate=profile[4][3]<.2;
    const autumn=c.seasons&&temperate?amount([0,0,.9,.63]):0;
    develop(item,Math.min(age,1),autumn,availability*(1-smooth(1.15,1.32,age)));
    if(c.roots||age<.18)extras.push({id:'root/'+id,matrix:p.matrix,age});
    return item;
  });
  physics(items,c.seasons?amount([.64,1,2,.05]):1);
  const simulation=renderer.simulation;
  const sites=c.flock.length?flowersInReach(items,simulation,time):[];
  if(dt>0)world.slow=clamp(world.slow+(dt>.042?1:-.45),0,120);
  const max=renderer.gpu?50:24;
  if(world.slow>=100&&world.budget>6){world.budget=Math.max(6,Math.floor(Math.min(max,world.budget)*.75));world.slow=50;}
  if(world.slow===0&&dt>0&&dt<.023)world.budget=Math.min(max,world.budget+.025);
  const activity=amount(c.botanical?[.78,1,.62,.04]:[.85,1,.78,.46]);
  advanceFlight(world,sites,c,Math.min(.2,step*c.activity*activity),simulation.snapshot,Math.min(max,Math.floor(world.budget)));
  world.extras=extras.concat(poses(world,c));
  const states={};
  let targets=0;
  for(const a of world.agents){states[a.state]=(states[a.state]??0)+1;if(a.target)targets++;}
  world.stats={'Active butterflies':world.agents.length,'Agent states':Object.entries(states).map(([s,n])=>s+' '+n).join(', ')||'—',
    'Flower targets':targets,'Flower visits':world.visits,'Pollen transfers':world.events,'Growing plants':growing,
    'Ecosystem + physics':(performance.now()-start).toFixed(2)+' ms'};
  return items;
}
