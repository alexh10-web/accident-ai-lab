/* Orbit controls shared by the WebGL and CSS dioramas. */
(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AccidentCamera=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const wrap=n=>((n+180)%360+360)%360-180;
  const DEFAULT=Object.freeze({yaw:0,tilt:0,zoom:1});
  function change(state,action){
    if(action.reset)return {...DEFAULT};
    return {yaw:wrap(state.yaw+(action.yaw||0)),
      tilt:clamp(state.tilt+(action.tilt||0),-24,29),
      zoom:clamp(state.zoom*(action.zoom||1),.76,2.4)};
  }
  function create(scene,world,buttons,onChange){
    let state={...DEFAULT};
    const pointers=new Map();
    const update=action=>{
      state=change(state,action);
      world.style.setProperty('--angle',(-18+state.yaw)+'deg');
      world.style.setProperty('--orbit-tilt',clamp(48-state.tilt,17,70)+'deg');
      world.style.setProperty('--orbit-zoom',String(state.zoom));
      onChange({...state});
    };
    const position=e=>({x:e.clientX,y:e.clientY});
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    scene.addEventListener('pointerdown',e=>{
      if(scene.classList.contains?.('cinema-preview')||(e.pointerType==='mouse'&&e.button!==0))return;
      pointers.set(e.pointerId,position(e));scene.setPointerCapture?.(e.pointerId);
      scene.classList.add('orbit-dragging');
      if(e.pointerType==='mouse')scene.focus({preventScroll:true});
    });
    scene.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId),next=position(e);
      if(pointers.size===1){pointers.set(e.pointerId,next);update({yaw:(next.x-old.x)*.46,tilt:(next.y-old.y)*.32});}
      else if(pointers.size===2){
        const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
        const before=distance(old,other),after=distance(next,other);pointers.set(e.pointerId,next);
        if(before>8&&after>8)update({zoom:after/before});
      }else pointers.set(e.pointerId,next);
    });
    const release=e=>{pointers.delete(e.pointerId);if(!pointers.size)scene.classList.remove('orbit-dragging');};
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])scene.addEventListener(ev,release);
    scene.addEventListener('wheel',e=>{
      if(scene.classList.contains?.('cinema-preview'))return;
      e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?scene.clientHeight:1);
      update({zoom:Math.exp(-clamp(delta,-400,400)*.0015)});
    },{passive:false});
    scene.addEventListener('keydown',e=>{
      if(scene.classList.contains?.('cinema-preview'))return;
      const key=e.key,actions={ArrowLeft:{yaw:-10},ArrowRight:{yaw:10},ArrowUp:{tilt:6},ArrowDown:{tilt:-6},'+':{zoom:1.12},'=':{zoom:1.12},'-':{zoom:1/1.12},Home:{reset:true}};
      if(actions[key]){e.preventDefault();update(actions[key]);}
    });
    buttons.left?.addEventListener('click',()=>update({yaw:-15}));
    buttons.right?.addEventListener('click',()=>update({yaw:15}));
    buttons.reset?.addEventListener('click',()=>update({reset:true}));
    return {get state(){return {...state}},update};
  }
  return {create,change,DEFAULT,wrap};
});

