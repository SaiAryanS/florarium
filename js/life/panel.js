import { butterflies } from './butterflies.js';
import { ranges, presets, seasons, configuration, preset, update, createWorld } from './ecosystem.js';

export function ecosystemPanel({selected,plants,change,apply,resize}){
  const panel=document.getElementById('ecosystem');
  const get=id=>panel.querySelector('#eco-'+id);
  const inputs=[];
  let c,world,rendered,stamp=0;
  function field(key,label,options){
    const range=ranges[key];
    const row=document.createElement('label');
    const input=document.createElement(options?'select':'input');
    input.id='eco-'+key;
    const output=document.createElement('output');
    if(options)options.forEach((s,i)=>input.add(new Option(s,i)));
    else if(range){
      input.type='range';
      [input.min,input.max,input.step]=range.slice(1);
      label=range[0];
    }else input.type='checkbox';
    row.append(label,output,input);
    (range?get('advanced'):get('fields')).append(row);
    input.oninput=()=>{
      c[key]=key==='botanical'?input.value==='1':options||range?+input.value:input.checked;
      if(key==='sync'&&c.sync)synchronize(plantAge());
      if(key==='growth'&&c.growth&&!plants.some(p=>p.growing)){
        for(const p of plants){p.growing=true;p.age=0;}
        world.ages=new WeakMap();
      }
      if(key==='enabled'&&!c.enabled)world=createWorld();
      if(key==='season')world.elapsed=0;
      save(input);
    };
    inputs.push(()=>{
      if(options||range)input.value=+c[key];else input.checked=c[key];
      if(range)output.textContent=c[key];
    });
  }
  for(const [key,label] of Object.entries({enabled:'Living Garden',flight:'Autonomous flight',pollination:'Decorative pollination',
    growth:'Plant growth',sync:'Synchronise ages',loop:'Repeat development',roots:'Show roots',seasons:'Seasonal cycle',automatic:'Advance seasons'}))field(key,label);
  field('season','Season',seasons);
  field('botanical','Ecosystem',['Artistic','Botanical']);
  for(const key in ranges)field(key);
  for(const name in presets)get('preset').add(new Option(name,name));
  get('preset').onchange=e=>{
    if(e.target.value)apply(preset(e.target.value));
    e.target.value='';
  };
  for(const b of butterflies)get('kind').add(new Option(b.name,b.id));
  function add(id){
    if(c.flock.length>=c.limit){get('report').textContent='Population limit reached.';return;}
    c.flock.push(id);c.enabled=true;save();
  }
  get('add').onclick=()=>add(get('kind').value);
  get('clear').onclick=()=>{c.flock=[];world.agents=[];save();};
  get('pause').onclick=()=>{c.paused=c.enabled&&!c.paused;c.enabled=true;save();};
  get('reset').onclick=()=>{world=createWorld();save();};
  get('colour').oninput=e=>{c.colour=e.target.value;save(e.target);};
  get('original').onclick=()=>{c.colour=null;save();};
  const age=document.getElementById('plant-age'),grow=document.getElementById('plant-grow');
  const plantAge=()=>world.ages.get(selected()?.matrix)??selected()?.age??1;
  function synchronize(value){
    for(const p of plants)if(p===selected()||c.sync){p.age=value;world.ages.set(p.matrix,value);}
  }
  age.oninput=()=>{synchronize(+age.value);c.enabled=true;save(age);};
  grow.onchange=()=>{
    const p=selected();
    p.growing=grow.checked;
    if(p.growing){
      c.growth=c.enabled=true;
      if(plantAge()>=1)synchronize(0);
    }
    save();
  };
  panel.ontoggle=resize;
  function save(key){refresh();change(key);}
  function refresh(){
    if(!c)return;
    for(const fn of inputs)fn();
    get('pause').textContent=(!c.enabled||c.paused)?'Start':'Pause';
    get('colour').value=c.colour??'#97ffcf';
    get('count').textContent=c.flock.length;
    get('note').textContent=c.botanical?'Illustrative seasonal windows. Tropical orchids stay active. Morphos skip floral visits.':'Flexible seasonal flowering. Transfers are decorative and never spawn plants.';
    if(selected()){
      grow.checked=selected().growing;
      age.value=plantAge();
      age.nextElementSibling.textContent=Math.round(age.value*100)+'%';
    }
  }
  return {
    add,refresh,
    enableGrowth(){c.enabled=c.growth=true;refresh();},
    restore(data){c=configuration(data);world=createWorld();rendered=null;refresh();},
    get world(){return world;},
    get active(){return c.enabled;},
    get rate(){return c.enabled?(c.paused?0:c.speed):1;},
    get paused(){return c.enabled&&c.paused;},
    get settings(){return structuredClone(c);},
    age(p){return Math.min(1,world.ages.get(p.matrix)??p.age);},
    get items(){return c.enabled&&rendered?rendered:plants;},
    get extras(){return c.enabled?world.extras:[];},
    frame(dt,engine,time,physics){
      if(!c.enabled){physics(plants,1);rendered=null;}
      else rendered=update(world,c,plants,dt,engine,time,physics);
      engine.stats.ecosystem=c.enabled?world.stats:null;
      const now=performance.now();
      if(now-stamp>250||!dt){
        stamp=now;
        get('report').textContent=c.enabled?[
          c.seasons?seasons[world.season]:'',world.agents.length+' flying / resting',
          world.visits+' visits',world.events+' transfers',world.event??'',
        ].filter(Boolean).join(' · '):'Simulation off';
        if(document.activeElement!==age&&selected()){
          age.value=plantAge();
          age.nextElementSibling.textContent=Math.round(age.value*100)+'%';
        }
      }
    },
  };
}
