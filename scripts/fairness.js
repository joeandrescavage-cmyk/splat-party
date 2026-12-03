// Runs many all-bot 4v4 matches on every stage and reports how often each side
// wins, to catch maps or code that favor one team.
// Usage: node scripts/fairness.js [matchesPerStage] [stageId,stageId...]
// 100+ per stage is needed before a 45-55% split means anything (8 runs can come out 7-1 by luck).
import { Match } from '../shared/match.js';
import { STAGES } from '../shared/stages.js';

const N = Number(process.argv[2] || 12);
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;   // optional: comma-separated stage ids
const pick = a => a[Math.floor(Math.random() * a.length)];
const loadout = () => ({ main: pick(['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket']), sub: pick(['balloon', 'beetle', 'sprinkler']), special: pick(['storm', 'bubble', 'frog']), char: 'kai' });
let totalA = 0, totalB = 0;
for (const st of STAGES.filter(s => !s.career && (!ONLY || ONLY.includes(s.id)))) {
  let a = 0, b = 0, pa = 0, pb = 0;
  for (let i = 0; i < N; i++) {
    const m = new Match({ mode: '4v4', stageId: st.id, players: Array.from({ length: 8 }, (_, k) => ({ bot: true, name: 'b' + k, loadout: loadout() })) });
    m.broadcastSnapshot = () => { m.paintDiff = []; m.events = []; };
    while (m.state === 'play') m.step();
    const r = m.result;
    pa += r.percent[0]; pb += r.percent[1];
    if (r.winner === 0) a++; else if (r.winner === 1) b++;
  }
  totalA += a; totalB += b;
  console.log(`${st.name.padEnd(26)} left team won ${a}/${N}, right team won ${b}/${N}  (avg paint ${(pa / N).toFixed(1)}% vs ${(pb / N).toFixed(1)}%)`);
}
console.log(`\nOverall: left ${totalA}, right ${totalB}`);
