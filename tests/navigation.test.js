import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, routeBetween, RESPAWN_TIME } from '../src/match.js';
import { blocks, HALF_X, HALF_Z } from '../src/map.js';

const radius = 0.42;
const epsilon = 1e-7;
const speed = 7.6; // metres per second when sprint is held
const valid = (x, z, r = radius) =>
  Math.abs(x) <= HALF_X - r + epsilon &&
  Math.abs(z) <= HALF_Z - r + epsilon &&
  !blocks.some(b => Math.abs(x-b.x) < b.w/2 + r - epsilon &&
                    Math.abs(z-b.z) < b.d/2 + r - epsilon);

function solo() {
  const m = new Match({seed: 73});
  for (const other of m.players.slice(1)) Object.assign(other, {alive: false, respawn: 1000});
  return m;
}

function near(actual, expected) {
  assert.ok(Math.abs(actual-expected) <= epsilon, actual + ' expected to equal ' + expected);
}

test('all six starts have space to move, face inwards and remain clear after a simultaneous return', () => {
  const m = new Match({seed: 73});
  const starts = m.players.map(({x,z,yaw}) => ({x,z,yaw}));
  for (const p of m.players) {
    assert.ok(valid(p.x, p.z, radius + 1), 'one metre of free space at slot ' + p.id);
    assert.ok(p.z * Math.cos(p.yaw) > 0);
    for (const q of m.players.slice(p.id+1))
      assert.ok(Math.hypot(p.x-q.x, p.z-q.z) > radius*2 + 1);
    Object.assign(p, {alive:false, respawn:RESPAWN_TIME, x:0, z:0, yaw:1.234});
  }
  m.update(RESPAWN_TIME);
  assert.ok(m.players.every(p=>p.alive));
  assert.deepEqual(m.players.map(({x,z,yaw}) => ({x,z,yaw})), starts);
});

test('every standable 10 cm grid sample connects to the player start without diagonal shortcuts', t => {
  // One impassable border row on each side prevents accidental row wraparound.
  const scale = 10, hx = HALF_X*scale, hz = HALF_Z*scale;
  const stride = hx*2+1, count = stride*(hz*2+1);
  const grid = new Uint8Array(count), queue = new Int32Array(count);
  const index = (x,z) => x+hx+(z+hz)*stride;
  let total=0;
  for (let z=-hz;z<=hz;z++) for (let x=-hx;x<=hx;x++) {
    if (!valid(x/scale,z/scale)) continue;
    grid[index(x,z)]=1;
    total++;
  }
  const p = new Match({seed:73}).players[0];
  const start = index(Math.round(p.x*scale), Math.round(p.z*scale));
  assert.equal(grid[start],1);
  grid[start]=0;
  queue[0]=start;
  let read=0, written=1;
  const neighbors=[1,-1,stride,-stride];
  while (read<written) {
    const cell=queue[read++];
    for (const offset of neighbors) {
      const next=cell+offset;
      if (grid[next]) {
        grid[next]=0;
        queue[written++]=next;
      }
    }
  }
  t.diagnostic(JSON.stringify({spacingMetres:1/scale,standable:total,unreachable:total-written}));
  assert.equal(written,total);
});

test('inner and outboard lanes are traversable with actual player input from every start', t => {
  const results=[];
  for (const spawn of new Match({seed:73}).players) {
    const lengths=[];
    for (const targetX of [-3.75,3.75,-15.8,15.8]) {
      const m=solo(), p=m.players[0];
      Object.assign(p,{x:spawn.x,z:spawn.z});
      const path=routeBetween(p,{x:targetX,z:0});
      assert.ok(path.length);
      let length=0;
      for (const q of path) {
        const dx=q.x-p.x, dz=q.z-p.z, distance=Math.hypot(dx,dz);
        const samples=Math.ceil(distance/.005);
        for (let i=1;i<=samples;i++) {
          if (!valid(p.x+dx*i/samples,p.z+dz*i/samples))
            assert.fail('blocked route ' + JSON.stringify({spawn:spawn.id,targetX,q,i,samples}));
        }
        // A route can look clear geometrically but catch a corner in the
        // axis-separated movement code. Drive every segment through Match.
        m.update(distance/speed,{forward:1,sprint:true,yaw:Math.atan2(-dx,-dz)});
        near(p.x,q.x);
        near(p.z,q.z);
        length+=distance;
      }
      near(p.x,targetX);
      near(p.z,0);
      lengths.push(+length.toFixed(2));
    }
    results.push({spawn:spawn.id,lengths});
  }
  t.diagnostic(JSON.stringify({targetX:[-3.75,3.75,-15.8,15.8],sampleMetres:.005,results}));
});

test('all container faces stop inward movement at the correct offset and permit sliding', t => {
  const m=solo(), p=m.players[0];
  let faces=0;
  for (const box of blocks) for (const axis of ['x','z']) for (const side of [-1,1]) {
    const tangent=axis==='x'?'z':'x';
    const edge=box[axis]+side*((axis==='x'?box.w:box.d)/2+radius);
    p[axis]=edge+side*.28;
    p[tangent]=box[tangent];
    assert.ok(valid(p.x,p.z));
    const inward=axis==='x'?{right:-side}:{forward:side};
    m.update(.15,{yaw:0,...inward,sprint:true});
    near(p[axis],edge);
    m.update(.1,{yaw:0,...inward,[axis==='x'?'forward':'right']:1});
    near(p[axis],edge);
    assert.ok(Math.abs(p[tangent]-box[tangent])>.3);
    assert.ok(valid(p.x,p.z));
    faces++;
  }
  t.diagnostic(JSON.stringify({faces}));
});

test('holding outward input slides continuously around the entire rail in both directions', () => {
  const x=HALF_X-radius,z=HALF_Z-radius;
  for (const turn of [-1,1]) {
    const m=solo(), p=m.players[0];
    const corners=[[x,z],[x,-z],[-x,-z],[-x,z]];
    if(turn===-1) corners.reverse();
    p.x=corners[0][0];
    p.z=corners[0][1];
    for (let i=0;i<4;i++) {
      const [a,b]=corners[i],[u,v]=corners[(i+1)%4];
      const input={yaw:0,sprint:true,right:Math.sign(u),forward:-Math.sign(v)};
      const step=1/60;
      const frames=Math.ceil(Math.hypot(u-a,v-b)*Math.SQRT2/(step*speed));
      for(let frame=0;frame<frames;frame++) {
        m.update(step,input);
        assert.ok(valid(p.x,p.z));
        if(a===u) near(p.x,a);
        else near(p.z,b);
      }
      near(p.x,u);
      near(p.z,v);
    }
  }
});
