import * as THREE from 'three';
import { blocks, HALF_X, HALF_Z } from './map.js';

// Pier 07. Generate the world from the same solid bounds that the simulation
// uses. Paint, contact shadows, lighting and signage are built locally once.
const TAU = Math.PI * 2;
const V = THREE.Vector3;
function seeded(s) {
  return () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
}
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { alpha: false });
}
function texture(ctx, aniso = 2) {
  const tex = new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}
function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function polygon(ctx, color, pts) {
  ctx.beginPath();
  for (const [x,y] of pts) ctx.lineTo(x,y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function text(ctx, value, x, y, size, color, align = 'left') {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = '900 ' + size + 'px "Arial Black", Helvetica, sans-serif';
  ctx.fillText(value, x, y);
}
const paint = {
  blue: '#107ba5', pearl: '#e4e6dd', ink: '#2f536e', orange: '#ef602f',
};
const team = ['#027ac2','#e75125'];
const beacon = ['#00e6ff','#ff6a36'];
const lines = '#f2f3e5';
function emblem(ctx,x,y,scale,color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale*1.72,scale*1.72);
  polygon(ctx,color,[[3,14],[17,2],[60,2],[49,14],[38,14],[14,42],[1,42],[24,14]]);
  polygon(ctx,color,[[23,42],[42,20],[55,20],[36,42]]);
  ctx.restore();
}
function cargoAtlas() {
  const g = canvas(2048,2048);
  const r = seeded(6720);
  const uv = {};
  const tag = (x,y,w,h) => [(x+2)/2048,1-(y+h-2)/2048,(x+w-2)/2048,1-(y+2)/2048];
  const dark = '#122b45', white = '#fafcf2';
  Object.entries(paint).forEach(([kind,color],i)=>{
    const y = 512*i;
    const ink = i===1 ? '#274763' : white;
    uv[kind] = {side:tag(0,y,1024,512), door:tag(1024,y,512,512)};
    g.save();
    g.translate(0,y);
    rect(g,color,0,0,1536,512);
    // Long corrugated sides with painted stencils, safety seals and cast lip.
    g.save();
    g.transform(1,0,-.17,1,39,0);
    if(kind==='blue'){
      emblem(g,91,143,1.83,ink);
      text(g,'TIDESHIFT',323,259,97,ink);
      text(g,'MARINE  /  FREIGHT',326,309,27,ink);
    } else if(kind==='pearl'){
      for(let k=0;k<3;k++) {
        const x=145+k*48;
        polygon(g,ink,[[x,167],[x+43,167],[x+103,231],[x+43,295],[x,295],[x+58,231]]);
      }
      text(g,'CARGO',375,262,119,ink);
      text(g,'TRANSPORT  DIVISION',383,304,29,ink);
    } else if(kind==='ink'){
      rect(g,ink,108,98,808,8);
      rect(g,ink,108,355,808,8);
      text(g,'C2',110,302,198,ink);
      text(g,'WEST  BAY',534,217,61,ink);
      text(g,'SEA  LINES  •  FREIGHT',540,266,27,ink);
    } else {
      text(g,'07',499,360,356,ink,'center');
      for(let k of [128,741]) for(let j=0;j<3;j++)
        rect(g,ink,k,221+j*27,131,14);
    }
    g.restore();
    for(let x=37;x<990;x+=45) {
      rect(g,'#0e25362d',x,24,25,465);
      rect(g,'#112c4357',x,24,7,465);
      rect(g,'#ffffff3d',x+25,24,5,465);
      rect(g,'#ffffff18',x+30,24,5,465);
    }
    rect(g,'#20314680',0,17,1024,12);
    rect(g,'#20314650',0,29,1024,5);
    rect(g,'#ffffff47',0,483,1024,5);
    g.save(); g.translate(966,399); g.rotate(-Math.PI/2);
    text(g,'TSFU  1003' + i + '  /  22G1',0,0,18,ink);
    g.restore();
    for (let x of [35,865]) {
      rect(g,dark,x,442,111,24);
      for(let n=0;n<5;n++) polygon(g,'#ffbe37',[[x+n*21,466],[x+n*21+10,442],[x+n*21+21,442],[x+n*21+11,466]]);
    }
    // Twin doors.
    g.translate(1024,0);
    for (let half=0;half<2;half++) {
      const left = 21+half*239;
      for (let k=0;k<4;k++) {
        const top = 58+k*111;
        rect(g,'#0a263f2f',left+10,top,207,65);
        rect(g,'#0a263f5c',left+10,top,207,9);
        rect(g,'#ffffff43',left+10,top+61,207,6);
      }
      for(let dx of [18,199]) {
        const bx=left+dx;
        rect(g,'#142e4b88',bx+4,11,17,485);
        rect(g,'#c4d5d6',bx,11,10,485);
        rect(g,'#647b89',bx+6,11,7,485);
        for(let q of [24,121,235,370,462]) {
          rect(g,dark,bx-7,q+5,30,15);
          rect(g,'#98aab5',bx-7,q,27,12);
        }
        rect(g,dark,bx+(dx===18?0:-51),314,65,13);
        rect(g,'#e2e6df',bx+(dx===18?0:-51),311,65,7);
      }
    }
    rect(g,dark,249,0,14,512);
    text(g,'TSFU',311,84,23,ink);
    text(g,'207 4'+i+'3',311,111,22,ink);
    text(g,['A1','B3','C2','07'][i],76,217,86,ink);
    emblem(g,309,145,1.12,ink);
    rect(g,dark,322,379,102,48);
    text(g,'P  /  07',330,411,20,white);
    polygon(g,'#f3ba39',[[136,366],[177,407],[136,448],[95,407]]);
    text(g,'!',128,421,41,dark);
    g.translate(-1024,0);
    const grade=g.createLinearGradient(0,0,0,512);
    grade.addColorStop(0,'#13203c74'); grade.addColorStop(.09,'#162a3d00');
    grade.addColorStop(.7,'#13293e00'); grade.addColorStop(1,'#13243d75');
    rect(g,grade,0,0,1536,512);
    for(let n=0;n<2500;n++) rect(g,r()>.5?'#0b1c3436':'#fff8de30',1536*r(),512*r(),r()*6,r()*3);
    g.restore();
  });
  for(let i=0;i<2;i++) {
    const y=i*512;
    rect(g,team[i],1536,y,512,512);
    text(g,'07',1583,y+327,271,white);
    text(g,'P I E R    /    '+ (i?'E A S T':'W E S T'),1594,y+414,30,white);
    rect(g,white,1594,y+58,88,12);
    uv['zone'+i]=tag(1536,y,512,512);
    // The team also reads by shape at distance, matching the scoreboard.
    const left=1536+256*i;
    rect(g,team[i],left,1024,256,512);
    rect(g,beacon[i],left,1024,256,19);
    g.save();
    g.translate(left+128,1219);
    polygon(g,white,i?[[0,-96],[88,65],[-88,65]]:[[0,-94],[85,0],[0,94],[-85,0]]);
    rect(g,white,-85,144,170,6);
    text(g,'0 7',0,240,77,white,'center');
    g.restore();
    uv['flag'+i]=tag(left,1024,256,512);
  }
  rect(g,'#ffffff',1536,1536,512,512);
  return {map:texture(g,4),uv};
}

// Build one indexed mesh per static layer, including small fittings. All faces
// have fixed lighting in linear colour space, so no per-object draws or lights.
function batch() {
  const p=[], c=[], uv=[], index=[], colors=new Map();
  const solid=[.875,.125,.875,.125];
  function face(a,b,d,e,color,k=1,region=solid) {
    let tint=colors.get(color);
    if(!tint) { tint=new THREE.Color(color); colors.set(color,tint); }
    const n=p.length/3;
    for(const point of [a,b,d,e]){
      p.push(point.x,point.y,point.z);
      c.push(tint.r*k,tint.g*k,tint.b*k);
    }
    uv.push(region[0],region[1],region[2],region[1],region[2],region[3],region[0],region[3]);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  function panel(center,u,v,color,k=1,region) {
    const a=center.clone().addScaledVector(u,-.5).addScaledVector(v,-.5);
    const b=a.clone().add(u);
    face(a,b,b.clone().add(v),a.clone().add(v),color,k,region);
  }
  function prism(center,u,v,w,color,k=1,regions=null) {
    const surf=(dir,across,up,side,brightness,region)=>{
      panel(center.clone().addScaledVector(dir,.5*side),
        across.clone().multiplyScalar(side),up,region?'#ffffff':color,k*brightness,region);
    };
    surf(w,u,v,1,.92,regions?.z);
    surf(w,u,v,-1,.60,regions?.z);
    surf(u,w.clone().negate(),v,1,.49,regions?.x);
    surf(u,w.clone().negate(),v,-1,1.02,regions?.x);
    panel(center.clone().addScaledVector(v,.5),u,w.clone().negate(),color,k*1.27);
    panel(center.clone().addScaledVector(v,-.5),u,w,color,k*.41);
  }
  function box(x,y,z,w,h,d,color,k,regions) {
    prism(new V(x,y,z),new V(w,0,0),new V(0,h,0),new V(0,0,d),color,k,regions);
  }
  function beam(a,b,width,color,depth=width) {
    const start=new V(...a), along=new V(...b).sub(start);
    const axis=Math.abs(along.y) > .96 * along.length() ? new V(0,0,1) : new V(0,1,0);
    const across=new V().crossVectors(along,axis).normalize().multiplyScalar(width);
    const normal=new V().crossVectors(across,along).normalize().multiplyScalar(depth);
    prism(start.addScaledVector(along,.5),across,along,normal,color);
  }
  function finish(material) {
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geom.setIndex(index);
    return new THREE.Mesh(geom,new THREE.MeshBasicMaterial({vertexColors:true,...material}));
  }
  return {box,beam,face,panel,finish};
}

function deckTexture() {
  const px=48, g=canvas(36*px,51*px),r=seeded(774);
  g.translate(18*px,25.5*px);
  g.scale(px,px);
  rect(g,'#677789',-18,-25.5,36,51);
  // Coated steel panels and recessed tie-downs.
  for(let x=-18;x<18;x+=3) for(let z=-25.5;z<25;z+=3) {
    rect(g,['#aebbc2','#b9c2c4','#b1bfc5','#b2bfc2'][Math.floor(r()*4)],x+.008,z+.008,2.98,2.98);
    rect(g,'#d4dbda',x+.018,z+.018,2.96,.024);
    rect(g,'#d4dbda',x+.018,z+.018,.024,2.96);
    if(Math.abs(x)%6===0) {
      rect(g,'#788493',x-.12,z-.1,.24,.24);
      rect(g,'#485669',x-.066,z-.046,.132,.132);
      rect(g,'#abc0c6',x-.039,z-.024,.078,.078);
    }
  }
  for(let s of [-1,1]) {
    const x=s*16.28;
    rect(g,'#414e60',x-.22,-25.5,.44,51);
    for(let z=-25.5;z<26;z+=.14) rect(g,'#728592',x-.21,z,.42,.046);
    rect(g,'#fcb23e',x-.55*s,-25.5,.15,51);
    rect(g,'#f6f5e3',s*10.3,-25.5,.13,51);
    for(let z=-25.5;z<25.5;z+=2.2) rect(g,lines,s*9.93,z,.1,1.15);
  }
  for(let i=0;i<2;i++){
    g.save(); g.rotate(Math.PI*i);
    rect(g,team[i],-17.6,22,35.2,2.7);
    rect(g,lines,-17.6,21.8,35.2,.10);
    rect(g,lines,-17.6,21.35,35.2,.14);
    for(let z of [18.6,12.8,7.2]) {
      polygon(g,lines,[[-.82,z],[0,z-.5],[.82,z],[.82,z+.31],[0,z-.19],[-.82,z+.31]]);
      if(z===18.6) for(let s of [-1,1]) rect(g,lines,s*1.55,18.8,s*6,.085);
    }
    for(let z of [5.6,12]) for(let s of [-1,1]){
      rect(g,lines,3.27*s,z,.10,2.2);
      rect(g,lines,3.27*s,z-2.5,.10,1.5);
    }
    for(let side of [-1,1]) {
      text(g,'0'+(side>0?'1':'2'),side*12.2,19.1,1.56,'#f6f7ed','center');
      rect(g,'#f7b640',side*12.2-1.15,16.96,2.3,.15);
      for(let n=0;n<11;n++) rect(g,lines,side*12.2-1.15+n*.21,19.43,.12,.24);
    }
    g.restore();
  }
  g.strokeStyle=lines;g.lineWidth=.12;
  g.beginPath();g.arc(0,0,4.2,0,TAU);g.stroke();
  for(const {x,z,w,d} of blocks){
    g.fillStyle='#46525e';g.fillRect(x-w/2-.26,z-d/2-.26,w+.52,d+.52);
    for(let a of [-1,1]) for(let b of [-1,1]) {
      const sx=x+a*(w/2+.38), sz=z+b*(d/2+.38);
      rect(g,'#ffb832',sx,sz,-a*.91,-b*.17);
      rect(g,'#ffb832',sx,sz,-a*.17,-b*.91);
    }
  }
  for(let i=0;i<32000;i++){
    const x=36*r()-18,y=51*r()-25.5;
    rect(g,r()>.66?'#fffff43a':'#21374b22',x,y,r()*.063,r()*.035);
  }
  // Consolidate shadow silhouettes before compositing to avoid double-dark
  // overlaps. Sunlight arrives from the port quarter.
  const mask = canvas(g.canvas.width,g.canvas.height);
  mask.setTransform(g.getTransform());
  rect(mask,'#ffffff',-20,-27,40,54);
  for(const {x,z,w,d,h} of blocks) {
    const l=x-w/2,rt=x+w/2,a=z-d/2,b=z+d/2,dx=h*.7,dz=-h*.47;
    polygon(mask,'#909fba',[[l,a],[l+dx,a+dz],[rt+dx,a+dz],[rt+dx,b+dz],[rt,b],[l,b]]);
  }
  for(let s of [-1,1]) for(let z=-24;z<=24;z+=3){
    const x=17.25*s;
    polygon(mask,'#9babc1',[[x,z-.05],[x+.88,z-.69],[x+.88,z-.57],[x,z+.07]]);
  }
  g.save();
  g.resetTransform();g.globalCompositeOperation='multiply';g.filter='blur(1.7px)';
  g.drawImage(mask.canvas,0,0);g.restore();
  g.shadowBlur=px*.38;g.shadowColor='#18263cba';
  for(const {x,z,w,d} of blocks) rect(g,'#222c37',x-w/2,z-d/2,w,d);
  return texture(g,4);
}

function skyPanorama() {
  const g=canvas(4096,1152), r=seeded(132);
  const sky=g.createLinearGradient(0,0,0,1060);
  sky.addColorStop(0,'#0b579d');sky.addColorStop(.55,'#298cd9');
  sky.addColorStop(.78,'#62baef');sky.addColorStop(.93,'#aee1f7');sky.addColorStop(1,'#e8f8fc');
  rect(g,sky,0,0,4096,1152);
  function ellipse(x,y,a,b,fill) {
    g.beginPath();g.ellipse(x,y,a,b,0,0,TAU);g.fillStyle=fill;g.fill();
  }
  // Backlit cumulus painted in depth layers. Wrap the skyline along the seam.
  for(let n=0;n<37;n++){
    const x=r()*4096,y=950-r()*115-(n>29?135:0),s=.3+r()*.8;
    const puffs=[];
    for(let j=0;j<21;j++){
      const d=(r()-.5)*475;
      const rad=(16+r()*83)*(1-Math.abs(d)/300);
      puffs.push([d,Math.abs(d)*.17-rad*.77,rad*1.24,rad]);
    }
    for(let off of [-4096,0,4096]){
      if(x+off < -400 || x+off>4496) continue;
      g.save();g.translate(x+off,y);g.scale(s,s);
      g.globalAlpha=n>29 ? .78 : .95;
      const grad=g.createLinearGradient(0,-166,0,63);
      grad.addColorStop(0,'#fffdf2');grad.addColorStop(.46,'#f6fcff');
      grad.addColorStop(.75,'#d4efff');grad.addColorStop(1,'#acdbf5');
      for(let [dx,dy,w,h] of puffs) ellipse(dx,dy,w,h,grad);
      ellipse(0,16,230,28,grad);
      g.globalAlpha=.38;
      for(let [dx,dy,w,h] of puffs) ellipse(dx+15,dy+30,w*.92,h*.68,'#cae7fc');
      g.globalAlpha=.21;
      for(let i=0;i<3;i++) ellipse((i-3)*71,57+i*7,115-i*13,1+i*.65,'#fffefc');
      g.restore();
    }
  }
  const glow=g.createRadialGradient(380,480,23,380,480,420);
  glow.addColorStop(0,'#fffde6');glow.addColorStop(.065,'#ffeec98c');
  glow.addColorStop(.4,'#ffffe031');glow.addColorStop(1,'#ffffff00');
  rect(g,glow,0,0,840,975);
  const tex=texture(g,1);tex.wrapS=THREE.RepeatWrapping;
  const sphere=new THREE.SphereGeometry(32,80,40);
  const uv=sphere.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setY(i,Math.max(0,(uv.getY(i)-.44)/.56));
  const skybox=new THREE.Mesh(sphere,new THREE.MeshBasicMaterial({map:tex,side:THREE.BackSide,fog:false,depthWrite:false}));
  skybox.frustumCulled=false;
  skybox.onBeforeRender=(_renderer,_scene,camera)=>{
    skybox.matrixWorld.copyPosition(camera.matrixWorld);
  };
  skybox.renderOrder=-1;
  return skybox;
}

function sea() {
  const plane=new THREE.PlaneGeometry(322,322);
  plane.rotateX(-Math.PI/2);
  const mat=new THREE.ShaderMaterial({
    uniforms:{clock:{value:0}},
    vertexShader:`
      varying vec3 point;
      void main(){
        point=(modelMatrix * vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }
    `,
    fragmentShader:`
      uniform float clock;
      varying vec3 point;
      void main(){
        vec2 p=point.xz;
        float d=distance(point,cameraPosition);
        float t=clock*1.1;
        float swell=sin(p.x*.8+p.y*1.2-t)+sin(p.y*.53-p.x*.5+t);
        float ripple=sin(p.y*10.+swell*2.+t)*sin(p.x*2.+swell-.8*t);
        float glint=smoothstep(.77,.99,ripple+ .12*swell);
        vec3 col=mix(vec3(.002,.41,.515),vec3(.006,.19,.37),smoothstep(.0,45.,d));
        float pier=abs(abs(p.x)-44.);
        float ship=abs(p.y+sign(p.x)*5.);
        float shade=(1.-smoothstep(3.,9.,pier+.18*swell))*(1.-smoothstep(16.,21.,ship));
        float deck=smoothstep(17.,20.,abs(p.x)) + smoothstep(24.,27.,abs(p.y));
        col*=mix(.38,1.,min(deck,1.)*(1.-shade));
        col+=.018*swell+ .28*glint;
        gl_FragColor=vec4(mix(col,vec3(.59,.87,1.),smoothstep(16.,155.,d)),1.);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new THREE.Mesh(plane,mat);mesh.position.y=-2.45;
  return mesh;
}

function freight(b,atlas) {
  const {box}=b;
  const steel='#26384a';
  for (const {x,z,w,d,paint:base,upper} of blocks){
    for (const [i,kind] of [base,upper].entries()) {
      if(!kind) continue;
      const y=3.05*i, color=paint[kind], side=atlas.uv[kind];
      const faces=w>d ? {x:side.door,z:side.side} : {x:side.side,z:side.door};
      box(x,y+1.525,z,w-.045,2.98,d-.045,color,1,faces);
      for(let a of [-1,1]) {
        const x1=x+a*(w/2-.07),z1=z+a*(d/2-.07);
        for(let end of [-1,1]) {
          const zx=z+end*(d/2-.075);
          box(x1,y+1.53,zx,.15,2.93,.15,color,.80);
          for(let level of [.08,2.97]) {
            box(x1,y+level,zx,.19,.16,.19,steel);
            box(x1,y+level+.012,zx,.193,.05,.193,'#d9a34b');
          }
        }
        for(let level of [.08,2.97]){
          box(x1,y+level,z,.15,.14,d-.27,color,.87);
          box(x,y+level,z1,w-.27,.14,.15,color,.87);
        }
      }
      if(i===0 && upper) continue;
      // Roof ribs are only visible from the aerial preview.
      const horizontal=w>d;
      for(let j=1;j<12;j++) {
        const d1=j/12-.5;
        box(x+(horizontal ? w*d1 : 0), y+3.025, z+(horizontal ? 0 : d*d1),
            horizontal ? .12 : w-.3, .044, horizontal ? d-.3 : .12, color, 1.05);
      }
    }
  }
}

function perimeter(b,atlas) {
  const {box,beam,panel}=b, metal='#344d63', zinc='#d9e2e2', gold='#ffac32';
  box(0,-1.5,0,35.95,2.94,50.9,metal);
  for(let s of [-1,1]){
    const x=s*(HALF_X+.31);
    box(x,.175,0,.28,.35,49.0,metal);
    box(x,.36,0,.31,.035,49.0,gold);
    for(let y of [.68,1.03]) box(x,y,0,.065,.068,49,zinc);
    for(let z=-24;z<=24;z+=3){
      box(x,.66,z,.092,.84,.092,metal);
      box(x,1.054,z,.114,.087,.114,gold);
      if(z%6===0){
        box(x,.23,z,.39,.46,.58,metal);
        box(x,.4,z,.415,.1,.62,zinc);
      }
    }
    for(const z of [-21,-5,5,21]){
      box(x-.05*s,.56,z,.16,.96,2.2,metal);
      box(x-.16*s,.94,z,.036,.078,1.92,beacon[z>0?0:1]);
      for(let j=-2;j<=2;j++) box(x-.15*s,.58,z+j*.36,.10,.31,.14,'#748992');
    }
    const i=s>0?0:1, z=s*(HALF_Z+.35);
    const blue=team[i];
    // Low stern bulkhead with two high outriggers. Preserve a broad view
    // across the water from both teams' starting positions.
    box(0,.77,z,34.7,1.54,.54,metal);
    box(0,1.35,z,34.7,.26,.58,blue);
    box(0,1.56,z,34.7,.08,.61,zinc);
    for(let k=-8;k<=8;k++) {
      box(2*k,.66,z-.29*s,.13,1.32,.16,zinc);
      if(k%2===0) box(2*k,1.3,z-.32*s,.65,.09,.03,beacon[i]);
    }
    for(let sign of [-1,1]){
      const q=sign*11.6;
      box(q,1.8,z+s*1.4,5.9,3.62,3.15,zinc);
      box(q,3.1,z+s*1.36,5.97,.54,3.23,metal);
      box(q,3.67,z+s*1.4,6.28,.21,3.68,blue);
      box(q+sign*2.2,2.65,z+.6*s,1.05,5.3,1.3,metal);
      box(q+sign*2.2,5.26,z+.6*s,1.16,.13,1.44,beacon[i]);
      panel(new V(q,2.22,z-.21*s),new V(-1.31*s,0,0),new V(0,1.31,0),'white',1,atlas.uv['zone'+i]);
      for(let k=0;k<2;k++) {
        const a=q+sign*(k*1.65-1.5);
        box(a,4.04,z+s*.62,1.34,.55,.91,metal);
        for(let d=0;d<4;d++) box(a,3.87+.115*d,z+.14*s,1.25,.04,.09,zinc);
      }
      // Outboard banners sit behind the rails, clear of the walkable deck.
      const mast=17.69*sign, f=14.6*s;
      box(mast,2.77,f,.1,6.15,.12,metal);
      box(mast+sign*.78,5.7,f,1.72,.11,.12,metal);
      box(mast+sign*.78,2.99,f,1.72,.11,.12,metal);
      const face='flag'+i;
      for(let side of [-1,1]) panel(new V(mast+sign*.81,4.34,f+side*.012),
        new V(1.35*side,0,0),new V(0,2.67,0),zinc,1,atlas.uv[face]);
    }
    // Mast and the deck side floodlights.
    const center=s*18, sideX=18.85*s;
    box(18*s,-.42,center,2.0,1.14,1.62,metal);
    beam([sideX,0,center],[sideX,8.15,center],.2,metal);
    box(sideX,8.25,center,2.75,.8,.55,metal);
    for(let j=-1;j<2;j++) box(sideX+j*.83,8.29,center,.69,.59,.62,'#fffedd');
    box(sideX,8.74,center,.12,.24,.12,'#ff5737');
  }
}

function gantry(b,x,z,h,dir) {
  const {box,beam}=b;
  const orange='#f97732', light='#ff9b4c', dark='#2b4256', deck='#e5e9df';
  const pivot=x+dir*3.7, end=x+dir*25;
  box(x,-1.63,z,12.12,3.47,18.62,dark);
  box(x,-.1,z,12.22,.28,18.73,deck);
  for(let a of [-1,1]){
    const q=x+a*4.2;
    box(q,.35,z,2.55,2.4,16.5,dark);
    for(let m of [-1,1]){
      const f=z+m*6.35;
      beam([q,1,f],[x+a*3.08,h,z+m*2.02],1.18,orange,1.35);
      box(q,2.25,f,1.82,2.03,1.68,deck);
      beam([q,6.2,z+m*5.03],[x+a*3.2,h*.72,z-m*3.25],.28,light);
    }
    box(q,5.7,z,.68,.93,11.5,orange);
  }
  box(x,h-.36,z,9.5,1.3,6.3,orange);
  box(x,h+.37,z,10.85,.18,6.8,dark);
  box(x-dir*6.2,h+1.42,z,5.8,2.53,5.76,deck);
  box(x-dir*6.2,h+1.8,z,5.86,.72,5.85,dark);
  box(x-dir*6.2,h+2.85,z,6.68,.44,6.49,orange);
  box(x-dir*8.0,h+4,z,.48,2.3,.54,dark);
  for(let s of [-1,1]){
    const f=z+1.74*s;
    beam([x-dir*2,h,f],[pivot,h+9,f],.79,orange);
    beam([x+dir*4,h,f],[pivot,h+9,f],.68,orange);
    for(let distance of [-8,13,24]){
      beam([pivot,h+8.9,f],[x+dir*distance,h+1.6,f],.106,dark);
    }
    box(x+dir*9.4,h+.10,f,31.35,.84,.61,orange);
    box(x+dir*9.4,h+1.64,f,31.35,.36,.42,light);
    for(let j=0;j<15;j++){
      const a=x+dir*(-6+j*2.07),c=j%2;
      beam([a,h+(c ? 1.61 : .35),f],[a+dir*2.07,h+(c ? .35 : 1.61),f],.21,orange);
    }
    box(pivot,h+9.35,f,.38,.68,.37,'#fb4232');
  }
  for(let k=0;k<9;k++) box(x+dir*(k*3.45-3.3),h+.16,z,.38,.33,3.55,dark);
  box(pivot,h+8.8,z,1.1,.94,4.72,light);
  box(end,h+.94,z,1.2,2.12,4.39,deck);
  const trolley=x+dir*12.1;
  box(trolley,h-.62,z,3.37,1.16,4.74,dark);
  box(trolley+dir*1.13,h-1.6,z,1.78,1.47,2.2,'#b8d2cf');
  box(trolley+dir*1.13,h-1.39,z,1.83,.69,2.31,'#264359');
  for(let s of [-1,1]) {
    for(let q of [-1,1]) box(trolley+q*.55,h-3.8,z+s*1.23,.065,6.6,.065,dark);
  }
  box(trolley,h-7.1,z,1.65,.58,4.35,orange);
  for(let q=-3;q<4;q++) box(trolley,h-7.15,z+q*.56,1.69,.49,.19,dark);
}

function skyline(b) {
  const {box,beam,face}=b,r=seeded(359);
  const metal='#364e63',pearl='#f1f1e0',bluegray='#729ab0';
  // A faceted ring of islands with shaded foothills.
  for(let layer=0;layer<2;layer++){
    const ring=[],n=131;
    for(let i=0;i<n;i++){
      const a=TAU*i/n;
      const rad=111-layer*28+r()*9,top=(.7+.3*Math.sin(a*3.2))*(19+r()*13+8*Math.sin(a*8))*(1.0-.47*layer);
      ring.push([new V(Math.cos(a)*rad,top,Math.sin(a)*rad),new V(Math.cos(a+.024)*(rad-17),-5,Math.sin(a+.024)*(rad-17))]);
    }
    for(let i=0;i<n;i++){
      const [a,c]=ring[i],[d,e]=ring[(i+1)%n];
      face(a,d,e,e,'#426f94',.67+.63*r());
      face(a,e,c,c,'#3a6183',.86+.6*r());
      if(a.y>23 && !layer){
        const snow=a.clone().lerp(c,.18);
        snow.x*=.998;snow.z*=.998;
        face(a.clone().multiplyScalar(.999),a.clone().lerp(d,.46),snow,snow,'#edf4ff');
      }
    }
  }
  // Port city on the far shore. Leave open channels between the piers.
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    if(i===0 || i===4) continue;
    const x=Math.cos(a)*64,z=Math.sin(a)*64;
    box(x,-1.31,z,31,2.8,18,metal);
    for(let j=0;j<9;j++) {
      const q=x+(r()-.5)*27,f=z+(r()-.5)*12,h=3+Math.pow(r(),2)*14;
      const w=2+r()*4,d=3+r()*3;
      box(q,h*.5,f,w,h,d,r()>.35?pearl:bluegray);
      for(let k=2;k<h;k+=1.85) box(q,k,f,w+.06,.73,d+.02,bluegray,.62);
      box(q,h+.3,f,w*.66,.72,d*.7,metal);
      if(h>11) beam([q,h,f],[q,h+4,f],.14,metal);
    }
  }
  for(let s of [-1,1]){
    const x=s*44,z=s>0?-6:5;
    box(x,-1.52,z,8.1,5.6,34,metal);
    box(x,.86,z,8.27,.52,34.2,'#eb5a37');
    box(x,-1.96,z,8.24,.39,34.1,'#8aa2a9');
    for(let end of [-1,1]){
      for(let side of [-1,1]){
        const prow=new V(x,1.27,z+end*22);
        const bow=new V(x+side*4.05,1.27,z+end*17);
        const inner=new V(x,-2.6,z+end*20.45);
        face(prow,bow,new V(bow.x,-2.6,bow.z),inner,metal);
        face(prow,bow,new V(x,1.27,bow.z),prow,pearl);
        beam([bow.x,1.28,bow.z],[x,1.28,prow.z],.19,'#eb5a37');
      }
    }
    for(let k=0;k<11;k++) {
      box(x-s*4.09,-.12,z+(k-5)*2.7,.09,.28,.8,pearl);
    }
    for(let j=0;j<7;j++) for(let k=0;k<2;k++){
      const h=1+Math.floor(r()*3);
      for(let m=0;m<h;m++){
        const u=x+(k?1.66:-1.66),v=2.56+m*2.45,f=z-13.5+j*3.57;
        const color=[paint.orange,bluegray,pearl,paint.ink,paint.blue][Math.floor(r()*5)];
        box(u,v,f,3.21,2.39,3.45,color);
        if(k===(s>0?0:1)) for(let r=-2;r<=2;r++) box(u-s*1.62,v,f+.59*r,.068,2.01,.21,color,.7);
      }
    }
    box(x,4.16,z+11,7.4,6.23,4.4,pearl);
    box(x,7.83,z+11,9,1.45,5.1,pearl);
    box(x,7.97,z+11,9.05,.55,5.15,metal);
    box(x,11.23,z+11,.32,5.72,.32,metal);
    box(x,12.6,z+11,.5,.28,2.7,pearl);
  }
}

function gulls() {
  const b=batch(),r=seeded(712);
  for(let n=0;n<12;n++){
    const angle=Math.floor(n/4)*TAU/3+r()*.46;
    const x=Math.cos(angle)*29,z=Math.sin(angle)*29,y=8+r()*7;
    for(let s of [-1,1]){
      const a=new V(x,y,z),v=new V(x+.35*s,y+.24,z-.17),e=new V(x+.79*s,y+.19,z+.09);
      b.face(a,v,e,new V(x+.3*s,y+.16,z+.23),'#4a6274');
      b.face(a,v,e,new V(x-.05*s,y,z+.16),'#e5f3f6');
    }
  }
  return b.finish({side:THREE.DoubleSide});
}

export function createHarbor(scene) {
  scene.background=new THREE.Color('#bce3fd');
  scene.fog=new THREE.Fog('#cae7f1',20,145);
  const sky=skyPanorama(), seaMesh=sea(), flock=gulls();
  const atlas=cargoAtlas(), deckMap=deckTexture();
  const deck=new THREE.Mesh(new THREE.PlaneGeometry(36,51),new THREE.MeshBasicMaterial({map:deckMap}));
  deck.rotation.x=-Math.PI/2;
  const near=batch(), far=batch();
  freight(near,atlas);
  perimeter(near,atlas);
  skyline(far);
  gantry(far,-23.7,-21,14.6,1);
  gantry(far,30.6,30,18,-1);
  gantry(far,28,-43,13.8,-1);
  const world=near.finish({map:atlas.map}), surroundings=far.finish({side:THREE.DoubleSide});
  const key=new THREE.DirectionalLight(0xffecd3,2.04);
  key.position.set(-.7,1,.47);
  const fill=new THREE.HemisphereLight(0xe4f4ff,0xb1c7e2,1.95);
  scene.add(sky,seaMesh,deck,world,surroundings,flock,key,fill);
  return {
    update(t) {
      seaMesh.material.uniforms.clock.value=t;
      flock.rotation.y=t*.051;
      flock.position.y=.53*Math.sin(t*.33);
    },
    setQuality(high) {
      flock.visible=high;
      const level=high?4:1;
      for(const tex of [deckMap,atlas.map]) {
        if(tex.anisotropy!==level) { tex.anisotropy=level;tex.needsUpdate=true; }
      }
    },
  };
}
