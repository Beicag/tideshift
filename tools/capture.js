// npm run pages
// An isolated headless browser receives each build in memory. No server or saved profile.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = path.join(root,'dist','captures')
const replay = {
  seed:19, difficulty:'normal', hz:60, forwardFrames:105, yaw:-.179, pitch:0, fire:true,
  captureFrame:8811, desktop:{width:1366,height:768}, mobile:{width:390,height:844}
}
const url = 'http://127.0.0.1:4783/'

// This hook is bundled with the matching game's sources, never written to dist.
// Each step runs the normal scoring, event handlers, animation and HUD code.
// Only the GPU submission is skipped between captures. Render the last live
// frame before the buzzer, as the original finish() retains it under the result.
const hook = `
const config = ${JSON.stringify(replay)}
let tick = 0
window.comparison = {
  advance(to) {
    if (view !== 'playing' || match.ended) throw Error('Expected a live match')
    const dt = 1 / config.hz
    const render = renderer.render
    try {
      renderer.render = () => {}
      while (tick < to && !match.ended) {
        const age = Math.round((match.time - match.players[0].born) * config.hz)
        Object.assign(input, {
          forward: +(age < config.forwardFrames), yaw: config.yaw, pitch: config.pitch,
          fire: config.fire
        })
        match.update(dt, input)
        tick++
        if (match.ended) { finish(); break }
        if (tick === to || match.left <= dt + 1e-8) renderer.render = render
        draw(dt)
      }
    } finally { renderer.render = render }
  },
  timeline() {return trace.samples},
  read() {
    return {
      seed: match.seed, difficulty:match.difficulty, tick,
      seconds: +match.time.toFixed(6), clock: match.ended ? null : $('clock').textContent,
      teams: [...match.scores], players: match.players.map(p=>p.score),
      personal: match.players[0].score, ended: match.ended, winner: match.winner,
      camera: [...camera.position.toArray(), ...camera.quaternion.toArray()].map(v=>+v.toFixed(8)),
      history: profile.history[0] ?? null
    }
  }
}
`

async function fixture(dir) {
  const read = name => fs.readFileSync(path.join(dir,name),'utf8')
  const html = read('dist/index.html')
  const source = read('src/game.js')
  // Keep start() and pointer lock intact. Seed the genuine Match constructor
  // and suppress the automatic loop so timing is independent of GPU speed.
  const code = source.replace(/new Match\(\{/, `new Match({seed:${replay.seed},`)
    .replaceAll('requestAnimationFrame(frame)', 'void 0')
  assert.ok(code.includes(`new Match({seed:${replay.seed},`) && source.includes('requestAnimationFrame(frame)'))
  const bundle = await build({
    stdin:{contents:code + '\n' + hook,resolveDir:path.join(dir,'src')},
    bundle:true,write:false,format:'iife',target:'es2020'
  })
  const open = html.lastIndexOf('<script>')
  const end = html.indexOf('</script>',open)
  assert.ok(open >= 0 && end > open && html.slice(open,end).includes('tideDebug'),
    'Build this edition with npm run build before capturing')
  return html.slice(0,open + 8) + bundle.outputFiles[0].text.replaceAll('</script','<\\/script') + html.slice(end)
}

async function capture(browser) {
  const body = await fixture(root)
  const errors = []
  async function open(mobile = false) {
    const page = await browser.newPage({
      viewport:mobile ? replay.mobile : replay.desktop, deviceScaleFactor:1,
      isMobile:mobile,hasTouch:mobile,locale:'zh-CN',reducedMotion:'no-preference',
      serviceWorkers:'block'
    })
    page.setDefaultTimeout(15000)
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', r => r.request().url() === url
      ? r.fulfill({contentType:'text/html; charset=utf-8',body}) : r.abort())
    await page.goto(url)
    await page.waitForFunction(() => window.comparison && document.getElementById('mapimg')?.naturalWidth > 0)
    return page
  }
  async function shot(page,scene) {
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await page.screenshot({path:path.join(out,scene+'.png'),animations:'disabled'})
  }
  const page = await open()
  const view = v => page.waitForFunction(v => document.body.dataset.view === v,v)
  const read = () => page.evaluate(() => window.comparison.read())
  const advance = to => page.evaluate(to => window.comparison.advance(to),to)

  await view('home')
  await shot(page,'lobby')
  await page.locator('[data-act=settings]:visible').first().click()
  await page.locator('[data-key=sensitivity]').waitFor()
  await page.mouse.move(1,1)
  await shot(page,'settings')
  await page.keyboard.press('Escape')
  await page.locator('#start').click()
  await view('playing')
  assert.equal((await read()).seconds,0)

  await advance(replay.captureFrame)
  const match = await read()
  assert.equal(match.seed,replay.seed)
  assert.equal(match.difficulty,replay.difficulty)
  assert.equal(match.tick,replay.captureFrame)
  assert.ok(!match.ended && match.personal > 0 && match.teams.every(n => n > 0))
  assert.deepEqual(await page.locator('#blue,#red,#points').allTextContents(),
    [...match.teams,match.personal].map(String))
  await shot(page,'match')
  await page.keyboard.down('Tab')
  await page.locator('#board').waitFor()
  await shot(page,'board')
  assert.deepEqual(await read(),match)
  await page.keyboard.up('Tab')
  await page.locator('#board').waitFor({state:'hidden'})

  await advance(180 * replay.hz)
  await view('result')
  const result = await read()
  assert.ok(result.ended && result.seconds === 180)
  assert.deepEqual(result.history,[...result.teams,result.personal,0])
  for (const state of [match,result]) {
    const sum = values => values.reduce((a,b) => a+b,0)
    assert.deepEqual(state.teams,[sum(state.players.slice(0,3)),sum(state.players.slice(3))])
  }
  await shot(page,'result')
  {
    const samples=await page.evaluate(()=>comparison.timeline())
    assert.deepEqual(samples.at(-1).slice(1),result.teams)
    assert.equal(samples.length,result.teams[0]+result.teams[1]+1)
    const content=await page.locator('#panel').innerHTML()
    const slider=page.locator('.scrub'), jump=page.locator('.keyPoint')
    const status=()=>page.locator('.traceScore').textContent()
    assert.equal(await status(),result.teams.join(' : '))
    await jump.click()
    const pivot=+(await slider.inputValue())
    assert.ok(pivot>0 && pivot<180)
    const turningScore=await status()
    const expected=samples[samples.findLastIndex(([,a,b])=>a===b)+1]
    assert.ok(Math.abs(pivot-expected[0])<.001)
    assert.equal(turningScore,expected.slice(1).join(' : '))
    await page.mouse.move(1,1)
    await shot(page,'key')
    await jump.click()
    assert.equal(await status(),result.teams.join(' : '))
    await slider.focus()
    await page.keyboard.press('Home')
    assert.equal(await status(),'0 : 0')
    await page.keyboard.press('Shift+ArrowRight')
    assert.equal(await slider.inputValue(),'10')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await slider.inputValue(),'9')
    const rect=await slider.boundingBox()
    await page.mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.5)
    assert.ok(Math.abs(+await slider.inputValue()-90)<.55)
    await page.mouse.down()
    await page.mouse.move(rect.x+rect.width*.2,rect.y+rect.height*.5,{steps:6})
    await page.mouse.up()
    assert.ok(Math.abs(+await slider.inputValue()-36)<.6)
    await page.keyboard.press('End')
    assert.equal(await status(),result.teams.join(' : '))
    assert.deepEqual(await read(),result)
    fs.writeFileSync(path.join(out,'trace.json'),JSON.stringify({samples,pivot,turningScore},null,2))
    fs.writeFileSync(path.join(out,'panel.html.txt'),content)
  }
  await page.close()

  const mobile = await open(true)
  await shot(mobile,'mobile')
  await mobile.close()
  assert.deepEqual(errors,[])
  return {match, result}
}

fs.mkdirSync(out,{recursive:true})
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--mute-audio']})
try {
  const {result} = await capture(browser)
  console.log('Replay verified', result.teams, result.personal)
  for(const name of ['lobby','match','result']){
    fs.copyFileSync(path.join(out,name+'.png'),path.join(root,'screenshots',name+'.png'))
  }
} finally {
  await browser.close()
}
