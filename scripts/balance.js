// Plays all-bot matches with random gear and reports how each weapon, sub and
// special performs, to tune balance. Usage: node scripts/balance.js [matches] [mode]
import { Match } from '../shared/match.js';
import { STAGES } from '../shared/stages.js';
import { MODES } from '../shared/config.js';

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
