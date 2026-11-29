// Jumping onto low objects, walking off them, and climbing painted walls.
// Run: node test/heights.js
import { Match } from '../shared/match.js';
import { CELL } from '../shared/config.js';

let fails = 0;
const ok = (c, msg) => { console.log(`${c ? '  ✓' : '  ✗'} ${msg}`); if (!c) fails++; };
const m = new Match({
  mode: '4v4', stageId: 'homeroom', seconds: 120,
  players: [{ name: 'me', loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'clownfish' }, conn: { send() {} } },
    ...Array.from({ length: 7 }, (_, k) => ({ bot: true, name: 'b' + k, loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'puffer' } }))],
});
for (const p of m.players) if (p.bot) { p.brain.think = () => { p.input = { mx: 0, my: 0, a: 0 }; }; p.x = p.y = -999; }
const me = m.players[0], w = m.world;
let seq = 0;
const run = (n, inp) => { for (let i = 0; i < n; i++) { m.setInput(1, { s: ++seq, a: 0, ...inp(i) }); m.step(); } };
const cellOf = p => Math.floor(p.y / CELL) * w.w + Math.floor(p.x / CELL);

// Find a desk (height 2.8) with open floor to its left.
let target = -1;
for (let i = 0; i < w.walls.length && target < 0; i++) {
  if (Math.abs(w.heights[i] - 2.8) < 0.01 && !w.walls[i - 1] && !w.walls[i - 2] && !w.walls[i - 3] && !w.walls[i - 4] && w.heights[i + 1] > 2) target = i;
}
ok(target >= 0, 'found a desk to test with');
const tx = target % w.w, ty = Math.floor(target / w.w);
me.x = (tx - 3) * CELL; me.y = (ty + 0.5) * CELL; me.z = 0; me.vz = 0;

console.log('Jumping');
run(20, () => ({ mx: 1, my: 0 }));
ok(me.x < tx * CELL, 'walking into a desk without jumping is blocked');
run(30, i => ({ mx: 1, my: 0, j: i === 0 }));
ok(w.walls[cellOf(me)] && Math.abs(me.z - 2.8) < 0.05, `jumped up onto the desk (standing at height ${me.z.toFixed(2)})`);

console.log('Walking off');
run(40, () => ({ mx: -1, my: 0 }));
ok(!w.walls[cellOf(me)] && me.z === 0, 'walked off the edge and dropped back to the floor');

console.log('Climbing');
// Find tall lockers (6.3) with floor in front (below them in the grid).
let L = -1;
for (let i = 0; i < w.walls.length && L < 0; i++) if (Math.abs(w.heights[i] - 6.3) < 0.01 && !w.walls[i + w.w] && !w.walls[i + 2 * w.w] && !w.walls[i + 3 * w.w]) L = i;
ok(L >= 0, 'found lockers to test with');
const lx = L % w.w, ly = Math.floor(L / w.w);
me.x = (lx + 0.5) * CELL; me.y = (ly + 3.5) * CELL; me.z = 0;
run(30, () => ({ mx: 0, my: -1, n: true }));
ok(me.z === 0 && !w.walls[cellOf(me)], 'unpainted lockers cannot be climbed');
m.paint((lx + 0.5) * CELL, (ly - 1) * CELL, 4, me.team);   // paint the lockers our color
run(40, () => ({ mx: 0, my: -1, n: true }));
ok(w.walls[cellOf(me)] && me.z > 6, `swam up the painted lockers (height ${me.z.toFixed(2)})`);
run(10, () => ({ mx: 0, my: 0, n: false }));
ok(Math.abs(me.z - 6.3) < 0.05 && w.walls[cellOf(me)], 'can stand on top of the lockers in normal form');

console.log(fails ? `\n${fails} check(s) failed` : '\nAll height checks passed');
process.exit(fails ? 1 : 0);
