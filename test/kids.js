// Kid accounts (Round 8): an under-13 account (or one that hasn't answered) plays everything, but
// friends, parties and voice stay off until a parent approves each one, and other players see a
// generated name. Runs a real server and uses the real admin command to record approval.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const PORT = 20000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), 'splat-kids-'));
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failures++; };

const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, BOT_FILL_SECONDS: '1', MATCH_SECONDS: '3', COUNTDOWN_SECONDS: '1', REGISTER_PER_MIN: '50', VOICE_SWEEP_MS: '300' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((res, rej) => { let t = ''; srv.stdout.on('data', d => { t += d; if (/listening/.test(t)) res(); }); srv.on('exit', c => rej(new Error('server exited ' + c))); });

async function register(username, age) {
  const r = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'correct-horse-9', age }) });
  return r.headers.get('set-cookie')?.split(';')[0];
}
const connect = cookie => new Promise(res => {
  const msgs = [], waiters = [];
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie } });
  ws.on('message', d => { const m = JSON.parse(d); msgs.push(m); for (const w of waiters.splice(0)) if (!w(m)) waiters.push(w); });
  const c = {
    msgs, send: o => ws.send(JSON.stringify(o)), close: () => ws.close(),
    wait: (pred, ms = 4000, label = '') => {
      const hit = msgs.find(pred); if (hit) { msgs.splice(msgs.indexOf(hit), 1); return Promise.resolve(hit); }
      return new Promise((r, j) => { const t = setTimeout(() => j(new Error('timeout: ' + label)), ms); waiters.push(m => { if (!pred(m)) return false; clearTimeout(t); msgs.splice(msgs.indexOf(m), 1); r(m); return true; }); });
    },
  };
  ws.on('open', () => res(c));
});
const admin = (...args) => execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/admin.js', ...args], { env: { ...process.env, DATA_DIR: dataDir } }).toString();
const err = (c, label) => c.wait(m => m.t === 'error', 3000, label).then(m => m.msg).catch(() => '');

try {
  console.log('Kid accounts');
  const kc = await register('MayaSmith2015', 'under13');
  const ac = await register('GrownUp', '13plus');
  const me = await (await fetch(`${BASE}/api/me`, { headers: { cookie: kc } })).json();
  ok(me.account?.cabined === true && !me.account.friends && !me.account.parties && !me.account.voice, 'an under-13 account starts as a kid account with friends, parties and voice off');
  const safe = me.account.publicName;
  ok(/^[A-Z][a-z]+[A-Z][a-z]+\d{3}$/.test(safe) && !/maya|smith/i.test(safe), `other players will see a generated name (${safe}), not the username`);
  const K = await connect(kc), A = await connect(ac);
  await K.wait(m => m.t === 'welcome'); await A.wait(m => m.t === 'welcome');

  // Friends
  K.send({ t: 'friendAdd', username: 'GrownUp' });
  ok(/Ask a parent/.test(await err(K, 'kid friend add')), 'a kid account can\'t send a friend request (and is told to ask a parent)');
  A.send({ t: 'friendAdd', username: 'MayaSmith2015' });
  ok(/No player/.test(await err(A, 'add kid by username')), 'nobody can find or add a kid account by its username');
  A.send({ t: 'friendSearch', q: 'Maya' });
  const sr = await A.wait(m => m.t === 'friendSearch', 3000, 'search');
  ok(!sr.list.some(u => /maya/i.test(u.username)), 'kid accounts are hidden from friend search');

  // Parties
  K.send({ t: 'create', mode: '2v2' });
  ok(/Parties are off/.test(await err(K, 'kid create')), 'a kid account can\'t create a party');
  A.send({ t: 'create', mode: '2v2' });
  const lob = await A.wait(m => m.t === 'lobby' && m.invite, 3000, 'adult party');
  K.send({ t: 'join', code: lob.invite.code });
  ok(/Parties are off/.test(await err(K, 'kid join')), 'a kid account can\'t join a party by link');
  A.send({ t: 'leave' }); await A.wait(m => m.t === 'menu');

  // Voice
  K.send({ t: 'voiceOn' });
  const vs = await K.wait(m => m.t === 'voiceStatus' && m.reason === 'parent', 3000, 'kid voice');
  ok(vs.allowed === false, 'a kid account can\'t turn on voice');

  // Public matchmaking works, and others see the generated name.
  K.send({ t: 'queue', mode: '2v2' }); A.send({ t: 'queue', mode: '2v2' });
  ok(!!(await K.wait(m => m.t === 'queued', 3000, 'kid queued')), 'a kid account can queue for a public match');
  const st = await A.wait(m => m.t === 'start', 8000, 'match start');
  const names = st.players.map(p => p.name);
  ok(names.includes(safe) && !names.some(n => /maya/i.test(n)), 'in a match, other players see the generated name, never the username');
  await A.wait(m => m.t === 'end', 12000, 'end'); await K.wait(m => m.t === 'end', 12000, 'end k');
  const lb = await (await fetch(`${BASE}/api/leaderboard`)).json();
  ok(lb.top.some(r => r.username === safe) && !lb.top.some(r => /maya/i.test(r.username)), 'the leaderboard shows the generated name');

  // A parent approves friends only (recorded with the admin command): only friends unlock.
  admin('consent', 'MayaSmith2015', 'friends');
  const me2 = await (await fetch(`${BASE}/api/me`, { headers: { cookie: kc } })).json();
  ok(me2.account.friends && !me2.account.parties && !me2.account.voice, 'approving "friends" turns on friends only');
  A.send({ t: 'friendAdd', username: safe });
  await A.wait(m => m.t === 'toast' && /Friend request sent/.test(m.msg), 3000, 'adult adds kid by shown name');
  K.send({ t: 'friendAccept', id: (await K.wait(m => m.t === 'friends' && m.list.some(f => f.status === 'incoming'), 3000, 'request arrives')).list.find(f => f.status === 'incoming').id });
  ok(!!(await K.wait(m => m.t === 'toast' && /now friends/.test(m.msg), 3000, 'friends')), 'with friends approved, the kid can accept a friend request (found by the generated name)');
  K.send({ t: 'create', mode: '2v2' });
  ok(/Parties are off/.test(await err(K, 'kid create 2')), 'parties stay off');
  K.send({ t: 'voiceOn' });
  ok((await K.wait(m => m.t === 'voiceStatus', 3000, 'voice 2')).allowed === false, 'voice stays off');

  // Withdrawn: everything goes off again.
  admin('consent-withdraw', 'MayaSmith2015');
  K.send({ t: 'friendAdd', username: 'GrownUp' });
  ok(/Ask a parent/.test(await err(K, 'after withdraw')), 'a withdrawn approval switches friends off again');

  // Voice (Round 13): a parent can allow it, but voice is friends-only, so it needs friends too.
  admin('consent', 'MayaSmith2015', 'voice');
  K.msgs.length = 0; K.send({ t: 'voiceOn' });
  ok((await K.wait(m => m.t === 'voiceStatus', 3000, 'voice only')).allowed === false, 'voice approved without friends: still no voice (no one to talk to)');
  admin('consent', 'MayaSmith2015', 'friends,voice');
  K.msgs.length = 0; K.send({ t: 'voiceOn' }); K.send({ t: 'voiceSetup' });
  ok((await K.wait(m => m.t === 'voiceStatus', 3000, 'voice+friends')).allowed === true, 'voice and friends approved: the kid can turn voice on');
  K.msgs.length = 0;
  admin('consent-withdraw', 'MayaSmith2015');
  ok(!!(await K.wait(m => m.t === 'voiceStatus' && m.allowed === false, 3000, 'voice cut').catch(() => null)), 'withdrawing approval cuts voice within one sweep');

  // Parties: a parent allows them (with friends), the kid hosts one. It stays friends-only: the kid
  // can't open it to anyone with the link, a guest can't get in, a friend can. Then the parent
  // withdraws: within one sweep the kid is out, the party's invite is dead, host actions are refused.
  admin('consent', 'MayaSmith2015', 'friends,parties');
  K.send({ t: 'create', mode: '2v2' });
  let kl = await K.wait(m => m.t === 'lobby' && m.invite, 3000, 'kid party with permission');
  ok(!!kl.invite?.code && kl.access === 'friends', 'with parties approved, the kid can host a party, and it starts friends-only');
  K.send({ t: 'invite', access: 'link' });
  ok(/stay friends-only/.test(await err(K, 'kid opens to link')), 'a kid host can\'t switch their party to "anyone with the link"');
  const G = await connect(''); await G.wait(m => m.t === 'welcome');
  G.send({ t: 'join', code: kl.invite.code });
  ok(/isn't valid/.test(await err(G, 'guest into kid party')), 'a guest with the link can\'t join a kid\'s party');
  G.close();
  A.send({ t: 'join', code: kl.invite.code });
  await A.wait(m => m.t === 'lobby' && m.players?.length === 2, 3000, 'friend joins kid party');
  ok(true, 'a friend of the kid can join with the link');
  admin('consent-withdraw', 'MayaSmith2015');
  const ended = await K.wait(m => m.t === 'error' && /Parties are off on your account now/.test(m.msg), 3000, 'kid removed by sweep').catch(() => null);
  ok(!!ended, 'withdrawing permission takes the kid out of the party within one sweep');
  ok(!!(await A.wait(m => m.t === 'toast' && /party ended/i.test(m.msg), 3000, 'adult told').catch(() => null)), 'the other members are told the party ended');
  const C = await connect(await register('Bystander', '13plus')); await C.wait(m => m.t === 'welcome');
  C.send({ t: 'join', code: kl.invite.code });
  ok(/isn't valid/.test(await err(C, 'dead invite')), 'the old invite code no longer works');
  K.msgs.length = 0;                                                            // forget earlier matches' messages
  K.send({ t: 'queueParty', mode: '2v2' }); K.send({ t: 'start' });
  const after = await K.wait(m => m.t === 'start' || m.t === 'queued', 1200, 'nothing starts').catch(() => null);
  ok(!after, 'the kid can\'t queue or start a party match any more');
  C.close();

  // No age answer counts as a kid account too.
  const nc = await register('NoAnswerYet', '13plus');
  execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', `import('./server/db.js').then(({ openDb }) => { const db = openDb(process.env.DATA_DIR); const u = db.userByName('NoAnswerYet'); db.setVoice(u.id, { ...db.voice(u.id), age_group: null }); db.close(); })`], { env: { ...process.env, DATA_DIR: dataDir } });
  ok((await (await fetch(`${BASE}/api/me`, { headers: { cookie: nc } })).json()).account.cabined === true, 'an account with no age answer is a kid account until it answers');
  K.close(); A.close();
} catch (e) { console.error(e); failures++; }

srv.kill('SIGTERM');
await new Promise(r => srv.on('exit', r));
rmSync(dataDir, { recursive: true, force: true });
console.log(failures ? `${failures} check(s) failed` : 'All kid-account checks passed');
process.exit(failures ? 1 : 0);
