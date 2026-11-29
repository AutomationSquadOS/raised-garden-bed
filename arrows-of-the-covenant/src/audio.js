// All sound is synthesized with the Web Audio API: no files, works offline.
// iOS Safari only allows audio after a user gesture, so call unlock() from a tap/click.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.7;
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // silent blip: required to fully wake iOS audio
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.master); s.start(0);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    return this.muted;
  }
  get ok() { return this.ctx && this.ctx.state === 'running'; }

  // ---------- primitives ----------
  tone({ f = 440, f2 = null, dur = 0.2, type = 'sine', vol = 0.3, at = 0, attack = 0.005 }) {
    if (!this.ok) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
    return { o, g };
  }
  noise({ dur = 0.2, vol = 0.3, type = 'bandpass', f = 1000, f2 = null, q = 1, at = 0, attack = 0.005 }) {
    if (!this.ok) return;
    const t = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
    return { src, g };
  }

  // ---------- game sounds ----------
  /** Bow creak while drawing. Returns a stop() function. */
  drawStart(chargeTime = 0.85) {
    if (!this.ok) return () => {};
    const n = this.noise({ dur: chargeTime + 0.2, vol: 0.06, type: 'bandpass', f: 500, f2: 1400, q: 6, attack: 0.05 });
    const t = this.tone({ f: 70, f2: 120, dur: chargeTime + 0.2, type: 'triangle', vol: 0.05, attack: 0.05 });
    return () => {
      const now = this.ctx.currentTime;
      for (const x of [n, t]) if (x) { x.g.gain.cancelScheduledValues(now); x.g.gain.setTargetAtTime(0.0001, now, 0.02); }
    };
  }
  release(charge = 1) {
    this.tone({ f: 200 + 160 * charge, f2: 80, dur: 0.22, type: 'triangle', vol: 0.35 });
    this.tone({ f: 600 + 200 * charge, f2: 300, dur: 0.08, type: 'square', vol: 0.05 });
    this.noise({ dur: 0.18, vol: 0.12 + 0.1 * charge, type: 'highpass', f: 1800, f2: 4000 });
  }
  slingSpin(speed = 1) { this.noise({ dur: 0.12, vol: 0.05 + 0.08 * speed, type: 'bandpass', f: 350 + 500 * speed, f2: 900 + 600 * speed, q: 2 }); }
  slingRelease(charge = 1) {
    this.noise({ dur: 0.25, vol: 0.25, type: 'bandpass', f: 800, f2: 2500, q: 1.5 });
    this.tone({ f: 500, f2: 200, dur: 0.1, type: 'triangle', vol: 0.15 * (0.5 + charge) });
  }
  thunk() {
    this.tone({ f: 170, f2: 55, dur: 0.14, type: 'sine', vol: 0.5 });
    this.noise({ dur: 0.07, vol: 0.25, type: 'lowpass', f: 900 });
  }
  hay() { this.noise({ dur: 0.12, vol: 0.25, type: 'bandpass', f: 1500, q: 0.7 }); this.tone({ f: 120, f2: 70, dur: 0.1, vol: 0.2 }); }
  ground() { this.noise({ dur: 0.12, vol: 0.18, type: 'lowpass', f: 500, f2: 200 }); }
  clack() {
    this.tone({ f: 900, f2: 500, dur: 0.05, type: 'square', vol: 0.08 });
    this.noise({ dur: 0.08, vol: 0.2, type: 'bandpass', f: 2500, q: 2 });
  }
  shatter() {
    this.noise({ dur: 0.35, vol: 0.35, type: 'highpass', f: 2500, f2: 6000 });
    for (let i = 0; i < 4; i++) this.tone({ f: 1800 + Math.random() * 2000, dur: 0.12, type: 'triangle', vol: 0.06, at: i * 0.03 });
  }
  bullseye() {
    this.tone({ f: 880, dur: 0.15, type: 'triangle', vol: 0.25 });
    this.tone({ f: 1320, dur: 0.35, type: 'triangle', vol: 0.25, at: 0.08 });
    this.tone({ f: 1760, dur: 0.4, type: 'sine', vol: 0.12, at: 0.16 });
  }
  ding() { this.tone({ f: 660, dur: 0.2, type: 'triangle', vol: 0.2 }); this.tone({ f: 990, dur: 0.25, type: 'sine', vol: 0.12, at: 0.05 }); }
  signal() { [523, 659, 784, 1047].forEach((f, i) => this.tone({ f, dur: 0.3, type: 'triangle', vol: 0.2, at: i * 0.09 })); }
  goal() { [392, 523, 659].forEach((f, i) => this.tone({ f, dur: 0.25, type: 'triangle', vol: 0.18, at: i * 0.07 })); }
  fanfare() {
    [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.4], [784, 0.56], [1047, 0.7]].forEach(([f, at]) =>
      this.tone({ f, dur: 0.35, type: 'triangle', vol: 0.22, at }));
  }
  ui() { this.tone({ f: 700, f2: 900, dur: 0.06, type: 'triangle', vol: 0.12 }); }
  step() { this.noise({ dur: 0.06, vol: 0.04, type: 'lowpass', f: 700 }); }
}
