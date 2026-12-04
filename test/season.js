// Splat Pass, weekly challenges, featured mode and win-streak bonuses.
import assert from 'node:assert';
import { addPassPoints, passReward, passState, PASS_TIERS, PASS_POINTS_PER_TIER, featuredMode, weekNumber, weeklyFor, applyWeekly, matchBonuses, seasonView, seasonId } from '../shared/season.js';
import { applyMatch, emptyStats } from '../shared/progression.js';
import { ITEMS } from '../shared/shop.js';

console.log('Season');
const ok = n => console.log('  ✓ ' + n);

// Every milestone reward is a real shop item.
for (let t = 1; t <= PASS_TIERS; t++) { const r = passReward(t); assert.ok(r.cash > 0); if (r.item) assert.ok(ITEMS[r.item], `tier ${t}: unknown item ${r.item}`); }
ok('all 30 pass tiers have a reward');

const jan = new Date('2027-01-12T12:00:00Z'), feb = new Date('2027-02-03T12:00:00Z');
const st = emptyStats();
let got = addPassPoints(st, PASS_POINTS_PER_TIER * 3 + 10, jan);
assert.equal(st.pass.tier, 3); assert.equal(got.length, 3);
assert.ok(st.owned.includes(passReward(3).item)); assert.equal(st.cash, passReward(1).cash + passReward(2).cash);
// Owning the item already pays cash instead.
const st2 = emptyStats(); st2.owned = [passReward(3).item];
addPassPoints(st2, PASS_POINTS_PER_TIER * 3, jan);
assert.equal(st2.cash, passReward(1).cash + passReward(2).cash + passReward(3).cash);
// Never past the last tier; a new month starts a new pass.
addPassPoints(st, PASS_POINTS_PER_TIER * 100, jan); assert.equal(st.pass.tier, PASS_TIERS);
assert.equal(passState(st, feb).tier, 0); assert.notEqual(seasonId(jan), seasonId(feb));
ok('pass tiers unlock, pay cash for gear you own, cap at 30 and reset monthly');

// Weekly: same three for everyone, pay once, reset each week.
const wk = weeklyFor(jan); assert.equal(wk.length, 3); assert.deepEqual(weeklyFor(jan), wk);
const st3 = emptyStats(), c = wk[0];
let fin = applyWeekly(st3, { [c.key]: c.goal }, jan); assert.equal(fin.length >= 1, true); const cash = st3.cash;
fin = applyWeekly(st3, { [c.key]: c.goal }, jan); assert.equal(st3.cash, cash + fin.reduce((a, x) => a + x.cash, 0)); assert.ok(!fin.some(x => x.id === c.id));
assert.notEqual(weekNumber(jan), weekNumber(new Date(jan.getTime() + 7 * 86400e3)));
ok('weekly challenges pay once and rotate each week');

// Featured mode and streaks pay more.
const fm = featuredMode(jan), other = ['soak', 'quack', 'zombies', 'ffa'].find(x => x !== fm);
assert.equal(matchBonuses({ mode: fm, won: false }, 0, jan).mul, 1.5);
assert.equal(matchBonuses({ mode: fm, won: false, private: true }, 0, jan).mul, 1);
assert.equal(matchBonuses({ mode: other, won: true }, 4, jan).mul, 1.3);
assert.equal(matchBonuses({ mode: other, won: true }, 30, jan).mul, 1.5);
const line = { painted: 800, splats: 3, deaths: 1, specials: 1, won: true, draw: false, stage: 'docks', main: 'pistol', medals: [] };
const a = applyMatch(emptyStats(), { ...line, mode: other }, '2027-01-12'), b = applyMatch(emptyStats(), { ...line, mode: fm }, '2027-01-12');
assert.ok(b.cashGained > a.cashGained); assert.ok(b.passPts > a.passPts); assert.ok(a.stats.pass.pts > 0);
const v = seasonView(a.stats, jan); assert.equal(v.tiers, 30); assert.equal(v.weekly.length, 3); assert.equal(v.featured, fm);
ok('featured mode and win streaks pay more; a match feeds the pass and the weekly list');

// Launch playlist: off by default (every public mode queues); on, matchmaking narrows to the
// playlist modes plus this week's featured mode, and the stage rotation to the playlist stages.
{
  const { LAUNCH_PLAYLIST, PUBLIC_MODES } = await import('../shared/config.js');
  const { matchmakingModes } = await import('../shared/season.js');
  const { currentRotation } = await import('../shared/stages.js');
  assert.deepEqual(matchmakingModes(), PUBLIC_MODES);
  const was = LAUNCH_PLAYLIST.on; LAUNCH_PLAYLIST.on = true;
  try {
    const d = new Date('2027-01-12T12:00:00Z'), list = matchmakingModes(d);
    for (const m of LAUNCH_PLAYLIST.modes) assert.ok(list.includes(m));
    assert.ok(list.includes(featuredMode(d)));
    assert.ok(list.length <= LAUNCH_PLAYLIST.modes.length + 1);
    for (let k = 0; k < 40; k++) for (const id of currentRotation(Date.UTC(2027, 0, 1) + k * 3 * 3600e3).stages) assert.ok(LAUNCH_PLAYLIST.stages.includes(id), id);
  } finally { LAUNCH_PLAYLIST.on = was; }
  ok('launch playlist: off by default; on, it narrows matchmaking modes and the stage rotation');
}
{
  // Private matches (Joe's call, Round 13): XP and half cash, nothing toward the pass or challenges,
  // and no effect on the win streak.
  const line = { painted: 300, splats: 6, deaths: 2, specials: 1, won: true, draw: false, mode: 'soak', stage: 'homeroom', main: 'pistol', medals: ['mvp'] };
  const base = { ...emptyStats(), streak: 2, bestStreak: 2 };
  const day = '2027-01-12';
  const pub = applyMatch(base, line, day), priv = applyMatch(base, { ...line, private: true }, day);
  assert.ok(priv.xpGained > 0);
  assert.ok(priv.cashGained > 0 && priv.cashGained <= Math.ceil(pub.cashGained / 2) + 1, `private cash ${priv.cashGained} vs public ${pub.cashGained}`);
  assert.equal(priv.passPts, 0); assert.deepEqual(priv.passRewards, []);
  assert.deepEqual(priv.stats.pass, base.pass, 'pass points changed');
  assert.deepEqual(priv.stats.weekly, base.weekly, 'weekly progress changed');
  assert.deepEqual(priv.stats.daily, base.daily, 'daily progress changed');
  assert.equal(priv.stats.streak, 2, 'a private win counted toward the win streak');
  assert.equal(applyMatch(base, { ...line, won: false, private: true }, day).stats.streak, 2, 'a private loss reset the win streak');
  assert.ok(pub.passPts > 0 && pub.stats.streak === 3);
  // Round 14: a private win can't farm awards or the lifetime record.
  {
    const fresh = emptyStats();
    const big = { ...line, won: true, splats: 12, deaths: 0, specials: 5, private: true, events: [{ id: 'neon_snow', year: 2026 }] };
    const r = applyMatch(fresh, big, day);
    assert.ok(r.xpGained > 0 && r.cashGained > 0, 'a private win still pays XP and cash');
    assert.deepEqual(r.newAwards, ['party_animal'], `private win awards: ${r.newAwards}`);
    assert.equal(r.stats.wins, 0); assert.equal(r.stats.matches, 0); assert.equal(r.stats.splats, 0);
    assert.equal(r.stats.stages.length, 0); assert.equal(r.stats.mainsWon.length, 0); assert.deepEqual(r.stats.modeWins, {});
    assert.equal(r.stats.partyWins, 1);
    const p2 = applyMatch(r.stats, { ...big, private: false }, day);
    assert.ok(p2.newAwards.includes('first_win') && p2.newAwards.includes('event:neon_snow:2026') && p2.stats.wins === 1, 'the same match in public earns them');
    ok('private win: XP and half cash, Party Animal only, lifetime record and event badges untouched');
  }
  ok('private matches: XP and half cash; no pass points, weekly or daily progress, win streak untouched');
}
