// All sounds are assembled from original oscillator envelopes and filtered noise.
// Nothing creates an AudioContext until the first player gesture.
export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.level = .6;
    this.voices = new Set();
    this.sea = null;
    this.stepIndex = 0;
    this.last = Object.create(null);
  }

  unlock() {
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = new Audio({ latencyHint: 'interactive' });
        this.ctx = ctx;
        this.sea = null;
        this.master = ctx.createGain();
        this.master.gain.value = this.level;
        const ceiling = ctx.createDynamicsCompressor();
        ceiling.threshold.value = -9;
        ceiling.knee.value = 8;
        ceiling.ratio.value = 7;
        ceiling.attack.value = .004;
        ceiling.release.value = .15;
        ceiling.connect(this.master);
        this.master.connect(ctx.destination);
        this.mix = ceiling;
        const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.2), ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i=0; i<samples.length; ++i) samples[i] = Math.random() * 2 - 1;
        this.noise = noise;
      }
      if (this.ctx.state !== 'running') this.ctx.resume()?.catch(() => {});
    } catch {
      // Browsers with disabled audio must still be able to play the match.
      this.ctx = null;
    }
  }

  volume(n) {
    if (!Number.isFinite(n)) return;
    this.level = Math.max(0,Math.min(1,n));
    if (!this.ctx || !this.master) return;
    const gain = this.master.gain, t = this.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value,t);
    gain.linearRampToValueAtTime(this.level,t+.018);
  }

  _voice(src, end, time, duration, volume, attack) {
    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(0,time);
    envelope.gain.linearRampToValueAtTime(volume,time+attack);
    envelope.gain.exponentialRampToValueAtTime(.0001,time+duration);
    end.connect(envelope);
    envelope.connect(this.mix);
    this.voices.add(src);
    src.onended = () => {
      this.voices.delete(src);
      src.disconnect();
      envelope.disconnect();
    };
    src.start(time);
    src.stop(time+duration+.003);
  }

  play(name) {
    const ctx=this.ctx;
    if (!ctx || !this.level || ctx.state === 'closed') return;
    const t=ctx.currentTime;
    const interval = name==='step' ? .155 : name==='pulse' ? .07 : .026;
    if (t - (this.last[name] ?? -1) < interval) return;
    this.last[name]=t;
    const tone = (frequency,end,duration,gain,delay=0,wave='sine',attack=.005) => {
      const source = ctx.createOscillator(), time=t+delay;
      source.type=wave;
      source.frequency.setValueAtTime(frequency,time);
      source.frequency.exponentialRampToValueAtTime(end,time+duration*.82);
      this._voice(source,source,time,duration,gain,attack);
    };
    const air = (hz,end,duration,gain,delay=0,q=.8) => {
      const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), time=t+delay;
      source.buffer=this.noise;
      filter.type='bandpass';
      filter.Q.value=q;
      filter.frequency.setValueAtTime(hz,time);
      filter.frequency.exponentialRampToValueAtTime(end,time+duration);
      source.connect(filter);
      this._voice(source,filter,time,duration,gain,.005);
    };
    const phrase = (notes,gap=.095,vol=.12) => {
      notes.forEach((hz,i)=>{
        const start=i*gap, last=i===notes.length-1;
        tone(hz,hz,last ? .66 : .36,vol,start,'sine',.011);
        tone(hz*2.004,hz*2,last ? .45 : .18,vol*.23,start+.006,'triangle');
        tone(hz*.5,hz*.5,last ? .75 : .24,vol*.52,start+.004);
      });
    };
    switch(name) {
      case 'click':
        tone(745,1090,.065,.105);
        tone(1500,1820,.047,.033,.014);
        break;
      case 'start':
        air(600,2300,.30,.056);
        phrase([329.63,493.88,659.26],.082);
        break;
      case 'pulse':
        tone(720,205,.115,.105,0,'triangle',.003);
        tone(321,127,.115,.114);
        tone(1360,870,.075,.042,.012);
        air(2500,450,.109,.086);
        break;
      case 'tag':
        tone(880,990,.105,.128);
        tone(1318.51,1318.51,.26,.119,.045);
        tone(1975.53,1975.53,.23,.032,.052);
        break;
      case 'out':
        air(1400,170,.4,.175);
        tone(296,71,.42,.146,0,'triangle',.012);
        tone(163,52,.49,.164,.046);
        break;
      case 'respawn':
        phrase([369.99,554.37,739.99],.055,.083);
        break;
      case 'tick':
        tone(988,988,.077,.119,.002);
        tone(494,494,.088,.062);
        break;
      case 'win':
        phrase([329.63,493.88,659.26,830.61,987.77],.112,.143);
        tone(246.94,246.94,.88,.082,.45);
        break;
      case 'lose':
        phrase([369.99,329.63,246.94,220],.154,.109);
        break;
      case 'draw':
        phrase([329.63,493.88,369.99],.146,.119);
        break;
      case 'step': {
        const pitch=(this.stepIndex++ % 2) ? 1.06 : .94;
        tone(125*pitch,52,.117,.083);
        air(612*pitch,210,.095,.083);
        air(2750*pitch,1110,.084,.035,.019);
        break;
      }
      case 'jump':
        air(340,1680,.225,.11);
        tone(122,325,.178,.084,0,'sine',.012);
        break;
    }
  }

  ocean(on) {
    const ctx=this.ctx;
    if (!ctx || ctx.state==='closed') return;
    if (!on) {
      if (this.sea) {
        this.sea.stop();
        this.sea.disconnect();
        this.sea=null;
      }
      return;
    }
    if (this.sea) return;
    if (!this.surf || this.surf.sampleRate!==ctx.sampleRate) {
      // Two rolling, unequal swells in a seamless nine-second loop.
      const len=ctx.sampleRate*9;
      const buffer=ctx.createBuffer(1,len,ctx.sampleRate), data=buffer.getChannelData(0);
      let brown=0;
      for(let i=0;i<len;i++) {
        const a=2*Math.PI*i/len, white=Math.random()*2-1;
        brown=brown*.979+white*.14;
        const swell=.51+.19*Math.sin(a*2)+.095*Math.sin(3*a+.7)+.036*Math.sin(a*7);
        data[i]=(.49*brown+.13*white)*swell*Math.min(1,i/255,(len-1-i)/255);
      }
      this.surf=buffer;
    }
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    source.buffer=this.surf;
    source.loop=true;
    filter.type='lowpass';
    filter.frequency.value=2400;
    filter.Q.value=.4;
    gain.gain.setValueAtTime(0,ctx.currentTime);
    gain.gain.linearRampToValueAtTime(.066,ctx.currentTime+.85);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.mix);
    source.start();
    this.sea=source;
  }

  stop() {
    this.ocean(false);
    for (const voice of this.voices) {
      // Disconnect now so even notes scheduled in the future are silenced.
      voice.disconnect();
      try { voice.stop(); } catch { /* already ended */ }
    }
    this.voices.clear();
    this.last=Object.create(null);
    this.stepIndex=0;
  }
}
