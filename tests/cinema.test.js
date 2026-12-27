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
