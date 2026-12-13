import {ScoreTrace, roster, bindReview} from './review.js'
import * as THREE from 'three'
import {createIcons,Settings,Play,Volume2,VolumeX,Maximize,Minimize,Trophy,Keyboard,UsersRound,Timer,Bot,Check,Medal,Flag,MousePointer2,Scan,ArrowLeft,Crosshair,X,ArrowRight,RotateCcw,House} from 'lucide'
import {createHarbor} from './harbor.js'
import {createRunners} from './runners.js'
import {blocks} from './map.js'
import {Match} from './match.js'
import {Sound} from './audio.js'

let trace
const $=id=>document.getElementById(id)
const icons=()=>createIcons({icons:{Settings,Play,Volume2,VolumeX,Maximize,Minimize,Trophy,Keyboard,UsersRound,Timer,Bot,Check,Medal,Flag,MousePointer2,Scan,ArrowLeft,Crosshair,X,ArrowRight,RotateCcw,House}})
const sound=new Sound()
const input={forward:0,right:0,yaw:0,pitch:0,fire:false,jump:false,sprint:false}
const names=['你','流光','浪花','火羽','赤霄','余烬']
const defaults={volume:55,muted:false,sensitivity:45,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,high:true,fps:false,difficulty:'normal'}
const profile={...defaults,best:0,rounds:0,wins:0,history:[]}
const key='tideshift.public.1'
let persistent=true
try{
 const saved=JSON.parse(localStorage.getItem(key))
 if(saved && typeof saved==='object')for(const k in profile){
   if(typeof saved[k]===typeof profile[k]&&k!=='history')profile[k]=saved[k]
 }
 if(Array.isArray(saved?.history))profile.history=saved.history.filter(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)).slice(0,5)
 localStorage.setItem(key,JSON.stringify(profile))
}catch{persistent=false}
function save(){try{localStorage.setItem(key,JSON.stringify(profile))}catch{persistent=false}}
const level=()=>profile.difficulty==='hard'?'进阶':'标准'
const inputKeys=new Set()
const canvas=$('world'),panel=$('panel')
let view='home',dialog='',prevFocus,toastTimer,last=0,round=0,match,renderer,camera,scene,harbor,actors
let lockWait=false,lockId=0,queuedJump=false,needClick=false,movedAt=0,stepAt=0,jumpAt=0,elapsed=0,tickSecond=-1,hitUntil=0,creditUntil=0,exitedBy='',sceneFailed=false
let mapStart=0,averageFPS=0,lastSample=0,frames=0,lastMenuPress=-Infinity
const q=s=>document.querySelector(s)
const show=(id,on)=>{$(id).hidden=!on}
const ui=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
function toast(text){ui('toast',text);show('toast',true);clearTimeout(toastTimer);toastTimer=setTimeout(()=>show('toast',false),2300)}
const pad=x=>String(x).padStart(2,'0')
const stamp=t=>pad(Math.floor(Math.ceil(t)/60))+':'+pad(Math.ceil(t)%60)
const ico=s=>'<i data-lucide="'+s+'"></i>'
const btn=(act,str,style='secondary')=>'<button class="'+style+'" data-act="'+act+'">'+str+'</button>'
function apply(){
  $('level').dataset.mode=profile.difficulty==='hard'?'hard':'normal'
  q('#level input[value="'+$('level').dataset.mode+'"]').checked=true
  document.body.classList.toggle('reduced',profile.reduced)
  const audio=q('[data-act=audio]'),full=q('[data-act=full]'),off=profile.muted||!profile.volume
  sound.volume(off?0:profile.volume/100)
  audio.innerHTML=ico(off?'volume-x':'volume-2');audio.title=audio.ariaLabel=off?'打开声音':'静音'
  full.innerHTML=ico(document.fullscreenElement?'minimize':'maximize');full.title=full.ariaLabel=document.fullscreenElement?'退出全屏':'进入全屏'
  icons()
}
function clearKeys(){
  needClick=false;queuedJump=false;inputKeys.clear();Object.assign(input,{forward:0,right:0,fire:false,jump:false,sprint:false})
  show('board',false)
}
function switchView(next){
  show('boot',false)
  view=next;document.body.dataset.view=view
  show('home',view==='home');show('watch',view==='map');show('hud',view==='playing');show('toast',false)
  if(view!=='playing'){
    lockId++;lockWait=false;clearKeys()
    if(document.pointerLockElement)document.exitPointerLock()
    sound.stop()
  }
  last=performance.now()
}
function dismiss(restore=true){
  show('overlay',false);dialog='';panel.innerHTML='';$('home').inert=false
  if(restore && view==='home')prevFocus?.focus({preventScroll:true})
}
function modal(kind,title,en,body,controls='',close=true){
  clearTimeout(toastTimer);show('toast',false)
  if(!dialog)prevFocus=document.activeElement
  dialog=kind;$('overlay').dataset.mode=kind;$('home').inert=true;show('overlay',true)
  panel.innerHTML=kind==='result'?body:'<div class="heading"><div><small>'+en+'</small><h2 id="dialogTitle">'+title+'</h2></div>'+(close?'<button aria-label="关闭" class="square" data-act="back">'+ico('x')+'</button>':'')+'</div>'+body+(controls?'<div class="controls">'+controls+'</div>':'')
  icons();panel.scrollTop=0;panel.focus({preventScroll:true})
}
function back(){
  if(dialog==='result'||dialog==='pause'||dialog==='lock')return
  if(view==='paused')pauseMenu()
  else dismiss()
}
function fillSlider(el){
 el.style.setProperty('--fill',100*(+el.value- +el.min)/(+el.max- +el.min)+'%')
}
function settings(){
 const slider=(k,s)=>'<label class="row"><span>'+s+'</span><input type="range" data-key="'+k+'" min="'+(k==='volume'?0:1)+'" max="100" value="'+profile[k]+'"><output>'+profile[k]+'</output></label>'
 const check=(k,s)=>'<label class="row"><span>'+s+'</span><input type="checkbox" role="switch" data-key="'+k+'" '+(profile[k]||(k==='muted'&&profile.volume===0)?'checked':'')+'></label>'
 modal('settings','游戏设置','SETTINGS','<div class="adjust">'+slider('sensitivity','鼠标灵敏度')+slider('volume','音效音量')+'</div>'+check('muted','静音')+check('high','高清画质')+check('reduced','减弱镜头晃动')+check('fps','显示实时帧率')+'<p style="margin:16px 0 0">'+(persistent?'设置即时生效并自动保存在此浏览器。':'浏览器存储不可用，设置仅本次有效。')+'</p>',btn('reset','恢复默认','sub')+btn('back','完成','primary'))
 for(const el of panel.querySelectorAll('[type=range]'))fillSlider(el)
}
function guide(){
 const row=(label,...keys)=>'<div class="row"><span>'+label+'</span><div>'+keys.map(k=>'<kbd>'+k+'</kbd>').join('')+'</div></div>'
 modal('guide','操作指南','HOW TO PLAY','<p>你与两名电脑队友组成蓝队，在 3 分钟内用光束标记橙队。每次标记得 1 分，分数高的一队获胜。被标记后自动回到赛场。</p>'+row('移动','W','A','S','D')+row('转向 / 发出光束','移动鼠标','左键 · 可按住')+row('冲刺 / 跳跃','Shift','Space')+row('查看比分','按住 Tab')+row('暂停','Esc','P')+row('全屏 / 静音','F','M'),btn('back','知道了'))
}
function history(){
 let list=profile.history.map(([a,b,pt,d])=>'<div class="row"><span class="'+(a>=b?'cyan':'orange')+'">'+(a>b?'胜利':a===b?'平局':'落败')+'　'+a+' : '+b+'</span><span class="muted">'+(d?'进阶':'标准')+'</span><span>个人 '+pt+' 分</span></div>').join('')
 modal('history','个人战绩','CAREER',numbers(['已完成','胜局','单局最佳'],[profile.rounds,profile.wins,profile.best])+(list?'<p>最近五局</p>'+list:'<p>还没有完赛记录。完成首局后，这里会显示比分和个人得分。</p>')+'<p class="muted">'+(persistent?'记录保存在当前浏览器。':'本地存储不可用，记录仅本次有效。')+'</p>',list?btn('back','返回大厅'):btn('start','开始首局','primary'))
}
function numbers(labels,values){return '<div class="numbers">'+labels.map((s,i)=>'<span><b>'+values[i]+'</b>'+s+'</span>').join('')+'</div>'}
function pauseMenu(){
 modal('pause','比赛暂停','PAUSED　/　'+stamp(match.left),'<p>湾区码头　·　'+level()+'　·　我方 '+match.scores[0]+' : '+match.scores[1]+' 对方</p>',btn('resume',ico('play')+'继续比赛','primary')+btn('guide','操作指南')+btn('settings','设置')+btn('quit','退出本局','sub'),false)
}
function pause(){
 if(view!=='playing'&&!lockWait)return
 switchView('paused');pauseMenu()
}
function finish(){
 if(view!=='playing')return
 const [a,b]=match.scores,n=match.players[0].score,best=profile.best,win=match.winner===0,draw=a===b
 switchView('result')
 profile.rounds++;if(win)profile.wins++;profile.best=Math.max(best,n)
 profile.history.unshift([a,b,n,+(profile.difficulty==='hard')]);profile.history.length=Math.min(profile.history.length,5);save()
 sound.play(draw?'draw':win?'win':'lose')
 const title=draw?'平局':win?'团队胜利':'本局落败'
 const status=draw?'draw':win?'win':'loss'
 // A final score alone is insufficient to reconstruct a history.
 const [,lastA,lastB]=trace.at(match.duration)
 const chart=lastA===a&&lastB===b
 const plot=chart?`<div class="rewind">
   <div class="ribbon"><h3>分差走势</h3><span>${ico('mouse-pointer-2')} 移动查看比分</span></div>
   <div class="reading" aria-live="off"><b class="traceTime"></b><strong class="traceScore"></strong><span class="traceStatus"></span><button class="keyPoint" type="button">回看关键分</button></div>
   <div class="figure"><div class="axis"><b>+${trace.range}</b><b>0</b><b>−${trace.range}</b></div>
     <div class="plot">${trace.graph()}<div class="probe"></div>
       <input class="scrub" type="range" min="0" max="${match.duration}" step="0.001" value="${match.duration}" aria-label="回看比分，左右方向键逐秒查看">
     </div>
   </div>
   <div class="times"><span>00:00</span><span>${stamp(match.duration/2)}</span><span>${stamp(match.duration)}</span></div>
 </div>`:''
 const body=`<div class="resultGrid ${status}">
   <section class="final">
     <div class="location">湾区码头 <i></i> 3V3 团队竞技 <i></i> ${level()}</div>
     <div class="verdict">${ico(draw?'flag':win?'trophy':'medal')}<h2 id="dialogTitle">${title}</h2></div>
     <div class="bigscore"><div><b>${a}</b><span>◆　我方蓝队</span></div><em>:</em><div><b>${b}</b><span>对方橙队　▲</span></div></div>
     ${numbers(['个人得分',n>best?'刷新最佳':'本机最佳',draw?'分差':win?'领先':'落后'],[n,profile.best,Math.abs(a-b)])}
     ${persistent?'':'<p>战绩仅本次有效。</p>'}
   </section>
   <section class="details">${plot}${roster(match.players,names)}</section>
   <div class="controls">${btn('home',ico('house')+'返回大厅')+btn('again',ico('rotate-ccw')+'再来一局','primary')}</div>
 </div>`
 modal('result',title,'',body,'',false)
 if(chart)bindReview(panel,trace,stamp)
}
function resize(){
 if(!renderer)return
 const scale=profile.high?Math.min(devicePixelRatio,Math.sqrt(2250000/(innerWidth*innerHeight))):.74
 renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight,false)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();harbor.setQuality(profile.high)
}
function preview(t){
 const angle=t*.087+.49
 camera.position.set(28*Math.sin(angle),11+Math.sin(angle)*2,25*Math.cos(angle))
 camera.lookAt(0,2,-3)
 harbor.update(t,.016);renderer.render(scene,camera)
}
function prepare(){
 if(renderer)return
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(73,innerWidth/innerHeight,.04,400);scene.add(camera)
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 harbor=createHarbor(scene);actors=createRunners(scene,camera);actors.reset();resize()
 renderer.setSize(544,224,false);camera.aspect=544/224;camera.updateProjectionMatrix()
 preview(0);$('mapimg').src=canvas.toDataURL('image/jpeg',.9);show('mapimg',true);resize()
 sceneFailed=false
}
function init(){
 try{prepare();return true}catch(err){sceneFailed=true;console.warn('WebGL',err);renderer?.dispose();renderer=null;return false}
}
function fault(){
 switchView('home')
 modal('fault','赛场加载失败','WEBGL 2','<p>无法创建 3D 画面。请确认浏览器已启用硬件加速，再重试或重新载入游戏。</p>',btn('retry','重试')+btn('reload','重新加载'))
}
function home(){
 dismiss(false);switchView('home');match=null;trace=null;actors?.reset();$('start').focus({preventScroll:true});$('start').blur()
}
function requestPlay(){
 if(lockWait)return
 const id=++lockId;lockWait=true
 // The lock can resolve after a window switch. Invalidate stale callbacks.
 setTimeout(()=>{if(id===lockId&&lockWait&&!dialog)show('boot',true)},120)
 const fail=()=>{
   if(id!==lockId||view==='playing')return
   switchView('paused')
   modal('lock','需要鼠标控制权限','MOUSE CONTROL','<p>比赛已冻结。请允许此页面锁定鼠标，以便自由转向。按 Esc 松开后，稍等一秒再点重试。</p>',btn('resume','重试','primary')+btn('home','返回大厅'),false)
 }
 try{
   const req=canvas.requestPointerLock()
   if(req?.catch)req.catch(fail)
   setTimeout(fail,2200)
 }catch{fail()}
}
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement===canvas){
   if(!lockWait||!match||document.hidden||!document.hasFocus()){document.exitPointerLock();pause();return}
   lockWait=false;lockId++;dismiss(false);clearKeys();switchView('playing')
   sound.ocean(true);sound.play(match.time?'click':'start')
   lastSample=performance.now();frames=0
 }else if(view==='playing')pause()
})
function start(){
 if(lockWait||view==='playing')return
 if(matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches){
   modal('device','需要键盘和鼠标','DESKTOP','<p>请在电脑浏览器中打开游戏，使用键盘移动、鼠标转向。你可以先查看操作指南或预览赛场。</p>',btn('guide','操作指南')+btn('back','返回'));return
 }
 if(!init())return fault()
 dismiss(false);switchView('paused')
 match=new Match({difficulty:profile.difficulty,onEvent:event})
 trace=new ScoreTrace(match.duration)
 round++;input.yaw=0;input.pitch=0;elapsed=hitUntil=creditUntil=stepAt=0;jumpAt=-1;tickSecond=181
 actors.reset();clearKeys();$('feed').replaceChildren();tickSecond=181;$('flash').style.opacity=0
 $('tips').innerHTML='<kbd>W A S D</kbd> 移动　<kbd>左键</kbd> 标记橙队 +1　<kbd>Shift</kbd> 冲刺　<kbd>空格</kbd> 跳跃'
 show('tips',true);show('hit',false);show('credit',false);show('returning',false)
 draw(0);requestPlay()
}
const act={
 start,again:start,resume:requestPlay,settings,guide,history,home,back,
 quit:()=>modal('quit','退出本局？','LEAVE MATCH','<p>本局进度将丢失，不计入个人战绩。</p>',btn('back','取消')+btn('home','确认退出')),
 audio(){if(profile.volume===0){profile.volume=55;profile.muted=false}else profile.muted=!profile.muted;save();apply();toast(profile.muted?'已静音':'声音已开启')},
 async full(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('此窗口无法进入全屏')}},
 map(){if(!init())return fault();actors.reset();mapStart=performance.now();switchView('map')},
 retry(){if(init()){dismiss();toast('赛场已就绪')}else fault()},reload(){location.reload()},
 reset(){const d=profile.difficulty;Object.assign(profile,defaults,{difficulty:d});apply();resize();save();settings()}
}
$('level').addEventListener('change',e=>{
 profile.difficulty=e.target.value
 sound.unlock();sound.play('click');apply();save()
})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b||lockWait)return
 lastMenuPress=performance.now();sound.unlock();sound.play('click');act[b.dataset.act]?.()
})
panel.addEventListener('input',e=>{
 const t=e.target,k=t.dataset.key;if(!k)return
 profile[k]=t.type==='checkbox'?t.checked:+t.value
 if(t.type==='range'){t.nextElementSibling.value=t.value;fillSlider(t)}
 if(k==='high'){resize();if(view==='paused')draw(0)}
 if(k==='volume'){
   profile.muted=+t.value===0
   q('[data-key=muted]').checked=profile.muted
 }
 if(k==='muted'&&!t.checked&&profile.volume===0){
   const vol=q('[data-key=volume]')
   profile.volume=defaults.volume
   vol.value=vol.nextElementSibling.value=profile.volume
   fillSlider(vol)
 }
 apply();save()
})
$('overlay').onclick=e=>{if(e.target===$('overlay'))back()}
addEventListener('resize',()=>{resize();if(renderer&&match&&view==='paused')draw(0)})
document.addEventListener('fullscreenchange',apply)
addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();sceneFailed=true;modal('fault','图形环境已中断','RECONNECT','<p>比赛已暂停。待图形环境恢复后可继续，也可以重新加载。</p>',btn('reload','重新加载'),false)})
canvas.addEventListener('webglcontextrestored',()=>{sceneFailed=false;if(match&&view==='paused')pauseMenu();else home()})
function board(){
 $('board').innerHTML='<div class="ribbon"><h2>团队积分</h2><span>湾区码头　/　'+level()+'</span></div>'+roster(match.players,names)
}
addEventListener('keydown',e=>{
 const c=e.code
 if(e.metaKey||e.altKey||e.ctrlKey)return
 if(c==='Tab'&&dialog){
   const list=[...panel.querySelectorAll('button,input')]
   if(list.length && (document.activeElement===panel||document.activeElement===(e.shiftKey?list[0]:list.at(-1)))){
     e.preventDefault();(e.shiftKey?list.at(-1):list[0]).focus()
   }
   return
 }
 if(e.repeat){if(c==='Tab'||c==='Space'||c==='Enter')e.preventDefault();return}
 if(c==='Escape'){if(dialog)back();else if(view==='map')home();else pause();return}
 if(dialog)return
 if(c==='KeyF')act.full()
 if(c==='KeyM')act.audio()
 if(view==='home'&&c==='Enter'&&!e.target.closest('button')){e.preventDefault();$('start').click();return}
 if(view!=='playing')return
 if(c==='KeyP')return pause()
 if(c==='Tab'){e.preventDefault();board();show('board',true)}
 if(c==='Space'){e.preventDefault();queuedJump=true}
 inputKeys.add(c)
})
addEventListener('keyup',e=>{inputKeys.delete(e.code);if(e.code==='Tab')show('board',false)})
addEventListener('mousemove',e=>{
 if(view!=='playing'||!match.players[0].alive)return
 const k=.00045+profile.sensitivity*.000036
 input.yaw-=e.movementX*k;input.pitch=THREE.MathUtils.clamp(input.pitch-e.movementY*k,-1.42,1.42)
})
addEventListener('mousedown',e=>{
 if(e.button!==0||view!=='playing')return
 // Ignore the second press of a menu double-click, not ordinary taps.
 if(e.detail>1 && performance.now()-lastMenuPress<320)return
 input.fire=true;needClick=true
})
addEventListener('mouseup',e=>{if(e.button===0)input.fire=false})
canvas.addEventListener('contextmenu',e=>e.preventDefault())
function event(e){
 if(e.type==='pulse'){actors.pulse(e);if(!e.id)sound.play('pulse')}
 if(e.type==='tag'){
   actors.tag(e);const t=match.players[e.id].team
   trace.add(match.time,match.scores)
   if(!profile.reduced&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$(t?'red':'blue').animate?.([{transform:'scale(1.22)',color:'#ffffff'},{transform:'scale(1)'}],{duration:240,easing:'ease-out'})
   const item=document.createElement('div')
   item.innerHTML='<strong class="'+(t?'orange':'cyan')+'">'+(t?'▲ ':'◆ ')+names[e.id]+'</strong><span>标记</span>'+names[e.target]
   item.dataset.at=match.time;$('feed').prepend(item)
   if($('feed').childElementCount>3)$('feed').lastElementChild.remove()
   if(!e.id){sound.play('tag');creditUntil=match.time+1.1;hitUntil=match.time+.17;ui('credit','标记 '+names[e.target]+'  +1')}
   if(!e.target){hitUntil=creditUntil=0;sound.play('out');exitedBy=names[e.id];$('flash').style.opacity=1}
   if(!$('board').hidden)board()
 }
 if(e.type==='respawn'&&!e.id){sound.play('respawn');input.yaw=input.pitch=0;needClick=false}
}
const pips=names.map((name,i)=>{
 const div=document.createElement('div');div.className='pip '+(i>=3?'orange':'cyan');div.textContent=(i>=3?'▲ ':'◆ ')+name
 $('pips').append(div);div.hidden=true;return div
})
const point=new THREE.Vector3(),radar=$('radar').getContext('2d')
function visible(a,b){
 for(const box of blocks){
   const dx=b.x-a.x||1e-8,dz=b.z-a.z||1e-8,x=(box.x-a.x)/dx,z=(box.z-a.z)/dz,w=box.w*.5/Math.abs(dx),d=box.d*.5/Math.abs(dz)
   if(Math.max(0,x-w,z-d)<Math.min(1,x+w,z+d))return false
 }
 return true
}
function markers(){
 const self=match.players[0]
 for(let i=1;i<6;i++){
   const p=match.players[i],d=pips[i]
   point.set(p.x,p.y+2.18,p.z).project(camera)
   const on=p.alive&&self.alive&&point.z<1&&point.z>0&&Math.abs(point.x)<.94&&Math.abs(point.y)<.86&&visible(self,p)
   if(on!==!d.hidden)d.hidden=!on
   if(on)d.style.transform='translate('+Math.round(innerWidth*(point.x+1)*.5)+'px,'+Math.round(innerHeight*(1-point.y)*.5)+'px) translate(-50%,-100%)'
 }
}
function mapHUD(){
 const g=radar,s=match.players[0]
 g.clearRect(0,0,300,300);g.save();g.translate(150,150)
 g.beginPath();g.arc(0,0,146,0,Math.PI*2);g.fillStyle='#021928bc';g.fill();g.strokeStyle='#e2f8ffad';g.lineWidth=3;g.stroke();g.clip()
 g.rotate(s.yaw);g.scale(8,8);g.translate(-s.x,-s.z)
 g.fillStyle='#91c6dd29';g.fillRect(-17,-24,34,48);g.fillStyle='#bdd4df98'
 for(const b of blocks)g.fillRect(b.x-b.w*.5,b.z-b.d*.5,b.w,b.d)
 for(const p of match.players)if(p.id&&p.alive&&(!p.team||visible(s,p))){
   g.save();g.translate(p.x,p.z);g.rotate(-s.yaw);g.beginPath();g.moveTo(0,-1.2);g.lineTo(1,.4);if(!p.team)g.lineTo(0,1.4);g.lineTo(-1,.4);g.closePath();g.fillStyle=p.team?'#ff7c39':'#2be8ff';g.fill();g.restore()
 }
 g.restore();g.beginPath();g.moveTo(150,130);g.lineTo(163,164);g.lineTo(150,157);g.lineTo(137,164);g.fillStyle='#fff';g.fill()
}
function hud(){
 const p=match.players[0],t=match.time,s=Math.ceil(match.left)
 if(s!==tickSecond){
   tickSecond=s;ui('clock',stamp(s));q('.clock').classList.toggle('urgent',s<=10)
   ui('clockLabel',s<=10?'最后 10 秒':'团队竞技')
   $('timeFill').style.transform='scaleX('+s/match.duration+')'
   if(s<=10)sound.play('tick')
 }
 ui('blue',match.scores[0]);ui('red',match.scores[1]);ui('points',p.score)
 show('stats',profile.fps);show('hit',t<hitUntil&&p.alive);show('credit',t<creditUntil&&p.alive);show('reticle',p.alive)
 show('returning',!p.alive);show('tips',t<8&&p.alive)
 if(!p.alive){
   const n=Math.ceil(p.respawn*10)/10
   if($('returning').dataset.n!==String(n)||t<.5){$('returning').dataset.n=n;$('returning').innerHTML='被 '+exitedBy+' 标记<strong>'+n.toFixed(1)+' 秒后回场</strong>'}
   if(p.respawn<2)$('flash').style.opacity=0
 }
 const oldest=$('feed').lastElementChild;if(oldest&&t-oldest.dataset.at>3.2)oldest.remove()
 if(++movedAt%3===0||!t)mapHUD()
 markers()
}
function draw(dt){
 const p=match.players[0],speed=Math.hypot(p.vx,p.vz)
 if(speed>.3&&p.alive)elapsed+=dt*speed*2.45
 if(speed>1&&p.alive&&p.y===0&&match.time>stepAt){sound.play('step');stepAt=match.time+(speed>6?.26:.35)}
 if(p.y>0&&jumpAt<match.time){sound.play('jump');jumpAt=match.time+.62}
 camera.position.set(p.x,p.y+1.6+(profile.reduced?0:Math.sin(elapsed)*.026),p.z)
 camera.rotation.set(p.pitch,p.yaw,0,'YXZ');camera.updateMatrixWorld()
 actors.update(match.players,dt,match.time,profile.reduced)
 harbor.update(match.time,dt);renderer.render(scene,camera);hud()
}
function frame(now){
 requestAnimationFrame(frame)
 if(sceneFailed)return
 const passed=Math.max(0,(now-last)/1000),dt=Math.min(.1,passed);last=now
 if(view==='map'){preview((now-mapStart)/1000);return}
 if(view!=='playing'||!dt)return
 if(passed>2){pause();return}
 const held=c=>+inputKeys.has(c)
 input.forward=held('KeyW')-held('KeyS');input.right=held('KeyD')-held('KeyA')
 input.jump=queuedJump||!!held('Space');queuedJump=false;input.sprint=!!(held('ShiftLeft')||held('ShiftRight'))
 if(needClick&&!input.fire)match.update(passed,{...input,fire:true})
 else match.update(passed,input)
 needClick=false
 if(match.ended){finish();return}
 draw(dt)
 frames++
 if(now-lastSample>650){
   averageFPS=Math.round(frames*1000/(now-lastSample));lastSample=now;frames=0
   ui('stats',averageFPS+' FPS')
 }
}
window.tideDebug=()=>({view,round,seed:match?.seed,quality:profile.high?'high':'low',width:canvas.width,height:canvas.height,time:match?.time,left:match?.left,scores:match?.scores.slice(),players:match?.players.map(({id,x,y,z,yaw,pitch,alive,score})=>({id,x,y,z,yaw,pitch,alive,score})),fps:averageFPS,drawCalls:renderer?.info.render.calls,locked:document.pointerLockElement===canvas})
apply();window.readyUI=true;requestAnimationFrame(frame)
requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!renderer)init()}))
