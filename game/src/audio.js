// Synthesised sound for Tumbleworks: every effect is made with WebAudio
// oscillators and noise, so the game ships no audio files at all.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.lastThud = 0;
  }

  /** Create the audio context on the first user gesture. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.4;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.4;
  }

  /** A short burst of filtered noise: wood knock, thud, crack. */
  noiseBurst(duration, filterFreq, gain, type) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    src.connect(filter).connect(g).connect(this.master);
    src.start();
  }

  /** A pitched blip: clicks, pops and the win fanfare's notes. */
  tone(freq, duration, gain, wave, slideTo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = wave || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(g).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  /** A heavy landing, throttled so a pile-up does not deafen the player. */
  thud(power) {
    const now = performance.now();
    if (now - this.lastThud < 70) return;
    this.lastThud = now;
    this.noiseBurst(0.12, 320 + power * 300, 0.25 + power * 0.5);
    this.tone(90 + power * 60, 0.1, 0.2 + power * 0.3, 'sine', 50);
  }

  /** A wooden link snapping. */
  crack() {
    this.noiseBurst(0.07, 2400, 0.5, 'bandpass');
    this.noiseBurst(0.05, 900, 0.3);
  }

  /** A bomb going off: deep boom plus a bright pop. */
  boom() {
    this.noiseBurst(0.5, 220, 0.9);
    this.tone(70, 0.5, 0.6, 'sine', 28);
    this.noiseBurst(0.15, 3000, 0.4, 'highpass');
  }

  /** A UI click when a tool is picked. */
  click() {
    this.tone(660, 0.06, 0.18, 'triangle', 880);
  }

  /** A short happy arpeggio when a challenge is won. */
  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, 0.25, 'triangle'), i * 110);
    });
  }

  /** Drain world events into sounds, once per frame. */
  playEvents(events) {
    if (!this.ctx || this.muted) return;
    for (const e of events) {
      if (e.kind === 'thud') this.thud(e.power || 0.5);
      else if (e.kind === 'crack') this.crack();
      else if (e.kind === 'pop') this.boom();
    }
  }
}
