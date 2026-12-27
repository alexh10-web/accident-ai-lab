/* True WebGL 3D diorama. Original, unbadged, low-weight vehicle meshes;
   styling references production vehicle proportions, not manufacturer CAD.
   The traffic and XGBoost model remain separate, unchanged. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AccidentRealistic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const RAD=Math.PI/180;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const color=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const C={black:color('#202529'),rubber:color('#171b1d'),metal:color('#a9b0b4'),chrome:color('#d0d5d7'),glass:color('#293e4a'),head:color('#e9f4f4'),tail:color('#b12c2b'),asphalt:color('#4a5053'),grass:color('#708d52'),concrete:color('#babbb2'),curb:color('#d1d1c9'),white:color('#eff1e9'),roof:color('#4b5155')};
  const M={matte:0,road:1,grass:2,paint:3,glass:4,emissive:5,metal:6,concrete:7,wall:8,shadow:9,beam:10};
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d)};
  const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function multiply(a,b){const r=new Array(16).fill(0);for(let c=0;c<4;c++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)r[c*4+row]+=a[k*4+row]*b[c*4+k];return r}
  const translation=(x,y,z)=>{let r=identity();r[12]=x;r[13]=y;r[14]=z;return r};
  const rotationY=a=>{const s=Math.sin(a),c=Math.cos(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]};
  const rotationX=a=>{const s=Math.sin(a),c=Math.cos(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]};
  const rotationZ=a=>{const s=Math.sin(a),c=Math.cos(a);return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]};
  const scale=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
  function perspective(fov,aspect,n,f){const s=1/Math.tan(fov/2);return [s/aspect,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]}
  function lookAt(eye,target){const z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]}
  function transform(m,p){return [0,1,2,3].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]*(p[3]??1))}
  class Mesh{
    constructor(){this.data=[];this.wheels=[];this.parts=[]}
    vertex(p,n,c,m){this.data.push(...p,...n,...c,m)}
    tri(a,b,c,co,m=M.matte,ns){const n=norm(cross(sub(b,a),sub(c,a)));this.vertex(a,ns?.[0]||n,co,m);this.vertex(b,ns?.[1]||n,co,m);this.vertex(c,ns?.[2]||n,co,m)}
    quad(a,b,c,d,co,m=M.matte){this.tri(a,b,c,co,m);this.tri(a,c,d,co,m)}
    box(x,y,z,w,h,l,c,m=M.matte){
      const a=[x-w/2,y-h/2,z-l/2],b=[x+w/2,y-h/2,z-l/2],d=[x-w/2,y-h/2,z+l/2],e=[x+w/2,y-h/2,z+l/2];
      const A=[a[0],y+h/2,a[2]],B=[b[0],y+h/2,b[2]],D=[d[0],y+h/2,d[2]],E=[e[0],y+h/2,e[2]];
      this.quad(A,D,E,B,c,m);this.quad(a,b,e,d,c,m);this.quad(a,A,B,b,c,m);this.quad(d,e,E,D,c,m);this.quad(a,d,D,A,c,m);this.quad(b,B,E,e,c,m);
    }
    flat(x,z,w,l,y,c,m=M.matte){this.quad([x-w/2,y,z-l/2],[x-w/2,y,z+l/2],[x+w/2,y,z+l/2],[x+w/2,y,z-l/2],c,m)}
    disc(x,y,z,rx,rz,c,m=M.matte,steps=24){for(let i=0;i<steps;i++){const a=i*2*Math.PI/steps,b=(i+1)*2*Math.PI/steps;this.tri([x,y,z],[x+rx*Math.cos(b),y,z+rz*Math.sin(b)],[x+rx*Math.cos(a),y,z+rz*Math.sin(a)],c,m)}}
    cylinder(x,y,z,r,len,c,m=M.matte,axis='y',steps=16){
      const p=(a,h)=>axis==='x'?[x+h,y+r*Math.cos(a),z+r*Math.sin(a)]:axis==='z'?[x+r*Math.cos(a),y+r*Math.sin(a),z+h]:[x+r*Math.cos(a),y+h,z+r*Math.sin(a)];
      const center=h=>axis==='x'?[x+h,y,z]:axis==='z'?[x,y,z+h]:[x,y+h,z];
      for(let i=0;i<steps;i++){const a=i*2*Math.PI/steps,b=(i+1)*2*Math.PI/steps;const A=p(a,-len/2),B=p(b,-len/2),C=p(b,len/2),D=p(a,len/2);
        // Side normals are explicitly radial (independent of handedness).
        const radial=a=>axis==='x'?[0,Math.cos(a),Math.sin(a)]:axis==='z'?[Math.cos(a),Math.sin(a),0]:[Math.cos(a),0,Math.sin(a)];
        const n=radial(a),q=radial(b);this.tri(A,B,C,c,m,[n,q,q]);this.tri(A,C,D,c,m,[n,q,n]);
        const lo=axis==='x'?[-1,0,0]:axis==='z'?[0,0,-1]:[0,-1,0],hi=lo.map(v=>-v);
        this.tri(center(-len/2),A,B,c,m,[lo,lo,lo]);this.tri(center(len/2),D,C,c,m,[hi,hi,hi]);
      }
    }
    ellipsoid(x,y,z,rx,ry,rz,c,m=M.matte,steps=14,rings=8){
      const p=(a,b)=>[x+rx*Math.sin(b)*Math.cos(a),y+ry*Math.cos(b),z+rz*Math.sin(b)*Math.sin(a)];
      const n=v=>norm([(v[0]-x)/(rx*rx),(v[1]-y)/(ry*ry),(v[2]-z)/(rz*rz)]);
      for(let j=0;j<rings;j++)for(let i=0;i<steps;i++){
        const a=i*2*Math.PI/steps,b=(i+1)*2*Math.PI/steps,t=j*Math.PI/rings,u=(j+1)*Math.PI/rings;
        const A=p(a,t),B=p(b,t),D=p(a,u),E=p(b,u);this.tri(A,D,E,c,m,[n(A),n(D),n(E)]);this.tri(A,E,B,c,m,[n(A),n(E),n(B)]);
      }
    }
    // Rounded automotive body formed from transverse cross-sections.
    loft(sections,co,m=M.paint,base=0){
      const ring=({z,w,h,b=base})=>[
        [-.78*w,b,z],[-.98*w,b+(h-b)*.12,z],[-w,b+(h-b)*.47,z],[-.97*w,b+(h-b)*.76,z],
        [-.83*w,b+(h-b)*.95,z],[-.48*w,h,z],[.48*w,h,z],[.83*w,b+(h-b)*.95,z],
        [.97*w,b+(h-b)*.76,z],[w,b+(h-b)*.47,z],[.98*w,b+(h-b)*.12,z],[.78*w,b,z]
      ];
      const rr=sections.map(ring);
      for(let k=0;k<rr.length-1;k++)for(let j=0;j<rr[k].length;j++){
        const n=(j+1)%rr[k].length;this.quad(rr[k][j],rr[k+1][j],rr[k+1][n],rr[k][n],co,m);
      }
      for(const [k,n] of [[0,[0,0,-1]],[rr.length-1,[0,0,1]]]){
        const r=rr[k],p=[0,(sections[k].h+(sections[k].b??base))/2,sections[k].z];
        for(let i=0;i<r.length;i++)this.tri(p,r[i],r[(i+1)%r.length],co,m,[n,n,n]);
      }
    }
  }
  // Body families are independently sculpted to resemble familiar real-world proportions.
  // Reference names describe visual inspiration only; no badges, logos, decals, or CAD are used.
  const PROFILES={
    compact:{reference:'Volkswagen Golf',width:.385,height:.34,roof:[-.23,-.09,.24,.43],roofWidth:.79,deck:.53},
    sedan:{reference:'Toyota Camry',width:.365,height:.305,roof:[-.23,-.075,.12,.32],roofWidth:.76,deck:.48},
    suv:{reference:'Volvo XC60',width:.405,height:.35,roof:[-.26,-.12,.28,.45],roofWidth:.83,deck:.57},
    van:{reference:'Ford Transit',width:.40,height:.43,roof:[-.37,-.27,.39,.47],roofWidth:.9,deck:.78},
    bus:{reference:'Mercedes-Benz Citaro',width:.34,height:.48,box:true},
    truck:{reference:'Volvo FH',width:.37,height:.49,truck:true},
    police:{reference:'Škoda Octavia',width:.365,height:.31,roof:[-.23,-.075,.16,.34],roofWidth:.77,deck:.49,service:true},
    ambulance:{reference:'Mercedes-Benz Sprinter',width:.37,height:.46,roof:[-.39,-.27,.39,.47],roofWidth:.89,deck:.79,service:true},
    fire:{reference:'MAN TGM',width:.35,height:.47,truck:true,service:true},
    utility:{reference:'Ford Transit',width:.39,height:.42,truck:true,service:true}
  };
  // The tyre and rim have their own geometry range, separate from bodywork.
  function wheel(g,x,z,r,w){
    const first=g.data.length;
    g.cylinder(x,r,z,r,w,C.rubber,M.matte,'x',22);
    const out=x+Math.sign(x)*(w*.52);g.cylinder(out,r,z,r*.69,.75,C.chrome,M.metal,'x',18);
    g.cylinder(out+Math.sign(x)*.44,r,z,r*.46,.9,C.black,M.matte,'x',18);
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;g.ellipsoid(out+Math.sign(x)*.9,r+Math.cos(a)*r*.45,z+Math.sin(a)*r*.45,.45,r*.16,r*.16,C.metal,M.metal,6,4)}
    g.cylinder(out+Math.sign(x)*.9,r,z,r*.15,.7,C.chrome,M.metal,'x',10);
    g.wheels.push({x,y:r,z,r,w,first,end:g.data.length});
  }
  // Swept shell with actual open wheel wells, not a dark decal over a solid body.
  // The added stations approximate the circular cutout with a conservative clearance.
  function archLoft(g,stations,axles,r,paint,base){
    const R=r+.48,points=stations.map(s=>s.z);
    const yAt=z=>Math.max(base,...axles.map(a=>Math.abs(a-z)<R?r+Math.sqrt(R*R-(a-z)**2):base));
    for(const a of axles){
      for(let j=0;j<=32;j++){
        const z=a+R*Math.cos(Math.PI*j/32);
        if(z>stations[0].z&&z<stations.at(-1).z)points.push(z);
      }
      // Smooth the narrow transition from rocker to fender opening.
      for(const d of [-R-.22,R+.22])if(a+d>stations[0].z&&a+d<stations.at(-1).z)points.push(a+d);
    }
    const sorted=[...new Set(points)].sort((a,b)=>a-b);
    const sections=sorted.map(z=>{
      const i=Math.max(0,Math.min(stations.length-2,stations.findIndex(s=>s.z>=z)-1));
      const a=stations[i],b=stations[i+1],u=clamp((z-a.z)/(b.z-a.z));
      const w=a.w+(b.w-a.w)*u,h=a.h+(b.h-a.h)*u,bot=yAt(z);
      return {z,w,h:Math.max(h,bot+.65),b:bot};
    });
    g.loft(sections,paint,M.paint);
  }
  function carAxles(l,truck=false,bus=false){return truck?[-l*.34,l*.23,l*.36]:[-l*(bus?.30:.31),l*.31]}
  const tyreWidth=w=>Math.max(3.0,w*.17);
  const wheelX=(W,t)=>W-t/2+.18;
  function passenger(car,p,paint){
    const g=new Mesh(),l=car.length*.98,w=Math.min(car.width*.96,l*p.width),h=l*p.height,W=w/2;
    const r=Math.min(w*.235,h*.27),bottom=r*.70,bodyTop=Math.max(h*p.deck,r*2+1.25),axles=carAxles(l),tire=tyreWidth(w);
    const stations=[[-.50,.77,.78],[-.47,.96,.93],[-.40,1,.99],[-.29,1,1],[-.05,1,1.02],[.18,1,1],[.37,.99,.96],[.46,.92,.89],[.50,.73,.77]];
    archLoft(g,stations.map(([z,k,hf])=>({z:z*l,w:W*k,h:bodyTop*hf})),axles,r,paint,bottom);
    g.box(0,r*.78,0,Math.max(2,w-2*tire-1.6),r*.8,l*.86,C.black,M.matte);
    const [f,fr,rr,re]=p.roof,roofW=W*p.roofWidth;
    const cabin=[{z:f*l,w:W*.83,h:bodyTop*.99,b:bodyTop*.91},{z:fr*l,w:roofW,h:h*.98,b:bodyTop*.92},{z:(fr*.6+rr*.4)*l,w:roofW*.99,h:h,b:bodyTop*.92},{z:rr*l,w:roofW*.98,h:h*.97,b:bodyTop*.92},{z:re*l,w:W*.83,h:bodyTop*.98,b:bodyTop*.92}];
    g.loft(cabin,C.glass,M.glass);
    // Painted roof cap with visible A/B/C pillars; windshield and side glass remain separate.
    g.loft([{z:(fr-.016)*l,w:roofW*.94,h:h*.974,b:h*.918},{z:fr*l,w:roofW,h:h*1.012,b:h*.935},{z:(fr*.6+rr*.4)*l,w:roofW*.99,h:h*1.022,b:h*.945},{z:rr*l,w:roofW*.96,h:h*.997,b:h*.932},{z:(rr+.014)*l,w:roofW*.9,h:h*.965,b:h*.917}],paint,M.paint);
    for(const s of [-1,1]){
      g.box(s*roofW*.96,(bodyTop+h)*.5,(fr*.24+rr*.76)*l,1.15,h-bodyTop-1.6,1.25,paint,M.paint);
      g.box(s*W*.99,bodyTop*.82,-l*.045,.65,.6,l*.048,C.chrome,M.metal);
      g.box(s*W*.99,bodyTop*.82,l*.217,.65,.6,l*.040,C.chrome,M.metal);
      g.ellipsoid(s*W*1.12,bodyTop*1.10,(f+.06)*l,w*.12,.85,1.55,paint,M.paint,10,5);
      g.box(s*W*.54,bodyTop*.83,-l*.487,w*.34,1.35,1.2,C.head,M.emissive);
      g.box(s*W*.58,bodyTop*.80,l*.487,w*.28,1.15,1.12,car.braking?color('#ff473b'):C.tail,M.emissive);
      for(const z of axles)wheel(g,s*wheelX(W,tire),z,r,tire);
    }
    g.box(0,bodyTop*.48,-l*.501,w*.58,1.65,.65,C.black,M.matte);
    for(let i=0;i<3;i++)g.box(0,bodyTop*.34+i*.52,-l*.509,w*.52,.14,.12,C.chrome,M.metal);
    g.box(0,bodyTop*.34,l*.501,w*.54,.7,.5,C.black,M.matte);
    g.box(0,bodyTop*.50,l*.505,w*.19,1.2,.23,color('#ddddcf'),M.matte); // blank license plate
    return {g,h,w,l};
  }
  function commercial(car,p,paint){
    const g=new Mesh(),l=car.length*.98,w=Math.min(car.width*.97,l*p.width),h=l*p.height,W=w/2,r=Math.min(w*.21,h*.21),axles=carAxles(l,p.truck,true),tire=tyreWidth(w);
    if(p.truck){
      const cabZ=-l*.32,cabL=l*.36,cargoZ=l*.13,cargoL=l*.57;
      g.box(0,r*1.1,0,Math.max(2,w-2*tire-1.6),r*.8,l*.91,C.black,M.matte);
      archLoft(g,[{z:-l*.50,w:W*.82,h:h*.73},{z:-l*.46,w:W*.98,h:h*.99},{z:-l*.22,w:W,h:h},{z:-l*.13,w:W*.93,h:h*.88}],axles,r,paint,r*.6);
      g.box(0,h*.72,-l*.496,w*.78,h*.29,.8,C.glass,M.glass);
      for(const s of [-1,1]){
        g.box(s*W*.987,h*.72,cabZ,.6,h*.25,cabL*.64,C.glass,M.glass);
        g.box(s*W*.998,h*.56,cabZ+.04*l,.55,.72,2.1,C.chrome,M.metal);
        g.box(s*(W+1.9),h*.69,-l*.415,.65,3.5,2.7,C.black,M.matte);
        g.box(s*(W+.85),h*.71,-l*.415,1.8,.44,.47,C.black,M.matte);
      }
      const floor=r*2+.68,top=h*.96;
      g.box(0,(floor+top)/2,cargoZ,w*.96,top-floor,cargoL,car.type==='fire'?color('#a62f32'):car.type==='utility'?paint:color('#b9bfc2'),M.paint);
      if(car.type==='truck'){
        for(const s of [-1,1]){
          g.box(s*W*.97,floor+.37,cargoZ,.38,.55,cargoL*.98,C.metal,M.metal);
          g.box(s*W*.97,top-.32,cargoZ,.35,.55,cargoL*.98,C.metal,M.metal);
          for(let k=1;k<5;k++)g.box(s*W*.97,(floor+top)/2,cargoZ+cargoL*(k/5-.5),.18,top-floor-.9,.2,color('#a3aaad'),M.metal);
        }
        g.box(0,(floor+top)/2,cargoZ+cargoL*.502,.38,top-floor-.6,.3,C.metal,M.metal);
      }
      g.box(0,h*.44,-l*.505,w*.68,h*.23,1,C.black,M.matte);
      for(let i=0;i<5;i++)g.box(0,h*.38+i*h*.028,-l*.515,w*.65,.36,.25,C.chrome,M.metal);
      for(const s of [-1,1])for(const z of axles)wheel(g,s*wheelX(W,tire),z,r,tire);
      if(car.type==='fire'){
        for(let i=0;i<3;i++)g.box(0,h*.985,cargoZ+(i-1)*cargoL*.28,w*.78,.9,cargoL*.25,C.metal,M.metal);
        for(const s of [-1,1])for(let i=0;i<3;i++)g.box(s*W*.98,(floor+top)/2,cargoZ+(i-1)*cargoL*.29,.6,top-floor-.8,cargoL*.24,C.metal,M.metal);
        for(const s of [-1,1])g.box(s*W*.99,floor+1,cargoZ,.5,.75,cargoL*.96,color('#f0d384'));
      }
    }else{
      archLoft(g,[{z:-l*.50,w:W*.83,h:h*.86},{z:-l*.47,w:W*.97,h:h*.98},{z:-l*.36,w:W,h:h},{z:l*.38,w:W,h:h},{z:l*.47,w:W*.95,h:h*.98},{z:l*.50,w:W*.85,h:h*.9}],axles,r,paint,r*.65);
      g.box(0,r*.8,0,Math.max(2,w-2*tire-1.6),r*.8,l*.86,C.black,M.matte);
      g.box(0,h*.67,-l*.496,w*.80,h*.44,.65,C.glass,M.glass);
      g.box(0,h*.68,l*.497,w*.72,h*.33,.65,C.glass,M.glass);
      for(const s of [-1,1])for(let i=0;i<8;i++)g.box(s*W*1.005,h*.70,-l*.37+i*l*.105,.65,h*.35,l*.088,C.glass,M.glass);
      for(const s of [-1,1])for(const z of axles)wheel(g,s*wheelX(W,tire),z,r,tire);
      g.box(0,h*.97,l*.10,w*.48,h*.07,l*.29,C.white,M.metal);
    }
    for(const s of [-1,1]){g.box(s*W*.64,h*.30,-l*.505,w*.22,1.5,.9,C.head,M.emissive);g.box(s*W*.72,h*.29,l*.505,w*.17,1.7,.9,C.tail,M.emissive)}
    return {g,h,w,l};
  }
  function panel(g,id,build){const first=g.data.length;build();g.parts.push({id,first,end:g.data.length});}
  function vehicleMesh(car){
    const p=PROFILES[car.type]||PROFILES.sedan,paint=color(car.color||'#a7b3b9'),out=p.box||p.truck?commercial(car,p,paint):passenger(car,p,paint);
    const {g,h,w,l}=out,W=w/2;
    // Narrow, independent bumper covers and door skins, with a paint-matched seam.
    const bottom=Math.max(...g.wheels.map(w=>w.r))*2+.62;
    const frontY=p.truck?h*.35:Math.max(h*.31,2.4),rearY=p.truck?h*.32:Math.max(h*.29,2.4);
    panel(g,'front-bumper',()=>g.box(0,frontY,-l*.505,w*.73,Math.min(1.05,h*.10),.55,paint,M.paint));
    panel(g,'rear-bumper',()=>g.box(0,rearY,l*.505,w*.73,Math.min(1.05,h*.10),.55,paint,M.paint));
    if(!p.truck&&!p.box)for(const side of [-1,1]){
      const cy=Math.max(bottom+.14,h*.52),z=-l*.018;
      panel(g,side<0?'left-door':'right-door',()=>g.box(side*W*.99,cy,z,.22,.85,l*.23,paint,M.paint));
      // Subtle shut lines are above the wheel wells.
      for(const q of [-.135,.098])g.box(side*W*.996,cy+.2,q*l,.13,.8,.18,C.black,M.matte);
    }
    if(car.type==='police'||car.type==='ambulance'||car.type==='fire'||car.type==='utility'){
      const stripe=car.type==='police'?color('#356397'):car.type==='ambulance'?color('#c33a3a'):car.type==='fire'?color('#d5b66b'):color('#e6bc53');
      for(const s of [-1,1])g.box(s*W*1.006,Math.max(h*.55,...g.wheels.map(w=>w.r*2+1.1)),0,.37,1.05,l*.80,stripe,M.matte);
      g.box(0,h+1.15,-l*.16,w*.64,1.1,2.7,C.black,M.matte);
      g.box(-w*.18,h+1.95,-l*.16,w*.26,.95,2.6,car.type==='utility'?color('#ffa32c'):color('#3379ee'),M.emissive);
      g.box(w*.18,h+1.95,-l*.16,w*.26,.95,2.6,car.type==='police'?color('#f64a3b'):car.type==='utility'?color('#ffa32c'):color('#3379ee'),M.emissive);
    }
    return out;
  }
  // The collision solver supplies a persistent displacement cage (4×4×5).
  // Trilinear binding keeps the original unbadged body and its panel details together.
  function cageOffset(d,x,y,z){
    const v=[clamp(x*.5+.5)*3,clamp(y)*3,clamp(z*.5+.5)*4],lo=v.map(Math.floor),hi=lo.map((a,i)=>Math.min(a+1,i===2?4:3)),f=v.map((a,i)=>a-lo[i]),out=[0,0,0];
    for(let k=0;k<8;k++){
      const n=[0,1,2].map(i=>k&(1<<i)?hi[i]:lo[i]),w=[0,1,2].reduce((a,i)=>a*(k&(1<<i)?f[i]:1-f[i]),1),idx=((n[2]*4+n[1])*4+n[0])*3;
      for(let j=0;j<3;j++)out[j]+=d[idx+j]*w;
    }
    return out;
  }
  function damagedVehicle(car,state){
    const out=vehicleMesh(car),{data,wheels}=out.g,deformation=state.deformation;
    if(!deformation)return out;
    const W=out.w/2,L=out.l/2,H=out.h;
    for(let i=0;i<data.length;i+=10){
      if(wheels.some(w=>i>=w.first&&i<w.end))continue; // tyres and rims never stretch with body
      const x=data[i],y=data[i+1],z=data[i+2];
      const delta=cageOffset(deformation,x/W,y/H,z/L).map((v,j)=>v*[W,H,L][j]);
      // Preserve the swept tyre volume: near a wheel well only the visible upper
      // shell may bend. Bound each motion by its distance to the tyre cylinder.
      let k=1;
      for(const w of wheels){
        const axial=Math.max(0,Math.abs(x-w.x)-w.w*.5),
          radial=Math.max(0,Math.hypot(y-w.y,z-w.z)-w.r-.30),dist=Math.hypot(axial,radial);
        if(dist<2.1)k=Math.min(k,clamp((dist-.15)/2));
        if(dist<Math.hypot(...delta)+.4)k=Math.min(k,Math.max(0,dist-.25)/(Math.hypot(...delta)||1));
      }
      data[i]=x+delta[0]*k;data[i+1]=Math.max(.12,y+delta[1]*k);data[i+2]=z+delta[2]*k;
      const strain=Math.hypot(...delta)*k/Math.max(1,W*.45);
      if(data[i+9]===M.paint&&strain>.06){const shade=1-clamp(strain)*.27;for(let j=6;j<9;j++)data[i+j]*=shade;}
    }
    // Recompute face normals on deformed coachwork (wheel normals remain radial).
    for(let i=0;i<data.length;i+=30){
      if(wheels.some(w=>i>=w.first&&i<w.end))continue;
      const a=data.slice(i,i+3),b=data.slice(i+10,i+13),c=data.slice(i+20,i+23),n=norm(cross(sub(b,a),sub(c,a)));
      const original=data.slice(i+3,i+6),sign=dot(original,n)<0?-1:1;
      if(Math.hypot(...n)>.5)for(let q=0;q<3;q++)for(let j=0;j<3;j++)data[i+q*10+3+j]=sign*n[j];
    }
    const removed=new Set(state.detached||[]);
    if(removed.size){
      const ranges=[...wheels.map((w,i)=>({...w,id:'wheel-'+i})),...out.g.parts].filter(w=>removed.has(w.id));
      for(const w of ranges)for(let i=w.first;i<w.end;i+=30){
        // Keep the vertex range stable for validation, but degenerate the removed triangles.
        for(let j=0;j<3;j++)for(let q=0;q<3;q++)data[i+q*10+j]=0;
      }
    }
    return out;
  }
  function debrisMesh(kind,tint){
    const g=new Mesh(),co=color(tint||'#9ea7ae');
    if(kind==='wheel'){
      g.cylinder(0,0,0,1.0,.62,C.rubber,M.matte,'x',18);g.cylinder(0,0,0,.62,.68,C.chrome,M.metal,'x',14);g.cylinder(0,0,0,.28,.73,C.black,M.matte,'x',12);
    }else if(kind==='panel'){
      g.quad([-1.3,-.08,-1.],[1.2,.23,-.76],[.8,.4,.85],[-1.1,-.28,1.1],co,M.paint);
      g.quad([-1.1,-.28,1.1],[.8,.4,.85],[1.2,.23,-.76],[-1.3,-.08,-1.],C.metal,M.metal);
    }else if(kind==='glass'){
      g.tri([-1.,0,-.8],[.8,.14,-.3],[-.3,.25,.95],color('#a9d8e6'),M.glass);
      g.tri([-.3,.25,.95],[.8,.14,-.3],[-1.,0,-.8],color('#7db6cf'),M.glass);
    }else if(kind==='spark'){
      g.box(0,0,0,.35,.3,2.1,color('#ffba51'),M.emissive);
    }else if(kind==='dust'||kind==='smoke'){
      g.ellipsoid(0,0,0,1.0,.72,1.0,color(kind==='smoke'?'#777b80':'#a79884'),M.matte,10,6);
    }else{
      g.box(0,0,0,1.15,.42,.76,co,M.metal);
    }
    return g;
  }
  // The letters are real planar geometry, attached to the facade (not a billboard).
  const GLYPHS={
    '1':['010','110','010','010','010','010','111'],
    '0':['01110','11011','10001','10001','10001','11011','01110'],
    'Б':['11111','10000','10000','11110','10001','10001','11110'],
    'I':['111','010','010','010','010','010','111'],
    'T':['11111','00100','00100','00100','00100','00100','00100'],
    'к':['00000','00000','10010','10100','11000','10100','10010'],
    'л':['00000','00000','00110','01010','01010','01010','10010'],
    'а':['00000','00000','01110','00001','01111','10001','01111'],
    'с':['00000','00000','01111','10000','10000','10000','01111'],
    'A':['01110','10001','10001','11111','10001','10001','10001'],
    'C':['01111','10000','10000','10000','10000','10000','01111'],
    'E':['11111','10000','10000','11110','10000','10000','11111'],
    'H':['10001','10001','10001','11111','10001','10001','10001'],
    'F':['11111','10000','10000','11110','10000','10000','10000'],
    'M':['10001','11011','10101','10101','10001','10001','10001'],
    'R':['11110','10001','10001','11110','10100','10010','10001'],
    'K':['10001','10010','10100','11000','10100','10010','10001'],
    'O':['01110','10001','10001','10001','10001','10001','01110'],
    'L':['10000','10000','10000','10000','10000','10000','11111'],
    'Y':['10001','10001','01010','00100','00100','00100','00100'],
    ' ':['00','00','00','00','00','00','00']
  };
  function facadeText(g,text,x,y,z,tint=color('#f2f1e7')){
    const glyphs=[...text].map(ch=>GLYPHS[ch]||GLYPHS[' ']),unit=1.16;
    const total=glyphs.reduce((n,a)=>n+a[0].length+1,0)-1;
    let left=x-total*unit/2;
    for(const rows of glyphs){
      rows.forEach((row,j)=>[...row].forEach((on,i)=>{
        if(on==='1')g.box(left+(i+.5)*unit,y+(3-j)*unit,z,unit*.99,unit*.99,.28,tint,M.emissive);
      }));
      left+=(rows[0].length+1)*unit;
    }
  }
  const WORLD_EDGE=1450, ROAD_SPAN=WORLD_EDGE*2;
  function sculptureLimb(g,a,b,radius,tint,material=M.matte){
    const center=a.map((v,i)=>(v+b[i])/2),direction=norm(sub(b,a)),side=norm(cross(direction,Math.abs(direction[1])>.9?[1,0,0]:[0,1,0])),back=cross(direction,side),half=Math.hypot(...sub(b,a))*.55;
    const point=(u,v)=>center.map((x,i)=>x+direction[i]*half*Math.cos(v)+radius*Math.sin(v)*(side[i]*Math.cos(u)+back[i]*Math.sin(u)));
    for(let i=0;i<10;i++)for(let j=0;j<7;j++){
      const u=i*Math.PI/5,v=j*Math.PI/7,uu=(i+1)*Math.PI/5,vv=(j+1)*Math.PI/7;
      g.quad(point(u,v),point(uu,v),point(uu,vv),point(u,vv),tint,material);
    }
  }
  function ornamentRing(g,x,y,z,r,thickness,tint){
    const point=(u,v)=>[x+(r+thickness*Math.cos(v))*Math.cos(u),y+(r+thickness*Math.cos(v))*Math.sin(u),z+thickness*Math.sin(v)];
    for(let i=0;i<28;i++)for(let j=0;j<8;j++){
      const a=i*Math.PI/14,b=j*Math.PI/4,aa=(i+1)*Math.PI/14,bb=(j+1)*Math.PI/4;
      g.quad(point(a,b),point(aa,b),point(aa,bb),point(a,bb),tint,M.metal);
    }
  }
  function buildPark(c){
    const g=new Mesh(),lawn=color(c.temp_c<=0&&c.precip_mm>0?'#dce4df':'#83b260'),path=color('#d4c6a9'),border=color('#a8b69d'),stone=color('#e8e2d4'),bronze=color('#b48e50'),wood=color('#a67b4c'),water=color('#46bdcf'),dark=color('#50625d');
    for(const side of [-1,1]){
      const x=d=>side*d;
      // The rectangular garden fits the gap left by the disabled crossroad.
      g.flat(x(218),0,264,154,.075,lawn,M.grass);
      g.flat(x(218),0,264,17,.14,path,M.concrete);
      for(const z of [-71,71])g.flat(x(218),z,262,8,.14,path,M.concrete);
      for(const d of [93,343])g.flat(x(d),0,8,145,.145,path,M.concrete);
      for(const d of [140,215,290]){
        g.flat(x(d),0,10,140,.15,path,M.concrete);
        g.disc(x(d),.18,0,26,26,path,M.concrete,36);
        g.disc(x(d),.205,0,21,21,color('#d6c6a9'),M.concrete,36);
      }
      // Decorative circular fountain with a shallow blue basin and an original carved centre column.
      const fx=x(215);
      g.cylinder(fx,1.35,0,20,2.7,border,M.matte,'y',36);
      g.cylinder(fx,2.73,0,17.4,.28,water,M.glass,'y',36);
      // Rim above the water made of an annular band, so the water stays visible.
      for(let i=0;i<36;i++){
        const a=i*Math.PI/18,b=(i+1)*Math.PI/18;
        g.quad([fx+17.4*Math.cos(a),3.1,17.4*Math.sin(a)],[fx+20*Math.cos(a),3.1,20*Math.sin(a)],[fx+20*Math.cos(b),3.1,20*Math.sin(b)],[fx+17.4*Math.cos(b),3.1,17.4*Math.sin(b)],stone);
      }
      g.cylinder(fx,4.4,0,3.8,3.4,stone,M.matte,'y',24);g.cylinder(fx,8,0,1.4,7,stone,M.matte,'y',16);
      g.cylinder(fx,11.8,0,6.1,1.5,stone,M.matte,'y',24);g.cylinder(fx,12.65,0,4.8,.22,water,M.glass,'y',24);
      g.cylinder(fx,15.2,0,.62,5.1,color('#a3eef5'),M.glass,'y',10);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        for(let j=0;j<=4;j++){
          const u=j/4,r=2+u*12,y=12.8+Math.sin(u*Math.PI)*4-u*9.5;
          g.ellipsoid(fx+Math.cos(a)*r,y,Math.sin(a)*r,.47,.68,.47,color('#b5eef6'),M.glass,6,4);
        }
      }
      // Original marble monument: stylized standing figure, not a copy of a real statue.
      const sx=x(140);
      g.box(sx,1.15,0,20,2.3,18,stone);g.box(sx,3.55,0,15,2.5,13,border);g.box(sx,7.1,0,11,4.8,10,stone);g.box(sx,9.95,0,13,.9,12,stone);
      const sy=10.4;
      const tint=side<0?stone:color('#d5c9ad');
      g.ellipsoid(sx,sy+10.3,0,3.1,5.5,2.2,tint,M.matte,12,8);
      g.ellipsoid(sx,sy+15.2,0,2.15,2.6,2.0,tint,M.matte,12,8);
      g.ellipsoid(sx,sy+12.6,0,4.1,1.9,2.0,tint,M.matte,12,7);
      sculptureLimb(g,[sx-1.6,sy+7.5,0],[sx-2.1,sy+.6,0],1.45,tint);
      sculptureLimb(g,[sx+1.6,sy+7.5,0],[sx+2.6,sy+.7,1.0],1.45,tint);
      for(const a of [-1,1])g.ellipsoid(sx+a*2.35,sy+.55,a>0?1:.1,1.65,.62,2.0,tint,M.matte,12,6);
      sculptureLimb(g,[sx-3.1,sy+12.6,0],[sx-5.8,sy+9.0,1.5],1.05,tint);
      sculptureLimb(g,[sx-5.8,sy+9,1.5],[sx-4,sy+7,2],.85,tint);
      sculptureLimb(g,[sx+3.1,sy+12.6,0],[sx+6,sy+13,1.2],1.1,tint);
      sculptureLimb(g,[sx+6,sy+13,1.2],[sx+7.5,sy+17,1.6],.85,tint);
      g.ellipsoid(sx+7.5,sy+17.3,1.6,.88,1,.85,tint,M.matte,10,6);
      g.box(sx,7.1,5.12,6.0,2.5,.22,bronze,M.metal);
      for(const q of [-1,1])g.box(sx+q*7.5,2.5,6.5,1.6,.6,1.6,c.is_night?color('#fff4ca'):dark,c.is_night?M.emissive:M.metal);
      // A second sculpture, an abstract bronze ring and floating sphere.
      const ax=x(290);
      g.cylinder(ax,1.2,0,12,2.4,stone,M.matte,'y',24);
      g.cylinder(ax,4.4,0,7.2,4.2,dark,M.matte,'y',24);g.cylinder(ax,6.7,0,8.5,.65,stone,M.matte,'y',24);
      ornamentRing(g,ax,16.3,0,9.4,1.35,bronze);
      g.ellipsoid(ax,16.3,0,4.5,4.5,4.5,color('#79c4b8'),M.metal,18,12);
      for(const q of [-1,1])g.box(ax+q*6.8,2.5,5.8,1.6,.6,1.6,c.is_night?color('#ffdba3'):dark,c.is_night?M.emissive:M.metal);
      // Symmetric planted beds, trees, benches, and warm bollard lamps.
      for(const z of [-48,48]){
        for(const d of [115,175,254,320]){
          const tx=x(d);
          g.disc(tx,.16,z,12,10,color('#5f9448'),M.grass,20);
          g.cylinder(tx,6.3,z,1.35,12.6,color('#796044'),M.matte,'y',10);
          const leaf=['#5b943c','#79b84d','#44894a','#91c657'][Math.floor(d/45)%4];
          for(let k=0;k<4;k++){
            const angle=k*2.4;g.ellipsoid(tx+Math.cos(angle)*3.9,14+(k%2)*3,z+Math.sin(angle)*3.9,6.8,7.1,6.8,color(leaf),M.grass,12,7);
          }
        }
        for(const d of [140,215,290]){
          const bx=x(d),bz=z*.7;
          g.box(bx,2.8,bz,14,1.15,3.8,wood);g.box(bx,4.4,bz+Math.sign(z)*1.8,14,2.4,.95,wood);
          for(const k of [-5,5])g.box(bx+k,1.55,bz,.88,3.1,3.8,dark,M.metal);
          const flower=color(d===140?'#f4afcf':d===215?'#ffcf76':'#bd9cff');
          for(let i=0;i<7;i++){
            const a=i*2*Math.PI/7;
            const xx=bx+Math.cos(a)*8,zz=z+Math.sin(a)*4.5;
            g.ellipsoid(xx,1.7,zz,2.0,1.4,1.9,color('#517f47'),M.grass,8,5);
            g.ellipsoid(xx,2.9,zz,1.35,.86,1.35,flower,M.matte,8,5);
          }
        }
        for(const d of [165,265]){
          const lx=x(d),lz=z*.92;
          g.cylinder(lx,1.4,lz,2.1,2.8,dark,M.metal,'y',12);g.cylinder(lx,7.7,lz,.65,13.2,dark,M.metal,'y',12);
          g.cylinder(lx,14.4,lz,1.5,2.8,c.is_night?color('#fff0b5'):stone,c.is_night?M.emissive:M.matte,'y',12);
          g.cylinder(lx,16,lz,1.8,.75,dark,M.metal,'y',12);
        }
      }
    }
    return g;
  }
  function buildEnvironment(c,lite=false){
    const g=new Mesh(),grass=c.temp_c<=0&&c.precip_mm>0?color('#d5dedb'):C.grass,road=c.precip_mm>0?mix(C.asphalt,color('#344148'),.30):C.asphalt;
    // Urban land becomes paved blocks rather than a giant lawn; parks are separate meshes.
    g.flat(0,0,ROAD_SPAN,ROAD_SPAN,0,c.has_amenity?color('#62696c'):grass,c.has_amenity?M.concrete:M.grass);
    if(c.has_amenity){
      const paving=color('#666e72');
      for(const sx of [-1,1])for(const sz of [-1,1]){
        g.flat(sx*244,sz*244,318,318,.032,paving,M.concrete);
        // Footpaths and narrow pedestrian alleys behind the rows of shops.
        g.flat(sx*189,sz*245,7,310,.047,color('#92999a'),M.concrete);
        g.flat(sx*245,sz*189,310,7,.047,color('#92999a'),M.concrete);
      }
    }
    g.flat(0,0,132,ROAD_SPAN,.10,road,M.road);
    if(c.has_junction){g.flat(-WORLD_EDGE/2-33,0,WORLD_EDGE-66,132,.12,road,M.road);g.flat(WORLD_EDGE/2+33,0,WORLD_EDGE-66,132,.12,road,M.road);}
    const sidewalk=(x,z,w,l)=>{g.box(x,1.05,z,w,1.9,l,C.concrete,M.concrete);for(let t=-l/2+12;t<l/2;t+=18)g.flat(x,z+t,w,.26,2.04,color('#888e88'));for(let t=-w/2+10;t<w/2;t+=18)g.flat(x+t,z,.26,l,2.05,color('#888e88'));};
    for(const s of [-1,1]){
      if(c.has_junction)for(const t of [-1,1]){sidewalk(s*75,t*(WORLD_EDGE+76)/2,17,WORLD_EDGE-76);sidewalk(t*(WORLD_EDGE+76)/2,s*75,WORLD_EDGE-76,17)}
      else sidewalk(s*75,0,17,ROAD_SPAN);
      const curb=(x,z,w,l)=>g.box(x,.80,z,w,1.4,l,C.curb,M.concrete);
      if(c.has_junction)for(const t of [-1,1]){curb(s*67,t*(WORLD_EDGE+74)/2,3,WORLD_EDGE-74);curb(t*(WORLD_EDGE+74)/2,s*67,WORLD_EDGE-74,3)}
      else curb(s*67,0,3,ROAD_SPAN);
    }
    for(let z=-WORLD_EDGE+8;z<WORLD_EDGE;z+=26){if(!c.has_junction||Math.abs(z)>78)g.flat(0,z,2.4,14,.21,C.white);if(c.has_junction&&Math.abs(z)>78)g.flat(z,0,14,2.4,.22,C.white)}
    for(const s of [-1,1]){
      if(c.has_junction)for(const t of [-1,1]){g.flat(s*61,t*(WORLD_EDGE+82)/2,1.35,WORLD_EDGE-82,.23,C.white);g.flat(t*(WORLD_EDGE+82)/2,s*61,WORLD_EDGE-82,1.35,.24,C.white)}
      else g.flat(s*61,0,1.35,ROAD_SPAN,.23,C.white);
    }
    if(c.has_crossing){
      const zebra=(z,turn=false)=>{for(let k=-55;k<=55;k+=11)if(turn)g.flat(z,k,20,6,.29,C.white);else g.flat(k,z,6,20,.29,C.white)};
      if(c.has_junction)for(const s of [-82,82]){zebra(s);zebra(s,true);g.flat(0,s*1.17,128,2.8,.30,C.white);g.flat(s*1.17,0,2.8,128,.30,C.white)}
      else zebra(4);
    }
    if(c.has_bump)for(let k=-60;k<60;k+=12)g.box(k,.9,132,12,1.5,8,k%24===0?color('#d5b046'):color('#2d3335'),M.matte);
    function tree(x,z,seed){
      g.disc(x,.045,z,15,12,mix(grass,color('#33442b'),.35));g.cylinder(x,10,z,2.35,20,color('#6d6251'));
      const shades=['#647d4d','#789256','#829a64'].map(color);
      for(let i=0;i<(lite?3:5);i++){const a=seed+i*2.39;g.ellipsoid(x+Math.cos(a)*6,23+(i%3)*3,z+Math.sin(a)*6,10,11,10,shades[i%3],M.grass,lite?8:12,lite?5:7)}
    }
    const trees=c.has_junction?[[-174,154],[166,-157],[166,160],[-169,-171]]:[[-161,-151],[153,-145],[-167,151],[155,148],[151,16]];
    trees.forEach(([x,z],i)=>{if(!c.has_amenity)tree(x,z,i+.3)});
    for(const side of [-1,1])for(let n=0;n<4;n++){
      const d=(c.has_amenity?485:285)+n*179;
      const verge=c.has_amenity?89:112;tree(side*verge,d,1+n);tree(side*verge,-d,2+n);
      if(c.has_junction){tree(d,side*verge,3+n);tree(-d,side*verge,4+n);}
    }
    function lamp(x,z,turn){
      g.box(x,1.8,z,6,3.6,6,color('#6d7675'));g.cylinder(x,17,z,1.35,34,color('#7e898c'),M.metal,'y',10);
      const dx=turn?0:-Math.sign(x),dz=turn?-Math.sign(z):0;
      g.box(x+dx*4,33,z+dz*4,turn?2:9,1.5,turn?9:2,color('#7e898c'),M.metal);
      g.box(x+dx*8,32.7,z+dz*8,7,1.5,4,c.is_night?color('#ffe7b0'):C.white,c.is_night?M.emissive:M.matte);
    }
    for(let d=116;d<WORLD_EDGE-30;d+=200)for(const side of [-1,1])for(const direction of [-1,1]){lamp(side*83,direction*d,false);if(c.has_junction)lamp(direction*d,side*83,true);}

    return g;
  }
  // Four independent sites use local coordinates, with their facades oriented to the road.
  const CITY=[
    {x:-132,z:-132,yaw:0,w:78,l:63,h:34,name:'10Б IT класс',wall:'#c0b9a7',neon:'#8df8ff'},
    {x:132,z:-132,yaw:0,w:78,l:63,h:52,name:'HOTEL',wall:'#929fa8',neon:'#f9a0ff'},
    {x:-132,z:132,yaw:180,w:78,l:63,h:31,name:'MARKET',wall:'#a6af9d',neon:'#a3ffc0'},
    {x:132,z:132,yaw:180,w:78,l:63,h:46,name:'CITY',wall:'#b5a99e',neon:'#ffbf88'}
  ];
  const shops=['CAFE','METRO','HOTEL','MARKET','CITY','MART','CAFE','HOTEL'];
  const SIGN_COLORS=['#77edff','#ff7db7','#ffc85d','#ac9bff','#7dffae','#79b1ff','#ff866e','#e5f876'];
  const districtTint=(x,z,inner=false)=>{
    const base=x<0?(z<0?0:4):(z<0?1:2);
    const row=Math.min(2,Math.max(0,Math.round((Math.max(Math.abs(x),Math.abs(z))-132)/94)));
    const horizontal=Math.abs(x)>Math.abs(z);
    return SIGN_COLORS[(base+row*(horizontal?3:2)+(row&&horizontal?1:0)+(inner?3:0))%SIGN_COLORS.length];
  };
  for(const b of CITY)b.neon=districtTint(b.x,b.z);
  // Continuous street walls: two more properties per corner and street direction.
  for(const sx of [-1,1])for(const sz of [-1,1])for(let row=1;row<=2;row++){
    const d=132+row*94;
    const i=(sx>0?4:0)+(sz>0?2:0)+row-1;
    const config={w:77,l:64,h:34+((i*3+row*5)%4)*8,name:shops[i],wall:['#bec5d0','#d3c5b7','#b8c5bd','#a9b5c8'][i%4],outer:true};
    CITY.push({...config,x:sx*132,z:sz*d,yaw:sx<0?90:-90,neon:districtTint(sx*132,sz*d)});
    CITY.push({...config,x:sx*d,z:sz*132,yaw:sz<0?0:180,neon:districtTint(sx*d,sz*132),name:shops[(i+3)%shops.length],h:30+((i+row)%4)*10});
  }
  // Inner buildings fill the depth of each block without covering the road.
  for(const sx of [-1,1])for(const sz of [-1,1])CITY.push({x:sx*232,z:sz*232,yaw:sz<0?0:180,w:84,l:81,h:58+(sx===sz?12:0),name:'CITY',wall:'#9099a6',neon:districtTint(sx*232,sz*232,true),outer:true,inner:true});
  // Peripheral urban blocks extend the central diorama without introducing
  // extra traffic lanes or changing the semantic infrastructure feature.
  const CITY_COORDS=[132,232,332,464,604,744,884,1024,1164,1304];
  const hash2=(x,z)=>{let n=Math.imul(x|0,374761393)^Math.imul(z|0,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296};
  function districtLots(junction){
    const lots=[];
    for(const sx of [-1,1])for(const sz of [-1,1])for(const cx of CITY_COORDS)for(const cz of CITY_COORDS){
      const x=sx*cx,z=sz*cz,random=hash2(x,z);
      const w=cx<=332?70:84+Math.floor(random*26),l=cz<=332?70:82+Math.floor(hash2(z,x)*25);
      if(CITY.some(b=>{
        const turn=Math.abs(b.yaw%180)===90, bw=turn?b.l:b.w,bl=turn?b.w:b.l;
        return Math.abs(x-b.x)<(w+bw)/2+13&&Math.abs(z-b.z)<(l+bl)/2+13;
      }))continue;
      lots.push({x,z,w,l,h:34+Math.floor(random*7)*13,random,green:random<.055&&Math.max(cx,cz)>450});
    }
    if(!junction)for(const sx of [-1,1])for(const cx of CITY_COORDS.filter(x=>x>=464)){
      const x=sx*cx,z=0,random=hash2(x,z);lots.push({x,z,w:94,l:82,h:40+Math.floor(random*5)*15,random,green:false});
    }
    return lots;
  }
  function windowFace(g,x,y,z,w,h,axis,c,m=M.glass){
    if(axis==='front')g.quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],c,m);
    if(axis==='back')g.quad([x+w/2,y-h/2,z],[x-w/2,y-h/2,z],[x-w/2,y+h/2,z],[x+w/2,y+h/2,z],c,m);
    if(axis==='right')g.quad([x,y-h/2,z+w/2],[x,y-h/2,z-w/2],[x,y+h/2,z-w/2],[x,y+h/2,z+w/2],c,m);
    if(axis==='left')g.quad([x,y-h/2,z-w/2],[x,y-h/2,z+w/2],[x,y+h/2,z+w/2],[x,y+h/2,z-w/2],c,m);
  }
  const buildingColors=['#bac0c0','#a2adae','#b5a69a','#959da5','#c6bdac','#b6c1b6','#a8aba9'];
  function urbanBuilding(g,night,b,lite){
    const {x,z,w,l,h,random,green}=b;
    g.flat(x,z,w+17,l+17,.045,color('#a0a29b'),M.concrete);
    if(green){
      g.flat(x,z,w-4,l-4,.055,color('#64874f'),M.grass);
      g.flat(x,z,8,l-4,.065,color('#c0b9a7'),M.concrete);g.flat(x,z,w-4,8,.066,color('#c0b9a7'),M.concrete);
      for(const dx of [-w*.28,w*.28])for(const dz of [-l*.29,l*.29]){
        g.cylinder(x+dx,5,z+dz,1.3,10,color('#76624d'),M.matte,'y',6);
        g.ellipsoid(x+dx,14,z+dz,6,9,6,color('#5f8350'),M.grass,8,5);
      }
      return;
    }
    const co=color(buildingColors[Math.floor(random*buildingColors.length)]),roof=color('#515a60'),base=color('#555e62');
    // Concrete podium, shadow recessed at the base, façade, roof rim and HVAC.
    g.flat(x+2,z+2,w+5,l+5,.055,color('#454b4d'),M.concrete);
    g.box(x,2,z,w+1,4,l+1,base,M.concrete);
    g.box(x,(h+4)/2,z,w,h-4,l,co,M.wall);
    g.box(x,h+1.15,z,w+2,2.3,l+2,roof,M.concrete);
    g.box(x-w*.18,h+3.8,z+l*.15,w*.22,4,l*.19,color('#757f83'),M.metal);
    if(random>.71)g.box(x+w*.24,h+6.0,z-l*.19,2,9,2,color('#697377'),M.metal);
    const close=Math.max(Math.abs(x),Math.abs(z))<680&&!lite,vertical=close?12:19;
    const windowColor=color('#405563'),warm=color(random>.5?'#e1ba7d':'#b0c1c6');
    for(let y=10;y<h-5;y+=vertical){
      const t=hash2(x+Math.round(y),z);
      for(const end of [-1,1]){
        const face=end>0?'front':'back',side=end>0?'right':'left';
        if(close){
          for(let dx=-w/2+8;dx<w/2-4;dx+=12){
            windowFace(g,x+dx,y,z+end*(l/2+.065),8,7.4,face,windowColor);
            if(hash2(x+dx+Math.round(y),z+end)>.58)windowFace(night,x+dx,y,z+end*(l/2+.095),7.4,6.6,face,warm,M.emissive);
          }
          for(let dz=-l/2+8;dz<l/2-4;dz+=12){
            windowFace(g,x+end*(w/2+.065),y,z+dz,8,7.4,side,windowColor);
            if(hash2(x+end,z+dz+Math.round(y))>.64)windowFace(night,x+end*(w/2+.095),y,z+dz,7.4,6.6,side,warm,M.emissive);
          }
        }else{
          windowFace(g,x,y,z+end*(l/2+.075),w*.79,6,face,windowColor);
          windowFace(g,x+end*(w/2+.075),y,z,l*.79,6,side,windowColor);
          if(t>.42){
            windowFace(night,x+w*.14,y,z+end*(l/2+.1),w*.36,4.8,face,warm,M.emissive);
            windowFace(night,x+end*(w/2+.1),y,z-l*.14,l*.36,4.8,side,warm,M.emissive);
          }
        }
      }
    }
  }
  function makeDistrict(junction,lite=false){
    const chunks=new Map();
    for(const b of districtLots(junction)){
      const key=Math.floor(b.x/350)+':'+Math.floor(b.z/350);
      if(!chunks.has(key))chunks.set(key,{mesh:new Mesh(),night:new Mesh(),minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,h:0,count:0});
      const c=chunks.get(key);urbanBuilding(c.mesh,c.night,b,lite);
      c.minX=Math.min(c.minX,b.x-b.w*.5-10);c.maxX=Math.max(c.maxX,b.x+b.w*.5+10);
      c.minZ=Math.min(c.minZ,b.z-b.l*.5-10);c.maxZ=Math.max(c.maxZ,b.z+b.l*.5+10);c.h=Math.max(c.h,b.h+12);c.count++;
    }
    return [...chunks.values()].map(c=>({...c,center:[(c.minX+c.maxX)/2,c.h/2,(c.minZ+c.maxZ)/2],radius:Math.hypot((c.maxX-c.minX)/2,c.h/2,(c.maxZ-c.minZ)/2)+3}));
  }
  function appendMesh(dst,src,x=0,z=0,angle=0){
    const c=Math.cos(angle),s=Math.sin(angle),data=src.data,d=dst.data;
    for(let i=0;i<data.length;i+=10)d.push(x+c*data[i]+s*data[i+2],data[i+1],z-s*data[i]+c*data[i+2],
      c*data[i+3]+s*data[i+5],data[i+4],-s*data[i+3]+c*data[i+5],data[i+6],data[i+7],data[i+8],data[i+9]);
  }
  function frustumPlanes(m){
    const planes=[];
    for(let i=0;i<3;i++)for(const s of [-1,1]){
      const p=[m[3]+s*m[i],m[7]+s*m[4+i],m[11]+s*m[8+i],m[15]+s*m[12+i]];
      const n=Math.hypot(p[0],p[1],p[2])||1;planes.push(p.map(x=>x/n));
    }return planes;
  }
  const visibleSphere=(planes,p,r)=>planes.every(n=>n[0]*p[0]+n[1]*p[1]+n[2]*p[2]+n[3]>=-r);
  function sceneQuality(mobile){
    return mobile?{mobile:true,dpr:1.55,width:960,height:640,interval:33,margin:340,cache:72,particles:65}
      :{mobile:false,dpr:2.4,width:1920,height:1080,interval:16,margin:580,cache:150,particles:Infinity};
  }
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  const stage=(t,a,b)=>smooth((t-a)/(b-a));
  function constructionState(t){
    t=clamp(t,0,5);
    return {t,foundation:stage(t,.35,.9),scaffold:stage(t,.6,1.45)*(1-stage(t,3.8,4.55)),walls:stage(t,1.05,3.02),roof:stage(t,2.85,3.35),signs:stage(t,3.25,3.75),neon:stage(t,3.45,3.95),workers:t<4.96};
  }
  function cityParts(b,lite=false){
    if(lite&&b.outer){
      const base=new Mesh(),walls=new Mesh(),roof=new Mesh(),signs=new Mesh(),nightWindows=new Mesh(),frame=new Mesh(),decks=new Mesh();
      const {w:W,l:L,h:H}=b,glow=color(b.neon),dark=color('#454f55'),glass=color('#415a6c');
      base.box(0,.8,0,W+9,1.6,L+9,color('#999b96'),M.concrete);
      walls.box(0,H/2,0,W,H,L,color(b.wall),M.wall);
      for(let y=10;y<H-6;y+=13)for(const d of [-1,1]){
        windowFace(walls,0,y,d*(L/2+.065),W*.78,7,d>0?'front':'back',glass);
        windowFace(walls,d*(W/2+.065),y,0,L*.78,7,d>0?'right':'left',glass);
        if((y+b.x+b.z)%3!==0)windowFace(nightWindows,0,y,d*(L/2+.09),W*.46,5.6,d>0?'front':'back',mix(glow,color('#d6c49c'),.6),M.emissive);
      }
      roof.box(0,H+1.6,0,W+4,3.2,L+4,dark,M.concrete);
      signs.box(0,H-6,L/2+1,W-7,8,1.2,dark);
      facadeText(signs,b.name,0,H-6,L/2+1.8,glow);
      signs.box(0,H+2,L/2+2,W,.8,.8,glow,M.emissive);
      for(const d of [-1,1])signs.box(d*(W/2+.7),H-3,0,.7,.85,L-2,glow,M.emissive);
      // A low-cost construction cage; foreground sites retain full animated scaffold.
      for(const x of [-W/2-3,W/2+3])for(const z of [-L/2-3,L/2+3])frame.box(x,H/2,z,.7,H,.7,C.metal,M.metal);
      for(let y=8;y<H;y+=14){frame.box(0,y,L/2+3,W+6,.75,.75,C.metal,M.metal);decks.box(0,y,L/2+3,W+6,.6,5,color('#9c835c'));}
      return {base,walls,roof,signs,nightWindows,frame,decks};
    }
    const base=new Mesh(),walls=new Mesh(),roof=new Mesh(),signs=new Mesh(),nightWindows=new Mesh(),frame=new Mesh(),decks=new Mesh();
    const W=b.w,L=b.l,H=b.h,f=L/2,wall=color(b.wall),dark=color('#454f55'),trim=color('#64787d'),glass=color('#415a6c'),glow=color(b.neon);
    base.box(0,.64,0,W+9,1.28,L+11,color('#a9a69c'),M.concrete);base.box(0,1.5,0,W+3,1.8,L+3,color('#787f80'),M.concrete);
    walls.box(0,H/2,0,W,H,L,wall,M.wall);
    for(let y=9;y<H-9;y+=13){
      for(let dx=-W/2+9;dx<W/2-5;dx+=14){
        walls.box(dx,y,f+.55,10,9,1.1,glass,M.glass);walls.box(dx,y-5.3,f+1.25,11,.8,1.2,trim,M.metal);
        walls.box(dx,y,-f-.55,10,9,1.1,glass,M.glass);
        if(b.h>40&&((dx+y)%3!==0))walls.box(dx,y,f+1.15,8.5,7.1,.2,color('#e0cba0'),M.glass);
      }
      for(const side of [-1,1])for(let z=-f+9;z<f-6;z+=14)walls.box(side*(W/2+.5),y,z,1.05,9,10,glass,M.glass);
      walls.box(0,y+6.6,f+.85,W,1.1,1.5,trim,M.metal);
    }
    walls.box(0,11,f+1.0,12,22,1.6,glass,M.glass);walls.box(0,11,f+2,1.1,21,.5,C.chrome,M.metal);
    roof.box(0,H+1.65,0,W+5,3.3,L+5,dark,M.concrete);
    roof.box(-W*.18,H+4.8,-L*.18,19,3.1,12,color('#727d80'),M.metal);
    roof.box(-W*.18,H+6.5,-L*.18,15,.8,9,glass,M.glass);
    const sy=b.h-6;
    signs.box(0,sy,f+1.8,W-7,10,2.1,dark);
    facadeText(signs,b.name,0,sy,f+3.1,glow);
    signs.box(0,sy-5.25,f+3.0,W-6,.95,.8,glow,M.emissive);
    signs.box(0,H+2.6,f+2.95,W+4,.85,.85,glow,M.emissive);signs.box(0,H+2.6,-f-2.95,W+4,.85,.85,glow,M.emissive);
    // Glazed retail frontage and ribbon lighting along the first floor and canopy.
    for(let dx=-W/2+8;dx<W/2-5;dx+=12){
      signs.box(dx,7,f+1.35,9.5,10,1.3,glass,M.glass);
      signs.box(dx,12.5,f+2.01,10,.72,.7,glow,M.emissive);
      signs.box(dx-5.0,7,f+2.04,.62,10.8,.7,glow,M.emissive);
      nightWindows.box(dx,7,f+2.04,8.35,8.7,.1,mix(glow,color('#182a39'),.36),M.emissive);
      for(let y=21;y<H-13;y+=13)if(Math.round(dx+y+b.x+b.z)%3!==0)
        nightWindows.box(dx,y,f+1.2,6.8,6.0,.22,mix(glow,color('#6f8196'),.54),M.emissive);
    }
    signs.box(0,15,f+3.8,W-1,1.6,6.2,dark);
    signs.box(0,15,f+7.05,W-1,.9,.65,glow,M.emissive);
    for(const side of [-1,1]){
      signs.box(side*(W/2+.92),15,0,1.1,.9,L-2,glow,M.emissive);
      signs.box(side*(W/2+.8),H/2,f*.18,1.4,H-6,1.5,glow,M.emissive);
      for(let z=-f+8;z<f-6;z+=13){
        signs.box(side*(W/2+.6),7,z,1.1,10,10,glass,M.glass);
        nightWindows.box(side*(W/2+1.26),7,z,.14,8.25,8.15,mix(glow,color('#182a39'),.43),M.emissive);
      }
      signs.box(side*(W/2+.65),H-3,0,1.0,.95,L-2,glow,M.emissive);
      signs.box(side*(W/2-5),7,f+1.6,.8,11,.9,glow,M.emissive);
    }
    // Outside deck, sidewalk furnishings and cafe tables.
    signs.box(0,2,f+9,W,1.2,17,color('#979991'));
    if(b.name==='10Б IT класс'){
      for(const dx of [-28,28]){signs.cylinder(dx,4.5,f+9,.7,6,C.metal,M.metal);signs.cylinder(dx,7.7,f+9,4.4,.8,color('#ae987a'));for(const d of [-1,1])signs.box(dx+d*6,3.9,f+9,3.2,4,3.2,color('#80735d'))}
    }
    const steel=color('#aeb6b9'),wood=color('#9c835c'),outer=W/2+5,front=f+6;
    // Two storeys of scaffold, lateral bracing and a ladder.
    for(const x of [-outer,-outer/3,outer/3,outer]){
      for(const z of [-front,front]){
        frame.cylinder(x,(H+7)/2,z,.49,H+7,steel,M.metal,'y',8);
        for(let y=9;y<H+5;y+=12)frame.box(x,y,z,1.7,.8,1.7,color('#d6a354'),M.metal);
      }
    }
    for(const z of [-front,front])for(let y=7;y<H+4;y+=12){
      frame.box(0,y,z,W+11,.75,.75,steel,M.metal);frame.box(0,y+8,z,W+11,.65,.65,steel,M.metal);
      decks.box(0,y,z,W+12,.8,7.0,wood);
      for(const side of [-1,1]){
        beam(frame,[side*outer,y,z],[side*outer/3,y+11,z],.55,steel);
        beam(frame,[side*outer/3,y,z],[side*outer,y+11,z],.55,steel);
      }
    }
    for(const x of [-outer,outer])for(let y=7;y<H+4;y+=12){
      frame.box(x,y,0,.7,.7,L+12,steel,M.metal);decks.box(x,y,0,7,.8,L+12,wood);
    }
    for(const end of [-1,1]){
      for(const side of [-1,1])frame.cylinder(end*(outer-3)+side*2.7,(H+7)/2,front+4,.55,H+7,steel,M.metal,'y',8);
      for(let y=2;y<H+7;y+=3.5)frame.box(end*(outer-3),y,front+4,5.5,.65,.68,steel,M.metal);
    }
    if(b.h>46){
      signs.box(0,H+8,f-4,38,10,1.8,dark);
      facadeText(signs,b.name,0,H+8,f-2.95,glow);
      signs.box(0,H+13,f-2.9,39,.8,.8,glow,M.emissive);
      signs.box(0,H+3.3,f-4,3,7,3,C.metal,M.metal);
    }
    return {base,walls,roof,signs,nightWindows,frame,decks};
  }
  function beam(g,a,b,width,co){
    const along=norm(sub(b,a)),side=norm(cross(along,Math.abs(along[1])>.9?[1,0,0]:[0,1,0])),up=cross(along,side);
    const pt=(p,u,v)=>p.map((x,i)=>x+side[i]*u*width+up[i]*v*width);
    const q=[[-.5,-.5],[-.5,.5],[.5,.5],[.5,-.5]];
    const A=q.map(v=>pt(a,...v)),B=q.map(v=>pt(b,...v));
    for(let i=0;i<4;i++){const j=(i+1)%4;g.quad(A[i],A[j],B[j],B[i],co,M.metal)}
    g.quad(A[0],A[1],A[2],A[3],co,M.metal);g.quad(B[3],B[2],B[1],B[0],co,M.metal);
  }
  function workerParts(){
    const body=new Mesh(),leg=new Mesh(),arm=new Mesh(),skin=color('#d4ad8d'),vest=color('#f6a735'),pants=color('#384b5c'),helmet=color('#efc64f');
    body.ellipsoid(0,8.2,0,2.0,2.65,1.35,vest,M.matte,10,6);
    for(const z of [-1.34,1.34]){body.box(0,7.5,z,3.1,.58,.24,color('#f6f2c8'),M.emissive);body.box(-.85,9,z,.36,2.4,.22,color('#f7f2ce'),M.emissive);body.box(.85,9,z,.36,2.4,.22,color('#f7f2ce'),M.emissive);}
    body.ellipsoid(0,11.55,0,1.5,1.65,1.5,skin,M.matte,10,6);
    body.ellipsoid(0,12.85,0,1.8,.85,1.75,helmet,M.emissive,10,5);body.cylinder(0,12.55,0,1.92,.3,helmet,M.emissive,'y',12);
    leg.ellipsoid(0,-2.30,0,.72,2.55,.72,pants,M.matte,8,5);leg.box(0,-4.75,-.38,1.48,1.05,2.05,C.black);
    arm.ellipsoid(0,-1.35,0,.61,1.85,.61,vest,M.matte,8,5);arm.ellipsoid(0,-3.15,0,.59,.65,.59,skin,M.matte,8,5);
    return {body,leg,arm};
  }
  function workerPose(b,i,t){
    const front=b.l/2+7,edge=b.w/2+5,deck=7+12*(i%Math.max(1,Math.floor((b.h-5)/12)));
    const from=[i%2?-edge-28:edge+28,0,front+27+i*3];
    const lane=i%2?-1:1;
    const ladder=[lane*(edge-3),0,front+4];
    const end=[lane*(edge-9),deck,front];
    const delay=i*.10;
    t=t-delay;
    if(t<0||t>=4.96-delay)return null;
    const lerp=(a,b,u)=>a.map((v,k)=>v+(b[k]-v)*u);
    let p,q;
    if(t<.78){p=lerp(from,ladder,stage(t,0,.78));q=ladder;}
    else if(t<1.46){p=lerp(ladder,[ladder[0],deck,front+4],stage(t,.78,1.46));q=[ladder[0],deck,front];}
    else if(t<2.1){p=lerp([ladder[0],deck,front],end,stage(t,1.46,2.1));q=end;}
    else if(t<3.42){const a=(t-2.1)/1.32*Math.PI*4;const u=(1-Math.cos(a))/2;p=[end[0]*(1-1.6*u),deck,front];q=[p[0]-lane*Math.sin(a)*10,deck,front];}
    else if(t<3.78){p=lerp(end,[ladder[0],deck,front+4],stage(t,3.42,3.78));q=ladder;}
    else if(t<4.15){p=lerp([ladder[0],deck,front+4],ladder,stage(t,3.78,4.15));q=from;}
    else{p=lerp(ladder,from,stage(t,4.15,4.87));q=from;}
    return {p,yaw:Math.atan2(q[0]-p[0],-(q[2]-p[2]))/RAD,phase:t*31+i*2,working:t>=2.1&&t<3.42};
  }
  function signalMesh(active,night){
    const g=new Mesh(),pole=color('#737c7c'),dark=color('#252b2b');
    g.box(0,1.6,0,7,3.2,7,color('#747d77'));g.cylinder(0,20,0,1.6,40,pole,M.metal,'y',12);
    g.box(0,34,0,7.4,16,5.4,dark,M.matte);
    for(let i=0;i<3;i++){
      const label=['red','yellow','green'][i],co=label===active?color(['#ff4838','#fbc849','#43ed83'][i]):color(['#492a2a','#4c452c','#28463a'][i]);
      g.cylinder(0,39.2-i*5.2,3.1,2.45,.75,co,label===active?M.emissive:M.matte,'z',14);
    }
    g.box(0,42.4,1.7,8.3,1.4,7.2,dark);return g;
  }
  function personMesh(p){
    const g=new Mesh(),skin=color('#d6b79c'),coat=color(p.color||'#56748e'),pants=color('#37424c');
    g.ellipsoid(0,8.3,0,2.5,3.1,1.7,coat,M.matte,10,6);g.ellipsoid(0,12.4,0,1.9,2,1.8,skin,M.matte,10,6);
    for(const s of [-1,1]){g.ellipsoid(s*1.15,3.4,0,.90,3.2,.90,pants,M.matte,8,5);g.ellipsoid(s*2.7,8,0,.65,2.4,.65,coat,M.matte,8,5)}
    if(p.umbrella){g.cylinder(0,12.5,0,.25,8,C.metal,M.metal,'y',6);g.ellipsoid(0,16.5,0,4,.9,4,color('#4e6f84'),M.paint,12,5)}
    return g;
  }
  const VS=`attribute vec3 aPos;attribute vec3 aNormal;attribute vec3 aColor;attribute float aMat;
    uniform mat4 uModel,uVP;varying vec3 vWorld,vNormal,vColor,vLocal;varying float vMat;
    void main(){vec4 world=uModel*vec4(aPos,1.);vWorld=world.xyz;vLocal=aPos;vNormal=normalize(mat3(uModel)*aNormal);vColor=aColor;vMat=aMat;gl_Position=uVP*world;}`;
  const FS=`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vWorld,vNormal,vColor,vLocal;varying float vMat;
    uniform vec3 uEye;uniform float uNight,uWet,uAlpha,uJunction,uNeon,uQuality,uFog,uRisk,uCinema;
    uniform sampler2D uAsphalt,uGrass,uConcrete,uFacade;
    float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 streetLight(vec3 position,vec3 n,vec3 view,vec3 base){
      vec3 delta=position-vWorld;float d=length(delta);vec3 L=delta/max(d,.01);
      float spot=smoothstep(.22,.83,L.y);float falloff=1./(1.+d*d*.00048);
      float diffuse=max(0.,dot(n,L));
      float sheen=uQuality>.5?pow(max(0.,dot(n,normalize(L+view))),vMat>2.5?28.:14.):.0;
      return vec3(1.,.79,.49)*spot*falloff*(base*(diffuse*1.75+.05)+sheen*(.085+uWet*.38));
    }
    vec3 neonLight(vec3 position,vec3 tint,vec3 n,vec3 view,vec3 base){
      vec3 delta=position-vWorld;float d=length(delta);vec3 L=delta/max(d,.01);
      float falloff=1./(1.+d*d*.00034);
      float rough=uQuality>.5?pow(max(0.,dot(n,normalize(L+view))),vMat>2.5?19.:10.):.0;
      float hemi=max(0.,dot(n,L));
      float road=vMat>.5&&vMat<1.5?1.:0.;
      float car=vMat>2.5&&vMat<4.5?1.:0.;
      return tint*falloff*(base*(hemi*.90+.10)+rough*(.14+uWet*.37+car*.42)+road*.047);
    }
    vec3 districtColor(float x,float z){
      float base=x<0.?(z<0.?0.:4.):(z<0.?1.:2.);
      float row=clamp(floor((max(abs(x),abs(z))-132.)/94.+.5),0.,2.);
      bool horizontal=abs(x)>abs(z);
      float id=mod(base+row*(horizontal?3.:2.)+((row>.5&&horizontal)?1.:0.),8.);
      ${SIGN_COLORS.map((c,i)=>`if(id<${i+.5})return vec3(${color(c).map(n=>n.toFixed(5)).join(',')});`).join('\n      ')}
      return vec3(1.);
    }
    vec3 avenueGlow(bool horizontal,vec3 n,vec3 view,vec3 base){
      float along=horizontal?vWorld.x:vWorld.z;
      float across=horizontal?vWorld.z:vWorld.x;
      float u=clamp((abs(along)-132.)/94.,0.,2.);
      float lo=132.+94.*floor(u),hi=min(320.,lo+94.);
      float signAlong=along<0.?-1.:1.;
      vec3 sum=vec3(0.);
      for(int i=0;i<2;i++){
        float side=i==0?-1.:1.;
        vec3 pos=horizontal?vec3(lo*signAlong,15.,side*98.):vec3(side*98.,15.,lo*signAlong);
        vec3 next=horizontal?vec3(hi*signAlong,15.,side*98.):vec3(side*98.,15.,hi*signAlong);
        float blend=smoothstep(0.,1.,fract(u));
        vec3 tint=mix(districtColor(pos.x,pos.z),districtColor(next.x,next.z),blend);
        vec3 lamp=mix(neonLight(pos,districtColor(pos.x,pos.z),n,view,base),neonLight(next,districtColor(next.x,next.z),n,view,base),blend);
        if(abs(along)<132.){
          vec3 neg=horizontal?vec3(-132.,15.,side*98.):vec3(side*98.,15.,-132.);
          vec3 posi=horizontal?vec3(132.,15.,side*98.):vec3(side*98.,15.,132.);
          vec3 negTint=districtColor(neg.x,neg.z),posTint=districtColor(posi.x,posi.z);
          float t=smoothstep(-132.,132.,along);
          lamp=mix(neonLight(neg,negTint,n,view,base),neonLight(posi,posTint,n,view,base),t);
          tint=mix(negTint,posTint,t);
        }
        sum+=lamp;
        // Long, diffused sidewalk spill from windows stretching along the building.
        float distanceAcross=abs(across-side*98.);
        float district=1.-smoothstep(335.,430.,abs(along));
        float spill=exp(-distanceAcross*.021)*district;
        float onRoad=vMat>.5&&vMat<1.5?1.:0.;
        float reflective=vMat>2.5&&vMat<4.5?1.:0.;
        float streak=.65+.35*noise(floor(vec2(along*.13,across*.42)));
        float pavement=(.095+uWet*.17)*onRoad*streak;
        sum+=tint*spill*(pavement+reflective*.115+max(n.y,0.)*.03);
      }
      return sum;
    }
    void main(){
      if(vMat>9.5){
        float h=clamp(vLocal.y/32.,0.,1.);
        float facing=abs(dot(normalize(vNormal),normalize(uEye-vWorld)));
        float light=sin(h*3.14159265)*(.34+.66*facing);
        gl_FragColor=vec4(1.,.79,.49,light*uAlpha);return;
      }
      if(vMat>8.5){
        vec2 q=abs(vLocal.xz);
        float edge=length(max(q-vec2(.36,.58),vec2(0.))/vec2(.64,.42));
        float a=(1.-smoothstep(.0,1.,edge))*uAlpha;
        gl_FragColor=vec4(.025,.033,.039,a);return;
      }
      vec3 n=normalize(vNormal);vec3 light=normalize(vec3(-.55,.86,.46));vec3 view=normalize(uEye-vWorld);
      vec3 base=vColor;float luma=dot(base,vec3(.2126,.7152,.0722));base=clamp(mix(vec3(luma),base,1.+.14*(1.-uNight)),0.,1.);float detail=1.;
      vec2 plane=abs(n.y)>.62?vWorld.xz:(abs(n.x)>abs(n.z)?vWorld.zy:vWorld.xy);
      if(vMat>.5&&vMat<1.5){
        detail=.82+.32*texture2D(uAsphalt,vWorld.xz/62.).r;
      }else if(vMat>1.5&&vMat<2.5){
        detail=.63+.62*texture2D(uGrass,plane/55.).r;
      }else if(vMat>6.5&&vMat<7.5){
        detail=.52+.75*texture2D(uConcrete,plane/64.).r;
      }else if(vMat>7.5){
        detail=.48+.88*texture2D(uFacade,plane/56.).r;
      }
      base*=detail;
      float diffuse=max(0.,dot(n,light));float sky=max(0.,n.y);
      vec3 illumination=mix(vec3(.55,.58,.60)+vec3(.53,.48,.42)*diffuse,vec3(.20,.26,.35)+vec3(.20,.26,.37)*diffuse,uNight);
      vec3 shaded=base*illumination+base*.17*sky*(1.-uNight*.6);
      vec3 halfdir=normalize(light+view);float spec=pow(max(0.,dot(n,halfdir)),32.);
      if(vMat>2.5&&vMat<3.5){float fresnel=pow(1.-max(0.,dot(n,view)),2.5);shaded+=vec3(.25,.29,.31)*(spec*.6+fresnel*.14)*(1.-uNight*.6);}
      if(vMat>3.5&&vMat<4.5){float reflectSky=pow(max(0.,n.y),.7);shaded=mix(shaded,vec3(.37,.48,.54)*(1.-uNight*.72),reflectSky*.38);shaded+=vec3(.25)*spec*.7;}
      if(vMat>4.5&&vMat<5.5)shaded=mix(shaded,base,.75+uNight*.2);
      if(vMat>5.5&&vMat<6.5)shaded+=vec3(.26,.29,.30)*spec;
      if(vMat>.5&&vMat<1.5){
        shaded+=vec3(.16,.21,.23)*pow(max(0.,dot(n,halfdir)),12.)*uWet*.65;
        // Wet asphalt receives broad highlights and subtle longitudinal light streaks.
        float streak=.48+.52*noise(floor(vWorld.xz*vec2(.18,.065)));
        shaded+=vec3(.08,.14,.18)*uWet*streak*(.3+.7*pow(1.-max(0.,dot(n,view)),2.));
      }
      if(uNight>.01&&(abs(vWorld.x)<175.||(uJunction>.5&&abs(vWorld.z)<175.))){
        float dz=sign(vWorld.z)*max(116.,116.+200.*floor((abs(vWorld.z)-116.)/200.+.5));
        float dx=sign(vWorld.x)*max(116.,116.+200.*floor((abs(vWorld.x)-116.)/200.+.5));
        if(abs(vWorld.z)<.001)dz=116.;
        if(abs(vWorld.x)<.001)dx=116.;
        float sideZ=dz>0.?-1.:1.;float sideX=dx>0.?-1.:1.;
        vec3 lamps=streetLight(vec3(-75.,32.7,dz),n,view,base)+streetLight(vec3(75.,32.7,dz),n,view,base);
        if(abs(vWorld.z)<116.)lamps+=streetLight(vec3(-75.,32.7,116.*sideZ),n,view,base)+streetLight(vec3(75.,32.7,116.*sideZ),n,view,base);
        if(uJunction>.5){
          lamps+=streetLight(vec3(dx,32.7,-75.),n,view,base)+streetLight(vec3(dx,32.7,75.),n,view,base);
          if(abs(vWorld.x)<116.)lamps+=streetLight(vec3(116.*sideX,32.7,-75.),n,view,base)+streetLight(vec3(116.*sideX,32.7,75.),n,view,base);
        }
        shaded+=lamps*uNight;
      }
      if(uNeon>.001&&abs(vWorld.x)<470.&&abs(vWorld.z)<470.){
        vec3 glow=avenueGlow(false,n,view,base);
        if(uJunction>.5)glow+=avenueGlow(true,n,view,base);
        else if(abs(vWorld.z)<100.&&abs(vWorld.x)>88.&&abs(vWorld.x)<360.){
          float side=vWorld.x<0.?-1.:1.;
          for(int i=0;i<2;i++){
            float px=side*(i==0?165.:265.);
            glow+=.52*(streetLight(vec3(px,15.,-44.),n,view,base)+streetLight(vec3(px,15.,44.),n,view,base));
          }
          glow+=neonLight(vec3(side*215.,11.,0.),vec3(.25,.85,1.),n,view,base)*.62;
          glow+=neonLight(vec3(side*140.,5.,8.),vec3(1.,.79,.45),n,view,base)*.62;
          glow+=neonLight(vec3(side*290.,5.,8.),vec3(1.,.69,.34),n,view,base)*.54;
        }
        shaded+=glow*uNeon*(.16+.84*uNight);
      }
      // Atmospheric perspective gives the extended city a natural depth falloff.
      float haze=smoothstep(510.,1850.,length(vWorld.xz))*.66;
      float distanceFog=1.-exp(-length(uEye-vWorld)*(.00015+uFog*.0016+uCinema*.00015));
      vec3 mist=mix(vec3(.69,.75,.76),vec3(.105,.16,.205),uNight);
      // Height-dependent atmospheric scattering and warm pools under streetlights.
      float groundMist=exp(-max(0.,vWorld.y)*.035)*distanceFog;
      shaded=mix(shaded,mist,clamp(haze+groundMist*(.30+uFog*.52),0.,.85));
      if(uRisk>=0.&&vMat>.5&&vMat<1.5&&abs(vWorld.x)<410.&&abs(vWorld.z)<410.){
        vec3 riskColor=uRisk<=10.?vec3(.17,.95,.62):uRisk<=40.?vec3(.91,.78,.22):uRisk<=70.?vec3(1.,.51,.15):vec3(1.,.18,.25);
        float grid=1.-smoothstep(.035,.075,abs(fract((vWorld.x+vWorld.z)*.045)-.5));
        shaded=mix(shaded,riskColor,.30+grid*.10);
      }
      gl_FragColor=vec4(clamp(shaded,0.,1.),uAlpha);}
  `;
  const BLOOM_VS=`attribute vec2 aScreen;varying vec2 vUV;
    void main(){vUV=aScreen*.5+.5;gl_Position=vec4(aScreen,0.,1.);}`;
  const BLOOM_FS=`precision mediump float;varying vec2 vUV;
    uniform sampler2D uScene;uniform vec2 uPixel;uniform float uGlow,uLens;
    vec3 bright(vec2 p){
      vec3 c=texture2D(uScene,clamp(p,vec2(0.),vec2(1.))).rgb;
      float m=max(c.r,max(c.g,c.b));float l=dot(c,vec3(.2126,.7152,.0722));
      return c*smoothstep(.57,.96,m)*(.48+.52*l);
    }
    void main(){
      vec4 c=texture2D(uScene,vUV);vec2 d=uPixel*3.;
      vec3 blur=bright(vUV)*.08;
      blur+=(bright(vUV+vec2(d.x,0.))+bright(vUV-vec2(d.x,0.))+bright(vUV+vec2(0.,d.y))+bright(vUV-vec2(0.,d.y)))*.095;
      blur+=(bright(vUV+d)+bright(vUV-d)+bright(vUV+vec2(d.x,-d.y))+bright(vUV+vec2(-d.x,d.y)))*.06;
      d*=2.6;
      blur+=(bright(vUV+vec2(d.x,0.))+bright(vUV-vec2(d.x,0.))+bright(vUV+vec2(0.,d.y))+bright(vUV-vec2(0.,d.y)))*.055;
      vec3 rgb=1.-(1.-c.rgb)*(1.-clamp(blur*uGlow,0.,.9));
      float edge=smoothstep(.22,.74,length((vUV-.5)*vec2(.86,1.)));
      rgb=mix(rgb,rgb*.80,edge*uLens);
      gl_FragColor=vec4(rgb,c.a);
    }`;
  function createBloom(gl,makeShader,mainProgram,attributes){
    if(typeof gl.FRAMEBUFFER_COMPLETE!=='number')return null;
    let program,quad,fb,tex,depth,w=0,h=0,valid=false;
    try{
      program=gl.createProgram();gl.attachShader(program,makeShader(gl.VERTEX_SHADER,BLOOM_VS));gl.attachShader(program,makeShader(gl.FRAGMENT_SHADER,BLOOM_FS));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
      quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      fb=gl.createFramebuffer();tex=gl.createTexture();depth=gl.createRenderbuffer();
    }catch(_){return null}
    const screen=gl.getAttribLocation(program,'aScreen'),sceneLoc=gl.getUniformLocation(program,'uScene'),pixel=gl.getUniformLocation(program,'uPixel'),glow=gl.getUniformLocation(program,'uGlow'),lens=gl.getUniformLocation(program,'uLens');
    return {
      begin(W,H){
        if(W!==w||H!==h){
          w=W;h=H;valid=false;
          try{
            gl.bindTexture(gl.TEXTURE_2D,tex);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
            gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
            gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
            valid=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
          }catch(_){valid=false}
        }
        gl.bindTexture(gl.TEXTURE_2D,null);
        gl.bindFramebuffer(gl.FRAMEBUFFER,valid?fb:null);
        return valid;
      },
      finish(intensity,focus=0){
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
        gl.useProgram(program);for(const loc of attributes)if(loc>=0)gl.disableVertexAttribArray(loc);
        gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(screen);gl.vertexAttribPointer(screen,2,gl.FLOAT,false,0,0);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(sceneLoc,0);
        gl.uniform2f(pixel,1/w,1/h);gl.uniform1f(glow,intensity);gl.uniform1f(lens,focus);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(screen);gl.bindTexture(gl.TEXTURE_2D,null);
        gl.useProgram(mainProgram);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.depthMask(true);
      }
    };
  }
  function create(scene){
    const mobile=!!(window.matchMedia?.('(pointer: coarse)').matches||window.innerWidth<760),quality=sceneQuality(mobile);
    scene.dataset.graphics=mobile?'mobile':'high';
    const canvas=document.createElement('canvas');canvas.className='realistic-canvas';canvas.setAttribute('aria-hidden','true');
    const gl=canvas.getContext('webgl',{alpha:true,antialias:!mobile,depth:true,premultipliedAlpha:false,preserveDrawingBuffer:false});
    if(!gl)return null;
    const makeShader=(type,source)=>{let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
    const program=gl.createProgram();gl.attachShader(program,makeShader(gl.VERTEX_SHADER,VS));gl.attachShader(program,makeShader(gl.FRAGMENT_SHADER,FS));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);const att=['aPos','aNormal','aColor','aMat'].map(k=>gl.getAttribLocation(program,k));
    const u=Object.fromEntries(['uModel','uVP','uEye','uNight','uWet','uAlpha','uJunction','uNeon','uQuality','uFog','uRisk','uCinema','uAsphalt','uGrass','uConcrete','uFacade'].map(k=>[k,gl.getUniformLocation(program,k)]));
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    const textureSpecs=[['uAsphalt','asphalt-2k'],['uGrass','grass-2k'],['uConcrete','concrete-2k'],['uFacade','facade-2k']];
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic')||gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const textures=textureSpecs.map(([uniform,name],i)=>{
      const texture=gl.createTexture(),unit=i+1;
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([153,153,153]));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      gl.uniform1i(u[uniform],unit);
      const image=new Image();image.decoding='async';
      image.onload=()=>{
        if(gl.isContextLost())return;
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);
        // Power-of-two real 2048px textures allow seamless repetition and mipmaps in WebGL 1.
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
        gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(mobile?2:8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        gl.activeTexture(gl.TEXTURE0);scene.dispatchEvent(new Event('realistic-textures-ready'));
      };
      image.onerror=()=>console.warn('Texture unavailable:',name);
      image.src='./textures/'+(mobile?name.replace('2k','1k'):name)+'.webp?v=39';return texture;
    });
    gl.activeTexture(gl.TEXTURE0);
    const bloom=mobile?null:createBloom(gl,makeShader,program,att);
    const upload=g=>{let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.data),gl.STATIC_DRAW);return {buffer:b,count:g.data.length/10}};
    const drop=m=>m&&gl.deleteBuffer(m.buffer);
    const draw=(m,matrix=identity(),alpha=1)=>{if(!m||!m.count)return;gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);for(let i=0;i<4;i++){gl.enableVertexAttribArray(att[i]);gl.vertexAttribPointer(att[i],i===3?1:3,gl.FLOAT,false,40,[0,12,24,36][i])}gl.uniformMatrix4fv(u.uModel,false,matrix);gl.uniform1f(u.uAlpha,alpha);gl.drawArrays(gl.TRIANGLES,0,m.count)};
    const focus=document.createElement('div');focus.className='realistic-focus';focus.setAttribute('aria-hidden','true');
    scene.append(canvas,focus);
    let active=true,lost=false,env=null,park=null,lastEnv='',vp=identity(),lastW=0,lastH=0;
    let camera={yaw:0,tilt:0,zoom:1},director=null,risk=null;
    function setCamera(value){camera={...camera,...value};}
    function setDirector(value){director=value;}
    function setRisk(value){risk=Number.isFinite(value)?clamp(value,0,100):null;}
    const cars=new Map(),people=new Map(),signals=new Map(),wrecks=new Map(),debris=new Map();
    let sites=null,cityBatches=null,district=null,lastDistrict=null,worker=null;
    let planes=[],renderScale=1,slowFrames=0,fastFrames=0,lastRender=0;
    let amenity=false,buildStarted=null;
    function disposeSites(){
      if(sites)for(const {mesh} of sites)for(const m of Object.values(mesh))drop(m);
      sites=null;
    }
    function disposeDistrict(){
      if(district)for(const c of district){drop(c.mesh);drop(c.night)}
      district=null;lastDistrict=null;
    }
    function ensureCity(animated){
      if(cityBatches&&(!animated||sites))return;
      const batches=new Map(),newSites=[];
      for(const b of CITY){
        const parts=cityParts(b,mobile);
        if(!cityBatches){
          const key=(b.x<0?'W':'E')+(b.z<0?'N':'S');
          if(!batches.has(key))batches.set(key,{day:new Mesh(),night:new Mesh()});
          const q=batches.get(key);
          for(const name of ['base','walls','roof','signs'])appendMesh(q.day,parts[name],b.x,b.z,b.yaw*RAD);
          appendMesh(q.night,parts.nightWindows,b.x,b.z,b.yaw*RAD);
        }
        if(animated)newSites.push({b,mesh:Object.fromEntries(Object.entries(parts).map(([k,g])=>[k,upload(g)]))});
      }
      if(!cityBatches)cityBatches=[...batches.values()].map(q=>({day:upload(q.day),night:upload(q.night)}));
      if(animated){sites=newSites;if(!worker)worker=Object.fromEntries(Object.entries(workerParts()).map(([k,g])=>[k,upload(g)]));}
    }
    function drawCity(anim,night,junction){
      ensureCity(anim.t<5);
      if(lastDistrict!==junction||!district){
        disposeDistrict();lastDistrict=junction;
        district=makeDistrict(junction,mobile).map(c=>({center:c.center,radius:c.radius,mesh:upload(c.mesh),night:upload(c.night)}));
      }
      if(anim.walls>0){
        const rise=scale(1,Math.max(.015,anim.walls),1);
        for(const c of district)if(visibleSphere(planes,c.center,c.radius)){
          draw(c.mesh,rise);
          if(night&&anim.neon>.05)draw(c.night,rise,anim.neon);
        }
      }
      if(anim.t>=5){
        for(const b of cityBatches){draw(b.day);if(night)draw(b.night);}
        disposeSites();return;
      }
      for(const {b,mesh} of sites||[]){
        if(!visibleSphere(planes,[b.x,b.h/2,b.z],Math.hypot(b.w,b.l,b.h)*.65))continue;
        const root=multiply(translation(b.x,0,b.z),rotationY(b.yaw*RAD));
        const part=(name,transform=identity(),alpha=1)=>draw(mesh[name],multiply(root,transform),alpha);
        if(anim.foundation>0)part('base',scale(anim.foundation,1,anim.foundation));
        if(anim.walls>0)part('walls',scale(1,anim.walls,1));
        if(anim.roof>0)part('roof',translation(0,(1-anim.roof)*6,0),anim.roof);
        if(anim.signs>0){part('signs',identity(),anim.signs);if(night&&anim.neon>0)part('nightWindows',identity(),anim.neon);}
        if(anim.scaffold>.001){
          part('decks',scale(1,anim.scaffold,1));part('frame',scale(1,anim.scaffold,1));
        }
        if(anim.workers)for(let i=0;i<(mobile?(b.outer?0:2):(b.outer?(b.inner?0:1):4));i++){
          const work=workerPose(b,i,anim.t);
          if(!work)continue;
          // Feet follow the rising/folding scaffold so workers never hang in the air.
          const p=work.p.slice();p[1]*=Math.max(anim.scaffold,.04);
          const stride=Math.sin(work.phase)*(work.working?.38:.85);
          const at=multiply(multiply(root,translation(...p)),rotationY(-work.yaw*RAD));
          draw(worker.body,at);
          for(const side of [-1,1]){
            draw(worker.leg,multiply(multiply(at,translation(side*.86,5.1,0)),rotationX(stride*side)));
            draw(worker.arm,multiply(multiply(at,translation(side*2.15,9.1,0)),rotationX(-stride*side+(work.working?-.52:0))));
          }
        }
      }
    }
    const sg=new Mesh();sg.flat(0,0,2,2,.02,color('#151e20'),M.shadow);const shadow=upload(sg);
    const fireG=new Mesh();fireG.ellipsoid(0,0,0,1,1,1,color('#ff8737'),M.emissive,12,8);const fireMesh=upload(fireG);
    const coneG=new Mesh();
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
      coneG.tri([0,32,0],[24*Math.cos(a),.8,24*Math.sin(a)],[24*Math.cos(b),.8,24*Math.sin(b)],color('#ffd69b'),M.beam);
    }
    const lampBeam=upload(coneG);
    const smokeG=new Mesh();smokeG.ellipsoid(0,0,0,1,1,1,color('#555b5e'),M.matte,12,8);const smokeMesh=upload(smokeG);
    function getMesh(map,key,factory){
      if(!map.has(key)){map.set(key,upload(factory()));if(map.size>quality.cache){const k=map.keys().next().value;drop(map.get(k));map.delete(k)}}return map.get(key);
    }
    function render(world,demo=null,state=null,now=performance.now()){
      if(!active||lost)return;
      // Layout pixels stay stable during the FLIP transition (transforms must not resize the GPU buffer).
      const rect={width:scene.clientWidth,height:scene.clientHeight};if(rect.width<2||rect.height<2)return;
      if(lastRender&&now-lastRender<250){
        if(now-lastRender>(mobile?47:35)){slowFrames++;fastFrames=0;}else if(now-lastRender<(mobile?39:23)){fastFrames++;slowFrames=Math.max(0,slowFrames-1);}
        if(slowFrames>14){renderScale=Math.max(.68,renderScale-.12);slowFrames=0;}
        if(fastFrames>100){renderScale=Math.min(1,renderScale+.08);fastFrames=0;}
      }
      lastRender=now;
      const dpr=Math.min(Math.max(1,window.devicePixelRatio||1),quality.dpr,quality.width/rect.width,quality.height/rect.height)*renderScale;
      const W=Math.max(2,Math.round(rect.width*dpr)),H=Math.max(2,Math.round(rect.height*dpr));
      if(W!==lastW||H!==lastH){lastW=canvas.width=W;lastH=canvas.height=H}
      const c=world.conditions,key=[c.has_junction,c.has_crossing,c.has_bump,c.has_amenity,c.is_night,c.precip_mm>0,c.temp_c<=0].join(':');
      if(!!c.has_amenity!==amenity){
        amenity=!!c.has_amenity;
        if(!amenity){disposeSites();disposeDistrict();}
        buildStarted=amenity&&!director&&!scene.classList.contains('cinema-preview')&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?now:null;
      }
      const elapsed=buildStarted===null?5:clamp((now-buildStarted)/1000,0,5);
      if(elapsed>=5)buildStarted=null;
      const anim=amenity?constructionState(elapsed):null;
      const useBloom=!!(bloom&&(director||c.is_night&&anim?.neon>.01)&&bloom.begin(W,H));
      gl.useProgram(program);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(lastEnv!==key){drop(env);drop(park);env=upload(buildEnvironment(c,mobile));park=c.has_amenity&&!c.has_junction?upload(buildPark(c)):null;lastEnv=key}
      const focus=demo&&state?smooth(state.t/.58):0;
      const center=demo?.scenario?.camera||[210,210];
      const track=demo&&state&&state.poses.length?state.poses.reduce((a,p)=>[a[0]+p.x/state.poses.length,a[1]+p.y/state.poses.length],[0,0]):center;
      const follow=demo&&state?smooth(state.t/1.2)*.38:0;
      const cameraCenter=mix(center,track,follow);
      const path=demo?null:director;
      // Automatic crash zoom and manual orbit are independent, including during replay.
      const az=(14+((demo?.scenario?.az??14)-14)*focus+(path?path.yaw:camera.yaw))*RAD,el=clamp(53-11*focus+(path?path.tilt:camera.tilt),24,82)*RAD;
      const fov=36*RAD,wide=Math.max(465,500/(W/H)),close=Math.max(225,275/(W/H)),span=(wide+(close-wide)*focus)/(path?path.zoom:camera.zoom),distance=(span*.5)/Math.tan(fov/2);
      const target=[(cameraCenter[0]-210)*focus+(path?.x||0),9+4*focus,(cameraCenter[1]-210)*focus+(path?.z||0)];
      const eye=[target[0]+Math.sin(az)*distance*Math.cos(el),target[1]+distance*Math.sin(el),target[2]+Math.cos(az)*distance*Math.cos(el)];
      vp=multiply(perspective(fov,W/H,Math.max(35,distance*.25),distance+2300),lookAt(eye,target));
      planes=frustumPlanes(vp);gl.uniform1f(u.uQuality,mobile?0:1);
      gl.uniformMatrix4fv(u.uVP,false,vp);gl.uniform3fv(u.uEye,eye);gl.uniform1f(u.uNight,c.is_night?1:0);gl.uniform1f(u.uWet,c.precip_mm>0&&c.temp_c>0?1:0);gl.uniform1f(u.uJunction,c.has_junction?1:0);gl.uniform1f(u.uNeon,anim?.neon||0);gl.uniform1f(u.uFog,clamp(1-(c.visibility_km??10)/10));gl.uniform1f(u.uRisk,director||demo||risk===null?-1:risk);gl.uniform1f(u.uCinema,director?1:0);draw(env);
      if(anim){drawCity(anim,c.is_night,c.has_junction);if(park&&anim.foundation>0)draw(park,scale(1,Math.max(.03,anim.walls),1),Math.max(.4,anim.foundation));}
      const pose=(x,y,z,yaw,pitch=0,roll=0)=>multiply(multiply(multiply(translation(x,y,z),rotationY(-yaw*RAD)),rotationX(pitch*RAD)),rotationZ(roll*RAD));
      if(c.has_signal){
        const light=world.light(),phase=window.AccidentTraffic.signalPhase(world.time,c.has_junction);
        const sl=(x,z,a,l)=>draw(getMesh(signals,l,()=>signalMesh(l,c.is_night)),pose(x,0,z,a));
        if(c.has_junction){sl(82,-89,0,light);sl(-88,82,90,phase.axis==='horizontal'?'green':phase.light==='yellow'?'yellow':'red')}
        else sl(82,-20,0,light);
      }
      const renderCars=(demo&&state?demo.scenario.actors.map((car,i)=>({car,p:state.poses[i]})):world.cars.map(car=>({car,p:window.AccidentTraffic.pointOf(car)}))).filter(({car,p})=>visibleSphere(planes,[p.x-210,(p.z||0)+10,p.y-210],car.length*.65+12));
      // Draw soft contact shadows first, then the actual 3D coachwork and glazing.
      gl.depthMask(false);
      for(const {car,p} of renderCars){if(Math.abs(p.x-210)>1000||Math.abs(p.y-210)>1000)continue;const off=p.z||0;draw(shadow,multiply(pose(p.x-210,.32,p.y-210,p.angle),scale(car.width*.50+off*.05,1,car.length*.54+off*.05)),(c.is_night?.36:.52)*(1-clamp(off/120)));}
      gl.depthMask(true);
      for(const {car,p} of renderCars){
        if(Math.abs(p.x-210)>1000||Math.abs(p.y-210)>1000)continue;
        const key=[car.type,car.color,car.width,car.length,+!!car.braking].join('|');
        const damaged=!!p.deformation;
        const meshKey=damaged?key+'|'+demo.meshId+'|'+car.id+'|'+p.revision:key;
        const model=damaged?getMesh(wrecks,meshKey,()=>damagedVehicle(car,p).g):getMesh(cars,key,()=>vehicleMesh(car).g);
        draw(model,pose(p.x-210,p.z||0,p.y-210,p.angle,p.pitch||0,p.roll||0));
      }
      if(!demo)for(const p of world.pedestrianPoints()){if(!visibleSphere(planes,[p.x-210,6,p.y-210],15))continue;const m=getMesh(people,[p.color,+!!p.umbrella].join('|'),()=>personMesh(p));draw(m,pose(p.x-210,1,p.y-210,p.angle))}
      if(demo&&state&&state.after>=0){
        // Solid pieces collide with the ground in the simulation. Smoke and dust are transparent.
        const particles=mobile&&state.particles.length>quality.particles?state.particles.filter((p,i)=>p.kind==='wheel'||p.kind==='panel'||i%2===0).slice(0,quality.particles):state.particles;
        for(const p of particles){
          if(!visibleSphere(planes,[p.x-210,p.z,p.y-210],p.size*2+5))continue;
          if(p.kind==='smoke'||p.kind==='dust'||p.kind==='spark')continue;
          const mesh=getMesh(debris,p.kind+'|'+p.color,()=>debrisMesh(p.kind,p.color));
          const matrix=multiply(pose(p.x-210,p.z,p.y-210,p.spin*.72,p.spin,p.spin*.39),scale(p.size,p.size,p.size));
          draw(mesh,matrix,p.alpha);
        }
        gl.depthMask(false);
        for(const p of particles){
          if(!visibleSphere(planes,[p.x-210,p.z,p.y-210],p.size*2+5))continue;
          if(!['smoke','dust','spark'].includes(p.kind)||p.alpha<.015)continue;
          const mesh=getMesh(debris,p.kind,()=>debrisMesh(p.kind));
          draw(mesh,multiply(pose(p.x-210,p.z,p.y-210,p.spin,0,p.spin*.13),scale(p.size,p.size,p.size)),p.alpha);
        }
        if(state.fire>.08)for(const e of demo.scenario.events){const age=state.t-e.time;if(age<0||!e.fire)continue;
          for(let i=0;i<4;i++){const a=i*2.4+age*3,heat=e.fire*(.8+.2*Math.sin(age*12+i));
            draw(fireMesh,multiply(translation(e.x-210+Math.sin(a)*3,3+heat*(8+i*2),e.y-210+Math.cos(a)*3),scale(3.2*heat,8*heat,3.2*heat)),.70);}
        }
        gl.depthMask(true);
      }
      if(c.is_night){
        const air=clamp(1-(c.visibility_km??10)/10);
        const strength=.035+.09*air+(director?.zoom ? .035 : 0)+(c.precip_mm>0?.025:0);
        gl.depthMask(false);
        for(const z of [-316,-116,116,316])for(const x of [-75,75]){
          if(visibleSphere(planes,[x,16,z],32))draw(lampBeam,translation(x,0,z),strength);
          if(c.has_junction&&visibleSphere(planes,[z,16,x],32))draw(lampBeam,translation(z,0,x),strength);
        }
        gl.depthMask(true);
      }
      if(useBloom)bloom.finish((director?.zoom?1.15:.72)*(anim?.neon||.25),director?.zoom?1:.4);
    }
    function setActive(value){active=!!value&&!lost;scene.classList.toggle('realistic-view',active);canvas.hidden=!active;focus.hidden=!active;return active}
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;setActive(false);scene.dispatchEvent(new CustomEvent('realistic-unavailable'))});
    setActive(true);
    return {render,setCamera,setDirector,setRisk,setActive,quality,get active(){return active},get building(){return active&&buildStarted!==null}};
  }
  return {create,vehicleMesh,buildEnvironment,constructionState,workerPose,CITY,buildPark,damagedVehicle,BLOOM_VS,BLOOM_FS,PROFILES,Mesh,VS,FS,districtLots,makeDistrict,sceneQuality,frustumPlanes,visibleSphere,cityParts,appendMesh,perspective,lookAt,multiply};
});



