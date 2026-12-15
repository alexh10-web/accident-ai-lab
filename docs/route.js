/* Smart Route: адреса, пробки, двунаправленный поиск, автоматические признаки CatBoost. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const form=$('route-form'),submit=$('route-submit'),keyField=$('route-key');
let map, multi, apiPromise;
keyField.value=window.ACCIDENT_ROUTE_KEY||'';
if(!keyField.value)$('route-settings').open=true;
try{
  const theme=localStorage.getItem('accident-ai-appearance');
  const accent=localStorage.getItem('accident-ai-accent');
  if(['classic','liquid','minimal','aurora','mono'].includes(theme))document.body.classList.add(theme);
  if(['green','blue','purple','pink','orange','teal','graphite'].includes(accent))document.body.dataset.accent=accent;
}catch{}
function timeout(p,ms,message){
  return new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(Error(message)),ms);
    Promise.resolve(p).then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)});
  });
}
function loadMaps(key){
  if(window.ymaps&&apiPromise)return apiPromise;
  if(apiPromise)return apiPromise;
  if(!key){$('route-settings').open=true;return Promise.reject(Error('Укажите браузерный ключ Яндекс Карт в настройках.'))}
  const script=document.createElement('script');
  script.src='https://api-maps.yandex.ru/2.1/?lang=ru_RU&apikey='+encodeURIComponent(key);
  apiPromise=timeout(new Promise((resolve,reject)=>{
    script.onerror=()=>reject(Error('Не удалось загрузить Яндекс Карты.'));
    script.onload=()=>window.ymaps?ymaps.ready(resolve,reject):reject(Error('API карт не загрузился.'));
    document.head.append(script);
  }),25000,'Яндекс Карты не ответили. Проверьте ключ и подключение.').catch(e=>{script.remove();apiPromise=null;throw e});
  return apiPromise;
}
async function geocode(query){
  const res=await timeout(ymaps.geocode(query,{results:1}),18000,'Геокодер не ответил.');
  const obj=res.geoObjects.get(0);
  if(!obj)throw Error('Адрес не найден: '+query);
  return obj;
}
function prop(obj,key){const v=obj.properties.get(key)?.value;return typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null}
function formatTime(s){if(s==null)return '—';const m=Math.round(s/60);return m>=60?Math.floor(m/60)+' ч '+m%60+' мин':m+' мин'}
function formatKm(m){return m==null?'—':(m/1000).toLocaleString('ru-RU',{maximumFractionDigits:1})+' км'}
function getSegments(route){const arr=[];route.getPaths().each(p=>p.getSegments().each(s=>arr.push(s)));return arr}
function candidates(routes){
  const result=[];
  routes.each((r)=>{
    if(r.properties.get('blocked'))return;
    const base=prop(r,'duration'),traffic=prop(r,'durationInTraffic');
    if(base==null&&traffic==null)return;
    const segs=getSegments(r);
    const trafficWeights=segs.map(s=>prop(s,'durationInTraffic'));
    const baseWeights=segs.map(s=>prop(s,'duration'));
    const weights=trafficWeights.every(v=>v!=null)&&trafficWeights.some(v=>v>0)?trafficWeights:baseWeights;
    result.push({id:result.length,route:r,base,traffic,meters:prop(r,'distance'),segments:weights,segs});
  });
  return result;
}
function graphView(routes,search,chosen){
  const root=$('route-graph');root.replaceChildren();
  const f=new Set(search.forward),b=new Set(search.backward);
  for(const route of routes){
    const row=document.createElement('div');row.className='route-graph-row';
    const title=document.createElement('span');title.textContent='Вариант '+(route.id+1);row.append(title);
    const count=Math.max(1,route.segments.length);
    // На длинных маршрутах объединяем соседние состояния только для визуализации.
    const groups=Math.min(60,count+1);
    for(let i=0;i<groups;i++){
      const lo=Math.floor(i*(count+1)/groups),hi=Math.floor((i+1)*(count+1)/groups);
      const ids=[];for(let j=lo;j<hi;j++)ids.push(j===0?'A':j===count?'B':route.id+':'+j);
      const node=document.createElement('span');node.className='route-node';
      if(ids.some(x=>f.has(x)))node.classList.add('forward');
      if(ids.some(x=>b.has(x)))node.classList.add('backward');
      if(ids.includes(search.meeting))node.classList.add('meeting');
      if(route.id===chosen.id)node.classList.add('chosen');
      row.append(node);
    }
    root.append(row);
  }
  $('route-search-stats').textContent='От A: '+search.forward.length+' состояний · от B: '+search.backward.length+' · найдено: '+formatTime(search.distance)+'.';
}
function displayRoutes(all,eligible,chosen,search,trafficAvailable){
  $('route-results').hidden=false;
  $('route-title').textContent=trafficAvailable?'Самый быстрый из полученных вариантов':'Самый быстрый по базовому времени';
  $('route-time').textContent=formatTime(chosen.seconds);
  $('route-distance').textContent=formatKm(chosen.meters);
  $('route-delay').textContent=chosen.traffic!=null&&chosen.base!=null?formatTime(Math.max(0,chosen.traffic-chosen.base)):'—';
  $('route-traffic').textContent=(trafficAvailable?'Время с учётом пробок по данным Яндекс Карт.':'Данные о пробках недоступны; показана базовая оценка времени.')+
    (all.length>eligible.length?' Варианты без сопоставимых данных исключены.':'')+' Запрос: '+new Date().toLocaleTimeString('ru-RU')+'.';
  const root=$('route-alternatives');root.replaceChildren();
  for(const r of all){
    const row=document.createElement('div');row.className='route-option'+(r.id===chosen.id?' selected':'');
    const label=document.createElement('span');label.textContent='Вариант '+(r.id+1)+(r.id===chosen.id?' · выбран':'');
    const value=document.createElement('span');value.textContent=formatKm(r.meters)+' · '+(trafficAvailable&&r.traffic==null?'нет данных о пробках':formatTime(trafficAvailable?r.traffic:r.base));
    row.append(label,value);root.append(row);
  }
  graphView(eligible,search,chosen);
}
function haversine(a,b){
  const rad=Math.PI/180,dy=(b[0]-a[0])*rad,dx=(b[1]-a[1])*rad;
  const h=Math.sin(dy/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dx/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
function collectCoordinates(value,arr){
  if(!Array.isArray(value))return;
  if(value.length===2&&value.every(Number.isFinite)){arr.push(value);return}
  for(const x of value)collectCoordinates(x,arr);
}
function samplePoints(route,a,b){
  const coords=[];
  for(const seg of route.segs)collectCoordinates(seg.geometry?.getCoordinates?.(),coords);
  const points=[{label:'Начало',coords:a}];
  if(coords.length>=2){
    let total=0;const lengths=[];
    for(let i=1;i<coords.length;i++){const len=haversine(coords[i-1],coords[i]);lengths.push(len);total+=len}
    if(total>0){
      let sum=0;
      for(let i=0;i<lengths.length;i++){
        sum+=lengths[i];if(sum>=total/2){points.push({label:'Середина маршрута (ближайшая точка линии)',coords:coords[i+1]});break}
      }
    }
  }
  points.push({label:'Конец',coords:b});return points;
}
const normalize=v=>String(v??'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
function matchCategory(model,name,candidates){
  if(!model)return null;
  const wanted=new Set(candidates.filter(Boolean).map(normalize));
  const keys=Object.keys(model.categories[name]||{});
  const matches=keys.filter(k=>{
    let val=k;
    // В некоторых выгрузках одиночная категория хранится в строке-списке.
    const single=/^\s*\[\s*['"]([^'"]+)['"]\s*\]\s*$/.exec(k);
    if(single)val=single[1];
    return wanted.has(normalize(val));
  });
  return matches.length===1?matches[0]:null;
}
function weatherLabels(code){
  if(code===0)return ['Ясно','Ясная погода','Без осадков'];
  if(code===1||code===2)return ['Переменная облачность','Облачно'];
  if(code===3)return ['Пасмурно','Облачно'];
  if(code===45||code===48)return ['Туман'];
  if([51,53,55,56,57].includes(code))return ['Морось'];
  if([61,63,65,66,67,80,81,82].includes(code))return ['Дождь'];
  if([71,73,75,77,85,86].includes(code))return ['Снег','Снегопад'];
  if([95,96,99].includes(code))return ['Гроза'];
  return [];
}
async function weatherAt(coords){
  const url=new URL('https://api.open-meteo.com/v1/forecast');
  url.search=new URLSearchParams({latitude:String(coords[0]),longitude:String(coords[1]),current:'temperature_2m,weather_code,is_day',timezone:'auto'});
  const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Погода недоступна.');
  const data=await response.json();if(!data.current)throw Error('Нет текущей погоды.');
  return data.current;
}
async function sampleAI(point,model){
  const [geoResult,wResult]=await Promise.allSettled([geocode(point.coords),weatherAt(point.coords)]);
  const geo=geoResult.status==='fulfilled'?geoResult.value:null;
  const w=wResult.status==='fulfilled'?wResult.value:null;
  const admin=geo?.getAdministrativeAreas?.()||[],local=geo?.getLocalities?.()||[];
  const labels=w?weatherLabels(w.weather_code):[];
  const row={
    latitude:point.coords[0],longitude:point.coords[1],datetime:w?.time,
    region:matchCategory(model,'region',[...admin,...local]),
    county:matchCategory(model,'county',[...local,...admin]),
    weather:matchCategory(model,'weather',labels),
    light:matchCategory(model,'light',w?.is_day===1?['Светлое время суток','День']:w?.is_day===0?['Темное время суток','Ночь']:[]),
    road_conditions:null,nearby:null
  };
  const names={region:'Регион',county:'Район',weather:'Погода',light:'Освещение',road_conditions:'Дорожные условия',nearby:'Объекты поблизости'};
  const missing=Object.keys(names).filter(k=>row[k]==null).map(k=>names[k]);
  let probability=null;
  // Не оцениваем за пределами России или без надёжного сопоставления региона и погоды.
  if(model&&geo?.getCountryCode?.()==='RU'&&row.region&&row.weather&&row.datetime){
    const p=predictRussia(model,row);if(Number.isFinite(p)&&p>=0&&p<=1)probability=p;
  }
  const box=document.createElement('div');box.className='route-sample';
  function add(tag,content){const el=document.createElement(tag);el.textContent=content;box.append(el)}
  add('h3',point.label+' · '+(geo?.getAddressLine?.()||point.coords.map(x=>x.toFixed(4)).join(', ')));
  add('p',w?('Погода: '+(labels[0]||'код '+w.weather_code)+' · '+w.temperature_2m+' °C · '+(w.is_day===1?'день':w.is_day===0?'ночь':'освещение неизвестно')+' · '+w.time):'Погода недоступна.');
  if(probability!=null){add('strong',(probability*100).toFixed(2)+'%');add('p','Условная оценка смертельного исхода при ДТП; часть признаков неизвестна.')}
  else add('p','Оценка CatBoost недоступна: нет модели или не удалось надёжно сопоставить регион/погоду.');
  if(model)add('p','Не определены: '+(missing.join(', ')||'нет')+'.');
  return box;
}
async function showAI(points){
  $('route-ai').hidden=false;$('route-samples').replaceChildren();
  $('route-ai-status').textContent='Получаем текущую погоду и географические данные…';
  let model=null;
  try{
    const r=await fetch('./russia-model.json',{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error();
    const m=await r.json();if(m.format===1&&m.target==='fatal')model=m;
  }catch{}
  const results=await Promise.allSettled(points.map(p=>sampleAI(p,model)));
  for(const result of results){
    if(result.status==='fulfilled')$('route-samples').append(result.value);
    else{const p=document.createElement('p');p.textContent='Не удалось проанализировать одну из точек.';$('route-samples').append(p)}
  }
  $('route-ai-status').textContent=model?'Автоматические данные получены. Неизвестные признаки не подменяются вымышленными значениями.':'Файл российской модели не найден или несовместим. Маршрут и погода доступны без CatBoost.';
}
form.addEventListener('submit',async e=>{
  e.preventDefault();submit.disabled=true;
  $('route-results').hidden=true;$('route-ai').hidden=true;$('route-map-card').hidden=true;
  $('route-resolved').textContent='';$('route-status').textContent='Подключаем карты…';
  if(map&&multi){map.geoObjects.remove(multi);multi=null}
  try{
    await loadMaps(keyField.value.trim());
    $('route-status').textContent='Определяем адреса…';
    const [a,b]=await Promise.all([geocode($('route-from').value.trim()),geocode($('route-to').value.trim())]);
    if(a.getCountryCode()!=='RU'||b.getCountryCode()!=='RU')throw Error('Этот режим рассчитан на адреса в России.');
    const ac=a.geometry.getCoordinates(),bc=b.geometry.getCoordinates();
    if(haversine(ac,bc)<1)throw Error('Начальная и конечная точки совпадают.');
    $('route-resolved').textContent=a.getAddressLine()+' → '+b.getAddressLine();
    $('route-status').textContent='Запрашиваем автомобильные маршруты с учётом пробок…';
    const result=await timeout(ymaps.route([ac,bc],{multiRoute:true,routingMode:'auto',avoidTrafficJams:true,results:3}),30000,'Маршрутизатор не ответил.');
    const all=candidates(result.getRoutes());
    if(!all.length)throw Error('Нет доступных автомобильных маршрутов без известных перекрытий.');
    const trafficAvailable=all.some(r=>r.traffic!=null);
    const eligible=all.filter(r=>trafficAvailable?r.traffic!=null:r.base!=null).map(r=>({...r,seconds:trafficAvailable?r.traffic:r.base}));
    const search=bidirectionalDijkstra(buildCandidateGraph(eligible),'A','B');
    if(!search?.edges.length)throw Error('Не удалось найти путь.');
    const chosen=eligible.find(r=>r.id===search.edges[0].routeId);
    $('route-map-card').hidden=false;
    if(!map)map=new ymaps.Map('route-map',{center:ac,zoom:12,controls:['zoomControl','fullscreenControl']});
    else map.container.fitToViewport();
    multi=result;map.geoObjects.add(multi);
    multi.setActiveRoute(chosen.route);
    // Карта всегда показывает выбранный алгоритмом вариант, чтобы цифры и линия не расходились.
    multi.events.add('activeroutechange',()=>{if(multi===result&&result.getActiveRoute()!==chosen.route)result.setActiveRoute(chosen.route)});
    const bounds=multi.getBounds();if(bounds)map.setBounds(bounds,{checkZoomRange:true,zoomMargin:35});
    displayRoutes(all,eligible,chosen,search,trafficAvailable);
    $('route-status').textContent='Маршрут построен. Для обновления пробок повторите расчёт.';
    await showAI(samplePoints(chosen,ac,bc));
  }catch(err){
    $('route-status').textContent='Не удалось завершить расчёт: '+(err?.message||'Проверьте адреса, ключ и доступ к API.');
  }finally{submit.disabled=false}
});
})();
