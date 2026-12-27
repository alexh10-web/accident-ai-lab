/* One live diorama, two modes. Intro uses a separate preview world; it never
   changes the selected XGBoost inputs. No external runtime or tracking. */
(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.AccidentCinema=api;api.mount();}
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
  const shots=[
    {yaw:-45,tilt:-19,zoom:1.04,x:-35,z:-140},
    {yaw:-10,tilt:-26,zoom:1.45,x:-15,z:-88},
    {yaw:33,tilt:-10,zoom:1.17,x:10,z:30},
    {yaw:8,tilt:1,zoom:.95,x:0,z:0}
  ];
  function shot(progress){
    const p=clamp(progress)*(shots.length-1),i=Math.min(shots.length-2,Math.floor(p)),f=ease(p-i);
    return Object.fromEntries(Object.keys(shots[i]).map(k=>[k,shots[i][k]+(shots[i+1][k]-shots[i][k])*f]));
  }
  const chapters=[
    ['Город в движении.','Живая дорожная сцена, транспорт, свет и погода.'],
    ['Каждое условие имеет значение.','Измените инфраструктуру и погоду. Посмотрите, как меняется оценка модели.'],
    ['От симуляции к анализу.','Шесть демонстрационных сценариев и оценка тяжести при ДТП на основе XGBoost.']
  ];
  function mount(){
    const $=id=>document.getElementById(id);
    const story=$('cinema-story'),sticky=$('cinema-sticky'),card=$('scene-card'),visual=document.querySelector('.lab-visual'),workspace=document.querySelector('.lab-workspace'),intro=document.querySelector('.lab-intro'),scene=$('scene'),replay=$('cinema-replay');
    const engine=window.AccidentTrafficDemo;
    if(!story||!card||!visual||!engine?.setDirector)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let playing=false,raf=0,start=0,lastChapter=-1,progress=0;
    function enter(focus=false){
      if(!playing)return;
      playing=false;cancelAnimationFrame(raf);engine.setPreview(false);engine.setDirector(null);
      visual.prepend(card);story.hidden=true;workspace.hidden=false;intro.hidden=false;
      document.body.classList.remove('cinema-active');scene.classList.remove('cinema-preview');
      $('cinema-overlay').hidden=true;replay.hidden=false;
      window.scrollTo({top:0,behavior:'instant'});if(focus)$('conditions-heading').focus({preventScroll:true});
    }
    function animate(now){
      if(!playing)return;
      const rect=story.getBoundingClientRect(),range=Math.max(1,story.offsetHeight-sticky.offsetHeight);
      const s=clamp((12-rect.top)/range);
      if(s>.98){enter(false);return;}
      const opening=reduced.matches?0:Math.min(.22,(now-start)/6500*.22);
      const target=clamp(opening+s*.78);
      progress=reduced.matches?target:progress+(target-progress)*.10;
      const index=Math.min(2,Math.floor(progress*3.2));
      if(index!==lastChapter){
        lastChapter=index;$('cinema-title').textContent=chapters[index][0];$('cinema-copy').textContent=chapters[index][1];
        $('cinema-overlay').dataset.chapter=String(index);
      }
      $('cinema-progress').style.transform='scaleX('+progress+')';
      engine.setDirector(reduced.matches?shot(.15):shot(progress));
      raf=requestAnimationFrame(animate);
    }
    function begin(){
      if(playing)return;
      engine.cancel();playing=true;start=performance.now();progress=0;lastChapter=-1;
      document.body.classList.add('cinema-active');story.hidden=false;workspace.hidden=true;intro.hidden=true;
      sticky.prepend(card);$('cinema-overlay').hidden=false;replay.hidden=true;
      scene.classList.add('cinema-preview');window.scrollTo({top:0,behavior:'instant'});
      engine.setPreview(true);engine.setDirector(shot(0));raf=requestAnimationFrame(animate);
    }
    $('cinema-start').addEventListener('click',()=>enter(true));
    $('cinema-skip').addEventListener('click',()=>enter(true));
    replay.addEventListener('click',begin);
    document.addEventListener('keydown',e=>{if(playing&&e.key==='Escape')enter(true);});
    reduced.addEventListener?.('change',()=>{if(reduced.matches&&playing)enter(false);});
    // A reduced-motion user can still explicitly open the static introduction.
    if(!reduced.matches)begin();
    const quick=$('scene-quick');
    const syncQuick=()=>{
      for(const b of quick.querySelectorAll('button')){
        const key=b.dataset.quick;
        b.setAttribute('aria-pressed',String(key==='rain'?Number($('precip_mm').value)>0:$(key).checked));
      }
    };
    quick.addEventListener('pointerdown',e=>e.stopPropagation());
    quick.addEventListener('keydown',e=>e.stopPropagation());
    quick.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      const key=b.dataset.quick;
      if(key==='rain'){
        const input=$('precip_mm');input.value=Number(input.value)>0?0:14;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      }else $(key).click();
      syncQuick();
    });
    for(const key of ['is_night','has_amenity','precip_mm'])$(key).addEventListener(key==='precip_mm'?'input':'change',syncQuick);
    $('reset').addEventListener('click',syncQuick);syncQuick();
    const risk=$('scene-risk'),toggle=$('risk-overlay-toggle');
    let value=null;
    const display=()=>{
      const active=value!==null&&toggle.checked;
      risk.hidden=!active;scene.classList.toggle('risk-visualized',active);engine.setRisk(active?value:null);
      if(active){$('scene-risk-value').textContent=value.toFixed(1)+'%';const tint=value<=10?'#69e7af':value<=40?'#f4d86c':value<=70?'#ffaf62':'#ff777e';risk.style.setProperty('--risk-tint',tint);scene.style.setProperty('--risk-tint',tint);}
    };
    document.addEventListener('accident-risk',e=>{value=Number.isFinite(e.detail)?e.detail:null;toggle.disabled=value===null;display()});
    toggle.addEventListener('change',display);
  }
  return {shot,mount};
});
