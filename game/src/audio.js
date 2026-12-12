// TIDEBOUND sound: everything is synthesised with WebAudio — sonar pings,
// bubble pickups, an eel warning growl and a slow underwater pad. No files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padNodes = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freq, dur, { type = "sine", gain = 0.18, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.12, freq = 600, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  step() { this.noise(0.07, { gain: 0.035, freq: 900 }); }
  bump() { this.tone(90, 0.12, { type: "triangle", gain: 0.1, slide: -40 }); }
  pearl() { this.tone(1320, 0.16, { gain: 0.12 }); this.tone(1980, 0.22, { gain: 0.08, delay: 0.05 }); }
  bubble() {
    this.tone(520, 0.18, { gain: 0.14, slide: 480 });
    this.tone(760, 0.2, { gain: 0.1, slide: 620, delay: 0.07 });
  }
  key() { [660, 880, 1100, 1470].forEach((f, i) => this.tone(f, 0.24, { type: "triangle", gain: 0.15, delay: i * 0.08 })); }
  unlock() { [440, 660, 880].forEach((f, i) => this.tone(f, 0.4, { type: "triangle", gain: 0.16, delay: i * 0.12 })); }
  hurt() { this.tone(220, 0.3, { type: "sawtooth", gain: 0.13, slide: -140 }); this.noise(0.2, { gain: 0.1, freq: 400 }); }
  eelNear() { this.tone(73, 0.5, { type: "sawtooth", gain: 0.07, slide: 26 }); }
  tideWarn() { this.tone(392, 0.3, { type: "triangle", gain: 0.14 }); this.tone(392, 0.3, { type: "triangle", gain: 0.14, delay: 0.36 }); }
  tideRush() { this.noise(1.4, { gain: 0.16, freq: 500 }); this.noise(1.1, { gain: 0.1, freq: 1100, delay: 0.25 }); }
  sonar() { this.tone(1560, 0.5, { gain: 0.05 }); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.5, { type: "triangle", gain: 0.16, delay: i * 0.13 })); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.55, { type: "triangle", gain: 0.15, delay: i * 0.18 })); }

  startPad() {
    if (!this.ctx || this.padNodes) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.045;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    const oscs = [110, 164.8, 220].map((f) => {
      const o = this.ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.connect(filter);
      o.start();
      return o;
    });
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    filter.connect(g).connect(this.master);
    this.padNodes = { oscs, lfo, g };
  }
}
