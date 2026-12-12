// Generated sound only: a soft night pad, footsteps in leaves, seed chimes,
// the gate waking, and a thorn sting. No audio files, no network.

export class NightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  wake() {
    if (this.ctx || typeof AudioContext === "undefined") return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startPad();
    } catch {
      this.ctx = null;
    }
  }

  startPad() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    for (const freq of [110, 164.81, 220]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    filter.connect(gain);
    gain.connect(this.master);
  }

  tone(freq, seconds, { type = "sine", volume = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + seconds);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(at);
    osc.stop(at + seconds + 0.05);
  }

  step(sprinting) {
    this.tone(sprinting ? 190 : 150, 0.07, { type: "triangle", volume: 0.045, slideTo: 90 });
  }

  bump() {
    this.tone(95, 0.1, { type: "triangle", volume: 0.08, slideTo: 60 });
  }

  chalk() {
    this.tone(880, 0.08, { type: "square", volume: 0.035, slideTo: 660 });
  }

  pulse() {
    this.tone(523.25, 0.5, { volume: 0.1, slideTo: 1046.5 });
    this.tone(783.99, 0.5, { volume: 0.06, delay: 0.08, slideTo: 1567.98 });
  }

  seed(count) {
    const base = 659.25 * Math.pow(1.122, count);
    this.tone(base, 0.35, { volume: 0.14 });
    this.tone(base * 1.5, 0.45, { volume: 0.1, delay: 0.07 });
    this.tone(base * 2, 0.55, { volume: 0.07, delay: 0.14 });
  }

  gateOpen() {
    for (const [i, freq] of [392, 523.25, 659.25, 783.99].entries()) {
      this.tone(freq, 0.7, { volume: 0.12, delay: i * 0.11 });
    }
  }

  sting() {
    this.tone(740, 0.22, { type: "sawtooth", volume: 0.07, slideTo: 196 });
  }

  mothTouch() {
    this.tone(311, 0.4, { type: "triangle", volume: 0.13, slideTo: 155 });
  }

  finish(stars) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.slice(0, 3 + stars).forEach((freq, i) => {
      this.tone(freq, 0.8, { volume: 0.13, delay: i * 0.13 });
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
