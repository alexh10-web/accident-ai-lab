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
  const C={black:color('#202529'),rubber:color('#171b1d'),metal:color('#a9b0b4'),chrome:color('#d0d5d7'),glass:color('#293e4a'),head:color('#e9f4f4'),tail:color('#b12c2b'),asphalt:color('#51585c'),grass:color('#728c5c'),concrete:color('#a9aba3'),curb:color('#d1d1c9'),white:color('#eff1e9'),roof:color('#4b5155')};
  const M={matte:0,road:1,grass:2,paint:3,glass:4,emissive:5,metal:6};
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
    constructor(){this.data=[]}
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
  function wheel(g,x,z,r,w){
    g.cylinder(x,r,z,r,w,C.rubber,M.matte,'x',22);
    const out=x+Math.sign(x)*(w*.52);g.cylinder(out,r,z,r*.69,.75,C.chrome,M.metal,'x',18);
    g.cylinder(out+Math.sign(x)*.44,r,z,r*.46,.9,C.black,M.matte,'x',18);
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;g.ellipsoid(out+Math.sign(x)*.9,r+Math.cos(a)*r*.45,z+Math.sin(a)*r*.45,.45,r*.16,r*.16,C.metal,M.metal,6,4)}
    g.cylinder(out+Math.sign(x)*.9,r,z,r*.15,.7,C.chrome,M.metal,'x',10);
  }
  function passenger(car,p,paint){
    const g=new Mesh(),l=car.length*.98,w=Math.min(car.width*.96,l*p.width),h=l*p.height,W=w/2;
    const r=Math.min(w*.235,h*.29),bottom=r*.72,bodyTop=h*p.deck;
    const stations=[[-.50,.77,.78],[-.47,.96,.93],[-.40,1,.99],[-.29,1,1],[-.05,1,1.02],[.18,1,1],[.37,.99,.96],[.46,.92,.89],[.50,.73,.77]];
    g.loft(stations.map(([z,k,hf])=>({z:z*l,w:W*k,h:bodyTop*hf,b:bottom})),paint,M.paint);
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
      wheel(g,s*(W*.89),-l*.31,r,Math.max(3.2,w*.17));
      wheel(g,s*(W*.89),l*.31,r,Math.max(3.2,w*.17));
    }
    g.box(0,bodyTop*.48,-l*.501,w*.58,1.65,.65,C.black,M.matte);
    for(let i=0;i<3;i++)g.box(0,bodyTop*.34+i*.52,-l*.509,w*.52,.14,.12,C.chrome,M.metal);
    g.box(0,bodyTop*.34,l*.501,w*.54,.7,.5,C.black,M.matte);
    g.box(0,bodyTop*.50,l*.505,w*.19,1.2,.23,color('#ddddcf'),M.matte); // blank license plate
    return {g,h,w,l};
  }
  function commercial(car,p,paint){
    const g=new Mesh(),l=car.length*.98,w=Math.min(car.width*.97,l*p.width),h=l*p.height,W=w/2,r=Math.min(w*.21,h*.21);
    if(p.truck){
      const cabZ=-l*.32,cabL=l*.36,cargoZ=l*.13,cargoL=l*.57;
      g.box(0,r*1.1,0,w*.90,r*.8,l*.91,C.black,M.matte);
      g.loft([{z:-l*.50,w:W*.82,h:h*.73,b:r*.6},{z:-l*.46,w:W*.98,h:h*.99,b:r*.6},{z:-l*.22,w:W,h:h,b:r*.6},{z:-l*.13,w:W*.93,h:h*.88,b:r*.6}],paint,M.paint);
      g.box(0,h*.72,-l*.496,w*.78,h*.29,.8,C.glass,M.glass);
      for(const s of [-1,1])g.box(s*W*.987,h*.72,cabZ,.6,h*.25,cabL*.64,C.glass,M.glass);
      g.box(0,h*.55,cargoZ,w*.96,h*.82,cargoL,car.type==='fire'?color('#a62f32'):car.type==='utility'?paint:color('#b9bfc2'),M.paint);
      g.box(0,h*.44,-l*.505,w*.68,h*.23,1,C.black,M.matte);
      for(let i=0;i<5;i++)g.box(0,h*.38+i*h*.028,-l*.515,w*.65,.36,.25,C.chrome,M.metal);
      for(const s of [-1,1])for(const z of [-l*.34,l*.23,l*.36])wheel(g,s*(W*.87),z,r,w*.17);
      if(car.type==='fire'){
        for(let i=0;i<3;i++)g.box(0,h*.985,cargoZ+(i-1)*cargoL*.28,w*.78,.9,cargoL*.25,C.metal,M.metal);
        for(const s of [-1,1])for(let i=0;i<3;i++)g.box(s*W*.98,h*.55,cargoZ+(i-1)*cargoL*.29,.6,h*.56,cargoL*.24,C.metal,M.metal);
        for(const s of [-1,1])g.box(s*W*.99,h*.43,cargoZ,.5,.75,cargoL*.96,color('#f0d384'));
      }
    }else{
      g.loft([{z:-l*.50,w:W*.83,h:h*.86,b:r*.65},{z:-l*.47,w:W*.97,h:h*.98,b:r*.65},{z:-l*.36,w:W,h:h,b:r*.65},{z:l*.38,w:W,h:h,b:r*.65},{z:l*.47,w:W*.95,h:h*.98,b:r*.65},{z:l*.50,w:W*.85,h:h*.9,b:r*.65}],paint,M.paint);
      g.box(0,h*.67,-l*.496,w*.80,h*.44,.65,C.glass,M.glass);
      g.box(0,h*.68,l*.497,w*.72,h*.33,.65,C.glass,M.glass);
      for(const s of [-1,1])for(let i=0;i<8;i++)g.box(s*W*1.005,h*.70,-l*.37+i*l*.105,.65,h*.35,l*.088,C.glass,M.glass);
      for(const s of [-1,1])for(const z of [-l*.30,l*.31])wheel(g,s*(W*.87),z,r,w*.17);
      g.box(0,h*.97,l*.10,w*.48,h*.07,l*.29,C.white,M.metal);
    }
    for(const s of [-1,1]){g.box(s*W*.64,h*.30,-l*.505,w*.22,1.5,.9,C.head,M.emissive);g.box(s*W*.72,h*.29,l*.505,w*.17,1.7,.9,C.tail,M.emissive)}
    return {g,h,w,l};
  }
  function vehicleMesh(car){
    const p=PROFILES[car.type]||PROFILES.sedan,paint=color(car.color||'#a7b3b9'),out=p.box||p.truck?commercial(car,p,paint):passenger(car,p,paint);
    const {g,h,w,l}=out,W=w/2;
    if(car.type==='police'||car.type==='ambulance'||car.type==='fire'||car.type==='utility'){
      const stripe=car.type==='police'?color('#356397'):car.type==='ambulance'?color('#c33a3a'):car.type==='fire'?color('#d5b66b'):color('#e6bc53');
      for(const s of [-1,1])g.box(s*W*1.006,h*.47,0,.37,1.05,l*.80,stripe,M.matte);
      g.box(0,h+1.15,-l*.16,w*.64,1.1,2.7,C.black,M.matte);
      g.box(-w*.18,h+1.95,-l*.16,w*.26,.95,2.6,car.type==='utility'?color('#ffa32c'):color('#3379ee'),M.emissive);
      g.box(w*.18,h+1.95,-l*.16,w*.26,.95,2.6,car.type==='police'?color('#f64a3b'):car.type==='utility'?color('#ffa32c'):color('#3379ee'),M.emissive);
    }
    return out;
  }
  function buildEnvironment(c){
    const g=new Mesh(),grass=c.temp_c<=0&&c.precip_mm>0?color('#d5dedb'):C.grass,road=c.precip_mm>0?mix(C.asphalt,color('#344148'),.30):C.asphalt;
    g.box(0,-14,0,426,18,426,color('#727d73'),M.matte);
    g.box(0,-3.3,0,420,6.6,420,grass,M.grass);
    g.flat(0,0,132,420,.10,road,M.road);
    if(c.has_junction)g.flat(0,0,420,132,.12,road,M.road);
    const sidewalk=(x,z,w,l)=>{g.box(x,1.05,z,w,1.9,l,C.concrete,M.matte);for(let t=-l/2+12;t<l/2;t+=14)g.flat(x,z+t,w,.26,2.04,color('#888e88'));for(let t=-w/2+10;t<w/2;t+=14)g.flat(x+t,z,.26,l,2.05,color('#888e88'));};
    for(const s of [-1,1]){
      if(c.has_junction)for(const t of [-1,1]){sidewalk(s*75,t*143,17,134);sidewalk(t*143,s*75,134,17)}
      else sidewalk(s*75,0,17,420);
      const curb=(x,z,w,l)=>g.box(x,.80,z,w,1.4,l,C.curb,M.matte);
      if(c.has_junction)for(const t of [-1,1]){curb(s*67,t*142,3,136);curb(t*142,s*67,136,3)}
      else curb(s*67,0,3,420);
    }
    for(let z=-194;z<200;z+=26){if(!c.has_junction||Math.abs(z)>78)g.flat(0,z,2.4,14,.21,C.white);if(c.has_junction&&Math.abs(z)>78)g.flat(z,0,14,2.4,.22,C.white)}
    for(const s of [-1,1]){
      if(c.has_junction)for(const t of [-1,1]){g.flat(s*61,t*145,1.35,126,.23,C.white);g.flat(t*145,s*61,126,1.35,.24,C.white)}
      else g.flat(s*61,0,1.35,414,.23,C.white);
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
      for(let i=0;i<5;i++){const a=seed+i*2.39;g.ellipsoid(x+Math.cos(a)*6,23+(i%3)*3,z+Math.sin(a)*6,10,11,10,shades[i%3],M.grass,12,7)}
    }
    const trees=c.has_junction?[[-174,154],[166,-157],[166,160],[-169,-171]]:[[-161,-151],[153,-145],[-167,151],[155,148],[151,16]];
    trees.forEach(([x,z],i)=>{if(!c.has_amenity||x>0||z>0)tree(x,z,i+.3)});
    function lamp(x,z,turn){
      g.box(x,1.8,z,6,3.6,6,color('#6d7675'));g.cylinder(x,17,z,1.35,34,color('#7e898c'),M.metal,'y',10);
      g.box(x+(turn?0:4),33,z+(turn?4:0),turn?2:9,1.5,turn?9:2,color('#7e898c'),M.metal);
      g.box(x+(turn?0:8),32.7,z+(turn?8:0),7,1.5,4,c.is_night?color('#fbe3ab'):C.white,c.is_night?M.emissive:M.matte);
    }
    lamp(-83,116,false);lamp(83,-116,false);
    if(c.has_junction){lamp(118,83,true);lamp(-118,-83,true)}
    if(c.has_amenity){
      const x=-137,z=-138,wall=color('#a9a396'),roof=color('#444c4c'),front=z+33;
      g.flat(x,z,95,88,.08,color('#9d9f92'));g.box(x,17,z,85,34,65,wall,M.matte);g.box(x,35.6,z,90,3.6,70,roof,M.matte);
      g.box(x,37.9,z-15,28,2.5,14,color('#626a68'),M.metal);g.box(x,39.6,z-15,20,1.2,9,C.glass,M.glass);
      g.box(x,18.3,front,.0+82,21,1.1,color('#484e4d'));
      for(const dx of [-28,-12,12,28]){g.box(x+dx,16.3,front+.7,13.4,18.7,1.25,color('#718b8d'),M.glass);g.box(x+dx,8.5,front+1.5,12.7,2.8,.7,color('#d6d3bf'))}
      g.box(x,13,front+1,10.8,24,1.5,C.glass,M.glass);g.box(x,13,front+2,1.0,23,.4,C.chrome,M.metal);
      g.box(x,29,front+1.8,78,8,2.2,color('#2d4640'));g.box(x,23,front+6.6,86,1.8,12,color('#60766a'));
      g.flat(x,front+15,86,26,.17,color('#b5b1a2'));
      for(const dx of [-29,29]){g.cylinder(x+dx,3.6,front+14,.75,7.2,C.metal,M.metal);g.cylinder(x+dx,7.5,front+14,5.6,1.1,color('#987e5e'),M.matte);for(const s of [-1,1])g.box(x+dx+s*8,3,front+14,4.2,6,4.2,color('#7e6a51'))}
    }
    return g;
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
    uniform mat4 uModel,uVP;varying vec3 vWorld,vNormal,vColor;varying float vMat;
    void main(){vec4 world=uModel*vec4(aPos,1.);vWorld=world.xyz;vNormal=normalize(mat3(uModel)*aNormal);vColor=aColor;vMat=aMat;gl_Position=uVP*world;}`;
  const FS=`precision mediump float;varying vec3 vWorld,vNormal,vColor;varying float vMat;
    uniform vec3 uEye;uniform float uNight,uWet,uAlpha;
    float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec3 n=normalize(vNormal);vec3 light=normalize(vec3(-.55,.86,.46));vec3 view=normalize(uEye-vWorld);
      vec3 base=vColor;float grain=noise(floor(vWorld.xz*1.5))-0.5;
      if(vMat>.5&&vMat<1.5){base*=1.+grain*.13+(.5-noise(floor(vWorld.xz*.19)))*.07;}
      if(vMat>1.5&&vMat<2.5){base*=1.+grain*.11+(.5-noise(floor(vWorld.xz*.16)))*.08;}
      float diffuse=max(0.,dot(n,light));float sky=max(0.,n.y);
      vec3 illumination=mix(vec3(.47,.49,.50)+vec3(.46,.43,.38)*diffuse,vec3(.16,.23,.32)+vec3(.19,.25,.37)*diffuse,uNight);
      vec3 shaded=base*illumination+base*.14*sky*(1.-uNight*.5);
      vec3 halfdir=normalize(light+view);float spec=pow(max(0.,dot(n,halfdir)),32.);
      if(vMat>2.5&&vMat<3.5){float fresnel=pow(1.-max(0.,dot(n,view)),2.5);shaded+=vec3(.25,.29,.31)*(spec*.6+fresnel*.14)*(1.-uNight*.6);}
      if(vMat>3.5&&vMat<4.5){float reflectSky=pow(max(0.,n.y),.7);shaded=mix(shaded,vec3(.37,.48,.54)*(1.-uNight*.72),reflectSky*.38);shaded+=vec3(.25)*spec*.7;}
      if(vMat>4.5&&vMat<5.5)shaded=mix(shaded,base,.75+uNight*.2);
      if(vMat>5.5)shaded+=vec3(.26,.29,.30)*spec;
      if(vMat>.5&&vMat<1.5)shaded+=vec3(.16,.21,.23)*pow(max(0.,dot(n,halfdir)),12.)*uWet*.65;
      gl_FragColor=vec4(clamp(shaded,0.,1.),uAlpha);}
  `;
  function create(scene){
    const canvas=document.createElement('canvas');canvas.className='realistic-canvas';canvas.setAttribute('aria-hidden','true');
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:false,preserveDrawingBuffer:false});
    if(!gl)return null;
    const makeShader=(type,source)=>{let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
    const program=gl.createProgram();gl.attachShader(program,makeShader(gl.VERTEX_SHADER,VS));gl.attachShader(program,makeShader(gl.FRAGMENT_SHADER,FS));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);const att=['aPos','aNormal','aColor','aMat'].map(k=>gl.getAttribLocation(program,k));
    const u=Object.fromEntries(['uModel','uVP','uEye','uNight','uWet','uAlpha'].map(k=>[k,gl.getUniformLocation(program,k)]));
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    const upload=g=>{let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.data),gl.STATIC_DRAW);return {buffer:b,count:g.data.length/10}};
    const drop=m=>m&&gl.deleteBuffer(m.buffer);
    const draw=(m,matrix=identity(),alpha=1)=>{if(!m||!m.count)return;gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);for(let i=0;i<4;i++){gl.enableVertexAttribArray(att[i]);gl.vertexAttribPointer(att[i],i===3?1:3,gl.FLOAT,false,40,[0,12,24,36][i])}gl.uniformMatrix4fv(u.uModel,false,matrix);gl.uniform1f(u.uAlpha,alpha);gl.drawArrays(gl.TRIANGLES,0,m.count)};
    const sign=document.createElement('span');sign.className='realistic-cafe-sign';sign.textContent='10Б IT класс';sign.setAttribute('aria-hidden','true');
    scene.append(canvas,sign);
    let active=true,lost=false,env=null,lastEnv='',vp=identity(),lastW=0,lastH=0;
    const cars=new Map(),people=new Map(),signals=new Map();
    const sg=new Mesh();sg.disc(0,.35,0,1,1,color('#151e20'),M.matte,32);const shadow=upload(sg);
    const fireG=new Mesh();fireG.ellipsoid(0,0,0,1,1,1,color('#ff8737'),M.emissive,12,8);const fireMesh=upload(fireG);
    const smokeG=new Mesh();smokeG.ellipsoid(0,0,0,1,1,1,color('#555b5e'),M.matte,12,8);const smokeMesh=upload(smokeG);
    function getMesh(map,key,factory){
      if(!map.has(key)){map.set(key,upload(factory()));if(map.size>160){const k=map.keys().next().value;drop(map.get(k));map.delete(k)}}return map.get(key);
    }
    function render(world,demo=null,state=null){
      if(!active||lost)return;
      const rect=scene.getBoundingClientRect();if(rect.width<2||rect.height<2)return;
      const dpr=Math.min(window.devicePixelRatio||1,1.8),W=Math.round(rect.width*dpr),H=Math.round(rect.height*dpr);
      if(W!==lastW||H!==lastH){lastW=canvas.width=W;lastH=canvas.height=H}
      gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const c=world.conditions,key=[c.has_junction,c.has_crossing,c.has_bump,c.has_amenity,c.is_night,c.precip_mm>0,c.temp_c<=0].join(':');
      if(lastEnv!==key){drop(env);env=upload(buildEnvironment(c));lastEnv=key}
      const angle=parseFloat(document.getElementById('scene-world')?.style.getPropertyValue('--angle')||'-18')||0,az=(34+angle+18)*RAD,el=48*RAD;
      const fov=36*RAD,span=Math.max(600,680/(W/H)),distance=(span*.5)/Math.tan(fov/2);
      const eye=[Math.sin(az)*distance*Math.cos(el),distance*Math.sin(el)-12,Math.cos(az)*distance*Math.cos(el)];
      vp=multiply(perspective(fov,W/H,Math.max(30,distance-480),distance+480),lookAt(eye,[0,-12,0]));
      gl.uniformMatrix4fv(u.uVP,false,vp);gl.uniform3fv(u.uEye,eye);gl.uniform1f(u.uNight,c.is_night?1:0);gl.uniform1f(u.uWet,c.precip_mm>0&&c.temp_c>0?1:0);draw(env);
      const pose=(x,y,z,yaw,pitch=0,roll=0)=>multiply(multiply(multiply(translation(x,y,z),rotationY(-yaw*RAD)),rotationX(pitch*RAD)),rotationZ(roll*RAD));
      if(c.has_signal){
        const light=world.light(),phase=window.AccidentTraffic.signalPhase(world.time,c.has_junction);
        const sl=(x,z,a,l)=>draw(getMesh(signals,l,()=>signalMesh(l,c.is_night)),pose(x,0,z,a));
        if(c.has_junction){sl(82,-89,0,light);sl(-88,82,90,phase.axis==='horizontal'?'green':phase.light==='yellow'?'yellow':'red')}
        else sl(82,-20,0,light);
      }
      const renderCars=demo&&state?demo.scenario.actors.map((car,i)=>({car,p:state.poses[i]})):world.cars.map(car=>({car,p:window.AccidentTraffic.pointOf(car)}));
      // Draw soft contact shadows first, then the actual 3D coachwork and glazing.
      gl.depthMask(false);
      for(const {car,p} of renderCars){if(p.x<0||p.x>420||p.y<0||p.y>420)continue;const off=p.z||0;draw(shadow,multiply(pose(p.x-210,.12,p.y-210,p.angle),scale(car.width*.51+off*.04,1,car.length*.51+off*.04)),.23*(1-clamp(off/150)));}
      gl.depthMask(true);
      for(const {car,p} of renderCars){
        if(p.x<-car.length*.5||p.x>420+car.length*.5||p.y<-car.length*.5||p.y>420+car.length*.5)continue;
        // Don't expose the vehicle outside the edge of the road board.
        if(!demo&&(p.x<car.width*.3||p.x>420-car.width*.3||p.y<car.length*.12||p.y>420-car.length*.12))continue;
        const model=getMesh(cars,[car.type,car.color,car.width,car.length,+!!car.braking].join('|'),()=>vehicleMesh(car).g);
        draw(model,pose(p.x-210,p.z||0,p.y-210,p.angle,p.pitch||0,p.roll||0));
      }
      if(!demo)for(const p of world.pedestrianPoints()){const m=getMesh(people,[p.color,+!!p.umbrella].join('|'),()=>personMesh(p));draw(m,pose(p.x-210,1,p.y-210,p.angle))}
      if(demo&&state&&state.after>=0){
        gl.depthMask(false);for(const p of state.poses){for(let i=0;i<5;i++){
          const a=i*2.4+state.t*1.9,heat=state.fire*(.7+.3*Math.sin(state.t*8+i));draw(fireMesh,multiply(translation(p.x-210+Math.sin(a)*5,6+heat*(9+i*2),p.y-210+Math.cos(a)*5),scale(3.4*heat,7*heat,3.4*heat)),heat*.84);
          const f=((state.after+i*.31)%2.1)/2.1;draw(smokeMesh,multiply(translation(p.x-210+f*10,13+f*52,p.y-210+Math.cos(i)*f*5),scale(4+f*7,4+f*7,4+f*7)),state.smoke*(1-f)*.39);
        }}gl.depthMask(true);
      }
      sign.hidden=!c.has_amenity;
      if(c.has_amenity){const p=transform(vp,[-137,29,-103]);sign.style.left=((p[0]/p[3]+1)*50)+'%';sign.style.top=((1-p[1]/p[3])*50)+'%';sign.style.fontSize=clamp(rect.height/54,5.5,9)+'px'}
    }
    function setActive(value){active=!!value&&!lost;scene.classList.toggle('realistic-view',active);canvas.hidden=!active;sign.hidden=!active;return active}
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;setActive(false);scene.dispatchEvent(new CustomEvent('realistic-unavailable'))});
    setActive(true);
    return {render,setActive,get active(){return active}};
  }
  return {create,vehicleMesh,buildEnvironment,PROFILES,Mesh};
});
