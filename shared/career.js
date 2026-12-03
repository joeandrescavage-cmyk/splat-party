// Career mode: "Splat City", an open-world sandbox for 1-2 players (co-op).
// The story: the sun's going down, the toys are waking up, and every crew in town wants the biggest party.
// Win each district by tagging the rival crew, peppering the place with darts and grabbing party supplies.
// The CareerDirector runs inside the match on the server: it tracks the crew's
// mission, scatters golden paint cans and power-ups, and pays out rewards.
import { CELL, TICK_RATE, PLAYER } from './config.js';

export const CAREER_RANKS = [
  { at: 0, name: 'Nobody (Yet)' }, { at: 7, name: 'Party Starter' }, { at: 14, name: 'Block Captain' }, { at: 21, name: 'Crew Leader' },
  { at: 28, name: 'Neon Boss' }, { at: 35, name: 'District Champ' }, { at: 42, name: 'Party Royalty' }, { at: 49, name: 'Sunset Baron' }, { at: 63, name: 'City Legend' },
];
export const careerRank = done => [...CAREER_RANKS].reverse().find(r => done >= r.at).name;

// The campaign: nine districts, each its own level with seven missions.
// Finish every mission in a district to unlock the next one. Rivals get tougher as you go.
const DISTRICTS = [
  { id: 'downtown', name: 'Downtown', stage: 'splatcity', ease: 2, intro: 'The sun just set and your crew just woke up. Throw a party this town will remember.' },
  { id: 'warehouse', name: 'Holy Crate', stage: 'warehouse', ease: 2, intro: 'The Packing Peanuts think their warehouse bash is the best in town. Prove them wrong.' },
  { id: 'docks', name: 'Ship Happens', stage: 'docks', ease: 1, intro: 'The Tide Runners throw a neon pier party every night. Crash it.' },
  { id: 'mall', name: 'What the Mall', stage: 'mall', ease: 1, intro: 'The Food Court Kings are having a party, and you\'re not invited.' },
  { id: 'waterpark', name: 'Wet Yourself', stage: 'waterpark', ease: 1, intro: 'The Slide Riders took over the slide park and the pool-side arcade.' },
  { id: 'junkyard', name: 'Junk in the Trunk', stage: 'junkyard', ease: 0, intro: 'The Scrap Hounds\' junkyard jam gets loud. Bring extra darts.' },
  { id: 'subway', name: 'Mind the Crap', stage: 'subway', ease: 0, intro: 'The Toy Line crew parties on the last train out of town.' },
  { id: 'pirate', name: 'Booty Call Cove', stage: 'pirate', ease: 0, intro: 'Captain Foambeard\'s shipwreck party has the best loot. Go get it.' },
  { id: 'finale', name: 'City Showdown', stage: 'splatcity', ease: -1, intro: 'Every rival crew, one neon city, one last neon bash. Make yours the biggest.' },
];
// kind: paint (pepper the ground with darts) | cans | splats (tag rivals) | roofs | speed | specials | streak | plaza | cover
function missionsFor(d, i) {
  const k = 1 + i * 0.22, city = d.stage === 'splatcity', last = i === DISTRICTS.length - 1;
  const n = v => Math.round(v), r50 = v => Math.round(v / 50) * 50;
  const list = [
    { title: 'Make Some Noise', kind: 'paint', goal: r50(6000 * (1 + i * 0.15)), text: g => `Pepper ${g.toLocaleString('en-US')} spots anywhere in ${d.name} with darts.` },
    { title: 'Party Supplies', kind: 'cans', goal: 5 + Math.round(i * 1.5), text: g => `Find ${g} golden soda cans for the party. They're hidden around the level.` },
    { title: 'Crash Their Party', kind: 'splats', goal: 4 + i * 2, text: g => `Tag ${g} members of the rival crew.` },
    city ? { title: 'Rooftop Party', kind: 'roofs', goal: 3 + (last ? 2 : 0), minZ: 5, text: g => `Climb up buildings (hold Jump against a wall). Stand on ${g} different rooftops.` }
         : { title: 'High Ground', kind: 'roofs', goal: 4 + (i >> 1), minZ: 1.4, text: g => `Jump or climb on top of ${g} different things.` },
    { title: 'Speed Run', kind: 'speed', goal: r50(4000 + i * 300), secs: 90, text: g => `Pepper ${g.toLocaleString('en-US')} spots with darts in a minute and a half. The clock starts when you shoot, and you can retry as often as you like.` },
    { title: 'Special Delivery', kind: 'specials', goal: 3 + (i >> 1), text: g => `Use your special ${g} times.` },
    i % 2 === 0 && !last ? { title: 'On a Roll', kind: 'streak', goal: 3 + (i >> 2), text: g => `Tag ${g} rivals in a row without getting tagged out.` }
                : { title: last ? 'Biggest Party in Town' : `Rule ${d.name}`, kind: 'splats', goal: last ? 24 : 10 + i * 2, text: g => `Tag ${g} rivals and show ${last ? 'the whole city' : d.name} whose party it is.` },
  ];
  return list.map((m, j) => ({ id: `${d.id}-${j + 1}`, chapter: i, title: m.title, text: m.text(m.goal), kind: m.kind, goal: m.goal, secs: m.secs, minZ: m.minZ,
    cash: n((40 + j * 12 + i * 10 + (j === 6 ? 60 : 0)) / 10) * 10, xp: n((50 + j * 12 + i * 10 + (j === 6 ? 60 : 0)) / 10) * 10 }));
}
export const CHAPTERS = DISTRICTS.map((d, i) => ({ ...d, missions: missionsFor(d, i) }));
export const MISSIONS = CHAPTERS.flatMap(c => c.missions);
/** A district opens when every mission in the one before it is done. */
export const chapterUnlocked = (done, i) => i <= 0 || (i < CHAPTERS.length && CHAPTERS[i - 1].missions.every(m => done.includes(m.id)));
/** The district to play next: the first one that still has missions left (or the last). */
export const currentChapter = done => { const i = CHAPTERS.findIndex(c => c.missions.some(m => !done.includes(m.id))); return i < 0 ? CHAPTERS.length - 1 : i; };
/** For menus: [{ name, intro, of, have, open }] */
export const careerOverview = done => CHAPTERS.map((c, i) => ({ name: c.name, intro: c.intro, of: c.missions.length, have: c.missions.filter(m => done.includes(m.id)).length, open: chapterUnlocked(done, i) }));
// After the story missions: repeatable street jobs with smaller pay.
const BOUNTIES = [
  { id: 'b-paint', title: 'Street Job: Make Some Noise', text: 'Pepper 4,000 spots with darts.', kind: 'paint', goal: 4000, cash: 70, xp: 60 },
  { id: 'b-splats', title: 'Street Job: Crash a Party', text: 'Tag 4 rivals.', kind: 'splats', goal: 4, cash: 80, xp: 60 },
  { id: 'b-cans', title: 'Street Job: Soda Run', text: 'Find 5 golden soda cans.', kind: 'cans', goal: 5, cash: 80, xp: 60 },
];

export class CareerDirector {
  /**
   * @param match the Match this runs in (humans are team 0)
   * @param opts { done: [missionIds already finished by the host], chapter, onReward(mission, repeat) }
   * Every unfinished mission in the district is live at once: do them in any order.
   */
  constructor(match, { done = [], onReward, chapter = 0 } = {}) {
    this.m = match; this.onReward = onReward; this.chapter = CHAPTERS[chapter] || CHAPTERS[0]; this.ci = CHAPTERS.indexOf(this.chapter);
    this.done = new Set(done);
    this.cans = []; this.nextCan = 1; this.canTimer = 0; this.canCount = 0; this.itemTimer = 20 * TICK_RATE;
    this.bountyN = 0;
    this.pick();
  }

  get crew() { return this.m.players.filter(p => p.team === 0 && !p.bot); }

  /** (Re)build the list of live missions. */
  pick() {
    const t = this.totals();
    const keep = new Map((this.active || []).map(a => [a.ms.id, a]));
    let list = this.chapter.missions.filter(ms => !this.done.has(ms.id));
    if (!list.length) list = [{ ...BOUNTIES[this.bountyN % BOUNTIES.length], repeat: true }];
    this.active = list.map(ms => keep.get(ms.id) || { ms, base: t, progress: 0, speedStart: null, speedBase: 0, roofs: [] });
    this.dirty = true;
  }

  totals() {
    const crew = this.crew;
    return { painted: crew.reduce((a, p) => a + p.painted, 0), splats: crew.reduce((a, p) => a + p.splats, 0), specials: crew.reduce((a, p) => a + p.specials, 0), cans: this.canCount };
  }

  /** A random open floor spot (pixels), away from the edges. */
  openSpot() {
    const w = this.m.world;
    for (let i = 0; i < 80; i++) {
      const x = 6 + Math.floor(Math.random() * (w.w - 12)), y = 6 + Math.floor(Math.random() * (w.h - 12)), c = y * w.w + x;
      if (!w.walls[c] && !w.walls[c + 1] && !w.walls[c - 1] && !w.walls[c + w.w] && !w.walls[c - w.w] && !w.nest[c]) return { x: (x + 0.5) * CELL, y: (y + 0.5) * CELL };
    }
    return null;
  }

  /** Share of floor in the crew's color (0-100), whole level or just the middle. */
  cover(middle) {
    const w = this.m.world, cx = w.w / 2, cy = w.h / 2, r = middle ? Math.min(w.w, w.h) * 0.2 : 1e9;
    let mine = 0, total = 0;
    for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
      const i = y * w.w + x;
      if (w.walls[i] || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      total++; if (w.paint[i] === 1) mine++;
    }
    return total ? Math.floor((mine / total) * 100) : 0;
  }

  step() {
    const m = this.m;
    if (m.state !== 'play') return;
    // Golden cans: keep a handful out in the world.
    if (--this.canTimer <= 0 && this.cans.length < 7) {
      this.canTimer = 4 * TICK_RATE;
      const s = this.openSpot();
      if (s) { const can = { id: this.nextCan++, x: s.x, y: s.y }; this.cans.push(can); m.events.push({ e: 'can', id: can.id, x: Math.round(can.x), y: Math.round(can.y) }); }
    }
    for (const p of this.crew) {
      if (!p.alive) continue;
      for (let i = this.cans.length - 1; i >= 0; i--) {
        const c = this.cans[i];
        if (Math.hypot(p.x - c.x, p.y - c.y) > 16 + PLAYER.radius) continue;
        this.cans.splice(i, 1); this.canCount++;
        p.ink = p.inkMax;                                             // a can also reloads your darts
        m.events.push({ e: 'canGot', id: c.id, p: p.id });
      }
    }
    // Power-ups drop often in the sandbox.
    if (!m.item && --this.itemTimer <= 0) {
      this.itemTimer = 35 * TICK_RATE;
      const s = this.openSpot();
      if (s) { m.item = s; m.events.push({ e: 'itemSpawn', k: m.itemDef.id, x: Math.round(s.x), y: Math.round(s.y) }); }
    }

    // ---- Mission progress (all live missions at once)
    const t = this.totals(), w = m.world;
    const slow = m.tick % 15 === 0;
    let whole = null, mid = null, finished = false;
    for (const a of this.active) {
      const ms = a.ms, b = a.base;
      let prog = a.progress;
      if (ms.kind === 'paint') prog = t.painted - b.painted;
      else if (ms.kind === 'splats') prog = t.splats - b.splats;
      else if (ms.kind === 'specials') prog = t.specials - b.specials;
      else if (ms.kind === 'cans') prog = t.cans - b.cans;
      else if (ms.kind === 'streak') prog = Math.max(a.progress, ...this.crew.map(p => p.streak || 0));
      else if (ms.kind === 'speed') {
        if (a.speedStart === null && t.painted > (a.idle ?? b.painted)) { a.speedStart = m.tick; a.speedBase = a.idle ?? b.painted; }
        if (a.speedStart !== null) {
          prog = t.painted - a.speedBase;
          if (m.tick - a.speedStart > ms.secs * TICK_RATE && prog < ms.goal) { a.speedStart = null; a.idle = t.painted; prog = 0; this.dirty = true; }
        }
      } else if (ms.kind === 'roofs') {
        for (const p of this.crew) {
          if (!p.alive || p.z < (ms.minZ || 5)) continue;
          const ci = Math.floor(p.y / CELL) * w.w + Math.floor(p.x / CELL);
          if (!w.walls[ci] || Math.abs(p.z - w.heights[ci]) > 0.3) continue;
          if (!a.roofs.some(r => Math.hypot(r.x - p.x, r.y - p.y) < (ms.minZ >= 5 ? 90 : 50))) a.roofs.push({ x: p.x, y: p.y });
        }
        prog = a.roofs.length;
      } else if (ms.kind === 'plaza' && slow) prog = mid ??= this.cover(true);
      else if (ms.kind === 'cover' && slow) prog = whole ??= this.cover(false);
      prog = Math.max(0, Math.min(ms.goal, prog));
      if (prog !== a.progress) { a.progress = prog; this.dirty = true; }
      if (prog >= ms.goal) {
        finished = true; a.finished = true;
        this.done.add(ms.id);
        if (ms.repeat) this.bountyN++;
        m.events.push({ e: 'careerDone', title: ms.title, cash: ms.cash, xp: ms.xp });
        try { this.onReward?.(ms, !!ms.repeat); } catch (err) { console.error('career reward failed', err); }
        if (!ms.repeat && this.chapter.missions.every(x => this.done.has(x.id))) {
          const next = CHAPTERS[this.ci + 1];
          m.events.push({ e: 'chapterDone', name: this.chapter.name, next: next ? next.name : null });
        }
      }
    }
    if (finished) { this.active = this.active.filter(a => !a.finished); this.pick(); }
    if ((this.dirty || this.active.some(a => a.speedStart !== null && m.tick % TICK_RATE === 0)) && m.tick % 6 === 0) { this.dirty = false; m.events.push({ e: 'career', ...this.view() }); }
  }

  view() {
    const storyDone = MISSIONS.filter(x => this.done.has(x.id)).length, chDone = this.chapter.missions.filter(x => this.done.has(x.id)).length;
    return {
      district: this.chapter.name, ci: this.ci, districts: CHAPTERS.length, intro: this.chapter.intro, rank: careerRank(storyDone),
      n: chDone, of: this.chapter.missions.length,
      missions: this.active.map(a => ({ id: a.ms.id, title: a.ms.title, text: a.ms.text, goal: a.ms.goal, have: a.progress, cash: a.ms.cash, xp: a.ms.xp,
        pct: a.ms.kind === 'plaza' || a.ms.kind === 'cover', extra: !!a.ms.repeat,
        left: a.ms.kind === 'speed' && a.speedStart !== null ? Math.max(0, a.ms.secs - Math.floor((this.m.tick - a.speedStart) / TICK_RATE)) : null })),
      cans: this.cans.map(c => [c.id, Math.round(c.x), Math.round(c.y)]),
    };
  }
}
