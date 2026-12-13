import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, routeBetween, PULSE_COOLDOWN, RESPAWN_TIME } from '../src/match.js';
import { HALF_X, HALF_Z, blocks } from '../src/map.js';

const step = 1/60;
const close = (x,y) => assert.ok(Math.abs(x-y) < 1e-7, x+' ≠ '+y);
const validPosition = p => Math.abs(p.x)<=HALF_X-0.41999 && Math.abs(p.z)<=HALF_Z-0.41999 &&
  !blocks.some(b=>Math.abs(p.x-b.x)<b.w/2+0.41999 && Math.abs(p.z-b.z)<b.d/2+0.41999);

function fixture(duration=180) {
  const events=[];
  const m=new Match({seed:7,duration,onEvent:e=>events.push(e)});
  for (const p of m.players.slice(1)) Object.assign(p,{alive:false,respawn:1000});
  function place(id,x,z) {
    return Object.assign(m.players[id],{alive:true,respawn:0,x,z});
  }
  return {m,local:m.players[0],events,place};
}

test('initial state, independent matches and score reset',()=>{
  const a=new Match({seed:1}), b=new Match({seed:2});
  assert.deepEqual(a.players.map(p=>p.team),[0,0,0,1,1,1]);
  assert.equal(a.left,180);
  assert.equal(a.winner,null);
  assert.ok(a.players.every(p=>p.alive && validPosition(p)));
  a.update(180);
  assert.ok(a.ended && a.scores[0]+a.scores[1]>0);
  assert.equal(b.left,180);
  assert.ok(!b.ended && b.players.every(p=>p.score===0));
  assert.deepEqual(b.scores,[0,0]);
});

test('keyboard orientation, immediate release, diagonal moderation, sprint and jump',()=>{
  const {m,local:p}=fixture();
  m.update(0.1,{forward:1,right:1});
  close(Math.hypot(p.x,p.z-20.5),0.54);
  assert.ok(p.x>0 && p.z<20.5);
  const x=p.x,z=p.z;
  m.update(0.1,{yaw:Math.PI/2,forward:1,sprint:true});
  close(p.x,x-0.76); close(p.z,z);
  m.update(step,{});
  close(p.vx,0); close(p.vz,0);
  m.update(0.25,{jump:true});
  assert.ok(p.y>0.6 && p.y<0.7);
  m.update(0.55,{jump:true});
  close(p.y,0);
  const frozen=JSON.stringify(m);
  for (const dt of [0,-0.01,NaN,Infinity]) m.update(dt,{forward:1,fire:true});
  assert.equal(JSON.stringify(m),frozen);
});

test('sprinting, jumping and long frames cannot cross the center crate or leave the deck',()=>{
  const {m,local:p}=fixture();
  m.update(4,{forward:1,sprint:true,jump:true});
  close(p.z,blocks[0].d/2+0.42);
  m.update(0.2,{right:1,forward:1});
  close(p.z,blocks[0].d/2+0.42);
  assert.ok(p.x>0);
  const q=fixture();
  q.m.update(4,{forward:-1,right:1,sprint:true});
  close(q.local.z,HALF_Z-0.42);
  close(q.local.x,HALF_X-0.42);
});

test('nearest visible player tagged once, pulse cooldown and exact respawn duration',()=>{
  const {m,local,place,events}=fixture();
  const far=place(4,0,17.25), near=place(3,0,19);
  m.update(step,{fire:true});
  assert.deepEqual(events.map(e=>e.type),['pulse','tag']);
  assert.equal(events[0].target,3);
  assert.equal(events[0].from.y,1.6);
  assert.deepEqual(events[1],{type:'tag',id:0,target:3});
  assert.equal(local.score,1);
  assert.deepEqual(m.scores,[1,0]);
  assert.ok(far.alive && !near.alive);
  close(near.respawn,RESPAWN_TIME);
  close(local.cooldown,PULSE_COOLDOWN);
  m.update(PULSE_COOLDOWN-0.01,{fire:true});
  assert.equal(events.length,2);
  assert.equal(local.score,1);
  m.update(RESPAWN_TIME-(PULSE_COOLDOWN-0.01));
  assert.equal(events.filter(e=>e.type==='respawn'&&e.id===3).length,1);
  assert.ok(near.alive);
  close(near.respawn,0);
  close(near.z,-20.5);
});

test('tagged human cannot act while absent and returns facing center with score retained',()=>{
  const {m,local,place,events}=fixture();
  local.score=4;
  m.scores[0]=4;
  const other=place(3,0,17.6);
  m.pulse(other,Math.PI,0);
  assert.ok(!local.alive);
  other.alive=false;
  other.respawn=1000;
  m.update(RESPAWN_TIME,{forward:1,fire:true,yaw:1.1});
  assert.equal(events.filter(e=>e.id===0 && e.type==='pulse').length,0);
  assert.deepEqual(m.scores,[4,1]);
  assert.ok(local.alive);
  assert.equal(local.score,4);
  assert.equal(local.yaw,0);
  close(local.z,20.5);
});

test('same-team avatars, cover and high or low misses cannot score',()=>{
  const {m,local,place,events}=fixture();
  const ally=place(1,0,18.3);
  m.update(step,{fire:true});
  assert.ok(ally.alive);
  assert.equal(events[0].target,-1);
  const other=place(3,0,-5);
  m.update(0.3);
  m.update(step,{fire:true});
  close(events.at(-1).to.z,blocks[0].d/2);
  assert.ok(other.alive);
  local.cooldown=0;
  place(3,0,17.5);
  m.pulse(local,0,1.3);
  assert.ok(other.alive);
  local.cooldown=0;
  m.pulse(local,0,-1.3);
  close(events.at(-1).to.y,0);
  assert.deepEqual(m.scores,[0,0]);
});

test('tie, win, loss and exact final tick. Late input cannot alter the result',()=>{
  for (const [scores,winner] of [[[2,2],-1],[[3,2],0],[[0,1],1]]) {
    const {m,events,place,local}=fixture(step);
    place(3,0,18);
    m.scores=[...scores];
    m.update(step,{fire:true});
    assert.ok(m.ended);
    assert.equal(m.left,0);
    assert.equal(m.winner,winner);
    m.update(9,{fire:true,forward:1});
    m.pulse(local,0,0);
    assert.deepEqual(m.scores,scores);
    assert.deepEqual(events,[{type:'end',winner}]);
  }
});

test('all spawn points can reach left and right lanes. Two obstructed routes detour',()=>{
  const m=new Match({seed:555});
  const pairs=m.players.flatMap(p=>[-5.2,5.2].map(x=>[p,{x,z:0}]));
  const blockedPairs=[
    [{x:0,z:7},{x:0,z:-7}],
    [{x:-6,z:20.5},{x:-6,z:11.5}]
  ];
  for (const [start,goal] of [...pairs,...blockedPairs]) {
    const path=routeBetween(start,goal);
    assert.ok(path.length);
    if (blockedPairs.some(pair=>pair[0]===start)) assert.ok(path.length>1);
    let p=start;
    for (const q of path) {
      const steps=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)/0.04);
      for (let i=0;i<=steps;i++) {
        assert.ok(validPosition({x:p.x+(q.x-p.x)*i/steps,z:p.z+(q.z-p.z)*i/steps}));
      }
      p=q;
    }
    assert.deepEqual(p,goal);
  }
});

test('seeded replay. Equal simulation time reproduces score and event order',()=>{
  function play(parts) {
    const log=[];
    const m=new Match({seed:26529,onEvent:e=>log.push([e.type,e.id,e.target])});
    for (const dt of parts) m.update(dt);
    return {scores:m.scores, log};
  }
  assert.deepEqual(play([180]),play(Array(180*60).fill(step)));
});

test('both difficulty levels, 10 fixed seeds each, 180 seconds. No sustained stalls',t=>{
  const summaries=[];
  for (const difficulty of ['normal','hard']) {
    const firstCrossings=new Set();
    let maxIdle=0,totalAway=0,totalHome=0,firstPulseTotal=0;
    for (let seed=0;seed<10;seed++) {
      const firstPulse = new Map();
      const firstScan = new Map();
      const logs=[0,0];
      let ends=0;
      const m=new Match({seed,difficulty,onEvent:e=>{
        if (e.type==='end') ends++;
        if (e.type==='tag') logs[m.players[e.id].team]++;
        if (e.type==='pulse' && e.id>=3 && !firstPulse.has(e.id)) firstPulse.set(e.id,m.time);
      }});
      const history=m.players.map(p=>({x:p.x,z:p.z,still:0,crossed:false}));
      for (let i=0;i<10800;i++) {
        m.update(step);
        for (let j=1;j<6;j++) {
          const p=m.players[j], last=history[j];
          if (m.brains[j].focus && !firstScan.has(j)) firstScan.set(j,m.time);
          if (!validPosition(p)) assert.fail('invalid position '+JSON.stringify({seed,difficulty,i,p}));
          if (!p.alive || Math.hypot(last.x-p.x,last.z-p.z)>0.4) {
            last.still=0; last.x=p.x; last.z=p.z;
          } else {
            last.still+=step;
            maxIdle=Math.max(maxIdle,last.still);
            if (last.still>5) assert.fail('stalled '+JSON.stringify({seed,difficulty,i,p}));
          }
          if (!last.crossed && Math.abs(p.z)<0.5) {
            firstCrossings.add(p.x<0?'left':'right');
            last.crossed=true;
          }
        }
      }
      assert.ok(m.ended);
      assert.equal(ends,1);
      assert.ok(logs.every(n=>n>0));
      assert.deepEqual(m.scores,logs);
      for (const team of [0,1]) {
        assert.equal(m.players.filter(p=>p.team===team).reduce((n,p)=>n+p.score,0),logs[team]);
      }
      totalHome+=logs[0];
      totalAway+=logs[1];
      for (const [id,time] of firstPulse) firstPulseTotal+=time-firstScan.get(id);
    }
    assert.equal(firstCrossings.size,2);
    summaries.push({difficulty,totalHome,totalAway,maxIdle:Number(maxIdle.toFixed(3)),
      firstVisibleToPulse:Number((firstPulseTotal/30).toFixed(3))});
  }
  t.diagnostic('No local input, per-mode totals and longest interval within 0.4m (s): '+JSON.stringify(summaries));
  assert.ok(summaries[1].totalAway>summaries[0].totalAway);
});

test('for a fixed visible target the hard bot reacts earlier',()=>{
  function delay(difficulty) {
    let shot;
    const m=new Match({difficulty,seed:18,onEvent:e=>{
      if (e.type==='pulse' && e.id===3) shot??=m.time;
    }});
    for (const p of m.players) if (![0,3].includes(p.id)) {p.alive=false;p.respawn=1000;}
    const p=m.players[3];
    Object.assign(p,{x:0,z:17.6,yaw:Math.PI});
    m.time=2;
    while (!shot && m.time<4) m.update(step);
    return shot-2;
  }
  assert.ok(delay('hard')+0.1 < delay('normal'));
});
