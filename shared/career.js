// Career mode: "Splat City", an open-world sandbox for 1-2 players (co-op).
// The CareerDirector runs inside the match on the server: it tracks the crew's
// mission, scatters golden paint cans and power-ups, and pays out rewards.
import { CELL, TICK_RATE, PLAYER } from './config.js';

export const CAREER_RANKS = [
  { at: 0, name: 'Rookie Tagger' }, { at: 7, name: 'Street Artist' }, { at: 14, name: 'Block Captain' }, { at: 21, name: 'Crew Leader' },
  { at: 28, name: 'Turf Boss' }, { at: 35, name: 'District Champ' }, { at: 42, name: 'Paint Royalty' }, { at: 49, name: 'Splat Baron' }, { at: 63, name: 'City Legend' },
];
export const careerRank = done => [...CAREER_RANKS].reverse().find(r => done >= r.at).name;

// The campaign: nine districts, each its own level with seven missions.
// Finish every mission in a district to unlock the next one. Rivals get tougher as you go.
const DISTRICTS = [
  { id: 'downtown', name: 'Downtown', stage: 'splatcity', ease: 2, intro: 'Your crew is new in town. Make your mark.' },
  { id: 'warehouse', name: 'Warehouse Row', stage: 'warehouse', ease: 2, intro: 'The Box Cutters stack their turf high.' },
  { id: 'docks', name: 'Cargo Docks', stage: 'docks', ease: 1, intro: 'The Tide Runners own every container on the pier.' },
  { id: 'mall', name: 'Mega Mall', stage: 'mall', ease: 1, intro: 'The Food Court Kings never share a table.' },
  { id: 'waterpark', name: 'Splash Zone', stage: 'waterpark', ease: 1, intro: 'Closed for the season. The Slide Riders moved in.' },
  { id: 'junkyard', name: 'The Junkyard', stage: 'junkyard', ease: 0, intro: 'The Scrap Hounds fight dirty.' },
  { id: 'subway', name: 'Midnight Subway', stage: 'subway', ease: 0, intro: 'Last train. The Night Line crew rides it.' },
  { id: 'pirate', name: 'Pirate Cove', stage: 'pirate', ease: 0, intro: 'Captain Splatbeard wants his loot back.' },
  { id: 'finale', name: 'City Showdown', stage: 'splatcity', ease: -1, intro: 'Every rival boss, one city. Finish this.' },
];
// kind: paint | cans | splats | roofs | speed | specials | plaza | cover
function missionsFor(d, i) {
  const k = 1 + i * 0.22, city = d.stage === 'splatcity', last = i === DISTRICTS.length - 1;
  const n = v => Math.round(v), r50 = v => Math.round(v / 50) * 50;
  const list = [
    { title: 'Tag the Turf', kind: 'paint', goal: r50(1500 * k), text: g => `Paint ${g.toLocaleString('en-US')} turf anywhere in ${d.name}.` },
    { title: 'Golden Cans', kind: 'cans', goal: 5 + i, text: g => `Find ${g} golden paint cans hidden around the level.` },
    { title: 'Rival Trouble', kind: 'splats', goal: 4 + i * 2, text: g => `Splat ${g} members of the rival crew.` },
    city ? { title: 'Rooftop Run', kind: 'roofs', goal: 3 + (last ? 2 : 0), minZ: 5, text: g => `Paint a building and swim up it. Stand on ${g} different rooftops.` }
         : { title: 'High Ground', kind: 'roofs', goal: 4 + (i >> 1), minZ: 1.4, text: g => `Jump or climb on top of ${g} different things.` },
    { title: 'Speed Painter', kind: 'speed', goal: r50(500 + i * 60), secs: 45, text: g => `Paint ${g} turf in 45 seconds. The clock starts when you paint.` },
    { title: 'Special Delivery', kind: 'specials', goal: 2 + (i >> 1), text: g => `Use your special ${g} times.` },
    i % 2 === 0 && !last ? { title: `Take the Middle`, kind: 'plaza', goal: Math.min(75, 55 + i * 3), text: g => `Cover ${g}% of the middle of the level in your color.` }
                : { title: last ? 'Paint the Whole City' : `Own ${d.name}`, kind: 'cover', goal: last ? 45 : 26 + i * 2, text: g => `Cover ${g}% of the whole level in your color.` },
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
  { id: 'b-paint', title: 'Street Job: Fresh Coat', text: 'Paint 2,000 turf.', kind: 'paint', goal: 2000, cash: 70, xp: 60 },
  { id: 'b-splats', title: 'Street Job: Turf Defense', text: 'Splat 8 rivals.', kind: 'splats', goal: 8, cash: 80, xp: 60 },
  { id: 'b-cans', title: 'Street Job: Can Run', text: 'Find 8 golden cans.', kind: 'cans', goal: 8, cash: 80, xp: 60 },
];

export class CareerDirector {
  /**
   * @param match the Match this runs in (humans are team 0)
   * @param opts { done: [missionIds already finished by the host], onReward(mission, repeat), onState() }
   */
  constructor(match, { done = [], onReward, chapter = 0 } = {}) {
    this.m = match; this.onReward = onReward; this.chapter = CHAPTERS[chapter] || CHAPTERS[0]; this.ci = CHAPTERS.indexOf(this.chapter);
    this.done = new Set(done);
    this.cans = []; this.nextCan = 1; this.canTimer = 0; this.itemTimer = 20 * TICK_RATE;
    this.roofs = [];
    this.bountyN = 0;
    this.pick();
  }

  get crew() { return this.m.players.filter(p => p.team === 0 && !p.bot); }

  pick() {
    this.mission = this.chapter.missions.find(ms => !this.done.has(ms.id)) || { ...BOUNTIES[this.bountyN++ % BOUNTIES.length], repeat: true };
    const c = this.totals();
    this.base = c; this.progress = 0; this.speedStart = null; this.roofs = [];
    this.dirty = true;
  }

  totals() {
    const crew = this.crew;
    return { painted: crew.reduce((a, p) => a + p.painted, 0), splats: crew.reduce((a, p) => a + p.splats, 0), specials: crew.reduce((a, p) => a + p.specials, 0), cans: this.canCount || 0 };
  }

  /** A random open floor spot (pixels), away from the edges. */
  openSpot() {
    const w = this.m.world;
    for (let i = 0; i < 60; i++) {
      const x = 6 + Math.floor(Math.random() * (w.w - 12)), y = 6 + Math.floor(Math.random() * (w.h - 12));
      if (!w.walls[y * w.w + x] && !w.walls[y * w.w + x + 1] && !w.walls[(y + 1) * w.w + x]) return { x: (x + 0.5) * CELL, y: (y + 0.5) * CELL };
    }
    return null;
  }

  step() {
    const m = this.m, ms = this.mission;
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
        this.cans.splice(i, 1); this.canCount = (this.canCount || 0) + 1;
        p.ink = p.inkMax;                                             // a can also refills your tank
        m.events.push({ e: 'canGot', id: c.id, p: p.id });
      }
    }
    // Power-ups drop often in the sandbox.
    if (!m.item && --this.itemTimer <= 0) {
      this.itemTimer = 35 * TICK_RATE;
      const s = this.openSpot();
      if (s) { m.item = s; m.events.push({ e: 'itemSpawn', k: m.itemDef.id, x: Math.round(s.x), y: Math.round(s.y) }); }
    }

    // ---- Mission progress
    const t = this.totals(), b = this.base;
    let prog = this.progress;
    if (ms.kind === 'paint') prog = t.painted - b.painted;
    else if (ms.kind === 'splats') prog = t.splats - b.splats;
    else if (ms.kind === 'specials') prog = t.specials - b.specials;
    else if (ms.kind === 'cans') prog = t.cans - b.cans;
    else if (ms.kind === 'speed') {
      if (this.speedStart === null && t.painted > b.painted) { this.speedStart = m.tick; this.speedBase = b.painted; }
      if (this.speedStart !== null) {
        prog = t.painted - this.speedBase;
        if (m.tick - this.speedStart > ms.secs * TICK_RATE && prog < ms.goal) { this.speedStart = null; this.base = t; prog = 0; m.events.push({ e: 'careerMsg', msg: 'Out of time! Start painting to try again.' }); }
      }
    } else if (ms.kind === 'roofs') {
      const w = m.world;
      for (const p of this.crew) {
        if (!p.alive || p.z < (ms.minZ || 5)) continue;
        const ci = Math.floor(p.y / CELL) * w.w + Math.floor(p.x / CELL);
        if (!w.walls[ci] || Math.abs(p.z - w.heights[ci]) > 0.3) continue;
        if (!this.roofs.some(r => Math.hypot(r.x - p.x, r.y - p.y) < (ms.minZ >= 5 ? 90 : 50))) this.roofs.push({ x: p.x, y: p.y });
      }
      prog = this.roofs.length;
    } else if ((ms.kind === 'plaza' || ms.kind === 'cover') && m.tick % 15 === 0) {
      const w = m.world, cx = w.w / 2, cy = w.h / 2, r = ms.kind === 'plaza' ? Math.min(w.w, w.h) * 0.16 : 1e9;
      let mine = 0, total = 0;
      for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
        const i = y * w.w + x;
        if (w.walls[i] || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        total++; if (w.paint[i] === 1) mine++;
      }
      prog = total ? Math.floor((mine / total) * 100) : 0;
    }
    prog = Math.max(0, Math.min(ms.goal, prog));
    if (prog !== this.progress) { this.progress = prog; this.dirty = true; }
    if (prog >= ms.goal) {
      this.done.add(ms.id);
      m.events.push({ e: 'careerDone', title: ms.title, cash: ms.cash, xp: ms.xp });
      try { this.onReward?.(ms, !!ms.repeat); } catch (err) { console.error('career reward failed', err); }
      if (!ms.repeat && this.chapter.missions.every(x => this.done.has(x.id))) {
        const next = CHAPTERS[this.ci + 1];
        m.events.push({ e: 'chapterDone', name: this.chapter.name, next: next ? next.name : null });
      }
      this.pick();
    }
    if (this.dirty && m.tick % 6 === 0) { this.dirty = false; m.events.push({ e: 'career', ...this.view() }); }
  }

  view() {
    const ms = this.mission, storyDone = MISSIONS.filter(x => this.done.has(x.id)).length, chDone = this.chapter.missions.filter(x => this.done.has(x.id)).length;
    let left = null;
    if (ms.kind === 'speed' && this.speedStart !== null) left = Math.max(0, ms.secs - Math.floor((this.m.tick - this.speedStart) / TICK_RATE));
    return { id: ms.id, title: ms.title, text: ms.text, goal: ms.goal, have: this.progress, cash: ms.cash, xp: ms.xp, pct: ms.kind === 'plaza' || ms.kind === 'cover',
      n: Math.min(this.chapter.missions.length, chDone + 1), of: this.chapter.missions.length, district: this.chapter.name, ci: this.ci, districts: CHAPTERS.length, intro: this.chapter.intro, extra: !!ms.repeat, rank: careerRank(storyDone), left, cans: this.cans.map(c => [c.id, Math.round(c.x), Math.round(c.y)]) };
  }
}
