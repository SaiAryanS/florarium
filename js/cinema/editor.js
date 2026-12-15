import { environment, travel, preset, choices, ranges, hours } from './environment.js';

const groups={
 'Time of day':{hour:'Local hour',cycle:'Automatic cycle',hold:'Pause time',daySpeed:'Hours / second',sync:'Follow ecosystem speed'},
 'Light & sky':{exposure:'Exposure',ambient:'Ambient',temperature:'Warmth',direction:'Sun angle',rim:'Rim light',custom:'Custom sky',sky:'Zenith',horizon:'Horizon'},
 'Weather & wind':{weather:'Weather',rain:'Rainfall',splash:'Rain splashes',snow:'Snowfall',frost:'Frost',fog:'Mist density',wind:'Wind',directionWind:'Wind angle',turbulence:'Turbulence',pollen:'Pollen / s',petals:'Petals / s',visitors:'Garden visitors'},
 'Artistic glow':{emission:'Bioluminescence',light:'Emission colour',together:'Pulse together',fireflies:'Fireflies',brightness:'Flash intensity',flash:'Flash together'},
 'Cinematic camera':{path:'Path',pace:'Movement',radius:'Orbit radius'},
 'Finishing':{glow:'Atmospheric glow',bloom:'Cinematic bloom',quality:'Effects quality'},
};
const hints={visitors:'Adds two temporary butterflies in Garden Studio when Living Garden is off.',
  cycle:'Advance continuously through the 24-hour lighting timeline.',sync:'Use the Living Garden speed and pause state for solar time.',
  hold:'Hold solar time while particles and the camera continue moving.',
  emission:'Artistic emission, independent of natural pigment.',wind:'Overrides the Physics wind while this environment is active.',
  pollen:'When Advanced physics is enabled its emission rates take priority.',petals:'When Advanced physics is enabled its emission rates take priority.',
  radius:'Scales the camera path around your manual framing.'};
export function editor(container,read,change,playing){
  container.replaceChildren();
  const controls=new Map();
  function input(parent,key,title){
    const row=document.createElement('label'),label=document.createElement('span');
    const field=document.createElement(choices[key]?'select':'input');
    label.textContent=title;field.dataset.env=key;
    if(hints[key])row.title=hints[key];
    if(choices[key])for(const s of choices[key])field.add(new Option(s,s));
    else if(ranges[key]){
      field.type='range';
      [field.min,field.max,field.step]=ranges[key];
    }else field.type=typeof read()[key]==='boolean'?'checkbox':'color';
    const output=document.createElement('output');
    row.append(label,field,output);parent.append(row);
    controls.set(key,{field,output});
    field.oninput=()=>{
      const e=read(),previous=travel(e);
      if(key==='preset')Object.assign(e,preset(field.value));
      else {
        e[key]=field.type==='checkbox'?field.checked:field.type==='range'?field.valueAsNumber:field.value;
        if(key!=='enabled')e.enabled=true;
        if(['sky','horizon'].includes(key))e.custom=true;
        if(key==='path')e.phase=0;
      }
      if(key==='path'||key==='preset'){
        if(playing())e.from={...previous,time:e.elapsed};
        else delete e.from;
      }
      refresh();change();
    };
  }
  container.classList.add('env-fields');
  input(container,'enabled','Environment');
  input(container,'preset','Preset');
  for(const [title,fields] of Object.entries(groups)){
    const d=document.createElement('details'),s=document.createElement('summary');
    s.textContent=title;d.append(s);container.append(d);
    if(fields.hour){
      const sel=document.createElement('select');
      sel.setAttribute('aria-label','Time shortcut');
      sel.add(new Option('Jump to…',''));
      for(const [name,h] of Object.entries(hours))sel.add(new Option(name,h));
      sel.onchange=()=>{if(sel.value){Object.assign(read(),{hour:+sel.value,enabled:true});refresh();change();sel.value='';}};
      d.append(sel);
    }
    for(const [k,v] of Object.entries(fields))input(d,k,v);
  }
  function refresh(clock=false){
    const e=read();
    for(const [key,{field,output}] of controls){
      if(clock&&key!=='hour')continue;
      if(field.type==='checkbox')field.checked=e[key];
      else field.value=e[key];
      if(key==='hour'){
        const minutes=Math.round(e.hour*60)%1440;
        output.value=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
      }else if(field.type==='range')output.value=e[key];
    }
  }
  refresh();return refresh;
}

export function setupEnvironment(redraw,playing){
  const get=id=>document.getElementById(id);
  const panel=get('environment'),button=get('sky-toggle');
  const profiles={};
  let mode='flower';
  for(const m of ['flower','garden']){
    let raw;
    try{raw=JSON.parse(localStorage.getItem('florarium.environment.'+m));}catch{}
    profiles[m]=environment(raw);
  }
  function persist(){
    try{localStorage.setItem('florarium.environment.'+mode,JSON.stringify(environment(profiles[mode])));}catch{}
    redraw();
  }
  const refresh=editor(get('env-options'),()=>profiles[mode],persist,playing);
  function show(on){
    panel.hidden=!on;button.setAttribute('aria-expanded',on);
    if(on)refresh();
  }
  button.onclick=()=>show(panel.hidden);
  get('env-close').onclick=()=>{show(false);button.focus();};
  document.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))show(false);
  });
  panel.onkeydown=e=>{if(e.key==='Escape')get('env-close').click();};
  return {
    get current(){return profiles[mode];},
    switchTo(garden){mode=garden?'garden':'flower';refresh();},
    restore(data,save){profiles[mode]=environment(data);refresh();if(save)persist();},
    update(){if(!panel.hidden)refresh(true);},
    show,
  };
}
