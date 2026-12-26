/* The mascot observes UI state only; it never changes the model or the controls. */
(()=>{
  'use strict';
  const by=id=>document.getElementById(id);
  const el=by('axi-button'),bubble=by('axi-bubble'),scene=by('scene'),status=by('status');
  if(!el||!bubble||!scene||!status)return;
  let temporary=null,timer=0,bubbleTimer=0,petTimer=0,lastControl=0;
  let previousBase=null;
  const expressions={
    idle:'спокоен',curious:'любопытный',thinking:'думает',surprised:'удивлён',
    concerned:'волнуется',confused:'растерян',sleepy:'сонный',happy:'доволен',delighted:'радуется'
  };
  function baseMood(){
    const text=status.textContent.trim();
    if(scene.classList.contains('traffic-demo'))return 'surprised';
    if(text.includes('Демонстрация')||text.includes('Анализируем'))return 'thinking';
    if(text==='Расчёт недоступен')return 'confused';
    if(text==='Низкая оценка')return 'happy';
    if(text==='Высокая оценка'||text==='Очень высокая оценка')return 'concerned';
    if(text==='Средняя оценка')return 'thinking';
    if(by('is_night')?.checked)return 'sleepy';
    return 'idle';
  }
  function apply(){
    const mood=temporary||baseMood();
    if(el.dataset.mood===mood)return;
    el.dataset.mood=mood;
    el.setAttribute('aria-label','Акси — '+expressions[mood]+'. Нажмите, чтобы поздороваться.');
  }
  function transient(mood,ms){
    temporary=mood;clearTimeout(timer);apply();
    timer=setTimeout(()=>{temporary=null;apply()},ms);
  }
  function say(text,ms=2200){
    bubble.textContent=text;bubble.hidden=false;
    clearTimeout(bubbleTimer);bubbleTimer=setTimeout(()=>{bubble.hidden=true;bubble.textContent=''},ms);
  }
  function update(){
    const mood=baseMood();
    if(mood!==previousBase){
      previousBase=mood;if(['surprised','thinking','concerned','happy','confused'].includes(mood)){temporary=null;clearTimeout(timer);}
    }
    apply();
  }
  el.addEventListener('click',()=>{
    transient('delighted',1750);
    el.classList.remove('axi-petted');
    // Restart the small heart animation on successive taps.
    void el.offsetWidth;el.classList.add('axi-petted');
    clearTimeout(petTimer);petTimer=setTimeout(()=>el.classList.remove('axi-petted'),1800);
    say(['Привет! Я Акси!','Рад тебя видеть!','Ура! Поехали?'][Math.floor(Math.random()*3)]);
  });
  const control=()=>{
    if(scene.classList.contains('traffic-demo'))return;
    if(performance.now()-lastControl<140)return;
    lastControl=performance.now();transient(by('is_night')?.checked?'sleepy':'curious',1200);
  };
  for(const id of ['temp_c','visibility_km','wind_kmh','precip_mm','is_night','has_signal','has_junction','has_crossing','has_bump','has_amenity']){
    const node=by(id);if(node)node.addEventListener(node.type==='checkbox'?'change':'input',control);
  }
  by('theme')?.addEventListener('click',()=>transient('curious',1200));
  by('reset')?.addEventListener('click',()=>{temporary=null;clearTimeout(timer);bubble.hidden=true;update()});
  const observer=new MutationObserver(update);
  observer.observe(status,{childList:true,characterData:true,subtree:true});
  observer.observe(scene,{attributes:true,attributeFilter:['class']});
  update();
})();
