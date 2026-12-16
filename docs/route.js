/* Smart Route: Nominatim, Valhalla, двунаправленный поиск, автоматические признаки CatBoost. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const form=$('route-form'),submit=$('route-submit');
const config=window.ACCIDENT_ROUTE_CONFIG||{};
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const nominatimBase=config.nominatimBase||(local?'https://nominatim.openstreetmap.org':'');
const valhallaBase=config.valhallaBase||(local?'https://valhalla1.openstreetmap.de':'');
const tileUrl=config.tileUrl||(local?'https://tile.openstreetmap.org/{z}/{x}/{y}.png':'');
let map,routeLayer;
if(!nominatimBase||!valhallaBase){
  $('route-services').hidden=false;
  $('route-services').textContent='Настройте сервисы в route-config.js.';
}
try{
  const theme=localStorage.getItem('accident-ai-appearance');
  const accent=localStorage.getItem('accident-ai-accent');
  if(['classic','liquid','minimal','aurora','mono'].includes(theme))document.body.classList.add(theme);
  if(['green','blue','purple','pink','orange','teal','graphite'].includes(accent))document.body.dataset.accent=accent;
}catch{}
// Кэш только в памяти вкладки, без хранения истории адресов на устройстве.
const memo=new Map();
let lastNominatim=0,lastValhalla=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchJSON(url,options={},service='Сервис'){
  let response;
  try{response=await fetch(url,{...options,signal:AbortSignal.timeout(25000)})}
  catch{throw Error(service+' недоступен. Проверьте интернет, настройки сервиса и CORS.')}
  if(!response.ok)throw Error(service+': '+(response.status===429?'слишком много запросов, попробуйте позже.':'HTTP '+response.status+'.'));
  try{return await response.json()}catch{throw Error(service+' вернул некорректный ответ.')}
}
function endpoint(base,path){
  return new URL(base.replace(/\/+$/,'')+'/'+path,location.href);
}
async function nominatim(path,params){
  const url=endpoint(nominatimBase,path);
  url.search=new URLSearchParams({...params,format:'jsonv2',addressdetails:'1','accept-language':'ru'});
  const key=url.href,hit=memo.get(key);
  if(hit&&Date.now()-hit.time<3600000)return hit.data;
  await pause(Math.max(0,1200-(Date.now()-lastNominatim)));
  lastNominatim=Date.now();
  const data=await fetchJSON(url,{referrerPolicy:'origin'},'Nominatim');
  if(memo.size>=60)memo.delete(memo.keys().next().value);
  memo.set(key,{time:Date.now(),data});
  return data;
}
// Подсказки городов и ранее найденных адресов доступны без запросов к API.
const cities=('Москва|Санкт-Петербург|Новосибирск|Екатеринбург|Казань|Красноярск|Нижний Новгород|Челябинск|Уфа|Самара|Ростов-на-Дону|Краснодар|Омск|Воронеж|Пермь|Волгоград|Саратов|Тюмень|Тольятти|Ижевск|Барнаул|Ульяновск|Иркутск|Хабаровск|Ярославль|Владивосток|Махачкала|Томск|Оренбург|Кемерово|Рязань|Астрахань|Пенза|Липецк|Киров|Тула|Чебоксары|Калининград|Курск|Ставрополь|Сочи|Улан-Удэ|Тверь|Иваново|Брянск|Белгород|Сургут|Владимир|Архангельск|Калуга|Смоленск|Якутск|Вологда|Орёл|Саранск|Мурманск|Тамбов|Псков|Новороссийск|Химки|Балашиха|Подольск|Мытищи|Королёв|Люберцы|Одинцово|Коломна|Домодедово|Сергиев Посад|Щёлково|Раменское|Реутов|Долгопрудный|Пушкино|Красногорск|Великий Новгород|Петрозаводск|Сыктывкар|Йошкар-Ола|Грозный|Нальчик|Владикавказ|Чита|Благовещенск|Южно-Сахалинск|Магадан|Петропавловск-Камчатский').split('|');
const recent=[];
let offlineEntries=[],indexPromise;
const selectedPoints=new Map(),fields=new Map();
let busy=false,locating=false;
function refreshBusy(){
  submit.disabled=busy||locating;
  for(const field of fields.values()){field.locate.disabled=busy||locating;field.input.disabled=busy||locating}
}
function loadAddressIndex(){
  // Файл создаётся пользователем из своего датасета; не включён в публичную сборку.
  if(!local||!config.addressIndex)return Promise.resolve();
  if(!indexPromise)indexPromise=fetch(config.addressIndex).then(async r=>{
    if(!r.ok)return;
    const entries=await r.json();
    if(Array.isArray(entries))offlineEntries=entries.filter(x=>typeof x==='string').map(label=>({label,normalized:normalizeAddress(label)}));
  }).catch(()=>{});
  return indexPromise;
}
function rememberAddress(label){
  if(typeof label!=='string'||!label.trim())return;
  const i=recent.indexOf(label);if(i>=0)recent.splice(i,1);
  recent.unshift(label);if(recent.length>60)recent.pop();
}
function localOptions(query){
  const first=addressSuggestions(query,[...recent,...cities]);
  const extra=first.length<7?addressSuggestions(query,offlineEntries,7):[];
  return [...new Set([...first,...extra])].slice(0,7).map(label=>({label}));
}
function configuredAutocomplete(){
  if(!config.autocompleteBase)return null;
  try{
    const url=new URL(config.autocompleteBase,location.href);
    // Публичные сервисы не используются как автоматические подсказчики.
    if(!['http:','https:'].includes(url.protocol)||['photon.komoot.io','nominatim.openstreetmap.org'].includes(url.hostname.toLowerCase()))return null;
    return url.href;
  }catch{return null}
}
const autocompleteBase=configuredAutocomplete();
function createField(name){
  const input=$('route-'+name),list=$('route-'+name+'-suggestions'),locate=$('route-locate-'+name);
  const field={input,list,locate,options:[],active:-1,version:0,timer:null,focused:false};
  fields.set(name,field);
  function close(){
    field.version++;clearTimeout(field.timer);field.active=-1;field.options=[];list.hidden=true;
    input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
  }
  field.close=close;
  function highlight(i){
    field.active=i;
    field.options.forEach((_,n)=>list.children[n].setAttribute('aria-selected',String(n===i)));
    if(i>=0)input.setAttribute('aria-activedescendant',list.children[i].id);
    else input.removeAttribute('aria-activedescendant');
  }
  function choose(i){
    const option=field.options[i];if(!option)return;
    input.value=option.label;
    selectedPoints.delete(name);
    if(option.place)selectedPoints.set(name,{value:input.value,place:option.place});
    locate.setAttribute('aria-pressed','false');
    input.focus();close();
  }
  function render(options){
    field.options=options.slice(0,7);field.active=-1;list.replaceChildren();
    input.removeAttribute('aria-activedescendant');
    field.options.forEach((option,i)=>{
      const item=document.createElement('button');item.type='button';item.tabIndex=-1;
      item.className='route-suggestion';item.id='route-'+name+'-option-'+i;
      item.setAttribute('role','option');item.setAttribute('aria-selected','false');
      item.textContent=option.label;
      item.addEventListener('pointerdown',e=>e.preventDefault());
      item.addEventListener('click',()=>choose(i));list.append(item);
    });
    list.hidden=!field.options.length;input.setAttribute('aria-expanded',String(!list.hidden));
  }
  function update(){
    clearTimeout(field.timer);
    const query=input.value.trim(),version=++field.version;
    if(!query||selectedPoints.get(name)?.value===query){close();return}
    const current=()=>field.focused&&version===field.version&&input.value.trim()===query&&!busy&&!locating;
    render(localOptions(query));
    if(query.length>=2)loadAddressIndex().then(()=>{if(current())render(localOptions(query))});
    if(!autocompleteBase||query.length<3)return;
    // Только оператором настроенный сервис, с задержкой и защитой от устаревших ответов.
    field.timer=setTimeout(async()=>{
      if(!current())return;
      try{
        const url=endpoint(autocompleteBase,'api');url.search=new URLSearchParams({q:query+', Россия',limit:'7',lang:'ru'});
        const data=await fetchJSON(url,{},'Photon');
        if(!current())return;
        const remote=photonSuggestions(data),seen=new Set(remote.map(x=>normalizeAddress(x.label)));
        render([...remote,...localOptions(query).filter(x=>!seen.has(normalizeAddress(x.label)))]);
      }catch{} // Локальные подсказки остаются при ошибке сети.
    },450);
  }
  input.addEventListener('focus',()=>{field.focused=true;update()});
  input.addEventListener('blur',()=>{field.focused=false;close()});
  input.addEventListener('input',()=>{
    selectedPoints.delete(name);locate.setAttribute('aria-pressed','false');update();
  });
  input.addEventListener('keydown',e=>{
    if(e.key==='Escape'){close();return}
    if(list.hidden||!field.options.length)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      highlight(e.key==='ArrowDown'?(field.active+1)%field.options.length:field.active<=0?field.options.length-1:field.active-1);
    }else if(e.key==='Enter'&&field.active>=0){e.preventDefault();choose(field.active)}
  });
  locate.setAttribute('aria-pressed','false');
  locate.addEventListener('click',()=>{
    if(busy||locating)return;
    if(!navigator.geolocation){$('route-status').textContent='Геолокация недоступна в этом браузере.';return}
    close();locating=true;refreshBusy();$('route-status').textContent='Определяем местоположение…';
    navigator.geolocation.getCurrentPosition(position=>{
      const lat=position.coords.latitude,lon=position.coords.longitude;
      if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){
        locating=false;refreshBusy();$('route-status').textContent='Некорректные координаты.';return;
      }
      input.value='Моё местоположение';
      // GPS передаёт точку напрямую Valhalla. Не отправляем личную геопозицию Nominatim.
      selectedPoints.set(name,{value:input.value,place:{coords:[lat,lon],label:'Моё местоположение',properties:{}}});
      locate.setAttribute('aria-pressed','true');locating=false;refreshBusy();
      $('route-status').textContent='Местоположение выбрано.';
    },error=>{
      locating=false;refreshBusy();
      $('route-status').textContent=error.code===1?'Разрешите геолокацию в браузере или введите адрес.':'Не удалось определить местоположение. Введите адрес.';
    },{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
  });
}
createField('from');createField('to');
async function resolveField(name,query){
  const chosen=selectedPoints.get(name);
  if(chosen?.value===query)return chosen.place;
  return geocode(query);
}
async function geocode(query){
  const place=nominatimPlace(await nominatim('search',{q:query,countrycodes:'ru',limit:'5'}));
  if(!place)throw Error('Не найден адрес в России: '+query+'. Уточните город, улицу и номер дома.');
  rememberAddress(place.label);rememberAddress(query);
  return place;
}
async function reverseGeocode(coords){
  return nominatimPlace(await nominatim('reverse',{lat:String(coords[0]),lon:String(coords[1])}));
}
async function getRoutes(a,b){
  const url=endpoint(valhallaBase,'route');
  url.search=new URLSearchParams({json:JSON.stringify(valhallaRequest(a,b))});
  const key=url.href,hit=memo.get(key);
  if(hit&&Date.now()-hit.time<600000)return hit.data;
  await pause(Math.max(0,1200-(Date.now()-lastValhalla)));
  lastValhalla=Date.now();
  const data=await fetchJSON(url,{headers:{'X-Client-Id':config.clientId||'accident-ai-lab'}},'Valhalla');
  const routes=parseValhallaRoutes(data);
  if(!routes.length)throw Error('Valhalla не вернул доступный автомобильный маршрут.');
  if(memo.size>=60)memo.delete(memo.keys().next().value);
  memo.set(key,{time:Date.now(),data:routes});
  return routes;
}
function formatTime(s){if(s==null)return '—';const m=Math.round(s/60);return m>=60?Math.floor(m/60)+' ч '+m%60+' мин':m+' мин'}
function formatKm(m){return m==null?'—':(m/1000).toLocaleString('ru-RU',{maximumFractionDigits:1})+' км'}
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
function displayRoutes(all,chosen,search){
  $('route-results').hidden=false;
  $('route-title').textContent=all.length>1?'Самый быстрый из полученных вариантов':'Автомобильный маршрут';
  $('route-time').textContent=formatTime(chosen.seconds);
  $('route-distance').textContent=formatKm(chosen.meters);
  $('route-delay').textContent='Нет данных';
  $('route-traffic').textContent='Время приблизительное, без учёта онлайн-пробок.';
  const root=$('route-alternatives');root.replaceChildren();
  for(const r of all){
    const row=document.createElement('div');row.className='route-option'+(r.id===chosen.id?' selected':'');
    const label=document.createElement('span');label.textContent='Вариант '+(r.id+1)+(r.id===chosen.id?' · выбран':'');
    const value=document.createElement('span');value.textContent=formatKm(r.meters)+' · '+formatTime(r.seconds);
    row.append(label,value);root.append(row);
  }
  graphView(all,search,chosen);
  const list=$('route-maneuvers');list.replaceChildren();
  for(const instruction of chosen.maneuvers){
    const li=document.createElement('li');li.textContent=instruction;list.append(li);
  }
  $('route-directions').hidden=!chosen.maneuvers.length;
  $('route-directions').open=false;
}
function drawMap(all,chosen,a,b){
  if(!window.L)throw Error('Не удалось загрузить Leaflet.');
  $('route-map-card').hidden=false;
  const status=$('route-map-status');status.textContent='';
  if(!map){
    map=L.map('route-map',{scrollWheelZoom:false,attributionControl:true});
    map.attributionControl.setPrefix(false);
    if(tileUrl){
      L.tileLayer(tileUrl,{maxZoom:19,attribution:config.tileAttribution||'&copy; OpenStreetMap contributors'}).on('tileerror',()=>{
        status.textContent='Некоторые тайлы карты недоступны. Линия маршрута сохранена.';
      }).addTo(map);
    }else status.textContent='Подложка не настроена владельцем. Показана линия маршрута.';
  }
  if(routeLayer)routeLayer.remove();
  routeLayer=L.layerGroup().addTo(map);
  for(const route of all.filter(r=>r!==chosen)){
    L.polyline(route.coordinates,{color:'#8793a1',weight:5,opacity:.65}).addTo(routeLayer);
  }
  const line=L.polyline(chosen.coordinates,{color:'#159d63',weight:6,opacity:.95}).addTo(routeLayer);
  for(const [p,letter] of [[a,'A'],[b,'B']]){
    const icon=L.divIcon({className:'route-map-marker'+(letter==='B'?' end':''),html:letter,iconSize:[30,30],iconAnchor:[15,15]});
    const label=document.createElement('span');label.textContent=p.label;
    L.marker(p.coords,{icon,alt:letter,title:letter}).bindPopup(label).addTo(routeLayer);
  }
  map.invalidateSize();map.fitBounds(line.getBounds().extend(a.coords).extend(b.coords),{padding:[35,35],maxZoom:17});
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
  const [geoResult,wResult]=await Promise.allSettled([point.geo||reverseGeocode(point.coords),weatherAt(point.coords)]);
  const geo=geoResult.status==='fulfilled'?geoResult.value:null;
  const w=wResult.status==='fulfilled'?wResult.value:null;
  const g=geo?.properties||{};
  const labels=w?weatherLabels(w.weather_code):[];
  const row={
    latitude:point.coords[0],longitude:point.coords[1],datetime:w?.time,
    region:matchCategory(model,'region',[g.state,g.city]),
    county:matchCategory(model,'county',[g.county,g.district,g.city]),
    weather:matchCategory(model,'weather',labels),
    light:matchCategory(model,'light',w?.is_day===1?['Светлое время суток','День']:w?.is_day===0?['Темное время суток','Ночь']:[]),
    road_conditions:null,nearby:null
  };
  const names={region:'Регион',county:'Район',weather:'Погода',light:'Освещение',road_conditions:'Дорожные условия',nearby:'Объекты поблизости'};
  const missing=Object.keys(names).filter(k=>row[k]==null).map(k=>names[k]);
  let probability=null;
  // Не оцениваем за пределами России или без надёжного сопоставления региона и погоды.
  if(model&&String(g.countrycode).toUpperCase()==='RU'&&row.region&&row.weather&&row.datetime){
    try{const p=predictRussia(model,row);if(Number.isFinite(p)&&p>=0&&p<=1)probability=p;}catch{}
  }
  const box=document.createElement('div');box.className='route-sample';
  function add(tag,content){const el=document.createElement(tag);el.textContent=content;box.append(el)}
  add('h3',point.label+' · '+(geo?.label||point.coords.map(x=>x.toFixed(4)).join(', ')));
  add('p',w?('Погода: '+(labels[0]||'код '+w.weather_code)+' · '+w.temperature_2m+' °C · '+(w.is_day===1?'день':w.is_day===0?'ночь':'освещение неизвестно')+' · '+w.time):'Погода недоступна.');
  if(probability!=null){add('strong',(probability*100).toFixed(2)+'%');add('p','Смертельный исход при ДТП (условная оценка).')}
  else add('p','CatBoost: недостаточно данных.');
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
    const m=await r.json();if(m.format===1&&m.target==='fatal'&&m.categories&&Array.isArray(m.trees))model=m;
  }catch{}
  const results=await Promise.allSettled(points.map(p=>sampleAI(p,model)));
  for(const result of results){
    if(result.status==='fulfilled')$('route-samples').append(result.value);
    else{const p=document.createElement('p');p.textContent='Не удалось проанализировать одну из точек.';$('route-samples').append(p)}
  }
  $('route-ai-status').textContent=model?'Данные получены.':'Файл российской модели не найден. Показана погода.';
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||locating)return;busy=true;refreshBusy();for(const field of fields.values())field.close();
  $('route-results').hidden=true;$('route-ai').hidden=true;$('route-map-card').hidden=true;
  $('route-resolved').textContent='';$('route-status').textContent='Определяем адреса через Nominatim…';
  try{
    if(!nominatimBase||!valhallaBase)throw Error('Сервисы не настроены. Откройте http://localhost:8000/route.html.');
    const from=$('route-from').value.trim(),to=$('route-to').value.trim();
    if(!from||!to)throw Error('Введите оба адреса.');
    // Последовательно: не создаём параллельные запросы к публичному геокодеру.
    const a=await resolveField('from',from),b=await resolveField('to',to);
    if(haversine(a.coords,b.coords)<1)throw Error('Начальная и конечная точки совпадают.');
    $('route-resolved').textContent=a.label+' → '+b.label;
    $('route-status').textContent='Valhalla ищет автомобильный маршрут…';
    const routes=await getRoutes(a.coords,b.coords);
    const search=bidirectionalDijkstra(buildCandidateGraph(routes),'A','B');
    if(!search?.edges.length)throw Error('Не удалось найти путь.');
    const chosen=routes.find(r=>r.id===search.edges[0].routeId);
    displayRoutes(routes,chosen,search);
    let mapNote='';
    try{drawMap(routes,chosen,a,b)}catch{ $('route-map-card').hidden=true;mapNote=' Карта не загрузилась; маршрут и манёвры доступны ниже.' }
    $('route-status').textContent='Маршрут построен. Проверьте найденные адреса.'+mapNote;
    await showAI(samplePoints(chosen,a,b));
  }catch(err){
    $('route-status').textContent='Не удалось завершить расчёт: '+(err?.message||'Проверьте адреса и доступ к сервисам.');
  }finally{busy=false;refreshBusy()}
});
})();
