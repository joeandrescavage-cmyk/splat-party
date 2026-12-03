// Measures server CPU cost per tick for N simultaneous all-bot 4v4 matches.
// Usage: node scripts/bench.js [matches=100] [seconds=20] [warmup=10]
// The warm-up isn't timed: it gets bots out of their bases and into fights, so the measured part
// is real combat (the result line shows tags and how much time bots spend up on decks).
import { Match } from '../shared/match.js';
import { currentRotation } from '../shared/stages.js';
import { TICK_RATE } from '../shared/config.js';

const N = Number(process.argv[2] || 100);
const SECS = Number(process.argv[3] || 20);
const WARM = Number(process.argv[4] ?? 10);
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
for (let t = 0; t < WARM * TICK_RATE; t++) for (const m of matches) m.step();
bytes = 0;
const ticks = SECS * TICK_RATE;
let high = 0, samples = 0;
const t0 = performance.now();
for (let t = 0; t < ticks; t++) {
  for (const m of matches) m.step();
  if (t % 15 === 0) for (const m of matches) for (const p of m.players) if (p.alive) { samples++; if ((p.z || 0) > 1.2) high++; }
}
const ms = performance.now() - t0;
const perTick = ms / ticks;
console.log(`${N} matches x ${ticks} ticks: ${perTick.toFixed(2)} ms per tick (budget ${(1000 / TICK_RATE).toFixed(1)} ms)`);
console.log(`=> ~${Math.floor(N * (1000 / TICK_RATE * 0.6) / perTick)} 4v4 matches per core at 60% load`);
console.log(`outgoing ~${(bytes / SECS / N / 8 / 1024).toFixed(1)} KB/s per player`);
const r = matches[0].score();
const tags = matches.reduce((a, m) => a + m.players.reduce((b, p) => b + p.splats, 0), 0);
console.log(`combat: ${tags} tags in ${N} matches (${(tags / N).toFixed(1)} per match), bots up high ${(high / samples * 100).toFixed(1)}% of the time`);
if (tags === 0) { console.error('No tags at all: the benchmark is not measuring real combat.'); process.exitCode = 1; }
console.log('sample result', r.percent, 'painted', r.players.map(p => p.painted).join(','), 'splats', r.players.map(p => p.splats).join(','));
