import { randomSource, mix3, TAU } from '../engine/math.js';
import { generateFlower } from '../engine/geometry.js';
import { oval, stroke, tint } from '../engine/botany.js';

const india = 'https://dfe.gov.in/uploads/documents/titli-the-dancing-wings-doon-publication-0106-2023.pdf#page=';
function species(id, name, scientific, family, native, habitat, food, traits, fact, source, url, shape, speed, beat, colour) {
  return { id, name, common:name, scientific, family, native, habitat, food, traits, fact,
    references:[[source,url]], shape, speed, beat, colour, insect:true };
}
export const butterflies = [
  species('morpho','Blue Morpho','Morpho peleides','Nymphalidae','Tropical Central and South America',
    'Humid forest and forest paths','Fermenting fruit and other moist organic matter',
    'Broad blue wings with dark borders. The changing colour suggests light scattered by microscopic scales.',
    'The brown underside camouflages a resting adult. Flower visits here are artistic.',
    'University of Florida','https://ask.ifas.ufl.edu/publication/IN1101',[1,.88,.55,.87,.78,.52],.91,3.2,'#419cff'),
  species('monarch','Monarch','Danaus plexippus','Nymphalidae','The Americas','Open fields and meadows',
    'Nectar from many flowers','Black veins divide long amber forewings. White flecks ring the dark margins.',
    'Caterpillars depend on milkweeds. Some populations migrate across North America.',
    'US Fish and Wildlife Service','https://www.fws.gov/species/monarch-danaus-plexippus',[1.09,1,.75,.76,.83,.62],1.16,4.2,'#ff9232'),
  species('peacock','Peacock Butterfly','Aglais io','Nymphalidae','Europe and temperate Asia',
    'Gardens, woodland edges and open country','Nectar, sap and ripe fruit',
    'Four blue-centred eyespots punctuate rusty red wings with scalloped edges.',
    'Suddenly exposing the eyespots can deter predators. Adults overwinter in shelter.',
    'Woodland Trust','https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/animals/butterflies/peacock',[.98,.84,.5,.82,.82,.45],1.06,4.6,'#e64e34'),
  species('jezebel','Common Jezebel','Delias eucharis','Pieridae','South Asia including India',
    'Wooded areas and gardens','Flower nectar','White panels framed by dark veins. Yellow and crimson underside markings are shown on both sides here.',
    'Larvae use mistletoes on trees. Adults descend to flowers.',
    'Directorate of Forest Education, India',india+105,[.91,.98,.67,.69,.73,.55],1.24,5.5,'#ffe67e'),
  species('lime','Lime Butterfly','Papilio demoleus','Papilionidae','South and Southeast Asia to Australia',
    'Open scrub, gardens and citrus orchards','Nectar and moisture from damp soil',
    'Cream spotting crosses broad black wings with red hindwing accents. This swallowtail lacks tails.',
    'Citrus is a larval food plant. Adults sometimes gather on wet ground.',
    'Directorate of Forest Education, India',india+90,[1.09,.84,.68,.84,.85,.56],1.55,6.2,'#fff0b0'),
];
butterflies[0].references.push(['Rainforest Alliance','https://www.rainforest-alliance.org/species/blue-morpho-butterfly/']);
butterflies[4].references.push(['University of Florida','https://ask.ifas.ufl.edu/publication/IN786']);
export const byId = Object.fromEntries(butterflies.map(b=>[b.id,b]));
const dark = [.084,.065,.095], cream = [1,.94,.71], red = [.95,.08,.075];

// Each radial sector sweeps from its hinge to a scalloped margin. The same
// coordinates describe the vein network, edge spots and colour fields.
function wing(g, b, side, front, count) {
  const [width,height,power] = b.shape.slice(front ? 0 : 3);
  const id = b.id, cells = front ? 9 : 8;
  function at(r,u) {
    const a = front ? -.23+1.31*u : -1.41+1.56*u;
    const scallop = (id==='peacock'||id==='lime' ? .038 : .013)*Math.cos(TAU*cells*u);
    const radius = r*(.36+.71*Math.sin(Math.PI*u)**power+scallop);
    return [side*(.035+1.16*width*radius*Math.cos(a)), (front?.052:-.071)+height*radius*Math.sin(a),
      .07*r*r+.025*Math.sin(u*9)*r+(front?.022:0)];
  }
  function paint(r,u) {
    const x = (u*cells)%1, d = Math.abs(x-.5);
    const spot = (t,w=.026)=>Math.hypot((r-t)/w,d/.27)<1;
    const vein = d>.47-r*.019 || Math.abs(r-.49-.032*Math.cos(12*u))<.009;
    if(id==='peacock'){
      const eye = Math.hypot((r-.736)*1.1,(u-(front?.64:.44))*1.36);
      if(eye<.214) return eye<.055 ? [.09,.09,.18] : eye<.115 ? mix3([.1,.25,.97],[.64,.9,1],x) :
        eye<.154 ? dark : eye<.188 ? (front?[1,.7,.22]:[.75,.66,.52]) : [.35,.09,.08];
      if(front&&u>.75&&r>.41&&Math.sin(r*32)>0) return dark;
      return r>.9 ? [.24,.14,.14] : mix3([.34,.045,.07],[1,.245,.07],Math.sin(r*2.2));
    }
    if(id==='lime'){
      if(!front&&Math.hypot(u-.14,r-.79)<.09) return red;
      if(!front&&spot(.77,.04)) return [.26,.57,.78];
      return !vein&&(spot(.92,.047)||spot(.56+.09*Math.sin(5*u),.145)||spot(.29,.062)) ? cream : dark;
    }
    if(id==='jezebel'){
      if(vein||r>.966) return dark;
      if(!front) return r>.74 ? (spot(.84,.113)?red:dark) : [1,.81,.089];
      return r>.75&&x<.27 ? dark : [.98,.98,.94];
    }
    if(id==='monarch'){
      if(spot(.95)||spot(.894,.017)||(front&&u>.58&&spot(.774,.038)))return [1,1,.94];
      if(vein||r>.849||(front&&u>.56&&r>.7))return dark;
      return mix3([.87,.19,.018],[1,.65,.08],.36+.54*r-.53*d);
    }
    if(r>.87+.031*Math.sin(u*11))return spot(.942,.014)?[.64,.76,.93]:dark;
    return mix3([.21,.14,.71],[.035,.82,1],.22+.75*Math.sin(3*r)*(1-d*.55));
  }
  g.hinge(front?1:2);
  for(let i=0;i<count;i++){
    const u=g.rand(), r=Math.sqrt(g.rand());
    g.point(at(r,u),tint(paint(r,u),g.rnd(.77,1.17)));
  }
  for(let j=1;j<cells;j++)stroke(g,r=>at(r,j/cells),id==='morpho'?[.05,.23,.49]:dark,9);
  stroke(g,u=>at(1,u),dark,80);
}
export function butterflyModel(id, detail) {
  const b=byId[id];
  const model=generateFlower({generate(g){
    for(const side of [-1,1]){
      wing(g,b,side,false,detail);
      wing(g,b,side,true,Math.ceil(detail*1.25));
    }
    g.hinge(0);
    oval(g,[0,-.19,0],[0,1,0],.047,.244,dark,480);
    oval(g,[0,.055,.029],[0,1,0],.079,.154,[.23,.16,.13],660);
    oval(g,[0,.222,.04],[0,1,0],.068,.063,dark,310);
    for(const s of [-1,1]){
      const antenna=t=>[s*(.024+.196*t*t),.25+.365*t,.04+.077*t];
      stroke(g,antenna,[.7,.58,.39]);
      oval(g,antenna(1),[s,1,0],.012,.032,cream,34);
      for(let i=0;i<3;i++)stroke(g,t=>[s*(.04+.12*t),.15-.09*i+t*(.18-.15*i),-.15*t],dark);
    }
  }},419);
  return model;
}
