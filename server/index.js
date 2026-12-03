// Splat Party game server: static file hosting + WebSocket game protocol.
import http from 'node:http';
import fsSync from 'node:fs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TICK_RATE, sanitizeLoadout, sanitizeName, LAUNCH_PLAYLIST, MODES } from '../shared/config.js';
import { matchmakingModes } from '../shared/season.js';
import { enforceOwnership } from '../shared/shop.js';
import { currentRotation, STAGES } from '../shared/stages.js';
import { Matchmaker } from './matchmaker.js';
import { openDb } from './db.js';
import { startBackups } from './backup.js';
import { createAuth, publicProfile } from './auth.js';
import { createSocial } from './social.js';
import { permissionsFor } from './permissions.js';
import { applyMatch, applyCareer } from '../shared/progression.js';
import { setEventTimezone } from '../shared/events.js';
setEventTimezone(process.env.EVENT_TIMEZONE);

const env = (k, d) => (process.env[k] !== undefined ? process.env[k] : d);
const PORT = Number(env('PORT', 8080));
const HOST = env('HOST', '0.0.0.0');
const MAX_CONNECTIONS = Number(env('MAX_CONNECTIONS', 2000));
const MAX_MATCHES = Number(env('MAX_MATCHES', 250));
const BOT_FILL_SECONDS = Number(env('BOT_FILL_SECONDS', 30));
const MATCH_SECONDS = env('MATCH_SECONDS') ? Number(env('MATCH_SECONDS')) : undefined;
const ALLOWED_ORIGINS = env('ALLOWED_ORIGINS', '').split(',').map(s => s.trim()).filter(Boolean);
const MAX_MSGS_PER_SEC = 90;
// WebRTC servers for party voice chat. STUN is free; add a TURN server (e.g. coturn)
// so players behind strict school/home firewalls can still connect.
const ICE_SERVERS = [{ urls: env('STUN_URL', 'stun:stun.l.google.com:19302') }];
if (env('TURN_URL')) ICE_SERVERS.push({ urls: env('TURN_URL'), username: env('TURN_USER', ''), credential: env('TURN_PASS', '') });
const DATA_DIR = env('DATA_DIR', path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'));
const TRUST_PROXY = env('TRUST_PROXY', '0') === '1';
// Launch playlist (see shared/config.js). LAUNCH_PLAYLIST=1 turns it on; LAUNCH_MODES and
// LAUNCH_STAGES (comma-separated ids) override the lists. Unknown ids are ignored.
{
  const list = (k, ok) => String(env(k, '')).split(',').map(x => x.trim()).filter(ok);
  const v = String(env('LAUNCH_PLAYLIST', '')).toLowerCase();
  if (v) LAUNCH_PLAYLIST.on = ['1', 'true', 'on', 'yes'].includes(v);
  const modes = list('LAUNCH_MODES', m => MODES[m] && !MODES[m].hidden);
  if (modes.length) LAUNCH_PLAYLIST.modes = modes;
  const stages = list('LAUNCH_STAGES', id => STAGES.some(st => st.id === id && !st.event && !st.career && !st.classic));
  if (stages.length >= 2) LAUNCH_PLAYLIST.stages = stages;
}
const COOKIE_SECURE = env('COOKIE_SECURE') === undefined ? undefined : env('COOKIE_SECURE') === '1';

const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  warn: (...a) => console.warn(new Date().toISOString(), ...a),
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATIC = [
  { prefix: '/shared/', dir: path.join(ROOT, 'shared') },
  { prefix: '/vendor/babylon/', dir: path.join(ROOT, 'node_modules', 'babylonjs'), allow: ['babylon.js'], immutable: true },
  { prefix: '/vendor/babylon-loaders/', dir: path.join(ROOT, 'node_modules', 'babylonjs-loaders'), allow: ['babylonjs.loaders.min.js'], immutable: true },
  { prefix: '/', dir: path.join(ROOT, 'public') },
];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.glb': 'model/gltf-binary', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};
const fileCache = new Map();
// A fingerprint of the game code. The page carries it; if the server's differs (it was updated
// while a tab stayed open), the game reloads itself rather than run old code against new maps.
const BUILD = (() => {
  const h = crypto.createHash('sha1');
  const walk = dir => { for (const f of fsSync.readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) { const p = path.join(dir, f.name); if (f.isDirectory()) { if (f.name !== 'models' && f.name !== 'vendor') walk(p); } else if (/\.(js|css|html)$/.test(f.name)) h.update(f.name).update(fsSync.readFileSync(p)); } };
  try { walk(path.join(ROOT, 'shared')); walk(path.join(ROOT, 'public')); } catch (err) { log.warn?.('build fingerprint failed', err); }
  return h.digest('base64url').slice(0, 12);
})();

const db = openDb(DATA_DIR);
const backups = env('BACKUPS', '1') === '0' ? null : startBackups({ db, dataDir: DATA_DIR, log, keepDays: Number(env('BACKUP_KEEP_DAYS', 14)) });
const auth = createAuth({
  db, log, cookieSecure: COOKIE_SECURE, trustProxy: TRUST_PROXY,
  registerPerMin: Number(env('REGISTER_PER_MIN', '5')) || 5,   // sign-ups per IP per minute (tests raise it)
  publicUrl: env('PUBLIC_URL', '').replace(/\/$/, ''),
  google: { clientId: env('GOOGLE_CLIENT_ID', ''), clientSecret: env('GOOGLE_CLIENT_SECRET', '') },
  onAge: id => social?.pushVoiceStatus(id),   // social is created below; this only runs on a request
});

// Save progress for every logged-in player when a match ends.
function saveResults(match, res) {
  const out = {};
  for (const p of match.players) {
    if (!p.userId) continue;
    const user = db.userById(p.userId);
    if (!user) continue;
    let line = res.players.find(l => l.id === p.id);
    // Quitting counts as a loss with only what you earned before you left: no win, streak or medals
    // from the bot that finished your slot.
    const quit = !!p.disconnected;
    if (quit) line = { ...line, ...(p.leftWith || {}), won: false, draw: false, medals: [] };
    const won = line.won ?? res.winner === p.team, draw = line.draw ?? res.winner === -1;
    const prog = applyMatch(user.stats, {
      painted: line.painted, splats: line.splats, deaths: line.deaths, specials: line.specials,
      won, draw, mode: res.mode, stage: res.stage, main: line.main, private: match.isPrivate && !match.career, events: res.events,   // Splat City keeps full rewards
      medals: line.medals,
    });
    db.saveStats(user.id, prog.stats);
    db.addHistory(user.id, {
      mode: res.mode, stage: res.stage, result: won ? 'win' : draw ? 'draw' : 'loss',
      painted: line.painted, splats: line.splats, deaths: line.deaths, xp: prog.xpGained,
    });
    if (p.conn) p.conn.user = db.userById(user.id);
    out[p.id] = {
      xpGained: prog.xpGained, cashGained: prog.cashGained, dailyDone: prog.dailyDone.map(c => ({ text: c.text, cash: c.cash })), weeklyDone: prog.weeklyDone.map(c => ({ text: c.text, cash: c.cash })),
      passRewards: prog.passRewards, passPts: prog.passPts, cashBonus: prog.cashBonus, breakdown: prog.breakdown, levelBefore: prog.levelBefore,
      levelAfter: prog.levelAfter, newAwards: prog.newAwards, profile: publicProfile(db.userById(user.id)),
    };
  }
  return out;
}

let social = null;
const mm = new Matchmaker({
  botFillSeconds: BOT_FILL_SECONDS, matchSeconds: MATCH_SECONDS, countdownSeconds: env('COUNTDOWN_SECONDS', undefined) !== undefined ? Number(env('COUNTDOWN_SECONDS')) : undefined, maxMatches: MAX_MATCHES, log,
  onResult: saveResults, onStatus: c => social?.onStatus(c),
  careerDone: c => db.userById(c.user.id)?.stats.career?.done || [],
  // Career missions pay out the moment they're finished, to every signed-in crew member.
  onCareerReward: (match, ms, repeat) => {
    for (const p of match.players) {
      if (!p.conn || p.team !== 0) continue;
      if (!p.userId) { p.conn.send({ t: 'careerPay', id: ms.id, repeat, guest: true }); continue; }
      const user = db.userById(p.userId); if (!user) continue;
      const pay = applyCareer(user.stats, ms, repeat);
      db.saveStats(user.id, user.stats);
      p.conn.user = db.userById(user.id);
      p.conn.send({ t: 'careerPay', id: ms.id, repeat, ...pay, profile: publicProfile(p.conn.user) });
    }
  },
});
social = createSocial({ db, mm, log, voiceSweepMs: Number(env('VOICE_SWEEP_MS', '5000')) || 5000, voiceEnabled: !/^(0|false|off|no)$/i.test(env('VOICE_ENABLED', '1')) });
mm.canShareParty = social.canShareParty;
mm.friendOfMember = social.friendOfMember;
mm.defaultAccess = social.defaultAccess;
mm.canParty = social.canParty;
// Parent withdrew party permission? Within one sweep the kid is out of the party (same pace as voice).
const partySweep = setInterval(() => mm.sweepParties(), Number(env('VOICE_SWEEP_MS', '5000')) || 5000);
partySweep.unref?.();
const startedAt = Date.now();
let draining = false;

// ------------------------------------------------------------------ HTTP
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz') {
    res.writeHead(draining ? 503 : 200, { 'content-type': 'text/plain' });
    return res.end(draining ? 'draining' : 'ok');
  }
  if (url.pathname === '/api/status') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({
      ...mm.stats(), connections: wss.clients.size, uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      tickMs: Math.round(tickStats.avg * 100) / 100, rotation: currentRotation(),
      stages: STAGES.map(s => ({ id: s.id, name: s.name })),
    }));
  }
  try {
    if (await auth.handle(req, res, url)) return;
  } catch (err) {
    log.warn('api error', err);
    if (!res.headersSent) { res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"error":"Server error"}'); }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

  const route = STATIC.find(r => url.pathname.startsWith(r.prefix));
  let rel;
  try { rel = decodeURIComponent(url.pathname.slice(route.prefix.length)); } catch { res.writeHead(400); return res.end(); }
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  else if (route.prefix === '/' && !path.extname(rel) && !rel.includes('/')) rel += '.html';   // /privacy -> privacy.html
  if (route.allow && !route.allow.includes(rel)) { res.writeHead(404); return res.end(); }
  const file = path.normalize(path.join(route.dir, rel));
  if (!file.startsWith(route.dir + path.sep)) { res.writeHead(403); return res.end(); }
  try {
    let entry = fileCache.get(file);
    if (!entry) {
      const st = await stat(file);
      if (!st.isFile()) throw new Error('not a file');
      let body = await readFile(file);
      if (rel === 'index.html' && route.prefix === '/') body = Buffer.from(String(body).replace('</head>', `  <meta name="sp-build" content="${BUILD}">\n</head>`));
      const type = MIME[path.extname(file)] || 'application/octet-stream';
      entry = { body, type, etag: '"' + crypto.createHash('sha1').update(body).digest('base64url').slice(0, 20) + '"' };
      // Pre-compress text assets once (brotli + gzip) and keep them in memory.
      if (/^(text|application\/(json|manifest))|svg/.test(type) && body.length > 1024) {
        entry.br = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: body.length > 1e6 ? 9 : 11 } });
        entry.gz = zlib.gzipSync(body, { level: 9 });
      }
      if (process.env.NODE_ENV === 'production' || route.immutable) fileCache.set(file, entry);
    }
    const ae = String(req.headers['accept-encoding'] || '');
    let out = entry.body, enc;
    if (entry.br && /\bbr\b/.test(ae)) { out = entry.br; enc = 'br'; }
    else if (entry.gz && /\bgzip\b/.test(ae)) { out = entry.gz; enc = 'gzip'; }
    const headers = {
      'content-type': entry.type,
      'cache-control': route.immutable ? 'public, max-age=31536000, immutable'
        : 'no-cache',     // always check for a newer version (answers 304 when unchanged), so updates show up right away
      etag: entry.etag,
      'x-content-type-options': 'nosniff',
      'content-length': out.length,
      vary: 'accept-encoding',
    };
    if (enc) headers['content-encoding'] = enc;
    if (!route.immutable && req.headers['if-none-match'] === entry.etag) { delete headers['content-length']; res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : out);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

// ------------------------------------------------------------------ WebSocket
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 16384, perMessageDeflate: false,
  verifyClient: (info, cb) => {
    if (draining) return cb(false, 503, 'Server restarting');
    if (wss.clients.size >= MAX_CONNECTIONS) return cb(false, 503, 'Server full');
    if (ALLOWED_ORIGINS.length && !ALLOWED_ORIGINS.includes(info.origin)) return cb(false, 403, 'Origin not allowed');
    cb(true);
  },
});

wss.on('connection', (ws, req) => {
  let user = null;
  try { user = auth.userFromRequest(req); } catch (err) { console.warn('auth on connect failed:', err.message); }   // a bad cookie or DB hiccup: join as a guest
  const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
  const client = {
    ws, user, ip, name: user ? (user.shownName = permissionsFor(db, user.id).publicName) : sanitizeName(''),
    loadout: enforceOwnership(sanitizeLoadout(user?.loadout), user?.stats?.owned || null), state: null,
    msgCount: 0, msgWindow: Date.now(),
    send(obj) {
      if (ws.readyState !== 1) return;
      // Slow consumer protection: drop snapshots if the socket is backed up.
      if (ws.bufferedAmount > 512 * 1024) {
        if (obj.t === 's') return;
        if (ws.bufferedAmount > 4 * 1024 * 1024) return ws.terminate();
      }
      ws.send(JSON.stringify(obj));
    },
  };

  client.send({
    t: 'welcome', build: BUILD, rotation: currentRotation(), now: Date.now(), tickRate: TICK_RATE, user: publicProfile(user),
    account: user ? permissionsFor(db, user.id) : null,   // kid account? what's switched on? the name others see
    playlist: { on: LAUNCH_PLAYLIST.on, modes: LAUNCH_PLAYLIST.modes, featured: LAUNCH_PLAYLIST.featured, stages: LAUNCH_PLAYLIST.stages },
    ice: ICE_SERVERS,
  });
  social.onConnect(client);

  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    const now = Date.now();
    if (now - client.msgWindow > 1000) { client.msgWindow = now; client.msgCount = 0; }
    if (++client.msgCount > MAX_MSGS_PER_SEC) return; // silently drop floods
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'in': mm.input(client, msg); break;
      case 'hello':
        client.name = client.user ? client.user.shownName : sanitizeName(msg.name);
        client.loadout = enforceOwnership(sanitizeLoadout(msg.loadout), client.user ? (db.userById(client.user.id)?.stats.owned || []) : null);
        if (client.user) db.saveLoadout(client.user.id, client.loadout);
        client.rookie = client.user ? (db.userById(client.user.id)?.stats.matches || 0) < 3 : msg.rookie === true;   // first matches get gentler bots
        break;
      case 'qc': mm.quickChat(client, msg.i); break;
      case 'tp': mm.teleport(client, msg.id); break;
      case 'career': mm.startCareer(client, msg.done, msg.chapter); break;
      case '__unused':
        break;
      case 'queue': mm.enqueue(client, String(msg.mode)); break;
      case 'vote': mm.vote(client, String(msg.stage)); break;
      case 'cancel': case 'leave': mm.removeEverywhere(client); client.send({ t: 'menu' }); break;
      case 'rejoin': mm.rejoin(client, msg.token); break;
      case 'unqueue': mm.unqueue(client); break;
      case 'create': mm.createLobby(client, String(msg.mode)); break;
      case 'join': mm.joinLobby(client, msg.code); break;
      case 'invite': mm.setInvite(client, { renew: msg.renew === true, access: msg.access }); break;
      case 'mode': mm.setLobbyMode(client, String(msg.mode)); break;
      case 'start': mm.startLobby(client, msg.versus === true); break;
      case 'lobbyOpt': mm.setLobbyOptions(client, { seconds: Number(msg.seconds) || undefined, bots: typeof msg.bots === 'boolean' ? msg.bots : undefined }); break;
      case 'ping': client.send({ t: 'pong', c: msg.c }); break;
      default: social.handle(client, msg);
    }
  });
  ws.on('close', () => { mm.removeEverywhere(client, { dropped: true }); social.onDisconnect(client); });
  ws.on('error', () => {});
});

// Heartbeat: drop dead sockets every 20 seconds.
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws._spDead) { ws.terminate(); continue; }
    ws._spDead = true;
    ws.ping();
  }
}, 20000);
wss.on('connection', ws => ws.on('pong', () => { ws._spDead = false; }));

// ------------------------------------------------------------------ Game loop
const tickStats = { avg: 0 };
const TICK_MS = 1000 / TICK_RATE;
let nextTick = performance.now();
let lastQueueCheck = 0;
function loop() {
  const t0 = performance.now();
  try {
    mm.step();
    if (t0 - lastQueueCheck > 1000) { mm.tickQueues(); lastQueueCheck = t0; }
  } catch (err) {
    log.warn('tick error', err);
  }
  const dt = performance.now() - t0;
  tickStats.avg = tickStats.avg * 0.98 + dt * 0.02;
  nextTick += TICK_MS;
  const now = performance.now();
  if (now - nextTick > 250) nextTick = now; // we fell far behind; don't spiral
  setTimeout(loop, Math.max(0, nextTick - now));
}
loop();

server.listen(PORT, HOST, () => {
  log.info(`Splat Party listening on http://${HOST}:${PORT}`);
  log.info(LAUNCH_PLAYLIST.on
    ? `Launch playlist ON: matchmaking modes ${matchmakingModes().join(', ')} (this week); stages ${LAUNCH_PLAYLIST.stages.join(', ')}. Practice and private parties keep everything.`
    : 'Launch playlist off: every public mode and stage is in matchmaking (set LAUNCH_PLAYLIST=1 in .env to narrow it).');
});

// ------------------------------------------------------------------ Graceful shutdown
function shutdown(signal) {
  if (draining) return;
  draining = true;
  mm.draining = true;
  log.info(`${signal} received: draining (${mm.matches.size} matches running)`);
  for (const q of Object.values(mm.queues)) for (const g of q.groups.splice(0)) for (const c of g.clients) {
    mm.setState(c, null);
    c.send({ t: 'error', msg: 'Server is restarting, please re-queue.' });
  }
  const deadline = Date.now() + Number(env('DRAIN_SECONDS', 200)) * 1000;
  const check = setInterval(() => {
    if (mm.matches.size === 0 || Date.now() > deadline) {
      clearInterval(check); clearInterval(heartbeat);
      for (const ws of wss.clients) ws.close(1012, 'Server restarting');
      server.close(() => { db.close(); process.exit(0); });
      setTimeout(() => process.exit(0), 3000).unref();
    }
  }, 500);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
