'use strict';
// Mock network and DOM so the regression test works without keys or browsers.
const vm=require('node:vm');
const fs=require('node:fs');
const assert=require('node:assert/strict');
class Element {
  constructor(){this.attrs={};this.children=[];this.className='';this.classList={add:()=>{}};this.textContent='';this.value='';this.hidden=true;this.disabled=false}
  replaceChildren(){this.children=[]}
  append(...els){this.children.push(...els)}
  addEventListener(event,handler){if(event==='focus')this.focusHandler=handler;else this[event]=handler}
  setAttribute(name,value){this.attrs[name]=value}
  removeAttribute(name){delete this.attrs[name]}
  focus(){if(typeof this.focusHandler==='function')this.focusHandler()}
}
const elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
const document={getElementById:id=>id==='scene'?null:$(id),createElement:()=>new Element(),body:new Element()};
const a=[55.75,37.61],b=[55.72,37.65],middle=[55.74,37.63];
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
const trip=(time,length)=>({status:0,units:'kilometers',summary:{time,length},legs:[{shape:encode([a,middle,b]),maneuvers:[{time:time/2,instruction:'Поверните направо'},{time:time/2,instruction:'Прибыли'}]}]});
const place=(coords,name)=>({lat:String(coords[0]),lon:String(coords[1]),address:{country_code:'ru',country:'Россия',city:'Москва',state:'Москва'},display_name:name});
const calls={nominatim:0,valhalla:0,weather:0};
let fail=false,hasModel=true,lines=0;
const model={format:1,target:'fatal',width:10,numeric_start:3,categories:{region:{Москва:0},weather:{Снег:1},light:{'Светлое время суток':2}},medians:[0,0,0,0,0,0,0],trees:[],scale:1,bias:-1,calibration:[1,0]};
const map={attributionControl:{setPrefix(){}},invalidateSize(){},fitBounds(){}};
const bounds={extend(){return this}};
const layer=()=>({on(){return this},addTo(){return this},remove(){},bindPopup(){return this},getBounds:()=>bounds});
const L={map:()=>map,tileLayer:layer,layerGroup:layer,polyline:()=>{lines++;return layer()},divIcon:()=>({}),marker:layer};
const response=data=>({ok:true,json:async()=>data});
const context=vm.createContext({
 document,location:{hostname:'localhost',href:'http://localhost:8000/route.html'},L,
 localStorage:{getItem:()=>null},URL,URLSearchParams,AbortSignal,setTimeout:fn=>{fn();return 0},clearTimeout:()=>{},
 navigator:{geolocation:{getCurrentPosition(ok){ok({coords:{latitude:a[0],longitude:a[1],accuracy:12}})}}},
 fetch:async(url,options)=>{
   if(String(url).includes('route-addresses.json'))return response(['Москва, Тверская улица, 5','Москва, Арбат, 8']);
   if(String(url).includes('russia-model.json'))return hasModel?response(model):{ok:false};
   const u=new URL(url);
   if(u.hostname==='nominatim.openstreetmap.org'){
     calls.nominatim++;
     if(fail)return {ok:false,status:429};
     const q=u.searchParams.get('q');
     assert.equal(u.searchParams.get('addressdetails'),'1');
     assert.equal(u.searchParams.get('format'),'jsonv2');
     if(u.pathname==='/reverse')return response(place(middle,'Середина'));
     assert.equal(u.pathname,'/search');assert.equal(u.searchParams.get('countrycodes'),'ru');
     return response([q.startsWith('Москва, А')?place(a,'Пункт A'):place(b,'Пункт B')]);
   }
   if(u.hostname==='valhalla1.openstreetmap.de'){
     calls.valhalla++;
     const req=JSON.parse(u.searchParams.get('json'));
     assert.equal(req.costing,'auto');assert.equal(req.alternates,2);
     assert.equal(options.headers['X-Client-Id'],'alexh10-web/accident-ai-lab');
     return response({trip:trip(1200,12),alternates:[{trip:trip(960,10)}]});
   }
   if(u.hostname==='api.open-meteo.com'){
     calls.weather++;return response({current:{temperature_2m:-5,weather_code:71,is_day:1,time:'2026-12-16T12:15'}});
   }
   throw Error('Unexpected request '+url);
 }
});
context.window=context;
for(const file of ['route-config.js','route-core.js','route-provider.js','russia.js','route.js'])vm.runInContext(fs.readFileSync('docs/'+file,'utf8'),context,{filename:file});
(async()=>{
 $('route-from').value='Мос';$('route-from').focus();$('route-from').input();
 assert.equal($('route-from-suggestions').children[0].textContent,'Москва');
 await new Promise(resolve=>setImmediate(resolve));
 $('route-from').value='Москва, Тве';$('route-from').input();
 assert.equal($('route-from-suggestions').children[0].textContent,'Москва, Тверская улица, 5');
 $('route-from').keydown({key:'ArrowDown',preventDefault(){}});
 $('route-from').keydown({key:'Enter',preventDefault(){}});
 assert.equal($('route-from').value,'Москва, Тверская улица, 5');
 assert.equal($('route-from-suggestions').hidden,true);
 $('route-from').value='Москва, А';$('route-from').input();$('route-to').value='Москва, Б';
 assert.equal(calls.nominatim,0);
 const submit=()=>$('route-form').submit({preventDefault(){}});
 await submit();
 assert.equal($('route-time').textContent,'16 мин');
 assert.match($('route-alternatives').children[1].className,/selected/);
 assert.equal($('route-delay').textContent,'Нет данных');
 assert.equal($('route-map-card').hidden,false);assert.equal(lines,2);
 assert.equal($('route-samples').children.length,3);
 assert($('route-samples').children.every(e=>e.children.some(c=>c.textContent==='26.89%')));
 assert.deepEqual(calls,{nominatim:3,valhalla:1,weather:3});
 hasModel=false;
 await submit();
 assert.deepEqual(calls,{nominatim:3,valhalla:1,weather:6});
 assert.match($('route-ai-status').textContent,/Файл российской модели не найден/);
 assert.equal($('route-results').hidden,false);
 $('route-locate-from').click();
 assert.equal($('route-from').value,'Моё местоположение');
 assert.equal($('route-locate-from').attrs['aria-pressed'],'true');
 await submit();
 assert.equal($('route-results').hidden,false);
 assert.equal(calls.nominatim,3); // точка GPS не отправляется геокодеру
 assert.match($('route-resolved').textContent,/Моё местоположение/);
 fail=true;$('route-from').value='Новый адрес';$('route-from').input();await submit();
 assert.match($('route-status').textContent,/слишком много запросов/);
 assert.equal($('route-results').hidden,true);
 assert.equal($('route-submit').disabled,false);
 console.log('Mock UI checks passed: address resolution, best alternative, map calls, model, weather, cache, missing model, rate limit.');
})().catch(err=>{console.error(err);process.exitCode=1});
