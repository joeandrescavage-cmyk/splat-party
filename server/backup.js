// Daily backups of player accounts and progress.
// Once a day the server writes a complete copy of the database to
// DATA_DIR/backups/splatparty-YYYY-MM-DD.db and deletes copies older than
// BACKUP_KEEP_DAYS (default 14). Copies are made with SQLite's VACUUM INTO,
// which is safe while matches are running.
import { mkdirSync, readdirSync, statSync, unlinkSync, existsSync, renameSync } from 'node:fs';
import path from 'node:path';

export function startBackups({ db, dataDir, log, keepDays = 14, now = () => new Date() }) {
  if (!dataDir || dataDir === ':memory:') return { stop() {}, runNow() {} };
  const dir = path.join(dataDir, 'backups');
  mkdirSync(dir, { recursive: true });

  const stamp = d => d.toISOString().slice(0, 10);
  function runNow(force = false) {
    const file = path.join(dir, `splatparty-${stamp(now())}.db`);
    try {
      if (!force && existsSync(file)) return null;
      const tmp = file + '.tmp';
      if (existsSync(tmp)) unlinkSync(tmp);
      db.backupTo(tmp);
      renameSync(tmp, file);
      log.info(`backup written: ${path.basename(file)} (${Math.round(statSync(file).size / 1024)} KB)`);
    } catch (err) {
      log.error('backup failed: ' + err.message);
      return null;
    }
    // Prune old copies.
    const cutoff = now().getTime() - keepDays * 86400e3;
    for (const f of readdirSync(dir)) {
      if (!/^splatparty-\d{4}-\d{2}-\d{2}\.db$/.test(f)) continue;
      const day = Date.parse(f.slice(11, 21) + 'T00:00:00Z');
      if (day < cutoff) { try { unlinkSync(path.join(dir, f)); } catch { /* ignore */ } }
    }
    return file;
  }

  const first = setTimeout(() => runNow(), 60e3);        // shortly after start
  const hourly = setInterval(() => runNow(), 3600e3);    // makes one per day
  first.unref(); hourly.unref();
  return { runNow, stop() { clearTimeout(first); clearInterval(hourly); } };
}
