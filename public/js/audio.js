// Procedural soundtrack + SFX with WebAudio (no audio files to download).
// Every stage has its own original track in a different genre that's big with
// 9-18 year olds right now. The final minute kicks each track into overdrive.
const N = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const midi = s => { if (!s || s === '-') return null; const m = /^([A-G]#?)(\d)$/.exec(s); return m ? 12 * (Number(m[2]) + 1) + N[m[1]] : null; };
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
const seq = str => str.trim().split(/\s+/).map(midi);
const pat = str => [...str.replace(/\s/g, '')].map(c => c !== '.');

// Each style: bpm, swing, drum patterns (16 steps), bass line (16 steps, per bar list),
// chord stabs, lead melody (32 steps = 2 bars, looped), instrument choices.
const STYLES = {
  // Pop-punk: fast, driving, power chords.
  homeroom: {
    name: 'Pop-Punk', bpm: 172, kick: 'x...x.x.x...x.x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    bass: [seq('E2 E2 E2 E2 E2 E2 E2 E2 C2 C2 C2 C2 C2 C2 C2 C2'), seq('G2 G2 G2 G2 G2 G2 G2 G2 D2 D2 D2 D2 D2 D2 D2 D2')], bassWave: 'sawtooth',
    chords: [[52, 59, 64], [48, 55, 60], [55, 62, 67], [50, 57, 62]], chordWave: 'sawtooth', chordEvery: 8,
    lead: seq('B4 - B4 - G4 - E4 - B4 - B4 - C5 - B4 - A4 - A4 - G4 - E4 - G4 - A4 - B4 - - -'), leadWave: 'square',
  },
  // Jersey club: bouncy triplet kicks, chopped "vocal" blips.
  strikezone: {
    name: 'Jersey Club', bpm: 140, kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: '..x...x...x...x.', clap: true,
    bass: [seq('A1 - - A1 - - A1 - C2 - - C2 - - C2 -'), seq('F1 - - F1 - - F1 - G1 - - G1 - - G1 -')], bassWave: 'sine', bassGlide: true,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], chordWave: 'triangle', chordEvery: 16,
    lead: seq('A5 A5 - C6 - A5 - - E5 E5 - G5 - E5 - - A5 - A5 C6 - D6 - C6 A5 - - - G5 - E5 -'), leadWave: 'square', chop: true,
  },
  // Nu-disco: four-on-the-floor, open hats on the off-beat, octave bass.
  rollerrink: {
    name: 'Nu-Disco', bpm: 118, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', openHat: true,
    bass: [seq('D2 D3 D2 D3 D2 D3 D2 D3 B1 B2 B1 B2 B1 B2 B1 B2'), seq('G1 G2 G1 G2 G1 G2 G1 G2 A1 A2 A1 A2 A1 A2 A1 A2')], bassWave: 'square',
    chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], chordWave: 'sawtooth', chordEvery: 4, stabs: true,
    lead: seq('F#5 - A5 - D6 - A5 - F#5 - E5 - D5 - - - B4 - D5 - F#5 - E5 - D5 - B4 - A4 - - -'), leadWave: 'triangle',
  },
  // Glossy K-pop style dance-pop: punchy, bright chords, catchy hook.
  foodcourt: {
    name: 'Dance-Pop', bpm: 124, kick: 'x...x...x...x..x', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', clap: true,
    bass: [seq('C2 - C2 C3 - C2 - C2 A1 - A1 A2 - A1 - A1'), seq('F1 - F1 F2 - F1 - F1 G1 - G1 G2 - G1 - G1')], bassWave: 'sawtooth',
    chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], chordWave: 'square', chordEvery: 2, stabs: true,
    lead: seq('E5 E5 G5 - E5 - C5 - D5 D5 E5 - D5 - - - E5 E5 G5 - A5 - G5 - E5 - D5 - C5 - - -'), leadWave: 'square',
  },
  // Bedroom-pop / lo-fi: lazy swing, soft keys, vinyl crackle.
  gamingden: {
    name: 'Lo-Fi Bedroom Pop', bpm: 84, swing: 0.18, kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', soft: true, crackle: true,
    bass: [seq('F2 - - - - - F2 - E2 - - - - - E2 -'), seq('D2 - - - - - D2 - C#2 - - - - - A1 -')], bassWave: 'sine',
    chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [61, 64, 69, 71]], chordWave: 'sine', chordEvery: 16, pad: true,
    lead: seq('A5 - - C6 - - A5 - G5 - - - E5 - - - F5 - - A5 - - G5 - E5 - - - D5 - - -'), leadWave: 'triangle',
  },
  // Hyperpop / chiptune: fast, sparkly arps, glitchy hats, sliding 808.
  arcade: {
    name: 'Hyperpop', bpm: 160, kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'xxxx.xxxxx.xxx.x', glitch: true,
    bass: [seq('D2 - - - - - - - F2 - - - A1 - - -'), seq('A#1 - - - - - - - C2 - - - A1 - - -')], bassWave: 'sine', bassGlide: true,
    chords: [[62, 65, 69], [65, 69, 72], [58, 62, 65], [60, 64, 67]], chordWave: 'square', chordEvery: 1, arp: true,
    lead: seq('D6 F6 A6 F6 D6 F6 A6 D7 C6 E6 G6 E6 C6 E6 G6 C7 A#5 D6 F6 D6 A#5 D6 F6 A#6 A5 C#6 E6 A6 E6 C#6 A5 -'), leadWave: 'square',
  },
  // Christmas: an original upbeat arrangement of "Jingle Bells" (public domain) with sleigh bells.
  workshop: {
    name: 'Jingle Bells (holiday mix)', bpm: 150, kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', sleigh: true,
    bass: [seq('C2 - G2 - C2 - G2 - C2 - G2 - C2 - G2 -'), seq('F2 - C3 - F2 - C3 - G2 - D3 - G2 - B2 -')], bassWave: 'triangle',
    chords: [[60, 64, 67], [60, 64, 67], [65, 69, 72], [67, 71, 74]], chordWave: 'triangle', chordEvery: 4,
    lead: seq('E5 - E5 - E5 - - - E5 - E5 - E5 - - - E5 - G5 - C5 - D5 - E5 - - - - - - -'), lead2: seq('F5 - F5 - F5 - F5 - F5 - E5 - E5 - E5 E5 E5 - D5 - D5 - E5 - D5 - - - G5 - - -'), leadWave: 'square',
  },
  // New Year's: festival EDM with a big build every 4 bars.
  countdown: {
    name: 'Festival EDM', bpm: 128, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', openHat: true, riser: true,
    bass: [seq('A1 A1 A2 A1 A1 A2 A1 A2 F1 F1 F2 F1 F1 F2 F1 F2'), seq('C2 C2 C3 C2 C2 C3 C2 C3 G1 G1 G2 G1 G1 G2 G1 G2')], bassWave: 'sawtooth',
    chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], chordWave: 'sawtooth', chordEvery: 2, stabs: true,
    lead: seq('E6 - E6 - D6 - C6 - D6 - - - A5 - - - C6 - C6 - B5 - G5 - B5 - - - E5 - - -'), leadWave: 'sawtooth',
  },
};
STYLES.default = STYLES.homeroom;
export const MUSIC_STYLES = Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.name]));

export class Audio {
  constructor() {
    this.ctx = null;
    const ls = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : Number(v); } catch { return d; } };
    this.musicVol = ls('sp_music', 0.6);
    this.sfxVol = ls('sp_sfx', 0.8);
    this.playing = false;
    this.overdriveOn = false;
    this.beatN = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
    this.music = this.ctx.createGain(); this.music.gain.value = this.musicVol * 0.45; this.music.connect(this.master);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    const len = this.ctx.sampleRate * 0.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolumes(music, sfx) {
    this.musicVol = music; this.sfxVol = sfx;
    try { localStorage.setItem('sp_music', music); localStorage.setItem('sp_sfx', sfx); } catch {}
    if (this.music) this.music.gain.value = music * 0.45;
    if (this.sfx) this.sfx.gain.value = sfx;
  }

  tone(freq, dur, type = 'square', vol = 0.15, when = 0, dest, glideTo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  hiss(dur, vol = 0.2, freq = 1200, when = 0, dest, type = 'bandpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx);
    s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.02);
  }

  kick(when, soft) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(soft ? 0.35 : 0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.3);
  }

  /** Start the stage's track. */
  startMusic(stageId = 'default') {
    this.ensure();
    if (!this.ctx) return;
    this.stopMusic();
    const st = STYLES[stageId] || STYLES.default;
    this.style = st;
    this.playing = true; this.beatN = 0; this.overdriveOn = false;
    const P = { kick: pat(st.kick), snare: pat(st.snare), hat: pat(st.hat) };
    let next = this.ctx.currentTime + 0.05;
    const schedule = () => {
      if (!this.playing) return;
      // Look-ahead scheduler: queue notes ~120 ms ahead for rock-solid timing.
      while (next < this.ctx.currentTime + 0.12) {
        const bpm = st.bpm * (this.overdriveOn ? 1.12 : 1);
        const six = 60 / bpm / 4;
        const i = this.beatN++;
        const beat = i % 16, bar = Math.floor(i / 16);
        const swing = st.swing && beat % 2 === 1 ? six * st.swing : 0;
        const when = next - this.ctx.currentTime + swing;
        const od = this.overdriveOn;
        if (P.kick[beat]) this.kick(when, st.soft);
        if (P.snare[beat]) { this.hiss(st.soft ? 0.1 : 0.15, st.soft ? 0.12 : 0.28, 1800, when, this.music); if (st.clap) this.hiss(0.08, 0.2, 1200, when + 0.01, this.music); }
        if (P.hat[beat] || (od && beat % 2 === 1)) this.hiss(0.035, st.soft ? 0.03 : 0.06, 8000, when, this.music, 'highpass');
        if (st.openHat && beat % 4 === 2) this.hiss(0.16, 0.05, 7000, when, this.music, 'highpass');
        if (st.sleigh && beat % 2 === 0) for (let j = 0; j < 3; j++) this.tone(5200 + j * 600, 0.05, 'sine', 0.02, when + j * 0.015, this.music);
        if (st.glitch && Math.random() < 0.08) this.hiss(0.02, 0.08, 3000 + Math.random() * 6000, when, this.music);
        if (st.crackle && Math.random() < 0.5) this.hiss(0.01, 0.015, 3000, when + Math.random() * six, this.music);
        if (st.riser && bar % 4 === 3) this.hiss(six * 1.2, 0.01 + beat * 0.004, 400 + beat * 300, when, this.music);
        // Bass.
        const bl = st.bass[bar % st.bass.length][beat];
        if (bl) this.tone(hz(bl), six * (st.bassGlide ? 3.5 : 1.8), st.bassWave, st.soft ? 0.14 : 0.18, when, this.music, st.bassGlide && beat % 8 === 0 ? hz(bl - 5) : null);
        // Chords.
        const ch = st.chords[bar % st.chords.length];
        if (st.arp) { const n = ch[i % ch.length] + 12; this.tone(hz(n), six * 0.9, st.chordWave, 0.03, when, this.music); }
        else if (beat % st.chordEvery === 0) for (const n of ch) this.tone(hz(n), st.pad ? six * 15 : st.stabs ? six * 0.9 : six * st.chordEvery * 0.9, st.chordWave, st.pad ? 0.025 : 0.02, when, this.music);
        // Lead melody (2-bar loop; Jingle Bells alternates two phrases).
        const melody = st.lead2 && bar % 4 >= 2 ? st.lead2 : st.lead;
        const ln = melody[i % melody.length];
        if (ln && (od || bar % 2 === 0 || st.lead2 || st.chop)) this.tone(hz(ln), six * (st.chop ? 0.6 : 1.6), st.leadWave, od ? 0.055 : 0.04, when, this.music);
        next += six;
      }
      this.timer = setTimeout(schedule, 25);
    };
    schedule();
  }

  overdrive(on) { this.overdriveOn = on; }
  stopMusic() { this.playing = false; clearTimeout(this.timer); }

  // ---- Sound design helpers: wet, squishy, bubbly textures (cartoon, not action movie).
  /** A wet "squelch": noise through a resonant filter that sweeps from f0 to f1. */
  squelch(when, dur, vol, f0, f1, q = 6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
  }
  /** A little bubble pop (rising sine blip). */
  pop(when, base = 700, vol = 0.03) { this.tone(base, 0.05, 'sine', vol, when, null, base * 1.8); }

  fire(kind) {      // tiny squirt
    if (kind === 'blob') { this.squelch(0, 0.14, 0.09, 900, 250, 4); this.tone(260, 0.1, 'sine', 0.04, 0, null, 160); }
    else this.squelch(0, 0.06, 0.05, 2600, 1200, 5);
  }
  splat() {         // wet squelch -> bubbly pops -> sparkle tail
    this.squelch(0, 0.22, 0.16, 1800, 260, 5);
    this.tone(480, 0.18, 'sine', 0.08, 0, null, 140);
    for (let i = 0; i < 4; i++) this.pop(0.08 + i * 0.045, 600 + Math.random() * 600, 0.03);
    for (let i = 0; i < 3; i++) this.tone(1568 + i * 330, 0.08, 'sine', 0.02, 0.22 + i * 0.04);
  }
  boom() {          // gloopy paint burst
    this.squelch(0, 0.3, 0.14, 1200, 160, 3);
    this.tone(220, 0.25, 'sine', 0.09, 0, null, 80);
    for (let i = 0; i < 5; i++) this.pop(0.1 + i * 0.04, 500 + Math.random() * 700, 0.025);
  }
  special() {
    [0, 4, 7, 12].forEach((n, i) => this.tone(523 * Math.pow(2, n / 12), 0.18, 'triangle', 0.06, i * 0.06));
    this.squelch(0.05, 0.4, 0.05, 400, 3000, 3);
  }
  whistle() { this.tone(988, 0.35, 'sine', 0.08); this.tone(1319, 0.45, 'sine', 0.07, 0.15); }
  fanfare(win) {
    this.ensure();
    const s = win ? [0, 4, 7, 12, 16] : [7, 5, 3, 0];
    s.forEach((n, i) => { this.tone(523 * Math.pow(2, n / 12), 0.32, 'triangle', 0.08, i * 0.12); this.tone(1046 * Math.pow(2, n / 12), 0.2, 'sine', 0.025, i * 0.12); });
  }
  blip() { this.tone(784, 0.08, 'sine', 0.06); }
  click() { this.ensure(); this.tone(880, 0.04, 'sine', 0.04, 0, null, 1100); }

  // ---- Movement & feedback
  dive() {          // "blorp" into your paint, bubbles rising after
    this.squelch(0, 0.2, 0.1, 1400, 300, 6);
    this.tone(520, 0.2, 'sine', 0.08, 0, null, 150);
    for (let i = 0; i < 4; i++) this.pop(0.08 + i * 0.05, 500 + i * 160, 0.025);
  }
  surface() {       // "plip!" with a little splash spray
    this.tone(260, 0.12, 'sine', 0.08, 0, null, 780);
    this.squelch(0.02, 0.12, 0.04, 2400, 4200, 2);
    this.pop(0.1, 1046, 0.025);
  }
  jump() { this.tone(330, 0.16, 'triangle', 0.07, 0, null, 880); this.pop(0.05, 1200, 0.02); }   // springy "boing"
  bubble() { this.pop(0, 650 + Math.random() * 500, 0.016); }
  dash() {          // swoosh + springy boing + tiny sparkle
    this.squelch(0, 0.28, 0.06, 500, 2600, 1.5);
    this.tone(220, 0.24, 'triangle', 0.07, 0, null, 700);
    this.tone(1760, 0.08, 'sine', 0.02, 0.16);
  }
  step(enemy) { enemy ? this.tone(300, 0.05, 'sine', 0.025, 0, null, 220) : this.tone(420, 0.04, 'sine', 0.018, 0, null, 300); }
  hit() { this.tone(1175, 0.06, 'sine', 0.05, 0, null, 1568); this.squelch(0, 0.05, 0.03, 2000, 900, 6); }   // "plink-splt"
  ouch() { this.tone(440, 0.1, 'triangle', 0.05, 0, null, 330); }               // gentle "boop"
  squeak() { this.tone(1200, 0.05, 'sine', 0.025, 0, null, 1700); }
  chime() { [0, 7, 12, 19].forEach((n, i) => this.tone(784 * Math.pow(2, n / 12), 0.22, 'sine', 0.045, i * 0.07)); }
  ding() { this.tone(1568, 0.25, 'sine', 0.035); }
  lowInk() { this.tone(523, 0.08, 'triangle', 0.035); this.tone(440, 0.1, 'triangle', 0.035, 0.12); }
  sparkle() { for (let i = 0; i < 6; i++) this.tone(1319 + i * 196, 0.1, 'sine', 0.03, i * 0.045); }
  respawn() { this.tone(392, 0.25, 'triangle', 0.06, 0, null, 784); }

  /** Cartoony gibberish "ha-HA!" in each character's own voice pitch. */
  voice(char) {
    const pitch = { kai: 1.6, rook: 1.1, nova: 1.0, juno: 0.6, zuri: 1.3, dex: 1.2, sage: 0.75, atlas: 0.55, luna: 1.8, mika: 0.5, finn: 0.9, cole: 0.8, jax: 0.65 }[char] || 1;
    const syll = [[0, 0.09], [0.11, 0.14]];
    for (const [t, d] of syll) {
      const f = 240 * pitch * (t ? 1.35 : 1);
      this.tone(f, d, 'triangle', 0.06, t, null, f * 0.85);
      this.tone(f * 2, d, 'sine', 0.02, t);        // a little brightness
    }
  }
}
