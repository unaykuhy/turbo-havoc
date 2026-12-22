// Procedural Web Audio: engine, drift, boost, items and race stingers.
// No audio files, everything is synthesized so the game stays offline.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.startEngine();
  }

  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    this.engineOsc.connect(this.engineFilter);
    sub.connect(subGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;
  }

  engine(speedRatio, boosting, active) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + speedRatio * 210 + (boosting ? 46 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(rpm * 0.5, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(360 + speedRatio * 1500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(active ? 0.055 + speedRatio * 0.05 : 0, t, 0.1);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.14, freq = 900, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  pickup() { this.tone(880, 0.12, 'triangle', 0.16, 1320); this.tone(1320, 0.16, 'triangle', 0.12, 1760, 0.07); }
  boost() { this.noise(0.55, 0.2, 1400); this.tone(220, 0.5, 'sawtooth', 0.1, 660); }
  driftBoost(tier) { this.noise(0.4, 0.16, 1800); this.tone(330 + tier * 110, 0.35, 'square', 0.08, 880); }
  rocket() { this.noise(0.7, 0.18, 700); this.tone(160, 0.6, 'sawtooth', 0.1, 520); }
  explosion() { this.noise(0.5, 0.3, 220); this.tone(90, 0.45, 'sine', 0.28, 38); }
  shield() { this.tone(520, 0.3, 'sine', 0.14, 780); this.tone(1040, 0.25, 'sine', 0.08, 1240, 0.08); }
  oil() { this.tone(300, 0.25, 'sine', 0.12, 140); }
  magnet() { this.tone(440, 0.4, 'triangle', 0.13, 880); this.tone(660, 0.4, 'triangle', 0.1, 990, 0.1); }
  bump() { this.noise(0.16, 0.2, 320); this.tone(110, 0.16, 'sine', 0.18, 60); }
  spin() { this.tone(700, 0.6, 'square', 0.09, 180); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.55 : 0.22, 'square', 0.16); }
  lap() { this.tone(784, 0.16, 'triangle', 0.15); this.tone(1046, 0.24, 'triangle', 0.15, null, 0.13); }
  finish() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.16, null, i * 0.14)); }
  click() { this.tone(660, 0.06, 'triangle', 0.1); }
  select() { this.tone(587, 0.1, 'triangle', 0.12); this.tone(880, 0.16, 'triangle', 0.12, null, 0.07); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }
}
