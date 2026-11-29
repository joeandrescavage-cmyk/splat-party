// Measures server CPU cost per tick for N simultaneous all-bot 4v4 matches.
// Usage: node scripts/bench.js [matches=100] [seconds=10]
import { Match } from '../shared/match.js';
import { currentRotation } from '../shared/stages.js';
import { TICK_RATE } from '../shared/config.js';

const N = Number(process.argv[2] || 100);
const SECS = Number(process.argv[3] || 10);
const mains = ['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket'], subs = ['balloon', 'beetle', 'sprinkler'], sps = ['storm', 'bubble', 'frog'];
const pick = a => a[Math.floor(Math.random() * a.length)];
// Fake connections so snapshot serialization is included in the cost.
let bytes = 0;
const fakeConn = { send: o => { bytes += JSON.stringify(o).length; } };

const matches = [];
for (let i = 0; i < N; i++) {
  const stage = currentRotation().stages[i % 2];
  const players = Array.from({ length: 8 }, (_, k) => ({
    bot: true, name: 'b' + k, loadout: { main: pick(mains), sub: pick(subs), special: pick(sps) },
  }));
  const m = new Match({ mode: '4v4', stageId: stage, players });
  // Let every bot also "watch" snapshots like a human client would.
  m.players.forEach(p => { p.conn = fakeConn; });
  matches.push(m);
}
const ticks = SECS * TICK_RATE;
const t0 = performance.now();
for (let t = 0; t < ticks; t++) for (const m of matches) m.step();
const ms = performance.now() - t0;
const perTick = ms / ticks;
console.log(`${N} matches x ${ticks} ticks: ${perTick.toFixed(2)} ms per tick (budget ${(1000 / TICK_RATE).toFixed(1)} ms)`);
console.log(`=> ~${Math.floor(N * (1000 / TICK_RATE * 0.6) / perTick)} 4v4 matches per core at 60% load`);
console.log(`outgoing ~${(bytes / SECS / N / 8 / 1024).toFixed(1)} KB/s per player`);
const r = matches[0].score();
console.log('sample result', r.percent, 'painted', r.players.map(p => p.painted).join(','), 'splats', r.players.map(p => p.splats).join(','));
