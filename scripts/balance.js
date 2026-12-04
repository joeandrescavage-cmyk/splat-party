// Plays all-bot matches with random gear and reports how each weapon, sub and
// special performs, to tune balance. Usage: node scripts/balance.js [matches] [mode]
// Controlled run (Round 15): node scripts/balance.js controlled [matchesPerStage]
//   Blasters: both sides field the same four blasters, everyone plays the same kid, same gadgets.
//   Kids: both sides field the same four kids, everyone carries the same blaster.
//   Every stage, many matches, so differences come from the gear and not from luck or the line-up.
import { Match } from '../shared/match.js';
import { STAGES } from '../shared/stages.js';
import { MODES } from '../shared/config.js';

import { ROSTER, CHARACTERS } from '../shared/config.js';
if (process.argv[2] === 'controlled') { controlled(Number(process.argv[3] || 6)); process.exit(0); }
const N = Number(process.argv[2] || 24), mode = process.argv[3] || '4v4';
const pick = a => a[Math.floor(Math.random() * a.length)];
const MAINS = ['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket'], SUBS = ['balloon', 'beetle', 'sprinkler'], SPS = ['storm', 'bubble', 'frog'];
const stat = {}; const add = (k, p, won) => { const s = (stat[k] ||= { n: 0, painted: 0, splats: 0, deaths: 0, specials: 0, wins: 0 }); s.n++; s.painted += p.painted; s.splats += p.splats; s.deaths += p.deaths; s.specials += p.specials; s.wins += won ? 1 : 0; };
let cover = 0, margin = 0;
for (let i = 0; i < N; i++) {
  const m = new Match({ mode, stageId: STAGES.filter(s => !s.career)[i % STAGES.filter(s => !s.career).length].id, players: Array.from({ length: MODES[mode].perTeam * 2 }, (_, k) => ({ bot: true, name: 'b' + k, loadout: { main: pick(MAINS), sub: pick(SUBS), special: pick(SPS), char: 'kai' } })) });
  m.broadcastSnapshot = () => { m.paintDiff = []; m.events = []; };
  while (m.state === 'play') m.step();
  const r = m.result; cover += r.percent[0] + r.percent[1]; margin += Math.abs(r.percent[0] - r.percent[1]);
  for (const p of m.players) { const won = r.winner === p.team; add('main ' + p.main, p, won); add('sub ' + p.sub, p, won); add('special ' + p.special, p, won); }
}
console.log(`${N} ${mode} matches: avg floor covered ${(cover / N).toFixed(1)}%, avg winning margin ${(margin / N).toFixed(1)} points`);
for (const k of Object.keys(stat).sort()) { const s = stat[k]; console.log(k.padEnd(18), `painted ${(s.painted / s.n).toFixed(0).padStart(5)}  splats ${(s.splats / s.n).toFixed(1).padStart(4)}  deaths ${(s.deaths / s.n).toFixed(1).padStart(4)}  specials ${(s.specials / s.n).toFixed(1).padStart(4)}  win ${(s.wins / s.n * 100).toFixed(0).padStart(3)}%  (n=${s.n})`); }

function controlled(per) {
  const ALL = ['pistol', 'soaker', 'tank', 'roller', 'brush', 'bubbler', 'bucket'];
  const stages = STAGES.filter(s => !s.career && !s.event);
  const run = (label, kits, key) => {
    const st = {}; let n = 0, tags = 0, secs = 0;
    for (const stage of stages) for (let i = 0; i < per; i++, n++) {
      const four = Array.from({ length: 4 }, (_, k) => kits[(n + k) % kits.length]);
      const m = new Match({ mode: '4v4', stageId: stage.id, players: [...four, ...four].map((lo, k) => ({ bot: true, name: 'b' + k, loadout: { sub: 'balloon', special: 'storm', ...lo } })) });
      m.broadcastSnapshot = () => { m.paintDiff = []; m.events = []; };
      while (m.state === 'play') m.step();
      secs += m.tick / 30;
      for (const p of m.players) { const s = (st[p[key]] ||= { n: 0, tags: 0, deaths: 0, wins: 0 }); s.n++; s.tags += p.splats; s.deaths += p.deaths; s.wins += m.result.winner === p.team ? 1 : 0; tags += p.splats; }
    }
    console.log(`\n${label}: ${n} matches (${per} per stage, ${stages.length} stages), ${(tags / (secs / 60)).toFixed(1)} tags a minute`);
    console.table(Object.fromEntries(Object.entries(st).sort((a, b) => b[1].tags / b[1].deaths - a[1].tags / a[1].deaths).map(([k, s]) => [key === 'char' ? `${k} (${CHARACTERS[k]?.ability || ''})` : k, { played: s.n, 'tags/match': +(s.tags / s.n).toFixed(1), 'deaths/match': +(s.deaths / s.n).toFixed(1), 'tags per death': +(s.tags / s.deaths).toFixed(2) }])));
  };
  run('Blasters (everyone plays kai)', ALL.map(main => ({ main, char: 'kai' })), 'main');
  run('Kids (everyone carries the Spitfire)', ROSTER.map(char => ({ main: 'pistol', char })), 'char');
}
