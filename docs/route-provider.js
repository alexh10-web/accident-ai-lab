/* Адаптеры открытых сервисов Photon / Valhalla. Без ключей и секретов. */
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

function photonPlace(data){
  const features=Array.isArray(data?.features)?data.features:[];
  for(const f of features){
    const c=f?.geometry?.coordinates,p=f?.properties;
    if(f?.geometry?.type!=='Point'||!Array.isArray(c)||c.length<2||!p||
       !c.slice(0,2).every(Number.isFinite)||Math.abs(c[0])>180||Math.abs(c[1])>90||
       String(p.countrycode).toUpperCase()!=='RU')continue;
    const street=[p.street,p.housenumber].filter(Boolean).join(', ');
    const label=[p.name,street,p.district,p.city,p.county,p.state,p.country].filter(Boolean);
    return {coords:[c[1],c[0]],properties:p,label:[...new Set(label)].join(', ')||[c[1],c[0]].join(', ')};
  }
  return null;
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
if(typeof module!=='undefined')module.exports={decodeValhallaShape,photonPlace,valhallaRequest,parseValhallaRoutes,haversine,samplePoints};
