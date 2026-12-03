// Checks that the player's own predicted position stays in sync with the
// server when inputs arrive in uneven bursts (like a phone or throttled tab).
// Any disagreement shows up on screen as "shaking". Run: node test/prediction.js
import { Match } from '../shared/match.js';
import { stepMovement, stepMoveState, ejectFromWalls, buildNestGrid } from '../shared/sim.js';
import { maxHpFor } from '../shared/config.js';

const m = new Match({
  mode: '1v1', stageId: 'homeroom', seconds: 60,
  players: [
    { name: 'me', loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' }, conn: { send() {} } },
    { bot: true, name: 'b', loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'dex' } },
  ],
});
m.players[1].brain.think = () => { m.players[1].input = { mx: 0, my: 0, a: 0 }; };   // keep the bot still

const sp = m.players[0];
// Client-side copy of the world and of "me".
const world = { w: m.world.w, h: m.world.h, walls: m.world.walls, paint: m.world.paint, nest: buildNestGrid(m.world.w, m.world.h, m.nests) };
const me = { x: sp.x, y: sp.y, team: sp.team, char: sp.char, main: sp.main, form: 0, frog: 0, dashT: 0, dashCd: 0, prevDs: false, speedMul: 1, maxHp: maxHpFor(sp.char) };
const predict = inp => { stepMoveState(world, me, inp); stepMovement(world, me, inp); ejectFromWalls(world, me); };

let seq = 0, pending = [], worst = 0, sumErr = 0, samples = 0;
let rnd = 7; const r = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
const outbox = [];
for (let tick = 0; tick < 900; tick++) {
  // Client produces one input per tick, but delivery happens in random bursts.
  const ang = Math.sin(tick / 40) * 2;
  const inp = { s: ++seq, mx: Math.cos(ang), my: Math.sin(ang), a: ang, f: false, n: tick % 200 > 150, ds: tick % 97 === 0 };
  predict(inp); pending.push(inp); outbox.push(inp);
  if (r() < 0.45) { for (const x of outbox.splice(0)) m.setInput(1, x); }   // bursty delivery
  m.step();
  if (tick % 2 === 0) {
    // Snapshot: reset to server state at the acked input, replay the rest (what game3d.js does).
    const before = { x: me.x, y: me.y };
    me.x = sp.x; me.y = sp.y; me.dashT = sp.dashT; me.dashCd = sp.dashCd; me.form = sp.form; me.prevDs = false; me.slx = sp.slx; me.sly = sp.sly; me.slideHalf = sp.slideHalf; me.speedMul = sp.speedMul; me.slowed = sp.slowed; me.mvx = sp.mvx; me.mvy = sp.mvy;
    pending = pending.filter(p => p.s > sp.lastSeq);
    for (const p of pending) predict(p);
    const err = Math.hypot(before.x - me.x, before.y - me.y);
    worst = Math.max(worst, err); sumErr += err; samples++;

  }
}
const avg = sumErr / samples;
console.log(`prediction correction: average ${avg.toFixed(2)} px, worst ${worst.toFixed(2)} px`);
const ok = avg < 0.3 && worst < 15;   // old code: avg ~1.2 px with 26 px jumps (visible shaking)
console.log(ok ? 'PASS: no visible shaking' : 'FAIL: player would visibly shake');
process.exit(ok ? 0 : 1);
