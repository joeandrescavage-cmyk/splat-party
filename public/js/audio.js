// Procedural soundtrack + SFX with WebAudio (no audio files to download).
// Every stage has its own original track in its own genre (pop-punk, disco, ATL trap,
// 8-bit, arcade symphony...). The final minute kicks each track into overdrive.
const N = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const midi = s => { if (!s || s === '-') return null; const m = /^([A-G]#?)(\d)$/.exec(s); return m ? 12 * (Number(m[2]) + 1) + N[m[1]] : null; };
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
const seq = str => str.trim().split(/\s+/).map(midi);
const pat = str => [...str.replace(/\s/g, '')].map(c => c !== '.');

// Each style: bpm, drum patterns (16 steps per bar), bass (one 16-step line per bar),
// chords (one per bar), lead melody (any length, looped), plus instrument flags:
//   guitar: 16-step strum pattern through distortion ('x' ring, 'm' palm-mute)
//   bass808, hatRoll, brass, chicka, strings, chip (8-bit drums), bell, fx: 'arcade'
const STYLES = {
  // Christmas: the same "Jingle Bells" arrangement (public domain), now on soft bells and
  // warm pads with a harmony line instead of beepy square waves.
  workshop: {
    name: 'Jingle Bells (music-box mix)', gain: 1.8, bpm: 138, kick: 'x.......x.......', snare: '....x.......x...', hat: '................', sleigh: true, soft: true,
    bass: [seq('C2 - - - G2 - - - C2 - - - G2 - - -'), seq('C2 - - - G2 - - - C2 - - - G2 - - -'), seq('F2 - - - C3 - - - C2 - - - G2 - - -'), seq('D2 - - - A2 - - - G2 - - - B2 - - -')], bassWave: 'sine', bassVol: 0.2,
    chords: [[60, 64, 67], [60, 64, 67], [65, 69, 72], [62, 67, 71]], chordWave: 'sine', chordEvery: 16, pad: true,
    lead: seq('E5 - E5 - E5 - - - E5 - E5 - E5 - - -  E5 - G5 - C5 - D5 - E5 - - - - - - -  F5 - F5 - F5 - F5 - F5 - E5 - E5 - E5 E5  E5 - D5 - D5 - E5 - D5 - - - G5 - - -'),
    counter: seq('C5 - C5 - C5 - - - C5 - C5 - C5 - - -  C5 - E5 - G4 - B4 - C5 - - - - - - -  A4 - A4 - A4 - A4 - A4 - G4 - G4 - G4 G4  G4 - B4 - B4 - C5 - B4 - - - D5 - - -'),
    leadWave: 'sine', leadAlways: true, bell: true, leadVol: 0.085,
  },
  // New Year's: festival EDM with a big build every 4 bars.
  countdown: {
    name: 'Festival EDM', bpm: 128, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', openHat: true, riser: true,
    bass: [seq('A1 A1 A2 A1 A1 A2 A1 A2 F1 F1 F2 F1 F1 F2 F1 F2'), seq('C2 C2 C3 C2 C2 C3 C2 C3 G1 G1 G2 G1 G1 G2 G1 G2')], bassWave: 'sawtooth',
    chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], chordWave: 'sawtooth', chordEvery: 2, stabs: true,
    lead: seq('E6 - E6 - D6 - C6 - D6 - - - A5 - - - C6 - C6 - B5 - G5 - B5 - - - E5 - - -'), leadWave: 'sawtooth',
  },
};
// ---------------------------------------------------------------------------------------------
// Radio pop. These are written like songs, not loops: a quiet verse, a pre-chorus that builds and
// drops out for a beat, then a full chorus with the hook sung by a vocal-style synth. The kick
// "pumps" the rest of the band (sidechain), claps land on 2 and 4, and nothing bleeps.
//   chords: one per bar · bassPat: 'x' root, 'o' octave up, '5' fifth · comp: where the chords hit
//   compInst: keys | stab | guitar | marimba · leadInst: vox | bell | marimba
//   hook: the chorus melody (64 steps) · verse: the verse melody (64 steps)
const POP = {
  // Bright dance-pop for the menus.
  summer: {
    name: 'Summer on Repeat', bpm: 118, gain: 1.05, kick: 'x...x...x...x...', hat: '..x...x...x...x.', bassPat: 'x..x..x.x..x..o.',
    chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], comp: 'x..x..x...x..x..', compInst: 'keys', leadInst: 'vox',
    hook: seq('E5 - E5 G5 - E5 - D5 C5 - - - - - G4 A4  B4 - B4 D5 - B4 - A4 G4 - - - - - G4 A4  C5 - C5 E5 - C5 - A4 C5 - E5 - G5 - - -  A5 - G5 - E5 - C5 D5 - - C5 - - - - -'),
    verse: seq('E4 - - G4 - - E4 - - - D4 - C4 - - -  D4 - - G4 - - D4 - - - B3 - D4 - - -  C4 - - E4 - - A4 - - - G4 - E4 - - -  F4 - - A4 - - C5 - - - A4 - G4 - - -'),
  },
  // 80s-flavoured synth-pop: pulsing bass, plucked chords, big gated snare.
  neon: {
    name: 'Neon Crush', bpm: 116, kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', bassPat: 'x.x.x.x.x.x.x.o.', gated: true,
    chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], comp: 'x.x.x.x.x.x.x.x.', compInst: 'stab', leadInst: 'vox',
    hook: seq('A4 - C5 - E5 - - D5 - - C5 - - - - -  A4 - C5 - F5 - - E5 - - C5 - - - - -  G4 - C5 - E5 - - G5 - - E5 - - - D5 -  D5 - - - B4 - - - G4 - B4 - D5 - - -'),
    verse: seq('A3 - - - C4 - - - E4 - - D4 - - - -  A3 - - - C4 - - - F4 - - E4 - - - -  G3 - - - C4 - - - E4 - - G4 - - - -  D4 - - - B3 - - - G3 - - B3 - - - -'),
  },
  // Bubblegum pop with house piano.
  sugar: {
    name: 'Sugar High', bpm: 126, kick: 'x...x...x...x...', hat: '..x...x...x...x.', bassPat: 'x.....x.x..x..o.',
    chords: [[53, 57, 60], [50, 53, 57], [46, 50, 53], [48, 52, 55]], comp: '..x..x....x..x.x', compInst: 'keys', leadInst: 'vox', compUp: 12,
    hook: seq('A4 - C5 - C5 - A4 - C5 - D5 - C5 - - -  A4 - D5 - D5 - A4 - D5 - F5 - D5 - - -  D5 - F5 - F5 - D5 - F5 - G5 - F5 - D5 -  E5 - - - G5 - - - E5 - D5 - C5 - - -'),
    verse: seq('F4 - - - A4 - - C5 - - A4 - - - - -  F4 - - - A4 - - D5 - - A4 - - - - -  D4 - - - F4 - - A#4 - - F4 - - - - -  E4 - - - G4 - - C5 - - G4 - E4 - - -'),
  },
  // Slow-jam R&B pop: electric piano, finger snaps, deep bass, a bell hook.
  slowjam: {
    name: 'Skate Night Slow Jam', bpm: 92, gain: 1.9, swing: 0.16, kick: 'x......x..x.....', hat: 'x.x.x.x.x.x.x.x.', bassPat: 'x......x..x.....', sub: true,
    chords: [[60, 63, 67, 70], [56, 60, 63, 67], [63, 67, 70, 74], [58, 62, 65, 68]], comp: 'x.....x.........', compInst: 'keys', leadInst: 'bell',
    hook: seq('G5 - - D#5 - - C5 - - - D#5 - G5 - - -  G#5 - - D#5 - - C5 - - - D#5 - C5 - - -  A#5 - - G5 - - D#5 - - - G5 - A#5 - - -  A#5 - - F5 - - D5 - F5 - - - D5 - - -'),
    verse: seq('C4 - - - D#4 - - - G4 - - - D#4 - - -  C4 - - - D#4 - - - G#4 - - - D#4 - - -  D#4 - - - G4 - - - A#4 - - - G4 - - -  D4 - - - F4 - - - A#4 - - - F4 - - -'),
  },
  // Pop-rock: strummed guitars and a driving beat, with the hook sung over the top.
  windows: {
    name: 'Windows Down', bpm: 150, kick: 'x.....x.x.....x.', hat: 'x.x.x.x.x.x.x.x.', bassPat: 'x.x.x.x.x.x.x.x.', rock: true,
    chords: [[50, 54, 57], [45, 49, 52], [47, 50, 54], [43, 47, 50]], comp: 'x.x.x.xxx.x.x.xx', compInst: 'guitar', leadInst: 'vox',
    hook: seq('F#5 - F#5 - A5 - F#5 - E5 - D5 - - - - -  E5 - E5 - A5 - E5 - C#5 - A4 - - - - -  D5 - D5 - F#5 - D5 - B4 - D5 - F#5 - - -  G5 - - - F#5 - - - E5 - D5 - - - - -'),
    verse: seq('F#4 - - - F#4 - A4 - - - F#4 - - - - -  E4 - - - E4 - A4 - - - E4 - - - - -  D4 - - - D4 - F#4 - - - B4 - - - - -  B4 - - - A4 - - - G4 - - - D4 - - -'),
  },
  // Funk-pop: octave bass, clean rhythm guitar, strings on the chorus.
  glitter: {
    name: 'Glitter Ball', bpm: 114, kick: 'x...x...x...x...', hat: 'xxxxxxxxxxxxxxxx', bassPat: 'x.ox.oxox.ox.5o.', funk: true,
    chords: [[64, 67, 71, 74], [57, 61, 64, 67], [62, 66, 69, 73], [59, 62, 66, 69]], comp: '..x..x.x..x..x.x', compInst: 'stab', leadInst: 'vox',
    hook: seq('B5 - - B5 - A5 G5 - E5 - - - - - - -  E5 - G5 - A5 - B5 - C#6 - - A5 - - - -  A5 - - A5 - F#5 D5 - F#5 - - - - - - -  D5 - F#5 - A5 - B5 - - - A5 - F#5 - - -').map(n => n && n - 12),
    verse: seq('E4 - - - G4 - - B4 - - - - G4 - - -  E4 - - - A4 - - C#5 - - - - A4 - - -  D4 - - - F#4 - - A4 - - - - F#4 - - -  B3 - - - D4 - - F#4 - - A4 - F#4 - - -'),
  },
  // Island pop: bouncy beat and a marimba hook.
  island: {
    name: 'Island Hours', bpm: 102, gain: 1.15, kick: 'x..x..x.x..x..x.', hat: 'x.x.x.x.x.x.x.x.', bassPat: 'x..x..x.x..x..5.', rim: true,
    chords: [[55, 59, 62], [50, 54, 57], [52, 55, 59], [48, 52, 55]], comp: '..x...x...x...x.', compInst: 'marimba', leadInst: 'marimba', compUp: 12,
    hook: seq('B4 - D5 - - B4 - G4 - - A4 - B4 - - -  A4 - D5 - - A4 - F#4 - - A4 - D5 - - -  G4 - B4 - - E5 - D5 - - B4 - G4 - - -  E5 - - G5 - - E5 - D5 - C5 - - - - -').map(n => n && n + 12),
    verse: seq('G4 - - - B4 - - - D5 - - - B4 - - -  F#4 - - - A4 - - - D5 - - - A4 - - -  E4 - - - G4 - - - B4 - - - G4 - - -  E4 - - - G4 - - - C5 - - - D5 - - -'),
  },
};
for (const k of Object.keys(POP)) POP[k].pop = true;
Object.assign(STYLES, {
  menu: POP.summer, default: POP.windows,
  homeroom: POP.windows, docks: POP.windows,
  strikezone: POP.glitter, waterpark: POP.glitter,
  rollerrink: POP.slowjam, warehouse: POP.slowjam, subway: POP.slowjam,
  foodcourt: POP.sugar, mall: POP.sugar, junkyard: POP.sugar,
  gamingden: POP.neon, splatcity: POP.neon,
  arcade: POP.island, pirate: POP.island,
});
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
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume?.().catch?.(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Any tap, key press or return to the tab wakes the audio if the device put it to sleep.
    const wake = () => { if (this.ctx.state !== 'running') this.ctx.resume?.().catch?.(() => {}); };
    for (const ev of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(ev, wake, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    // Mastering: a gentle compressor glues everything together and stops loud moments from clipping.
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.18;
    this.comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain(); this.master.gain.value = 0.7; this.master.connect(this.comp);
    this.music = this.ctx.createGain(); this.music.gain.value = this.musicVol * 0.45; this.music.connect(this.master);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    // Everything but the drums goes through this, and the kick dips it: the "pump" of a pop record.
    this.duck = this.ctx.createGain();
    const band = this.ctx.createGain(); band.gain.value = 1.9; this.duck.connect(band); band.connect(this.music);
    // A short room reverb gives sound effects space and polish (no dry beeps).
    const irLen = Math.floor(this.ctx.sampleRate * 0.9), ir = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2); }
    this.verb = this.ctx.createConvolver(); this.verb.buffer = ir;
    const wet = this.ctx.createGain(); wet.gain.value = 0.3;
    this.sfx.connect(this.verb); this.verb.connect(wet); wet.connect(this.master);
    const hLen = Math.floor(this.ctx.sampleRate * 2.6), hir = this.ctx.createBuffer(2, hLen, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = hir.getChannelData(c); for (let i = 0; i < hLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / hLen, 2.4) * (i < 600 ? i / 600 : 1); }
    this.hall = this.ctx.createConvolver(); this.hall.buffer = hir;
    const hallWet = this.ctx.createGain(); hallWet.gain.value = 0.34;
    const hallTone = this.ctx.createBiquadFilter(); hallTone.type = 'lowpass'; hallTone.frequency.value = 5200;
    this.music.connect(this.hall); this.hall.connect(hallTone); hallTone.connect(hallWet); hallWet.connect(this.master);
    // Distortion bus for electric guitars.
    this.drive = this.ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 6); }
    this.drive.curve = curve;
    const tone = this.ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3200;
    const dg = this.ctx.createGain(); dg.gain.value = 0.16;
    this.drive.connect(tone); tone.connect(dg); dg.connect(this.music);
    const len = this.ctx.sampleRate * 0.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolumes(music, sfx) {
    this.musicVol = music; this.sfxVol = sfx;
    try { localStorage.setItem('sp_music', music); localStorage.setItem('sp_sfx', sfx); } catch {}
    if (this.music) this.music.gain.value = music * 0.45 * (this.style?.gain || 1);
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

  /** One filtered, layered voice: several detuned oscillators through a low-pass with its own envelope. */
  synth(freq, when, dur, vol, { waves = ['sawtooth', 'sawtooth'], detune = 9, attack = 0.02, release = 0.25, cutoff = 2400, sweep = 0, q = 0.7, vibrato = 0, dest } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + when;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q;
    f.frequency.setValueAtTime(sweep ? Math.max(200, cutoff * 0.25) : cutoff, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(cutoff, t + sweep);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
    f.connect(g); g.connect(dest || this.music);
    let lfo = null, lg = null;
    if (vibrato) { lfo = c.createOscillator(); lg = c.createGain(); lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(freq * vibrato, t + Math.min(0.25, dur * 0.6)); lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + release + 0.05); }
    waves.forEach((w, i) => {
      const o = c.createOscillator(); o.type = w; o.frequency.setValueAtTime(freq, t);
      o.detune.value = (i - (waves.length - 1) / 2) * detune;
      if (lg) lg.connect(o.frequency);
      o.connect(f); o.start(t); o.stop(t + dur + release + 0.05);
    });
  }
  /** String section: a slow, wide ensemble holding a chord. */
  strings(notes, when, dur, vol = 0.02) { for (const n of notes) this.synth(hz(n), when, dur, vol, { waves: ['sawtooth', 'sawtooth', 'sawtooth'], detune: 11, attack: 0.16, release: 0.5, cutoff: 1900 }); }
  /** Brass: a filter that opens as the note speaks. */
  brass(notes, when, dur, vol = 0.03) { for (const n of notes) this.synth(hz(n), when, dur, vol, { waves: ['sawtooth', 'square'], detune: 6, attack: 0.03, release: 0.18, cutoff: 3000, sweep: 0.09, q: 1.2 }); }
  /** Lead: warm, singing, with vibrato that comes in on held notes. */
  lead(freq, when, dur, vol) { this.synth(freq, when, dur, vol * 1.5, { waves: ['sawtooth', 'sawtooth', 'triangle'], detune: 8, attack: 0.018, release: 0.16, cutoff: 3200, sweep: 0.05, vibrato: 0.006 }); this.synth(freq / 2, when, dur, vol * 0.6, { waves: ['sine'], attack: 0.02, release: 0.14, cutoff: 1500 }); }
  /** Bass: a round filtered saw sitting on a sine sub. */
  bass(freq, when, dur, vol) { this.synth(freq, when, dur, vol, { waves: ['sawtooth'], attack: 0.008, release: 0.08, cutoff: 620, sweep: 0.03, q: 1.4 }); this.synth(freq, when, dur, vol * 0.9, { waves: ['sine'], attack: 0.008, release: 0.1, cutoff: 400 }); }
  /** Cinematic low hit: a deep drum with a long tail. */
  boom(when, vol = 0.6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.6);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 1.6);
    this.hiss(0.5, vol * 0.16, 180, when, this.music, 'lowpass');
  }
  /** Taiko-style tom. */
  taiko(when, pitch = 90, vol = 0.34) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(pitch * 1.6, t); o.frequency.exponentialRampToValueAtTime(pitch, t + 0.09);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.4);
    this.hiss(0.05, vol * 0.25, 900, when, this.music);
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
    this.music.gain.value = this.musicVol * 0.45 * (st.gain || 1);   // quieter styles get a boost so every track is about as loud
    this.playing = true; this.beatN = 0; this.overdriveOn = false;
    const P = st.pop ? {} : { kick: pat(st.kick), snare: pat(st.snare), hat: pat(st.hat) };
    const M = this.music, L = st.lead?.length, lv = st.leadVol || 0.04;
    let next = this.ctx.currentTime + 0.05;
    const schedule = () => {
      if (!this.playing) return;
      // Phones pause audio for calls, notifications and screen locks. Wake it back up, and if the
      // clock ran on without us, pick the beat up from now instead of racing to catch up.
      if (this.ctx.state !== 'running') { this.ctx.resume?.().catch?.(() => {}); this.timer = setTimeout(schedule, 200); return; }
      if (next < this.ctx.currentTime - 0.3) next = this.ctx.currentTime + 0.05;
      try {
      // Look-ahead scheduler: queue notes ~120 ms ahead for rock-solid timing.
      while (next < this.ctx.currentTime + 0.12) {
        const bpm = st.bpm * (this.overdriveOn ? 1.1 : 1);
        const six = 60 / bpm / 4;
        const i = this.beatN++;
        const beat = i % 16, bar = Math.floor(i / 16);
        const swing = st.swing && beat % 2 === 1 ? six * st.swing : 0;
        const when = next - this.ctx.currentTime + swing;
        const od = this.overdriveOn;
        if (st.pop) { this.popStep(st, i, when, six); next += six; continue; }
        // ---- Drums
        if (P.kick[beat]) this.kick(when, st.soft);
        if (P.snare[beat]) {
          { this.tone(190, 0.11, 'triangle', st.soft ? 0.05 : 0.12, when, M, 140); this.hiss(st.soft ? 0.1 : 0.15, st.soft ? 0.08 : 0.28, 1800, when, M); if (st.clap) for (let j = 0; j < 3; j++) this.hiss(0.05, 0.16, 1300, when + j * 0.011, M); }
        }
        if (P.hat[beat] || (od && beat % 2 === 1)) {
          const roll = st.hatRoll?.includes(beat) && bar % 2 === 1 ? 3 : 1;      // trap-style hat rolls
          for (let j = 0; j < roll; j++) this.hiss(0.03, (st.soft ? 0.03 : st.chip ? 0.035 : 0.055) * (beat % 4 === 0 ? 1.3 : 1), st.chip ? 9500 : 8000, when + j * six / roll, M, 'highpass');
        }
        if (st.openHat && beat % 4 === 2) this.hiss(0.16, 0.05, 7000, when, M, 'highpass');
        if (st.sleigh && beat % 2 === 0) for (let j = 0; j < 3; j++) this.tone(5200 + j * 600, 0.06, 'sine', 0.012, when + j * 0.015, M);
        if (st.riser && bar % 4 === 3) this.hiss(six * 1.2, 0.01 + beat * 0.004, 400 + beat * 300, when, M);
        if (st.timpani && beat === 0 && bar % 2 === 0) { this.tone(hz(st.bass[bar % st.bass.length][0] || 38), 0.7, 'sine', 0.22, when, M); this.hiss(0.25, 0.05, 300, when, M, 'lowpass'); }
        // ---- Bass
        const bl = st.bass[bar % st.bass.length][beat];
        if (bl) {
          if (st.bass808) { this.tone(hz(bl) * 1.5, 0.75, 'sine', 0.34, when, M, hz(bl)); this.tone(hz(bl + 12), 0.2, 'triangle', 0.05, when, M); }
          else this.bass(hz(bl), when, six * 1.5, (st.bassVol || (st.soft ? 0.14 : 0.18)) * 1.15);
        }
        const ch = st.chords[bar % st.chords.length];
        // ---- Cinematic bed: strings hold every chord; a deep hit opens each four-bar phrase,
        // taiko drums roll into the next one, and low brass swells under the last bar.
        if (beat === 0) {
          this.strings(ch.map(n => n + 12), when, six * 15.5, st.soft ? 0.012 : 0.016);
          this.strings([ch[0] - 12], when, six * 15.5, 0.02);
          if (bar % 4 === 0) this.boom(when, st.soft ? 0.3 : 0.5);
          if (bar % 4 === 3) this.brass([ch[0] - 12, ch[0] - 5], when, six * 14, 0.02);
        }
        if (bar % 4 === 3 && !st.soft && (beat === 8 || beat === 10 || beat >= 12)) this.taiko(when, beat >= 14 ? 70 : beat >= 12 ? 85 : 105, 0.2 + (beat - 8) * 0.02);
        // ---- Electric guitar: power chords through distortion ('x' rings out, 'm' is a palm-mute chug)
        const g = st.guitar?.[beat];
        if (g && g !== '.') for (const n of ch) this.tone(hz(n), g === 'x' ? six * 2.6 : six * 0.55, 'sawtooth', g === 'x' ? 0.5 : 0.36, when, this.drive);
        // ---- Disco: string stabs and "chicka" guitar scratches
        if (st.strings && st.strings[beat] === 'x') for (const n of ch) { this.tone(hz(n + 12), six * 2.2, 'sawtooth', 0.018, when, M); this.tone(hz(n + 12) * 1.006, six * 2.2, 'sawtooth', 0.014, when, M); }
        if (st.chicka && beat % 2 === 1) this.hiss(0.03, 0.05, beat % 4 === 1 ? 2200 : 3200, when, M);
        // ---- Brass stabs (trap horns)
        if (st.brass && st.brass[beat] === 'x') { this.brass(ch, when, six * 2.2, 0.03); this.brass([ch[0] - 12], when, six * 2.2, 0.03); }
        // ---- Chords: arpeggio, pad or stabs
        if (st.arp) { const n = ch[i % ch.length] + 12; this.pluck(hz(n), when, 0.05, six * 2.4); }
        else if (st.chordWave && beat % st.chordEvery === 0) for (const n of ch) this.tone(hz(n), st.pad ? six * 15 : st.stabs ? six * 0.9 : six * st.chordEvery * 0.9, st.chordWave, st.pad ? 0.03 : 0.02, when, M);
        // ---- Lead melody (+ optional harmony line)
        const ln = st.lead[i % L];
        if (ln && (st.leadAlways || od || bar % 2 === 0)) {
          if (st.bell) { this.tone(hz(ln), six * 5, 'sine', lv, when, M); this.tone(hz(ln + 12), six * 2.5, 'sine', lv * 0.35, when, M); this.tone(hz(ln + 19), six * 1.2, 'sine', lv * 0.12, when, M); }
          else { let hold = 1; while (hold < 8 && !st.lead[(i + hold) % L]) hold++; this.lead(hz(ln), when, six * Math.min(6, hold) * 0.92, od ? lv * 1.25 : lv); }
        }
        const cn = st.counter?.[i % st.counter.length];
        if (cn) this.tone(hz(cn), six * (st.bell ? 4 : 3), st.bell ? 'sine' : 'triangle', st.bell ? 0.045 : 0.035, when, M);
        // ---- Arcade sound effects, played in time like extra instruments
        if (st.fx === 'arcade') {
          const top = ch[ch.length - 1];
          if (beat === 4 && bar % 2 === 0) { this.tone(hz(top + 14), 0.07, 'square', 0.035, when, M); this.tone(hz(top + 19), 0.22, 'square', 0.035, when + 0.07, M); }                    // coin
          if (beat === 12 && bar % 4 === 1) this.tone(1800, 0.2, 'sawtooth', 0.025, when, M, 220);                                                                                    // laser
          if (beat === 8 && bar % 4 === 2) for (let j = 0; j < 6; j++) this.tone(hz(ch[j % ch.length] + 12 + 4 * Math.floor(j / ch.length)), 0.06, 'square', 0.03, when + j * 0.045, M);   // power-up
          if (beat === 0 && bar % 8 === 7) [0, 4, 7, 12, 16, 19].forEach((d, j) => this.tone(hz(ch[0] + 12 + d), 0.09, 'triangle', 0.045, when + j * six * 0.5, M));                   // 1-up
          if (beat === 14 && bar % 4 === 3) this.hiss(0.18, 0.06, 500, when, M, 'lowpass');                                                                                          // thud
          if (beat % 4 === 3 && bar % 2 === 1) this.tone(hz(top + 24), 0.03, 'square', 0.015, when, M);                                                                              // blips
        }
        next += six;
      }
      } catch (err) { next = this.ctx.currentTime + 0.1; console.warn('music hiccup', err); }   // one bad note must never end the song
      this.timer = setTimeout(schedule, 25);
    };
    schedule();
  }

  // ------------------------------------------------------------------ radio-pop band
  /** Punchy pop kick with a click on the front. With `pump`, it dips the rest of the band for a moment. */
  popKick(when, vol = 0.7, pump = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.32);
    this.hiss(0.012, vol * 0.12, 3200, when, this.music, 'highpass');
    if (pump) { const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.4, t); d.linearRampToValueAtTime(1, t + pump); }
  }
  /** Hand clap: a few quick bursts and a short tail. */
  clap(when, vol = 0.2) { for (let j = 0; j < 3; j++) this.hiss(0.04, vol, 1500, when + j * 0.012, this.music); this.hiss(0.16, vol * 0.6, 1900, when + 0.03, this.music); }
  /** Finger snap. */
  snap(when, vol = 0.12) { this.hiss(0.035, vol, 2600, when, this.music); this.tone(1900, 0.03, 'sine', vol * 0.25, when, this.music); }
  /** Piano / electric piano chord. */
  keys(notes, when, dur, vol, dest) {
    for (const n of notes) { const f = hz(n); this.tone(f, dur, 'triangle', vol, when, dest); this.tone(f * 2, dur * 0.5, 'sine', vol * 0.3, when, dest); this.tone(f * 1.004, dur * 0.8, 'sine', vol * 0.5, when, dest); }
  }
  /** Marimba note: a round, woody pluck. */
  marimba(n, when, vol, dest) { const f = hz(n); this.tone(f, 0.38, 'sine', vol, when, dest); this.tone(f * 4, 0.07, 'sine', vol * 0.3, when, dest); this.tone(f * 2, 0.16, 'triangle', vol * 0.25, when, dest); }
  /**
   * A sung-sounding lead: two saws through vowel filters ("ah" or "oh"), with a little scoop up
   * into each note and vibrato on the long ones.
   */
  vox(freq, when, dur, vol, dest, oh) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + when, g = c.createGain(), pre = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.setValueAtTime(vol, t + Math.max(0.04, dur - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.14);
    g.connect(dest);
    for (const [f, a] of oh ? [[430, 1], [820, 0.55], [2600, 0.18]] : [[760, 1], [1180, 0.65], [2800, 0.28]]) {
      const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 4.5;
      const bg = c.createGain(); bg.gain.value = a; pre.connect(b); b.connect(bg); bg.connect(g);
    }
    const end = t + dur + 0.2, lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > 0.3 ? freq * 0.008 : 0, t + Math.min(0.4, dur));
    lfo.connect(lg); lfo.start(t); lfo.stop(end);
    for (const det of [-8, 8]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = det;
      o.frequency.setValueAtTime(freq * 0.945, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.045);
      lg.connect(o.frequency); o.connect(pre); o.start(t); o.stop(end);
    }
    const body = c.createOscillator(), bg = c.createGain(); body.type = 'sine'; body.frequency.value = freq; bg.gain.value = 0.12;
    body.connect(bg); bg.connect(g); body.start(t); body.stop(end);
  }

  /** One sixteenth-note of a pop song. The form is 8 bars of verse, 8 of pre-chorus, 16 of chorus. */
  popStep(st, i, when, six) {
    const D = this.duck, M = this.music, beat = i % 16, bar = Math.floor(i / 16), od = this.overdriveOn;
    const sb = od ? 16 + bar % 16 : bar % 32;                  // the final minute stays on the chorus
    const sec = sb < 8 ? 'verse' : sb < 16 ? 'pre' : 'chorus', big = sb >= 24;
    const build = sb === 15, hush = build && beat >= 12;       // the last bar before the chorus builds, then takes a breath
    const ch = st.chords[bar % st.chords.length], root = 28 + ((ch[0] - 28) % 12 + 12) % 12;
    const up = st.compUp || 0;
    // ---- Drums
    if (build) {
      if (beat < 12 && (beat % 2 === 0 || beat >= 8)) { this.hiss(0.09, 0.07 + beat * 0.013, 1900, when, M); this.tone(200, 0.07, 'triangle', 0.04 + beat * 0.005, when, M, 150); }
      if (beat < 12) this.hiss(six * 1.3, 0.008 + beat * 0.005, 500 + beat * 420, when, M);
    } else {
      const kp = sec === 'chorus' ? st.kick : sec === 'pre' ? 'x.......x.......' : st.rock || st.sub ? 'x.........x.....' : 'x...............';
      if (kp[beat] === 'x') this.popKick(when, sec === 'chorus' ? 0.72 : 0.5, sec === 'chorus' ? six * 3.2 : six * 2);
      if (beat === 4 || beat === 12) {
        if (sec === 'verse') this.snap(when, 0.13);
        else if (st.rim && sec !== 'chorus') { this.tone(820, 0.03, 'triangle', 0.09, when, M); this.snap(when, 0.06); }
        else {
          this.clap(when, sec === 'chorus' ? 0.17 : 0.11);
          if (sec === 'chorus') { this.tone(200, 0.1, 'triangle', 0.1, when, M, 150); this.hiss(st.gated ? 0.26 : 0.14, st.gated ? 0.2 : 0.16, st.gated ? 1400 : 2100, when, M); }
        }
      }
      if (sec !== 'verse' || st.sub) {
        const sixteenths = big && !st.sub, on = sixteenths ? true : st.hat[beat] === 'x';
        if (on) this.hiss(0.028, (sec === 'chorus' ? 0.05 : 0.03) * (beat % 4 === 0 ? 1.25 : beat % 2 ? 0.6 : 1), 8600, when, M, 'highpass');
        if (sec === 'chorus' && beat % 4 === 2 && !st.sub && !st.rock) this.hiss(0.14, 0.04, 7200, when, M, 'highpass');
        if (st.sub && big && (beat === 14 || beat === 15) && bar % 2) for (let j = 1; j < 3; j++) this.hiss(0.02, 0.03, 8600, when + j * six / 3, M, 'highpass');
      }
      if (st.funk && sec !== 'verse' && beat % 2 === 1) this.hiss(0.025, 0.035, beat % 4 === 1 ? 2300 : 3100, when, D);
    }
    if (sb === 16 && beat === 0 || od && bar % 8 === 0 && beat === 0) this.hiss(1.4, 0.07, 6500, when, M, 'highpass');   // crash into the chorus
    if (hush) return;
    // ---- Bass
    const bp = sec === 'verse' ? (beat === 0 ? 'x' : beat === 10 ? 'x' : '.') : build ? (beat % 2 ? '.' : 'x') : st.bassPat[beat];
    if (bp !== '.' && !(sec === 'verse' && sb < 4 && !st.sub && !st.rock && beat)) {
      const n = root + (bp === 'o' ? 12 : bp === '5' ? 7 : 0), len = sec === 'verse' ? six * 7 : six * 1.6, v = sec === 'chorus' ? 0.2 : 0.15;
      if (st.sub) { this.tone(hz(n + 12) * 1.4, sec === 'verse' ? 0.9 : 0.6, 'sine', v * 1.6, when, D, hz(n + 12)); this.tone(hz(n + 24), 0.18, 'triangle', 0.04, when, D); }
      else { this.synth(hz(n + 12), when, len, v, { waves: ['sawtooth'], attack: 0.006, release: 0.08, cutoff: sec === 'chorus' ? 760 : 480, sweep: 0.03, q: 1.3, dest: D }); this.synth(hz(n), when, len, v * 0.9, { waves: ['sine'], attack: 0.006, release: 0.1, cutoff: 500, dest: D }); }
    }
    // ---- Chords
    if (beat === 0 && sec !== 'verse') for (const n of ch) this.synth(hz(n + 12), when, six * 15.5, sec === 'chorus' ? 0.013 : 0.009 + (sb - 8) * 0.0006, { waves: ['sawtooth', 'sawtooth', 'sawtooth'], detune: 12, attack: 0.2, release: 0.5, cutoff: sec === 'chorus' ? 2400 : 900 + (sb - 8) * 180, dest: D });
    if (sec === 'verse') {
      if (beat === 0 || beat === 6 || (beat === 10 && sb >= 4)) {
        if (st.compInst === 'marimba') ch.forEach((n, j) => this.marimba(n + 12, when + j * 0.02, 0.05, D));
        else if (st.compInst === 'guitar') for (const n of ch) this.tone(hz(n), six * 0.5, 'sawtooth', 0.3, when, this.drive);
        else this.keys(ch, when, six * (beat === 0 ? 6 : 4), 0.045, D);
      }
    } else {
      const hit = sec === 'pre' ? (st.rock ? beat % 2 === 0 : beat === 0 || beat === 6 || beat === 12) : st.comp[beat] === 'x';
      if (hit) {
        if (st.compInst === 'keys') this.keys(ch.map(n => n + up), when, six * (st.sub ? 7 : 2.4), sec === 'chorus' ? 0.05 : 0.04, D);
        else if (st.compInst === 'stab') this.stab(ch.map(n => hz(n + (st.funk ? 12 : 0))), when, six * (st.funk ? 1.1 : 1.7), sec === 'chorus' ? 0.03 : 0.02, sec === 'chorus' ? 3400 : 1500 + (sb - 8) * 200, D);
        else if (st.compInst === 'marimba') ch.forEach((n, j) => this.marimba(n + up, when + j * 0.012, 0.055, D));
        else if (st.compInst === 'guitar') { const ring = sec === 'chorus' && (beat === 0 || beat === 8 || st.comp[(beat + 1) % 16] === 'x'); for (const n of ch) this.tone(hz(n), ring ? six * 2.4 : six * 0.5, 'sawtooth', sec === 'chorus' ? 0.42 : 0.3, when, this.drive); }
      }
    }
    if (st.funk && sec === 'chorus' && big && beat === 0) for (const n of ch) this.synth(hz(n + 24), when, six * 14, 0.008, { waves: ['sawtooth', 'sawtooth'], detune: 10, attack: 0.1, release: 0.4, cutoff: 3600, dest: D });
    // ---- Melody: the verse line on keys, "oh"s through the pre-chorus, and the hook on the chorus
    const line = sec === 'chorus' ? st.hook : sec === 'verse' ? st.verse : null;
    if (sec === 'pre' && beat === 0 && sb >= 12 && sb < 15) this.vox(hz(ch[1] + 12), when, six * 14, 0.11, D, true);
    const n = line?.[i % line.length];
    if (!n || (sec === 'verse' && sb < 2)) return;
    let hold = 1; while (hold < 8 && !line[(i + hold) % line.length]) hold++;
    const dur = six * Math.min(6, hold) * 0.9, f = hz(n);
    if (sec === 'verse') { if (st.leadInst === 'marimba') this.marimba(n, when, 0.06, D); else { this.tone(f, dur + 0.25, 'triangle', 0.05, when, D); this.tone(f * 2, dur * 0.6, 'sine', 0.018, when, D); } return; }
    const lv = (st.leadVol || 1) * (od ? 1.15 : 1);
    if (st.leadInst === 'marimba') { this.marimba(n, when, 0.11 * lv, D); if (big) this.marimba(n + 12, when, 0.04 * lv, D); }
    else if (st.leadInst === 'bell') { this.tone(f, six * 5, 'sine', 0.07 * lv, when, D); this.tone(f * 2, six * 2.5, 'sine', 0.024 * lv, when, D); this.tone(f * 3, six * 1.2, 'sine', 0.009 * lv, when, D); if (big) this.vox(f / 2, when, dur, 0.1 * lv, D, true); }
    else { this.vox(f, when, dur, 0.2 * lv, D); if (big) this.vox(f * 2, when, dur, 0.06 * lv, D, true); }
  }

  /** Suspense: a snare roll that speeds up. */
  drumroll(dur = 2.7) {
    this.ensure(); if (!this.ctx) return;
    let t = 0, gap = 0.11;
    while (t < dur) { this.hiss(0.05, 0.1 + (t / dur) * 0.16, 2200, t, this.sfx); this.tone(180, 0.05, 'triangle', 0.05 + (t / dur) * 0.06, t, this.sfx, 150); t += gap; gap = Math.max(0.035, gap * 0.965); }
  }
  /** The verdict: a big hit, a cymbal, and two happy barks. */
  verdict() {
    this.ensure(); if (!this.ctx) return;
    this.tone(70, 0.9, 'sine', 0.5, 0, this.sfx, 34); this.hiss(1.1, 0.22, 6500, 0, this.sfx, 'highpass');
    for (const [w, f] of [[0.28, 420], [0.52, 470]]) { this.tone(f, 0.11, 'sawtooth', 0.16, w, this.sfx, f * 0.55); this.tone(f * 0.5, 0.12, 'square', 0.08, w, this.sfx, f * 0.3); this.hiss(0.07, 0.1, 1400, w, this.sfx); }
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

  // ---- Modern building blocks
  /** Deep, soft thump you feel more than hear. */
  sub(when, f0 = 120, f1 = 45, dur = 0.16, vol = 0.22) { this.tone(f0, dur, 'sine', vol, when, null, f1); }
  /** Crisp transient click. */
  tick(when, vol = 0.08, freq = 5200) { this.hiss(0.018, vol, freq, when, null, 'highpass'); }
  /** Airy whoosh sweeping between two pitches. */
  whoosh(when, dur, vol, f0, f1) { this.squelch(when, dur, vol, f0, f1, 0.8); }
  /** Glassy bell / pluck: a tone with shimmering overtones (picks up the reverb). */
  pluck(freq, when = 0, vol = 0.06, dur = 0.5) {
    this.tone(freq, dur, 'sine', vol, when);
    this.tone(freq * 2.01, dur * 0.6, 'sine', vol * 0.35, when);
    this.tone(freq * 3.98, dur * 0.3, 'sine', vol * 0.14, when);
  }
  /** Warm synth chord stab: detuned saws through a closing filter. */
  stab(notes, when = 0, dur = 0.5, vol = 0.05, cutoff = 3800, dest) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(dest || this.sfx);
    for (const n of notes) for (const det of [-9, 9]) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n; o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  /** A wet "squelch": see above. A little bubble pop (rising sine blip). */

  fire(kind, main) {      // foam dart "thwip": an air puff and a quick falling whistle; heavy gear gets a thump
    const r = 0.92 + Math.random() * 0.16;
    if (main === 'soaker') {                       // Longshot: one heavy spring-loaded THUNK and a long whistle
      this.sub(0, 120, 55, 0.16, 0.3); this.tick(0, 0.1, 2600); this.whoosh(0, 0.2, 0.2, 2800 * r, 600); this.tone(1100 * r, 0.16, 'sine', 0.06, 0, null, 380);
      return;
    }
    if (main === 'tank') {                         // Hailstorm: a light, quick rattle (it fires a lot, so keep it small)
      this.tick(0, 0.035, 6400 * r); this.whoosh(0, 0.05, 0.07, 4200 * r, 1400); this.tick(0.018, 0.025, 4800 * r);
      return;
    }
    if (kind === 'blob' || kind === 'lob') { this.sub(0, 160, 70, 0.12, 0.18); this.whoosh(0, 0.16, 0.12, 2400 * r, 500); this.tone(900 * r, 0.12, 'sine', 0.05, 0, null, 300); }
    else { this.tick(0, 0.07, 5200); this.whoosh(0, 0.09, 0.14, 3600 * r, 900); this.tone(1500 * r, 0.07, 'sine', 0.05, 0, null, 520); }
  }
  splat() {         // tagged out: a big foam pop and a little whistle
    this.sub(0, 170, 50, 0.22, 0.26);
    this.pop(0, 420, 0.07); this.pop(0.04, 620, 0.05);
    this.hiss(0.08, 0.08, 3200, 0, null, 'highpass');
    this.whistle(0.12);
  }
  /** Referee "time out" whistle: two short trilled blasts. */
  whistle(when = 0) {
    for (const [t, d] of [[0, 0.11], [0.15, 0.22]]) {
      this.tone(2900, d, 'sine', 0.05, when + t, null, 2750);
      this.tone(3060, d, 'square', 0.012, when + t, null, 2900);
    }
  }
  boom() {          // gloopy burst with a low punch
    this.sub(0, 140, 38, 0.36, 0.3);
    this.squelch(0, 0.34, 0.16, 1400, 150, 2);
    this.whoosh(0.02, 0.3, 0.05, 3000, 600);
    for (let i = 0; i < 5; i++) this.pop(0.1 + i * 0.04, 500 + Math.random() * 700, 0.025);
  }
  special() {       // charge-up riser into a big release
    this.whoosh(0, 0.42, 0.09, 300, 5200);
    this.tone(180, 0.42, 'sine', 0.08, 0, null, 720);
    this.sub(0.4, 200, 40, 0.5, 0.34);
    this.stab([261.6, 392, 523.3, 659.3], 0.4, 0.9, 0.05, 5200);
    this.pluck(2093, 0.46, 0.035, 0.9);
  }
  /** Steady rain ambience: filtered noise with a soft patter on top. level 0 stops it. */
  rain(level = 1) {
    this.ensure(); if (!this.ctx) return;
    if (this.rainNodes) { const { g, src, hiss, timer } = this.rainNodes; clearInterval(timer); g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); setTimeout(() => { try { src.stop(); hiss.stop(); } catch { /* ignore */ } }, 1500); this.rainNodes = null; }
    if (!level) return;
    const ctx = this.ctx, g = ctx.createGain(); g.gain.value = 0; g.connect(this.sfx);
    const mk = (type, f, q) => { const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; const bf = ctx.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q; n.connect(bf); bf.connect(g); n.start(); return n; };
    const src = mk('lowpass', 900, 0.4), hiss = mk('bandpass', 4200, 0.6);
    g.gain.setTargetAtTime(0.11 * Math.min(1, level + 0.2), ctx.currentTime, 1.2);
    const timer = setInterval(() => { if (document.hidden) return; for (let i = 0; i < 3 * level; i++) this.pop(Math.random() * 0.25, 1800 + Math.random() * 1800, 0.006); }, 260);
    this.rainNodes = { g, src, hiss, timer };
  }
  fall() { this.tone(1700, 0.85, 'sine', 0.05, 0, null, 420); }   // something dropping out of the sky
  whistle() { this.tone(2350, 0.12, 'sine', 0.1, 0, null, 2600); this.tone(2600, 0.5, 'sine', 0.07, 0.1, null, 2500); this.hiss(0.5, 0.025, 3200, 0.1); }
  fanfare(win) {    // big synth chords instead of beepy arpeggios
    this.ensure();
    const C = [261.6, 329.6, 392, 523.3], F = [349.2, 440, 523.3, 698.5], G = [392, 493.9, 587.3, 784], Am = [220, 261.6, 329.6, 440], Em = [164.8, 246.9, 329.6, 392];
    if (win) { this.stab(F, 0, 0.3, 0.05); this.stab(G, 0.22, 0.3, 0.05); this.stab(C.map(f => f * 2), 0.44, 1.3, 0.06, 6000); this.sub(0.44, 130, 50, 0.5, 0.25); [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.pluck(f, 0.5 + i * 0.07, 0.03, 0.9)); }
    else { this.stab(Am, 0, 0.5, 0.05, 2200); this.stab(Em, 0.4, 1.2, 0.05, 1600); this.sub(0.4, 110, 45, 0.6, 0.2); }
  }
  blip() { this.sub(0, 110, 60, 0.12, 0.2); this.tick(0, 0.07); this.pluck(880, 0, 0.035, 0.25); }      // countdown tick
  click() { this.ensure(); this.tick(0, 0.08, 3800); this.tone(340, 0.06, 'sine', 0.12, 0, null, 190); }   // soft UI "tock"

  // ---- Movement & feedback
  dive() {          // plunge into paint
    this.sub(0, 160, 60, 0.2, 0.18);
    this.squelch(0, 0.24, 0.11, 1600, 260, 4);
    for (let i = 0; i < 4; i++) this.pop(0.08 + i * 0.05, 500 + i * 160, 0.025);
  }
  surface() {       // break the surface with a spray
    this.squelch(0, 0.14, 0.2, 500, 3200, 2);
    this.hiss(0.1, 0.08, 4200, 0.03, null, 'highpass');
    this.pop(0.08, 1046, 0.025);
  }
  jump() { this.whoosh(0, 0.2, 0.14, 500, 2400); this.sub(0, 120, 70, 0.08, 0.1); }
  bubble() { this.pop(0, 650 + Math.random() * 500, 0.035); }
  bounce() { this.tone(180, 0.32, 'sine', 0.2, 0, null, 720); this.tone(360, 0.22, 'triangle', 0.06, 0.02, null, 1200); this.whoosh?.(0.02, 0.3, 0.05, 600, 4200); }   // bounce pad
  dash() {          // fast air burst
    this.whoosh(0, 0.3, 0.1, 400, 4200);
    this.sub(0, 140, 55, 0.12, 0.16);
    this.hiss(0.14, 0.03, 6000, 0.08, null, 'highpass');
  }
  step(enemy) { this.squelch(0, 0.06, enemy ? 0.12 : 0.09, enemy ? 700 : 1100, enemy ? 300 : 600, 2); this.sub(0, 100, 70, 0.04, 0.035); }
  hit(combo = 1) { const up = 1 + Math.min(6, combo - 1) * 0.09; this.tick(0, 0.09, 4800); this.tone(1900 * up, 0.045, 'sine', 0.06, 0, null, 1300 * up); this.squelch(0, 0.05, 0.03, 2400 * up, 900, 5); }   // crisp hit marker, climbing on a run of hits
  ouch() { this.sub(0, 200, 80, 0.12, 0.2); this.hiss(0.06, 0.06, 900, 0); }
  squeak() { this.squelch(0, 0.07, 0.12, 1800, 3200, 5); }
  chime() { [783.99, 1174.66, 1567.98].forEach((f, i) => this.pluck(f, i * 0.07, 0.05, 0.9)); this.whoosh(0, 0.3, 0.03, 2000, 6000); }   // special ready
  ding() { this.pluck(1567.98, 0, 0.045, 0.7); }
  // Dart reload: the plastic mag pops out (clack + slide), a few darts rattle in, then it snaps home.
  reloadStart() {
    this.tick(0, 0.1, 2600); this.tone(520, 0.05, 'square', 0.035, 0, null, 300); this.hiss(0.09, 0.03, 1800, 0.03);
    for (let i = 0; i < 3; i++) { this.tick(0.16 + i * 0.09, 0.05, 3400 + i * 300); this.tone(760 + i * 60, 0.025, 'triangle', 0.02, 0.16 + i * 0.09); }
  }
  dry() { this.tick(0, 0.09, 3000); this.tone(1400, 0.02, 'square', 0.025, 0, null, 900); }   // empty / reloading: a hollow plastic click
  reloadDone() { this.tick(0, 0.12, 2200); this.tone(260, 0.06, 'square', 0.05, 0, null, 160); this.sub(0, 140, 70, 0.06, 0.08); this.tick(0.07, 0.07, 4200); }
  sparkle() { for (let i = 0; i < 6; i++) this.pluck(1319 + i * 196, i * 0.045, 0.028, 0.5); }
  respawn() { this.whoosh(0, 0.35, 0.07, 300, 3600); this.pluck(784, 0.25, 0.05, 0.8); this.sub(0.25, 130, 60, 0.2, 0.16); }

  /** Cartoony gibberish "ha-HA!" in each character's own voice pitch. */
  voice(char) {
    const pitch = { kai: 0.95, rook: 0.8, dex: 1.0, sage: 0.7, atlas: 0.55, finn: 0.9, cole: 0.75, jax: 0.65, nova: 1.4, juno: 1.25, zuri: 1.5, luna: 1.8, mika: 1.6 }[char] || 1;
    const syll = [[0, 0.09], [0.11, 0.14]];
    for (const [t, d] of syll) {
      const f = 240 * pitch * (t ? 1.35 : 1);
      this.stab([f, f * 1.5], t, d + 0.05, 0.05, 1800 + pitch * 600);   // vowel-ish "ha"
      this.hiss(0.03, 0.02, 2500, t, null, 'highpass');
    }
  }
}
