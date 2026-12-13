// Construct a read-only example from a deterministic game run. No WebGL or game profile.
import fs from 'node:fs'
import {ScoreTrace,bindReview} from '../src/review.js'
const read=file=>fs.readFileSync(file,'utf8')
const source=read('dist/index.html')
const style=source.match(/<style>.*?<\/style>/s)[0]
const art=source.match(/<div id="cover">.*?<\/div>/s)[0]
const panel=read('dist/captures/panel.html.txt').replace(/<div class="controls">.*/s,`<div class="controls">
<button class="secondary" onclick="location.href='https://github.com/Beicag/tideshift'">查看源代码</button>
<button class="primary" onclick="location.href='./index.html'">进入游戏大厅</button>
</div></div>`).replace('湾区码头 <i></i> 3V3 团队竞技 <i></i> 标准','湾区码头 <i></i> 测试局回看 <i></i> 标准')
const {samples}=JSON.parse(read('dist/captures/trace.json'))
const license=source.match(/<script type="text\/plain" id="licenses">.*?<\/script>/s)[0]
const content=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>潮汐行动 · 复盘体验</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">${style}
<style>
@media(max-width:660px){
  .resultGrid{margin:5vh 0 3vh;row-gap:1.4em}
  .final:after{top:-12px}.location,.verdict{justify-content:center}
  .verdict{font-size:32px}.bigscore{margin:.25em 0 .72em}.bigscore b{font-size:4.4em}
  .final .numbers{padding:.5em 0 0}
  #panel .resultGrid .controls button{font-size:14px;padding-inline:6px}
  .final .numbers b{font-size:1.6em}
  .reading{gap:.3em}.axis{font-size:14px}
  .details{padding:1.2em}.squad h3{letter-spacing:0;font-size:14px}
  .member{gap:.35em}.member b{font-size:1.2em}.member span{width:2em}
  .keyPoint{min-height:40px}
  .plot{height:98px}
  .ribbon span{font-size:14px}
}
</style>
</head><body data-view="result">${art}
<main id="overlay" data-mode="result"><article id="panel">${panel}</article></main>
<script>
${ScoreTrace.toString()}
${bindReview.toString()}
const fmt=n=>String(n).padStart(2,'0')
const trace=new ScoreTrace(180)
trace.samples=${JSON.stringify(samples)}
bindReview(document.getElementById('panel'),trace,time=>fmt(Math.floor(time/60))+':'+fmt(time%60))
</script>${license}</body></html>`
fs.writeFileSync('docs/replay.html',content)
fs.copyFileSync('dist/index.html','docs/index.html')
