// Private party options: match length and bots on/off.
import assert from 'node:assert';
import { Matchmaker } from '../server/matchmaker.js';

console.log('Party options');
const ok = n => console.log('  ✓ ' + n);
const mk = name => { const c = { name, sent: [], loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' }, send(m) { c.sent.push(m); } }; return c; };
const mm = new Matchmaker({ countdownSeconds: 0, log: {} });
const a = mk('Ann'), b = mk('Bo');
const lobby = mm.createLobby(a, '2v2'); mm.joinLobby(b, lobby.code);
mm.setLobbyOptions(b, { seconds: 300 }); assert.equal(lobby.seconds, 180, 'a non-leader changed the options');
mm.setLobbyOptions(a, { seconds: 300, bots: false }); assert.equal(lobby.seconds, 300); assert.equal(lobby.bots, false);
mm.setLobbyOptions(a, { seconds: 999 }); assert.equal(lobby.seconds, 300, 'accepted a match length that is not 2, 3 or 5 minutes');
assert.ok(b.sent.some(m => m.t === 'lobby' && m.seconds === 300 && m.bots === false), 'party members did not see the new options');
ok('only the party leader can change match length and bots, and everyone sees it');
// Bots off + Team Up (everyone on one team) has no opponents: refused.
mm.startLobby(a, false);
assert.ok(!lobby.match && a.sent.some(m => m.t === 'error' && /bots off/i.test(m.msg)), 'team-up with bots off was not refused');
// Bots off + Versus: just the two players, one per team, for 5 minutes.
mm.startLobby(a, true);
const m = lobby.match; assert.ok(m, 'versus with bots off did not start');
assert.equal(m.players.length, 2); assert.deepEqual(m.players.map(p => p.team).sort(), [0, 1]); assert.ok(m.players.every(p => !p.bot));
assert.equal(m.duration, 300 * 30);
ok('bots off: versus is just the friends, team-up is refused; match length is used');
// Results carry each player's character (for the podium).
const res = m.score(); assert.ok(res.players.every(p => p.char), 'results are missing characters');
ok('match results include each player\'s character for the podium');
