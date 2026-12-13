// Run with "node tests/audio.js". This opens a blank browser tab only. Chrome
// synthesises the actual game audio offline without touching a playback device.
import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const moduleText = await readFile(new URL('../src/audio.js', import.meta.url), 'utf8');
const out = new URL('../docs/proof/audio.json', import.meta.url);
const options = {headless:true, args:['--mute-audio','--disable-gpu']};
let browser;
try {
  browser = await chromium.launch({...options, channel:'chrome'}).catch(()=>chromium.launch(options));
  const page = await browser.newPage();
  const results = await page.evaluate(async src=>{
    const url = URL.createObjectURL(new Blob([src], {type:'text/javascript'}));
    const { Sound } = await import(url);
    URL.revokeObjectURL(url);
    const sampleRate = 48000, duration = 1.5;
    let seed=20261213;
    // Noise reproducibility is local to this isolated test page.
    Math.random = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 2**32;
    window.AudioContext = class extends OfflineAudioContext {
      constructor() {super(1,sampleRate*duration,sampleRate);}
    };
    const checks=[];
    const check=(name,pass,data={})=>checks.push({name,pass:!!pass,...data});
    const active = n => Number.isFinite(n) && n > .0001 && n < 1;
    const silence = n => n === 0;
    const peak=(pcm,from=0,to=duration)=>{
      let n=0;
      for(let i=Math.round(from*sampleRate);i<Math.round(to*sampleRate);i++) n=Math.max(n,Math.abs(pcm[i]));
      return n;
    };
    const init=()=>{
      const sound=new Sound();
      sound.unlock();
      if(!(sound.ctx instanceof OfflineAudioContext)) throw new Error('OfflineAudioContext missing');
      return sound;
    };
    // Suspend on the sample clock so a slow host cannot silently skip a test.
    async function render(sound,edits=[]) {
      const ctx=sound.ctx;
      const pending=edits.map(([sec,fn])=>ctx.suspend(sec).then(async()=>{
        try { fn(sound); } finally { await ctx.resume(); }
      }));
      const pcm=(await ctx.startRendering()).getChannelData(0);
      await Promise.all(pending);
      return pcm;
    }
    const cold=new Sound();
    cold.play('start'); cold.ocean(true);
    check('beforeUnlock',!cold.ctx && !cold.sea && !cold.voices.size);
    const names=['click','start','pulse','tag','out','respawn','tick','win','lose','draw','step','jump'];
    for(const name of names){
      const sound=init();
      sound.play(name);
      const pcm=await render(sound);
      const max=peak(pcm);
      check(name,active(max),{peak:max});
    }
    {
      const sound=init();
      sound.ocean(true);
      const first=sound.sea;
      sound.ocean(true);
      const sameSource=!!first && first===sound.sea;
      const pcm=await render(sound,[[.43,s=>s.ocean(false)],[.78,s=>s.ocean(true)]]);
      const before=peak(pcm,0,.40), off=peak(pcm,.48,.75), after=peak(pcm,.82);
      check('oceanSingleSourceAndRestart',sameSource && active(before) && silence(off) && active(after),
        {sameSource,before,off,after});
    }
    {
      const sound=init();
      sound.play('win');
      sound.ocean(true);
      let cleared=false;
      const pcm=await render(sound,[[.085,s=>{
        s.stop();
        cleared=!s.voices.size && !s.sea;
      }],[.94,s=>s.play('click')]]);
      const before=peak(pcm,0,.07), cancelled=peak(pcm,.14,.92), after=peak(pcm,.94);
      check('stopCancelsDelayedNotesAndOcean',cleared && active(before) && silence(cancelled) && active(after),
        {cleared,before,cancelled,after});
    }
    {
      const sound=new Sound();
      sound.volume(0);
      sound.unlock();
      sound.ocean(true);
      sound.play('start');
      const max=peak(await render(sound));
      check('zeroVolume',silence(max),{peak:max});
    }
    {
      const sound=init();
      sound.ocean(true);
      sound.play('start');
      const pcm=await render(sound,[[.23,s=>s.volume(0)],[.37,s=>s.play('pulse')],
        [.7,s=>s.volume(.6)],[.85,s=>s.play('tag')]]);
      const before=peak(pcm,0,.2), muted=peak(pcm,.29,.68), after=peak(pcm,.84,1.08);
      check('muteAndRestore',active(before) && silence(muted) && active(after),{before,muted,after});
    }
    for (const disabled of ['missingWebAudio','blockedWebAudio']) {
      window.webkitAudioContext=undefined;
      window.AudioContext=disabled==='missingWebAudio' ? undefined : class {
        constructor(){ throw new Error('Context denied by test'); }
      };
      const sound=new Sound();
      sound.unlock(); sound.ocean(true);
      for(const name of names) sound.play(name);
      sound.volume(0); sound.volume(.6); sound.ocean(false); sound.stop();
      check(disabled, !sound.ctx && !sound.sea && !sound.voices.size);
    }
    return {sampleRate,secondsPerClip:duration,noiseSeed:20261213,checks};
  },moduleText);
  const failed=results.checks.filter(c=>!c.pass);
  const report={
    recordedAt:new Date().toISOString(),browser:browser.version(),
    sourceSHA256:createHash('sha256').update(moduleText).digest('hex'),
    method:'OfflineAudioContext, isolated Chrome page. Absolute PCM peak, linear scale. No listening or in-game mix assessment.',
    pass:failed.length===0,...results
  };
  await mkdir(new URL('.',out),{recursive:true});
  await writeFile(out,JSON.stringify(report,null,2)+'\n');
  console.log('Audio tests:',results.checks.length-failed.length,'of',results.checks.length,'passed.');
  if(failed.length){console.error(failed);process.exitCode=1;}
} finally {
  await browser?.close();
}
