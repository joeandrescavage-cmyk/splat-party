// Reasons to come back: a monthly Splat Pass with a 30-tier reward track,
// three weekly challenges, a featured mode each week that pays more, a
// double-pass weekend and a win-streak bonus. Everything is free.
// State lives in the player's saved stats: stats.pass = { season, pts, tier },
// stats.weekly = { week, prog, done }.

import { queueModes } from './config.js';

export const PASS_TIERS = 30;
export const PASS_POINTS_PER_TIER = 600;
export const FEATURED_BONUS = 0.5;        // +50% cash and pass points in the featured mode
export const STREAK_BONUS = { perWin: 0.1, max: 0.5 };   // +10% cash per win in a row, up to +50%

const SEASON_NAMES = ['Snow Day', 'Glow Up', 'Spring Break', 'Arcade Fever', 'Laser Show', 'Max Volume', 'Mall Rats', 'Rooftop Rumble', 'Back to School', 'Fright Night', 'Slime Harvest', 'Neon Snow'];

export const seasonId = (d = new Date()) => d.toISOString().slice(0, 7);
export function seasonInfo(d = new Date()) {
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return { id: seasonId(d), name: SEASON_NAMES[d.getUTCMonth()], endsAt: end, daysLeft: Math.max(1, Math.ceil((end - d.getTime()) / 86400e3)) };
}

/** Reward at each tier (1-based). Milestones give gear; the rest give Splat Cash. */
const MILESTONES = { 3: 'pet:bunny', 4: 'wrap:hotpink', 5: 'pet:chick', 6: 'outfit:camo', 8: 'wrap:ice', 9: 'pet:crab', 10: 'pet:penguin', 12: 'outfit:neon', 14: 'wrap:toxic', 15: 'pet:parrot', 18: 'outfit:sunset', 19: 'wrap:chrome', 20: 'pet:fox', 21: 'pet:tiger', 23: 'wrap:galaxy', 24: 'outfit:midnight', 25: 'pet:panda', 27: 'pet:lion', 28: 'wrap:neon', 30: 'outfit:gold' };
export function passReward(tier) {
  if (MILESTONES[tier]) return { item: MILESTONES[tier], cash: 150 + tier * 20 };   // the cash is paid instead if you already own the item
  return { cash: 80 + tier * 10 };
}

export function passState(stats, d = new Date()) {
  const p = stats.pass;
  return p && p.season === seasonId(d) ? p : { season: seasonId(d), pts: 0, tier: 0 };
}

/** Add pass points. Unlocks every tier crossed and returns what was granted. */
export function addPassPoints(stats, pts, d = new Date()) {
  const p = { ...passState(stats, d) };
  p.pts += Math.max(0, Math.round(pts));
  const granted = [];
  while (p.tier < PASS_TIERS && p.pts >= (p.tier + 1) * PASS_POINTS_PER_TIER) {
    p.tier++;
    const r = passReward(p.tier);
    stats.owned ||= [];
    if (r.item && !stats.owned.includes(r.item)) { stats.owned.push(r.item); granted.push({ tier: p.tier, item: r.item }); }
    else { stats.cash = (stats.cash || 0) + r.cash; granted.push({ tier: p.tier, cash: r.cash }); }
  }
  stats.pass = p;
  return granted;
}

// ---- Weekly
export const weekNumber = (d = new Date()) => Math.floor((d.getTime() / 86400e3 + 3) / 7);    // weeks start on Monday (UTC)
export const FEATURED_ROTATION = ['soak', 'quack', 'zombies', 'ffa'];
export const featuredMode = (d = new Date()) => FEATURED_ROTATION[weekNumber(d) % FEATURED_ROTATION.length];
/** Modes open to public matchmaking this week (all of them, unless the launch playlist is on). */
export const matchmakingModes = (d = new Date()) => queueModes(featuredMode(d));
export const isWeekend = (d = new Date()) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
export function weekInfo(d = new Date()) {
  const end = (weekNumber(d) + 1) * 7 * 86400e3 - 3 * 86400e3;
  return { featured: featuredMode(d), weekend: isWeekend(d), endsAt: end, daysLeft: Math.max(1, Math.ceil((end - d.getTime()) / 86400e3)) };
}

const WEEKLY_POOL = [
  { id: 'w-paint', text: 'Play 30 matches', key: 'matches', goal: 30, cash: 800, pts: 900 },
  { id: 'w-wins', text: 'Win 8 matches', key: 'wins', goal: 8, cash: 700, pts: 900 },
  { id: 'w-splats', text: 'Tag 60 players', key: 'splats', goal: 60, cash: 600, pts: 900 },
  { id: 'w-play', text: 'Play 15 matches', key: 'matches', goal: 15, cash: 500, pts: 900 },
  { id: 'w-special', text: 'Use your special 25 times', key: 'specials', goal: 25, cash: 500, pts: 900 },
  { id: 'w-medals', text: 'Earn 10 medals', key: 'medals', goal: 10, cash: 600, pts: 900 },
  { id: 'w-featured', text: 'Win 4 matches in the featured mode', key: 'featuredWins', goal: 4, cash: 700, pts: 900 },
  { id: 'w-career', text: 'Finish 6 career missions', key: 'career', goal: 6, cash: 600, pts: 900 },
];
export function weeklyFor(d = new Date()) {
  let seed = (weekNumber(d) * 2654435761) % 2147483647 || 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pool = WEEKLY_POOL.slice(), out = [];
  while (out.length < 3) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}
export function weeklyState(stats, d = new Date()) {
  const w = stats.weekly, wk = weekNumber(d);
  return w && w.week === wk ? w : { week: wk, prog: {}, done: [] };
}
/** Add progress to this week's challenges. add = { key: amount }. Returns newly finished ones. */
export function applyWeekly(stats, add, d = new Date()) {
  const w = structuredClone(weeklyState(stats, d));
  for (const [k, v] of Object.entries(add)) if (v) w.prog[k] = (w.prog[k] || 0) + v;
  const finished = [];
  for (const c of weeklyFor(d)) {
    if (w.done.includes(c.id) || (w.prog[c.key] || 0) < c.goal) continue;
    w.done.push(c.id); stats.cash = (stats.cash || 0) + c.cash; finished.push(c);
  }
  stats.weekly = w;
  return finished;
}

/** Cash multiplier for a match: featured mode and win streak. Returns { mul, notes: [[label, percent]] }. */
export function matchBonuses(line, streak, d = new Date()) {
  const notes = [];
  let mul = 1;
  if (!line.private && line.mode === featuredMode(d)) { mul += FEATURED_BONUS; notes.push(['Featured mode', Math.round(FEATURED_BONUS * 100)]); }
  if (line.won && streak > 1) { const b = Math.min(STREAK_BONUS.max, (streak - 1) * STREAK_BONUS.perWin); mul += b; notes.push([`${streak} wins in a row`, Math.round(b * 100)]); }
  return { mul, notes };
}

/** Everything the menus need. */
export function seasonView(stats, d = new Date()) {
  const p = passState(stats, d), w = weeklyState(stats, d), s = seasonInfo(d), wi = weekInfo(d);
  const into = p.tier >= PASS_TIERS ? PASS_POINTS_PER_TIER : p.pts - p.tier * PASS_POINTS_PER_TIER;
  return {
    season: s.name, daysLeft: s.daysLeft, tier: p.tier, tiers: PASS_TIERS, into, per: PASS_POINTS_PER_TIER,
    next: p.tier < PASS_TIERS ? passReward(p.tier + 1) : null,
    featured: wi.featured, weekend: wi.weekend, weekDaysLeft: wi.daysLeft,
    weekly: weeklyFor(d).map(c => ({ id: c.id, text: c.text, goal: c.goal, cash: c.cash, have: Math.min(c.goal, w.prog[c.key] || 0), done: w.done.includes(c.id) })),
  };
}
