// Launch playlist switched on from the environment (LAUNCH_PLAYLIST=1): public matchmaking refuses
// modes outside the playlist, even from a raw WebSocket message, while private parties keep every mode.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const PORT = 19000 + Math.floor(Math.random() * 1000);
const dataDir = mkdtempSync(path.join(tmpdir(), 'splat-playlist-'));
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failures++; };

const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, LAUNCH_PLAYLIST: '1', LAUNCH_MODES: 'soak,ffa', BOT_FILL_SECONDS: '1', MATCH_SECONDS: '3', COUNTDOWN_SECONDS: '1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let logText = '';
await new Promise((res, rej) => {
  srv.stdout.on('data', d => { logText += d; if (/Launch playlist/.test(logText)) res(); });
  srv.on('exit', c => rej(new Error('server exited ' + c)));
});

const connect = () => new Promise(res => {
  const msgs = [], waiters = [];
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  ws.on('message', d => { const m = JSON.parse(d); msgs.push(m); for (const w of waiters.splice(0)) if (!w(m)) waiters.push(w); });
  const c = {
    send: o => ws.send(JSON.stringify(o)), close: () => ws.close(),
    wait: (pred, ms = 5000, label = '') => {
      const hit = msgs.find(pred); if (hit) { msgs.splice(msgs.indexOf(hit), 1); return Promise.resolve(hit); }
      return new Promise((r, j) => { const t = setTimeout(() => j(new Error('timeout: ' + label)), ms); waiters.push(m => { if (!pred(m)) return false; clearTimeout(t); msgs.splice(msgs.indexOf(m), 1); r(m); return true; }); });
    },
  };
  ws.on('open', () => res(c));
});

try {
  console.log('Launch playlist');
  ok(/Launch playlist ON/.test(logText) && /soak, ffa/.test(logText), 'the server log says the playlist is on, with its modes and stages');
  const A = await connect();
  const hello = await A.wait(m => m.t === 'welcome', 5000, 'welcome');
  ok(hello.playlist?.on === true, 'the welcome message tells the game the playlist is on');
  A.send({ t: 'queue', mode: 'hill' });
  const e = await A.wait(m => m.t === 'error', 3000, 'refused');
  ok(/Practice and private parties/.test(e.msg), 'a raw queue message for a mode outside the playlist is refused');
  A.send({ t: 'queue', mode: 'soak' });
  ok(!!(await A.wait(m => m.t === 'queued', 3000, 'queued')), 'a playlist mode queues normally');
  A.send({ t: 'cancel' });
  await A.wait(m => m.t === 'menu', 3000, 'menu');
  A.send({ t: 'create', mode: 'hill' });
  const lob = await A.wait(m => m.t === 'lobby' && m.mode === 'hill', 3000, 'hill party');
  ok(!!lob, 'a private party can still pick a mode outside the playlist');
  A.send({ t: 'start' });
  const st = await A.wait(m => m.t === 'start', 8000, 'private start');
  ok(st.mode === 'hill', 'and play it as a private match');
  A.close();
} catch (err) { console.error(err); failures++; }

srv.kill('SIGTERM');
await new Promise(r => srv.on('exit', r));
rmSync(dataDir, { recursive: true, force: true });
console.log(failures ? `${failures} check(s) failed` : 'All playlist checks passed');
process.exit(failures ? 1 : 0);
