/* DOM/3D renderer for the isolated traffic engine. */
(function(){
  'use strict';
  const api=window.AccidentTraffic,$=id=>document.getElementById(id);
  const scene=$('scene'),layer=$('traffic-layer'),status=$('traffic-label'),pauseButton=$('traffic-pause');
  if(!api||!scene||!layer||!status||!pauseButton)return;
  const ids=['temp_c','precip_mm','visibility_km','wind_kmh','is_night','has_signal','has_junction','has_crossing','has_bump','has_amenity'];
  function conditions(){
    return Object.fromEntries(ids.map(id=>{const el=$(id);return [id,el.type==='checkbox'?el.checked:Number(el.value)]}));
  }
  const world=new api.TrafficWorld(conditions());
  const vehicles=new Map(),people=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches,lastTime=0,lastPaint=0;
  const carMarkup='<div class="traffic-glow"></div><div class="scene-car traffic-model"><div class="car-body"></div><div class="car-roof"></div><div class="car-glass windshield"></div><div class="car-glass rear-glass"></div><div class="car-window window-left"></div><div class="car-window window-right"></div><div class="car-side left"></div><div class="car-side right"></div><div class="car-end front"></div><div class="car-end rear"></div><i class="wheel w1"></i><i class="wheel w2"></i><i class="wheel w3"></i><i class="wheel w4"></i><div class="traffic-cargo"><i class="cargo-top"></i><i class="cargo-left"></i><i class="cargo-right"></i><i class="cargo-back"></i></div><div class="traffic-lightbar"><i></i><i></i></div><div class="traffic-ladder"></div><div class="traffic-livery"></div></div>';
  const pedestrianMarkup='<i class="person-shadow"></i><div class="person-figure"><i class="person-head"></i><i class="person-coat"></i><i class="person-arm left"></i><i class="person-arm right"></i><i class="person-leg left"></i><i class="person-leg right"></i></div><i class="person-umbrella"></i>';
  function vehicle(car){
    let el=vehicles.get(car.id);
    if(!el){
      el=document.createElement('div');el.className='traffic-vehicle vehicle-'+car.type;
      el.innerHTML=carMarkup;el.setAttribute('aria-hidden','true');
      el.style.setProperty('--paint',car.color);
      el.style.setProperty('--side',shade(car.color));
      el.style.setProperty('--vehicle-w',String(car.width/38));
      el.style.setProperty('--vehicle-l',String(car.length/76));
      layer.append(el);vehicles.set(car.id,el);
    }
    const p=api.pointOf(car);
    el.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,0) rotateZ('+p.angle+'deg)';
    el.classList.toggle('braking',car.braking);
    // Fade while entering/leaving the model edge instead of driving off the floating board.
    const fade=Math.min(1,Math.max(0,(car.s-car.length/2)/16),Math.max(0,(api.SIZE+car.length/2-car.s)/car.length));
    el.style.opacity=String(fade);
  }
  function shade(hex){
    const value=Number.parseInt(hex.slice(1),16);
    return '#'+[16,8,0].map(shift=>Math.round(((value>>shift)&255)*.73).toString(16).padStart(2,'0')).join('');
  }
  function pedestrian(p){
    let el=people.get(p.id);
    if(!el){
      el=document.createElement('div');el.className='traffic-pedestrian';el.innerHTML=pedestrianMarkup;
      el.style.setProperty('--coat',p.color);el.setAttribute('aria-hidden','true');
      layer.append(el);people.set(p.id,el);
    }
    el.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,1px) rotateZ('+p.angle+'deg)';
    el.classList.toggle('walking',p.walking);el.classList.toggle('umbrella',p.umbrella);
  }
  function prune(map,ids){
    for(const [id,el] of map)if(!ids.has(id)){el.remove();map.delete(id)}
  }
  function render(){
    for(const car of world.cars)vehicle(car);
    prune(vehicles,new Set(world.cars.map(c=>c.id)));
    const persons=world.pedestrianPoints();for(const p of persons)pedestrian(p);
    prune(people,new Set(persons.map(p=>p.id)));
    scene.dataset.trafficLight=world.light();
    const weather=world.profile.speed<.72?'Замедленный поток':'Движение';
    const pedestrianText=world.ped?.state==='walking'?' · Пешеходы переходят':world.ped?.state==='waiting'?' · Уступают пешеходам':'';
    const text=weather+' · '+world.cars.length+' '+pluralCars(world.cars.length)+pedestrianText;
    if(status.textContent!==text)status.textContent=text;
  }
  function pluralCars(n){const k=n%10,m=n%100;return m>=11&&m<=14?'машин':k===1?'машина':k>=2&&k<=4?'машины':'машин'}
  function setPaused(value){
    paused=value;scene.classList.toggle('traffic-paused',paused);
    pauseButton.textContent=paused?'▶':'Ⅱ';
    pauseButton.setAttribute('aria-pressed',String(paused));
    const label=paused?'Возобновить движение':'Приостановить движение';
    pauseButton.setAttribute('aria-label',label);pauseButton.title=label;
    lastTime=0;render();
  }
  for(const id of ids){const input=$(id);input.addEventListener(input.type==='checkbox'?'change':'input',()=>{world.setConditions(conditions());render()})}
  $('reset').addEventListener('click',()=>{world.setConditions(conditions());world.reset();render()});
  pauseButton.addEventListener('click',()=>setPaused(!paused));
  reduced.addEventListener?.('change',()=>{if(reduced.matches)setPaused(true)});
  function tick(t){
    requestAnimationFrame(tick);
    const dt=lastTime?(t-lastTime)/1000:0;lastTime=t;
    if(paused||document.hidden||scene.getClientRects().length===0)return;
    world.step(Math.min(dt,.05));
    if(t-lastPaint>=16){render();lastPaint=t}
  }
  setPaused(paused);
  render();requestAnimationFrame(tick);
})();
