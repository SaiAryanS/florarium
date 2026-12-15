import { air, attachment } from '../physics/field.js';
import { clamp, randomSource, TAU, sub, norm, scale, add } from '../engine/math.js';
import { byId } from './butterflies.js';

const length=v=>Math.hypot(...v);
const limit=(v,n)=>length(v)>n?scale(norm(v),n):v;
const still=['Land','Feed','Collect'];
const empty=new Float32Array(12);
empty[3]=-100;empty[11]=1;
export function flowersInReach(items,simulation,seconds) {
  const targets=[];
  items.forEach((item,i)=>{
    const sites=item.scene?.points.organs?.sites;
    if(!sites?.length||item.bloom<.63)return;
    const motion=simulation.motion(i);
    // Stratified subset keeps dense sunflower disks cheap.
    for(let j=0;j<Math.min(6,sites.length);j++){
      const site=sites[Math.floor(j*sites.length/Math.min(6,sites.length))];
      if(site.delay>=item.bloom)continue;
      const p=attachment(item,{motion:motion[10]?motion:empty},site,seconds);
      const m=item.matrix;
      targets.push({key:m,id:item.flower.id,bloom:item.bloom,j,
        p:add(p,scale([m[8],m[9],m[10]],.115/item.scale))});
    }
  });
  return targets;
}
export function spawn(id,seed) {
  const {rand,rnd}=randomSource(seed),heading=rnd(-2,2);
  return {id,seed,rand,rnd,p:[rnd(-3,3),rnd(-1.6,2),rnd(.75,1.6)],v:[0,0,0],heading,turn:0,
    phase:rand()*TAU,energy:rnd(.74,1),state:'Explore',timer:rnd(.4,3.2),speed:0,rest:0,
    target:null,goal:[rnd(-2,2),rnd(-1,2),rnd(0,1.5)],trail:0};
}
function change(a,state,duration){
  a.state=state;a.timer=duration;
}
const preferences={monarch:['sunflower','wisteria'],peacock:['sunflower','cherry-blossom'],
  jezebel:['butterfly-pea','lily'],lime:['spider-lily','butterfly-pea'],morpho:['lotus']};
function choose(a,sites,c,world){
  if(!c.pollination||!c.attraction||(c.botanical&&a.id==='morpho'))return;
  let best=.085/c.attraction;
  for(const s of sites){
    const recent=a.last===s.key&&world.time-a.visited<10;
    const nectar=world.nectar.get(s.key)??1;
    const accessibility=/cattleya|dendrobium|phalaenopsis|rose/.test(s.id)?.59:1;
    const preferred=preferences[a.id].includes(s.id)?1.55:.91;
    const score=accessibility*preferred*s.bloom*nectar*(recent?.025:1)*a.rnd(.76,1.25)/(1+length(sub(s.p,a.p)));
    if(score>best&&!world.busy.has(s.key)){best=score;a.target=s;}
  }
  if(a.target){world.busy.add(a.target.key);change(a,'Discover',.36);}
}
function depart(a){
  a.target=null;
  a.goal=add(a.p,[a.rnd(-.9,.9),.95,.67]);
  change(a,'Depart',1.05);
}
function stepAgent(a,h,w,sites,c,wind,near) {
  const b=byId[a.id];
  a.timer-=h;
  if(a.target&&(!c.pollination||(c.botanical&&a.id==='morpho')))depart(a);
  if(a.timer<=0){
    switch(a.state){
      case 'Explore':
        a.goal=[a.rnd(-3.15,3.15),a.rnd(-1.5,2.1),a.rnd(-.55,1.8)];
        a.timer=a.rnd(1.45,3.55);
        choose(a,sites,c,w);
        break;
      case 'Discover':change(a,'Approach',13);break;
      case 'Approach':depart(a);break;
      case 'Land':change(a,'Feed',a.rnd(1.3,3));break;
      case 'Feed':{
        const {key,id}=a.target;
        w.visits++;
        a.last=key;a.visited=w.time;w.nectar.set(key,.14);
        if(a.pollen===id&&a.donor!==key){w.events++;w.event=id;}
        a.pollen=id;a.donor=key;a.trail=1;
        change(a,'Collect',.85);
        break;
      }
      case 'Collect':depart(a);break;
      case 'Depart':change(a,'Explore',a.rnd(1,3));break;
    }
  }
  const landed=still.includes(a.state),t=w.time+a.seed%81;
  a.rest+=(Number(landed)-a.rest)*h*3.8;
  a.energy=clamp(a.energy+h*(landed?.21:-.008),.63,1);
  a.trail=Math.max(0,a.trail-h*.67);
  let goal=a.target?.p??a.goal;
  if(a.state==='Explore'||a.state==='Discover'){
    goal=add(goal,[.51*Math.cos(t*1.7),.44*Math.sin(t*1.74),.3*Math.cos(t*.77)]);
  }
  const delta=sub(goal,a.p),distance=length(delta);
  const speed=b.speed*c.flightSpeed*a.energy*(a.state==='Depart'?1.46:1);
  let desired=limit(scale(delta,landed?12:2.6),landed?4:speed);
  if(!landed){
    const breeze=[0,0,0];
    if(wind)air(...a.p,w.clock,wind,breeze);
    const gain=a.target?clamp(distance-.15):1;
    desired=add(desired,scale(limit(breeze,1.6),gain*.26));
    function avoid(p,r){
      const d=sub(a.p,p),n=length(d);
      if(n<r)desired=add(desired,scale(norm(d),gain*1.55*(1-n/r)));
    }
    for(const other of near)if(other!==a)avoid(other.p,.56);
    for(const s of sites)if(!s.j&&a.target?.key!==s.key)avoid(s.p,.82);
    if(a.state==='Approach'&&distance<.104)change(a,'Land',.68);
  }
  const acc=limit(scale(sub(desired,a.v),landed?16:6),landed?23:5);
  a.v=add(a.v,scale(acc,h));
  a.p=add(a.p,scale(a.v,h));
  a.speed=length(a.v);
  const turn=a.speed>.09&&!landed?Math.atan2(-a.v[0],a.v[1])-a.heading:0;
  a.turn+=h*6*(clamp(Math.atan2(Math.sin(turn),Math.cos(turn))*3,-3,3)-a.turn);
  a.heading+=a.turn*h;
  a.phase+=TAU*h*b.beat*(.62+.24*a.speed+.034*length(acc)+.09*Math.sin(t))*(1-.95*a.rest);
}

export function advanceFlight(world,sites,c,dt,physics,budget) {
  const agents=world.agents;
  const n=Math.min(budget,c.limit,c.flock.length);
  agents.length=Math.min(agents.length,n);
  for(let i=0;i<n;i++){
    if(agents[i]?.id!==c.flock[i])agents[i]=spawn(c.flock[i],c.seed+i*7919);
    const a=agents[i];
    if(a.target){
      a.target=sites.find(s=>s.key===a.target.key&&s.j===a.target.j);
      if(!a.target||length(sub(a.target.p,a.p))>1&&still.includes(a.state))depart(a);
    }
  }
  if(!c.flight)return;
  world.clock=physics?.clock??world.time;
  const steps=Math.ceil(dt*60);
  for(let k=0;k<steps;k++){
    const h=dt/steps;
    world.time+=h;
    world.busy=new Set(agents.map(a=>a.target?.key));
    for(const s of sites)if(!s.j)world.nectar.set(s.key,Math.min(1,(world.nectar.get(s.key)??1)+h*.116));
    // Grid on the flight plane, then exact 3D separation in nearby cells.
    const grid=new Map(),key=a=>Math.floor(a.p[0])+128*Math.floor(a.p[1]);
    for(const a of agents){
      const cell=key(a);
      if(!grid.has(cell))grid.set(cell,[]);
      grid.get(cell).push(a);
    }
    for(const a of agents){
      const near=[],cell=key(a);
      for(const dx of [-1,0,1])for(const dy of [-128,0,128]){
        const group=grid.get(cell+dx+dy);
        if(group)near.push(...group);
      }
      stepAgent(a,h,world,sites,c,physics?.params,near);
    }
  }
}
export function poses(world,c){
  const result=[];
  for(const a of world.agents){
    const [x,y,z]=a.p;
    const angle=lag=>.33+c.wings*((1-a.rest)*.81*Math.sin(a.phase-lag)+a.rest*(.33+.54*Math.sin(a.phase-lag)));
    result.push({id:a.id,x,y,z,rx:15+9*Math.cos(a.phase)*(.96-a.rest),ry:13*a.turn,
      rz:a.heading*180/Math.PI,fore:angle(0),hind:angle(.31)*.86,size:c.size*(a.id==='morpho'?1.18:1),colour:c.colour});
    if(a.trail>0)result.push({id:'dust',x,y,z,size:.21*(1-a.trail)+.03,rz:180*a.trail});
  }
  return result;
}
