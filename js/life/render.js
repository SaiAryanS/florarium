import { updateModel } from '../engine/garden-pass.js';
import { butterflyModel, byId } from './butterflies.js';
import { underground } from './growth.js';
import { generateFlower } from '../engine/geometry.js';

function dust() {
  return generateFlower({generate(g){
    for(let i=0;i<60;i++)g.point([g.rnd(-1,1),g.rnd(-1,1),g.rnd(-1,1)],[1,.77,.21]);
  }},823);
}
// Only xyz of the affine result is used. Pack three instance parameters in
// the unused bottom row of a draw-only copy, keeping picking and physics intact.
function packed(matrix,[x,y,z]){
  const result=matrix.slice();
  result[3]=x; result[7]=y; result[11]=z;
  return result;
}
export function prepare(item) {
  if(!item.life)return item;
  const [age,bud,autumn]=item.life;
  return {...item,matrix:packed(item.matrix,[1+age,bud,autumn])};
}
export function lifeAssets(upload,dispose) {
  const cache=new Map();
  function draw(items,camera) {
    const used=new Set();
    if(!camera.extras?.length&&!cache.size&&!items.some(item=>item.life))return items;
    const result=items.map(prepare);
    for(const pose of camera.extras??[]){
      const {id,x=0,y=0,z=0,size=1,rx=0,ry=0,rz=0,fore=0,hind=0,colour=null}=pose;
      const bug=byId[id];
      const detail=pose.study?18500:camera.half*camera.project(x,y,z).depth/size>15?285:960;
      const key=bug?id+detail:id;
      used.add(key);
      if(!cache.has(key)){
        const data=bug?butterflyModel(id,detail):id==='dust'?dust():underground(id.split('/')[1],id.startsWith('ground'));
        cache.set(key,upload(data));
      }
      const model={matrix:new Float32Array(16),x,y,z,rx,ry,rz,scale:size};
      updateModel(model);
      const params=bug?[-1,fore,hind]:[1+(pose.age??1),.7,0];
      result.push({matrix:packed(pose.matrix??model.matrix,params),scene:cache.get(key),
        flower:{view:{breeze:0,pointSize:pose.study?2.2:2.65,lineAlpha:.91}},phase:0,bloom:1,
        scale:pose.study?1:Math.max(size,.47),colour,extra:true,insect:!!bug});
    }
    for(const [key,scene] of cache)if(!used.has(key)){dispose(scene);cache.delete(key);}
    return result;
  }
  return {draw,clear(){for(const scene of cache.values())dispose(scene);cache.clear();}};
}
