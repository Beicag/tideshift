// Tide Circuit • ceramic sport suits, articulated stride and light-tag effects.
// Model space is in metres. A runner looks along -Z, with the origin at deck level.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = 2 * PI;
const { sin, cos, hypot } = Math;
const suit = 0x16273f, rubber = 0x091527, trim = 0x344b68;
const ice = 0xb9d6e1, pearl = 0xfafaff, safety = 0xff601b;
const teams = [
  { shell: 0x0087f7, dark: 0x114ab9, light: 0x21faff, glow: 0x51eaff },
  { shell: 0xff4815, dark: 0xc8290a, light: 0xffca3b, glow: 0xff702a }
];
function group(parent, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  parent.add(node);
  node.position.set(x, y, z);
  return node;
}

// Map a unit cube onto a rounded shell. Keeping the source in unit coordinates
// is important for the centimetre-scale glove panels and seals.
function roundBox(w,h,d,r) {
  const geometry = new THREE.BoxGeometry(1,1,1,3,3,3);
  const {position,normal}=geometry.attributes;
  const radius=Math.min(w/2,h/2,d/2,r), n=new THREE.Vector3();
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    n.set(Math.abs(x)>.35?x:0,Math.abs(y)>.35?y:0,Math.abs(z)>.35?z:0).normalize();
    position.setXYZ(i, Math.sign(x)*(w/2-radius)+n.x*radius,
      Math.sign(y)*(h/2-radius)+n.y*radius, Math.sign(z)*(d/2-radius)+n.z*radius);
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  return geometry;
}
// Bake the panels, seals and trim of each rigid body part into one vertex-coloured mesh.
function panels() {
  const parts = [];
  function put(geo, tint, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (geo.index) geo = geo.toNonIndexed();
    geo.deleteAttribute('uv');
    if (rx || ry || rz) geo.rotateX(rx).rotateY(ry).rotateZ(rz);
    geo.translate(x, y, z);
    const c = new THREE.Color(tint);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geo);
  }
  return {
    box(c, x, y, z, w, h, d, r = 0, ...angles) {
      put(r ? roundBox(w,h,d,r) : new THREE.BoxGeometry(w, h, d),
        c, x, y, z, ...angles);
    },
    oval(c, x, y, z, w, h, d, ...angles) {
      put(new THREE.SphereGeometry(1, 12, 8).scale(w / 2, h / 2, d / 2), c, x, y, z, ...angles);
    },
    drum(c, x, y, z, r, h, segments = 12, ...angles) {
      put(new THREE.CylinderGeometry(r, r, h, segments), c, x, y, z, ...angles);
    },
    // Tailored, tapered cross-sections. Each row gives height, radii and fore/aft shift.
    shell(c, rows, n = 10) {
      const positions = [];
      for (let i = 0; i < rows.length - 1; i++) {
        const point = (k, j) => {
          const [y, w, d, z = 0] = rows[k];
          const a = (j + .5) * TAU / n;
          return [sin(a) * w, y, cos(a) * d + z];
        };
        for (let j = 0; j < n; j++) {
          const a = point(i, j), b = point(i, j + 1);
          const u = point(i + 1, j), v = point(i + 1, j + 1);
          positions.push(...a, ...b, ...u, ...u, ...b, ...v);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.computeVertexNormals();
      put(geo, c, 0, 0, 0);
    },
    finish() {
      const geo = mergeGeometries(parts);
      parts.forEach(part => part.dispose());
      return geo;
    }
  };
}
function assemble(make) {
  const p = panels();
  make(p);
  return p.finish();
}

function suitParts({ shell: team, dark, light }) {
  const pelvis = assemble(p => {
    p.box(suit, 0, 0, 0, .367, .20, .257, .07);
    p.box(trim, 0, .070, 0, .366, .067, .265, .026);
    p.box(ice, 0, .07, -.138, .139, .055, .020, .008);
    p.box(team, 0, .07, .138, .102, .044, .018);
  });
  const torso = assemble(p => {
    p.shell(suit, [[.05,.165,.108],[.16,.157,.122],[.35,.244,.143],[.5,.2,.1],[.536,.095,.084]]);
    p.shell(rubber, [[.5,.083,.08],[.64,.094,.09]]);
    p.shell(dark, [[.08,.166,.126],[.20,.186,.136],[.27,.21,.145]]);
    p.shell(team, [[.21,.194,.14],[.27,.224,.165],[.402,.255,.172],[.495,.249,.125],[.545,.11,.102],[.55,.08,.08]]);
    p.shell(pearl, [[.372,.255,.169],[.403,.261,.177],[.495,.253,.128],[.524,.196,.119]]);
    p.shell(rubber, [[.506,.157,.125],[.546,.135,.118],[.557,.096,.09]]);
    for (const s of [-1,1]) {
      p.box(pearl, s*.17, .20, -.083, .045, .118, .048, .012, 0, 0, -s*.29);
      p.box(team, s*.096, .395, -.171, .201, .061, .025, .009, 0, 0, s*.29);
      p.box(light, s*.062, .302, -.168, .119, .019, .012, 0, 0, 0, s*.33);
    }
    // The rear power cell is also a large team-coloured silhouette at a distance.
    p.box(trim, 0, .34, .162, .275, .33, .114, .036);
    p.box(team, 0, .353, .203, .219, .28, .093, .035);
    p.box(rubber, 0, .358, .252, .098, .211, .019, .009);
    for (let k = 0; k < 3; k++) p.box(light, 0, .317 + k*.047, .265, .066, .026, .008);
  });
  const head = assemble(p => {
    p.oval(team, 0, .03, 0, .37, .4, .383);
    p.oval(trim, 0, .013, -.053, .377, .319, .38);
    p.oval(0x07172b, 0, .018, -.07, .376, .288, .376);
    p.box(0x154e74, 0, .081, -.237, .16, .025, .014, .007, .14);
    p.box(light, 0, .039, -.253, .106, .012, .014);
    p.box(0xd4ffff, -.053, .043, -.253, .03, .019, .008);
    p.box(pearl, 0, .178, -.007, .209, .09, .316, .044, .12);
    p.box(team, 0, .176, -.01, .065, .107, .328, .03, .12);
    p.box(ice, 0, -.112, -.173, .158, .069, .101, .027, -.30);
    p.box(rubber, 0, -.106, -.227, .094, .021, .01);
    p.box(suit, 0, .057, .175, .232, .080, .031, .012);
    p.box(light, 0, .06, .193, .182, .015, .01);
    for (const s of [-1,1]) {
      p.drum(pearl, s*.177, .003, -.013, .085, .047, 10, 0, 0, PI/2);
      p.drum(dark, s*.202, .003, -.013, .06, .012, 10, 0, 0, PI/2);
      p.drum(light, s*.21, .003, -.013, .032, .011, 10, 0, 0, PI/2);
    }
  });
  const upper = assemble(p => {
    p.shell(suit, [[-.304,.061,.066],[-.215,.08,.083],[-.059,.092,.11],[0,.09,.08]]);
    p.shell(team, [[-.132,.097,.113],[-.033,.118,.123],[.055,.104,.116],[.102,.053,.080],[.108,0,0]]);
    p.shell(pearl, [[-.124,.099,.115],[-.087,.111,.122]]);
    p.oval(rubber, 0,-.306,0,.131,.159,.135);
  });
  const forearm = assemble(p => {
    p.shell(dark,[[-.26,.059,.055],[-.115,.08,.09],[-.01,.067,.064]]);
    p.shell(pearl,[[-.223,.068,.063],[-.106,.088,.098],[-.05,.073,.082]]);
    p.shell(team,[[-.238,.071,.066],[-.174,.078,.082]]);
    p.shell(light,[[-.232,.072,.069],[-.212,.076,.073]]);
    p.box(suit,0,-.309,-.009,.119,.162,.124,.044,.14);
    p.box(team,0,-.32,-.063,.108,.081,.033,.015);
  });
  const thigh = assemble(p => {
    p.shell(suit,[[-.426,.071,.08],[-.30,.097,.104],[-.16,.114,.124],[.009,.103,.125]]);
    p.shell(dark,[[-.298,.101,.109],[-.106,.119,.134]]);
    p.shell(team,[[-.256,.108,.12],[-.128,.121,.134]]);
    p.shell(pearl,[[-.157,.121,.133],[-.12,.121,.136]]);
    p.oval(rubber,0,-.424,0,.16,.178,.167);
  });
  const shin = assemble(p => {
    p.shell(trim,[[-.43,.058,.065],[-.184,.084,.103,.011],[-.03,.075,.075]]);
    p.shell(ice,[[-.373,.072,.077],[-.119,.092,.110,.012],[-.077,.087,.082]]);
    p.shell(team,[[-.345,.078,.09],[-.198,.087,.107,.007]]);
    p.box(pearl,0,-.033,-.073,.15,.16,.086,.036,.087);
  });
  const shoe = assemble(p => {
    p.box(rubber,0,-.076,-.053,.171,.061,.328,.027);
    p.box(team,0,-.018,-.047,.165,.104,.30,.039,.123);
    p.box(pearl,0,-.033,-.144,.163,.08,.127,.035,.14);
    p.box(light,0,-.034,.103,.114,.023,.009);
  });
  return { pelvis, torso, head, upper, forearm, thigh, shin, shoe };
}

// Soft transparent billboards for contact shadows and the light pulse.
function radial() {
  const size = 64, px = new Uint8Array(size * size * 4);
  for (let i=0; i<size*size; i++) {
    const d = hypot((i%size+.5)/32-1,(Math.floor(i/size)+.5)/32-1);
    px.set([255,255,255,Math.round(255*Math.max(0, 1-d*d)**3)],4*i);
  }
  const tex = new THREE.DataTexture(px,size,size);
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeRunner(parent, parts, material, shadowMat, plane, id) {
  const root = group(parent);
  function piece(parent, key, x=0, y=0, z=0) {
    const m = new THREE.Mesh(parts[key],material);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  }
  root.visible = false;
  const shadow = new THREE.Mesh(plane,shadowMat);
  shadow.rotation.x = -PI/2;
  root.add(shadow);
  const pelvis = piece(root,'pelvis'), chest = piece(pelvis,'torso'), head = piece(chest,'head',0,.732,-.009);
  const limbs = [-1,1].map(side=>{
    const arm=piece(chest,'upper',side*.272,.439), elbow=piece(arm,'forearm',0,-.307);
    const thigh=piece(pelvis,'thigh',side*.112,0), knee=piece(thigh,'shin',0,-.43);
    const foot=piece(knee,'shoe',0,-.43);
    return {side,arm,elbow,thigh,knee,foot};
  });
  let phase = id * 2.2, stride = 0, burst = 0, strafe = 0, forwards = 0;
  function update(p,dt,t) {
    root.visible = p.alive;
    if (!p.alive) { burst = stride = 0; return; }
    root.position.set(p.x,p.y,p.z);
    root.rotation.y = p.yaw;
    const speed = hypot(p.vx,p.vz);
    const ease = 1 - Math.exp(-17 * dt);
    stride += (Math.min(1,speed/3.75)-stride) * ease;
    const f = -p.vx*sin(p.yaw)-p.vz*cos(p.yaw), s = p.vx*cos(p.yaw)-p.vz*sin(p.yaw);
    forwards += (f / Math.max(.1,speed) - forwards) * ease;
    strafe += (s / Math.max(.1,speed) - strafe) * ease;
    phase += Math.min(18.6,3.8 * speed)*dt;
    const jump = Math.min(1,p.y*3);
    shadow.position.y = .014 - p.y;
    shadow.scale.setScalar(1.34 + .15*stride - jump*.31);
    const breathe = sin(t*3 + id);
    const hip = .916 + .008*breathe - stride*(.059+.029*cos(phase*2)) - jump*.052;
    pelvis.position.set(.022*stride*sin(phase),hip,0);
    const lean = .055 + .159*stride*forwards;
    chest.rotation.set(lean, -.104*stride*cos(phase), -.133*strafe*stride,'YXZ');
    head.rotation.set(p.pitch*.67 - lean,-chest.rotation.y,-chest.rotation.z*.7);
    for(const {side,arm,elbow,thigh,knee,foot} of limbs) {
      const k = phase + (side < 0 ? PI : 0);
      const wave = -sin(k)*stride;
      const reach = wave*.372;
      const lift = Math.max(0,-cos(k))**2 * stride;
      const dx = side*.04 + reach*strafe;
      const advance = reach*forwards + .042*side + jump*side*.196;
      const drop = hip - .106 - lift*.208 - jump*(side<0?.089:.17);
      // Analytic two-link legs keep the stance foot planted while turning or strafing.
      const angle = Math.acos(Math.min(1,hypot(drop,dx,advance)/.86));
      thigh.rotation.set(Math.atan2(advance,hypot(drop,dx))+angle,0,Math.atan2(dx,drop),'ZXY');
      knee.rotation.x = -2*angle;
      foot.rotation.set(-thigh.rotation.x-knee.rotation.x-.58*lift,0,-thigh.rotation.z);
      const cast = side>0 ? burst : 0;
      const swing = -.67*wave-.23-.02*breathe;
      arm.rotation.set(swing*(1-cast)+cast*(1.36+p.pitch)-lean,0,side*(.122+.116*stride));
      elbow.rotation.x = (.54+stride*.62)*(1-cast)+cast*.21;
    }
    burst *= Math.exp(-dt*8);
  }
  return {root, update, light:()=>{burst=1;}, reset:()=>{ root.visible=false; burst=stride=strafe=forwards=0; phase=id*2.2; }};
}

// Dorsal light band. All glove geometry remains in camera space so that the
// first-person model never intersects scenery, even when facing a wall.
function makeGlove(camera,texture) {
  const glove = group(camera);
  glove.visible = false;
  const material = new THREE.MeshPhongMaterial({
    vertexColors:true, shininess:28, specular:0x2f4a62, fog:false,
  });
  const emissive = new THREE.MeshBasicMaterial({vertexColors:true, fog:false});
  const bindDepth = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z = gl_Position.z * 0.055 - gl_Position.w * 0.935;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.22 + normal.y * 0.14);');
  };
  material.onBeforeCompile = emissive.onBeforeCompile = bindDepth;
  const mount = (geo,mat=material) => {
    const mesh = new THREE.Mesh(geo,mat);
    glove.add(mesh);
    return mesh;
  };
  const colors = [0x00b7fc,0x0086ca,0x0c3959];
  const band = assemble(p => {
    // Protective sleeve, coloured insert and two ribbed seals.
    p.box(suit, 0, -.013, .199, .181, .151, .412, .055);
    p.box(pearl, .009, .03, .232, .195, .126, .27, .04, .075);
    p.box(trim, -.046, .031, .233, .109, .113, .259, .028, .075);
    p.box(suit, -.039, .046, .23, .096, .1, .245, .025, .075);
    p.box(rubber, .042, .084, .244, .067, .013, .196, .006, .081);
    for (let k=0;k<5;k++) p.box(safety,.042,.087+k*.0019,.174+k*.023,.043,.01,.011,.002,.082,.24);
    p.box(safety,0,0,.120,.212,.184,.046,.021);
    p.box(rubber,0,-.002,.081,.215,.183,.056,.026);
    p.box(ice,0,.004,.057,.212,.181,.015,.007);
    p.box(trim,0,.002,.039,.210,.176,.028,.013);
    p.box(rubber,0,.002,.02,.182,.152,.025,.011);
    p.box(0x1075bb,0,.001,.006,.176,.145,.016,.006);
    // The underside and finger joints stay dark for a readable open silhouette.
    p.box(suit,0,-.007,-.087,.190,.112,.2,.038);
    p.oval(trim,-.058,-.015,-.089,.118,.103,.148,-.19,.08,.1);
    p.box(rubber,0,.016,-.112,.194,.085,.137,.03);
    p.box(ice,0,.049,-.087,.172,.041,.14,.019,.03);
    p.box(pearl,0,.055,-.081,.157,.044,.142,.018,.02);
    p.box(safety,-.082,.048,-.077,.015,.022,.082,.006,.045);
    p.box(safety,.082,.048,-.077,.015,.022,.082,.006,.045);
    p.box(ice,.028,.069,.018,.057,.063,.069,.009);
    p.box(suit,.028,.081,.017,.035,.05,.046,.007);
    for (const side of [-1,1]) {
      for (let k=0; k<3; k++) p.box(trim,side*.068,.076,-.111+k*.017,.011,.006,.006,0,0,.31);
    }
    // Recessed ceramic ring with a floating, segmented light dial.
    p.drum(trim,0,.075,-.077,.061,.012,16);
    p.drum(ice,0,.082,-.077,.056,.007,16);
    p.drum(rubber,0,.086,-.077,.051,.006,40);
    p.drum(colors[2],0,.09,-.077,.037,.004,32);
    p.drum(rubber,0,.092,-.077,.031,.005,32);
    for(let n=0;n<24;n++) {
      const a=n*TAU/24;
      p.box(n%6 ? colors[1] : safety, .055*sin(a), .086, -.077+.055*cos(a), .003,.002,.006,0,0,a);
    }
  });
  mount(band);
  mount(assemble(p=>{
    const cyan = 0x48fbff;
    for(let k=0;k<3;k++) p.box(cyan,-.039,.093+k*.0016,.172+k*.024,.049,.009,.009,.002,.07,-.2);
    for(let k=0;k<40;k++) {
      const a=k*TAU/40;
      if (k%10 !== 0) p.box(k<29?cyan:0x056da3,.043*sin(a),.093,-.077+.043*cos(a),.0069,.006,.006,0,a);
    }
    p.drum(0x04aac9,0,.095,-.077,.023,.004,24);
    p.drum(cyan,0,.098,-.077,.017,.004,24);
    p.drum(0xdfffff,0,.102,-.077,.010,.006,24);
  }), emissive);

  const digits = [];
  // Each finger consists of three gloved phalanges, articulated at its base.
  for (let n=0;n<4;n++) {
    const len=[.149,.161,.150,.119][n], r=n===3?.017:.0195;
    const finger = mount(assemble(p=>{
      p.box(trim,0,.005,-len*.2,r*2,.052,len*.61,r);
      p.box(pearl,0,.028,-len*.158,r*1.88,.029,len*.44,.011);
      p.box(n===0?safety:colors[1],0,.038,-len*.237,r*1.77,.009,.013,.004);
      p.box(rubber,0,-.009,-len*.637,r*1.92,.046,len*.49,r*.76,-.48);
      p.box(ice,0,.011,-len*.596,r*1.79,.018,len*.286,.008,-.48);
      p.box(trim,0,-.037,-len*.854,r*1.88,.041,len*.388,.016,-.91);
      p.box(rubber,0,-.055,-len*.948,r*1.78,.039,len*.271,.014,-1.04);
    }));
    finger.position.set((n-1.5)*.046,.005,-.167 + (n-1)**2*.005);
    finger.rotation.y = (.145 - n*.12);
    finger.rotation.z = (.1-n*.071);
    digits.push(finger);
  }
  const thumb = mount(assemble(p=>{
    p.oval(suit,0,0,-.032,.067,.077,.125);
    p.box(ice,0,.026,-.043,.048,.038,.076,.014,.06);
    p.box(safety,0,.027,-.048,.048,.041,.019,.009,.06);
    p.box(rubber,.016,0,-.113,.057,.059,.098,.023,.03,-.45);
    p.box(pearl,.017,.02,-.111,.051,.034,.057,.012,.03,-.45);
  }));
  thumb.position.set(-.076,-.012,-.074);
  thumb.rotation.set(-.12,.86,-.69);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    color:0x13dfff, map:texture, transparent:true, depthWrite:false, depthTest:false,
    blending:THREE.AdditiveBlending, fog:false
  }));
  halo.position.set(0,.11,-.077);
  halo.renderOrder = 99;
  glove.add(halo);
  let light = 0, motion = 0, phase=0;
  function update(p,dt,t,reduced) {
    glove.visible = p.alive;
    const speed = hypot(p.vx,p.vz);
    motion += (Math.min(1,speed/4.25)-motion)*(1-Math.exp(-13*dt));
    phase += Math.min(17,3.8*speed)*dt;
    const bob = reduced ? 0 : .013*motion;
    const k = reduced ? 0 : light;
    const scale = Math.min(1,camera.aspect/1.55);
    const edge = Math.min(1.93,camera.aspect);
    glove.scale.setScalar(.87*scale);
    glove.position.set(.197*edge + bob*sin(phase) - k*.027,
      -.267 + bob*cos(2*phase) - .022*motion*(reduced?0:1) + (reduced?0:sin(t*2.35)*.004) + .023*k,
      -.48 - .038*k);
    glove.rotation.set(.387+.08*k-bob*2*cos(phase),.434+.033*k,.498 + bob*3.8*sin(phase),'YXZ');
    for(let n=0;n<4;n++) digits[n].rotation.x = .088 - n*.088 + light*.126 + motion*.015;
    thumb.rotation.y = .84 + light*.092;
    halo.scale.setScalar(.198+light*.156);
    halo.material.opacity = .38+light*.52+.055*sin(t*4);
    light *= Math.exp(-dt*15);
  }
  function emit(out) {
    light = 1;
    return glove.localToWorld(out.set(-.019,.097,-.256));
  }
  return {update,emit,reset(){glove.visible=false; light=motion=phase=0;}};
}

function makeTrail(parent,texture) {
  const node=group(parent);
  node.visible=false;
  const beam=group(node);
  const geo=new THREE.CylinderGeometry(1,1,1,6,1,true);
  geo.rotateX(PI/2).translate(0,0,.5);
  const line = (size) => {
    const mesh = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      side:THREE.DoubleSide, fog:false
    }));
    mesh.scale.set(size,size,1);
    beam.add(mesh);
    return mesh;
  };
  const core=line(.009), outer=line(.030);
  const spot=new THREE.Sprite(new THREE.SpriteMaterial({
    transparent:true,map:texture,depthWrite:false,blending:THREE.AdditiveBlending,fog:false
  }));
  node.add(spot);
  let life=0;
  return {
    play(from,to,team) {
      node.visible=true;
      life=.125;
      beam.position.copy(from);
      beam.scale.z=beam.position.distanceTo(to);
      beam.lookAt(to.x,to.y,to.z);
      spot.position.copy(to);
      spot.scale.setScalar(.43);
      core.material.opacity=.94;
      outer.material.color.set(team.glow);
      outer.material.opacity=.38;
      spot.material.color.set(team.glow);
      spot.material.opacity=.9;
    },
    tick(dt) {
      if (!node.visible) return;
      life -= dt;
      if(life<=0) {node.visible=false;return;}
      const remaining=life/.125;
      outer.material.opacity=.38*remaining;
      core.material.opacity=.94*remaining;
      spot.scale.setScalar(.55-.2*remaining);
      spot.material.opacity=remaining;
    },
    clear(){node.visible=false;}
  };
}

// An athlete leaves a short burst of illuminated event tiles on being marked.
function makeScatter(parent) {
  const count=20;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshBasicMaterial({transparent:true, depthWrite:false}), count);
  mesh.frustumCulled=false;
  mesh.visible=false;
  parent.add(mesh);
  const tmp=new THREE.Object3D();
  let age=0;
  function tick(dt) {
    if(!mesh.visible) return;
    age+=dt;
    if(age>.48) { mesh.visible=false; return; }
    const decay=1-age/.48;
    mesh.material.opacity=decay;
    for(let i=0;i<count;i++) {
      const a=i*2.4, r=.12+age*(1+i%5*.56);
      tmp.position.set(sin(a)*r,(i%6)*.244+age*(i%3+1)-3*age*age,cos(a)*r);
      tmp.rotation.set(a+age*3,i+age*7,age*4);
      tmp.scale.set(.034*decay,.105*decay,.027*decay);
      tmp.updateMatrix();
      mesh.setMatrixAt(i,tmp.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  return {tick,clear(){mesh.visible=false;}, play(pos,team) {
    mesh.visible=true;
    mesh.position.set(pos.x,pos.y+.29,pos.z);
    mesh.material.color.set(team.glow);
    age=0;
    tick(0);
  }};
}

export function createRunners(scene,camera) {
  const root=group(scene);
  const texture=radial();
  const bodyMat = new THREE.MeshPhongMaterial({vertexColors:true, shininess:28, specular:0x273746});
  const shadowMat = new THREE.MeshBasicMaterial({
    map:texture, transparent:true, color:0x0c2134, opacity:.62, depthWrite:false
  });
  const plane = new THREE.PlaneGeometry(1,1);
  const parts=teams.map(suitParts);
  const players=[null];
  for(let i=1;i<6;i++) players.push(makeRunner(root,parts[i<3?0:1],bodyMat,shadowMat,plane,i));
  const glove=makeGlove(camera,texture);
  const trails=Array.from({length:12},()=>makeTrail(root,texture));
  const scatter=Array.from({length:6},()=>makeScatter(root));
  const from=new THREE.Vector3();
  let next=0,lastPlayers=null;
  return {
    update(list,dt,t,reduced=false) {
      lastPlayers=list;
      for(const p of list) {
        if(p.id===0) glove.update(p,dt,t,reduced);
        else players[p.id].update(p,dt,t);
      }
      for(const trail of trails) trail.tick(dt);
      for(const effect of scatter) effect.tick(dt);
    },
    pulse(e) {
      if(e.id===0) glove.emit(from);
      else {
        players[e.id].light();
        from.copy(e.from);
        from.y-=.22;
      }
      const team=teams[lastPlayers?.[e.id]?.team ?? (e.id<3?0:1)];
      trails[next].play(from,e.to,team);
      next=(next+1)%trails.length;
    },
    tag(e) {
      const p=lastPlayers?.[e.target];
      if(p) scatter[e.target].play(p,teams[p.team]);
    },
    reset() {
      glove.reset();
      for(let i=1;i<6;i++) players[i].reset();
      for(const trail of trails) trail.clear();
      for(const effect of scatter) effect.clear();
      next=0;
      lastPlayers=null;
    }
  };
}
