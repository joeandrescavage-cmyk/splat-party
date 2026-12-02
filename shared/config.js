// Shared constants used by both the server simulation and the browser client.

export const TICK_RATE = 30;              // simulation ticks per second
export const SNAPSHOT_EVERY = 2;          // send a snapshot every N ticks (15 Hz)
export const CELL = 8;                    // world pixels per paint cell
export const MATCH_SECONDS = 180;
export const FINAL_MINUTE = 60;
export const CAREER_SECONDS = 20 * 60;      // one career visit
export const COUNTDOWN_SECONDS = 5;        // 5, 4, 3, 2, 1, GO! before every match
export const RESPAWN_TICKS = 5 * TICK_RATE;   // five-second countdown: pick a teammate on the map to land beside, or drop somewhere safe
export const JUDGE_SECONDS = 4;           // the final whistle: a moment to see the final score before the podium
export const GALLONS_PER_CELL = 0.25;     // spilled paint is reported in gallons

// rules: tdm = team soaks score; ffa = everyone for themselves; infected = soaked kids join the zombies;
// confirm = soaked kids drop a rubber duck, and a soak only counts once someone grabs it.
// target: score that ends a 3-minute match early (scaled to the match length).
export const MODES = {
  soak:    { name: 'Team Soak', short: 'Soak', perTeam: 4, w: 212, h: 152, rules: 'tdm', target: 40, icon: '💦',
             desc: 'Four on four. Most soaks wins.' },
  ffa:     { name: 'Every Kid for Themselves', short: 'Free-for-all', perTeam: 3, w: 168, h: 116, rules: 'ffa', target: 15, icon: '🤪',
             desc: 'Six kids, no teams. First to 15 soaks.' },
  zombies: { name: 'Soggy Zombies', short: 'Zombies', perTeam: 4, w: 212, h: 152, rules: 'infected', icon: '🧟',
             desc: 'Get soaked and you join the zombies. Last kids dry win.' },
  quack:   { name: 'Quack Attack', short: 'Ducks', perTeam: 4, w: 212, h: 152, rules: 'confirm', target: 30, icon: '🦆',
             desc: 'Soaked kids drop a rubber duck. Grab it to score.' },
  // Size presets for practice duels, training and tests (not in matchmaking).
  // Roughly the same floor per player in every mode (bigger teams, bigger maps).
  '1v1': { name: 'Duel', perTeam: 1, w: 128, h: 88, rules: 'tdm', target: 12, hidden: true },
  '2v2': { name: 'Duos', perTeam: 2, w: 168, h: 116, rules: 'tdm', target: 25, hidden: true },
  '4v4': { name: 'Team Soak', perTeam: 4, w: 212, h: 152, rules: 'tdm', target: 40, hidden: true },   // keep sizes divisible by 4: bot pathfinding uses 4-cell nodes and must mirror exactly
  // Career: open-world Splat City. 1-2 players plus buddy bots vs a rival crew. Not in matchmaking.
  career: { name: 'Career', perTeam: 3, w: 212, h: 152, rules: 'career', hidden: true },
};
export const PUBLIC_MODES = Object.keys(MODES).filter(k => !MODES[k].hidden);
export const DEFAULT_MODE = 'soak';

// Soggy Zombies: the first zombie turns a few seconds in; zombies roll big water rollers, take more
// hits and run a little faster, and come back quickly. Survivors win if any are still dry at the end.
export const ZOMBIE = { main: 'roller', hp: 150, speed: 1.1, dmgMul: 0.45, respawnTicks: Math.round(4 * TICK_RATE), firstAt: 8 * TICK_RATE };
// Soak streaks: soak kids in a row without getting soaked yourself. They kick in the moment you earn them.
export const STREAKS = [
  { at: 3, k: 'turret', name: 'Sprinkler Turret', icon: '⛲', desc: 'A sprinkler pops up at your feet and sprays anyone who comes close.' },
  { at: 5, k: 'airstrike', name: 'Balloon Airstrike', icon: '🎈', desc: 'Water balloons rain down where you were aiming.' },
  { at: 7, k: 'soaker', name: 'Giant Soaker', icon: '🚿', desc: 'A huge soaker with a bottomless tank, for a little while.' },
];
export const STREAK = {
  turretLife: 15 * TICK_RATE, turretRange: 165, turretEvery: 5,
  turretGun: { kind: 'shot', speed: 9, range: 170, damage: 13, splash: 1.3, proj: 'shot' },
  strikeBalloons: 10, strikeDamage: 80, strikeRadius: 4.5, strikeFall: 26,
  soakerTicks: 12 * TICK_RATE,
};
// The Giant Soaker streak: a long, fast, free stream.
export const GIANT_SOAKER = { name: 'Giant Soaker', kind: 'shot', cooldown: 2, cost: 0, speed: 10.5, range: 260, spread: 0.05, damage: 24, splash: 2.2, trail: true, moveMul: 0.95, proj: 'stream' };
// Quack Attack: rubber ducks float where kids got soaked.
export const DUCK = { life: 25 * TICK_RATE, radius: 18 };

export const PLAYER = {
  radius: 9,
  maxHp: 100,
  impSpeed: 2.9,           // walking
  sprintMul: 1.45,         // hold Sprint (can't shoot while sprinting)
  // hp is how dry you are: 100 = bone dry, 0 = soaked (out until you respawn).
  regenDelay: 75,          // ticks without getting hit before you start drying off
  regenRate: 1.5,
  inkMax: 100,             // the water tank
  inkRegenImp: 0.42,       // slow refill while not shooting
  inkRegenDelay: 12,       // ticks after your last shot before the tank refills
  stationRefill: 3.2,      // standing at a hose or sprinkler fills the tank fast
  stationRadius: 34,       // pixels
  specialCells: 1400,      // special gauge size; filled by soaking people (see chargePerHp)
  chargePerHp: 4.2,        // gauge per point of water you land on an opponent
  // Belly slide: press while moving. Lasts longer on wet ground.
  slideTicks: 18,
  slideWetTicks: 34,
  slideCooldown: 54,
  slideMul: 2.25,
  climbRate: 0.42,         // holding Jump against a wall: how fast you clamber up (per tick)
  dryTicks: 12 * 30,       // spilled water dries after this long
};

// What everyone throws. Plain water most of the year; holiday levels swap it.
// color: puddles and splashes; alpha: how see-through puddles are; slide: belly slides glide further.
// Weather, picked at random for each match (everyone in the match sees the same sky).
// Rain is never dark: a soft grey-blue sky, puddles that last longer, and rain sounds.
//   dry: how much longer spilled water lasts (puddles you can slide through).
export const WEATHER = {
  sun:    { name: 'Sunny',      icon: '☀️', weight: 6, dry: 1 },
  rain:   { name: 'Rainy',      icon: '🌧️', weight: 3, dry: 1.6, sky: '#b4cbdc', light: 0.8, rate: 1 },
  shower: { name: 'Sun shower', icon: '🌦️', weight: 2, dry: 1.3, rate: 0.45, rainbow: true },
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
export const MAINS = {
  pistol: {
    name: 'Squirt Pistol', desc: 'Rapid-fire water pistol. Short range, easy to use.',
    kind: 'shot', cooldown: 3, cost: 0.7, speed: 9, range: 170, spread: 0.12,
    damage: 30, splash: 1.5, trail: true, moveMul: 1, proj: 'shot',
  },
  soaker: {
    name: 'Pump Soaker', desc: 'Pump-action water gun. Slow, long-range bursting blobs.',
    kind: 'shot', cooldown: 17, cost: 5, speed: 8.5, range: 330, spread: 0.02,
    damage: 78, splash: 4.6, blast: 36, blastDamage: 35, trail: true, moveMul: 0.9, proj: 'blob',
  },
  tank: {
    name: 'Tank Blaster', desc: 'Backpack-tank water gun. Steady mid-range stream that drinks a lot of water.',
    kind: 'shot', cooldown: 2, cost: 1.05, speed: 10, range: 205, spread: 0.06,
    damage: 16, splash: 1.15, trail: true, moveMul: 0.8, proj: 'stream',
  },
  roller: {
    name: 'Wave Roller', desc: 'Push a water-filled roller that soaks a wide lane. Flick a splash when standing still.',
    kind: 'roller', cooldown: 13, cost: 0.13, flickCost: 4.5, width: 3.8, rollDamage: 11,
    speed: 8, range: 110, damage: 45, splash: 2.2, moveMul: 0.92, fan: 5, fanStep: 0.16, proj: 'shot',
  },
  brush: {
    name: 'Sponge Mop', desc: 'Run fast while slinging a thin trail of water. Quick short flicks.',
    kind: 'roller', cooldown: 6, cost: 0.09, flickCost: 2.2, width: 2.6, rollDamage: 9,
    speed: 9, range: 105, damage: 34, splash: 1.9, moveMul: 1.3, fan: 4, fanStep: 0.2, proj: 'shot',
  },
  bubbler: {
    name: 'Bubble Blaster', desc: 'Blows big, slow water bubbles that drift and pop into wide splashes.',
    kind: 'shot', cooldown: 8, cost: 2.6, speed: 4.4, range: 210, spread: 0.3,
    damage: 24, splash: 2.6, moveMul: 1, proj: 'bubble',
  },
  bucket: {
    name: 'Slosh Bucket', desc: 'Throw big splashes over walls to where you aim.',
    kind: 'lob', cooldown: 13, cost: 5, speed: 7, range: 160,
    damage: 60, splash: 5, blast: 38, blastDamage: 60, moveMul: 0.95, proj: 'lob',
  },
};

// Sub gear ----------------------------------------------------------------
export const SUBS = {
  balloon: { name: 'Water Balloon', desc: 'Bounces off walls, then bursts.', cost: 65, fuse: 45, speed: 6, radius: 6, damage: 100 },
  beetle:  { name: 'Wind-up Crab', desc: 'Scuttles forward leaving a wet trail; pops near other kids.', cost: 60, life: 100, speed: 3.2, radius: 5, damage: 90 },
  sprinkler: { name: 'Sprinkler', desc: 'Plant it and it sprays everyone nearby.', cost: 55, life: 360, radius: 9 },
};

// Specials ----------------------------------------------------------------
export const SPECIALS = {
  storm:  { name: 'Rain Cloud', desc: 'A raincloud that soaks everyone under it.', duration: 150, radius: 11, range: 220 },
  bubble: { name: 'Bubble Shield', desc: 'A dome that blocks the other team\'s water for you and your teammates.', duration: 180, radius: 46 },
  frog:   { name: 'Mecha-Frog', desc: 'Ride a giant robot frog that stomps huge splashes.', duration: 240, stompEvery: 18, radius: 7, damage: 110 },
};

// Playable characters: cartoon toy-figure kids in streetwear. In ink they morph
// into a paint cuttlefish to swim and refill. Each has one small passive ability.
export const CHARACTERS = {
  kai:   { name: 'Kai', species: 'Flower shirt, striped board shorts', desc: 'Fast, loud, first one into every fight.', ability: 'Quick Feet', abilityDesc: 'Runs 10% faster.' },
  rook:  { name: 'Rook', species: 'Silver hair, sailor stripes', desc: 'Holds the line and never budges.', ability: 'Iron Skin', abilityDesc: 'Takes 15% less damage while standing still.' },
  nova:  { name: 'Nova', species: 'Orange hair, sunny yellow tee', desc: 'Always has a playlist for the match.', ability: 'Big Tank', abilityDesc: '20% bigger water tank.' },
  juno:  { name: 'Juno', species: 'Black hair, beach stripes', desc: 'Looks half asleep. Is not.', ability: 'Bounce Back', abilityDesc: 'Respawns 1 second faster.' },
  zuri:  { name: 'Zuri', species: 'Purple polka dots, yellow shorts', desc: 'Picks you off from across the map.', ability: 'Long Shot', abilityDesc: 'Main gear reaches 12% farther.' },
  dex:   { name: 'Dex', species: 'Sandy tee, red sneakers', desc: 'Goes out with a bang. Every time.', ability: 'Water Bomb', abilityDesc: 'When soaked, bursts like a water balloon and splashes kids nearby.' },
  sage:  { name: 'Sage', species: 'Black hibiscus shirt, red shorts', desc: 'Unbothered. Overdressed. Somehow always dry.', ability: 'Shake It Off', abilityDesc: 'Dries off 50% faster.' },
  atlas: { name: 'Atlas', species: 'Big orange hair, lifeguard orange', desc: 'The team\'s tank and hype man.', ability: 'Tough', abilityDesc: '120 health instead of 100.', maxHp: 120 },
  luna:  { name: 'Luna', species: 'Blue hair, wave stripes', desc: 'Quiet, glowy, a little electric.', ability: 'Static Sting', abilityDesc: 'Enemies who get too close get zapped.' },
  finn:  { name: 'Finn', species: 'Blond, green tee, flower shorts', desc: 'Laid back until the match starts.', ability: 'Slip n\' Slide', abilityDesc: 'Belly slide recharges 25% faster.' },
  cole:  { name: 'Cole', species: 'Blue stripes, navy shorts', desc: 'Team captain. Never stops talking.', ability: 'Deep Pockets', abilityDesc: 'Secondaries use 25% less water.' },
  jax:   { name: 'Jess', species: 'Grey flower shirt, pink sneakers', desc: 'Cool under pressure.', ability: 'Second Wind', abilityDesc: 'Starts drying off 40% sooner.' },
  mika:  { name: 'Mika', species: 'Orange hair, pink striped shorts', desc: 'Main character energy.', ability: 'Hype', abilityDesc: 'Special gauge fills 15% faster.' },
};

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
    char: CHARACTERS[l.char] ? l.char : DEFAULT_LOADOUT.char,
    // Shop cosmetics and perk (ids without prefix; ownership is checked by the server).
    hat: typeof l.hat === 'string' && /^[a-z]{2,16}$/.test(l.hat) ? l.hat : null,
    outfit: typeof l.outfit === 'string' && /^[a-z]{2,16}$/.test(l.outfit) ? l.outfit : null,
    perk: typeof l.perk === 'string' && /^[a-z]{2,16}$/.test(l.perk) ? l.perk : null,
    // A pet that follows you (cosmetic). '' means none.
    pet: l.pet === '' ? '' : typeof l.pet === 'string' && /^[a-z]{2,16}$/.test(l.pet) ? l.pet : DEFAULT_LOADOUT.pet,
  };
}

export function sanitizeName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16);
  return n || 'Guest' + Math.floor(Math.random() * 9000 + 1000);
}
