import { lighting, budget, flies, windAt } from './environment.js';

const cache=new WeakMap();
function halo(ctx,e){
  if(!e.bloom&&!e.glow)return;
  let layer=cache.get(ctx);
  if(!layer){layer=document.createElement('canvas');cache.set(ctx,layer);}
  const {width:w,height:h}=ctx.canvas;
  const ratio=Math.min(1,(e.quality==='High'?720:360)*budget(e)/Math.max(w,h));
  const x=Math.max(1,Math.round(w*ratio)),y=Math.max(1,Math.round(h*ratio));
  if(layer.width!==x||layer.height!==y){layer.width=x;layer.height=y;}
  const c=layer.getContext('2d');
  c.globalCompositeOperation='copy';
  c.drawImage(ctx.canvas,0,0,x,y);
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  function pass(radius,alpha){
    ctx.globalAlpha=alpha;
    if('filter' in ctx){
      ctx.filter='blur('+Math.max(1,radius*Math.min(w,h))+'px)';
      ctx.drawImage(layer,0,0,w,h);
    }else{
      ctx.globalAlpha=alpha/12;
      for(let i=0;i<12;i++)ctx.drawImage(layer,Math.cos(i*2.4)*radius*w,Math.sin(i*2.4)*radius*h,w,h);
    }
  }
  if(e.glow)pass(.027,e.glow*.57);
  if(e.bloom)pass(.007,.22);
  ctx.restore();
}
const colour=(c,alpha=1)=>'rgba('+c.map(v=>Math.round(255*v)).join(',')+','+alpha+')';
export function composite(ctx,e,sky=true){
  const l=lighting(e);
  if(!l)return;
  const {width:w,height:h}=ctx.canvas;
  const t=e.elapsed,m=Math.min(w,h),scale=m/800;
  ctx.save();
  function glow(x,y,r,color,alpha){
    if(alpha<=.003)return;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,colour(color,alpha));
    g.addColorStop(1,colour(color,0));
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  halo(ctx,e);
  if(sky){
    ctx.globalCompositeOperation='destination-over';
    const x=w*(.5+.33*Math.cos(l.angle)),y=h*(.5-.29*Math.sin(l.angle));
    glow(x,y,.79*m,l.horizon,.61);
    const g=ctx.createLinearGradient(0,0,.13*w,h);
    g.addColorStop(0,colour(l.sky));g.addColorStop(.7,colour(l.horizon.map(v=>.48*v)));
    g.addColorStop(1,colour(l.sky.map(v=>.31*v)));
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }
  ctx.globalCompositeOperation='lighter';
  if(l.fog){
    ctx.save();ctx.scale(1,.32);
    for(let j=0;j<7;j++)glow(w*(.5+.6*Math.sin(t*.058+j*4.1)),h*(1.7+.9*Math.cos(t*.075+j*2)),w*.52,
      j%2?[.65,.77,.89]:[.79,.72,.88],l.fog*.105);
    ctx.restore();
  }
  const wind=[0,0,0],n=Math.floor(e.fireflies*budget(e));
  for(let i=0;i<n;i++){
    const [a,b,z,f,s,r]=flies[i],u=t*(.37+.23*f);
    windAt(e,a*4,b*3,z,wind);
    const x=w*(a+.065*Math.sin(1.3*u+s*25)+.034*Math.cos(u*1.8)+.046*wind[0]);
    const y=h*(b+.091*Math.cos(u*1.24+r*38)+.025*Math.sin(u*2)+.02*wind[1]);
    const phase=e.flash?t*2.4:t*(1.7+1.3*s)+r*52;
    const intensity=(.08+.92*(.5+.5*Math.sin(phase))**4)*e.brightness*(1.2-.78*l.power)*(.45+z*.55);
    const radius=(.67+z*1.73)*scale;
    glow(x,y,radius*10,[.68,1,.26],intensity*.51);
    glow(x,y,radius*3,[1,.92,.36],intensity*.93);
    ctx.fillStyle=colour([1,1,.72],intensity);
    ctx.fillRect(x-radius/2,y-radius/2,radius,radius*1.45);
  }
  if(e.weather==='Rain'&&e.splash){
    for(const [a,b,z,s] of flies.slice(0,Math.round(e.rain*48))){
      const f=(t*(1+z)+b)%1;
      if(f>.36)continue;
      ctx.fillStyle=colour([.55,.77,.9],.48-f);
      for(const sign of [-1,1])ctx.fillRect(a*w+sign*f*m*.036,h*(.87+s*.13)-m*.016*Math.sin(f*8.72),2*scale,scale);
    }
  }
  ctx.restore();
}

// The foreground remains the event target. The output canvas is present only
// while the optional compositor is active and never holds a second GL context.
export function present(canvas,e){
  const layer=document.getElementById('atmosphere');
  if(!e.enabled){
    if(!layer.hidden){layer.hidden=true;layer.width=1;}
    return;
  }
  layer.hidden=false;
  if(layer.width!==canvas.width)layer.width=canvas.width;
  if(layer.height!==canvas.height)layer.height=canvas.height;
  const c=layer.getContext('2d');
  c.globalCompositeOperation='copy';c.drawImage(canvas,0,0);
  c.globalCompositeOperation='source-over';
  composite(c,e);
}
