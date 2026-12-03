// Google sign-in asks the age question first: the account is created with that answer, with a
// mocked Google token endpoint (no network). The answer can't be skipped, forged or changed later.
import assert from 'node:assert';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDb } from '../server/db.js';
import { createAuth } from '../server/auth.js';
import { createSocial } from '../server/social.js';
import { Matchmaker } from '../server/matchmaker.js';
import { MISSIONS, currentChapter } from '../shared/career.js';

console.log('Google sign-in: age before the account');
const ok = n => console.log('  ✓ ' + n);
const dataDir = mkdtempSync(path.join(tmpdir(), 'splat-safety-'));
const db = openDb(dataDir);
let sub = 'google-user-1', tokenCalls = 0;
const fakeFetch = async (url) => {
  assert.equal(url, 'https://oauth2.googleapis.com/token');
  tokenCalls++;
  const payload = Buffer.from(JSON.stringify({ aud: 'test-client', iss: 'https://accounts.google.com', sub, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  return { json: async () => ({ id_token: `h.${payload}.sig` }) };
};
const ages = [];
const auth = createAuth({
  db, log: { info() {}, warn() {} }, cookieSecure: false, trustProxy: false, publicUrl: '',
  google: { clientId: 'test-client', clientSecret: 'shh' }, fetchImpl: fakeFetch, onAge: id => ages.push(id),
});
const srv = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!(await auth.handle(req, res, url))) { res.writeHead(404); res.end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const get = (p, cookie) => fetch(BASE + p, { redirect: 'manual', headers: cookie ? { cookie } : {} });

// Signs in through Google with an optional age answer; returns the session cookie (or the error).
async function google(age) {
  const r1 = await get('/api/auth/google' + (age ? `?age=${age}` : ''));
  const loc = r1.headers.get('location');
  if (!loc.startsWith('https://accounts.google.com/')) return { error: decodeURIComponent(loc.split('auth_error=')[1] || '') };
  assert.ok(new URL(loc).searchParams.get('scope') === 'openid', 'asks Google for more than openid');
  const state = new URL(loc).searchParams.get('state');
  const oauth = r1.headers.get('set-cookie').split(';')[0];
  const r2 = await get(`/api/auth/google/callback?state=${state}&code=abc`, oauth);
  const back = r2.headers.get('location');
  if (back !== '/') return { error: decodeURIComponent(back.split('auth_error=')[1] || '') };
  const session = r2.headers.get('set-cookie').split(';')[0];
  const me = await (await get('/api/me', session)).json();
  return { session, me, state, oauth };
}

try {
  const before = tokenCalls;
  const skip = await google(null);
  assert.ok(/13 or older/.test(skip.error) && tokenCalls === before, 'Google sign-in went ahead without the age question');
  ok('no age answer: never leaves for Google, no account made');

  const kid = await google('under13');
  assert.ok(kid.me.user && kid.me.needsAge === false, 'account was made without its age');
  const kidRow = db.userByName(kid.me.user.username);
  assert.equal(db.voice(kidRow.id).age_group, 'under13');
  ok('new Google account is created with the answer given before sign-in (no pop-up needed)');

  const again = await google('13plus');   // same Google account, different answer
  assert.equal(again.me.user.username, kid.me.user.username);
  assert.equal(db.voice(kidRow.id).age_group, 'under13', 'a second sign-in changed the age answer');
  ok('signing in again with a different answer does not change it');

  // A state that was never issued (or was already used) is refused, even with a matching cookie.
  const r = await get('/api/auth/google/callback?state=forged&code=abc', 'sp_oauth=forged');
  assert.ok(/expired/.test(decodeURIComponent(r.headers.get('location'))), 'a forged state was accepted');
  const replay = await get(`/api/auth/google/callback?state=${again.state}&code=abc`, again.oauth);
  assert.ok(/expired/.test(decodeURIComponent(replay.headers.get('location'))), 'a used state worked twice');
  ok('a forged or reused sign-in state is refused');

  // An older Google account with no age answer takes the one given at its next sign-in.
  sub = 'google-user-2';
  const older = await google('13plus');
  const oRow = db.userByName(older.me.user.username);
  db.setVoice(oRow.id, { ...db.voice(oRow.id), age_group: null });
  const older2 = await google('13plus');
  assert.equal(older2.me.needsAge, false); assert.equal(db.voice(oRow.id).age_group, '13plus');
  ok('an older Google account without an answer takes the one asked before sign-in');
} catch (err) { console.error(err); process.exitCode = 1; }

try {
  console.log('Party access by age answer');
  const social = createSocial({ db, mm: { lobbies: new Map() }, log: { info() {}, warn() {} }, voiceSweepMs: 60000 });
  const mk = (age) => { const id = db.createUser('acc' + Math.random().toString(36).slice(2, 8), 'x'); db.setVoice(id, { ...db.voice(id), age_group: age }); return { user: db.userById(id) }; };
  const mm = new Matchmaker({ countdownSeconds: 0, log: { info() {}, warn() {} } });
  mm.defaultAccess = social.defaultAccess;
  const party = c => { c.sent = []; c.send = m => c.sent.push(m); c.name = 'x'; c.loadout = { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' }; return mm.createLobby(c, '2v2').access; };
  assert.equal(party(mk(null)), 'friends', 'an account with no age answer got a link party');
  assert.equal(party(mk('under13')), 'friends');
  assert.equal(party(mk('13plus')), 'link');
  assert.equal(party({}), 'link');
  ok('parties start friends-only unless the account said 13+ (no answer counts as under 13)');

  console.log('Voice kill switch');
  const off = createSocial({ db, mm: { lobbies: new Map() }, log: { info() {}, warn() {} }, voiceSweepMs: 60000, voiceEnabled: false });
  const adult = mk('13plus');
  assert.equal(social.voiceStatus(adult.user.id).allowed, true);
  const st = off.voiceStatus(adult.user.id);
  assert.equal(st.allowed, false); assert.equal(st.reason, 'off');
  ok('VOICE_ENABLED=0 turns voice off for everyone, 13+ included');

  console.log('Guest Splat City progress');
  const g = { name: 'Guest1', sent: [], send(m) { this.sent.push(m); }, loadout: { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai' } };
  const done30 = MISSIONS.slice(0, 30).map(m => m.id);
  mm.startCareer(g, done30, currentChapter(done30));
  const m = g.state.match;
  assert.equal(m.career.ci, currentChapter(done30), 'a guest past mission 20 was sent back to an earlier district');
  assert.ok(m.career.ci >= 4, `expected district 5 or later, got ${m.career.ci + 1}`);
  mm.removeEverywhere(g);
  ok(`a guest with 30 missions done starts in district ${m.career.ci + 1}, not back at the start`);

  console.log('Deleting an account');
  const a = db.createUser('Reporter1', 'x'), b = db.createUser('Reported1', 'x'), c = db.createUser('Other1', 'x');
  db.report(a, c, 'made by the deleted player'); db.report(c, a, 'about the deleted player'); db.report(b, c, 'unrelated');
  db.deleteUser(a);
  const open = db.openReports();
  assert.ok(!open.some(r => r.reason === 'made by the deleted player'), 'reports made by a deleted player were kept');
  const about = open.find(r => r.reason === 'about the deleted player');
  assert.ok(about && about.reported === '(deleted account)', 'reports about a deleted player should stay, anonymised');
  assert.ok(open.some(r => r.reason === 'unrelated'));
  ok('reports made by a deleted player go; reports about them stay with no name attached');
} catch (err) { console.error(err); process.exitCode = 1; }

srv.close(); db.close();
rmSync(dataDir, { recursive: true, force: true });
if (!process.exitCode) console.log('All safety checks passed');
