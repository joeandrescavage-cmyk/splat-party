// Game feel (Round 9): the server rules that let your own screen draw a dart the moment you fire,
// the input backlog that used to add a permanent delay, fast darts vs thin walls, and the jump arc.
// Run: node test/feel.js
import { Match } from '../shared/match.js';
import { shotRoll, stepVertical, JUMP, stepTrigger } from '../shared/sim.js';
import { MAINS, TICK_RATE, PLAYER, CELL } from '../shared/config.js';
const PLAYER_STATION = PLAYER.stationRadius;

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
{
  // 6. Inputs arriving in a bunch (Round 13): the server runs trigger and reload per input, in order,
  // with the same rules as the shooter's screen (stepTrigger), so both see the same darts and reloads.
  const run = (batches, main = 'pistol') => {
    const m = make(), p = m.players[0], g = MAINS[main];
    p.main = main; m.stationAt = () => null; m.surge = () => false;
    p.ink = p.inkMax * 0.3; p.cooldown = 0; p.reload = 0; p.lastShot = undefined;
    const c = { ink: p.ink, reload: 0, reloadT: 1, lastShot: undefined, cooldown: 0 };
    const srv = [], cli = [], seen = new Set();
    let seq = 5000;
    for (const batch of batches) {
      const ids = [];
      for (const b of batch) {
        const mv = { s: ++seq, mx: 0, my: 0, a: 0, pt: 0, f: !!b.f, r: !!b.r };
        ids.push(mv.s); m.setInput(1, mv);
        const ev = stepTrigger(c, { f: mv.f, r: mv.r }, { g, inkMax: p.inkMax, now: mv.s, rate: 1, station: false, form: 0, free: false, next: g.cost,
          fire: () => { if (c.cooldown > 0 || c.ink < g.cost - 1e-6) return; c.ink = Math.max(0, c.ink - g.cost); c.cooldown = g.cooldown; cli.push('dart@' + mv.s); } });
        if (ev === 1) cli.push('reload@' + mv.s);
      }
      p.inTokens = 6; m.events = [];
      m.step();
      for (const x of m.projectiles) if (x.owner === p && !seen.has(x.id)) { seen.add(x.id); srv.push('dart@' + x.seq); }
      if (m.events.some(e => e.e === 'reload' && e.p === p.id && e.s === 1)) srv.push('reload@' + p.lastSeq + '?');
    }
    return { srv, cli, p };
  };
  const F = { f: true }, R = { r: true }, N = {};
  const a = run([[F, F, R], [N, N, N, N]]);
  const darts = l => l.filter(x => x.startsWith('dart')).join(' ');
  ok(darts(a.srv) === darts(a.cli) && darts(a.cli).split(' ').length === 1, `[fire, fire, reload] in one bunch: same darts on both (${darts(a.cli)}; the 2nd input is inside the reload time)`);
  ok(a.p.reload > 0, 'and the reload still starts on the 3rd input');
  const b = run([[R, F], [F, F]]);
  ok(darts(b.srv) === darts(b.cli) && darts(b.cli) === '', `[reload, fire]: no darts on either (${darts(b.cli) || 'none'})`);
  const many = Array.from({ length: 48 }, () => F), bunches = Array.from({ length: 12 }, (_, i) => many.slice(i * 4, i * 4 + 4));
  const c2 = run(bunches);
  ok(darts(c2.srv) === darts(c2.cli), `firing until empty in bunches of 4: same darts (${darts(c2.cli).split(' ').length})`);
  ok(c2.p.reload > 0 && c2.cli.some(x => x.startsWith('reload')), 'and both start the reload on the input that emptied the mag');
  for (const main of ['soaker', 'tank', 'bubbler']) {
    const r = run(bunches, main);
    ok(darts(r.srv) === darts(r.cli), `${MAINS[main].name}: server and screen agree in bunches (${darts(r.cli).split(' ').filter(Boolean).length} darts)`);
  }
}
{
  // 7. Reload edge cases (Round 13): giant blaster, Stomper Mech, sprint, Sugar Rush, death and respawn.
  const mk = () => { const m = make(), p = m.players[0]; m.stationAt = () => null; m.surge = () => false; p.cooldown = 0; return { m, p }; };
  let seq = 9000;
  const tick = (m, mv = {}) => { m.setInput(1, { s: ++seq, mx: 0, my: 0, a: 0, ...mv }); m.step(); };
  { const { m, p } = mk(); p.ink = 10; p.reload = 30; p.reloadT = 36; p.giant = 60; tick(m, { f: true });
    ok(p.reload === 0 && p.ink === p.inkMax, 'the giant blaster cancels a reload and never runs dry'); }
  { const { m, p } = mk(); p.ink = 10; p.reload = 30; p.frog = 60; tick(m);
    ok(p.reload === 0 && p.ink === p.inkMax, 'riding the Stomper Mech: no reload, full mag'); }
  { const { m, p } = mk(); p.ink = 0; p.reload = 10; p.reloadT = 36; p.form = 1;
    for (let i = 0; i < 12; i++) tick(m, { n: true, mx: 1 });
    ok(p.reload === 0 && p.ink === p.inkMax, 'a reload keeps going while you sprint'); }
  { const { m, p } = mk(); p.ink = 0; p.reload = 10; p.reloadT = 36; p.form = 2; p.rushT = 20;
    for (let i = 0; i < 12; i++) tick(m);
    ok(p.reload === 0 && p.ink === p.inkMax, 'and during a Sugar Rush'); }
  { const { m, p } = mk(); p.ink = 3; p.reload = 20; p.reloadT = 36; m.spawn(p, true);
    ok(p.reload === 0 && p.ink === p.inkMax, 'respawning gives a full mag and no reload'); }
  for (const main of ['pistol', 'soaker', 'tank', 'bubbler', 'bucket']) {
    const { m, p } = mk(); p.main = main; p.ink = p.inkMax; const g = MAINS[main]; let fired = 0; const seen = new Set();
    for (let i = 0; i < 400 && !p.reload; i++) { tick(m, { f: true, d: 80 }); for (const x of m.projectiles) if (x.owner === p && !seen.has(x.id)) { seen.add(x.id); fired++; } }
    let t = 0; while (p.reload > 0 && t < 200) { tick(m); t++; }
    ok(fired === g.mag && Math.abs(t - g.reload) <= 1 && p.ink === p.inkMax, `${g.name}: ${fired}/${g.mag} darts, then a ${(t / TICK_RATE).toFixed(1)} s reload`);
  }
}
{
  // 8. Each input is one unit: move, then fire from there (Round 14). A bunch of inputs handled in one
  // tick must give the same darts, from the same places, as the same inputs one per tick (which is
  // what the shooter's screen predicted).
  const play = (inputs, bunched, setup) => {
    const m = make(), p = m.players[0]; m.surge = () => false;
    p.cooldown = 0; p.ink = p.inkMax; p.reload = 0; setup?.(m, p);
    const darts = [], ss = m.spawnShot.bind(m);
    m.spawnShot = (q, ...a) => { const r = ss(q, ...a); if (q === p && r) darts.push(`${p.input.seq}@${r.x.toFixed(2)},${r.y.toFixed(2)}`); return r; };
    let seq = 20000; const msgs = inputs.map(i => ({ s: ++seq, mx: 0, my: 0, a: 0, pt: 0, ...i }));
    if (bunched) { for (const x of msgs) m.setInput(1, x); p.inTokens = 6; m.step(); }
    else for (const x of msgs) { m.setInput(1, x); m.step(); }
    return { darts: darts.join(' '), reload: +p.reload.toFixed(3), ink: +p.ink.toFixed(3), x: +p.x.toFixed(2), y: +p.y.toFixed(2) };
  };
  const same = (inputs, setup) => { const a = play(inputs, true, setup), b = play(inputs, false, setup); return { ok: JSON.stringify(a) === JSON.stringify(b), a, b }; };
  let r = same([{ mx: 1, f: true }, { my: 1, f: true }, { mx: 1, n: true }], (m, p) => { MAINS.pistol.cooldown = 1; });
  MAINS.pistol.cooldown = 3;
  ok(r.ok && r.a.darts.split(' ').length === 2, `[move+fire, strafe+fire, sprint] in one bunch: both darts leave from where the player was on that input (${r.a.darts})`);
  r = same([{ mx: 1, n: true }, { mx: 1, n: true }, { mx: 1, f: true }, { mx: 1, f: true }]);
  ok(r.ok, `[sprint, sprint, fire, fire]: same darts either way (${r.a.darts || 'none'})`);
  // Crossing the edge of an ammo crate's ring mid-bunch: the reload runs fast only for the inputs inside it.
  const edge = (m, p) => { const st = m.stations[0]; p.x = st.x + PLAYER_STATION - 3; p.y = st.y; p.z = 0; p.ink = 0; p.reload = 30; p.reloadT = 36; };
  r = same([{ mx: 1 }, { mx: 1 }, { mx: 1 }, { mx: 1 }], edge);
  const inside = play([{}, {}, {}, {}], true, edge), outside = play([{}, {}, {}, {}], true, (m, p) => { edge(m, p); p.x += 40; });
  ok(r.ok && r.a.reload > inside.reload && r.a.reload < outside.reload, `walking out of an ammo crate ring mid-bunch: reload left ${r.a.reload} (all inside ${inside.reload}, all outside ${outside.reload}), same as one input per tick (${r.b.reload})`);
}
{
  // 9. No lock-on for players who send their pitch (Round 14): the dart flies the line the shooter's
  // screen drew, wherever the target has run to in the 120-150 ms the input took to arrive.
  const path = (h0, pt, u) => h0 + Math.tan(pt) * u - 0.0016 * u * u;      // the client's dartPos()
  let worst = 0, bent = 0, n = 0;
  for (const tz of [0, 2.5, 5]) for (const lag of [4, 5]) for (const pt of [-0.08, 0, 0.12]) {
    const m = make(), p = m.players[0], q = m.players.find(x => x.squad !== p.squad); m.surge = () => false;
    for (const o of m.players) if (o !== p && o !== q) o.alive = false;
    p.cooldown = 0; p.ink = p.inkMax; p.reload = 0;
    const a = 0.3, x0 = p.x, y0 = p.y, h0 = (p.z || 0) + 1.8;
    // The target runs across the crosshair, a little off the line, at its own height.
    const put = t => { q.x = p.x + Math.cos(a + 0.1) * 150 + t * 4; q.y = p.y + Math.sin(a + 0.1) * 150 - t * 3; q.z = tz; q.vz = 0; q.alive = true; q.input = { mx: 0, my: 0 }; };
    for (let t = 0; t < lag; t++) { put(t); m.setInput(1, { s: 30000 + t, mx: 0, my: 0, a, pt }); m.step(); p.x = x0; p.y = y0; }
    put(lag); const before = new Set(m.projectiles.map(x => x.id));
    m.setInput(1, { s: 30100, mx: 0, my: 0, a, pt, f: true, d: 400 }); m.step(); p.x = x0; p.y = y0;
    const pr = m.projectiles.find(x => x.owner === p && !before.has(x.id));
    if (!pr) { ok(false, `no dart at height ${tz}, lag ${lag}`); continue; }
    if (pr.dT !== undefined) bent++;
    const ang = a + (shotRoll(30100) - 0.5) * 2 * MAINS[p.main].spread;      // what the screen rolled for this input
    for (let t = 0; t < 12 && m.projectiles.includes(pr); t++) {
      const along = Math.hypot(pr.x - x0, pr.y - y0);
      worst = Math.max(worst, Math.abs(pr.h - path(h0, pt, along / CELL)), Math.abs(Math.atan2(pr.y - y0, pr.x - x0) - ang) * along);
      n++; put(lag + t + 1); m.step(); p.x = x0; p.y = y0;
    }
  }
  ok(bent === 0 && n > 50 && worst < 0.05, `darts with a pitch never bend toward a moving target: ${n} samples at 3 heights and 133-167 ms lag, worst gap from the predicted line ${worst.toFixed(4)}`);
  // Bots (no pitch) keep the soft lock-on.
  const m = make(), p = m.players[0], q = m.players.find(x => x.squad !== p.squad);
  q.x = p.x + 150; q.y = p.y + 8; q.z = 4; q.alive = true;
  const pr = m.spawnShot({ ...p, input: {} }, MAINS.pistol, 0, MAINS.pistol.range);
  ok(pr.dT !== undefined && Math.abs(pr.hT - 5.8) < 1e-6, 'bots and old clients (no pitch) still get the soft lock-on');
}
{
  // 10. A new blaster (Hand-Me-Downs) landing in the same snapshot as a correction (Round 14): the
  // screen switches blaster first, takes the server's dart count, then replays the inputs still in
  // flight with the NEW blaster. It must end where the server ends once those inputs arrive.
  const m = make(), p = m.players[0]; m.stationAt = () => null; m.surge = () => false;
  p.main = 'pistol'; p.ink = p.inkMax * 0.2; p.cooldown = 0; p.reload = 0;
  let seq = 40000; const sent = [];
  const send = f => { const mv = { s: ++seq, mx: 0, my: 0, a: 0, pt: 0, f }; sent.push(mv); return mv; };
  const feed = mv => { m.setInput(1, mv); m.step(); };
  for (let i = 0; i < 6; i++) feed(send(true));
  // The tag that hands over the next blaster happens on the server now; 5 more inputs are in flight.
  p.main = 'soaker'; p.cooldown = 8; p.ink = p.inkMax; p.reload = 0; p.reloadT = 0;
  const ack = seq, snap = { ink: p.ink, reload: p.reload, reloadT: p.reloadT || 1, lastShot: p.lastShot, cooldown: p.cooldown };
  const flight = Array.from({ length: 5 }, () => send(true));
  for (let i = 0; i < 9; i++) flight.push(send(true));
  // Screen: regun first, then sync + replay.
  const g = MAINS.soaker, c = { ...snap }; let darts = 0;
  for (const mv of flight) stepTrigger(c, mv, { g, inkMax: p.inkMax, now: mv.s, rate: 1, station: false, form: 0, free: false, next: g.cost,
    fire: () => { if (c.cooldown > 0 || c.ink < g.cost - 1e-6) return; c.ink = Math.max(0, c.ink - g.cost); c.cooldown = g.cooldown; darts++; } });
  const before = new Set(m.projectiles.map(x => x.id)); let real = 0;
  for (const mv of flight) { feed(mv); for (const x of m.projectiles) if (x.owner === p && !before.has(x.id)) { before.add(x.id); real++; } }
  ok(Math.abs(c.ink - p.ink) < 1e-6 && c.cooldown === p.cooldown && Math.abs(c.reload - p.reload) < 1e-6 && darts === real && real > 0,
    `new blaster + correction in one snapshot: screen and server agree after the inputs in flight (${real} darts, ${Math.round(p.ink / g.cost)} left)`);
}
console.log(failures ? `${failures} check(s) failed` : 'All game-feel checks passed');
process.exit(failures ? 1 : 0);
