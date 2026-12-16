'use strict';
const assert=require('node:assert/strict');
const {bidirectionalDijkstra,buildCandidateGraph}=require('./docs/route-core.js');
let seed=123456;
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
function baseline(edges,n){
 const d=Array(n).fill(Infinity);d[0]=0;
 for(let i=0;i<n-1;i++)for(const e of edges)d[e.to]=Math.min(d[e.to],d[e.from]+e.weight);
 return d[n-1];
}
for(let i=0;i<500;i++){
 const n=2+Math.floor(rnd()*20),edges=[];
 for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(a!==b&&rnd()<.15)edges.push({from:a,to:b,weight:Math.floor(rnd()*30)});
 const r=bidirectionalDijkstra(edges,0,n-1),expected=baseline(edges,n);
 assert.equal(r?.distance??Infinity,expected);
 if(r){assert.equal(r.edges.reduce((a,e)=>a+e.weight,0),expected);let at=0;for(const e of r.edges){assert.equal(e.from,at);at=e.to}assert.equal(at,n-1)}
}
const graph=buildCandidateGraph([{id:0,seconds:100,segments:[10,20,30]},{id:1,seconds:80,segments:[20,20]},{id:2,seconds:90,segments:[]}]);
const r=bidirectionalDijkstra(graph,'A','B');
assert.equal(r.distance,80);assert(r.edges.every(e=>e.routeId===1));
assert.equal(bidirectionalDijkstra([],'A','B'),null);
assert.equal(bidirectionalDijkstra([],'A','A').distance,0);
assert.throws(()=>bidirectionalDijkstra([{from:'A',to:'B',weight:-1}],'A','B'));
console.log('504 checks passed: directed graphs, alternative selection, unreachable, identical endpoints, invalid weight.');
