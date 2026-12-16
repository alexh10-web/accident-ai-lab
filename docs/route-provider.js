/* Адаптеры открытых сервисов Nominatim / Valhalla. Без ключей и секретов. */
'use strict';

// Valhalla отдаёт encoded polyline с точностью 6 десятичных знаков.
function decodeValhallaShape(shape) {
  if(typeof shape!=='string'||!shape.length)throw Error('Нет геометрии маршрута.');
  const points=[];let i=0,lat=0,lon=0;
  function read(){
    let result=0,shift=0,c;
    do{
      if(i>=shape.length||shift>30)throw Error('Повреждённая геометрия маршрута.');
      c=shape.charCodeAt(i++)-63;
      if(c<0||c>63)throw Error('Повреждённая геометрия маршрута.');
      result+=(c&31)*2**shift;shift+=5;
    }while(c&32);
    return result%2===1?-(result+1)/2:result/2;
  }
  while(i<shape.length){
    lat+=read();lon+=read();
    if(Math.abs(lat)>90000000||Math.abs(lon)>180000000)throw Error('Некорректные координаты маршрута.');
    points.push([lat/1e6,lon/1e6]);
  }
  if(points.length<2)throw Error('Слишком короткая геометрия маршрута.');
  return points;
}

function nominatimPlace(data){
  const places=Array.isArray(data)?data:[data];
  for(const p of places){
    const a=p?.address;
    if(!a||String(a.country_code).toLowerCase()!=='ru'||
       p.lat==null||p.lon==null||String(p.lat).trim()===''||String(p.lon).trim()==='')continue;
    const lat=Number(p.lat),lon=Number(p.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
    const properties={...a,countrycode:'RU',state:a.state||a.region||a.city,
      city:a.city||a.town||a.village||a.municipality,
      county:a.county||a.state_district,district:a.city_district||a.district||a.suburb};
    return {coords:[lat,lon],properties,label:p.display_name||[lat,lon].join(', ')};
  }
  return null;
}

// Текстовые подсказки: не посылают ни одного запроса к геокодеру.
const normalizeAddress=value=>String(value??'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function addressSuggestions(query,entries,limit=7){
  const words=normalizeAddress(query).split(' ').filter(Boolean);
  if(!words.length)return [];
  const found=[],seen=new Set();
  for(const entry of entries){
    const label=typeof entry==='string'?entry:entry.label;
    const search=entry.normalized||normalizeAddress(label);
    if(!search||seen.has(search))continue;
    const tokens=search.split(' ');
    if(words.every(w=>tokens.some(token=>token.startsWith(w)))){
      found.push(label);seen.add(search);
      if(found.length>=limit)break;
    }
  }
  return found;
}
function photonSuggestions(data){
  const out=[],seen=new Set();
  for(const f of data?.features||[]){
    const g=f.properties||{},c=f.geometry?.coordinates;
    if(String(g.countrycode).toUpperCase()!=='RU'||f.geometry?.type!=='Point'||!Array.isArray(c)||c.length<2||!c.slice(0,2).every(Number.isFinite)||Math.abs(c[0])>180||Math.abs(c[1])>90)continue;
    const label=[g.name,[g.street,g.housenumber].filter(Boolean).join(' '),g.city,g.state].filter(Boolean);
    const text=[...new Set(label)].join(', ');
    if(!text||seen.has(text))continue;
    seen.add(text);out.push({label:text,place:{label:text,coords:[c[1],c[0]],properties:{...g,countrycode:'RU'}}});
  }
  return out.slice(0,7);
}

function valhallaRequest(a,b){
  return {
    locations:[{lat:a[0],lon:a[1]},{lat:b[0],lon:b[1]}],
    costing:'auto',
    costing_options:{auto:{speed_types:['freeflow','constrained']}},
    units:'kilometers',language:'ru-RU',format:'json',alternates:2
    // Не передаём date_time: для статического маршрута Valhalla использует
    // двунаправленный A* (кроме тривиальных путей); доступны альтернативы.
  };
}

function parseValhallaRoutes(data){
  const trips=[data?.trip,...(Array.isArray(data?.alternates)?data.alternates.map(a=>a?.trip):[])];
  const routes=[];
  for(const trip of trips){
    if(!trip||trip.status!==0||!Array.isArray(trip.legs)||!trip.legs.length)continue;
    const seconds=trip.summary?.time,km=trip.summary?.length;
    if(!Number.isFinite(seconds)||seconds<0||!Number.isFinite(km)||km<0||!['kilometers','miles'].includes(trip.units))continue;
    const coordinates=[],segments=[],maneuvers=[];
    try{
      for(const leg of trip.legs){
        const points=decodeValhallaShape(leg.shape);
        if(coordinates.length&&coordinates.at(-1).every((n,i)=>n===points[0][i]))points.shift();
        for(const point of points)coordinates.push(point);
        for(const m of leg.maneuvers||[]){
          segments.push(m.time);
          if(typeof m.instruction==='string')maneuvers.push(m.instruction);
        }
      }
    }catch{continue}
    routes.push({id:routes.length,seconds,meters:km*(trip.units==='miles'?1609.344:1000),segments,coordinates,maneuvers});
  }
  return routes;
}

function haversine(a,b){
  const rad=Math.PI/180,dy=(b[0]-a[0])*rad,dx=(b[1]-a[1])*rad;
  const h=Math.sin(dy/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dx/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}

function samplePoints(route,a,b){
  const points=[{label:'Начало',coords:a.coords,geo:a}];
  const coords=route.coordinates;
  const lengths=coords.slice(1).map((p,i)=>haversine(coords[i],p));
  const total=lengths.reduce((x,y)=>x+y,0);
  if(total>0){
    let sum=0;
    for(let i=0;i<lengths.length;i++){
      if(sum+lengths[i]>=total/2&&lengths[i]>0){
        const f=(total/2-sum)/lengths[i],start=coords[i],end=coords[i+1];
        // Интерполяция долготы по короткой дуге (в том числе у линии перемены дат).
        const dx=((end[1]-start[1]+540)%360)-180;
        const mid=[start[0]+(end[0]-start[0])*f,((start[1]+dx*f+540)%360)-180];
        points.push({label:'Середина маршрута',coords:mid});break;
      }
      sum+=lengths[i];
    }
  }
  points.push({label:'Конец',coords:b.coords,geo:b});return points;
}
if(typeof module!=='undefined')module.exports={decodeValhallaShape,nominatimPlace,normalizeAddress,addressSuggestions,photonSuggestions,valhallaRequest,parseValhallaRoutes,haversine,samplePoints};
