// Shared constants used by both the server simulation and the browser client.

export const TICK_RATE = 30;              // simulation ticks per second
export const SNAPSHOT_EVERY = 2;          // send a snapshot every N ticks (15 Hz)
export const CELL = 8;                    // world pixels per paint cell
export const MATCH_SECONDS = 180;
export const FINAL_MINUTE = 60;
export const CAREER_SECONDS = 20 * 60;      // one career visit
export const COUNTDOWN_SECONDS = 5;        // 5, 4, 3, 2, 1, GO! before every match
export const RESPAWN_TICKS = 5 * TICK_RATE;   // five-second countdown: pick a teammate on the map to land beside, or drop somewhere safe
export const RESULTS_SECONDS = 30;        // the results screen counts down this long before the next match (Joe, Round 13)
export const JUDGE_SECONDS = 4;           // the final whistle: a moment to see the final score before the podium
export const GALLONS_PER_CELL = 0.25;     // spilled paint is reported in gallons

// rules: tdm = team soaks score; ffa = everyone for themselves; infected = soaked kids join the zombies;
// confirm = soaked kids drop a rubber duck, and a soak only counts once someone grabs it.
// target: score that ends a 3-minute match early (scaled to the match length).
export const MODES = {
  soak:    { name: 'Crew Clash', short: 'Clash', perTeam: 4, w: 212, h: 152, rules: 'tdm', target: 40, icon: '🎯',
             desc: 'Your crew vs theirs. Most tags wins.' },
  ffa:     { name: 'Lone Wolf', short: 'Lone Wolf', perTeam: 3, w: 168, h: 116, rules: 'ffa', target: 15, icon: '🐺',
             desc: 'No teams. No friends. First to 15 tags.' },
  zombies: { name: 'Swamp Things', short: 'Swamp', perTeam: 4, w: 212, h: 152, rules: 'infected', icon: '🧟',
             desc: 'Get tagged and you turn swampy. Stay untagged to the buzzer.' },
  quack:   { name: 'Duck Heist', short: 'Heist', perTeam: 4, w: 212, h: 152, rules: 'confirm', target: 30, icon: '🦆',
             desc: 'Tagged players drop a rubber duck. Steal it to score.' },
  hill:    { name: 'Hill Yeah', short: 'Hill', perTeam: 4, w: 212, h: 152, rules: 'hill', target: 75, icon: '👑',
             desc: 'Hog the glowing circle to score. It moves, so keep up.' },
  ladder:  { name: 'Hand-Me-Downs', short: 'Ladder', perTeam: 3, w: 168, h: 116, rules: 'ffa', ladder: true, target: 13, icon: '🪜',
             desc: 'No teams. Every 2 tags you get handed the next blaster. Finish the pile first.' },
  // Size presets for practice duels, training and tests (not in matchmaking).
  // Roughly the same floor per player in every mode (bigger teams, bigger maps).
  '1v1': { name: '1v1 Me', perTeam: 1, w: 128, h: 88, rules: 'tdm', target: 12, hidden: true },
  '2v2': { name: 'Duos', perTeam: 2, w: 168, h: 116, rules: 'tdm', target: 25, hidden: true },
  '4v4': { name: 'Crew Clash', perTeam: 4, w: 212, h: 152, rules: 'tdm', target: 40, hidden: true },   // keep sizes divisible by 4: bot pathfinding uses 4-cell nodes and must mirror exactly
  // Career: open-world Splat City. 1-2 players plus buddy bots vs a rival crew. Not in matchmaking.
  career: { name: 'Career', perTeam: 3, w: 212, h: 152, rules: 'career', hidden: true },
};
export const PUBLIC_MODES = Object.keys(MODES).filter(k => !MODES[k].hidden);
export const DEFAULT_MODE = 'soak';

/**
 * Launch playlist: limit public matchmaking to a few modes and stages so queues fill with real
 * players faster. Nothing is deleted: every mode and stage still works in Practice and in private
 * party matches. Flip `on` to true to use it (it's read by both the server and the game client).
 *   modes:    always in matchmaking
 *   featured: also add this week's featured mode (see FEATURED_ROTATION in season.js)
 *   stages:   stage ids the public rotation picks from (holiday event stages are always added)
 */
export const LAUNCH_PLAYLIST = {
  on: false,
  modes: ['soak', 'ffa'],
  featured: true,
  stages: ['warehouse', 'docks', 'mall', 'arcade', 'rollerrink', 'pirate'],
};
/** Modes open to public matchmaking right now, given this week's featured mode. */
export function queueModes(featured) {
  if (!LAUNCH_PLAYLIST.on) return PUBLIC_MODES;
  const list = [...LAUNCH_PLAYLIST.modes];
  if (LAUNCH_PLAYLIST.featured && featured && !list.includes(featured)) list.push(featured);
  return list.filter(m => PUBLIC_MODES.includes(m));
}

// Soggy Zombies: the first zombie turns a few seconds in; zombies roll big water rollers, take more
// hits and run a little faster, and come back quickly. Survivors win if any are still dry at the end.
export const ZOMBIE = { main: 'roller', hp: 150, speed: 1.1, dmgMul: 0.45, respawnTicks: Math.round(4 * TICK_RATE), firstAt: 8 * TICK_RATE };
// Soak streaks: soak kids in a row without getting soaked yourself. They kick in the moment you earn them.
export const STREAKS = [
  { at: 3, k: 'turret', name: 'Sentry Turret', icon: '🗼', desc: 'A turret pops up at your feet and darts anyone who gets close.' },
  { at: 5, k: 'airstrike', name: 'Dart Barrage', icon: '🎆', desc: 'Dart bombs rain from the sky wherever you were aiming.' },
  { at: 7, k: 'soaker', name: 'The Big One', icon: '💥', desc: 'You get huge and your blaster never runs out. For a bit.' },
];
export const STREAK = {
  turretLife: 15 * TICK_RATE, turretRange: 165, turretEvery: 5,
  turretGun: { kind: 'shot', speed: 9, range: 170, damage: 13, splash: 1.3, proj: 'shot' },
  strikeBalloons: 10, strikeDamage: 80, strikeRadius: 4.5, strikeFall: 26,
  soakerTicks: 12 * TICK_RATE,
};
// The Giant Soaker streak: a long, fast, free stream.
export const GIANT_SOAKER = { name: 'The Big One', kind: 'shot', cooldown: 2, cost: 0, speed: 10.5, range: 260, spread: 0.05, damage: 24, splash: 2.2, trail: true, moveMul: 0.95, proj: 'stream' };
// Hill Yeah: the team with more kids inside the circle scores a point a second. The circle moves.
export const HILL = { radius: 72, moveEvery: 40 * TICK_RATE, spots: [0.5, 0.2, 0.8, 0.5, 0.8, 0.2] };
// Hand-Me-Downs: everyone climbs the same pile of blasters, two tags a rung; one tag with the last one wins.
export const LADDER = ['pistol', 'tank', 'bubbler', 'bucket', 'soaker', 'brush', 'roller'];
export const LADDER_TAGS = 2;
// Tied at the buzzer in a team mode: sudden death, next point wins.
export const OVERTIME_SECONDS = 45;
// Quack Attack: rubber ducks float where kids got soaked.
export const DUCK = { life: 25 * TICK_RATE, radius: 18 };

export const PLAYER = {
  radius: 9,
  maxHp: 100,
  impSpeed: 2.45,          // walking (slower: the old pace felt frantic)
  sprintMul: 1.4,         // hold Sprint (can't shoot while sprinting)
  // hp is how dry you are: 100 = bone dry, 0 = soaked (out until you respawn).
  regenDelay: 75,          // ticks without getting hit before you start drying off
  regenRate: 1.5,
  // Darts: each blaster has a magazine (MAINS[k].mag darts; ammo is kept as a percentage so subs,
  // perks and Deep Pockets scale with it). Empty, R, or a long pause starts a reload: no firing for
  // MAINS[k].reload ticks, then the mag is full. An ammo crate reloads twice as fast.
  inkMax: 100,             // a full mag
  reloadIdle: 75,          // ticks without shooting before a part-empty mag reloads by itself
  stationReloadMul: 2,     // reload speed at an ammo crate
  stationRadius: 34,       // pixels
  specialCells: 1400,      // special gauge size; filled by soaking people (see chargePerHp)
  chargePerHp: 4.2,        // gauge per point of water you land on an opponent
  // Sugar Rush: press while moving for a quick burst of running, a few strides, then back to normal.
  // (Keys keep their old "slide" names so saved settings and older clients line up.)
  slideTicks: 11,          // about a third of a second
  slideCooldown: 45,       // 1.5 s between rushes
  slideMul: 2.15,          // top speed of the burst, easing back to normal over its last few ticks
  climbRate: 0.42,         // holding Jump against a wall: how fast you clamber up (per tick)
  dryTicks: 12 * 30,       // spilled water dries after this long
};

// Tints for the darts stuck around the floor. Plain most of the year; holiday levels swap it.
// color: tint; alpha: how see-through; slide: unused (kept for older saves).
// Weather, picked at random for each match (everyone in the match sees the same sky).
// Rain is never dark: a soft grey-blue sky, and rain sounds.
//   dry: how much longer stuck darts stay on the floor.
export const WEATHER = {
  sun:    { name: 'Golden Hour', icon: '🌅', weight: 10, dry: 1 },
  rain:   { name: 'Neon Rain',  icon: '🌧️', weight: 2, dry: 1.6, sky: '#b4cbdc', light: 0.8, rate: 1 },
  shower: { name: 'Glitter Drizzle', icon: '🌦️', weight: 1.5, dry: 1.3, rate: 0.45, rainbow: true },
};
export function pickWeather(theme, rnd = Math.random) {
  if (theme === 'christmas' || theme === 'newyear') return 'sun';     // holiday levels keep their own look
  const keys = Object.keys(WEATHER), total = keys.reduce((a, k) => a + WEATHER[k].weight, 0);
  let r = rnd() * total;
  for (const k of keys) { r -= WEATHER[k].weight; if (r < 0) return k; }
  return 'sun';
}

export const LIQUIDS = {
  water: { name: 'water', color: '#5cc8ff', alpha: 0.62, slide: 1 },
  snow:  { name: 'snow',  color: '#f4fbff', alpha: 0.95, slide: 1.35 },   // snowballs and icy slides
  slime: { name: 'slime', color: '#86ff3c', alpha: 0.86, slide: 1.15 },   // glowing Halloween slime
  soda:  { name: 'soda',  color: '#ffc94a', alpha: 0.78, slide: 1.1 },    // fizzy New Year soda (and confetti)
};

// Team color pairs (high contrast). One pair is picked per match.
export const COLOR_PAIRS = [
  ['#ff3fa4', '#2ff0c4'],
  ['#ffb000', '#6c4bff'],
  ['#b4ff1a', '#ff4d2e'],
  ['#18c2ff', '#ff7a00'],
  ['#ff5ce1', '#c6ff3a'],
];

// Main gear ---------------------------------------------------------------
// Dart speeds (px per tick) went up 1.6x in Round 9: at the old pace a dart took ~0.45 s to cross a
// mid-size room, so you had to lead nearly every shot. Range and damage are unchanged.
export const MAINS = {
  pistol: {
    name: 'Spitfire', desc: 'Rapid-fire dart pistol. Short range, zero chill.',
    kind: 'shot', cooldown: 3, mag: 36, reload: 36, speed: 14.5, range: 158, spread: 0.15,
    damage: 24, splash: 1.5, trail: true, moveMul: 1, proj: 'shot',
  },
  soaker: {
    name: 'Longshot', desc: 'One heavy dart, slow and far. Ruin someone\'s day from across the room.',
    kind: 'shot', cooldown: 17, mag: 6, reload: 45, speed: 15, range: 330, spread: 0.02,
    damage: 78, splash: 4.6, blast: 36, blastDamage: 35, trail: true, moveMul: 0.9, proj: 'blob',
  },
  tank: {
    name: 'Hailstorm', desc: 'Drum-fed, full-auto, mid-range stream of darts. Eats ammo.',
    kind: 'shot', cooldown: 2, mag: 46, reload: 60, speed: 16, range: 200, spread: 0.09,
    damage: 14, splash: 1.15, trail: true, moveMul: 0.8, proj: 'stream',
  },
  roller: {
    name: 'Bulldozer', desc: 'Push a rolling foam barricade that sprays a wide lane. Stand still to fire a fan.',
    kind: 'roller', cooldown: 13, reload: 45, cost: 0.13, flickCost: 4.5, width: 3.8, rollDamage: 11,
    speed: 13, range: 110, damage: 45, splash: 2.2, moveMul: 0.92, fan: 5, fanStep: 0.16, proj: 'shot',
  },
  brush: {
    name: 'Fan Hammer', desc: 'Fan darts at close range while you sprint. Quick, loud, rude.',
    kind: 'roller', cooldown: 9, reload: 36, cost: 0.09, flickCost: 2.2, width: 2.6, rollDamage: 9,
    speed: 14.5, range: 100, damage: 22, splash: 1.9, moveMul: 1.3, fan: 5, fanStep: 0.13, proj: 'shot',
  },
  bubbler: {
    name: 'Mega Puff', desc: 'Big slow foam balls that drift around, then pop into a spray of darts.',
    kind: 'shot', cooldown: 7, mag: 12, reload: 42, speed: 6.5, range: 210, spread: 0.2,
    damage: 40, splash: 2.6, moveMul: 1, proj: 'bubble',
  },
  bucket: {
    name: 'Lobster', desc: 'Lob dart bombs over walls. Nowhere is safe.',
    kind: 'lob', cooldown: 13, mag: 6, reload: 45, speed: 7, range: 160,
    damage: 60, splash: 5, blast: 38, blastDamage: 60, moveMul: 0.95, proj: 'lob',
  },
};

// Sub gear ----------------------------------------------------------------
// Each dart costs 1/mag of a full mag.
for (const g of Object.values(MAINS)) if (g.mag) g.cost = 100 / g.mag;

export const SUBS = {
  balloon: { name: 'Dart Frag', desc: 'Lob it. It bounces off walls, then bursts into darts.', cost: 65, fuse: 45, speed: 6, radius: 6, damage: 100 },
  beetle:  { name: 'RC Buggy', desc: 'A radio-control buggy that drives ahead and pops a dart burst near enemies.', cost: 60, life: 100, speed: 3.2, radius: 5, damage: 90 },
  sprinkler: { name: 'Trip Mine', desc: 'Plant it and walk away. Anyone who wanders close gets darted.', cost: 55, life: 360, radius: 9 },
};

// Specials ----------------------------------------------------------------
export const SPECIALS = {
  storm:  { name: 'Air Raid', desc: 'A toy bomber circles over their heads and rains darts.', duration: 150, radius: 11, range: 220 },
  bubble: { name: 'Bunker Dome', desc: 'A pop-up foam bunker that blocks the other team\'s darts for you and your crew.', duration: 180, radius: 46 },
  frog:   { name: 'Stomper Mech', desc: 'Climb into a giant toy mech. Stomp everything.', duration: 240, stompEvery: 18, radius: 7, damage: 110 },
};

// Playable characters: cartoon toy-figure kids in streetwear. In ink they morph
// into a paint cuttlefish to swim and refill. Each has one small passive ability.
export const CHARACTERS = {
  kai:   { name: 'Zoomer', species: 'Purple satin jacket, acid-wash jeans', desc: "Was late once, in 1987. Never again.", ability: 'Fast Feet', abilityDesc: 'Runs 10% faster.', stat: '+10% speed' },
  rook:  { name: 'Statue', species: 'Silver hair, purple track suit', desc: "Plays freeze tag at a professional level.", ability: 'Hold Still', abilityDesc: 'Takes 15% less damage while standing still.', stat: '−15% damage while still' },
  nova:  { name: 'Snack Pack', species: 'Hypercolour tee, teal bike shorts', desc: "Pockets full of snacks. Also darts. Mostly snacks.", ability: 'Deep Pockets', abilityDesc: '20% bigger dart mag.', stat: '+20% dart mag' },
  juno:  { name: 'Snooze', species: 'Colour-block windbreaker, acid-wash jeans', desc: "Sleeps through everything. Even getting tagged.", ability: 'Power Nap', abilityDesc: 'Respawns 1 second faster.', stat: '−1 s respawn' },
  zuri:  { name: 'Know-It-All', species: 'Hypercolour tee, hot pink leggings', desc: "Read the last page first. Every single time.", ability: 'Spoilers', abilityDesc: 'Main gear reaches 12% farther.', stat: '+12% range' },
  dex:   { name: 'Live Wire', species: 'Red satin jacket, acid-wash jeans', desc: "Runs on six sodas and zero sleep. Pops when tagged.", ability: 'Overload', abilityDesc: 'When tagged out, pops like a foam grenade and darts everyone nearby.', stat: 'Pops when tagged out' },
  sage:  { name: 'Bounce', species: 'Black satin jacket, pink high-tops', desc: "Falls over constantly. Gets back up faster.", ability: 'Shake It Off', abilityDesc: 'Recovers from hits 50% faster.', stat: '+50% recovery speed' },
  atlas: { name: 'Bumper', species: 'Orange windbreaker, navy track pants', desc: "Built like a bumper car with no brakes.", ability: 'Crumple Zone', abilityDesc: '120 health instead of 100.', stat: '+20% health (120)', maxHp: 120 },
  luna:  { name: 'Bolt', species: 'Blue hair, hypercolour tee', desc: "Waits for the lightning. Is the lightning.", ability: 'Storm Front', abilityDesc: 'Enemies who get too close get zapped.', stat: 'Zaps enemies up close' },
  finn:  { name: 'Rocket', species: 'Teal track suit, white high-tops', desc: "Needs a running start. Then needs a helmet.", ability: 'Full Throttle', abilityDesc: 'Sugar Rush recharges 25% faster.', stat: '−25% Sugar Rush cooldown' },
  cole:  { name: 'Big Shot', species: 'Navy satin jacket, gold sleeves', desc: "Owns three arcades. In their head.", ability: 'Compound Interest', abilityDesc: 'Secondaries use 25% less ammo.', stat: '−25% secondary ammo' },
  jax:   { name: 'Rewind', species: 'Pink windbreaker, black bike shorts', desc: "Hits rewind on every bad day. Be kind, rewind.", ability: 'Do-Over', abilityDesc: 'Starts recovering 40% sooner.', stat: 'Recovery starts 40% sooner' },
  mika:  { name: 'Hype', species: 'Hypercolour tee, black leggings', desc: "Basically a walking billboard. Thirty feet tall in spirit.", ability: 'Billboard', abilityDesc: 'Special gauge fills 15% faster.', stat: '+15% special charge' },
};

// The playable cast (Round 10, Joe's call): three boys, three girls and one that's neither, each with
// its own silhouette. The other six stay defined above so old saves and replays still load, but
// they can't be picked: a saved loadout that names one falls back to the default character.
export const ROSTER = ['kai', 'finn', 'jax', 'nova', 'zuri', 'luna', 'rook'];

// Numeric tuning for character abilities (used by server and client prediction).
export const ABILITY = {
  swimMul: { kai: 1.10 },          // Quick Feet: all movement (name kept for saved perk data)
  armorStill: { rook: 0.85 },
  inkMax: { nova: 120 },
  respawnTicks: { juno: -30 },
  rangeMul: { zuri: 1.12 },
  regenRateMul: { sage: 1.5 },
  stingRange: 24, stingDps: 2.2,
  chargeMul: { mika: 1.15 },
  dashCdMul: { finn: 0.75 },
  subCostMul: { cole: 0.75 },
  regenDelayMul: { jax: 0.6 },
};
export const maxHpFor = c => CHARACTERS[c]?.maxHp || PLAYER.maxHp;
export const inkMaxFor = c => ABILITY.inkMax[c] || PLAYER.inkMax;

export const DEFAULT_LOADOUT = { main: 'pistol', sub: 'balloon', special: 'storm', char: 'kai', pet: 'dog' };

export function sanitizeLoadout(l) {
  l = l || {};
  return {
    main: MAINS[l.main] ? l.main : DEFAULT_LOADOUT.main,
    sub: SUBS[l.sub] ? l.sub : DEFAULT_LOADOUT.sub,
    special: SPECIALS[l.special] ? l.special : DEFAULT_LOADOUT.special,
    char: ROSTER.includes(l.char) ? l.char : DEFAULT_LOADOUT.char,
    // Shop cosmetics and perk (ids without prefix; ownership is checked by the server).
    hat: null,                                   // hats are retired
    outfit: typeof l.outfit === 'string' && /^[a-z]{2,16}$/.test(l.outfit) ? l.outfit : null,
    wrap: typeof l.wrap === 'string' && /^[a-z]{2,16}$/.test(l.wrap) ? l.wrap : null,
    perk: typeof l.perk === 'string' && /^[a-z]{2,16}$/.test(l.perk) ? l.perk : null,
    // A pet that follows you (cosmetic). '' means none.
    pet: l.pet === '' ? '' : typeof l.pet === 'string' && /^[a-z]{2,16}$/.test(l.pet) ? l.pet : DEFAULT_LOADOUT.pet,
  };
}

export function sanitizeName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16);
  return n || 'Guest' + Math.floor(Math.random() * 9000 + 1000);
}
