// Only the current round lives in memory. The simulation supplies all points.
export class ScoreTrace {
  constructor(duration) {
    this.duration = duration
    this.samples = [[0, 0, 0]]
  }
  add(time, [blue, orange]) {
    this.samples.push([time, blue, orange])
  }
  at(time) {
    let lo = 0, hi = this.samples.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (this.samples[mid][0] <= time) lo = mid
      else hi = mid
    }
    return this.samples[lo]
  }
  // The last departure from a tie, or the final equaliser for a drawn game.
  get turningPoint() {
    const last=this.samples.at(-1)
    if (this.samples.length===1) return null
    if (last[1]===last[2]) return last
    for(let i=this.samples.length-2;i>=0;i--){
      if(this.samples[i][1]===this.samples[i][2]) return this.samples[i+1]
    }
  }
  get range() {
    return this.samples.reduce((v, [, a, b]) => Math.max(v, Math.abs(a-b)), 1)
  }
  graph() {
    const amplitude = this.range
    // Steps describe the exact margin between consecutive tags. A tie sits on the axis.
    const path = this.samples.map(([t, a, b], i) =>
      i ? 'H'+(600*t/this.duration).toFixed(2)+'V'+(60-52*(a-b)/amplitude).toFixed(2) : 'M0 60'
    ).join('')+'H600'
    const area = path + 'V60H0Z'
    return `<svg class="delta" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <clipPath id="above"><rect x="-2" width="604" height="60"/></clipPath>
        <clipPath id="below"><rect y="60" x="-2" width="604" height="60"/></clipPath>
      </defs>
      <path d="M0 8H600 M0 112H600 M150 0V120 M300 0V120 M450 0V120" stroke="#a0cce32d" stroke-dasharray="4 4" fill="none"/>
      <g clip-path="url(#above)">
        <path d="${area}" fill="#41e7fc" fill-opacity=".19"/>
        <path d="${path}" fill="none" stroke="#41e7fc" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      </g>
      <g clip-path="url(#below)">
        <path d="${area}" fill="#ff9063" fill-opacity=".18"/>
        <path d="${path}" fill="none" stroke="#ff9063" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      </g>
      <path d="M0 60H600" stroke="#c3ddec" stroke-opacity=".68" stroke-width="1.5"/>
    </svg>`
  }
}

export function roster(players, names) {
  const peak = Math.max(1,...players.map(p=>p.score))
  return '<div class="roster">'+[0,1].map(side=>{
    const group=players.filter(p=>p.team===side).sort((a,b)=>b.score-a.score || a.id-b.id)
    return '<section class="squad '+(side?'away':'ours')+'"><h3>'+(side?'▲　对方橙队':'◆　我方蓝队')+'</h3>'+
      group.map(p=>'<div class="member'+(p.id===0?' mine':'')+'"><span>'+names[p.id]+'</span><i aria-hidden="true"><i style="width:'+(100*p.score/peak)+'%"></i></i><b>'+p.score+'</b></div>').join('')+'</section>'
  }).join('')+'</div>'
}

export function bindReview(root, trace, stamp) {
  const query=s=>root.querySelector(s)
  const field=query('.scrub'), box=query('.plot')
  const scale=trace.range, jump=query('.keyPoint'), key=trace.turningPoint
  jump.hidden=!key
  const show = (keyframe=false) => {
    const time=keyframe===true && key ? key[0] : Number(field.value)
    const [,a,b]=trace.at(time), diff=a-b
    const clock=stamp(Math.floor(time))
    const label=diff>0?'领先 '+diff+' 分':diff<0?'落后 '+(-diff)+' 分':'持平'
    box.style.setProperty('--x',100*time/trace.duration+'%')
    box.style.setProperty('--y',(50-(52/1.2)*diff/scale)+'%')
    box.style.setProperty('--mark',diff>0?'var(--blue)':diff<0?'var(--away)':'white')
    const end=time===trace.duration
    jump.textContent=end?'回看关键分':'回到终场'
    const action=keyframe===true?(diff===0?'最后追平':(diff>0?'我方':'对方')+'打破平局'):label
    query('.traceTime').textContent=clock
    query('.traceScore').textContent=a+' : '+b
    query('.traceStatus').textContent=action
    field.setAttribute('aria-valuetext',clock+'，我方 '+a+' 分，对方 '+b+' 分，'+action)
  }
  jump.addEventListener('click',()=>{
    const go=Number(field.value)===trace.duration
    field.value=go?key[0]:trace.duration
    show(go)
  })
  field.addEventListener('input',()=>show())
  field.addEventListener("keydown",e=>{
    if(!["ArrowLeft","ArrowRight"].includes(e.key)) return
    e.preventDefault()
    field.value=+field.value + (e.key==="ArrowLeft"?-1:1)*(e.shiftKey?10:1)
    show()
  })
  // Passive mouse scrubbing. Touch and keyboard use the native range control.
  field.addEventListener('pointermove',ev=>{
    if(ev.pointerType!=='mouse'||ev.buttons!==0)return
    const r=field.getBoundingClientRect()
    field.value=(ev.clientX-r.left)/r.width*trace.duration
    show()
  })
  show()
}
