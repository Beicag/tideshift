import { blocks, HALF_X, HALF_Z } from './map.js';

export const PULSE_COOLDOWN = 0.26;
export const RESPAWN_TIME = 2.4;
const RADIUS = 0.42, EYE = 1.6, MAX_STEP = 1 / 60;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const distance = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
const turn = (from, to, step) => {
  const delta = Math.atan2(Math.sin(to-from), Math.cos(to-from));
  return from + clamp(delta, -step, step);
};

const walls = blocks.map(({x,z,w,d,h}) => ({
  l: x - w/2, r: x + w/2, n: z - d/2, s: z + d/2, h
}));

// All cover is taller than the highest jump. Walkers need an extra
// margin around each box, but a glow trail can pass right by its face.
function clear(a, b, margin = 0) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const {l,r,n,s} of walls) {
    if (Math.max(a.x,b.x) <= l-margin || Math.min(a.x,b.x) >= r+margin ||
        Math.max(a.z,b.z) <= n-margin || Math.min(a.z,b.z) >= s+margin) continue;
    if (dx === 0 || dz === 0) return false;
    const x1 = (l-margin-a.x)/dx, x2 = (r+margin-a.x)/dx;
    const z1 = (n-margin-a.z)/dz, z2 = (s+margin-a.z)/dz;
    if (Math.max(Math.min(x1,x2),Math.min(z1,z2)) <
        Math.min(Math.max(x1,x2),Math.max(z1,z2))) return false;
  }
  return true;
}

function move(p, dx, dz, dt) {
  let x = clamp(p.x + dx, RADIUS - HALF_X, HALF_X - RADIUS);
  let z = clamp(p.z + dz, RADIUS - HALF_Z, HALF_Z - RADIUS);
  // Resolve axes separately so sliding along a container never catches.
  for (const {l,r,n,s} of walls) {
    if (p.z <= n-RADIUS || p.z >= s+RADIUS) continue;
    if (x > l-RADIUS && x < r+RADIUS) x = dx > 0 ? l-RADIUS : r+RADIUS;
  }
  for (const {l,r,n,s} of walls) {
    if (x <= l-RADIUS || x >= r+RADIUS) continue;
    if (z > n-RADIUS && z < s+RADIUS) z = dz > 0 ? n-RADIUS : s+RADIUS;
  }
  p.vx = (x-p.x)/dt;
  p.vz = (z-p.z)/dt;
  p.x = x;
  p.z = z;
}

// Navigation uses the visible corners of the same boxes as collision.
// Precompute routes on this small graph once, then only connect endpoints.
const corners = [];
for (const {l,r,n,s} of walls) {
  for (const x of [l-0.76,r+0.76]) for (const z of [n-0.76,s+0.76]) {
    const v = {x,z};
    if (Math.abs(x)<HALF_X-RADIUS && Math.abs(z)<HALF_Z-RADIUS && clear(v,v,RADIUS))
      corners.push(v);
  }
}
const count = corners.length;
const costs = corners.map(a => corners.map(b => clear(a,b,RADIUS) ? distance(a,b) : Infinity));
const next = corners.map(() => corners.map((_,i) => i));
for (let k=0; k<count; k++) for (let i=0; i<count; i++) for (let j=0; j<count; j++) {
  if (costs[i][k]+costs[k][j] < costs[i][j]) {
    costs[i][j] = costs[i][k]+costs[k][j];
    next[i][j] = next[i][k];
  }
}

export function routeBetween(a,b) {
  if (clear(a,b,RADIUS)) return [b];
  let start=-1, end=-1, best=Infinity;
  const tails = corners.map(v => clear(v,b,RADIUS) ? distance(v,b) : Infinity);
  for (let i=0; i<count; i++) {
    if (!clear(a,corners[i],RADIUS)) continue;
    const head = distance(a,corners[i]);
    for (let j=0; j<count; j++) {
      const length = head + costs[i][j] + tails[j];
      if (length < best) { best=length; start=i; end=j; }
    }
  }
  if (start === -1) return [];
  const path = [corners[start]];
  while (start !== end) {
    start = next[start][end];
    path.push(corners[start]);
  }
  path.push(b);
  return path;
}

// Intersect a finite light trace with the deck, containers and avatars.
function trace(players, p, origin, direction) {
  const {x,y,z} = origin;
  const dx=direction.x || 1e-10, dy=direction.y || 1e-10, dz=direction.z || 1e-10;
  let range = dy < 0 ? Math.min(80,-y/dy) : 80;
  for (const {l,r,n,s,h} of walls) {
    const x1=(l-x)/dx, x2=(r-x)/dx, z1=(n-z)/dz, z2=(s-z)/dz;
    const entry=Math.max(0,Math.min(x1,x2),Math.min(z1,z2));
    if (entry <= Math.min(range,Math.max(x1,x2),Math.max(z1,z2)) && y+dy*entry < h)
      range=entry;
  }
  let hit=null;
  const planar = dx*dx+dz*dz;
  for (const other of players) {
    if (!other.alive || other.team === p.team) continue;
    const rx = other.x-x, rz = other.z-z;
    const a = (rx*dx+rz*dz)/planar;
    const offX=rx-dx*a, offZ=rz-dz*a;
    const span2 = 0.48**2 - offX*offX - offZ*offZ;
    if (span2 < 0) continue;
    const span = Math.sqrt(span2/planar);
    const y1=(other.y-y)/dy, y2=(other.y+1.94-y)/dy;
    const near=Math.max(0,a-span,Math.min(y1,y2));
    if (near < range && near <= Math.min(a+span,Math.max(y1,y2))) {
      range=near;
      hit=other;
    }
  }
  return {hit, to:{x:x+dx*range, y:y+dy*range, z:z+dz*range}};
}

function spawn(id, time) {
  const team=id<3 ? 0 : 1;
  return {
    id, team, x:[0,-4,4][id%3], y:0, z:team ? -20.5 : 20.5,
    yaw:team ? Math.PI : 0, pitch:0, vx:0, vz:0, vy:0, score:0,
    alive:true, cooldown:0, respawn:0, born:time, jumping:false
  };
}

export class Match {
  constructor({difficulty='normal',seed=Math.floor(Math.random()*0x100000000),
               duration=180,onEvent=()=>{}}={}) {
    this.seed = seed >>> 0;
    this.randomState = this.seed;
    this.difficulty = difficulty;
    this.onEvent = onEvent;
    this.players = Array.from({length:6},(_,i)=>spawn(i,0));
    this.brains = this.players.map(p=>p.id ? this.brain(p) : null);
    this.scores = [0,0];
    this.duration = duration;
    this.left = duration;
    this.time = 0;
    this.ended = false;
    this.winner = null;
  }
  // Local, repeatable random stream. Visual effects cannot change the result.
  random() {
    this.randomState = (this.randomState + 0x6D2B79F5) >>> 0;
    let n = this.randomState;
    n = Math.imul(n ^ n >>> 15, n | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0)/4294967296;
  }
  brain(p) {
    const side = Math.sign(p.x) || (this.random()<0.5 ? -1 : 1);
    const lane = side * (this.random()<0.78 ? 4.6+this.random()*3.4 : 15.95);
    return {hard:p.team===1 && this.difficulty==='hard',
      path:routeBetween(p,{x:lane,z:0}), crossing:true,
      nextLook:0, focus:null, nextPulse:0, strafe:side, sidestepAt:0,
      speed:3.3+this.random()*0.95, stalled:0, lastX:p.x, lastZ:p.z};
  }
  update(dt,input={}) {
    if (this.ended || !Number.isFinite(dt) || dt<=0) return;
    // Substeps keep collision safe on slow frames. A pulse exactly at
    // the buzzer belongs to neither team.
    let remaining=dt;
    while (remaining>1e-10) {
      const step=Math.min(MAX_STEP,remaining);
      remaining-=step;
      this.time+=step;
      this.left=this.duration-this.time;
      if (this.left<=1e-8) {
        this.time=this.duration;
        this.left=0;
        this.ended=true;
        this.winner=this.scores[0]===this.scores[1] ? -1 : +(this.scores[1]>this.scores[0]);
        this.onEvent({type:'end', winner:this.winner});
        return;
      }
      for (const p of this.players) {
        if (!p.alive) {
          p.respawn=Math.max(0,p.respawn-step);
          if (p.respawn<=1e-8) {
            const score=p.score;
            Object.assign(p,spawn(p.id, this.time),{score});
            if (p.id) this.brains[p.id]=this.brain(p);
            this.onEvent({type:'respawn',id:p.id});
          }
          continue;
        }
        p.cooldown=Math.max(0,p.cooldown-step);
      }
      // Start a new absence timer only after all six clocks have ticked.
      // A later slot must not lose a frame of respawn time.
      for (const p of this.players) {
        if (!p.alive || p.born===this.time) continue;
        if (p.id===0) this.human(p,input,step);
        else this.bot(p,this.brains[p.id],step);
      }
    }
  }
  human(p,control,dt) {
    p.yaw=control.yaw ?? p.yaw;
    p.pitch=clamp(control.pitch ?? p.pitch,-1.55,1.55);
    const f=control.forward || 0, r=control.right || 0;
    const stride=(control.sprint ? 7.6 : 5.4)*dt/Math.max(1,Math.hypot(f,r));
    const sin=Math.sin(p.yaw), cos=Math.cos(p.yaw);
    move(p,(r*cos-f*sin)*stride,(-r*sin-f*cos)*stride,dt);
    if (control.jump && !p.jumping && p.y===0) p.vy=5.25;
    p.jumping=!!control.jump;
    p.y=Math.max(0,p.y + p.vy*dt - 10*dt*dt);
    p.vy=p.y>0 ? p.vy-20*dt : 0;
    if (control.fire && !p.cooldown) this.pulse(p,p.yaw,p.pitch);
  }
  pulse(p,yaw,pitch) {
    if (this.ended || !p.alive || p.cooldown>0) return;
    const from={x:p.x,y:p.y+EYE,z:p.z}, c=Math.cos(pitch);
    const {hit,to}=trace(this.players,p,from,{x:-Math.sin(yaw)*c,y:Math.sin(pitch),z:-Math.cos(yaw)*c});
    p.cooldown=PULSE_COOLDOWN;
    this.onEvent({type:'pulse',id:p.id,from,to,target:hit ? hit.id : -1});
    if (!hit) return;
    hit.alive=false;
    hit.vx=hit.vy=hit.vz=0;
    hit.respawn=RESPAWN_TIME;
    p.score++;
    this.scores[p.team]++;
    this.onEvent({type:'tag',id:p.id,target:hit.id});
  }
  look(p,b) {
    let best=null, priority=Infinity;
    for (const q of this.players) {
      if (!q.alive || q.team===p.team) continue;
      // Allow a newly returned player a moment to get oriented.
      if (this.time-q.born < (q.id===0 ? 1.7 : 0.85)) continue;
      const dist=distance(p,q);
      if (dist > (b.hard ? 29 : 24)) continue;
      const front=-(q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw);
      if (front < -0.16*dist && dist>7 && q!==b.focus) continue;
      const weight=dist*(q===b.focus ? 0.62 : 1);
      if (weight < priority && clear(p,q)) { priority=weight; best=q; }
    }
    if (best!==b.focus) {
      b.focus=best;
      b.nextPulse=this.time + (b.hard ? 0.81 : 0.93)+this.random()*0.48;
      b.strafe=this.random()<0.5 ? 1 : -1;
      if (best) b.path=[];
    }
    b.nextLook=this.time+0.1+this.random()*0.07;
  }
  patrol(p,b) {
    // Alternate between open center lanes and deeper approach areas.
    // Once an opponent leaves sight, return to patrol rather than tracking
    // the hidden player's exact position.
    const side=(this.random()<0.5 ? -1 : 1);
    const goal=b.crossing
      ? {x:side*(this.random()<0.48 ? 0.9 : 8.8),z:(p.team ? 1 : -1)*11.75}
      : {x:side*(4.4+this.random()*3),z:0};
    b.crossing=!b.crossing;
    b.path=routeBetween(p,goal);
  }
  bot(p,b,dt) {
    if (this.time>=b.nextLook || (b.focus && !b.focus.alive)) this.look(p,b);
    let dx=0, dz=0, speed=b.speed;
    const q=b.focus;
    if (q) {
      const range=Math.max(0.01,distance(p,q));
      const fx=(q.x-p.x)/range, fz=(q.z-p.z)/range;
      const heading=Math.atan2(-fx,-fz);
      const tilt=Math.atan2(q.y+1.25-p.y-EYE,range);
      p.yaw=turn(p.yaw,heading,dt*5.6);
      p.pitch=turn(p.pitch,tilt,dt*3.8);
      if (this.time > b.sidestepAt) {
        b.strafe*=-1;
        b.sidestepAt=this.time+0.75+this.random()*1.1;
      }
      const pressure=clamp((range-8)*0.18,-0.8,1);
      dx=fx*pressure + fz*b.strafe*0.76;
      dz=fz*pressure - fx*b.strafe*0.76;
      speed=b.hard ? 3.45 : 2.85;
      if (this.time>=b.nextPulse && !p.cooldown && Math.cos(heading-p.yaw)>0.96 && clear(p,q)) {
        const accuracy=(b.hard ? 0.49 : 0.44) - range*0.008 - (!q.id && !b.hard ? 0.08 : 0);
        const drift=this.random()<accuracy ? 0.3*this.random() : 0.62+this.random()*0.92;
        this.pulse(p,heading+Math.atan2(drift,range)*(this.random()<0.5 ? 1 : -1),tilt);
        b.nextPulse=this.time+(b.hard ? 0.84 : 0.93)+this.random()*0.45;
      }
    } else {
      if (b.path.length && distance(p,b.path[0]) < 0.12) b.path.shift();
      if (!b.path.length) this.patrol(p,b);
      const dest=b.path[0];
      if (dest) {
        const d=Math.max(0.001,distance(p,dest));
        dx=(dest.x-p.x)/d;
        dz=(dest.z-p.z)/d;
        p.yaw=turn(p.yaw,Math.atan2(-dx,-dz),dt*5.0);
        p.pitch=turn(p.pitch,0,dt*2.4);
      }
    }

    // Gently spread coincident teammates. The local human always keeps
    // full movement control, including when passing through a busy lane.
    for (const other of this.players) {
      if (other===p || !other.alive) continue;
      const d=distance(p,other);
      if (d<1.2 && d>0.001) {
        const strength=(1.2-d)*0.8/d;
        dx+=(p.x-other.x)*strength;
        dz+=(p.z-other.z)*strength;
      }
    }
    const amount=speed*dt/Math.max(1,Math.hypot(dx,dz));
    move(p,dx*amount,dz*amount,dt);
    if (Math.hypot(p.x-b.lastX,p.z-b.lastZ)>0.32) {
      b.stalled=0; b.lastX=p.x; b.lastZ=p.z;
    } else if ((b.stalled+=dt)>0.5) {
      b.stalled=0;
      if (q) { b.strafe*=-1; b.sidestepAt=this.time+0.7; }
      else { this.patrol(p,b); }
    }
  }
}
