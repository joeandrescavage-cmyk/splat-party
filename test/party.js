// Private party options: match length and bots on/off.
import assert from 'node:assert';
import { Matchmaker } from '../server/matchmaker.js';

console.log('Party options');
const ok = n => console.log('  ✓ ' + n);
const mk = name => { const c = { name, sent: [], loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' }, send(m) { c.sent.push(m); } }; return c; };
const mm = new Matchmaker({ countdownSeconds: 0, log: {} });
const a = mk('Ann'), b = mk('Bo');
const lobby = mm.createLobby(a, '2v2'); mm.joinLobby(b, lobby.invite.code);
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

// Invite codes: long and random, expire, can be renewed, friends-only option, rate-limited joins.
{
  const mm2 = new Matchmaker({ countdownSeconds: 0, log: { warn() {}, info() {} } });
  const host = mk('Host'), guest = mk('Guest'), spam = mk('Spam');
  host.ip = '1.1.1.1'; guest.ip = '2.2.2.2'; spam.ip = '3.3.3.3';
  const L = mm2.createLobby(host, '2v2');
  assert.ok(L.code.length >= 16 && L.invite.code.length === 10 && /^[A-HJ-NP-Z2-9]{10}$/.test(L.invite.code), 'codes are not long and random');
  const err = c => c.sent.filter(m => m.t === 'error').pop()?.msg || '';
  mm2.joinLobby(guest, 'ABCDEFGHJK'); assert.ok(!L.members.includes(guest) && /isn't valid/.test(err(guest)), 'a wrong code let someone in');
  mm2.joinLobby(guest, L.code); assert.ok(!L.members.includes(guest), 'the private party id worked without a friend invite');
  ok('a wrong code (or the private party id) is refused');
  const old = L.invite.code; mm2.setInvite(host, { renew: true });
  assert.notEqual(L.invite.code, old); mm2.joinLobby(guest, old); assert.ok(!L.members.includes(guest), 'the old invite still worked after renewing');
  L.invite.expires = Date.now() - 1; mm2.joinLobby(guest, L.invite.code); assert.ok(!L.members.includes(guest) && /isn't valid/.test(err(guest)), 'an expired invite worked');
  mm2.setInvite(host, { renew: true });
  ok('expired and replaced invite links are refused');
  mm2.setInvite(host, { access: 'friends' }); mm2.friendOfMember = () => false;
  mm2.joinLobby(guest, L.invite.code); assert.ok(!L.members.includes(guest) && /isn't valid/.test(err(guest)), 'friends-only party let a stranger in');
  mm2.friendOfMember = (c) => c === guest;
  guest.joinTries = []; mm2.joinLobby(guest, `${L.invite.code.slice(0, 5)}-${L.invite.code.slice(5)}`.toLowerCase());
  assert.ok(L.members.includes(guest), 'a friend could not join a friends-only party (typed in lower case with a dash)');
  ok('friends-only parties take friends and refuse strangers; codes forgive case and dashes');
  mm2.setInvite(host, { access: 'link' });
  for (let i = 0; i < 12; i++) mm2.joinLobby(spam, 'ZZZZZZZZZZ');
  assert.ok(/Too many tries/.test(err(spam)), 'no rate limit on join attempts');
  spam.sent = []; mm2.joinLobby(spam, L.invite.code); assert.ok(!L.members.includes(spam), 'a rate-limited player still got in');
  ok('join attempts are rate-limited per connection');
  const kidHost = mk('Kid'); mm2.defaultAccess = c => (c === kidHost ? 'friends' : 'link');
  assert.equal(mm2.createLobby(kidHost, '2v2').access, 'friends');
  ok('parties made by under-13 accounts start friends-only');
}
