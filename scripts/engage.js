// Bot engagement report (Round 15): plays all-bot Crew Clash matches with the bots' debug counters
// on and shows, per blaster, how bots spend their time and how many end a match with no tags.
// Usage: node scripts/engage.js [matchesPerStage] [stageId,stageId...]
import { Match } from '../shared/match.js';
import { STAGES } from '../shared/stages.js';

const N = Number(process.argv[2] || 4);
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const MAINS = ['pistol', 'soaker', 'tank', 'roller', 'brush', 'bubbler', 'bucket'];
const pick = a => a[Math.floor(Math.random() * a.length)];
const stat = {}, zero = [];
let matches = 0, bots = 0;
for (const st of STAGES.filter(s => !s.career && !s.event && (!ONLY || ONLY.includes(s.id)))) {
  for (let i = 0; i < N; i++) {
    // Every blaster shows up on both sides the same number of times over the run.
    const mains = Array.from({ length: 8 }, (_, k) => MAINS[(k + i + matches) % MAINS.length]);
    const m = new Match({ mode: '4v4', stageId: st.id, players: mains.map((main, k) => ({ bot: true, name: 'b' + k, loadout: { main, sub: pick(['balloon', 'beetle', 'sprinkler']), special: pick(['storm', 'bubble', 'frog']), char: 'kai' } })) });
    m.botDebug = true;
    m.broadcastSnapshot = () => { m.paintDiff = []; m.events = []; };
    while (m.state === 'play') m.step();
    matches++;
    for (const p of m.players) {
      const d = p.brain.dbg; if (!d) continue;
      bots++;
      const s = (stat[p.main] ||= { n: 0, tags: 0, deaths: 0, zero: 0, alive: 0, moving: 0, sight: 0, inReach: 0, firing: 0, noTarget: 0 });
      s.n++; s.tags += p.splats; s.deaths += p.deaths; if (!p.splats) { s.zero++; zero.push({ stage: st.id, main: p.main, anchor: p.brain.isAnchor(), deaths: p.deaths, sight: Math.round(d.sight / d.alive * 100), inReach: Math.round(d.inReach / d.alive * 100), firing: Math.round(d.firing / d.alive * 100) }); }
      for (const k of ['alive', 'moving', 'sight', 'inReach', 'firing', 'noTarget']) s[k] += d[k];
    }
  }
}
const pc = (a, b) => (b ? Math.round(a / b * 100) : 0) + '%';
console.log(`${matches} all-bot Crew Clash matches, ${bots} bots. Shares are of time alive.`);
console.table(Object.fromEntries(Object.entries(stat).sort().map(([k, s]) => [k, { bots: s.n, 'tags/match': +(s.tags / s.n).toFixed(1), 'deaths/match': +(s.deaths / s.n).toFixed(1), 'zero-tag bots': pc(s.zero, s.n), moving: pc(s.moving, s.alive), 'enemy in sight': pc(s.sight, s.alive), 'in sight and in reach': pc(s.inReach, s.alive), firing: pc(s.firing, s.alive), 'no target': pc(s.noTarget, s.alive) }])));
console.log(`Zero-tag bots: ${zero.length} of ${bots} (${pc(zero.length, bots)}), anchors among them: ${zero.filter(z => z.anchor).length}`);
if (process.env.LIST) console.table(zero);
