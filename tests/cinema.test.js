const assert=require('node:assert/strict');
const cinema=require('../docs/cinema');
const start=cinema.shot(0),end=cinema.shot(1);
assert.deepEqual(cinema.shot(-1),start);
assert.deepEqual(cinema.shot(2),end);
assert.notDeepEqual(start,end);
for(let t=0;t<=100;t++){
  const p=cinema.shot(t/100);
  assert(Object.values(p).every(Number.isFinite));
  assert(p.zoom>=.9&&p.zoom<=1.5);
  assert(p.tilt>=-27&&p.tilt<=2);
}
console.log('PASS cinematic keyframes and interpolation');
const neutral={yaw:0,tilt:0,zoom:1,x:0,z:0};
assert.deepEqual(cinema.mixShot(start,neutral,0),start);
assert.deepEqual(cinema.mixShot(start,neutral,1),neutral);
assert.equal(cinema.morph({left:10,top:15,width:800,height:600},{left:60,top:90,width:400,height:300}),'translate3d(-50px,-75px,0) scale(2,2)');
assert.equal(cinema.morph({left:0,top:0,width:0,height:1},{left:0,top:0,width:1,height:1}),null);
console.log('PASS scene geometry morph and camera handoff');
