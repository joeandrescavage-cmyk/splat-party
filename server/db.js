// Persistent storage for accounts, sessions and progress.
// Uses Node's built-in SQLite (no native modules to compile). The file lives at
// DATA_DIR/splatparty.db, so mount DATA_DIR on a persistent volume in production.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { emptyStats } from '../shared/progression.js';

export function openDb(dataDir) {
  let file = ':memory:';
  if (dataDir !== ':memory:') {
    mkdirSync(dataDir, { recursive: true });
    file = path.join(dataDir, 'splatparty.db');
  }
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      pass_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_login INTEGER,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      wins INTEGER NOT NULL DEFAULT 0,
      stats TEXT NOT NULL,
      loadout TEXT
    );
    CREATE INDEX IF NOT EXISTS users_xp ON users(xp DESC);
    CREATE INDEX IF NOT EXISTS users_pass ON users(pass_hash);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS match_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      played_at INTEGER NOT NULL,
      mode TEXT, stage TEXT, result TEXT, painted INTEGER, splats INTEGER, deaths INTEGER, xp INTEGER
    );
    CREATE INDEX IF NOT EXISTS history_user ON match_history(user_id, played_at DESC);
    -- One row per pair (a < b). status: 'pending' or 'friends'. requester = who sent it.
    CREATE TABLE IF NOT EXISTS friendships (
      a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      requester INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (a, b)
    );
    CREATE INDEX IF NOT EXISTS friendships_b ON friendships(b);
    -- Voice chat: age group (self-declared), parental approval for under-13s,
    -- strikes from the word filter and the current mute.
    CREATE TABLE IF NOT EXISTS voice (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      age_group TEXT,               -- '13plus' | 'under13'
      parent_ok INTEGER NOT NULL DEFAULT 0,
      strikes INTEGER NOT NULL DEFAULT 0,
      muted_until INTEGER NOT NULL DEFAULT 0,  -- ms epoch; -1 = permanent ban
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS voice_strikes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      at INTEGER NOT NULL, category TEXT, word TEXT
    );
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL, reported_id INTEGER NOT NULL,
      at INTEGER NOT NULL, reason TEXT, resolved INTEGER NOT NULL DEFAULT 0
    );
    -- Kid accounts (under 13, or no age answer) are "cabined": the whole game, but friends, parties
    -- and voice stay off until a parent approves each one. How a parent proves it's them is a legal
    -- decision still to be made; for now a moderator records it with scripts/admin.js.
    CREATE TABLE IF NOT EXISTS parental_consent (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'none',          -- none | pending | granted | withdrawn
      method TEXT,                                  -- how consent was verified (once decided)
      granted_at INTEGER, withdrawn_at INTEGER,
      allow_friends INTEGER NOT NULL DEFAULT 0,
      allow_parties INTEGER NOT NULL DEFAULT 0,
      allow_voice INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS blocks (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, blocked_id)
    );
  `);
  db.exec('PRAGMA foreign_keys = ON;');

  // Older databases: add the generated display name kid accounts are shown under.
  if (!db.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'safe_name')) db.exec('ALTER TABLE users ADD COLUMN safe_name TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_safe_name ON users(safe_name COLLATE NOCASE) WHERE safe_name IS NOT NULL');
  const q = {
    createUser: db.prepare('INSERT INTO users (username, pass_hash, created_at, stats) VALUES (?, ?, ?, ?)'),
    userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    userByGoogle: db.prepare("SELECT * FROM users WHERE pass_hash = ? AND pass_hash LIKE 'google$%'"),
    rename: db.prepare('UPDATE users SET username = ? WHERE id = ?'),
    touchLogin: db.prepare('UPDATE users SET last_login = ? WHERE id = ?'),
    saveStats: db.prepare('UPDATE users SET stats = ?, xp = ?, level = ?, wins = ? WHERE id = ?'),
    saveLoadout: db.prepare('UPDATE users SET loadout = ? WHERE id = ?'),
    addSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    session: db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
    leaderboard: db.prepare('SELECT id, username, xp, level, wins FROM users ORDER BY xp DESC LIMIT ?'),
    searchUsers: db.prepare("SELECT id, username, level FROM users WHERE username LIKE ? ESCAPE '\\' ORDER BY last_login DESC LIMIT ?"),
    addHistory: db.prepare('INSERT INTO match_history (user_id, played_at, mode, stage, result, painted, splats, deaths, xp) VALUES (?,?,?,?,?,?,?,?,?)'),
    history: db.prepare('SELECT played_at, mode, stage, result, painted, splats, deaths, xp FROM match_history WHERE user_id = ? ORDER BY played_at DESC LIMIT 20'),
    trimHistory: db.prepare('DELETE FROM match_history WHERE user_id = ? AND id NOT IN (SELECT id FROM match_history WHERE user_id = ? ORDER BY played_at DESC LIMIT 50)'),
  };

  const fq = {
    get: db.prepare('SELECT * FROM friendships WHERE a = ? AND b = ?'),
    insert: db.prepare("INSERT INTO friendships (a, b, status, requester, created_at) VALUES (?, ?, 'pending', ?, ?)"),
    accept: db.prepare("UPDATE friendships SET status = 'friends' WHERE a = ? AND b = ?"),
    del: db.prepare('DELETE FROM friendships WHERE a = ? AND b = ?'),
    list: db.prepare(`
      SELECT f.status, f.requester, u.id, u.username, u.level FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.a = ? THEN f.b ELSE f.a END
      WHERE f.a = ? OR f.b = ?`),
    countPending: db.prepare("SELECT COUNT(*) n FROM friendships WHERE requester = ? AND status = 'pending'"),
    countFriends: db.prepare("SELECT COUNT(*) n FROM friendships WHERE (a = ? OR b = ?) AND status = 'friends'"),
    block: db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id) VALUES (?, ?)'),
    unblock: db.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?'),
    blocked: db.prepare('SELECT 1 FROM blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)'),
    blockList: db.prepare('SELECT u.id, u.username FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = ?'),
  };
  const vq = {
    get: db.prepare('SELECT * FROM voice WHERE user_id = ?'),
    upsert: db.prepare(`INSERT INTO voice (user_id, age_group, parent_ok, strikes, muted_until, updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET age_group=excluded.age_group, parent_ok=excluded.parent_ok,
      strikes=excluded.strikes, muted_until=excluded.muted_until, updated_at=excluded.updated_at`),
    strike: db.prepare('INSERT INTO voice_strikes (user_id, at, category, word) VALUES (?,?,?,?)'),
    strikes: db.prepare('SELECT at, category, word FROM voice_strikes WHERE user_id = ? ORDER BY at DESC LIMIT 50'),
    report: db.prepare('INSERT INTO reports (reporter_id, reported_id, at, reason) VALUES (?,?,?,?)'),
    openReports: db.prepare(`SELECT r.id, r.at, r.reason, COALESCE(a.username, '(deleted account)') reporter, COALESCE(b.username, '(deleted account)') reported,
      (SELECT strikes FROM voice WHERE user_id = r.reported_id) strikes
      FROM reports r LEFT JOIN users a ON a.id = r.reporter_id LEFT JOIN users b ON b.id = r.reported_id
      WHERE r.resolved = 0 ORDER BY r.at`),
    resolve: db.prepare('UPDATE reports SET resolved = 1 WHERE id = ?'),
  };
  const cq = {
    get: db.prepare('SELECT * FROM parental_consent WHERE user_id = ?'),
    upsert: db.prepare(`INSERT INTO parental_consent (user_id, status, method, granted_at, withdrawn_at, allow_friends, allow_parties, allow_voice, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET status=excluded.status, method=excluded.method,
      granted_at=excluded.granted_at, withdrawn_at=excluded.withdrawn_at, allow_friends=excluded.allow_friends,
      allow_parties=excluded.allow_parties, allow_voice=excluded.allow_voice, updated_at=excluded.updated_at`),
    safeName: db.prepare('SELECT safe_name FROM users WHERE id = ?'),
    setSafeName: db.prepare('UPDATE users SET safe_name = ? WHERE id = ?'),
    bySafeName: db.prepare('SELECT * FROM users WHERE safe_name = ? COLLATE NOCASE'),
    nameTaken: db.prepare('SELECT 1 FROM users WHERE username = ? OR safe_name = ? COLLATE NOCASE'),
  };
  const ADJ = ['Fuzzy', 'Radical', 'Sparkly', 'Wobbly', 'Zippy', 'Bouncy', 'Sneaky', 'Jolly', 'Turbo', 'Comet', 'Neon', 'Lucky'];
  const NOUN = ['Dart', 'Duck', 'Boombox', 'Noodle', 'Laser', 'Robot', 'Gecko', 'Puff', 'Yo-yo', 'Pickle', 'Rocket', 'Waffle'];
  const rnd = n => Math.floor(Math.random() * n);
  const pair = (x, y) => (x < y ? [x, y] : [y, x]);

  const parseUser = row => row && {
    id: row.id, username: row.username, passHash: row.pass_hash,
    stats: { ...emptyStats(), ...JSON.parse(row.stats) },
    loadout: row.loadout ? JSON.parse(row.loadout) : null,
  };

  return {
    /** Write a consistent copy of the whole database to `dest` (safe while the game runs). */
    backupTo(dest) {
      db.exec(`VACUUM INTO '${String(dest).replace(/'/g, "''")}'`);
    },
    createUser(username, passHash) {
      const r = q.createUser.run(username, passHash, Date.now(), JSON.stringify(emptyStats()));
      return Number(r.lastInsertRowid);
    },
    userByName: name => parseUser(q.userByName.get(name)),
    /** A player by the name other players see: their username, or a kid account's generated name. */
    userByShownName: name => parseUser(q.userByName.get(name) || cq.bySafeName.get(name)),
    /** The generated name a kid account is shown under (made once, kept for good). */
    safeName(id) {
      const have = cq.safeName.get(id)?.safe_name;
      if (have) return have;
      let name;
      do name = ADJ[rnd(ADJ.length)] + NOUN[rnd(NOUN.length)].replace('-', '') + (100 + rnd(900));
      while (cq.nameTaken.get(name, name));
      cq.setSafeName.run(name, id);
      return name;
    },
    consent(id) {
      return cq.get.get(id) || { user_id: id, status: 'none', method: null, granted_at: null, withdrawn_at: null, allow_friends: 0, allow_parties: 0, allow_voice: 0 };
    },
    setConsent(id, c) {
      const cur = { ...this.consent(id), ...c };
      cq.upsert.run(id, cur.status, cur.method ?? null, cur.granted_at ?? null, cur.withdrawn_at ?? null,
        cur.allow_friends ? 1 : 0, cur.allow_parties ? 1 : 0, cur.allow_voice ? 1 : 0, Date.now());
    },
    userById: id => parseUser(q.userById.get(id)),
    userByGoogle: key => parseUser(q.userByGoogle.get(key)),
    rename: (id, name) => q.rename.run(name, id),
    touchLogin: id => q.touchLogin.run(Date.now(), id),
    saveStats(id, stats) { q.saveStats.run(JSON.stringify(stats), stats.xp, stats.level, stats.wins, id); },
    saveLoadout(id, loadout) { q.saveLoadout.run(JSON.stringify(loadout), id); },
    addSession: (hash, userId, expires) => q.addSession.run(hash, userId, expires),
    session: hash => q.session.get(hash),
    delSession: hash => q.delSession.run(hash),
    purgeSessions: () => q.purgeSessions.run(Date.now()),
    leaderboard: (n = 25) => q.leaderboard.all(n),
    /** Usernames starting with `prefix` (letters/numbers only are matched literally). */
    searchUsers: (prefix, n = 8) => q.searchUsers.all(String(prefix).replace(/[\\%_]/g, c => '\\' + c) + '%', n),
    addHistory(userId, h) {
      q.addHistory.run(userId, Date.now(), h.mode, h.stage, h.result, h.painted, h.splats, h.deaths, h.xp);
      q.trimHistory.run(userId, userId);
    },
    history: userId => q.history.all(userId),

    // ---- friends -----------------------------------------------------
    friendship(x, y) { return fq.get.get(...pair(x, y)); },
    requestFriend(from, to) { const [a, b] = pair(from, to); fq.insert.run(a, b, from, Date.now()); },
    acceptFriend(x, y) { fq.accept.run(...pair(x, y)); },
    removeFriend(x, y) { fq.del.run(...pair(x, y)); },
    friendList(id) {
      return fq.list.all(id, id, id).map(r => ({
        id: r.id, username: r.username, level: r.level,
        status: r.status === 'friends' ? 'friends' : r.requester === id ? 'outgoing' : 'incoming',
      }));
    },
    pendingSent: id => fq.countPending.get(id).n,
    friendCount: id => fq.countFriends.get(id, id).n,
    block(id, other) { fq.block.run(id, other); fq.del.run(...pair(id, other)); },
    unblock(id, other) { fq.unblock.run(id, other); },
    isBlocked: (x, y) => !!fq.blocked.get(x, y, y, x),
    blockList: id => fq.blockList.all(id),

    // ---- voice ---------------------------------------------------------
    voice(id) {
      return vq.get.get(id) || { user_id: id, age_group: null, parent_ok: 0, strikes: 0, muted_until: 0 };
    },
    setVoice(id, v) {
      vq.upsert.run(id, v.age_group ?? null, v.parent_ok ? 1 : 0, v.strikes || 0, v.muted_until || 0, Date.now());
    },
    addStrike(id, category, word) { vq.strike.run(id, Date.now(), category, word); },
    strikesFor: id => vq.strikes.all(id),
    report(reporter, reported, reason) { vq.report.run(reporter, reported, Date.now(), String(reason || '').slice(0, 200)); },
    openReports: () => vq.openReports.all(),
    resolveReport: id => vq.resolve.run(id),
    // Deleting an account: reports the player made go with it; reports about them stay for
    // moderation history but no longer point at anyone (reported_id 0 = deleted account).
    deleteUser: id => {
      db.prepare('DELETE FROM reports WHERE reporter_id = ?').run(id);
      db.prepare('UPDATE reports SET reported_id = 0 WHERE reported_id = ?').run(id);
      return db.prepare('DELETE FROM users WHERE id = ?').run(id);
    },
    close: () => db.close(),
  };
}
