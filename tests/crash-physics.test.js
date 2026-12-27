const {vehicleMesh}=require('../docs/realistic-scene'),{TYPES}=require('../docs/traffic');
function clip(poly,x,sign){const out=[];for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length],fa=(a[0]-x)*sign,fb=(b[0]-x)*sign;if(fa>=-1e-8)out.push(a);if((fa<0&&fb>0)||(fa>0&&fb<0)){let t=fa/(fa-fb);out.push(a.map((v,j)=>v+(b[j]-v)*t));}}return out;}
function closest(poly,w){let min=Infinity,signs=new Set();for(let i=0;i<poly.length;i++){let a=[poly[i][1]-w.y,poly[i][2]-w.z],b=[poly[(i+1)%poly.length][1]-w.y,poly[(i+1)%poly.length][2]-w.z],d=b.map((v,j)=>v-a[j]),m=d[0]**2+d[1]**2,t=Math.max(0,Math.min(1,-(a[0]*d[0]+a[1]*d[1])/(m||1)));min=Math.min(min,Math.hypot(a[0]+t*d[0],a[1]+t*d[1]));let cross=a[0]*b[1]-a[1]*b[0];if(Math.abs(cross)>1e-7)signs.add(Math.sign(cross));}
if(poly.length>=3&&signs.size===1){let area=0;for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length];area+=a[1]*b[2]-a[2]*b[1];}if(Math.abs(area)>1e-7)return 0;}return min;}
function intersections(out){const {data,wheels}=out.g;let count=0,min=Infinity,example=null;
for(let i=0;i<data.length;i+=30){if(wheels.some(w=>i>=w.first&&i<w.end))continue;let tri=[0,10,20].map(o=>data.slice(i+o,i+o+3));for(const w of wheels){let p=clip(clip(tri,w.x-w.w/2,1),w.x+w.w/2,-1);if(!p.length)continue;let d=closest(p,w)-w.r;if(d<min){min=d;example={i,tri,w};}if(d<-.025)count++;}}
return {count,min,example};}
if(require.main===module)for(const [type,car] of Object.entries(TYPES)){let out=vehicleMesh({type,...car,color:car.colors[0]});let r=intersections(out);console.log(type,r.count,r.min.toFixed(2),r.count?JSON.stringify(r.example):'');}
module.exports=intersections;
const assert=require('node:assert/strict'),{createScenario,sample}=require('../docs/crash'),{damagedVehicle}=require('../docs/realistic-scene');
for(const [type,car] of Object.entries(TYPES)){
  const out=vehicleMesh({type,...car,color:car.colors[0]});
  assert.equal(intersections(out).count,0,type+' tyre intersecting coachwork');
}
let trials=0;
for(let id=0;id<6;id++)for(const has_junction of [false,true])for(const score of [0,50,100]){
  const s=createScenario([],{has_junction,has_signal:has_junction,precip_mm:score===50?10:0},Math.random,id,score);
  assert(s.events.length>0,'Missing collision '+id);
  assert(s.frames.every(f=>f.every(p=>[p.x,p.y,p.z,p.angle,p.roll,p.damage].every(Number.isFinite))));
  assert(sample(s,s.duration).finished);
  const versions=new Map();
  for(const f of s.frames)for(let i=0;i<f.length;i++)if(f[i].deformation)versions.set(i+'|'+f[i].revision,{i,p:f[i]});
  for(const {i,p} of versions.values())assert.equal(intersections(damagedVehicle(s.actors[i],p)).count,0,'Deformed body/tyre intersection '+id);
  trials++;
}
console.log('PASS',trials,'physics scenarios, undeformed and deformed tyre clearance.');
