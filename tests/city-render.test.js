const assert=require('node:assert/strict'),r=require('../docs/realistic-scene');
for(const junction of [false,true]){
  const lots=r.districtLots(junction);
  assert(lots.filter(b=>!b.green).length>=350);
  // New lots may not occupy the main corridor, the crossroad, or the central park.
  assert(lots.every(b=>Math.abs(b.x)-b.w/2>=85));
  if(junction)assert(lots.every(b=>Math.abs(b.z)-b.l/2>=85));
  else assert(lots.every(b=>Math.abs(b.x)-b.w/2>=355||Math.abs(b.z)-b.l/2>=80));
  const desktop=r.makeDistrict(junction,false),mobile=r.makeDistrict(junction,true);
  const count=cs=>cs.reduce((n,c)=>n+c.mesh.data.length+c.night.data.length,0);
  assert(count(mobile)<count(desktop)*.76);
  for(const c of mobile)assert(c.mesh.data.every(Number.isFinite)&&c.radius>0);
  console.log(junction?'Intersection':'Park',lots.length,'lots, mobile triangles',count(mobile)/30,'desktop',count(desktop)/30);
}
const planes=r.frustumPlanes([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
assert(r.visibleSphere(planes,[0,0,0],.1));assert(!r.visibleSphere(planes,[5,0,0],.1));
assert(r.sceneQuality(true).width<r.sceneQuality(false).width);
assert(r.sceneQuality(true).interval>r.sceneQuality(false).interval);
assert(r.sceneQuality(true).cache<r.sceneQuality(false).cache);
console.log('PASS city placement, mobile geometry budget and frustum culling.');
