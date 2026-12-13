// Native browser interactions, with isolated fault injection for error handling.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const file=pathToFileURL(resolve(process.env.HTML||'dist/index.html')).href
const out='docs/proof/interaction/'
fs.mkdirSync(out,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const report={browser:b.version(),cases:[],cycles:[],errors:[]}
const save=()=>fs.writeFileSync(out+'report.json',JSON.stringify(report,null,2))
const done=(check,data={})=>{report.cases.push({check,...data});save();console.log(check)}
const mobile=process.argv.includes('mobile')
let p
const wait=ms=>p.waitForTimeout(ms)
const shot=name=>p.screenshot({path:out+name+'.png'})
const state=()=>p.evaluate(()=>tideDebug())
const act=key=>p.locator('[data-act="'+key+'"]:visible').first().click()
const view=key=>p.waitForFunction(k=>document.body.dataset.view===k,key,{timeout:4600})
const closeDialog=()=>p.keyboard.press('Escape')
const open=async(opts={},pre)=>{
 const ctx=await b.newContext({viewport:{width:1366,height:768},...opts});const page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>report.errors.push(String(e)))
 if(pre)await page.addInitScript(pre)
 await page.goto(file);await page.waitForFunction(()=>window.readyUI)
 await page.waitForTimeout(650)
 return page
}
try{
 if(!mobile){
 p=await open()
 await act('guide');await wait(260);await shot('guide')
 await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.dataset.act),'back')
 await closeDialog();await act('history');assert.match(await p.innerText('#panel'),/还没有完赛/);await closeDialog()
 await p.locator('#level input[value=hard]').check();await act('settings')
 await p.locator('[data-key=sensitivity]').fill('80');await p.locator('[data-key=volume]').fill('0')
 await p.locator('[data-key=high]').uncheck();await p.locator('[data-key=reduced]').check()
 await wait(300);await shot('settings');await p.reload();await wait(700)
 await act('settings');assert.equal(await p.locator('[data-key=sensitivity]').inputValue(),'80')
 assert.ok(!await p.locator('[data-key=high]').isChecked())
 assert.ok(await p.locator('#level input[value=hard]').isChecked())
 await act('reset');await wait(320);assert.equal(await p.locator('[data-key=sensitivity]').inputValue(),'45')
 await closeDialog();await p.locator('#level input[value=normal]').check();done('guide, keyboard focus, history, difficulty, storage and defaults')
 await act('map');await view('map');await wait(600);await shot('map');await closeDialog();await view('home')
 await act('full');await p.waitForFunction(()=>!!document.fullscreenElement);await act('full');await p.waitForFunction(()=>!document.fullscreenElement)
 done('interactive map, full screen enter and exit')
 await p.evaluate(()=>document.activeElement.blur());await p.keyboard.press('Enter');await view('playing');await wait(330)
 await p.keyboard.down('Tab');await wait(90);await shot('board');await p.keyboard.up('Tab')
 await p.keyboard.down('Space');await wait(150);assert.ok((await state()).players[0].y>0);await p.keyboard.up('Space')
 await p.mouse.down();await wait(300);await p.mouse.up();done('keyboard quick start, scoreboard, jump and held click')
 const aux=await p.context().newPage();await p.bringToFront()
 if((await state()).view==='paused'){await act('resume');await view('playing')}
 const freeze=s=>[s.left,s.scores,s.players]
 for(let i=0;i<10;i++){
   await p.keyboard.down('w');await wait(96)
   let mode='Escape'
   if(i<5)await p.keyboard.press('Escape')
   else{
     mode='actual tab change'
     await aux.bringToFront();await wait(240)
     if((await state()).view==='playing'){
       mode='headless synthetic blur'
       await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
     }
   }
   await view('paused')
   await p.keyboard.up('w');const a=await state(),t=Date.now()
   await wait(3050);const c=await state();assert.deepEqual(freeze(a),freeze(c))
   await p.bringToFront();await act('resume');await view('playing');await wait(140)
   const d=await state();assert.ok(d.locked);assert.ok(d.left<c.left)
   const me=c.players[0],me2=d.players[0]
   if(me.alive&&me2.alive){
     assert.ok(Math.hypot(me2.x-me.x,me2.z-me.z)<.001,'movement persisted')
     assert.ok(Math.abs(me.yaw-me2.yaw)<.00001,'yaw changed')
   }
   report.cycles.push({index:i+1,mode,pausedMs:Date.now()-t,at:a.time,until:c.time,resumed:d.time,playerBefore:me,playerAfter:me2});save()
 }
 await aux.close();done('10 pause and resume cycles')
 await p.keyboard.press('p');await view('paused');await act('settings');await p.locator('[data-key=high]').uncheck()
 await closeDialog();await act('resume');await view('playing');await wait(270);await shot('economy')
 assert.equal((await state()).quality,'low')
 await p.keyboard.press('p');await act('quit');await act('home');await view('home');await act('history')
 assert.match(await p.innerText('#panel'),/还没有完赛/);done('in-match graphics change, quitting does not count')
 await p.close()
 p=await open({},()=>{
    let refuse=true
    const orig=Element.prototype.requestPointerLock
    Element.prototype.requestPointerLock=function(...args){if(refuse){refuse=false;return Promise.reject(new DOMException('Denied','NotAllowedError'))}return orig.apply(this,args)}
    Object.defineProperty(window,'localStorage',{get(){throw Error('No storage')}})
 })
 await act('settings');assert.match(await p.innerText('#panel'),/仅本次/);await closeDialog();await act('start')
 await p.getByText('需要鼠标控制权限').waitFor();await wait(320);await shot('lock')
 assert.equal((await state()).left,180)
 await act('resume');await view('playing')
 await p.setViewportSize({width:1050,height:720});await wait(300);assert.ok((await state()).locked)
 done('blocked local storage, lock denied and retry, resize during play');await p.close()
 p=await open({},()=>{
   const original=HTMLCanvasElement.prototype.getContext
   let failures=0
   HTMLCanvasElement.prototype.getContext=function(kind,...args){
     if(kind==='webgl2'&&!window.allowRender){failures++;return null}
     return original.call(this,kind,...args)
   }
 })
 await act('start');await p.getByText('赛场加载失败').waitFor();await wait(300);await shot('webgl')
 await p.evaluate(()=>{window.allowRender=true});await act('retry');await act('start');await view('playing')
 done('simulated WebGL resource failure, retry and entry')
 await p.close()
 }
 for(const [width,height] of [[390,844],[844,390],[320,568],[768,1024]]){
   p=await open({hasTouch:true,isMobile:true,viewport:{width,height}})
   await shot('touch'+width)
   const rects=await p.evaluate(()=>['.brand','nav','.hero','.extras','.map'].map(s=>{let {x,y,width,height}=document.querySelector(s).getBoundingClientRect();return {s,x,y,width,height}}))
   const overflow=rects.filter(r=>r.x<0||r.x+r.width>width+1||r.y<0||r.y+r.height>height+1)
   let overlaps=[]
   rects.forEach((r,i)=>rects.slice(i+1).forEach(u=>{
     if(Math.min(r.x+r.width,u.x+u.width)>Math.max(r.x,u.x)+1&&Math.min(r.y+r.height,u.y+u.height)>Math.max(r.y,u.y)+1)overlaps.push([r.s,u.s])
   }))
   await act('start');await p.getByText('需要键盘和鼠标').waitFor()
   done('simulated touch '+width,{overflow,overlaps,rects});await p.close()
 }
 assert.deepEqual(report.errors,[])
 assert.ok(!report.cases.some(c=>c.overflow?.length||c.overlaps?.length))
 report.passed=true
}catch(e){report.failure=String(e.stack).slice(0,900);console.error(report.failure);if(p&&!p.isClosed())await shot('failure').catch(()=>{});process.exitCode=1}
finally{if(mobile)fs.writeFileSync(out+'mobile.json',JSON.stringify(report,null,2));else save();await b.close()}
