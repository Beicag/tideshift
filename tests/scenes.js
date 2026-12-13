// Isolated fixtures for UI branches, distinct from end-to-end/performance runs.
// Builds an in-memory version with test-only access, never writes to dist.
import {build} from 'esbuild'
import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const read=p=>fs.readFileSync(p,'utf8')
const target='docs/proof/scenes/'
fs.mkdirSync(target,{recursive:true})
const html=read('dist/index.html')
const testHook=`
window.sceneProbe={
  forceScores(a,b){
    match.players.forEach(p=>p.score=0)
    match.players[0].score=a
    match.players[3].score=b
    match.scores=[a,b]
    match.time=match.duration-.04
    match.left=.04
  },
  pose(yaw,high) {
    const p=match.players[0]
    p.yaw=yaw;input.yaw=yaw;p.pitch=input.pitch=0
    profile.high=high;resize();draw(0)
  },
  counters(){return {pulse:match.players[0].cooldown,score:match.players[0].score,rounds:profile.rounds}},
  mark(){
    const p=match.players[0]
    for(let i=1;i<6;i++){const a=match.players[i];a.x=i>2?(i-3)*1.25:-i*1.35;a.z=p.z-3.7;a.alive=true}
    match.pulse(p,0,0);draw(0)
  }
}`
const bundle=await build({stdin:{contents:read('src/game.js')+testHook,resolveDir:process.cwd()+'/src'},bundle:true,write:false,format:'iife',target:'es2020'})
const start=html.indexOf('<script>',html.indexOf('</script>'))+8
const fixture=html.slice(0,start)+bundle.outputFiles[0].text+html.slice(html.indexOf('</script>',start))
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const page=await b.newPage({viewport:{width:1366,height:768}})
const report={method:'Isolated UI fixtures, not field results. See tests/scenes.js.',checks:[],errors:[]}
const wait=ms=>page.waitForTimeout(ms)
const act=action=>page.locator('button[data-act='+action+']:visible').first().click()
const view=v=>page.waitForFunction(k=>document.body.dataset.view===k,v,{timeout:4200})
const shot=name=>page.screenshot({path:target+name+'.png'})
page.setDefaultTimeout(5000)
page.on('pageerror',e=>report.errors.push(e.message))
try{
 await page.route('http://127.0.0.1:4783/',r=>r.fulfill({contentType:'text/html',body:fixture}))
 await page.goto('http://127.0.0.1:4783/')
 await page.waitForFunction(()=>window.sceneProbe);await wait(600)
 // Inject one unresolved lock request followed by focus loss and rejection.
 await page.evaluate(()=>{
   const saved=Element.prototype.requestPointerLock
   Element.prototype.requestPointerLock=function(){
     Element.prototype.requestPointerLock=saved
     return new Promise((_,reject)=>setTimeout(()=>reject(Error('late denial')),600))
   }
 })
 await act('start');await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await wait(800);await view('paused');assert.equal(await page.innerText('#dialogTitle'),'比赛暂停');assert.equal(await page.evaluate(()=>tideDebug().time),0)
 report.checks.push('late rejection after window blur')
 await act('resume');await view('playing')
 await page.evaluate(()=>window.dispatchEvent(new MouseEvent('mousedown',{button:0,detail:2})))
 await wait(110);assert.equal((await page.evaluate(()=>sceneProbe.counters())).pulse,0)
 report.checks.push('double click on menu does not issue a mark')
 const dx=async(off)=>page.evaluate(off=>window.dispatchEvent(new MouseEvent('mousemove',{movementX:off})),off)
 const checkTurn=async()=>{
   const yaw=await page.evaluate(()=>tideDebug().players[0].yaw)
   await dx(100);await wait(140)
   return Math.abs((await page.evaluate(()=>tideDebug().players[0].yaw))-yaw)
 }
 const lo=await checkTurn()
 await page.keyboard.press('p');await act('settings');await page.locator('[data-key=sensitivity]').fill('95')
 await page.keyboard.press('Escape');await act('resume');await view('playing')
 const hi=await checkTurn()
 assert.ok(hi>lo&&lo>0);report.turn={inputPx:100,level45:lo,level95:hi}
 report.checks.push('same mouse movement gives predictable different turns')
 await page.keyboard.press('p');await act('quit');await act('home')
 for(const [a,c,label,file] of [[8,5,'团队胜利','win'],[1,4,'本局落败','loss'],[2,2,'平局','tie']]){
   if(file==='win')await act('start')
   else await page.locator('[data-act=again]').dblclick({delay:10})
   await view('playing')
   assert.equal(await page.evaluate(()=>tideDebug().round),report.checks.length-1)
   await page.evaluate(([x,y])=>sceneProbe.forceScores(x,y),[a,c])
   await view('result');await wait(300)
   assert.equal(await page.innerText('#dialogTitle'),label)
   const scores=await page.locator('.bigscore b').allTextContents()
   assert.deepEqual(scores,[String(a),String(c)])
   await shot(file);report.checks.push(label)
 }
 await page.reload();await wait(680);await act('history');await wait(300)
 assert.deepEqual(await page.locator('.numbers b').allTextContents(),['3','1','8'])
 await shot('career');report.checks.push('personal best persisted after lower scores and reload')
 await page.keyboard.press('Escape');await act('audio');await act('start');await view('playing')
 // Freeze just the fixture's RAF to compare exact camera positions.
 await page.evaluate(()=>{const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>raf(t=>{if(cb.name!=='frame')cb(t)})})
 await wait(110)
 for(const high of [true,false])for(const [j,angle] of [0,.74,-.83].entries()){
   await page.evaluate(([yaw,h])=>sceneProbe.pose(yaw,h),[angle,high]);await wait(60)
   await shot((high?'high':'low')+j)
 }
 await page.evaluate(()=>{sceneProbe.pose(0,true);sceneProbe.mark()})
 await wait(120);assert.equal(await page.innerText('#points'),'1')
 await shot('tag')
 await page.addStyleTag({content:'body{filter:grayscale(1);width:100vw;height:100vh}'})
 await wait(150);await shot('grayscale')
 report.checks.push('muted hit, UI and gray-scale, 3 camera poses at two qualities')
 assert.deepEqual(report.errors,[]);report.passed=true
}catch(e){report.error=String(e.stack).slice(0,700);process.exitCode=1;await shot('failure').catch(()=>{})}
finally{fs.writeFileSync(target+'report.json',JSON.stringify(report,null,2));console.log(report);await b.close()}
