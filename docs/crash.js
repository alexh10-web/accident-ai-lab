/* Six original contact-driven demonstrations. Fixed 120 Hz physics and a
   simplified plastic crush cage; not an engineering reconstruction. */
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
  // Planar oriented rigid bodies + an independent 80-node plastic crush cage.
  // All units belong to the diorama; the classifier is not a crash reconstruction.
  const DT=1/120, NX=4,NY=4,NZ=5;
  const unit=a=>({x:Math.cos(a),y:Math.sin(a)});
  const dot=(a,b)=>a.x*b.x+a.y*b.y, cross=(a,b)=>a.x*b.y-a.y*b.x;
  const plus=(a,b)=>({x:a.x+b.x,y:a.y+b.y}), minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y}), mul=(a,k)=>({x:a.x*k,y:a.y*k});
  const axes=b=>[unit(b.angle),unit(b.angle+Math.PI/2)],rAxis=b=>axes(b)[0];
  const inertia=b=>b.mass*(b.cw*b.cw+b.cl*b.cl)/12;
  const local=(b,p)=>{const d=minus(p,b);return [dot(d,axes(b)[0]),dot(d,axes(b)[1])]};
  const mass={compact:1.15,sedan:1.48,suv:1.9,truck:6.4,van:2.5};
  const cageIndex=(x,y,z)=>(z*NY+y)*NX+x;
  function makeCage(car){
    const w=car.cw*.5,h=car.length*(car.type==='truck'?.49:car.type==='suv'?.35:.32),l=car.cl*.5;
    const nodes=[],links=[];
    for(let z=0;z<NZ;z++)for(let y=0;y<NY;y++)for(let x=0;x<NX;x++)nodes.push([(x/(NX-1)*2-1)*w,y/(NY-1)*h,(z/(NZ-1)*2-1)*l]);
    for(let z=0;z<NZ;z++)for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
      const i=cageIndex(x,y,z);
      for(const [dx,dy,dz] of [[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1],[-1,0,1],[0,-1,1]]){
        if(x+dx<0||x+dx>=NX||y+dy<0||y+dy>=NY||z+dz>=NZ)continue;
        const j=cageIndex(x+dx,y+dy,z+dz),len=Math.hypot(...nodes[i].map((v,k)=>v-nodes[j][k]));
        links.push({i,j,rest:len,original:len,broken:false});
      }
    }
    return {nodes,original:nodes.map(n=>n.slice()),links,w,h,l,revision:0,broken:0};
  }
  function dent(b,p,normal,energy,t,detachedParts){
    const c=b.cage,[lx,lz]=local(b,p),[right,forward]=axes(b),nx=dot(normal,right),nz=dot(normal,forward);
    const strength=clamp(1-Math.exp(-energy/2200),.025,.94);
    for(let i=0;i<c.nodes.length;i++){
      const o=c.original[i],n=c.nodes[i];
      const dist=Math.hypot((o[0]-lx)/(c.w*.95),(o[2]-lz)/(c.l*.64),(o[1]-c.h*.40)/(c.h*.85));
      const weight=Math.max(0,1-dist/1.6)**2, cabin=Math.abs(o[2])<c.l*.38&&o[1]>c.h*.54?.48:1;
      n[0]-=nx*strength*weight*c.w*.95*cabin;
      n[2]-=nz*strength*weight*c.l*.72*cabin;
      n[1]+=Math.sin(i*2.7)*strength*weight*c.h*.16*cabin;
    }
    // Yielded links retain a new rest length; broken links stop constraining nodes.
    for(const k of c.links){
      if(k.broken)continue;const d=Math.hypot(...c.nodes[k.i].map((v,j)=>v-c.nodes[k.j][j]));
      const strain=Math.abs(d-k.rest)/k.original;
      if(strain>.32){k.broken=true;c.broken++}
      else if(strain>.055)k.rest=clamp(k.rest+(d-k.rest)*.8,k.original*.58,k.original*1.35);
    }
    for(let it=0;it<5;it++)for(const k of c.links){
      if(k.broken)continue;const a=c.nodes[k.i],d=c.nodes[k.j],delta=a.map((v,j)=>d[j]-v),len=Math.hypot(...delta)||1,correction=(len-k.rest)/len*.25;
      for(let j=0;j<3;j++){a[j]+=delta[j]*correction;d[j]-=delta[j]*correction}
    }
    c.revision++;
    b.damage=clamp(b.damage+strength*.9);b.side=Math.abs(nx)>Math.abs(nz)?'side':nz<0?'front':'rear';
    // Store bounded normalized displacements for trilinear interpolation in the renderer.
    b.deformation=c.nodes.flatMap((n,i)=>n.map((v,j)=>clamp((v-c.original[i][j])/[c.w,c.h,c.l][j],-.42,.42)));
    if(!detachedParts)return;
    const isTruck=b.type==='truck', l=b.length*.98, w=b.cw-.9,h=b.length*(isTruck?.49:b.type==='suv'?.35:b.type==='compact'?.34:.305);
    const r=Math.min(w*(isTruck?.21:.235),h*(isTruck?.21:.27)),tyre=Math.max(3,w*.17),axles=isTruck?[-l*.34,l*.23,l*.36]:[-l*.31,l*.31];
    const side=lx<0?-1:1,axle=axles.reduce((best,z,i)=>Math.abs(z-lz)<Math.abs(axles[best]-lz)?i:best,0);
    const wheelId=(side<0?0:axles.length)+axle;
    if(strength>.68&&Math.abs(lz-axles[axle])<l*.23&&!b.detached.includes('wheel-'+wheelId)){
      b.detached.push('wheel-'+wheelId);
      const q=plus(b,plus(mul(rAxis(b),side*(w*.5-tyre*.5+.18)),mul(axes(b)[1],axles[axle])));
      detachedParts.push({kind:'wheel',x:q.x,y:q.y,z:r,size:r,birth:t,color:b.color,vx:b.v.x+normal.x*13,vy:b.v.y+normal.y*13,vz:12+strength*14});
    }
    const part=Math.abs(nz)>Math.abs(nx)?(nz<0?'front-bumper':'rear-bumper'):(side<0?'left-door':'right-door');
    if(strength>.40&&!b.detached.includes(part)&&(!part.endsWith('door')||!isTruck)){
      b.detached.push(part);
      const longitudinal=part==='front-bumper'?-l*.49:part==='rear-bumper'?l*.49:0;
      const lateral=part.endsWith('door')?side*w*.5:0;
      const q=plus(b,plus(mul(rAxis(b),lateral),mul(axes(b)[1],longitudinal)));
      detachedParts.push({kind:'panel',x:q.x,y:q.y,z:r*1.7,size:part.endsWith('door')?4.7:w*.24,birth:t,color:b.color,vx:b.v.x+normal.x*17,vy:b.v.y+normal.y*17,vz:10+strength*18});
    }
  }
  function corners(b){
    const [r,f]=axes(b);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>plus(b,plus(mul(r,x*b.cw*.5),mul(f,y*b.cl*.5))));
  }
  const projection=(cs,n)=>{const v=cs.map(p=>dot(p,n));return [Math.min(...v),Math.max(...v)]};
  function contact(a,b){
    const ac=corners(a),bc=corners(b);let depth=Infinity,n=null;
    for(const axis of [...axes(a),...axes(b)]){
      const [u,v]=projection(ac,axis),[w,z]=projection(bc,axis),d=Math.min(v,z)-Math.max(u,w);
      if(d<=0)return null;
      if(d<depth){depth=d;n=dot(minus(b,a),axis)<0?mul(axis,-1):axis}
    }
    // Clip the contact polygon against the opposing rectangle for the impulse point.
    let poly=ac;
    for(let i=0;i<4;i++){
      const p=bc[i],q=bc[(i+1)%4],edge=minus(q,p),inside=v=>cross(edge,minus(v,p))>=-1e-7;
      const out=[];
      for(let j=0;j<poly.length;j++){
        const s=poly[j],e=poly[(j+1)%poly.length],si=inside(s),ei=inside(e);
        if(si!==ei){const d=minus(e,s),den=cross(edge,d);if(Math.abs(den)>1e-8)out.push(plus(s,mul(d,cross(edge,minus(p,s))/den)))}
        if(ei)out.push(e);
      }
      poly=out;if(!poly.length)break;
    }
    const p=poly.length?mul(poly.reduce(plus,{x:0,y:0}),1/poly.length):mul(plus(a,b),.5);
    return {depth,n,p};
  }
  function hit(a,b,c,t,events,seen,detachedParts){
    const {depth,n,p}=c,ra=minus(p,a),rb=minus(p,b),ia=1/a.mass,ib=1/b.mass,ja=1/inertia(a),jb=1/inertia(b);
    const sep=Math.max(0,depth-.025)/(ia+ib)*.84;
    a.x-=n.x*sep*ia;a.y-=n.y*sep*ia;b.x+=n.x*sep*ib;b.y+=n.y*sep*ib;
    const va=plus(a.v,{x:-a.spin*ra.y,y:a.spin*ra.x}),vb=plus(b.v,{x:-b.spin*rb.y,y:b.spin*rb.x}),rel=minus(vb,va),closing=dot(rel,n);
    if(closing>=0)return;
    const na=cross(ra,n),nb=cross(rb,n),j=-(1.14)*closing/(ia+ib+na*na*ja+nb*nb*jb);
    const tangent={x:-n.y,y:n.x},ta=cross(ra,tangent),tb=cross(rb,tangent);
    const fj=clamp(-dot(rel,tangent)/(ia+ib+ta*ta*ja+tb*tb*jb),-j*.36,j*.36);
    const impulse=plus(mul(n,j),mul(tangent,fj));
    a.v=minus(a.v,mul(impulse,ia));b.v=plus(b.v,mul(impulse,ib));
    a.spin-=cross(ra,impulse)*ja;b.spin+=cross(rb,impulse)*jb;
    a.impacted=b.impacted=true;
    const key=[a.id,b.id].join('/'),energy=.5*j*-closing;
    if(energy>25&&(t-(seen.get(key)??-10)>.22)){
      seen.set(key,t);dent(a,p,n,energy*.56,t,detachedParts);dent(b,p,mul(n,-1),energy*.56,t,detachedParts);
      events.push({x:p.x,y:p.y,time:t,energy:clamp(energy/1450,.08,1.35),fire:clamp((energy-4400)/6000,0,.28)});
    }
  }
  function makeBody(type,idx,x,y,angle,vx,vy){
    const spec=traffic.TYPES[type],factor={compact:.385,sedan:.365,suv:.405,truck:.37,van:.40}[type]||.39;const b={id:'demo-'+idx,type,width:spec.width,length:spec.length,color:colorList[idx%colorList.length],lane:'north',
       cw:Math.min(spec.width*.96,spec.length*.98*factor)+.9,cl:spec.length*.98+.8,x,y,angle:angle*RAD,v:{x:vx,y:vy},spin:0,roll:0,rollV:0,damage:0,side:'front',mass:mass[type]||1.7,impacted:false,cage:null,deformation:null,detached:[]};
    b.cage=makeCage(b);return b;
  }
  function init(s,c){
    const a=[],v=(38+56*s.intensity)*(c.has_amenity?.90:1)*(c.has_bump?.91:1),t=1.46;
    const put=(type,x,y,angle,vx,vy)=>a.push(makeBody(type,a.length,x,y,angle,vx,vy));
    // Only initial positions and velocities are prescribed. Contact determines all later motion.
    if(s.id===0){put('sedan',244,235+v*t,0,0,-v);put('compact',244,192,0,0,-v*.12)}
    if(s.id===1){put('sedan',216,234+v*.78*t,0,0,-v*.78);put('suv',207,184-v*.62*t,180,0,v*.62)}
    if(s.id===2&&c.has_junction){s.camera=[244,246];put('sedan',244,273+v*.68*t,0,0,-v*.68);put('compact',214-v*.87*t,244,90,v*.87,0)}
    if(s.id===2&&!c.has_junction){put('suv',190,242+v*.68*t,32,v*.46,-v*.68);put('sedan',244,230+v*.52*t,0,0,-v*.52)}
    if(s.id===3){put('suv',226,235+v*.72*t,18,v*.37,-v*.72)}
    if(s.id===4){put('truck',244,243+v*.78*t,0,0,-v*.78);put('sedan',244,196,0,0,-v*.08)}
    if(s.id===5){put('sedan',244,185,0,0,-v*.06);put('compact',244,230+v*.70*t,0,0,-v*.70);put('suv',244,294+v*.88*t,0,0,-v*.88)}
    return a;
  }
  function simulate(s,conditions){
    const bodies=init(s,conditions),seen=new Map(),frames=[],wet=conditions.precip_mm>0,ice=wet&&conditions.temp_c<=0;
    const grip=ice?.47:wet?.72:1;
    let curb=false,rollHit=false;
    for(let i=0;i<=Math.ceil(s.duration/DT);i++){
      const t=i*DT;
      for(const b of bodies){
        // Coulomb-like ground drag after a collision. Unstruck cars keep their approach speed.
        if(b.impacted){const speed=Math.hypot(b.v.x,b.v.y),remain=Math.max(0,speed-23*grip*DT);b.v=mul(b.v,remain/(speed||1));b.spin*=Math.exp(-1.35*grip*DT)}
        b.x+=b.v.x*DT;b.y+=b.v.y*DT;b.angle+=b.spin*DT;
        if(!curb&&s.id===3&&b.x+b.cw*.5>=275){
          curb=true;const e=.5*b.mass*b.v.x*b.v.x;const p={x:275,y:b.y};dent(b,p,{x:1,y:0},e,t,s.detachedParts);
          b.v.x*=-.42;b.v.y*=.63;b.spin+=.60;b.impacted=true;
          // Lateral wheel/curb impulse gives angular velocity about the longitudinal axis.
          b.rollV=(s.intensity>.52?7.2:1.6)*Math.max(.55,Math.min(1.55,e/850));
          if(b.rollV<2.1)s.name='Потеря управления';
          s.events.push({x:p.x,y:p.y,time:t,energy:clamp(e/1450,.08,1.35),fire:0});
        }
        if(b.rollV||Math.abs(b.roll)>1e-4){
          const gravity=-5.4*Math.sin(b.roll);
          b.rollV+=(gravity-.64*b.rollV)*DT;b.roll+=b.rollV*DT;
          if(!rollHit&&Math.abs(b.roll)>Math.PI*.57){rollHit=true;dent(b,{x:b.x+b.width*.4,y:b.y},{x:1,y:0},.68*inertia(b)*b.rollV*b.rollV/b.length,t,s.detachedParts);
            s.events.push({x:b.x,y:b.y,time:t,energy:.5*s.intensity,fire:0});}
          if(Math.abs(b.rollV)<.08&&Math.abs(Math.sin(b.roll))<.035){b.roll=Math.round(b.roll/Math.PI)*Math.PI;b.rollV=0;}
        }
      }
      for(let n=0;n<3;n++)for(let a=0;a<bodies.length;a++)for(let b=a+1;b<bodies.length;b++){
        const c=contact(bodies[a],bodies[b]);if(c)hit(bodies[a],bodies[b],c,t,s.events,seen,s.detachedParts);
      }
      frames.push(bodies.map(b=>{
        const angle=b.roll,co=Math.cos(angle),si=Math.sin(angle),height=b.cage.h;
        // The lowest point of the rotated envelope remains at road level.
        const lift=Math.abs(si)*b.cw*.5+Math.max(0,-co)*height;
        return {...pose(b.x,b.y,b.angle/RAD,lift,0,angle/RAD),damage:b.damage,side:b.side,deformation:b.deformation,revision:b.cage.revision,broken:b.cage.broken,detached:b.detached.slice()};
      }));
    }
    s.actors=bodies.map(({id,type,width,length,color,lane})=>({id,type,width,length,color,lane}));
    if(s.id===3&&!frames.some(f=>Math.abs(f[0].roll)>100))s.name='Потеря управления';
    s.frames=frames;s.impact=s.events.length?s.events[0].time:s.duration;
    return s;
  }
  function createScenario(cars,conditions={},rng=Math.random,index=null,score=50){
    const id=Number.isInteger(index)?((index%6)+6)%6:Math.min(5,Math.floor(rng()*6));
    const intensity=.20+.80*clamp(score/100);
    const s={...PRESETS[id],id,actors:[],events:[],particles:[],detachedParts:[],slow:1.5,intensity};
    simulate(s,conditions);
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
        const kind=i<Math.round(6*e.energy)?'panel':i<count*.40?'metal':i<count*.67?'glass':i<count?'spark':i<count+gasCount*.55?'smoke':'dust';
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
    for(const part of s.detachedParts){
      let {x,y,z,vx,vy,vz}=part,spin=0,omega=part.kind==='wheel'?420:290;
      const frames=[],life=s.duration-part.birth+1;
      for(let age=0;age<=life&&part.birth+age<=s.duration+dt;age+=dt){
        frames.push([x,y,z,spin]);vz-=79*dt;vx*=.997;vy*=.997;x+=vx*dt;y+=vy*dt;z+=vz*dt;spin+=omega*dt;
        const floor=part.kind==='wheel'?part.size:part.size*.24;
        if(z<floor){z=floor;vz=-vz*.31;vx*=.82;vy*=.82;omega*=.84;if(Math.abs(vz)<2)vz=0;}
      }
      list.push({...part,life,dt,frames});
    }
    return list;
  }
  function sample(s,seconds){
    const t=clamp(seconds,0,s.duration),after=t-s.impact;
    const index=Math.min(s.frames.length-1,Math.floor(t/DT)),next=Math.min(s.frames.length-1,index+1),f=clamp(t/DT-index);
    const poses=s.frames[index].map((a,i)=>{const b=s.frames[next][i];return {...a,x:between(a.x,b.x,f),y:between(a.y,b.y,f),z:between(a.z,b.z,f),angle:between(a.angle,b.angle,f),roll:between(a.roll,b.roll,f)};});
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

