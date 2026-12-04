// Points, levels, ranks and awards. Shared so the client can show the catalog.
//
// POINT SYSTEM
//  - Turf Points (TP): 1 TP per floor cell you paint. Lifetime total is shown on your profile.
//  - XP: earned every match:
//        participation 100  +  TP / 4  +  50 per splat  +  win bonus 300 (draw 150)
//    Bonus: +25% XP for the first win of each day.
//  - Level: XP curve below. Every 5 levels unlocks a new rank title.
//  - Per-match medals (Top Painter, Splat Master, ...) give +50 XP each.

import { cashForMatch } from './shop.js';
import { applyDaily } from './daily.js';
import { addPassPoints, applyWeekly, matchBonuses, featuredMode, isWeekend } from './season.js';

export const XP_RULES = { participation: 100, perTP: 0.25, perSplat: 50, win: 300, draw: 150, medal: 50, firstWinBonus: 0.25 };

export function xpForLevel(level) {           // total XP needed to reach `level`
  return Math.round(250 * (level - 1) * (level + 2) / 2);
}
/** Pay out a career mission. A story mission pays in full once; repeats pay a quarter. */
export function applyCareer(stats, mission, repeat) {
  const s = stats;
  s.career ||= { done: [] };
  const again = repeat || s.career.done.includes(mission.id);
  if (!again) s.career.done.push(mission.id);
  const cash = again && !repeat ? Math.round(mission.cash / 4) : mission.cash, xp = again && !repeat ? Math.round(mission.xp / 4) : mission.xp;
  s.cash = (s.cash || 0) + cash; s.xp = (s.xp || 0) + xp; s.level = levelFromXp(s.xp);
  const weeklyDone = applyWeekly(s, { career: again ? 0 : 1 });
  const passRewards = addPassPoints(s, xp + weeklyDone.reduce((a, c) => a + c.pts, 0));
  return { cash, xp, passRewards, weeklyDone: weeklyDone.map(c => ({ text: c.text, cash: c.cash })) };
}

export function levelFromXp(xp) {
  let l = 1;
  while (xp >= xpForLevel(l + 1) && l < 99) l++;
  return l;
}

export const RANKS = [
  'Fresh Plastic', 'Dart Rat', 'Foam Rookie', 'Neon Menace', 'Street Blaster',
  'Certified Tagger', 'Arcade Shark', 'Sunset Threat', 'Boardwalk Boss', 'Legend of Neon Beach',
];
export function rankForLevel(level) {
  return RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 5))];
}

// Per-match medals (shown on the results screen).
export const MEDALS = {
  topPainter: { name: 'Zone Boss', icon: '🗺️' },
  splatMaster: { name: 'Menace', icon: '💥' },
  duckHunter: { name: 'Duck Thief', icon: '🦆' },
  survivor: { name: 'Untagged', icon: '🛡️' },
  specialist: { name: 'Special Agent', icon: '✨' },
};

// Permanent awards (badges). `check(stats, match)` runs after each match.
// stats = the player's lifetime record AFTER this match is added.
// match = this match's line for the player.
export const AWARDS = [
  { id: 'first_match', name: 'Day One', desc: 'Play your first match.', icon: '🎭', check: s => s.matches >= 1 },
  { id: 'first_win', name: 'First W', desc: 'Win a match.', icon: '🏆', check: s => s.wins >= 1 },
  { id: 'first_splat', name: 'First Tag', desc: 'Tag someone.', icon: '🎯', check: s => s.splats >= 1 },
  { id: 'turf_titan', name: 'Main Event', desc: 'Tag 10 players in one match.', icon: '🌴', check: (s, m) => m.splats >= 10 },
  { id: 'sharpshooter', name: 'Sniper Szn', desc: 'Tag 6 players in one match.', icon: '🎯', check: (s, m) => m.splats >= 6 },
  { id: 'untouchable', name: 'Untouchable', desc: 'Win without getting tagged out.', icon: '🫧', check: (s, m) => m.won && m.deaths === 0 },
  { id: 'special_delivery', name: 'Special Delivery', desc: 'Use 4 specials in one match.', icon: '📦', check: (s, m) => m.specials >= 4 },
  { id: 'streak3', name: 'Hot Streak', desc: 'Win 3 matches in a row.', icon: '🔥', check: s => s.bestStreak >= 3 },
  { id: 'streak10', name: 'Unstoppable', desc: 'Win 10 matches in a row.', icon: '☄️', check: s => s.bestStreak >= 10 },
  { id: 'globetrotter', name: 'Tourist', desc: 'Play on 6 different maps.', icon: '🚌', check: s => s.stages.length >= 6 },
  { id: 'gear_head', name: 'Arsenal', desc: 'Win with 6 different blasters.', icon: '🔧', check: s => s.mainsWon.length >= 6 },
  { id: 'all_modes', name: 'Did It All', desc: 'Win in Crew Clash, Lone Wolf, Swamp Things and Duck Heist.', icon: '🎪', check: s => ['soak', 'ffa', 'zombies', 'quack'].every(m => s.modesWon.includes(m)) },
  { id: 'duelist', name: 'Alpha Wolf', desc: 'Win 10 Lone Wolf matches.', icon: '⚔️', check: s => (s.modeWins.ffa || 0) >= 10 },
  { id: 'party_animal', name: 'Party Animal', desc: 'Win a private lobby match with friends.', icon: '🎉', check: (s, m) => m.won && m.private },
  { id: 'century', name: 'Touch Grass', desc: 'Play 100 matches. Then maybe go outside.', icon: '💯', check: s => s.matches >= 100 },
  { id: 'million', name: 'Make It Rain', desc: 'Tag 500 players in all.', icon: '🌈', check: s => s.splats >= 500 },
  { id: 'level10', name: 'Double Digits', desc: 'Reach level 10.', icon: '🎖️', check: s => s.level >= 10 },
  { id: 'level25', name: 'Veteran', desc: 'Reach level 25.', icon: '👑', check: s => s.level >= 25 },
];

export function emptyStats() {
  return {
    matches: 0, wins: 0, losses: 0, draws: 0, xp: 0, level: 1, turf: 0, splats: 0, deaths: 0,
    streak: 0, bestStreak: 0, stages: [], mainsWon: [], modesWon: [], modeWins: {},
    awards: [], lastWinDay: '',
    cash: 0, owned: [],          // Splat Shop: currency and bought items
  };
}

/**
 * Apply one match to a player's lifetime stats.
 * line: { painted, splats, deaths, specials, won, draw, mode, stage, main, private, medals: [] }
 * Returns { stats, xpGained, levelBefore, levelAfter, newAwards, breakdown }
 */
export function applyMatch(prev, line, today = new Date().toISOString().slice(0, 10)) {
  const now = new Date(today + 'T12:00:00Z');
  let cashGained = cashForMatch(line);
  const s = { ...emptyStats(), ...structuredClone(prev) };
  const breakdown = [];
  let xp = XP_RULES.participation; breakdown.push(['Played', XP_RULES.participation]);
  const tpXp = Math.round(line.painted * XP_RULES.perTP); xp += tpXp; breakdown.push(['Spots peppered', tpXp]);
  if (line.splats) { const v = line.splats * XP_RULES.perSplat; xp += v; breakdown.push(['Tags', v]); }
  if (line.won) { xp += XP_RULES.win; breakdown.push(['Victory', XP_RULES.win]); }
  else if (line.draw) { xp += XP_RULES.draw; breakdown.push(['Draw', XP_RULES.draw]); }
  if (line.medals?.length) { const v = line.medals.length * XP_RULES.medal; xp += v; breakdown.push(['Medals', v]); }
  if (line.won && s.lastWinDay !== today && !line.private) {
    const v = Math.round(xp * XP_RULES.firstWinBonus); xp += v; breakdown.push(['First win of the day', v]);
    s.lastWinDay = today;
  }

  const levelBefore = s.level;
  s.xp += xp;
  s.level = levelFromXp(s.xp);
  // Private matches (Joe's call, Rounds 13-14): XP and half cash only. They don't count toward your
  // lifetime record (matches, wins, tags, maps, blasters won with), so they can't be used to farm
  // awards with friends; no Splat Pass points, challenge progress, win streak or event badges
  // either. They keep their own tally, and the one award made for them: Party Animal.
  const pub = !line.private;
  const newAwards = [];
  if (pub) {
    s.matches++;
    s.turf += line.painted;
    s.splats += line.splats;
    s.deaths += line.deaths;
    if (line.won) {
      s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (!s.mainsWon.includes(line.main)) s.mainsWon.push(line.main);
      if (!s.modesWon.includes(line.mode)) s.modesWon.push(line.mode);
      s.modeWins[line.mode] = (s.modeWins[line.mode] || 0) + 1;
    } else {
      s.streak = 0;
      if (line.draw) s.draws++; else s.losses++;
    }
    if (!s.stages.includes(line.stage)) s.stages.push(line.stage);
    // Limited-time seasonal badges.
    for (const ev of line.events || []) {
      const id = `event:${ev.id}:${ev.year}`;
      if (!s.awards.includes(id)) { s.awards.push(id); newAwards.push(id); }
    }
  } else {
    s.partyMatches = (s.partyMatches || 0) + 1;
    if (line.won) s.partyWins = (s.partyWins || 0) + 1;
  }
  for (const a of AWARDS) {
    if (s.awards.includes(a.id) || (!pub && a.id !== 'party_animal')) continue;
    if (a.check(s, line)) { s.awards.push(a.id); newAwards.push(a.id); }
  }
  // Featured mode and win streaks pay extra cash.
  const bonus = pub ? matchBonuses(line, s.streak, now) : { mul: 1, notes: [] };
  cashGained = Math.round(cashGained * bonus.mul);
  s.cash = (s.cash || 0) + cashGained;
  const dailyDone = pub ? applyDaily(s, line, today) : [];
  // Splat Pass points: the XP you earned, more in the featured mode, doubled at the weekend.
  let passPts = pub ? xp * (line.mode === featuredMode(now) ? 1.5 : 1) * (isWeekend(now) ? 2 : 1) : 0;
  const weeklyDone = !pub ? [] : applyWeekly(s, { painted: line.painted, splats: line.splats, matches: 1, specials: line.specials || 0, medals: line.medals?.length || 0,
    wins: line.won ? 1 : 0, featuredWins: line.won && !line.private && line.mode === featuredMode(now) ? 1 : 0 }, now);
  for (const c of weeklyDone) passPts += c.pts;
  const passRewards = pub ? addPassPoints(s, passPts, now) : [];
  return { private: !pub, cashGained, dailyDone, weeklyDone, passRewards, passPts: Math.round(passPts), cashBonus: bonus.notes, stats: s, xpGained: xp, levelBefore, levelAfter: s.level, newAwards, breakdown };
}
