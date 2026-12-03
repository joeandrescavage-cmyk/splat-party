// Accounts: username/password and "Sign in with Google" (OAuth 2.0 code flow).
// Only a minimal profile is stored: username + password hash, or Google's
// opaque account id. No emails or real names are kept.
import crypto from 'node:crypto';
import { permissionsFor } from './permissions.js';
import { promisify } from 'node:util';
import { emptyStats, levelFromXp, rankForLevel } from '../shared/progression.js';
import { sanitizeLoadout } from '../shared/config.js';
import { ITEMS, enforceOwnership } from '../shared/shop.js';
import { claimBonus, dailyView } from '../shared/daily.js';
import { seasonView } from '../shared/season.js';
import { badUsername } from '../shared/wordfilter.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;
const COOKIE = 'sp_session';

export function validUsername(u) {
  if (typeof u !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(u)) return 'Usernames are 3-16 letters, numbers or _.';
  if (badUsername(u)) return 'Please choose a different username.';
  return null;
}

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function verifyPassword(pw, stored) {
  const [alg, salt, key] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(key, 'base64');
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const raw = part.slice(i + 1).trim();
    // A malformed %-escape (e.g. "%E0") must not throw: keep the raw value instead.
    try { out[part.slice(0, i).trim()] = decodeURIComponent(raw); } catch { out[part.slice(0, i).trim()] = raw; }
  }
  return out;
}

export function publicProfile(user) {
  if (!user) return null;
  const s = { ...emptyStats(), ...user.stats };
  const level = levelFromXp(s.xp);
  return {
    username: user.username, google: user.passHash.startsWith('google$'),
    level, rank: rankForLevel(level), xp: s.xp,
    stats: {
      matches: s.matches, wins: s.wins, losses: s.losses, draws: s.draws, turf: s.turf,
      splats: s.splats, deaths: s.deaths, streak: s.streak, bestStreak: s.bestStreak,
    },
    awards: s.awards, loadout: user.loadout,
    cash: s.cash || 0, career: s.career?.done || [], owned: s.owned || [], daily: dailyView(s), season: seasonView(s),
  };
}

export function createAuth({ db, log, cookieSecure, trustProxy, google, publicUrl, registerPerMin = 5, onAge = () => {}, fetchImpl = fetch }) {
  // Google sign-in asks "Are you 13 or older?" before leaving for Google. The answer waits here,
  // keyed by the OAuth state, for up to 10 minutes; the callback creates the account with it.
  const oauthAge = new Map();
  // Simple fixed-window rate limiter per IP for auth endpoints.
  const hits = new Map();
  const limited = (ip, max = 10) => {
    const now = Date.now();
    let h = hits.get(ip);
    if (!h || now - h.t > 60000) { h = { t: now, n: 0 }; hits.set(ip, h); }
    return ++h.n > max;
  };
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (now - v.t > 60000) hits.delete(k); db.purgeSessions(); }, 60000).unref();

  const ipOf = req => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
  const isSecure = req => cookieSecure ?? (req.headers['x-forwarded-proto'] === 'https' || !!req.socket.encrypted);

  function setSessionCookie(req, res, token, maxAge) {
    const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
    if (isSecure(req)) parts.push('Secure');
    res.setHeader('set-cookie', parts.join('; '));
  }

  function startSession(req, res, userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.addSession(sha(token), userId, Date.now() + SESSION_DAYS * 86400000);
    db.touchLogin(userId);
    setSessionCookie(req, res, token, SESSION_DAYS * 86400);
  }

  /** Resolve the logged-in user from a request's cookies (HTTP or WebSocket upgrade). */
  function userFromRequest(req) {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (!token) return null;
    const s = db.session(sha(token));
    if (!s || s.expires_at < Date.now()) return null;
    return db.userById(s.user_id);
  }

  const json = (res, code, obj) => {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  const readBody = req => new Promise((resolve) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 4096) req.destroy(); else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });

  const googleEnabled = !!(google.clientId && google.clientSecret);
  const redirectUri = req => `${publicUrl || `${isSecure(req) ? 'https' : 'http'}://${req.headers.host}`}/api/auth/google/callback`;

  /** Returns true if it handled the request. */
  async function handle(req, res, url) {
    const p = url.pathname;
    if (!p.startsWith('/api/')) return false;

    if (p === '/api/me' && req.method === 'GET') {
      const u = userFromRequest(req);
      json(res, 200, { user: publicProfile(u), account: u ? permissionsFor(db, u.id) : null, history: u ? db.history(u.id) : [], googleEnabled, needsAge: !!u && !db.voice(u.id).age_group });
      return true;
    }
    if (p === '/api/leaderboard' && req.method === 'GET') {
      // Kid accounts are listed under their generated name, never the username they typed.
      json(res, 200, { top: db.leaderboard(25).map(({ id, ...r }) => ({ ...r, username: permissionsFor(db, id).publicName, rank: rankForLevel(r.level) })) });
      return true;
    }
    // CSRF guard for state-changing JSON endpoints: require same-origin JSON requests.
    const sameOrigin = () => {
      const o = req.headers.origin;
      return !o || o === `${isSecure(req) ? 'https' : 'http'}://${req.headers.host}` || (publicUrl && o === publicUrl);
    };

    if (p === '/api/register' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      if (limited(ipOf(req), registerPerMin)) return json(res, 429, { error: 'Too many attempts. Wait a minute.' }), true;
      const { username, password, age } = await readBody(req);
      const bad = validUsername(username);
      if (age !== '13plus' && age !== 'under13') return json(res, 400, { error: 'Please answer: are you 13 or older?' }), true;
      if (bad) return json(res, 400, { error: bad }), true;
      if (typeof password !== 'string' || password.length < 8 || password.length > 128)
        return json(res, 400, { error: 'Passwords need at least 8 characters.' }), true;
      if (db.userByName(username)) return json(res, 409, { error: 'That username is taken.' }), true;
      let id;
      try { id = db.createUser(username, await hashPassword(password)); }
      catch { return json(res, 409, { error: 'That username is taken.' }), true; }
      db.setVoice(id, { ...db.voice(id), age_group: age });   // the only personal detail we keep, set once
      startSession(req, res, id);
      log.info(`user registered id=${id}`);
      json(res, 200, { user: publicProfile(db.userById(id)) });
      return true;
    }
    // Accounts made before the age question existed answer it once, after sign-in. This and sign-up
    // are the only ways a player sets it (the voice socket message only reads it).
    if (p === '/api/age' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      const u = userFromRequest(req);
      if (!u) return json(res, 401, { error: 'Log in first.' }), true;
      const { age } = await readBody(req);
      if (age !== '13plus' && age !== 'under13') return json(res, 400, { error: 'Pick one.' }), true;
      const v = db.voice(u.id);
      if (!v.age_group) db.setVoice(u.id, { ...v, age_group: age });   // set once; changing it later needs a moderator
      onAge(u.id);   // voice status updates now, in every open tab
      json(res, 200, { ok: true });
      return true;
    }
    if (p === '/api/login' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      if (limited(ipOf(req), 10)) return json(res, 429, { error: 'Too many attempts. Wait a minute.' }), true;
      const { username, password } = await readBody(req);
      const u = typeof username === 'string' ? db.userByName(username) : null;
      if (!u || typeof password !== 'string' || !(await verifyPassword(password, u.passHash)))
        return json(res, 401, { error: 'Wrong username or password.' }), true;
      startSession(req, res, u.id);
      json(res, 200, { user: publicProfile(u) });
      return true;
    }
    if (p === '/api/logout' && req.method === 'POST') {
      const token = parseCookies(req.headers.cookie)[COOKIE];
      if (token) db.delSession(sha(token));
      setSessionCookie(req, res, '', 0);
      json(res, 200, { ok: true });
      return true;
    }
    if (p === '/api/rename' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      const u = userFromRequest(req);
      if (!u) return json(res, 401, { error: 'Not logged in' }), true;
      if (limited(ipOf(req), 5)) return json(res, 429, { error: 'Too many attempts. Wait a minute.' }), true;
      const { username } = await readBody(req);
      const bad = validUsername(username);
      if (bad) return json(res, 400, { error: bad }), true;
      const other = db.userByName(username);
      if (other && other.id !== u.id) return json(res, 409, { error: 'That username is taken.' }), true;
      try { db.rename(u.id, username); } catch { return json(res, 409, { error: 'That username is taken.' }), true; }
      json(res, 200, { user: publicProfile(db.userById(u.id)) });
      return true;
    }
    if (p === '/api/loadout' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      const u = userFromRequest(req);
      if (!u) return json(res, 401, { error: 'Not logged in' }), true;
      db.saveLoadout(u.id, enforceOwnership(sanitizeLoadout(await readBody(req)), u.stats.owned));
      json(res, 200, { ok: true });
      return true;
    }
    // ---- Daily login bonus --------------------------------------------------
    if (p === '/api/daily/claim' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      const u = userFromRequest(req);
      if (!u) return json(res, 401, { error: 'Make a free account to get daily bonuses.' }), true;
      const st = { ...emptyStats(), ...db.userById(u.id).stats };
      const cash = claimBonus(st);
      if (!cash) return json(res, 409, { error: 'Already claimed today. Come back tomorrow!' }), true;
      db.saveStats(u.id, st);
      json(res, 200, { ok: true, cash, user: publicProfile(db.userById(u.id)) });
      return true;
    }
    // ---- Splat Shop: buy an item with Splat Cash ----------------------------
    if (p === '/api/shop/buy' && req.method === 'POST') {
      if (!sameOrigin()) return json(res, 403, { error: 'Bad origin' }), true;
      if (limited(ipOf(req), 30)) return json(res, 429, { error: 'Slow down a little.' }), true;
      const u = userFromRequest(req);
      if (!u) return json(res, 401, { error: 'Make a free account to shop.' }), true;
      const body = await readBody(req);
      const item = ITEMS[String(body?.id || '')];
      if (!item) return json(res, 404, { error: 'That item does not exist.' }), true;
      const fresh = db.userById(u.id);               // re-read so two quick buys can't double-spend
      const st = { ...emptyStats(), ...fresh.stats };
      st.owned = Array.isArray(st.owned) ? st.owned : [];
      if (st.owned.includes(item.id)) return json(res, 409, { error: 'You already own that.' }), true;
      if ((st.cash || 0) < item.price) return json(res, 402, { error: 'Not enough Splat Cash yet. Keep playing!' }), true;
      st.cash -= item.price;
      st.owned.push(item.id);
      db.saveStats(u.id, st);
      log.info?.(`shop: ${fresh.username} bought ${item.id} for ${item.price}`);
      json(res, 200, { ok: true, user: publicProfile(db.userById(u.id)) });
      return true;
    }

    // ---- Google sign-in -------------------------------------------------
    if (p === '/api/auth/google' && req.method === 'GET') {
      if (!googleEnabled) return json(res, 404, { error: 'Google sign-in is not configured.' }), true;
      const age = url.searchParams.get('age');
      if (age !== '13plus' && age !== 'under13') { res.writeHead(302, { location: `/?auth_error=${encodeURIComponent('Please answer: are you 13 or older?')}` }); res.end(); return true; }
      const state = crypto.randomBytes(16).toString('base64url');
      const now = Date.now();
      for (const [k, e] of oauthAge) if (e.exp < now) oauthAge.delete(k);
      if (oauthAge.size < 10000) oauthAge.set(state, { age, exp: now + 600e3 });
      const params = new URLSearchParams({
        client_id: google.clientId, redirect_uri: redirectUri(req), response_type: 'code',
        scope: 'openid', state, prompt: 'select_account',
      });
      res.writeHead(302, {
        location: `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
        'set-cookie': `sp_oauth=${state}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=600${isSecure(req) ? '; Secure' : ''}`,
      });
      res.end();
      return true;
    }
    if (p === '/api/auth/google/callback' && req.method === 'GET') {
      if (!googleEnabled) return json(res, 404, { error: 'Google sign-in is not configured.' }), true;
      const fail = msg => { res.writeHead(302, { location: `/?auth_error=${encodeURIComponent(msg)}` }); res.end(); return true; };
      const state = url.searchParams.get('state');
      if (!state || parseCookies(req.headers.cookie).sp_oauth !== state) return fail('Sign-in expired, please try again.');
      const pending = oauthAge.get(state); oauthAge.delete(state);
      if (!pending || pending.exp < Date.now()) return fail('Sign-in expired, please try again.');
      const code = url.searchParams.get('code');
      if (!code) return fail('Google sign-in was cancelled.');
      try {
        const tr = await fetchImpl('https://oauth2.googleapis.com/token', {
          method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code, client_id: google.clientId, client_secret: google.clientSecret,
            redirect_uri: redirectUri(req), grant_type: 'authorization_code',
          }),
        });
        const tok = await tr.json();
        if (!tok.id_token) return fail('Google sign-in failed.');
        // The token came straight from Google over TLS, so its payload is trusted;
        // still check audience and issuer.
        const payload = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64url').toString());
        if (payload.aud !== google.clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss) || !(payload.exp * 1000 > Date.now()))
          return fail('Google sign-in failed.');
        const googleKey = `google$${sha('g:' + payload.sub)}`;
        let user = db.userByGoogle(googleKey);
        if (!user) {
          // New player: generate a fun username they can play with right away.
          const adjectives = ['Fuzzy', 'Radical', 'Sparkly', 'Wobbly', 'Zippy', 'Bouncy', 'Sneaky', 'Jolly'];
          const nouns = ['Dart', 'Duck', 'Boombox', 'Noodle', 'Laser', 'Robot', 'Gecko', 'Puff'];
          let name;
          do name = adjectives[crypto.randomInt(8)] + nouns[crypto.randomInt(8)] + crypto.randomInt(100, 1000);
          while (db.userByName(name));
          const id = db.createUser(name, googleKey);
          db.setVoice(id, { ...db.voice(id), age_group: pending.age });   // answered before sign-in; set once
          user = db.userById(id);
          log.info(`user registered via google id=${id}`);
        }
        // An older Google account that never answered takes this answer (still only once).
        else if (!db.voice(user.id).age_group) db.setVoice(user.id, { ...db.voice(user.id), age_group: pending.age });
        startSession(req, res, user.id);
        res.writeHead(302, { location: '/', 'set-cookie': res.getHeader('set-cookie') });
        res.end();
      } catch (err) {
        log.warn('google auth error', err.message);
        return fail('Google sign-in failed.');
      }
      return true;
    }
    return false;
  }

  return { handle, userFromRequest, googleEnabled };
}
