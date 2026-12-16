'use strict';
// Двунаправленный поиск по ориентированному графу с неотрицательными весами.
function bidirectionalDijkstra(edges, start, end) {
  if(start===end)return {distance:0,edges:[],forward:[start],backward:[end],meeting:start};
  const out=new Map(), incoming=new Map();
  for(const e of edges){
    if(!Number.isFinite(e.weight)||e.weight<0)throw Error('Вес ребра должен быть неотрицательным.');
    if(!out.has(e.from))out.set(e.from,[]);
    if(!incoming.has(e.to))incoming.set(e.to,[]);
    out.get(e.from).push(e);incoming.get(e.to).push(e);
  }
  const f=new Map([[start,0]]),b=new Map([[end,0]]),pf=new Map(),pb=new Map();
  const sf=new Set(),sb=new Set(),forward=[],backward=[];
  let best=Infinity,meeting=null;
  function next(dist,settled){
    let node=null,value=Infinity;
    for(const [n,d] of dist)if(!settled.has(n)&&d<value){node=n;value=d}
    return [node,value];
  }
  function meet(n){
    const sum=(f.get(n)??Infinity)+(b.get(n)??Infinity);
    if(sum<best){best=sum;meeting=n}
  }
  while(true){
    const [u,du]=next(f,sf),[v,dv]=next(b,sb);
    if(u===null||v===null||du+dv>=best)break;
    // При равенстве чередуем фронты. Обратный поиск использует входящие рёбра.
    const ahead=du<dv||(du===dv&&forward.length<=backward.length);
    const node=ahead?u:v,dist=ahead?f:b,settled=ahead?sf:sb,parent=ahead?pf:pb;
    settled.add(node);(ahead?forward:backward).push(node);meet(node);
    for(const e of (ahead?out:incoming).get(node)||[]){
      const n=ahead?e.to:e.from,alt=dist.get(node)+e.weight;
      if(alt<(dist.get(n)??Infinity)){dist.set(n,alt);parent.set(n,e);meet(n)}
    }
  }
  if(meeting===null)return null;
  const left=[],right=[];
  for(let n=meeting;n!==start;){const e=pf.get(n);if(!e)throw Error('Неполный путь A.');left.push(e);n=e.from}
  for(let n=meeting;n!==end;){const e=pb.get(n);if(!e)throw Error('Неполный путь B.');right.push(e);n=e.to}
  return {distance:best,edges:left.reverse().concat(right),forward,backward,meeting};
}
function buildCandidateGraph(routes){
  const edges=[];
  for(const route of routes){
    if(!Number.isFinite(route.seconds)||route.seconds<0)continue;
    // Состояния отдельных маршрутов не смешиваются: иначе возможны запрещённые повороты.
    const durations=route.segments?.length?route.segments:[1];
    const valid=durations.every(x=>Number.isFinite(x)&&x>=0)&&durations.some(x=>x>0);
    const weights=valid?durations:durations.map(()=>1);
    const sum=weights.reduce((a,b)=>a+b,0);
    let used=0;
    for(let i=0;i<weights.length;i++){
      const weight=i===weights.length-1?Math.max(0,route.seconds-used):route.seconds*weights[i]/sum;
      used+=weight;
      edges.push({from:i===0?'A':`${route.id}:${i}`,to:i===weights.length-1?'B':`${route.id}:${i+1}`,weight,routeId:route.id});
    }
  }
  return edges;
}
if(typeof module!=='undefined')module.exports={bidirectionalDijkstra,buildCandidateGraph};
