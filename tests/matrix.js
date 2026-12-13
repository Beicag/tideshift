// Browser compatibility, one complete match per configuration. No FPS claims.
// FAST=1 lets Playwright shorten only the time between render timestamps.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const file = pathToFileURL(resolve(process.env.HTML||'dist/index.html')).href
const out=process.env.PROOF ? process.env.PROOF+'/' : 'docs/proof/matrix/'
mkdirSync(out,{recursive:true})
const fast=process.env.FAST==='1'
const variants=(process.argv.slice(2).length?process.argv.slice(2):['edge1366','edge1920','chrome1366','chrome1920'])
for(const name of variants){
 const browserName=name.startsWith('edge')?'msedge':'chrome',width=name.endsWith('1366')?1366:1920,height=width===1366?768:1080
 const result={name,width,height,fast,errors:[],steps:[],started:new Date().toISOString()}
 const save=()=>writeFileSync(out+name+'.json',JSON.stringify(result,null,2))
 const app=await chromium.launch({...(browserName==='msedge'&&process.env.EDGE?{executablePath:process.env.EDGE}:{channel:browserName}),args:['--enable-gpu','--no-first-run']})
 const page=await app.newPage({viewport:{width,height},deviceScaleFactor:1})
 page.setDefaultTimeout(9000)
 const click=a=>page.locator('[data-act="'+a+'"]:visible').first().click()
 const snap=()=>page.evaluate(()=>tideDebug())
 const view=(v,t=9000)=>page.waitForFunction(s=>document.body.dataset.view===s,v,{timeout:t,polling:150})
 const shot=async(label)=>{
   const issues=await page.evaluate(()=>[...document.querySelectorAll('button,h1,#teams,#personal,#pausekey,#panel,#tips,.brand,.specs,#radar')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.left < -1||r.top < -1||r.right>innerWidth+1||r.bottom>innerHeight+1)}).map(el=>({element:el.id||el.innerText,bounds:el.getBoundingClientRect().toJSON()})))
   assert.deepEqual(issues,[])
   await page.screenshot({path:out+name+'-'+label+'.png'})
   result.steps.push(label);save()
 }
 try{
   if(fast)await page.addInitScript(()=>{
     // Use real WebGL rendering, preserve the original Match and its 180-second duration.
     const raf=requestAnimationFrame.bind(window)
     let simulated=0,prev=-1,t0=0
     window.requestAnimationFrame=cb=>raf(function relay(t){
       if(document.body?.dataset.view==='playing'&&window.fastForward){
         if(simulated && t>prev && t-prev<29) return raf(relay)
         if(!simulated)simulated=t
         if(t>prev){simulated+=99.9;prev=t}
         cb(simulated)
       }else {simulated=0;prev=-1;cb(t)}
     })
   })
   result.version=app.version()
   page.on('pageerror',e=>result.errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))result.errors.push('External request '+r.url().slice(0,100))})
   await page.goto(file)
   await page.waitForFunction(()=>window.readyUI&&!document.getElementById('mapimg').hidden)
   result.agent=await page.evaluate(()=>navigator.userAgent)
   await page.waitForTimeout(650);await shot('lobby')
   await click('start');await view('playing')
   await page.waitForTimeout(600);result.start=await snap();assert.ok(result.start.locked)
   await shot('match')
   await page.keyboard.down('w');await page.waitForTimeout(1100);await page.keyboard.up('w')
   await page.keyboard.press('p');await view('paused');await page.waitForTimeout(350)
   await shot('paused');await click('resume');await view('playing')
   await page.mouse.down()
   if(fast)await page.evaluate(()=>window.fastForward=true)
   await page.waitForTimeout(10000)
   await page.mouse.up()
   await view('result',220000)
   await page.waitForTimeout(330);result.end=await snap();assert.equal(result.end.time,180)
   await shot('result')
   await page.evaluate(()=>window.fastForward=false)
   await click('again');await view('playing')
   result.replay=await snap();assert.deepEqual(result.replay.scores,[0,0]);assert.equal(result.replay.round,2)
   assert.ok(result.replay.players.every(p=>p.score===0))
   assert.deepEqual(result.errors,[]);result.passed=true
 }catch(err){
   result.error=String(err).slice(0,600);result.passed=false;process.exitCode=1
   await page.screenshot({path:out+name+'-error.png',timeout:3000}).catch(()=>{})
 }finally{save();console.log(name,result.passed,result.error||'',new Date().toISOString());await app.close()}
}
