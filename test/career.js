// Career mode (Splat City): districts unlock in order, missions pay out, co-op works.
import assert from 'node:assert';
import { Matchmaker } from '../server/matchmaker.js';
import { CHAPTERS, MISSIONS, chapterUnlocked, currentChapter, careerOverview } from '../shared/career.js';
import { applyCareer } from '../shared/progression.js';
import { buildStage } from '../shared/stages.js';
import { MODES } from '../shared/config.js';

const ok = name => console.log('  ✓ ' + name);
console.log('Career');

assert.equal(MISSIONS.length, CHAPTERS.length * 7);
assert.equal(new Set(MISSIONS.map(m => m.id)).size, MISSIONS.length);
for (const c of CHAPTERS) assert.ok(buildStage(c.stage, MODES.career.w, MODES.career.h).props.length > 0, c.stage);
ok(`${CHAPTERS.length} districts, ${MISSIONS.length} missions, every level builds`);

assert.equal(chapterUnlocked([], 0), true); assert.equal(chapterUnlocked([], 1), false);
const first = CHAPTERS[0].missions.map(m => m.id);
assert.equal(chapterUnlocked(first, 1), true); assert.equal(chapterUnlocked(first, 2), false);
assert.equal(currentChapter(first), 1); assert.equal(careerOverview(first)[0].have, 7);
ok('districts unlock in order');

const st = { cash: 0, xp: 0 };
const a = applyCareer(st, MISSIONS[0], false), b = applyCareer(st, MISSIONS[0], false);
assert.equal(a.cash, MISSIONS[0].cash); assert.ok(b.cash < a.cash); assert.deepEqual(st.career.done, [MISSIONS[0].id]);
ok('a mission pays in full once, less on a replay');

const mk = name => { const c = { name, sent: [], loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' }, send(m) { c.sent.push(m); } }; return c; };
const paid = [];
const mm = new Matchmaker({ countdownSeconds: 0, log: {}, onCareerReward: (match, ms) => paid.push(ms.id) });
const p1 = mk('Ann'), p2 = mk('Bo');
// A guest can't skip ahead to a locked district.
mm.startCareer(p1, [], 5);
let m = p1.state.match;
assert.equal(m.mode, 'career'); assert.equal(m.stage.id, 'splatcity'); assert.equal(m.career.ci, 0);
assert.equal(p1.sent.find(x => x.t === 'start').career.missions.length, 7);
const me = m.players.find(p => p.conn === p1);
assert.equal(me.team, 0); assert.equal(m.players.filter(p => p.team === 1 && p.bot).length, 3);
for (let i = 0; i < 600; i++) { me.painted += 20; m.step(); }
assert.ok(paid.includes('downtown-1'));
assert.ok(p1.sent.some(x => x.t === 's' && x.ev.some(e => e.e === 'careerDone')));
assert.ok(m.career.cans.length > 0);
ok('solo: mission completes and pays, golden cans appear, locked district refused');
mm.removeEverywhere(p1);

// Co-op: a party of two shares a crew; a party of three is refused. Unlocked districts load their own level.
const lobby = mm.createLobby(p1, '2v2'); mm.joinLobby(p2, lobby.invite.code);
mm.startCareer(p1, first, 1);
m = p1.state.match;
assert.equal(m.stage.id, 'warehouse'); assert.equal(m.career.ci, 1);
assert.equal(p2.state.match, m); assert.deepEqual(m.players.filter(p => !p.bot).map(p => p.team), [0, 0]);
m.players.find(p => p.conn === p2).painted += 20000; for (let i = 0; i < 150; i++) m.step();
assert.ok(paid.includes('warehouse-1'));
ok('co-op: two players share missions on the same crew');
mm.removeEverywhere(p1); mm.removeEverywhere(p2);
const l3 = mm.createLobby(p1, '4v4'); mm.joinLobby(p2, l3.invite.code); const p3 = mk('Cy'); mm.joinLobby(p3, l3.invite.code);
mm.startCareer(p1, [], 0);
assert.ok(!l3.match); assert.ok(p1.sent.some(x => x.t === 'error'));
ok('parties of three or more are told career is for 1-2 players');
mm.enqueue(p3, 'career'); assert.ok(p3.sent.some(x => x.t === 'error'));
ok('career is not a matchmaking queue');
