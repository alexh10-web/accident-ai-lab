/* DOM/3D renderer for the isolated traffic engine. */
(function(){
  'use strict';
  const api=window.AccidentTraffic,crashes=window.AccidentCrash,$=id=>document.getElementById(id);
  const scene=$('scene'),layer=$('traffic-layer'),status=$('traffic-label'),pauseButton=$('traffic-pause');
  if(!api||!scene||!layer||!status||!pauseButton)return;
  const ids=['temp_c','precip_mm','visibility_km','wind_kmh','is_night','has_signal','has_junction','has_crossing','has_bump','has_amenity'];
  function conditions(){
    return Object.fromEntries(ids.map(id=>{const el=$(id);return [id,el.type==='checkbox'?el.checked:Number(el.value)]}));
  }
  const world=new api.TrafficWorld(conditions());
  const preview=new api.TrafficWorld({...conditions(),is_night:true,has_amenity:true,has_junction:true,has_signal:true,has_crossing:true,precip_mm:12,visibility_km:12});
  let previewing=false;
  const shown=()=>previewing?preview:world;
  const vehicles=new Map(),people=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const crashLayer=$('crash-layer');
  let paused=reduced.matches,lastTime=0,lastPaint=0,demo=null,nextScenario=0;
  const sceneStyle=$('scene-style');
  let realistic=null;
  try { realistic=window.AccidentRealistic?.create(scene)||null; }
  catch(e){ console.warn('Realistic WebGL unavailable:',e); }
  let preferred='realistic';
  try{preferred=localStorage.getItem('accident-ai-lab-scene-style')||'realistic'}catch{}
  function applySceneStyle(value,save=false){
    const active=!!realistic&&value==='realistic'&&realistic.setActive(true);
    if(!active)realistic?.setActive(false);
    for(const w of [world,preview])w.setViewMargin(active?(realistic.quality?.margin??580):0);
    if(sceneStyle){
      sceneStyle.value=active?'realistic':'classic';
      if(!realistic)sceneStyle.options[0].disabled=true;
    }
    if(save)try{localStorage.setItem('accident-ai-lab-scene-style',active?'realistic':'classic')}catch{}
    return active;
  }
  applySceneStyle(preferred);

  const carMarkup='<div class="traffic-glow"></div><div class="scene-car traffic-model"><div class="car-body"></div><div class="car-roof"></div><div class="car-glass windshield"></div><div class="car-glass rear-glass"></div><div class="car-window window-left"></div><div class="car-window window-right"></div><div class="car-side left"></div><div class="car-side right"></div><div class="car-end front"></div><div class="car-end rear"></div><i class="wheel w1"></i><i class="wheel w2"></i><i class="wheel w3"></i><i class="wheel w4"></i><div class="traffic-cargo"><i class="cargo-top"></i><i class="cargo-left"></i><i class="cargo-right"></i><i class="cargo-back"></i></div><div class="traffic-lightbar"><i></i><i></i></div><div class="traffic-ladder"></div><div class="traffic-livery"></div></div>';
  const pedestrianMarkup='<i class="person-shadow"></i><div class="person-figure"><i class="person-head"></i><i class="person-coat"></i><i class="person-arm left"></i><i class="person-arm right"></i><i class="person-leg left"></i><i class="person-leg right"></i></div><i class="person-umbrella"></i>';
  function createVehicle(car,parent){
    const el=document.createElement('div');el.className='traffic-vehicle vehicle-'+car.type;
    el.innerHTML=carMarkup;el.setAttribute('aria-hidden','true');
    el.style.setProperty('--paint',car.color);
    el.style.setProperty('--side',shade(car.color));
    el.style.setProperty('--vehicle-w',String(car.width/38));
    el.style.setProperty('--vehicle-l',String(car.length/76));
    parent.append(el);return el;
  }
  function vehicle(car){
    let el=vehicles.get(car.id);
    if(!el){el=createVehicle(car,layer);vehicles.set(car.id,el)}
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
    const world=shown();
    const central=world.cars.filter(c=>c.s>=-c.length/2&&c.s<=api.SIZE+c.length/2);
    if(!realistic?.active)for(const car of central)vehicle(car);
    prune(vehicles,new Set(realistic?.active?[]:central.map(c=>c.id)));
    const persons=realistic?.active?[]:world.pedestrianPoints();for(const p of persons)pedestrian(p);
    prune(people,new Set(persons.map(p=>p.id)));
    scene.dataset.trafficLight=world.light();
    const weather=world.profile.speed<.72?'Замедленный поток':'Движение';
    const pedestrianText=world.ped?.state==='walking'?' · Пешеходы переходят':world.ped?.state==='waiting'?' · Уступают пешеходам':'';
    const text=weather+' · '+world.cars.length+' '+pluralCars(world.cars.length)+pedestrianText;
    realistic?.render(world);
    const label=realistic?.building?'Строительство города · '+text:text;
    if(status.textContent!==label)status.textContent=label;
  }
  function makeEffect(){
    const node=className=>{const el=document.createElement('div');el.className=className;return el};
    const root=node('crash-effect'),shadow=node('crash-shadow'),glow=node('crash-ground-glow'),blast=node('crash-blast');
    const flame=node('crash-flame');flame.innerHTML='<i></i><i></i><i></i>';
    const smoke=Array.from({length:6},()=>node('crash-smoke'));
    const sparks=Array.from({length:14},()=>node('crash-spark'));
    root.append(shadow,glow,flame,blast,...smoke,...sparks);crashLayer.append(root);
    return {root,shadow,glow,flame,blast,smoke,sparks};
  }
  const pos=(x,y,z=0)=>'translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,'+z.toFixed(2)+'px)';
  function renderDemo(){
    if(!demo)return;
    const {scenario,actors,effects,staticMode}=demo;
    const state=crashes.sample(scenario,staticMode?scenario.impact+1.6:demo.elapsed);
    if(!realistic?.active)for(let i=0;i<actors.length;i++){
      const p=state.poses[i],el=actors[i],e=effects[i];
      el.style.transform=pos(p.x,p.y,p.z)+' rotateZ('+p.angle+'deg) rotateX('+p.pitch+'deg) rotateY('+p.roll+'deg)';
      el.classList.toggle('crash-wreck',(p.damage||0)>=.55);
      e.root.style.transform=pos(p.x,p.y);
      e.shadow.style.opacity=String(Math.max(.12,.48-p.z/190));
      e.shadow.style.transform='scale('+(1+p.z/110)+') rotateZ('+p.angle+'deg)';
      e.glow.style.opacity=String(state.fire*.8);
      e.flame.style.opacity=String(state.fire);
      e.blast.style.opacity=String(staticMode?0:state.burst*.95);
      e.blast.style.transform='translateZ(14px) rotateX(-90deg) scale('+(0.35+Math.max(0,state.after)*3.2)+')';
      e.smoke.forEach((smoke,j)=>{
        const u=state.after<0?0:staticMode ? .35+j*.10 : ((Math.max(0,state.after)+j*.34)%2.35)/2.35;
        smoke.style.opacity=String(state.smoke*(1-u)*.58);
        smoke.style.transform=pos((j%3-1)*7+15*u,(j%2?1:-1)*10*u,14+62*u)+' rotateX(-90deg) scale('+(0.5+u*1.6)+')';
      });
      e.sparks.forEach((spark,j)=>{
        const u=Math.max(0,state.after)/.7,angle=j*2*Math.PI/e.sparks.length;
        spark.style.opacity=String(!staticMode&&u<1?state.burst*(1-u):0);
        spark.style.transform=pos(Math.cos(angle)*u*55,Math.sin(angle)*u*55,9+25*Math.sin(Math.PI*Math.min(1,u)))+' rotateZ('+j*360/e.sparks.length+'deg)';
      });
    }
    if(!realistic?.active){
      const particles=mobileFallback&&state.particles.length>65?state.particles.filter((p,i)=>p.kind==='wheel'||p.kind==='panel'||i%2===0).slice(0,65):state.particles;
      for(let i=0;i<particles.length;i++){
        const p=particles[i];let el=demo.particleNodes[i];
        if(!el){el=document.createElement('i');el.className='crash-debris';crashLayer.append(el);demo.particleNodes[i]=el;}
        el.dataset.kind=p.kind;el.style.background=p.kind==='spark'?'#ffc763':p.kind==='glass'?'#aae0f2':p.kind==='wheel'?'#202629':p.kind==='smoke'?'#687079':p.kind==='dust'?'#a99883':p.color;
        el.style.width=p.size*2+'px';el.style.height=p.size*1.3+'px';el.style.transform=pos(p.x,p.y,p.z)+' rotateZ('+p.spin+'deg)';el.style.opacity=String(p.alpha);
      }
      for(let i=particles.length;i<demo.particleNodes.length;i++)demo.particleNodes[i].style.opacity='0';
    }
    const damage=Math.max(0,...state.poses.map(p=>p.damage||0));
    const label='ДТП '+(scenario.id+1)+'/6 · '+scenario.name+' · '+(state.after<0?'До столкновения':damage<.22?'Лёгкие повреждения':damage<.55?'Умеренные повреждения':'Сильные повреждения')+' · '+(staticMode?'Кадр': 'Замедление ×1,5');
    if(status.textContent!==label)status.textContent=label;
    realistic?.render(world,demo,state);
  }
  function finishDemo(completed=false){
    if(!demo)return;
    const current=demo;
    for(const node of [...current.actors,...current.effects.map(e=>e.root),...current.particleNodes])node.remove();
    demo=null;scene.classList.remove('traffic-demo','crash-static');
    if(current.wasPaused!==paused)setPaused(current.wasPaused);else render();
    current.resolve?.(completed);
  }
  function launchDemo({conditions:input=conditions(),score=50}={}){
    if(!crashes||!crashLayer)return Promise.resolve(true);
    finishDemo(false);
    const selected=crashes.selectScenario(input,score,nextScenario++);
    const scenario=crashes.createScenario(world.cars,input,Math.random,selected,score);
    return new Promise(resolve=>{
      demo={scenario,meshId:nextScenario,elapsed:0,staticMode:reduced.matches,wasPaused:paused,resolve,particleNodes:[],actors:scenario.actors.map(car=>createVehicle(car,crashLayer)),effects:scenario.actors.map(()=>makeEffect())};
      scene.classList.add('traffic-demo');scene.classList.toggle('crash-static',demo.staticMode);
      for(const el of demo.actors)el.classList.add('crash-actor');
      if(!demo.staticMode&&paused)setPaused(false);
      const rect=scene.getBoundingClientRect();
      if(rect.top<0||rect.bottom>window.innerHeight)scene.scrollIntoView({behavior:reduced.matches?'auto':'smooth',block:'center'});
      lastTime=0;renderDemo();
    });
  }
  window.AccidentTrafficDemo={play:launchDemo,cancel:()=>finishDemo(false),
    setPreview(value){previewing=!!value;lastTime=0;requestRedraw();},
    setDirector(value){
      realistic?.setDirector(value);
      if(!realistic?.active&&previewing&&value){
        const w=$('scene-world');w.style.setProperty('--angle',(-18+value.yaw)+'deg');w.style.setProperty('--orbit-tilt',(48-value.tilt*.65)+'deg');w.style.setProperty('--orbit-zoom',String(value.zoom));
      }
      if(!value&&camera){const q=camera.state,w=$('scene-world');w.style.setProperty('--angle',(-18+q.yaw)+'deg');w.style.setProperty('--orbit-tilt',Math.max(17,Math.min(70,48-q.tilt))+'deg');w.style.setProperty('--orbit-zoom',String(q.zoom));}
      if(!previewing||reduced.matches)requestRedraw();
    },
    setRisk(value){realistic?.setRisk(value);requestRedraw();}
  };
  function pluralCars(n){const k=n%10,m=n%100;return m>=11&&m<=14?'машин':k===1?'машина':k>=2&&k<=4?'машины':'машин'}
  function setPaused(value){
    paused=value;scene.classList.toggle('traffic-paused',paused);
    pauseButton.textContent=paused?'▶':'II';
    pauseButton.setAttribute('aria-pressed',String(paused));
    const label=paused?'Возобновить движение':'Приостановить движение';
    pauseButton.setAttribute('aria-label',label);pauseButton.title=label;
    lastTime=0;if(demo)renderDemo();else render();
  }
  for(const id of ids){const input=$(id);input.addEventListener(input.type==='checkbox'?'change':'input',()=>{finishDemo();world.setConditions(conditions());render()})}
  $('reset').addEventListener('click',()=>{finishDemo();world.setConditions(conditions());world.reset();render()});
  pauseButton.addEventListener('click',()=>setPaused(!paused));
  reduced.addEventListener?.('change',()=>{if(reduced.matches){if(demo){demo.staticMode=true;demo.elapsed=0;scene.classList.add('crash-static')}setPaused(true)}});
  const mobileFallback=matchMedia('(pointer: coarse)').matches||window.innerWidth<760;
  let sceneVisible=true;
  if(window.IntersectionObserver)new IntersectionObserver(es=>{
    sceneVisible=es[0].isIntersecting;
    if(sceneVisible)redraw();
  },{rootMargin:'80px'}).observe(scene);
  const frameInterval=()=>realistic?.active?(realistic.quality?.interval??16):(mobileFallback?33:16);
  function tick(t){
    requestAnimationFrame(tick);
    const dt=lastTime?(t-lastTime)/1000:0;lastTime=t;
    if(document.hidden||scene.getClientRects().length===0||(!sceneVisible&&!demo))return;
    if(demo){
      if(paused&&!demo.staticMode)return;
      // Physics frames are precomputed, so low rendering FPS must not extend playback.
      demo.elapsed+=dt/(demo.staticMode?1:demo.scenario.slow);
      if(demo.elapsed>=(demo.staticMode?1.4:demo.scenario.duration)){finishDemo(true);return}
      if(t-lastPaint>=frameInterval()){renderDemo();lastPaint=t}
      return;
    }
    if(paused&&!previewing){if(realistic?.building&&t-lastPaint>=frameInterval()){render();lastPaint=t}return;}
    const pace=realistic?.active?2.1:1;
    let elapsed=Math.min(dt,.05)*pace;while(elapsed>0){const step=Math.min(elapsed,.05);shown().step(step);elapsed-=step;}
    if(t-lastPaint>=frameInterval()){render();lastPaint=t}
  }
  const redraw=()=>demo?renderDemo():render();
  sceneStyle?.addEventListener('change',()=>{applySceneStyle(sceneStyle.value,true);redraw()});
  scene.addEventListener('realistic-unavailable',()=>{realistic=null;applySceneStyle('classic');redraw()});
  // While paused, orbit input and texture loading still repaint the current frame.
  let redrawPending=false;
  function requestRedraw(){
    if(redrawPending)return;redrawPending=true;
    requestAnimationFrame(()=>{redrawPending=false;redraw();});
  }
  const camera=window.AccidentCamera?.create(scene,$('scene-world'),{left:$('scene-left'),right:$('scene-right'),reset:$('scene-camera-reset')},value=>{
    realistic?.setCamera(value);
    // Running animation uses the next frame; paused scenes redraw on demand.
    if(paused)requestRedraw();
  });
  if(camera)realistic?.setCamera(camera.state);
  scene.addEventListener('realistic-textures-ready',requestRedraw);
  new ResizeObserver(redraw).observe(scene);
  setPaused(paused);
  render();requestAnimationFrame(tick);
})();



