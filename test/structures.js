// Structure levels: every ramp can be walked up, every deck can be swum up once painted,
// and you can jump back down. Also checks the two halves of each level mirror exactly.
import assert from 'node:assert';
import { buildStage, STAGES, PROP_HEIGHTS } from '../shared/stages.js';
import { buildNestGrid, stepMovement, collides, ejectFromWalls } from '../shared/sim.js';
import { MODES, CELL, PLAYER } from '../shared/config.js';

console.log('Structures');
const ok = n => console.log('  ✓ ' + n);
const DIR = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] };
const mk = (x, y, form = 0) => ({ x, y, z: 0, vz: 0, vx: 0, vy: 0, form, team: 0, char: 'kai', frog: 0, main: 'pistol', speedMul: 1 });
let ramps = 0, decks = 0;
for (const st of STAGES.filter(s => !s.classic && !s.event || s.id === 'workshop')) {
  for (const mode of ['1v1', '2v2', '4v4']) {
    const { w, h } = MODES[mode], b = buildStage(st.id, w, h);
    const world = { w, h, walls: b.walls, heights: b.heights, paint: new Uint8Array(w * h), nest: buildNestGrid(w, h, b.nests) };
    for (let i = 0, n = w * h; i < n; i++) assert.ok(b.walls[i] === b.walls[n - 1 - i] && Math.abs(b.heights[i] - b.heights[n - 1 - i]) < 1e-6, `${st.id} ${mode} is not mirrored`);
    b.nests.forEach((n, t) => { const q = mk((n.x + 0.5) * CELL, (n.y + 0.5) * CELL); q.team = t; assert.ok(!collides(world, q, q.x, q.y), `${st.id} ${mode}: nest is blocked`); });
    for (const r of b.props.filter(p => p.p === 'ramp')) {
      const [dx, dy] = DIR[r.dir], cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      // Start just off the low end, standing at the height the ramp starts from.
      const p = mk((cx - dx * (r.w / 2 + 1.5) * Math.abs(dx)) * CELL, (cy - dy * (r.h / 2 + 1.5) * Math.abs(dy)) * CELL);
      p.z = r.h0 || 0;
      if (collides(world, p, p.x, p.y)) continue;            // something else sits at the foot of this ramp
      let top = 0;
      for (let t = 0; t < 260; t++) { stepMovement(world, p, { mx: dx, my: dy }); top = Math.max(top, p.z); }
      assert.ok(top >= r.h1 - 0.01, `${st.id} ${mode}: ramp at ${r.x},${r.y} only reaches ${top.toFixed(2)} of ${r.h1}`);
      ramps++;
    }
    for (const d of b.props.filter(p => p.p === 'platform' && !p.hgt)) {
      const H = PROP_HEIGHTS.platform, y = (d.y + d.h / 2) * CELL;
      world.paint.fill(0);
      const walker = mk((d.x - 2) * CELL, y);
      if (collides(world, walker, walker.x, walker.y)) continue;
      for (let t = 0; t < 40; t++) stepMovement(world, walker, { mx: 1, my: 0 });
      assert.ok(walker.z < 0.01 && walker.x < d.x * CELL, `${st.id} ${mode}: walked straight onto a deck`);
      for (let t = 0; t < 12; t++) stepMovement(world, walker, { mx: 1, my: 0, j: t === 0 });
      assert.ok(walker.x < d.x * CELL, `${st.id} ${mode}: jumped onto a deck that should need a swim`);
      world.paint.fill(1);                                   // everything painted in your color
      const sw = mk((d.x - 2) * CELL, y, 1);
      let top = 0;
      for (let t = 0; t < 60 && sw.z < H - 0.01; t++) { stepMovement(world, sw, { mx: 1, my: 0 }); top = Math.max(top, sw.z); }
      assert.ok(top >= H - 0.01, `${st.id} ${mode}: could not swim up a painted deck (reached ${top.toFixed(2)})`);
      const down = Object.values(DIR).some(([ddx, ddy]) => { const q = { ...sw, form: 0 }; ejectFromWalls(world, q); for (let t = 0; t < 200 && q.z > 0; t++) stepMovement(world, q, { mx: ddx, my: ddy }); return q.z === 0; });
      assert.ok(down, `${st.id} ${mode}: could not get back down from a deck at ${d.x},${d.y} (${d.w}x${d.h}) from ${(sw.x / CELL).toFixed(1)},${(sw.y / CELL).toFixed(1)} z=${sw.z}`);
      decks++;
    }
  }
}
assert.ok(ramps > 40 && decks > 20, `too few ramps/decks checked: ${ramps}/${decks}`);
ok(`every level mirrors exactly and both nests are open`);
ok(`${ramps} ramps can be walked up`);
ok(`${decks} decks: too tall to walk or jump onto, swimmable once painted, and you can drop off`);
// A swimmer can hop.
{ const b = buildStage('warehouse', 92, 64), world = { w: 92, h: 64, walls: b.walls, heights: b.heights, paint: new Uint8Array(92 * 64).fill(1), nest: new Uint8Array(92 * 64) };
  const p = mk((b.nests[0].x + 0.5) * CELL, (b.nests[0].y + 0.5) * CELL, 1); stepMovement(world, p, { mx: 0, my: 0, j: true }); stepMovement(world, p, { mx: 0, my: 0, j: true });
  assert.ok(p.z > 0, 'swim hop did nothing'); ok('you can hop while swimming'); }
void PLAYER;
// Shots follow height: you can hit someone on a deck from the floor, and the other way round.
{
  const { Match } = await import('../shared/match.js');
  const lo = { main: 'soaker', sub: 'balloon', special: 'storm', char: 'kai' };
  const run = (shooterZ, targetZ) => {
    const m = new Match({ mode: '1v1', stageId: 'homeroom', players: [{ bot: true, name: 'a', loadout: lo }, { bot: true, name: 'b', loadout: lo }] });
    const [a, b] = m.players; for (const p of m.players) p.brain.think = () => {};
    m.world.walls.fill(0); m.world.heights.fill(0); m.world.nest.fill(0);
    a.x = 200; a.y = 200; a.z = shooterZ; b.x = 330; b.y = 200; b.z = targetZ; b.spawnShield = 0;
    const hp = b.hp;
    m.spawnShot(a, { ...m.players[0].g, proj: 'shot', speed: 8.5, damage: 30, splash: 1.5 }, 0, 330);
    for (let t = 0; t < 40; t++) { m.stepProjectiles(); a.z = shooterZ; b.z = targetZ; }
    return b.hp < hp;
  };
  assert.ok(run(0, 0), 'level shot missed'); assert.ok(run(0, 4.8), 'could not hit a player on a deck from the floor'); assert.ok(run(4.8, 0), 'could not hit a player on the floor from a deck');
  ok('shots hit across heights (floor to deck, deck to floor)');
}
// Nothing blocks you without being drawn, and no level loses big chunks of floor.
{
  let n = 0;
  for (const st of STAGES) for (const [mode, { w, h }] of Object.entries(MODES)) {
    const b = buildStage(st.id, w, h), drawn = new Uint8Array(w * h);
    for (const e of b.edgeBlocks) for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) drawn[y * w + x] = 1;
    for (const p of b.props) { if (p.floor) continue; for (let y = Math.floor(p.y); y < Math.ceil(p.y + p.h); y++) for (let x = Math.floor(p.x); x < Math.ceil(p.x + p.w); x++) if (x >= 0 && y >= 0 && x < w && y < h) drawn[y * w + x] = 1; }
    let ghost = 0, floor = 0;
    for (let i = 0; i < w * h; i++) { if (b.walls[i] && !drawn[i]) ghost++; if (!b.walls[i]) floor++; }
    assert.equal(ghost, 0, `${st.id} ${mode}: ${ghost} cells block movement with nothing drawn there`);
    assert.ok(floor / (w * h) > 0.5, `${st.id} ${mode}: only ${(floor / (w * h) * 100).toFixed(0)}% of the level is open floor`);
    n++;
  }
  ok(`no invisible walls and plenty of open floor on all ${n} level/size combinations`);
}
// Respawns drop you somewhere safe (not on top of enemies), and you can jump to a teammate.
{
  const { Match } = await import('../shared/match.js');
  const lo = { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' };
  const m = new Match({ mode: '2v2', stageId: 'docks', players: Array.from({ length: 4 }, (_, i) => ({ bot: true, name: 'b' + i, loadout: lo })) });
  for (const p of m.players) p.brain.think = () => {};
  const [a, mate, e1, e2] = m.players, nest = m.nests[0];
  // Enemies camp team 0's nest; a respawn must not land beside them.
  e1.x = (nest.x + 12) * CELL; e1.y = nest.y * CELL; e2.x = (nest.x + 10) * CELL; e2.y = (nest.y + 6) * CELL;
  for (let i = 0; i < 20; i++) {
    m.spawn(a, true);
    assert.ok(Math.min(Math.hypot(a.x - e1.x, a.y - e1.y), Math.hypot(a.x - e2.x, a.y - e2.y)) >= 150, 'respawned on top of an enemy');
    assert.ok(!m.world.walls[cellOf(m.world, a.x, a.y)], 'respawned inside something'); assert.ok(a.z > 5 && a.spawnShield >= 90);
  }
  ok('respawns land on open floor, away from enemies, with a shield');
  // Picking a teammate only works while you're waiting to respawn.
  mate.x = 600; mate.y = 400; a.alive = true;
  assert.equal(m.teleport(1, 2), false, 'jumped while alive');
  a.alive = false;
  assert.equal(m.teleport(1, 3), false, 'picked an enemy'); assert.equal(m.teleport(1, 2), true);
  m.spawn(a, true);
  assert.ok(Math.hypot(a.x - mate.x, a.y - mate.y) < 40, 'did not land beside the chosen teammate'); assert.ok(a.alive && a.z > 5);
  ok('during the respawn countdown you can pick a teammate to land beside (never an enemy, never while alive)');
}
function cellOf(w, x, y) { return Math.floor(y / CELL) * w.w + Math.floor(x / CELL); }
// Bridges: a true second layer. You can walk underneath, walk up the ramp onto the deck,
// cross it, and step off the side.
{
  let n = 0;
  for (const [id, mode] of [['docks', '1v1'], ['docks', '4v4'], ['junkyard', '2v2'], ['splatcity', 'career']]) {
    const { w, h } = MODES[mode], b = buildStage(id, w, h);
    const world = { w, h, walls: b.walls, heights: b.heights, upper: b.upper, paint: new Uint8Array(w * h), nest: new Uint8Array(w * h) };
    for (let i = 0, t = w * h; i < t; i++) assert.ok(Math.abs(b.upper[i] - b.upper[t - 1 - i]) < 1e-6, `${id} ${mode}: bridges are not mirrored`);
    const br = b.props.find(p => p.p === 'bridge'); assert.ok(br, `${id} ${mode}: no bridge`);
    const alongX = br.w >= br.h, H = br.hgt;
    // Underneath: start beside the deck at floor level and walk straight across under it.
    const cx = (br.x + br.w / 2) * CELL, cy = (br.y + br.h / 2) * CELL;
    const under = alongX ? mk(cx, (br.y - 3) * CELL) : mk((br.x - 3) * CELL, cy);
    for (let t = 0; t < 80; t++) stepMovement(world, under, alongX ? { mx: 0, my: 1 } : { mx: 1, my: 0 });
    assert.ok(under.z === 0 && (alongX ? under.y > (br.y + br.h + 1) * CELL : under.x > (br.x + br.w + 1) * CELL), `${id} ${mode}: could not walk under the bridge`);
    // On top: up a ramp, then across the deck.
    const r = b.props.find(p => p.p === 'ramp' && p.h1 === H); assert.ok(r, `${id} ${mode}: bridge has no ramp`);
    const [dx, dy] = DIR[r.dir], rc = [(r.x + r.w / 2), (r.y + r.h / 2)];
    const p = mk((rc[0] - dx * (r.w / 2 + 1.5) * Math.abs(dx)) * CELL, (rc[1] - dy * (r.h / 2 + 1.5) * Math.abs(dy)) * CELL);
    let onDeck = 0;
    for (let t = 0; t < 400; t++) { stepMovement(world, p, { mx: dx, my: dy }); const ci = Math.floor(p.y / CELL) * w + Math.floor(p.x / CELL); if (b.upper[ci] && !b.walls[ci] && Math.abs(p.z - H) < 0.01) onDeck++; }
    assert.ok(onDeck > 20, `${id} ${mode}: could not walk up the ramp and along the deck (${onDeck} ticks on it)`);
    // Off the side: back to the floor.
    const q = mk(cx, cy); q.z = H;
    for (let t = 0; t < 120; t++) stepMovement(world, q, alongX ? { mx: 0, my: 1 } : { mx: 1, my: 0 });
    assert.equal(q.z, 0, `${id} ${mode}: stepping off the bridge did not drop to the floor`);
    n++;
  }
  ok(`${n} bridges: walk under, walk up and across, step off the side`);
}
// The game screen must hand the level's border pieces to the renderer (it once didn't, so
// everything cut out of a level's outline blocked you while looking like plain floor).
{
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../public/js/game3d.js', import.meta.url), 'utf8');
  assert.ok(/edgeBlocks:\s*built\.edgeBlocks/.test(src), 'game3d.js does not pass edgeBlocks to the level renderer');
  ok('the match screen draws every border piece of the level');
}
// Interactive things: bounce pads, speed strips, conveyor belts, grates, paint barrels, the totem.
{
  const { Match } = await import('../shared/match.js');
  const lo = { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' };
  const mk = (stage, mode = '2v2') => { const m = new Match({ mode, stageId: stage, players: Array.from({ length: mode === '2v2' ? 4 : 2 }, (_, i) => ({ bot: true, name: 'b' + i, loadout: lo })) }); for (const p of m.players) p.brain.think = () => {}; return m; };
  const pl = (o) => ({ z: 0, vz: 0, form: 0, team: 0, char: 'kai', frog: 0, main: 'pistol', ...o });
  // Pad: launches you high enough to reach a deck or bridge.
  { const m = mk('warehouse'), pad = m.world.pads[0], p = pl({ x: pad.x, y: pad.y });
    let top = 0; for (let t = 0; t < 50; t++) { stepMovement(m.world, p, { mx: 0, my: 0, a: 0 }); top = Math.max(top, p.z); }
    assert.ok(top > 6.5, `bounce pad only reached ${top.toFixed(1)}`); }
  // Strip: swimming on it is faster.
  { const m = mk('warehouse'), w = m.world; w.paint.fill(1);
    let i = -1; for (let k = 0; k < w.strip.length; k++) { if (!w.strip[k] || w.walls[k]) continue; const x = (k % w.w + 0.5) * CELL, y = (Math.floor(k / w.w) + 0.5) * CELL; if (!collides(w, pl({ x, y, form: 1 }), x, y) && !collides(w, pl({ x, y, form: 1 }), x + 30, y)) { i = k; break; } }
    const sx = (i % w.w + 0.5) * CELL, sy = (Math.floor(i / w.w) + 0.5) * CELL, run = () => { const p = pl({ x: sx, y: sy, form: 1 }); for (let t = 0; t < 3; t++) stepMovement(w, p, { mx: 1, my: 0 }); return p.x - sx; };
    const fast = run(), save = w.strip; w.strip = new Uint8Array(save.length); const slow = run(); w.strip = save;
    assert.ok(fast > slow * 1.4, `speed strip: ${fast.toFixed(1)} vs ${slow.toFixed(1)}`); }
  // Belt: standing still, it carries you along.
  { const m = mk('warehouse'), w = m.world; let i = -1; for (let k = 0; k < w.belt.length; k++) { if (w.belt[k] !== 1) continue; const x = (k % w.w + 0.5) * CELL, y = (Math.floor(k / w.w) + 0.5) * CELL; if (!collides(w, pl({ x, y }), x, y) && !collides(w, pl({ x, y }), x + 40, y)) { i = k; break; } }
    const p = pl({ x: (i % w.w + 0.5) * CELL, y: (Math.floor(i / w.w) + 0.5) * CELL }), x0 = p.x;
    for (let t = 0; t < 30; t++) stepMovement(w, p, { mx: 0, my: 0 }); assert.ok(p.x - x0 > 20, 'conveyor belt did not carry a player'); }
  // Grate: a walker stands on it, a swimmer drops through.
  { const m = mk('docks'), w = m.world, i = w.grate.findIndex(v => v), at = { x: (i % w.w + 0.5) * CELL, y: (Math.floor(i / w.w) + 0.5) * CELL, z: 6 };
    const walker = pl({ ...at }), swimmer = pl({ ...at, form: 1 });
    for (let t = 0; t < 60; t++) { stepMovement(w, walker, { mx: 0, my: 0 }); stepMovement(w, swimmer, { mx: 0, my: 0 }); }
    assert.ok(walker.z === 6 && swimmer.z === 0, `grate: walker ${walker.z}, swimmer ${swimmer.z}`); }
  // Barrel: bursts into the last hitter's paint and comes back after 25 seconds.
  { const m = mk('warehouse'), o = m.objs.find(x => x.t === 'barrel'), s = m.players[0];
    for (let n = 0; n < 10 && o.hp > 0; n++) m.hitObj(o.x, o.y, 1.8, 30, s, s.team);
    assert.equal(o.hp, 0); assert.equal(m.world.paint[Math.floor(o.y / CELL + 3) * m.world.w + Math.floor(o.x / CELL)], s.team + 1, 'barrel burst did not paint the hitter\'s color');
    for (let t = 0; t < 25 * 30; t++) m.stepObjects(); assert.equal(o.hp, o.max, 'barrel did not come back'); }
  // Totem: breaking it gives your team its sprinkler for 15 seconds, then it resets.
  { const m = mk('splatcity', '1v1'), o = m.objs.find(x => x.t === 'totem'), s = m.players[0];
    assert.equal(o.x, m.world.w * CELL / 2, 'totem is not dead centre');
    for (let n = 0; n < 10 && o.hp > 0; n++) m.hitObj(o.x, o.y, 1.8, 30, s, s.team);
    assert.equal(o.capTeam, s.team); const before = m.world.paint.reduce((a, v) => a + (v === s.team + 1), 0);
    for (let t = 0; t < 15 * 30; t++) m.stepObjects();
    assert.ok(m.world.paint.reduce((a, v) => a + (v === s.team + 1), 0) - before > 100, 'sprinkler barely painted'); assert.equal(o.capTeam, -1, 'totem did not reset'); }
  ok('bounce pads, speed strips, belts, grates, paint barrels and the plaza totem all work');
}
