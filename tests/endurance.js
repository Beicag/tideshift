// Real-time browser acceptance run. Build first, then: node tests/endurance.js
// The observer never alters the game's time, player state, or rendering loop.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const root = fileURLToPath(new URL('../',import.meta.url));
const html = process.env.HTML ? path.resolve(process.env.HTML) : path.join(root,'dist/index.html');
const out = process.env.PROOF ? path.resolve(process.env.PROOF) : path.join(root,'docs/proof');
fs.mkdirSync(out,{recursive:true});
const report = {
  started:new Date().toISOString(),
  test:'Real-time, three continuous single-player matches in one Chrome tab',
  host:{cpu:os.cpus()[0]?.model, cores:os.cpus().length, os:os.platform(), arch:os.arch(), memoryGiB:os.totalmem()/2**30},
  protocol:{warmupMs:30000, sampleMs:120000, pauseAfterMs:155000, pauseMs:3200,
    target:'1920x1080, default quality, >=55 mean FPS and <=25 ms p95 per round',
    frameSource:'requestAnimationFrame timestamp deltas, headless Chrome; no frame cap override',
    frameData:'endurance-frames.json', input:'15 s keyboard/mouse cycle in tests/endurance.js',
    notes:'An interrupted sample is invalid. Headless frame cadence does not establish physical monitor refresh rate.'},
  rounds:[],errors:[],warnings:[],status:'starting'
};
const raw=[];
function write(file,object) {
  const target=path.join(out,file);
  fs.writeFileSync(target+'.tmp',JSON.stringify(object,null,2)+'\n');
  fs.renameSync(target+'.tmp',target);
}
function checkpoint(status) {
  report.status=status;
  report.updated=new Date().toISOString();
  write('endurance.json',report);
  console.log(report.updated,status);
}
function summarize({frames,started,ended,hidden,invalidViews}) {
  if (!frames.length) throw Error('Missing RAF frame timestamps');
  const sorted=[...frames].sort((a,b)=>a-b);
  const percentile=q=>sorted[Math.ceil(q*sorted.length)-1];
  const elapsed=ended-started;
  const fps=1000*frames.length/elapsed;
  let t=0;
  const stalls=frames.map(ms=>{
    const item={sampleOffsetMs:+t.toFixed(2),ms:+ms.toFixed(3)};
    t+=ms;
    return item;
  }).sort((a,b)=>b.ms-a.ms).slice(0,8);
  const valid=elapsed>=120000 && !hidden && invalidViews.length===0;
  return {
    frames:frames.length,sampleMs:+elapsed.toFixed(3),meanFPS:+fps.toFixed(3),
    p50ms:+percentile(0.50).toFixed(3),p95ms:+percentile(0.95).toFixed(3),
    p99ms:+percentile(0.99).toFixed(3),over25ms:frames.filter(ms=>ms>25).length,
    slowestFrames:stalls,hidden,invalidViews,valid,
    meetsFrameThresholds:valid&&fps>=55&&percentile(0.95)<=25
  };
}

let browser,page;
// Only sample browser frames. Polling application state is kept out of the hot path.
async function probe() {
  await page.evaluate(()=>{
    const probe={zero:performance.now(),frames:[],started:null,ended:null,hidden:false,invalidViews:[]};
    window.__tideFrames=probe;
    const hidden=()=>{if(document.hidden)probe.hidden=true;};
    hidden(); document.addEventListener('visibilitychange',hidden);
    let last;
    function tick(t) {
      const view=document.body.dataset.view;
      if (view!=='playing' && probe.invalidViews.at(-1)!==view) probe.invalidViews.push(view);
      if (t-probe.zero>=30000) {
        if (last===undefined) probe.started=t;
        else probe.frames.push(t-last);
        last=t;
        if (t-probe.started>=120000) {
          probe.ended=t;
          document.removeEventListener('visibilitychange',hidden);
          return;
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}
async function snapshot() {
  return page.evaluate(()=>{
    const d=window.tideDebug?.();
    if (!d) throw Error('Missing window.tideDebug()');
    const canvas=document.querySelector('#world');
    const txt=id=>document.querySelector('#'+id)?.textContent?.trim();
    return {
      ...d,documentView:document.body.dataset.view,
      canvas:[canvas?.width,canvas?.height],pointerLocked:!!document.pointerLockElement,
      hud:{clock:txt('clock'),blue:txt('blue'),red:txt('red'),personal:txt('points')}
    };
  });
}
async function view(name,timeout=15000) {
  await page.waitForFunction(expected=>document.body.dataset.view===expected,name,{timeout,polling:75});
}
async function click(selector) {
  const button=page.locator(selector+':visible').first();
  await button.waitFor({state:'visible',timeout:12000});
  const box=await button.boundingBox();
  await button.click({timeout:10000});
  return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
}
const action=name=>'button[data-act="'+name+'"]';
function fresh(s) {
  return s.documentView==='playing' && s.left>175 && s.left<=180 &&
    s.scores.every(v=>v===0) && s.players.length===6 && s.players.every(p=>p.score===0 && p.alive);
}
function frozen(s) {
  return JSON.stringify([s.left,s.time,s.scores,s.players.map(p=>[p.id,p.x,p.y,p.z,p.alive,p.score])]);
}
const route=[
  [0,'+w'],[450,'+Shift'],[1350,'-Shift'],[1600,'+d'],[2300,'-d'],[2750,'-w'],
  [2900,'look',138,-8],[3250,'fire'],[3500,'+a'],[4350,'jump'],[4850,'-a'],[5400,'stop'],
  [5600,'look',-116,10],[5950,'+w'],[6700,'+d'],[7350,'-d'],[7900,'-w'],
  [8100,'look',-48,-4],[8300,'fire'],[8700,'+s'],[9600,'-s'],[10200,'stop'],
  [10400,'+a'],[11300,'-a'],[11500,'look',158,2],[11900,'+w'],[12200,'fire'],
  [12800,'-w'],[13400,'stop'],[13700,'look',0,0],[13900,'+s'],[14700,'-s']
];
async function playRoute(origin,record) {
  const t0=performance.now();
  const {mouse,keyboard}=page;
  const waitUntil=async ms=>{const remaining=t0+ms-performance.now(); if(remaining>0)await sleep(remaining);};
  for(let cycle=0;cycle<10;cycle++) {
    for(const [offset,cmd,x,y] of route) {
      await waitUntil(cycle*15000+offset);
      if (cmd==='look') await mouse.move(Math.max(1,Math.min(1918,origin.x+x)),Math.max(1,Math.min(1078,origin.y+y)),{steps:6});
      else if (cmd==='fire') await mouse.down();
      else if (cmd==='stop') await mouse.up();
      else if (cmd==='jump') await keyboard.press('Space');
      else if (cmd.startsWith('+')) await keyboard.down(cmd.slice(1));
      else await keyboard.up(cmd.slice(1));
    }
    const s=await snapshot();
    if (s.documentView!=='playing') throw Error('Unexpected view while sampling: '+s.documentView);
    record.route.push({cycle:cycle+1,wallSeconds:+((performance.now()-t0)/1000).toFixed(2),time:s.time,scores:s.scores,
      x:s.players[0].x,z:s.players[0].z,alive:s.players[0].alive,locked:s.pointerLocked});
    if (cycle===1 || cycle===5 || cycle===9) checkpoint('round '+record.index+' / '+(cycle+1)+' of 10 input cycles');
  }
}
async function run(index) {
  const record={index,route:[]};
  report.rounds.push(record);
  checkpoint('round '+index+' / starting');
  const origin=await click(index===1?'#start':action('again'));
  await view('playing',30000);
  await probe();
  record.start=await snapshot();
  record.fresh=fresh(record.start);
  if (index===1) {
    report.graphics=await page.evaluate(()=>{
      const gl=document.querySelector('#world').getContext('webgl2');
      const info=gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        devicePixelRatio:devicePixelRatio,viewport:[innerWidth,innerHeight],
        renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER),
        vendor:info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL):gl?.getParameter(gl.VENDOR)
      };
    });
    report.firstPlayableMs=await page.evaluate(()=>Math.round(performance.now()));
  }
  await playRoute(origin,record);
  await page.waitForFunction(()=>!!window.__tideFrames.ended,undefined,{timeout:30000,polling:250});
  const probeData=await page.evaluate(()=>window.__tideFrames);
  raw.push({round:index,rAFStartMs:probeData.started,intervalsMs:probeData.frames.map(v=>+v.toFixed(4))});
  write(report.protocol.frameData,raw);
  record.frames=summarize(probeData);
  record.sampleEnd=await snapshot();
  record.fullHD=[record.start,record.sampleEnd].every(s=>s.canvas[0]===1920 && s.canvas[1]===1080);
  checkpoint('round '+index+' / '+record.frames.meanFPS+' FPS, p95 '+record.frames.p95ms+' ms');
  await page.waitForFunction(()=>performance.now()-window.__tideFrames.zero>=155000 &&
    window.tideDebug().time>=155,undefined,{timeout:180000,polling:200});
  await page.keyboard.down('w');
  await page.keyboard.press('p');
  await view('paused');
  await page.keyboard.up('w');
  const before=await snapshot();
  const pausedAt=performance.now();
  await sleep(3200);
  const after=await snapshot();
  record.pause={before,after,elapsedMs:Math.round(performance.now()-pausedAt),frozen:frozen(before)===frozen(after)};
  await click(action('resume'));
  await view('playing');
  await page.waitForFunction(t=>window.tideDebug().time>t+0.15,after.time,{polling:100,timeout:10000});
  record.resumed=await snapshot();
  checkpoint('round '+index+' / resumed');
  await view('result',120000);
  await sleep(700);
  record.end=await snapshot();
  record.screenshot='endurance-0'+index+'.png';
  await page.screenshot({path:path.join(out,record.screenshot)});
  record.scoreCheck=record.end.scores.every((total,k)=>total===record.end.players.slice(k*3,k*3+3).reduce((n,p)=>n+p.score,0));
  record.completed=record.end.documentView==='result' && record.end.left<=0.01 && record.scoreCheck;
  checkpoint('round '+index+' / result');
}

try {
  if (!fs.existsSync(html)) throw Error('Missing dist/index.html. Run npm run build first.');
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--window-size=1920,1080']});
  report.browser=browser.version();
  const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',msg=>{
    if (msg.type()==='error') report.errors.push(msg.text().slice(0,400));
    if (msg.type()==='warning' && report.warnings.length<12) report.warnings.push(msg.text().slice(0,400));
  });
  await page.goto(pathToFileURL(html).href,{waitUntil:'load'});
  await view('home');
  for (let index=1;index<=3;index++) await run(index);
  await click(action('home'));
  await view('home');
  report.backHome=true;
  await click('#start');
  await view('playing');
  report.reentry=await snapshot();
  report.flowPassed=report.rounds.every(r=>r.fresh&&r.pause.frozen&&r.completed) && fresh(report.reentry) && !report.errors.length;
  report.frameThresholdsPassed=report.rounds.every(r=>r.fullHD && r.frames.meetsFrameThresholds);
  checkpoint(report.flowPassed && report.frameThresholdsPassed ? 'passed' : 'completed with findings');
  if (!report.flowPassed || !report.frameThresholdsPassed) process.exitCode=1;
} catch (error) {
  report.failure=String(error.stack||error);
  if (page && !page.isClosed()) {
    report.lastState=await snapshot().catch(()=>null);
    await page.screenshot({path:path.join(out,'endurance-failure.png'),timeout:5000}).catch(()=>{});
  }
  checkpoint('interrupted');
  console.error(report.failure);
  process.exitCode=1;
} finally {
  await browser?.close();
}
