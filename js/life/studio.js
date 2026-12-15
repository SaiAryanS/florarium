import { editor } from '../cinema/editor.js';
import { defaultCamera, previewScene } from '../engine/preview.js';
import { updateModel } from '../engine/garden-pass.js';
import { clamp } from '../engine/math.js';
import { develop, stages } from './growth.js';

export function openGrowth(source,done,catalog){
  const get=id=>document.getElementById('growth-'+id);
  const dialog=document.getElementById('development'),canvas=get('canvas'),area=get('area');
  const refresh=editor(get('env'),()=>source.environment,()=>redraw(),()=>playing);
  const picker=get('species'),slider=get('age'),play=get('play'),marks=document.getElementById('milestones');
  let camera,scene,model,item,steps,frame,ready,busy,last,drag,action;
  let age=0,playing=!source.paused&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  picker.replaceChildren(...catalog.map(f=>new Option(f.name,f.id)));
  picker.value=source.focus??source.flower?.id??catalog[0].id;
  function request(){
    if(!busy&&!frame&&ready&&dialog.open&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  function report(){
    slider.value=age;
    const stage=steps.findLastIndex(([at])=>at<=age);
    const [,title,summary]=steps[stage];
    get('stage').textContent=Math.round(age*100)+'% · '+title+' — '+summary;
    [...marks.children].forEach((b,i)=>{
      if(b.getAttribute('aria-current')===String(i===stage))return;
      b.setAttribute('aria-current',i===stage);
      if(i===stage)b.scrollIntoView({block:'nearest',inline:'nearest'});
    });
    play.textContent=playing?'Pause':'Play';
  }
  function seek(value,resume=false){
    age=value;playing=resume;last=0;report();redraw();
  }
  async function draw(now){
    frame=0;
    if(!ready||!dialog.open)return;
    const dt=last?Math.min(.064,(now-last)/1000):0;
    last=now;
    if(playing){
      model.time+=dt;
      age=Math.min(1,age+dt*+get('speed').value/28);
      if(age===1)playing=false;
      report();
    }
    develop(item,age);
    scene.advance(playing?dt:0);refresh(true);
    model.extras=[];
    if(get('roots').checked||age<.18)model.extras.push({id:'root/'+picker.value,age:get('roots').checked?age:0,matrix:item.matrix});
    if(get('ground').checked)model.extras.push({id:'ground/'+picker.value,matrix:item.matrix});
    const {clientWidth:w,clientHeight:h}=area;
    const dpr=Math.min(devicePixelRatio,1.6,1700/Math.max(w,h));
    const target=scene;
    busy=true;
    try{
      if(w&&h)await target.render(canvas,Math.round(w*dpr),Math.round(h*dpr),camera);
    }catch(e){if(scene===target)fail(e.message);}
    finally{busy=false;if(playing||target!==scene||dirty){dirty=false;request();}}
  }
  let dirty=false;
  function redraw(){dirty=busy;request();}
  function fail(message){ready=false;get('stage').textContent=message;}
  function choose(){
    scene?.close();ready=false;
    const flower=catalog.find(f=>f.id===picker.value);
    canvas.width=1;
    steps=stages(flower.id);
    marks.replaceChildren(...steps.map(([at,name])=>{
      const b=document.createElement('button');b.textContent=name;b.onclick=()=>seek(at);return b;
    }));
    camera=defaultCamera();zoom.value=1;
    item={flower,phase:0,baseBloom:1,bloom:0,matrix:new Float32Array(16),x:0,y:.74,z:0,scale:.89,rx:0,ry:0,rz:0};
    updateModel(item);
    model={items:[item],physics:{enabled:false},environment:source.environment,gpu:source.gpu,time:0,yaw:0,pitch:0,zoom:1};
    scene=previewScene(model,()=>{ready=true;redraw();},fail);
    seek(0,playing);
  }
  picker.onchange=choose;
  slider.oninput=()=>seek(+slider.value);
  play.onclick=()=>seek(age===1?0:age,!playing);
  get('replay').onclick=()=>seek(0,true);
  get('roots').onchange=get('ground').onchange=redraw;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e;};
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onpointermove=e=>{
    if(!drag)return;
    const dx=e.clientX-drag.clientX,dy=e.clientY-drag.clientY;
    if(e.shiftKey||get('pan').checked){camera.x+=dx/area.clientWidth;camera.y+=dy/area.clientHeight;}
    else{camera.yaw+=dx*.009;camera.pitch=clamp(camera.pitch+dy*.006,-1.4,1.4);}
    drag=e;redraw();
  };
  const zoom=get('zoom');
  zoom.value=1;
  zoom.oninput=()=>{camera.zoom=+zoom.value;redraw();};
  canvas.onwheel=e=>{e.preventDefault();zoom.value=camera.zoom*Math.exp(-e.deltaY*.001);zoom.oninput();};
  const resize=new ResizeObserver(redraw);resize.observe(area);
  get('hide').onclick=()=>dialog.classList.add('clean');
  canvas.onclick=()=>dialog.classList.remove('clean');
  dialog.oncancel=e=>{if(dialog.classList.contains('clean')){e.preventDefault();dialog.classList.remove('clean');}};
  get('close').onclick=()=>dialog.close();
  get('garden').onclick=()=>{action=()=>source.addPlant(picker.value,age);dialog.close();};
  get('open').onclick=()=>{action=()=>source.openPlant(picker.value,true);dialog.close();};
  document.addEventListener('visibilitychange',redraw);
  dialog.onclose=()=>{
    document.removeEventListener('visibilitychange',redraw);
    cancelAnimationFrame(frame);resize.disconnect();scene.close();canvas.width=1;
    dialog.classList.remove('clean');done();action?.();
  };
  dialog.showModal();choose();
}
