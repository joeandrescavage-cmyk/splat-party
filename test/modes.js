// Game modes: Team Soak, Every Kid for Themselves, Soggy Zombies, Quack Attack.
import assert from 'node:assert';
import { Match } from '../shared/match.js';
import { MODES, ZOMBIE, DUCK, PLAYER, STREAK, WEATHER, pickWeather, HILL, LADDER, LADDER_TAGS, TICK_RATE, OVERTIME_SECONDS } from '../shared/config.js';

console.log('Modes');
const ok = n => console.log('  ✓ ' + n);
const lo = { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' };
const mk = mode => {
  const m = new Match({ mode, stageId: 'homeroom', players: Array.from({ length: MODES[mode].perTeam * 2 }, (_, i) => ({ bot: true, name: 'b' + i, loadout: lo })) });
  for (const p of m.players) { p.brain.think = () => { p.input = { mx: 0, my: 0, a: 0, f: false, n: false, sb: false, sp: false }; }; p.spawnShield = 0; }
  return m;
};
const soak = (m, v, by) => { v.spawnShield = 0; m.damage(v, 999, by); };

{ // Team Soak: a soak scores for the soaker's team; hitting the target ends the match.
  const m = mk('soak'), [a] = m.players, b = m.players.find(p => p.team === 1);
  soak(m, b, a);
  assert.deepStrictEqual(m.scores, [1, 0]);
  const mate = m.players.find(p => p.team === 0 && p !== a);
  m.damage(mate, 999, a); assert.ok(mate.alive, 'no friendly fire');
  m.scores[0] = m.target - 1; b.alive = true; b.hp = 100; soak(m, b, a);
  assert.strictEqual(m.state, 'judging'); assert.strictEqual(m.result.winner, 0);
  assert.ok(m.result.players.find(p => p.id === a.id).won && !m.result.players.find(p => p.id === b.id).won);
  ok('Team Soak: soaks score, no friendly fire, first to the target wins');
}
{ // Free-for-all: everyone is an opponent, even kids who share a colour.
  const m = mk('ffa'), [a, , c] = m.players;
  assert.strictEqual(a.team, c.team); assert.notStrictEqual(a.squad, c.squad);
  soak(m, c, a); assert.strictEqual(a.splats, 1);
  assert.ok(m.world.openNests, 'no home bases');
  for (let i = 0; i < m.target - 1; i++) { const v = m.players[1 + (i % 5)]; v.alive = true; v.hp = 100; soak(m, v, a); }
  assert.strictEqual(m.state, 'judging');
  assert.deepStrictEqual(m.result.top, [a.id]);
  assert.strictEqual(m.result.players.find(p => p.id === a.id).place, 1);
  assert.strictEqual(m.result.players.filter(p => p.won).length, 1);
  ok('Every Kid for Themselves: no teams, first to the target wins, places are ranked');
}
{ // Soggy Zombies: the first zombie turns, soaked kids join them, nobody dry = zombies win.
  const m = mk('zombies');
  assert.ok(m.players.every(p => p.team === 0));
  while (m.tick < ZOMBIE.firstAt) m.step();
  const z = m.players.filter(p => p.zombie);
  assert.strictEqual(z.length, 1); assert.strictEqual(z[0].main, ZOMBIE.main); assert.strictEqual(z[0].maxHp, ZOMBIE.hp);
  const kid = m.players.find(p => !p.zombie);
  soak(m, kid, z[0]);
  assert.ok(kid.zombie && kid.team === 1, 'soaked kid turns');
  assert.strictEqual(kid.respawn, ZOMBIE.respawnTicks);
  for (const p of m.players) if (!p.zombie) { p.alive = true; p.hp = 1; p.spawnShield = 0; m.damage(p, 999, z[0]); }
  assert.strictEqual(m.state, 'judging'); assert.strictEqual(m.result.winner, 1);
  ok('Soggy Zombies: first zombie turns, soaked kids join them, zombies win when nobody is dry');
  const m2 = mk('zombies'); m2.duration = ZOMBIE.firstAt + 30;
  while (m2.state === 'play') m2.step();
  assert.strictEqual(m2.result.winner, 0);
  ok('Soggy Zombies: dry kids win at the buzzer');
}
{ // Quack Attack: soaks drop ducks; opponents score by grabbing them, teammates deny.
  const m = mk('quack'), a = m.players[0], b = m.players.find(p => p.team === 1), b2 = m.players.filter(p => p.team === 1)[1];
  soak(m, b, a);
  assert.deepStrictEqual(m.scores, [0, 0], 'a soak alone does not score');
  assert.strictEqual(m.ducks.length, 1);
  const d = m.ducks[0]; a.x = d.x; a.y = d.y; m.stepDucks();
  assert.deepStrictEqual(m.scores, [1, 0]); assert.strictEqual(a.ducks, 1);
  b.alive = true; b.hp = 100; soak(m, b, a);
  const d2 = m.ducks[0]; a.x += 200; b2.x = d2.x; b2.y = d2.y; m.stepDucks();
  assert.deepStrictEqual(m.scores, [1, 0]); assert.strictEqual(b2.saves, 1);
  b.alive = true; b.hp = 100; soak(m, b, a);
  for (let i = 0; i <= DUCK.life; i++) m.stepDucks();
  assert.strictEqual(m.ducks.length, 0, 'ducks float away');
  ok('Quack Attack: ducks score for opponents, teammates save them, they float away');
}
{ // Soak streaks: 3 = turret, 5 = airstrike, 7 = giant soaker; getting soaked resets the count.
  const m = mk('soak'), a = m.players[0], foes = m.players.filter(p => p.team === 1);
  const again = () => { const v = foes[0]; v.alive = true; v.hp = 100; soak(m, v, a); };
  for (let i = 0; i < 3; i++) again();
  assert.strictEqual(a.streak, 3); assert.ok(m.gadgets.some(g => g.k === 'turret' && g.owner === a), 'turret at 3');
  again(); again();
  assert.strictEqual(m.projectiles.filter(pr => pr.k === 'drop').length, STREAK.strikeBalloons, 'airstrike at 5');
  again(); again();
  assert.ok(a.giant > 0, 'giant soaker at 7');
  const v = foes[1]; v.x = a.x + 40; v.y = a.y; for (let i = 0; i < 200 && !a.giant; i++) m.step();
  a.spawnShield = 0; soak(m, a, foes[1]);
  assert.strictEqual(a.streak, 0); assert.strictEqual(a.giant, 0); assert.strictEqual(a.bestStreak, 7);
  // The turret shoots at enemies in range.
  const m2 = mk('soak'), o = m2.players[0], e = m2.players.find(p => p.team === 1);
  m2.gadgets.push({ id: 99, k: 'turret', owner: o, team: o.team, x: o.x, y: o.y, life: 100, cd: 0, a: 0 });
  e.x = o.x + 60; e.y = o.y; e.spawnShield = 0; e.alive = true;
  for (let i = 0; i < 40; i++) m2.stepGadgets();
  assert.ok(m2.projectiles.some(pr => pr.owner === o), 'turret fires');
  ok('Soak streaks: turret at 3, airstrike at 5, giant soaker at 7, reset when soaked');
}
{ // Weather: random per match, sent to clients, rain makes puddles last longer; holiday levels stay clear.
  const seen = new Set(); for (let i = 0; i < 400; i++) seen.add(pickWeather('school'));
  assert.deepStrictEqual([...seen].sort(), Object.keys(WEATHER).sort(), 'every weather turns up');
  for (let i = 0; i < 50; i++) assert.strictEqual(pickWeather('christmas'), 'sun');
  const wet = new Match({ mode: 'soak', stageId: 'homeroom', weather: 'rain', players: [{ bot: true, name: 'a', loadout: lo }, { bot: true, name: 'b', loadout: lo }] });
  const dry = new Match({ mode: 'soak', stageId: 'homeroom', weather: 'sun', players: [{ bot: true, name: 'a', loadout: lo }, { bot: true, name: 'b', loadout: lo }] });
  assert.ok(wet.dryTicks > dry.dryTicks && dry.dryTicks === PLAYER.dryTicks);
  assert.strictEqual(wet.initMessage(wet.players[0]).weather, 'rain');
  ok('Weather: random each match, rain keeps puddles longer, holiday levels stay sunny');
}
{ // Hill Yeah: holding the circle scores a point a second; tags don't; contested scores nothing; it moves.
  const m = mk('hill'), a = m.players[0], b = m.players.find(p => p.team === 1);
  assert.ok(m.hill && m.initMessage(a).hill.r === HILL.radius);
  soak(m, b, a); assert.deepStrictEqual(m.scores, [0, 0], 'tags alone do not score');
  for (const p of m.players) { p.x = 20; p.y = 20; }
  a.x = m.hill.x; a.y = m.hill.y;
  for (let i = 0; i < TICK_RATE * 3; i++) m.stepHill(), m.tick++;
  assert.strictEqual(m.scores[0], 3); assert.strictEqual(m.hill.t, 0);
  b.alive = true; b.x = m.hill.x; b.y = m.hill.y;
  for (let i = 0; i < TICK_RATE * 2; i++) m.stepHill(), m.tick++;
  assert.strictEqual(m.scores[0], 3, 'contested: nobody scores'); assert.strictEqual(m.hill.t, -2);
  const was = { x: m.hill.x, y: m.hill.y };
  m.tick = HILL.moveEvery; m.stepHill();
  assert.ok(m.hill.x !== was.x || m.hill.y !== was.y, 'the circle moves');
  assert.strictEqual(m.hill.x, m.hillSpots[1].x);
  b.x = 20; a.x = m.hill.x; a.y = m.hill.y; m.scores[0] = m.target - 1; m.tick = HILL.moveEvery + TICK_RATE; m.stepHill();
  assert.strictEqual(m.state, 'judging'); assert.strictEqual(m.result.winner, 0);
  ok('Hill Yeah: holding the circle scores, contested does not, the circle moves, first to the target wins');
}
{ // Hand-Me-Downs: everyone starts on the same blaster and climbs the pile; one tag with the last one wins.
  const m = mk('ladder'), [a, b] = m.players;
  assert.ok(m.players.every(p => p.main === LADDER[0]));
  assert.strictEqual(m.target, (LADDER.length - 1) * LADDER_TAGS + 1);
  const tag = () => { b.alive = true; b.hp = 100; soak(m, b, a); };
  tag(); assert.strictEqual(a.main, LADDER[0]);
  a.ink = a.inkMax / 2; a.reload = 20; a.reloadT = 45;                 // half a mag and mid-reload when the step-up lands
  tag(); assert.strictEqual(a.main, LADDER[1]);
  assert.ok(a.ink === a.inkMax && a.reload === 0, 'the new blaster comes with a full mag and no reload');
  assert.ok(m.events.some(e => e.e === 'regun' && e.p === a.id && e.main === LADDER[1]));
  while (a.splats < m.target - 1) tag();
  assert.strictEqual(a.main, LADDER[LADDER.length - 1]); assert.strictEqual(m.state, 'play');
  tag(); assert.strictEqual(m.state, 'judging'); assert.deepStrictEqual(m.result.top, [a.id]);
  ok('Hand-Me-Downs: two tags a blaster, the last blaster needs one, first through the pile wins');
}
{ // Overtime: a tie at the buzzer in a team mode goes to sudden death; the next point wins.
  const m = mk('soak'), a = m.players[0], b = m.players.find(p => p.team === 1);
  m.scores = [3, 3]; m.tick = m.duration - 1; const d0 = m.duration; m.step();
  assert.ok(m.overtime && m.state === 'play'); assert.strictEqual(m.duration, d0 + OVERTIME_SECONDS * TICK_RATE);
  soak(m, b, a); m.step();
  assert.strictEqual(m.state, 'judging'); assert.strictEqual(m.result.winner, 0);
  const m2 = mk('soak'); m2.scores = [3, 3]; m2.tick = m2.duration - 1; m2.step(); m2.tick = m2.duration - 1; m2.step();
  assert.strictEqual(m2.state, 'judging'); assert.strictEqual(m2.result.winner, -1);
  ok('Overtime: tied at the buzzer means sudden death, next point wins; still tied after that is a draw');
}
void PLAYER;
console.log('All mode checks passed');
