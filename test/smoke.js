// End-to-end smoke test: boots the real server and drives it with WebSocket
// clients the way browsers would. Run with `npm test`.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), 'splat-test-'));
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failures++; };

const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, BOT_FILL_SECONDS: '1', MATCH_SECONDS: '3', COUNTDOWN_SECONDS: '2', DRAIN_SECONDS: '1', REGISTER_PER_MIN: '20', VOICE_SWEEP_MS: '300' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((res, rej) => {
  srv.stdout.on('data', d => { if (String(d).includes('listening')) res(); });
  srv.on('exit', c => rej(new Error('server exited ' + c)));
});

async function register(username, age = '13plus') {
  const r = await fetch(`${BASE}/api/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password: 'correct-horse-9', age }),
  });
  const cookie = r.headers.get('set-cookie')?.split(';')[0];
  return { status: r.status, cookie, body: await r.json() };
}

class Client {
  constructor(cookie) {
    this.msgs = [];
    this.waiters = [];
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: cookie ? { cookie } : {} });
    this.ws.on('message', d => {
      const m = JSON.parse(d);
      this.msgs.push(m);
      this.waiters = this.waiters.filter(w => (w.pred(m) ? (w.res(m), false) : true));
    });
    this.open = new Promise(r => this.ws.on('open', r));
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  wait(pred, ms = 8000, label = '') {
    const hit = this.msgs.find(pred);
    if (hit) { this.msgs.splice(this.msgs.indexOf(hit), 1); return Promise.resolve(hit); }
    return new Promise((res, rej) => {
      const w = { pred, res: m => { this.msgs.splice(this.msgs.indexOf(m), 1); clearTimeout(t); res(m); } };
      const t = setTimeout(() => { this.waiters = this.waiters.filter(x => x !== w); rej(new Error('timeout waiting for ' + label)); }, ms);
      this.waiters.push(w);
    });
  }
  close() { this.ws.close(); }
}

try {
  console.log('Accounts');
  const a = await register('Coral_Fan');
  const b = await register('ShelbyCan');
  ok(a.status === 200 && a.cookie, 'register user A');
  ok(b.status === 200 && b.cookie, 'register user B');
  ok((await register('Coral_Fan')).status === 409, 'duplicate username rejected');
  ok((await register('xXsh1tXx')).status === 400, 'bad-word username rejected');
  ok((await register('NoAgeKid', null)).status === 400, 'sign-up without the 13+ answer is rejected');
  const me = await (await fetch(`${BASE}/api/me`, { headers: { cookie: a.cookie } })).json();
  ok(me.user?.username === 'Coral_Fan', '/api/me returns the logged-in user');
  // A malformed cookie must not crash the server (HTTP or WebSocket).
  const badMe = await fetch(`${BASE}/api/me`, { headers: { cookie: 'sp_session=%E0' } });
  ok(badMe.status === 200 && !(await badMe.json()).user, 'malformed cookie on HTTP is treated as logged out');
  const bad = new Client('sp_session=%E0%A4%A'); await bad.open;
  const hello = await bad.wait(() => true, 4000, 'hello after bad cookie').catch(() => null);
  ok(!!hello && srv.exitCode === null, 'malformed cookie on WebSocket connects as a guest, server stays up');
  bad.close();

  console.log('Friends & presence');
  const A = new Client(a.cookie), B = new Client(b.cookie);
  await Promise.all([A.open, B.open]);
  ok((await A.wait(m => m.t === 'welcome')).user?.username === 'Coral_Fan', 'welcome carries profile');
  A.send({ t: 'friendAdd', username: 'shelbycan' });
  await B.wait(m => m.t === 'toast' && m.kind === 'request', 4000, 'friend request toast');
  ok(true, 'B notified of friend request');
  const bList = await B.wait(m => m.t === 'friends' && m.list.some(f => f.status === 'incoming'), 4000, 'incoming');
  const aId = bList.list[0].id;
  B.send({ t: 'friendAccept', id: aId });
  const aFriends = await A.wait(m => m.t === 'friends' && m.list.some(f => f.status === 'friends' && f.online), 4000, 'friends online');
  ok(aFriends.list[0].username === 'ShelbyCan' && aFriends.list[0].where === 'menu', 'A sees B online in menus');
  const bId = aFriends.list[0].id;

  console.log('Join & Wait while friend is in a match');
  B.send({ t: 'hello', name: 'x', loadout: { char: 'dex', main: 'tank' } });
  B.send({ t: 'queue', mode: '1v1' });
  const bStart = await B.wait(m => m.t === 'start', 5000, 'B match start');
  ok(true, 'B (solo) matched against a bot after the lobby timer');
  ok(bStart.cd > 0, `match opens with a ${Math.round(bStart.cd / 30)}s countdown`);
  const cdSnap = await B.wait(m => m.t === 's', 3000, 'countdown snapshot');
  ok(cdSnap.st === 'countdown' && cdSnap.l === bStart.duration, 'everyone is frozen and the clock waits during the countdown');
  await B.wait(m => m.t === 's' && m.st === 'play' && m.ev.some(e => e.e === 'go'), 4000, 'GO');
  ok(true, 'GO! starts the match');
  const st = await A.wait(m => m.t === 'friend' && m.f.where === 'match', 4000, 'presence in match');
  ok(st.f.stage && st.f.mode === '1v1', `A sees "${st.f.mode} on ${st.f.stage}"`);
  A.send({ t: 'joinFriend', id: bId });
  const lob = await A.wait(m => m.t === 'lobby', 4000, 'A party');
  ok(lob.players.length === 1, 'A opened a party to wait in');
  const end = await B.wait(m => m.t === 'end', 12000, 'B match end');
  ok(end.result && end.progress?.xpGained > 0, `match ended, B earned ${end.progress?.xpGained} XP`);
  ok(end.progress.newAwards.includes('first_match'), 'B earned the "Opening Night" badge');
  ok(end.progress.cashGained >= 60, `B earned ${end.progress.cashGained} Splat Cash`);
  await B.wait(m => m.t === 'toast' && /waiting for you/.test(m.msg), 4000, 'auto-join toast');
  const lob2 = await A.wait(m => m.t === 'lobby' && m.players.length === 2, 4000, 'B joins party');
  ok(lob2.players.some(p => p.name === 'ShelbyCan'), 'B was pulled into A\'s waiting party');

  console.log('Party queue (friends share a team)');
  A.send({ t: 'queueParty', mode: '2v2' });
  const sA = await A.wait(m => m.t === 'start', 5000, 'A start');
  const sB = await B.wait(m => m.t === 'start', 5000, 'B start');
  const team = (s, id) => s.players.find(p => p.id === id).team;
  ok(team(sA, sA.you) === team(sB, sB.you), 'party members are on the same team');
  ok(sA.players.filter(p => p.bot).length === 2, 'two bots filled the empty 2v2 slots');
  ok(sA.outfit !== undefined, `seasonal outfit sent to clients (${sA.outfit})`);
  const snap = await A.wait(m => m.t === 's', 3000, 'snapshot');
  ok(Array.isArray(snap.p) && snap.p.length === 4, 'snapshots stream with 4 players');
  A.send({ t: 'in', s: 1, mx: 1, my: 0, a: 0, f: true });
  await A.wait(m => m.t === 'end', 12000, 'A end');
  A.msgs = A.msgs.filter(m => m.t !== 'lobby');
  const back = await A.wait(m => m.t === 'lobby' && !m.inMatch, 4000, 'back to party');
  console.log('    lobby after match:', JSON.stringify(back.players));
  ok(back.players.length === 2, 'both players returned to the party after the match');

  console.log('Voice moderation');
  A.send({ t: 'voiceOn' });
  A.send({ t: 'voiceStrike', cat: 'profanity', word: 'test' });
  const struck = await A.wait(m => m.t === 'voiceStatus' && m.struck, 3000, 'strike');
  ok(!struck.canTalk && struck.mutedUntil > Date.now(), 'a banned word mutes voice (10 minutes on the first strike)');
  const { openDb } = await import('../server/db.js');
  const modDb = openDb(dataDir);   // the same database writes the admin tool makes

  A.send({ t: 'voiceOff' });
  const aRow = modDb.userByName('Coral_Fan');
  // While muted, a player is nobody's voice peer: the server relays no call setup for them.
  B.send({ t: 'voiceOn' }); A.send({ t: 'voiceOn' });
  await new Promise(r => setTimeout(r, 300));
  B.msgs = B.msgs.filter(m => m.t !== 'voicePeers'); B.send({ t: 'voiceOff' }); B.send({ t: 'voiceOn' });
  const bWhileMuted = await B.wait(m => m.t === 'voicePeers', 3000, 'B peers while A muted');
  ok(!bWhileMuted.peers.length, 'a muted player is left out of everyone\'s voice peers (not just flagged)');
  A.send({ t: 'voiceOff' }); B.send({ t: 'voiceOff' });
  modDb.setVoice(aRow.id, { ...modDb.voice(aRow.id), muted_until: 0 });   // what the admin tool's unmute does

  console.log('Voice: a ban mid-session takes effect at once');
  B.send({ t: 'voiceOn' });
  await new Promise(r => setTimeout(r, 200));
  A.msgs = []; A.send({ t: 'voiceOn' });
  const withB = await A.wait(m => m.t === 'voicePeers' && m.peers.some(p => p.name === 'ShelbyCan'), 3000, 'A hears B');
  ok(withB.peers.length === 1, 'friends in a party with voice on are each other\'s voice peers');
  const bCid = withB.peers[0].cid, aCid = withB.me;
  A.send({ t: 'rtc', to: bCid, data: { probe: 1 } });
  ok(!!(await B.wait(m => m.t === 'rtc' && m.data?.probe === 1, 3000, 'relay works')), 'call setup is relayed between voice peers');
  const bUser = modDb.userByName('ShelbyCan');
  modDb.setVoice(bUser.id, { ...modDb.voice(bUser.id), muted_until: -1 });   // exactly what the admin tool's ban-voice does
  B.send({ t: 'rtc', to: aCid, data: { probe: 2 } });                       // before the server has even noticed
  const bOff = await B.wait(m => m.t === 'voiceStatus' && m.banned, 3000, 'B told it is banned');
  ok(bOff.allowed === false && bOff.reason === 'banned', 'a banned player is told right away (same session)');
  const noB = await A.wait(m => m.t === 'voicePeers' && !m.peers.some(p => p.name === 'ShelbyCan'), 3000, 'B dropped from peers');
  const bPeers = await B.wait(m => m.t === 'voicePeers', 3000, 'B peers emptied');
  ok(noB.peers.length === 0 && bPeers.peers.length === 0, 'both peer lists are empty within seconds of the ban');
  B.send({ t: 'rtc', to: aCid, data: { probe: 3 } });
  await new Promise(r => setTimeout(r, 400));
  ok(!A.msgs.some(m => m.t === 'rtc' && (m.data?.probe === 2 || m.data?.probe === 3)), 'call setup from the banned player is not relayed (checked on every message)');
  modDb.setVoice(bUser.id, { ...modDb.voice(bUser.id), muted_until: 0 });
  A.send({ t: 'voiceOff' });

  console.log('Voice age gate');
  const kid = await register('LilDarter', 'under13');
  ok(kid.status === 200, 'under-13 account can sign up and play');
  const K = new Client(kid.cookie); await K.open;
  K.send({ t: 'voiceSetup' });
  const kst = await K.wait(m => m.t === 'voiceStatus', 3000, 'kid voice status');
  ok(kst.allowed === false && kst.reason === 'parent' && !kst.canTalk, 'under-13 without parent consent: voice not allowed (reason "parent")');
  K.send({ t: 'voiceSetup', age: '13plus' });
  const kst2 = await K.wait(m => m.t === 'voiceStatus', 3000, 'kid voice status 2');
  ok(kst2.allowed === false, 'the age answer is set once and cannot be changed by the player');
  K.send({ t: 'voiceOn' });
  const kOn = await K.wait(m => m.t === 'voiceStatus', 3000, 'voiceOn refused');
  ok(kOn.allowed === false && kOn.reason === 'parent', 'voiceOn is refused for an under-13 account');
  const adultSt = await (async () => { const C = new Client(a.cookie); await C.open; C.send({ t: 'voiceSetup' }); const m = await C.wait(x => x.t === 'voiceStatus', 3000, 'adult status'); C.close(); return m; })();
  ok(adultSt.allowed === true, '13+ account may use voice chat');
  K.close();

  console.log('Older account answers the age question');
  const old = await register('OldTimer');
  modDb.setVoice(modDb.userByName('OldTimer').id, { ...modDb.voice(modDb.userByName('OldTimer').id), age_group: null });   // made before the question existed
  const login = async () => { const r = await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'OldTimer', password: 'correct-horse-9' }) }); return r.headers.get('set-cookie')?.split(';')[0]; };
  const oc = await login();
  ok((await (await fetch(`${BASE}/api/me`, { headers: { cookie: oc } })).json()).needsAge === true, 'login: /api/me says the age question is needed');
  const T1 = new Client(oc), T2 = new Client(oc); await T1.open; await T2.open;
  T1.send({ t: 'voiceSetup' });
  const s0 = await T1.wait(m => m.t === 'voiceStatus', 3000, 'status before answer');
  ok(s0.allowed === false && s0.reason === 'age', 'before answering, voice stays off (reason "age")');
  // Closing the pop-up without answering: nothing saved, so the next login asks again.
  const oc2 = await login();
  ok((await (await fetch(`${BASE}/api/me`, { headers: { cookie: oc2 } })).json()).needsAge === true, 'not answering: the question comes back next login');
  // The voice socket message can't set the age: only POST /api/age can.
  T1.send({ t: 'voiceSetup', age: '13plus' });
  const sNo = await T1.wait(m => m.t === 'voiceStatus', 3000, 'socket age ignored');
  ok(sNo.allowed === false && sNo.reason === 'age' && !modDb.voice(modDb.userByName('OldTimer').id).age_group, 'an account with no age can\'t set it over the game socket');
  T1.msgs = []; T2.msgs = [];
  await fetch(`${BASE}/api/age`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: oc, origin: BASE }, body: JSON.stringify({ age: '13plus' }) });
  const s1 = await T1.wait(m => m.t === 'voiceStatus' && m.reason !== 'age', 3000, 'status after answer');
  ok(s1.allowed === true, 'after answering, voice status updates in the same session (no reload)');
  const s2 = await T2.wait(m => m.t === 'voiceStatus' && m.reason !== 'age', 3000, 'other tab updated');
  ok(s2.allowed === true, 'a second open tab gets the new status too');
  ok((await (await fetch(`${BASE}/api/me`, { headers: { cookie: oc } })).json()).needsAge === false, 'the answer is saved');
  T1.close(); T2.close();

  console.log('Blocking');
  A.send({ t: 'leave' }); B.send({ t: 'leave' });
  await new Promise(r => setTimeout(r, 300));
  A.send({ t: 'create', mode: '2v2' });
  const pa = await A.wait(m => m.t === 'lobby' && m.players.length === 1, 4000, 'A new party');
  A.send({ t: 'blockName', username: 'ShelbyCan' });
  await A.wait(m => m.t === 'toast' && /Blocked ShelbyCan/.test(m.msg), 3000, 'block toast');
  ok(true, 'A blocked B by username');
  B.send({ t: 'join', code: pa.invite.code });
  const berr = await B.wait(m => m.t === 'error', 3000, 'blocked join error');
  ok(/isn't valid/.test(berr.msg), 'blocked player cannot join the party');
  const fl = await A.wait(m => m.t === 'friends' && m.blocked.some(b => b.username === 'ShelbyCan'), 3000, 'blocked list');
  ok(!fl.list.some(f => f.username === 'ShelbyCan'), 'blocking removed the friendship');
  B.send({ t: 'friendAdd', username: 'Coral_Fan' });
  ok(/can't add/.test((await B.wait(m => m.t === 'error', 3000)).msg), 'blocked player cannot send a friend request');

  console.log('Splat Shop');
  const buy = id => fetch(`${BASE}/api/shop/buy`, { method: 'POST', headers: { cookie: a.cookie, 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  ok((await buy('hat:crown')).status === 402, 'cannot buy without enough Splat Cash');
  {   // give A some cash directly in the database
    const { DatabaseSync } = await import('node:sqlite');
    const d = new DatabaseSync(path.join(dataDir, 'splatparty.db'));
    const row = d.prepare("SELECT id, stats FROM users WHERE username = 'Coral_Fan'").get();
    const st = JSON.parse(row.stats); st.cash = 2000;
    d.prepare('UPDATE users SET stats = ? WHERE id = ?').run(JSON.stringify(st), row.id); d.close();
  }
  const r1 = await buy('main:soaker');
  const j1 = await r1.json();
  ok(r1.status === 200 && j1.user.cash === 800 && j1.user.owned.includes('main:soaker'), 'bought the Pump Soaker (2000 -> 800 cash)');
  ok((await buy('main:soaker')).status === 409, 'cannot buy the same item twice');
  ok((await buy('nope:thing')).status === 404, 'unknown items are rejected');
  const g = new Client(null);
  await g.wait(m => m.t === 'welcome', 3000);
  g.send({ t: 'hello', name: 'Hax', loadout: { main: 'bucket', sub: 'beetle', special: 'frog', char: 'kai', hat: 'crown' } });
  g.send({ t: 'queue', mode: '1v1' });
  const gs = await g.wait(m => m.t === 'start', 6000, 'guest match');
  const gp = gs.players.find(p => p.id === gs.you);
  ok(gp.main === 'pistol' && gp.sub === 'balloon' && gp.special === 'storm' && !gp.hat, 'locked gear is swapped for starter gear on the server');
  g.close();

  console.log('Daily bonus and challenges');
  const claim = () => fetch(`${BASE}/api/daily/claim`, { method: 'POST', headers: { cookie: a.cookie, 'content-type': 'application/json' }, body: '{}' });
  const c1 = await claim(); const cj = await c1.json();
  ok(c1.status === 200 && cj.cash === 100 && cj.user.daily.claimed && cj.user.daily.streak === 1, 'daily bonus pays 100 Splat Cash on day 1');
  ok((await claim()).status === 409, 'daily bonus can only be claimed once a day');
  ok(cj.user.daily.challenges.length === 3, 'three daily challenges are offered');
  {
    const { applyDaily, claimBonus, challengesFor } = await import('../shared/daily.js');
    const st = { cash: 0 };
    claimBonus(st, '2026-03-01'); claimBonus(st, '2026-03-02');
    ok(st.daily.streak === 2 && st.cash === 225, 'coming back the next day grows the streak and the bonus');
    const ch = challengesFor('2026-03-02')[0];
    const line = { painted: 99999, splats: 99, specials: 99, medals: ['a', 'b', 'c'], won: true, main: ch.key.startsWith('win:') ? ch.key.slice(4) : 'pistol' };
    let fin = []; for (let i = 0; i < 3; i++) fin = fin.concat(applyDaily(st, line, '2026-03-02'));
    ok(fin.some(c => c.id === ch.id) && fin.length === new Set(fin.map(c => c.id)).size, 'finishing a challenge pays out once');
  }

  console.log('Find a friend');
  A.send({ t: 'friendSearch', q: 'shel' });
  const fs1 = await A.wait(m => m.t === 'friendSearch', 3000, 'friend search');
  ok(fs1.list.length === 0, 'search hides players you have blocked');
  B.send({ t: 'friendSearch', q: 'zzzz' });
  ok((await B.wait(m => m.t === 'friendSearch', 3000)).list.length === 0, 'search with no match returns nothing');
  A.send({ t: 'unblock', id: bId });
  await A.wait(m => m.t === 'friends', 3000, 'unblocked');
  await new Promise(r => setTimeout(r, 350));
  A.send({ t: 'friendSearch', q: 'shel' });
  const fs2 = await A.wait(m => m.t === 'friendSearch', 3000, 'friend search 2');
  ok(fs2.list.some(u => u.username === 'ShelbyCan') && !fs2.list.some(u => u.username === 'Coral_Fan'), 'search finds players by the start of their name (not yourself)');

  console.log('Leaderboard');
  const lb = await (await fetch(`${BASE}/api/leaderboard`)).json();
  ok(lb.top.length >= 2 && lb.top[0].xp > 0 && lb.top.every((u, i) => !i || lb.top[i - 1].xp >= u.xp), 'leaderboard lists players by XP');

  A.close(); B.close();
} catch (e) {
  console.error(e); failures++;
} finally {
  srv.kill('SIGTERM');
  await new Promise(r => srv.on('exit', r));
  rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
