// Game feel (Round 9): the server rules that let your own screen draw a dart the moment you fire,
// the input backlog that used to add a permanent delay, fast darts vs thin walls, and the jump arc.
// Run: node test/feel.js
import { Match } from '../shared/match.js';
import { shotRoll, stepVertical, JUMP } from '../shared/sim.js';
import { MAINS, TICK_RATE } from '../shared/config.js';

let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failures++; };
const make = () => {
  const m = new Match({
    mode: '1v1', stageId: 'homeroom', seconds: 60, countdown: 0,
    players: [
      { name: 'me', loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' }, conn: { send() {} } },
      { bot: true, name: 'b', loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'dex' } },
    ],
  });
  m.players[1].brain.think = () => { m.players[1].input = { mx: 0, my: 0, a: 0 }; };
  if (m.state === 'countdown') { m.state = 'play'; m.cdLeft = 0; }
  return m;
};

console.log('Game feel');
{
  // 1. A backlog of inputs drains instead of sitting there as permanent delay.
  const m = make(), p = m.players[0];
  let seq = 0;
  for (let i = 0; i < 8; i++) m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0 });   // a burst (e.g. after a hiccup)
  const lens = [];
  for (let t = 0; t < 40; t++) { m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0 }); m.step(); lens.push(p.inQ.length); }
  ok(Math.max(...lens.slice(-15)) <= 2, `a stuck backlog drains (queue over the last half second: ${Math.max(...lens.slice(-15))}, was ${lens[0]})`);
  ok(p.lastSeq >= seq - 2, 'and the server is working on inputs no more than 2 behind');
}
{
  // 2. A person's shot uses the spread their own screen predicted (from the input number).
  const m = make(), p = m.players[0];
  p.ink = p.inkMax; p.cooldown = 0;
  const seen = [];
  let seq = 100;
  for (let t = 0; t < 12; t++) {
    const s = ++seq;
    const before = new Set(m.projectiles.map(x => x.id));
    m.setInput(1, { s, mx: 0, my: 0, a: 0.5, pt: 0.05, f: true });
    m.step();
    for (const pr of m.projectiles) if (!before.has(pr.id) && pr.owner === p) seen.push({ s, ang: Math.atan2(pr.vy, pr.vx), mine: pr.mine });
  }
  const g = MAINS.pistol;
  ok(seen.length >= 3, `the pistol fired ${seen.length} times in 12 ticks`);
  ok(seen.every(x => Math.abs(x.ang - (0.5 + (shotRoll(x.s) - 0.5) * 2 * g.spread)) < 1e-9), 'every dart flies at exactly the angle the shooter\'s screen predicted');
  ok(seen.every(x => x.mine), 'and is marked as the shooter\'s own (so their screen hides the server copy)');
  // Several inputs in one tick: each one reloads and can fire, like movement (no batch skips a shot).
  const m2 = make(), q = m2.players[0]; q.ink = q.inkMax; q.cooldown = 0;
  let n = 0; for (let i = 0; i < 4; i++) m2.setInput(1, { s: 500 + i, mx: 0, my: 0, a: 0, pt: 0, f: true });
  const b4 = m2.projectiles.length; m2.step(); n = m2.projectiles.filter(x => x.owner === q).length - 0; void b4;
  ok(n === 1 || n === 2, `4 inputs arriving at once fire on the same inputs the shooter's screen did (${n} dart(s), pistol reloads every ${g.cooldown})`);
  ok(m2.projectiles.some(x => x.owner === q && Math.abs(Math.atan2(x.vy, x.vx) - (shotRoll(500) - 0.5) * 2 * g.spread) < 1e-9), 'the first dart comes from the first input');
}
{
  // 3. Fast darts can't skip through a one-cell wall.
  const m = make(), w = m.world, p = m.players[0];
  const cx = Math.floor(p.x / 8) + 6, cy = Math.floor(p.y / 8);
  for (let y = cy - 3; y <= cy + 3; y++) { const i = y * w.w + cx; w.walls[i] = 1; w.heights[i] = 6; }
  let through = 0;
  for (const main of ['pistol', 'tank', 'soaker']) {
    const g = MAINS[main];
    for (let k = 0; k < 20; k++) {
      const pr = { id: 9000 + k, k: g.proj, owner: p, team: p.team, g, x: p.x + 10, y: p.y + (k % 5) - 2, h: 1.8, h0: 1.8, trav: 10, vx: g.speed, vy: 0, left: g.range, sl: 0 };
      m.projectiles = [pr];
      for (let t = 0; t < 30 && m.projectiles.length; t++) { m.stepProjectiles(); if (m.projectiles[0] && m.projectiles[0].x > (cx + 1) * 8) { through++; break; } }
    }
  }
  ok(through === 0, `fast darts stop at a one-cell wall (${through} of 60 got through)`);
}
{
  // 4. Jump: same height as before, quicker landing (falls 1.35x faster than it rises).
  const world = { w: 4, h: 4, walls: new Uint8Array(16), heights: new Float32Array(16) };
  const p = { x: 12, y: 12, z: 0, vz: 0, form: 0 };
  let top = 0, up = 0, air = 0;
  stepVertical(world, p, { j: true, mx: 0, my: 0 });
  for (let t = 0; t < 120 && (p.z > 0 || t === 0); t++) { air++; if (p.vz > 0) up++; top = Math.max(top, p.z); stepVertical(world, p, { j: false, mx: 0, my: 0 }); }
  const oldTop = JUMP.vel * JUMP.vel / (2 * JUMP.gravity);
  ok(Math.abs(top - oldTop) < 0.4, `jump height unchanged (${top.toFixed(2)} vs ${oldTop.toFixed(2)})`);
  ok(air - up < up, `the fall (${((air - up) / TICK_RATE).toFixed(2)} s) is quicker than the rise (${(up / TICK_RATE).toFixed(2)} s)`);
}
{
  // 5. Dart reload (Round 11): a mag of darts, then a reload you can't shoot through.
  const m = make(), p = m.players[0], g = MAINS.pistol;
  m.stationAt = () => null; m.surge = () => false;                     // away from the crates, not the final minute
  p.ink = p.inkMax; p.cooldown = 0; p.reload = 0;
  const seen = new Set(), shots = () => { let n = 0; for (const x of m.projectiles) if (x.owner === p && !seen.has(x.id)) { seen.add(x.id); n++; } return n; };
  let fired = 0, seq = 1000, t = 0;
  for (; t < 400 && !p.reload; t++) { m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0, f: true }); m.step(); fired += shots(); }
  ok(fired === g.mag, `the Spitfire fires its whole mag, ${g.mag} darts, then reloads by itself (fired ${fired})`);
  ok(m.events.some(e => e.e === 'reload' && e.s === 1) || p.reload > 0, 'an empty mag starts a reload');
  let during = 0, ticks = 0;
  while (p.reload > 0 && ticks < 200) { m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0, f: true }); m.step(); ticks++; const n = shots(); if (p.reload > 0) during += n; }
  ok(during === 0, 'holding the trigger during the reload fires nothing');
  ok(Math.abs(ticks - g.reload) <= 2 && p.ink >= p.inkMax - g.cost - 1e-9, `the reload takes ${(ticks / TICK_RATE).toFixed(2)} s and fills the mag`);
  // R reloads a part-empty mag; an ammo crate does it twice as fast.
  p.ink = p.inkMax / 2; m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0, r: true }); m.step();
  ok(p.reload > 0, 'R starts a reload with a part-empty mag');
  const st = { id: 0 }; m.stationAt = () => st; let tc = 0;
  while (p.reload > 0 && tc < 200) { m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0 }); m.step(); tc++; }
  ok(tc <= Math.ceil(g.reload / 2) + 1, `at an ammo crate it takes ${(tc / TICK_RATE).toFixed(2)} s`);
  // Shooting at your own ammo crate doesn't keep interrupting you with reloads.
  p.ink = p.inkMax; p.cooldown = 0; fired = 0;
  for (let i = 0; i < 12; i++) { m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0, f: true }); m.step(); fired += shots(); }
  ok(fired >= 4 && !p.reload, `firing while standing at an ammo crate keeps firing (${fired} darts in 12 ticks)`);
}
console.log(failures ? `${failures} check(s) failed` : 'All game-feel checks passed');
process.exit(failures ? 1 : 0);
