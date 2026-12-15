import { clamp, smooth, TAU } from '../engine/math.js';
import { generateFlower } from '../engine/geometry.js';
import { oval } from '../engine/botany.js';

// Attachment, propagation structure, shoot habit, bud onset, seasonal flowering weights.
export const profiles = {
  lily:[[.12,-2.5,-.35],'Scaly bulb','Leafy shoots rise from stored reserves',.67,[.45,1,.18,0]],
  'spider-lily':[[.19,-3.3,-.19],'Bulb','A bare scape carries a radiating umbel',.61,[0,.15,1,0]],
  rose:[[.09,-2.7,-.12],'Rooted cutting','Leaf stalks branch from a cane',.68,[.7,1,.61,0]],
  lotus:[[.13,-2.7,-.34],'Rhizome','A flower stalk rises through water from mud',.59,[.12,1,.25,0]],
  'cherry-blossom':[[-1.75,-3.18,-.37],'Woody branch','Lateral spurs form along a branching scaffold',.58,[1,.07,0,0]],
  sunflower:[[.18,-2.85,-.25],'Seed','An upright shoot bears broad leaves and a terminal head',.71,[.05,1,.55,0]],
  wisteria:[[-2.1,1.6,-.28],'Vine cutting','A woody lateral extends before racemes hang down',.64,[1,.48,.04,0]],
  'butterfly-pea':[[-.19,-2.71,-.19],'Seed','A twining shoot carries paired leaflets',.66,[.65,1,.83,.36]],
  phalaenopsis:[[-.43,-1.75,-.23],'Orchid crown','Basal leaves spread beneath an arching spike',.69,[1,.66,.71,.94]],
  cattleya:[[.1,-2.62,-.32],'Rhizome division','A swollen pseudobulb supports leathery leaves',.63,[.84,.74,1,.64]],
  dendrobium:[[-.17,-2.59,-.18],'Cane division','Segmented canes carry flowers at successive nodes',.7,[1,.78,.74,.61]],
};

export function stages(id) {
  const [,base,habit,bud]=profiles[id];
  return [[0,base,'An illustrative starting structure. Time is compressed.'],
    [.026,base==='Seed'?'Germination':'Activation',base==='Seed'?'The seed swells as growth begins.':'A new growth cycle starts from stored reserves.'],
    [.055,'Root emergence','Branching roots explore the substrate in this cutaway.'],
    [.18,'Shoot',habit],[.35,'Foliage & branches',habit+'. Only structures present in the mature study are shown.'],
    [bud,'Bud formation','Young floral tissue expands around attachment points.'],
    [bud+.1,'Opening','Individual whorls unfold and reproductive structures emerge.'],
    [1,'Mature flower','Full size for this study. Seasonal rest is available in Living Garden.']];
}

// Schedule the existing sampled branches once, before thinning the garden cloud.
// Positive ranks remain reserved for petal shedding.
export function schedule(geometry,id) {
  const [[x,y],,,bud]=profiles[id];
  function reach(X,Y) {
    if(id==='wisteria')return .61*clamp((X-x)/4)+.39*clamp((1.6-Y)/2.9);
    if(id==='phalaenopsis')return .58*clamp((Y-y)/2.6)+.42*clamp((X-x)/2.2);
    if(id==='cherry-blossom')return clamp((Y-y+.55*(X-x))/5.8);
    return clamp((Y-y)/({rose:2.73,lily:3.38,'butterfly-pea':4.55,dendrobium:4.55}[id]??(.66-y)));
  }
  for(const [key,stride] of [['points',15],['lines',15],['fibers',19]]){
    const a=geometry[key];
    for(let i=0;i<a.length;i+=stride){
      if(a[i+7]!==0)continue;
      const leaf=a[i+14]===-2;
      const k=leaf?i+8:i;
      const t=reach(a[k],a[k+1]);
      const birth=leaf ? .31+(bud-.34)*t : .18+(bud-.2)*t;
      // A stroke must never have only one clipped endpoint.
      a[i+14]=key!=='points' && (i/stride)%2 ? a[i-stride+14] : -(leaf?2:1)-birth;
    }
  }
}
export function develop(item,age,autumn=0,availability=1) {
  const bud=profiles[item.flower.id][3];
  item.life=[age,bud,autumn];
  item.bloom=item.baseBloom*smooth(bud+.1,1,age)*availability;
}
export function underground(id,ground) {
  const [[x,y,z],type]=profiles[id];
  const flat=type.includes('Rhizome'), aerial=['phalaenopsis','dendrobium','cattleya'].includes(id);
  return generateFlower({generate(g){
    if(ground){
      for(let i=0;i<3000;i++){
        const r=Math.sqrt(g.rand())*1.48,a=g.rand()*TAU;
        g.point([x+r*Math.cos(a),y-.06,z+r*Math.sin(a)],id==='lotus'?[.09,.32,.36]:[.25,.2,.14]);
      }
      return;
    }
    g.birth(0);
    const centre=[x,y,z];
    if (type==='Seed') {
      oval(g,centre,[.16,1,.04],.077,.127,[.57,.33,.14],1400,.048);
      g.birth(.026);
      oval(g,[x,y-.08,z],[0,1,0],.049,.06,[.93,.78,.52],420);
    } else if (type.toLowerCase().includes('bulb')) {
      for(let i=0;i<9;i++){
        const a=TAU*i/9,dx=.091*Math.cos(a),dz=.091*Math.sin(a);
        oval(g,[x+dx,y,z+dz],[-dx,.3,-dz],.087,.226,[.84,.73,.45],360,.06);
      }
    } else if (flat) {
      for(let i=-1;i<=1;i++)oval(g,[x+i*.26,y,z],[1,0,0],.121,.174,[.74,.57,.28],750);
    } else if (aerial) {
      oval(g,centre,[0,1,0],.13,.19,[.22,.48,.19],1500);
    } else {
      oval(g,centre,[.16,1,.03],.093,.27,[.44,.24,.14],1500);
    }
    for(let i=0;i<11;i++){
      const a=i*2.4, r=g.rnd(.2,aerial?1.05:.67), depth=g.rnd(.34,.94);
      function root(t) {
        const h=r*t+.04*Math.sin(t*10);
        return [x+Math.cos(a)*h+(flat?(i%3-1)*.26:0),y-depth*t,z+Math.sin(a)*h];
      }
      for(let j=0;j<4;j++){
        const start=.16*j;
        const origin=root(start);
        function branch(t){
          if(!j)return root(t);
          return [origin[0]+.21*t*Math.cos(a+j),origin[1]-.18*t,origin[2]+.21*t*Math.sin(a+j)];
        }
        for(let n=0;n<44;n++){
          const p=branch(n/44),q=branch((n+1)/44);
          g.birth(.055+.23*(j?start+n/100:n/44));
          g.line(p,q,aerial?[.63,.84,.59]:[.85,.64,.39]);
          g.point(p,[.79,.64,.44]);
        }
      }
    }
  }},742);
}
