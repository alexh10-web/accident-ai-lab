/* Accident AI Russia — вычисления в браузере, без Python-сервера. */
'use strict';
function predictRussia(m, row) {
  const x = new Float32Array(m.width);
  for (const [name, map] of Object.entries(m.categories)) {
    const value = row[name] == null ? 'Неизвестно' : String(row[name]);
    if (Object.prototype.hasOwnProperty.call(map, value)) x[map[value]] = 1;
  }
  // Дата — местное время места ДТП, без преобразования часового пояса.
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(row.datetime);
  if (!parts) throw Error('Укажите дату и время.');
  const [,y,mo,d,h] = parts.map(Number);
  const weekday = (new Date(Date.UTC(y,mo-1,d)).getUTCDay()+6)%7;
  const nums = [row.longitude,row.latitude,Math.sin(2*Math.PI*h/24),
    Math.cos(2*Math.PI*h/24),weekday,Math.sin(2*Math.PI*(mo-1)/12),
    Math.cos(2*Math.PI*(mo-1)/12)];
  nums.forEach((v,i)=>{x[m.numeric_start+i] = v == null || v === '' || !Number.isFinite(Number(v)) ? m.medians[i] : Number(v)});
  let raw=0;
  for (const tree of m.trees) {
    let leaf=0;
    tree.splits.forEach(([index,border],i)=>{if(x[index]>border) leaf|=1<<i});
    raw+=tree.leaves[leaf];
  }
  raw=raw*m.scale+m.bias;
  const sigmoid=z=>z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));
  const p=Math.max(1e-6,Math.min(1-1e-6,sigmoid(raw)));
  return sigmoid(m.calibration[0]*Math.log(p/(1-p))+m.calibration[1]);
}
if(typeof module!=='undefined') module.exports=predictRussia;
if(typeof document!=='undefined' && document.getElementById('scene')) {
  const main=document.querySelector('main');
  const intro=main.querySelector('.intro');
  const us=[...main.children].filter(e=>e.matches('.lab-tools,.scene-card,.grid,.actions,.result,.analytics-card'));
  const nav=document.createElement('section');
  nav.className='card ru-nav';
  nav.innerHTML='<span class="eyebrow">ВЫБОР МОДЕЛИ</span><div class="ru-tabs" role="group" aria-label="Модель"><button id="mode-us" aria-pressed="true">США · XGBoost</button><button id="mode-ru" aria-pressed="false">Россия · CatBoost</button></div>';
  intro.after(nav);
  const panel=document.createElement('section');
  panel.className='card ru-panel';
  panel.hidden=true;
  panel.innerHTML=`<span class="eyebrow">ACCIDENT AI RUSSIA</span><h2>Оценка смертельного исхода при ДТП</h2>
  <p>Калиброванная оценка вероятности наличия погибших при условии, что зарегистрированное ДТП произошло. Не прогноз возникновения аварии.</p>
  <p id="ru-load" role="status">Модель не загружена.</p>
  <form id="ru-form"><div class="ru-fields" id="ru-categories"></div><div class="ru-fields">
  <label>Широта<input name="latitude" type="number" step="any" min="-90" max="90" required placeholder="55.75"></label>
  <label>Долгота<input name="longitude" type="number" step="any" min="-180" max="180" required placeholder="37.62"></label>
  <label>Местные дата и время<input name="datetime" type="datetime-local" required></label></div>
  <p>Выбирайте значения из обучающей базы; район и координаты должны соответствовать региону. Редкие значения объединены при обучении. «Неизвестно» — только если данных нет.</p>
  <button id="ru-calculate" type="submit" disabled>✦ Рассчитать вероятность</button></form>
  <div class="ru-result" aria-live="polite"><span class="eyebrow">РЕЗУЛЬТАТ</span><strong id="ru-score">—</strong><p id="ru-detail">Заполните параметры.</p><div class="track"><div id="ru-bar"></div></div></div>
  <p id="ru-metrics"></p><p>Экспериментальная модель. Не использовать для решений о безопасности движения.</p>`;
  nav.after(panel);
  const get=id=>document.getElementById(id);
  const form=get('ru-form'), button=get('ru-calculate');
  let model, pending;
  const names={region:'Регион',county:'Район',light:'Освещение',weather:'Погода',road_conditions:'Дорожные условия',nearby:'Объекты поблизости'};
  function clear(){get('ru-score').textContent='—';get('ru-bar').style.width='0%';get('ru-detail').textContent='Заполните параметры.'}
  function load(){
    if(model||pending)return;
    get('ru-load').textContent='Загрузка российской модели…';
    pending=fetch('./russia-model.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Файл российской модели не установлен. Выполните экспорт по инструкции в README.');return r.json()}).then(m=>{
      if(m.format!==1||m.target!=='fatal')throw Error('Несовместимый формат российской модели.');
      model=m;
      for(const [name,label] of Object.entries(names)){
        const field=document.createElement('label');field.textContent=label;
        const select=document.createElement('select');select.name=name;select.required=true;
        const placeholder=new Option('Выберите значение','',true,true);placeholder.disabled=true;select.add(placeholder);
        const values=[...new Set(['Неизвестно',...m.options[name]])];
        for(const v of values)select.add(new Option(m.rare_examples?.[name]===v?'Редкая категория (общая группа)':v,v));
        field.append(select);get('ru-categories').append(field);
      }
      get('ru-load').textContent='Модель готова · '+m.winner;
      const t=m.metrics?.test;
      if(t)get('ru-metrics').textContent='Независимый тест '+m.metrics.test_year+': ROC-AUC '+(t.ROC_AUC*100).toFixed(2)+'%, AP '+(t.AP*100).toFixed(2)+'%, F1 '+(t.F1*100).toFixed(2)+'%.';
      button.disabled=false;
    }).catch(e=>{get('ru-load').textContent=e.message;pending=null});
  }
  function mode(ru){
    panel.hidden=!ru;us.forEach(e=>e.classList.toggle('ru-hidden',ru));
    get('mode-us').setAttribute('aria-pressed',String(!ru));
    get('mode-ru').setAttribute('aria-pressed',String(ru));
    main.querySelector('.brand small').textContent=ru?'WEB / CATBOOST · RUSSIA':'WEB / XGBOOST';
    if(ru)load();
  }
  get('mode-us').onclick=()=>mode(false);get('mode-ru').onclick=()=>mode(true);
  form.addEventListener('input',clear);
  form.addEventListener('submit',e=>{
    e.preventDefault();if(!model)return;
    try{
      const row=Object.fromEntries(new FormData(form));
      const p=predictRussia(model,row);
      if(!Number.isFinite(p))throw Error('Некорректный результат модели.');
      get('ru-score').textContent=(p*100).toFixed(2)+'%';
      get('ru-bar').style.width=(p*100)+'%';
      get('ru-detail').textContent=(p>=model.threshold?'Выше':'Ниже')+' порога классификации ('+(model.threshold*100).toFixed(2)+'%). Это не граница безопасного движения.';
    }catch(err){clear();get('ru-detail').textContent=err.message}
  });
}
