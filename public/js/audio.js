// Tiny procedural soundtrack + SFX with WebAudio (no audio files needed).
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = (() => { try { return localStorage.getItem('sp_muted') === '1'; } catch { return false; } })();
    this.playing = false;
    this.overdrive = false;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.music = this.ctx.createGain();
    this.music.gain.value = 0.35;
    this.music.connect(this.master);
    const len = this.ctx.sampleRate * 0.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    try { localStorage.setItem('sp_muted', this.muted ? '1' : '0'); } catch {}
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'square', vol = 0.15, when = 0, dest) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  hiss(dur, vol = 0.2, freq = 1200, when = 0, dest) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.master);
    s.start(t); s.stop(t + dur);
  }

  // Bouncy felt-band groove. Final minute doubles the energy.
  startMusic() {
    this.ensure();
    if (!this.ctx || this.playing) return;
    this.playing = true; this.step = 0; this.overdrive = false;
    const bass = [0, 0, 7, 5, 3, 3, 5, 7];
    const lead = [12, 15, 19, 15, 17, 15, 12, 10];
    const root = 110;
    const tick = () => {
      if (!this.playing) return;
      const bpm = this.overdrive ? 168 : 128;
      const sixteenth = 60 / bpm / 4;
      const i = this.step++;
      const bar = Math.floor(i / 16);
      const beat = i % 16;
      const f = n => root * Math.pow(2, n / 12);
      if (beat % 4 === 0) this.tone(55, 0.18, 'sine', 0.5, 0, this.music);          // kick
      if (beat % 8 === 4) this.hiss(0.12, 0.25, 1800, 0, this.music);               // snare
      if (this.overdrive || beat % 2 === 0) this.hiss(0.03, 0.06, 8000, 0, this.music); // hats
      if (beat % 2 === 0) this.tone(f(bass[(beat / 2 + bar) % 8]) / 2, sixteenth * 1.8, 'triangle', 0.22, 0, this.music);
      if (this.overdrive ? beat % 2 === 1 : beat % 4 === 2) this.tone(f(lead[(beat + bar * 3) % 8]), sixteenth * 1.5, 'square', 0.05, 0, this.music);
      this.timer = setTimeout(tick, sixteenth * 1000);
    };
    tick();
  }

  stopMusic() { this.playing = false; clearTimeout(this.timer); }

  fire(kind) {
    if (kind === 'roller') return;
    this.hiss(0.06, 0.07, kind === 'geyser' ? 500 : 2400);
  }
  splat() { this.hiss(0.25, 0.35, 700); this.tone(180, 0.2, 'sine', 0.25); }
  boom() { this.hiss(0.35, 0.3, 400); this.tone(90, 0.3, 'sine', 0.3); }
  special() { [0, 4, 7, 12].forEach((n, i) => this.tone(330 * Math.pow(2, n / 12), 0.15, 'square', 0.08, i * 0.06)); }
  whistle() { this.tone(1200, 0.5, 'sine', 0.2); this.tone(1500, 0.5, 'sine', 0.15, 0.1); }
  fanfare(win) {
    const seq = win ? [0, 4, 7, 12, 16] : [7, 5, 3, 0];
    seq.forEach((n, i) => this.tone(262 * Math.pow(2, n / 12), 0.3, 'triangle', 0.2, i * 0.14));
  }
  blip() { this.tone(880, 0.06, 'square', 0.05); }
}
