// Hill Yeah with eight bots: how much of the time is anyone actually holding the hill?
//   node scripts/hill.js [stages]
import { Match } from '../shared/match.js';
import { STAGES } from '../shared/stages.js';
const pick = a => a[Math.floor(Math.random() * a.length)];
const lo = () => ({ main: pick(['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket', 'bubbler']), sub: 'balloon', special: 'storm', char: 'kai' });
let n = 0, inHill = 0, alive = 0, empty = 0, ticks = 0, contested = 0; const res = [];
for (const st of STAGES.filter(s => !s.career && !s.event).slice(0, Number(process.argv[2] || 8))) {
  const m = new Match({ mode: 'hill', stageId: st.id, players: Array.from({ length: 8 }, (_, k) => ({ bot: true, name: 'b' + k, loadout: lo() })) });
  m.broadcastSnapshot = () => { m.paintDiff = []; m.events = []; };
  while (m.state === 'play') { m.step(); if (m.hill) { ticks++; const ins = m.players.filter(p => p.alive && Math.hypot(p.x - m.hill.x, p.y - m.hill.y) < m.hill.r); inHill += ins.length; alive += m.players.filter(p => p.alive).length; if (!ins.length) empty++; if (new Set(ins.map(p => p.team)).size > 1) contested++; } }
  res.push(`${st.id} ${m.result.scores.join('-')}`); n++;
}
console.log(res.join(' | ')); console.log(`bots in the hill: ${(inHill / alive * 100).toFixed(0)}% of living bots · hill empty ${(empty / ticks * 100).toFixed(0)}% of the time · contested ${(contested / ticks * 100).toFixed(0)}%`);
