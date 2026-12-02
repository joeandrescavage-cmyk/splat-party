// Daily login bonus and three daily challenges (pay Splat Cash).
// State lives in the player's saved stats: stats.daily = { day, claimed, streak, lastClaim, prog, done }.

export const DAILY_BONUS = { base: 100, perStreakDay: 25, max: 250 };

const POOL = [
  { id: 'paint1', text: 'Splash 2,500 spots of ground', key: 'painted', goal: 2500, cash: 120 },
  { id: 'paint2', text: 'Splash 6,000 spots of ground', key: 'painted', goal: 6000, cash: 220 },
  { id: 'splat1', text: 'Soak 5 kids', key: 'splats', goal: 5, cash: 120 },
  { id: 'splat2', text: 'Soak 12 kids', key: 'splats', goal: 12, cash: 220 },
  { id: 'play3', text: 'Play 3 matches', key: 'matches', goal: 3, cash: 120 },
  { id: 'win1', text: 'Win a match', key: 'wins', goal: 1, cash: 150 },
  { id: 'win2', text: 'Win 2 matches', key: 'wins', goal: 2, cash: 250 },
  { id: 'special', text: 'Use your special 4 times', key: 'specials', goal: 4, cash: 150 },
  { id: 'medal', text: 'Earn 2 medals', key: 'medals', goal: 2, cash: 180 },
  { id: 'roller', text: 'Win with the Wave Roller', key: 'win:roller', goal: 1, cash: 200 },
  { id: 'pistol', text: 'Win with the Squirt Pistol', key: 'win:pistol', goal: 1, cash: 200 },
];

export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const dayNumber = day => Math.floor(Date.parse(day + 'T00:00:00Z') / 86400e3);

/** The same three challenges for everyone on a given day. */
export function challengesFor(day = dayKey()) {
  let seed = dayNumber(day) * 2654435761 % 2147483647 || 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pool = POOL.slice(), out = [];
  while (out.length < 3) {
    const c = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    if (!out.some(o => o.key === c.key)) out.push(c);        // no two of the same kind
  }
  return out;
}

/** Today's daily state (resets progress when the day changes; keeps the streak). */
export function dailyState(stats, day = dayKey()) {
  const d = stats.daily || {};
  if (d.day === day) return d;
  return { day, claimed: false, streak: d.streak || 0, lastClaim: d.lastClaim || '', prog: {}, done: [] };
}

/** Claim today's login bonus. Returns the cash given (0 if already claimed). */
export function claimBonus(stats, day = dayKey()) {
  const d = dailyState(stats, day);
  if (d.claimed) { stats.daily = d; return 0; }
  const yesterday = dayKey(new Date(Date.parse(day + 'T00:00:00Z') - 86400e3));
  d.streak = d.lastClaim === yesterday ? d.streak + 1 : 1;
  d.lastClaim = day; d.claimed = true;
  const cash = Math.min(DAILY_BONUS.max, DAILY_BONUS.base + (d.streak - 1) * DAILY_BONUS.perStreakDay);
  stats.cash = (stats.cash || 0) + cash;
  stats.daily = d;
  return cash;
}

/** Add one match to today's challenge progress. Returns newly finished challenges. */
export function applyDaily(stats, line, day = dayKey()) {
  const d = dailyState(stats, day), p = d.prog;
  const add = (k, v) => { p[k] = (p[k] || 0) + v; };
  add('painted', line.painted); add('splats', line.splats); add('matches', 1); add('specials', line.specials || 0);
  add('medals', line.medals?.length || 0);
  if (line.won) { add('wins', 1); add('win:' + line.main, 1); }
  const finished = [];
  for (const c of challengesFor(day)) {
    if (d.done.includes(c.id) || (p[c.key] || 0) < c.goal) continue;
    d.done.push(c.id); stats.cash = (stats.cash || 0) + c.cash; finished.push(c);
  }
  stats.daily = d;
  return finished;
}

/** What the browser needs to draw the Daily card. */
export function dailyView(stats, day = dayKey()) {
  const d = dailyState(stats, day);
  return {
    claimed: d.claimed, streak: d.streak,
    nextBonus: Math.min(DAILY_BONUS.max, DAILY_BONUS.base + (d.claimed ? d.streak : (d.lastClaim === dayKey(new Date(Date.parse(day + 'T00:00:00Z') - 86400e3)) ? d.streak : 0)) * DAILY_BONUS.perStreakDay),
    challenges: challengesFor(day).map(c => ({ id: c.id, text: c.text, goal: c.goal, cash: c.cash, have: Math.min(c.goal, d.prog[c.key] || 0), done: d.done.includes(c.id) })),
  };
}
