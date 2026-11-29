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
  `);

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
    leaderboard: db.prepare('SELECT username, xp, level, wins FROM users ORDER BY xp DESC LIMIT ?'),
    addHistory: db.prepare('INSERT INTO match_history (user_id, played_at, mode, stage, result, painted, splats, deaths, xp) VALUES (?,?,?,?,?,?,?,?,?)'),
    history: db.prepare('SELECT played_at, mode, stage, result, painted, splats, deaths, xp FROM match_history WHERE user_id = ? ORDER BY played_at DESC LIMIT 20'),
    trimHistory: db.prepare('DELETE FROM match_history WHERE user_id = ? AND id NOT IN (SELECT id FROM match_history WHERE user_id = ? ORDER BY played_at DESC LIMIT 50)'),
  };

  const parseUser = row => row && {
    id: row.id, username: row.username, passHash: row.pass_hash,
    stats: { ...emptyStats(), ...JSON.parse(row.stats) },
    loadout: row.loadout ? JSON.parse(row.loadout) : null,
  };

  return {
    createUser(username, passHash) {
      const r = q.createUser.run(username, passHash, Date.now(), JSON.stringify(emptyStats()));
      return Number(r.lastInsertRowid);
    },
    userByName: name => parseUser(q.userByName.get(name)),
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
    addHistory(userId, h) {
      q.addHistory.run(userId, Date.now(), h.mode, h.stage, h.result, h.painted, h.splats, h.deaths, h.xp);
      q.trimHistory.run(userId, userId);
    },
    history: userId => q.history.all(userId),
    close: () => db.close(),
  };
}
