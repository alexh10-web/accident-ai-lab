/* Six original, scripted vehicle demonstrations. Particle motion uses fixed-step
   gravity, drag and restitution; car trajectories are visual choreography, not
   an engineering reconstruction or an XGBoost prediction. */
(function(root,factory){
  const traffic=typeof module!=='undefined'&&module.exports?require('./traffic.js'):root.AccidentTraffic;
  const api=factory(traffic);
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AccidentCrash=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(traffic){
  'use strict';
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const ease=t=>1-(1-clamp(t))**3;
  const between=(a,b,t)=>a+(b-a)*t;
  const RAD=Math.PI/180;
  const PRESETS=[
    {name:'Удар сзади',kind:'rear',camera:[244,208],az:32,impact:1.55,duration:4.65},
    {name:'Лобовое столкновение',kind:'headon',camera:[210,210],az:-26,impact:1.65,duration:4.8},
    {name:'Боковое столкновение',kind:'side',camera:[226,220],az:48,impact:1.65,duration:4.8},
    {name:'Переворот автомобиля',kind:'rollover',camera:[252,216],az:20,impact:1.5,duration:4.85},
    {name:'Столкновение с грузовиком',kind:'truck',camera:[244,210],az:-28,impact:1.8,duration:4.9},
    {name:'Цепное столкновение трёх машин',kind:'chain',camera:[244,216],az:38,impact:1.35,duration:5.0}
  ];
  const colorList=['#d24248','#e3e7e9','#42536b','#bfa15d','#718eaf','#c4cbd0'];
  const pose=(x,y,angle,z=0,pitch=0,roll=0)=>({x,y,angle,z,pitch,roll});
  function actor(type,idx,start,hit,finish,side,at,roll=0){
    const spec=traffic.TYPES[type]||traffic.TYPES.sedan;
    return {id:'demo-'+idx,type,width:spec.width,length:spec.length,color:colorList[idx%colorList.length],lane:'north',
      start,hit,finish,side,at,roll};
  }
  function seedRandom(seed){let n=seed>>>0;return ()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296}}
  // The weights select illustrative collision types; they are not learned frequencies.
  function scenarioWeights(c={},score=50){
    const high=clamp(score/100),stops=Number(!!c.has_signal)+Number(!!c.has_crossing)+Number(!!c.has_bump),city=Number(!!c.has_amenity);
    return [1+stops*.75+city*.8,1+high*(1.4-city),c.has_junction?4.5:0.65,0.5+high*1.6+(c.precip_mm>0?.6:0),.8+high*1.3,1+stops*.6+city*1.1];
  }
  function selectScenario(c,score,sequence=0){
    const weights=scenarioWeights(c,score);
    let point=((.17+sequence*.61803398875)%1)*weights.reduce((a,b)=>a+b,0);
    for(let i=0;i<weights.length;i++){point-=weights[i];if(point<0)return i;}
    return weights.length-1;
  }
  function createScenario(cars,conditions={},rng=Math.random,index=null,score=50){
    const id=Number.isInteger(index)?((index%6)+6)%6:Math.min(5,Math.floor(rng()*6));
    const intensity=.20+.80*clamp(score/100);
    const s={...PRESETS[id],id,actors:[],events:[],particles:[],slow:1.5,intensity};
    const t=s.impact;
    const add=(...args)=>s.actors.push(actor(...args));
    const event=(x,y,time,energy,fire=0)=>s.events.push({x,y,time,energy,fire});
    if(id===0){
      add('sedan',0,pose(244,331,0),pose(244,233,0),pose(255,199,24),'front',t);
      add('compact',1,pose(244,199,0),pose(244,191,0),pose(232,142,-22),'rear',t);
      event(244,211,t,.84,.18);
    }else if(id===1){
      add('sedan',0,pose(227,338,0),pose(213,233,-4),pose(249,250,112),'front',t);
      add('suv',1,pose(193,83,180),pose(208,185,176),pose(166,169,74),'front',t);
      event(210,209,t,1.14,.42);
    }else if(id===2){
      if(conditions.has_junction){
        s.camera=[244,246];
        add('sedan',0,pose(244,354,0),pose(244,277,0),pose(223,248,-42),'front',t);
        add('compact',1,pose(124,244,90),pose(244,244,90),pose(285,225,47),'side',t);
        event(244,256,t,.95,.18);
      }else{
        add('suv',0,pose(188,333,0),pose(220,232,18),pose(190,181,-53),'side',t);
        add('sedan',1,pose(244,338,0),pose(242,218,0),pose(263,166,35),'side',t);
        event(232,224,t,.91,.08);
      }
    }else if(id===3){
      add('suv',0,pose(244,334,0),pose(266,247,-26),pose(230,144,-78),'roll',t,720);
      event(268,246,t,1.02,.08);
      event(254,204,t+.69,.55,0);
    }else if(id===4){
      add('truck',0,pose(244,372,0),pose(244,243,0),pose(228,215,-17),'front',t);
      add('sedan',1,pose(244,198,0),pose(244,187,0),pose(269,126,60),'rear',t);
      event(244,211,t,1.22,.31);
    }else{
      add('sedan',0,pose(244,205,0),pose(244,186,0),pose(233,139,-20),'rear',t);
      add('compact',1,pose(244,319,0),pose(244,229,0),pose(255,186,44),'front',t);
      add('suv',2,pose(244,395,0),pose(248,246,0),pose(270,218,48),'front',t+.55);
      event(244,210,t,.9,.13);event(248,222,t+.55,1.0,.22);
    }
    // The model score scales visual damage; it does not predict impact energy.
    for(const a of s.actors){
      const slide=.40+.60*intensity;
      a.finish={...a.finish,x:between(a.hit.x,a.finish.x,slide),y:between(a.hit.y,a.finish.y,slide),angle:between(a.hit.angle,a.finish.angle,slide)};
      if(a.roll)a.roll=intensity<.45?0:intensity<.80?360:720;
    }
    if(id===3&&!s.actors[0].roll){s.name='Потеря управления';s.events=s.events.slice(0,1);}
    for(const e of s.events){e.energy*=intensity;e.fire*=clamp((intensity-.65)/.35);}
    s.particles=makeParticles(s,seedRandom(1107+id*73421));
    return s;
  }
  // Semi-implicit Euler at 120 Hz, with air drag, ground contacts,
  // restitution and rolling friction. Every event is cached once.
  function makeParticles(s,rng){
    const list=[],dt=1/120;
    for(const e of s.events){
      const count=Math.round(44*e.energy),gasCount=Math.round(22*s.intensity);
      for(let i=0;i<count+gasCount;i++){
        const kind=i<Math.round(2*clamp((s.intensity-.6)/.4))?'wheel':i<Math.round(7*s.intensity)?'panel':i<count*.40?'metal':i<count*.67?'glass':i<count?'spark':i<count+gasCount*.55?'smoke':'dust';
        if(s.id===3&&kind==='wheel'&&i===1)continue;
        const gas=kind==='smoke'||kind==='dust',spark=kind==='spark',a=rng()*Math.PI*2;
        const speed=(gas?8:spark?38:14)+rng()*(gas?12:spark?52:45)*e.energy;
        const size=kind==='wheel'?3.2:kind==='panel'?2.8+rng()*2.2:kind==='glass'?.55+rng()*1.1:kind==='metal'?.75+rng()*1.5:spark?.48:2+rng()*3;
        let x=e.x+(rng()-.5)*8,y=e.y+(rng()-.5)*8,z=gas?3+rng()*7:4+rng()*8;
        let vx=Math.cos(a)*speed,vy=Math.sin(a)*speed,vz=gas?7+rng()*8:18+rng()*42*e.energy;
        let spin=rng()*360,omega=(rng()-.5)*(spark?330:780),age=0;
        const birth=e.time+(gas?rng()*.72:rng()*.065),life=gas?1.9+rng()*1.1:spark?.35+rng()*.55:s.duration-birth+1;
        const frames=[];
        while(age<=life+dt&&birth+age<=s.duration+dt){
          frames.push([x,y,z,spin]);
          const drag=gas?.984:spark?.992:.997;vx*=drag;vy*=drag;
          vz+=((gas?kind==='smoke'?8:2:-79)*dt);
          x+=vx*dt;y+=vy*dt;z+=vz*dt;spin+=omega*dt;
          if(!gas&&z<size*.38){z=size*.38;vz=-vz*(kind==='wheel'?.54:.32);vx*=.78;vy*=.78;omega*=.69;if(Math.abs(vz)<2.1)vz=0;}
          if(!gas&&z<=size*.39&&vz===0){vx*=.958;vy*=.958;omega*=.96;}
          age+=dt;
        }
        list.push({kind,size,birth,life,dt,frames,color:i%2?s.actors[0].color:s.actors[Math.min(1,s.actors.length-1)].color});
      }
    }
    return list;
  }
  function sample(s,seconds){
    const t=clamp(seconds,0,s.duration),after=t-s.impact;
    const poses=s.actors.map(a=>{
      if(t<a.at){
        const u=clamp(t/a.at);return pose(between(a.start.x,a.hit.x,u),between(a.start.y,a.hit.y,u),between(a.start.angle,a.hit.angle,u));
      }
      const d=t-a.at,sl=ease(d/(a.roll?1.95:1.55)),bounce=(d<.62?Math.sin(d/.62*Math.PI)*Math.exp(-d*1.6):0);
      const flight=a.roll?clamp(d/1.32):0;
      const z=a.roll?(Math.sin(flight*Math.PI)*27+Math.abs(Math.sin(flight*Math.PI*2))*5)*s.intensity:Math.max(0,bounce*(a.side==='side'?5.5:3.3));
      return {...pose(between(a.hit.x,a.finish.x,sl),between(a.hit.y,a.finish.y,sl),between(a.hit.angle,a.finish.angle,sl),z,
        a.roll?Math.sin(flight*Math.PI*2)*24:bounce*(a.side==='rear'?-12:16),a.roll?a.roll*flight:bounce*(a.side==='side'?24:11)*s.intensity),
        damage:clamp(d/.19)*s.intensity,side:a.side};
    });
    let fire=0,smoke=0,burst=0;
    for(const e of s.events){const d=t-e.time;if(d<0)continue;burst=Math.max(burst,Math.max(0,1-d/.24)*e.energy);fire=Math.max(fire,e.fire*clamp(d/.2));smoke=Math.max(smoke,e.energy*clamp(d/.35)*clamp((s.duration-t)/.8));}
    const particles=[];
    for(const p of s.particles){const age=t-p.birth;if(age<0||age>p.life)continue;const k=age/p.dt,i=Math.min(p.frames.length-1,Math.floor(k)),j=Math.min(p.frames.length-1,i+1);if(i<0)continue;const f=p.frames[i].map((v,n)=>between(v,p.frames[j][n],k-i));const gas=p.kind==='smoke'||p.kind==='dust';const alpha=gas?Math.min(1,age/.15)*(1-age/p.life)*.43:p.kind==='spark'?1-age/p.life:1;
      particles.push({kind:p.kind,color:p.color,size:p.size*(gas?1+age*.68:1),x:f[0],y:f[1],z:f[2],spin:f[3],alpha});
    }
    return {t,after,poses,particles,burst,fire,smoke,finished:t>=s.duration};
  }
  return {PRESETS,createScenario,sample,scenarioWeights,selectScenario};
});
