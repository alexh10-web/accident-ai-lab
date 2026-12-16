'use strict';
const assert=require('node:assert/strict');
const {decodeValhallaShape,nominatimPlace,addressSuggestions,photonSuggestions,valhallaRequest,parseValhallaRoutes,samplePoints}=require('./docs/route-provider');
const {bidirectionalDijkstra,buildCandidateGraph}=require('./docs/route-core');
// Стандартная polyline, точность 6: тестируем положительные и отрицательные приращения.
function encode(points){
 let a=0,b=0,s='';
 for(const point of points){
  const x=Math.round(point[0]*1e6),y=Math.round(point[1]*1e6);
  for(const n of [x-a,y-b]){
   let v=n<0?-n*2-1:n*2;
   while(v>=32){s+=String.fromCharCode((v%32|32)+63);v=Math.floor(v/32)}
   s+=String.fromCharCode(v+63);
  }
  a=x;b=y;
 }
 return s;
}
const a=[55.75,37.61],b=[55.72,37.65],middle=[55.74,37.63],shape=encode([a,middle,b]);
assert.deepEqual(decodeValhallaShape(shape),[a,middle,b]);
assert.throws(()=>decodeValhallaShape(shape.slice(0,-1)));
assert.throws(()=>decodeValhallaShape(''));
assert.throws(()=>decodeValhallaShape(encode([[91,10],[91,11]])));
const place=(coords,countrycode)=>({lat:String(coords[0]),lon:String(coords[1]),address:{city:'Москва',country_code:countrycode,state:'Москва'},display_name:'Тест'});
assert.deepEqual(nominatimPlace([place([52,13],'de'),place(a,'ru')]).coords,a);
assert.equal(nominatimPlace([place(a,'de')]),null);
assert.equal(nominatimPlace({error:'not found'}),null);
assert.equal(nominatimPlace({...place(a,'ru'),lat:''}),null);
assert.equal(nominatimPlace(place(a,'ru')).properties.countrycode,'RU');
assert.equal(nominatimPlace(place(a,'ru')).properties.state,'Москва');
const request=valhallaRequest(a,b);
assert.equal(request.costing,'auto');
assert.deepEqual(request.locations,[{lat:a[0],lon:a[1]},{lat:b[0],lon:b[1]}]);
assert.equal(request.alternates,2);
assert.equal(request.date_time,undefined);
assert.deepEqual(request.costing_options.auto.speed_types,['freeflow','constrained']);
const trip=(time,length,units='kilometers')=>({status:0,units,summary:{time,length},legs:[{shape,maneuvers:[{time:time/2,instruction:'Поверните'},{time:time/2}]}]});
const routes=parseValhallaRoutes({trip:trip(1200,12),alternates:[{trip:trip(960,10)},{trip:{...trip(600,7),status:1}}]});
assert.equal(routes.length,2);
assert.equal(routes[0].meters,12000);
assert.equal(routes[1].seconds,960);
const search=bidirectionalDijkstra(buildCandidateGraph(routes),'A','B');
assert.equal(search.distance,960);
assert.equal(search.edges[0].routeId,1);
assert.deepEqual(parseValhallaRoutes({error:'no route'}),[]);
assert.equal(parseValhallaRoutes({trip:trip(200,2,'miles')})[0].meters,3218.688);
assert.equal(parseValhallaRoutes({trip:{...trip(300,4),legs:[{shape:'broken'}]}}).length,0);
const points=samplePoints(routes[1],{coords:a},{coords:b});
assert.equal(points.length,3);
assert.deepEqual(points[0].coords,a);
assert.deepEqual(points[2].coords,b);
assert(points[1].coords[0]<a[0]&&points[1].coords[0]>b[0]);
console.log('Nominatim/Valhalla provider checks passed.');

assert.deepEqual(addressSuggestions('мос, тв', ['Санкт-Петербург, Тверская улица','Москва, Тверская улица, 7','Москва, Арбат']),['Москва, Тверская улица, 7']);
assert.deepEqual(addressSuggestions('ё', ['Екатеринбург','Ёлочная улица']),['Екатеринбург','Ёлочная улица']);
assert.deepEqual(addressSuggestions('п', ['Пермь','Пермь','Пенза'],1),['Пермь']);
assert.equal(photonSuggestions({features:[{geometry:{type:'Point',coordinates:[37.61,55.75]},properties:{countrycode:'RU',name:'Тверская',city:'Москва'}},{geometry:{type:'Point',coordinates:[13.4,52.5]},properties:{countrycode:'DE',name:'Berlin'}}]}).length,1);
