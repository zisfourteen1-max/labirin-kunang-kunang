// Synthesized sound only — no audio files. Crickets, soft footsteps on stone,
// shard chimes, the gate chord and a small win melody, all from oscillators.

export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.stepFlip = false;
    this.ambientTimer = null;
  }

  // Browsers require a gesture first; main.js calls this on the first input.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbience();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, { type = 'sine', dur = 0.25, gain = 0.12, delay = 0, slideTo = null } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noiseBurst({ dur = 0.07, gain = 0.05, freq = 700 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  startAmbience() {
    // A slow night pad plus occasional cricket chirps, scheduled sparsely.
    const pad = () => {
      this.tone(196, { type: 'triangle', dur: 6, gain: 0.018 });
      this.tone(294, { type: 'triangle', dur: 6, gain: 0.012, delay: 0.4 });
      this.tone(392, { type: 'sine', dur: 6, gain: 0.008, delay: 0.9 });
    };
    pad();
    this.ambientTimer = setInterval(() => {
      if (this.muted || document.hidden) return;
      if (Math.random() < 0.35) pad();
      const chirps = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < chirps; i++) {
        this.tone(4200 + Math.random() * 600, { dur: 0.05, gain: 0.012, delay: i * 0.09 });
      }
    }, 3400);
  }

  play(event) {
    if (!this.ctx || this.muted) return;
    switch (event) {
      case 'step':
        this.stepFlip = !this.stepFlip;
        this.noiseBurst({ dur: 0.055, gain: 0.028, freq: this.stepFlip ? 620 : 540 });
        break;
      case 'bump':
        this.noiseBurst({ dur: 0.09, gain: 0.05, freq: 240 });
        this.tone(120, { type: 'triangle', dur: 0.1, gain: 0.04 });
        break;
      case 'locked':
        this.tone(220, { type: 'triangle', dur: 0.22, gain: 0.06 });
        this.tone(174, { type: 'triangle', dur: 0.3, gain: 0.06, delay: 0.12 });
        break;
      case 'path':
        this.tone(660, { dur: 0.08, gain: 0.03 });
        break;
      case 'shard':
        [880, 1174.7, 1568].forEach((f, i) => this.tone(f, { dur: 0.4, gain: 0.07, delay: i * 0.07 }));
        break;
      case 'unlock':
        [523.3, 659.3, 784, 1046.5].forEach((f, i) =>
          this.tone(f, { type: 'triangle', dur: 0.9, gain: 0.08, delay: i * 0.11 }));
        break;
      case 'hint':
        this.tone(1318.5, { dur: 0.35, gain: 0.05, slideTo: 1760 });
        break;
      case 'win':
        [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5].forEach((f, i) =>
          this.tone(f, { type: 'triangle', dur: 0.55, gain: 0.09, delay: i * 0.14 }));
        break;
      case 'click':
        this.tone(740, { dur: 0.06, gain: 0.035 });
        break;
      default:
        break;
    }
  }
}
