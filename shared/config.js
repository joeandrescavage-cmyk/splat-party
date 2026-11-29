// Shared constants used by both the server simulation and the browser client.

export const TICK_RATE = 30;              // simulation ticks per second
export const SNAPSHOT_EVERY = 2;          // send a snapshot every N ticks (15 Hz)
export const CELL = 8;                    // world pixels per paint cell
export const MATCH_SECONDS = 180;
export const FINAL_MINUTE = 60;
export const RESPAWN_TICKS = 4 * TICK_RATE;
export const JUDGE_SECONDS = 5;           // owl judging animation before results

export const MODES = {
  '1v1': { perTeam: 1, w: 80, h: 56 },
  '2v2': { perTeam: 2, w: 100, h: 68 },
  '4v4': { perTeam: 4, w: 120, h: 80 },
};

export const PLAYER = {
  radius: 9,
  maxHp: 100,
  impSpeed: 2.9,
  newtSwim: 5.4,
  newtDry: 1.5,
  enemyPaintImp: 1.1,
  enemyPaintNewt: 0.8,
  enemyPaintDps: 0.45,     // hp per tick
  enemyPaintFloor: 30,     // turf damage can't drop you below this
  regenDelay: 30,          // ticks without damage before regen
  regenRate: 1.2,
  inkMax: 100,
  inkRegenImp: 0.12,
  inkRegenSwim: 1.4,
  specialCells: 220,       // newly painted floor cells to fill the special gauge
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
    kind: 'shot', cooldown: 3, cost: 0.9, speed: 9, range: 175, spread: 0.12,
    damage: 32, splash: 1.6, trail: true, moveMul: 1, proj: 'shot',
  },
  soaker: {
    name: 'Pump Soaker', desc: 'Pump-action water gun. Slow, long-range bursting blobs.',
    kind: 'shot', cooldown: 20, cost: 7, speed: 8, range: 330, spread: 0.02,
    damage: 75, splash: 4, blast: 32, blastDamage: 35, trail: true, moveMul: 0.9, proj: 'blob',
  },
  tank: {
    name: 'Tank Blaster', desc: 'Backpack-tank water gun. Steady mid-range stream that drinks ink.',
    kind: 'shot', cooldown: 2, cost: 1.0, speed: 10, range: 215, spread: 0.05,
    damage: 20, splash: 1.3, trail: true, moveMul: 0.8, proj: 'stream',
  },
  roller: {
    name: 'Paint Roller', desc: 'Roll to paint a wide lane. Flick when standing still.',
    kind: 'roller', cooldown: 14, cost: 0.35, flickCost: 7, width: 3, rollDamage: 9,
    speed: 8, range: 110, damage: 45, splash: 2, moveMul: 0.85, fan: 5, fanStep: 0.16, proj: 'shot',
  },
  brush: {
    name: 'Paint Brush', desc: 'Dash while painting a thin trail. Quick short flicks.',
    kind: 'roller', cooldown: 7, cost: 0.2, flickCost: 3.5, width: 1.6, rollDamage: 6,
    speed: 8.5, range: 90, damage: 28, splash: 1.5, moveMul: 1.25, fan: 3, fanStep: 0.22, proj: 'shot',
  },
  bucket: {
    name: 'Slosh Bucket', desc: 'Throw big splashes over walls to where you aim.',
    kind: 'lob', cooldown: 13, cost: 6, speed: 7, range: 160,
    damage: 60, splash: 5, blast: 38, blastDamage: 60, moveMul: 0.95, proj: 'lob',
  },
};

// Sub gear ----------------------------------------------------------------
export const SUBS = {
  balloon: { name: 'Paint Balloon', desc: 'Bounces off walls, then bursts.', cost: 65, fuse: 45, speed: 6, radius: 6, damage: 100 },
  beetle:  { name: 'Goo-Beetle', desc: 'Crawls forward painting a trail; pops near enemies.', cost: 60, life: 100, speed: 3.2, radius: 5, damage: 90 },
  sprinkler: { name: 'Sprinkler', desc: 'Planted gadget that sprays around itself.', cost: 55, life: 360, radius: 9 },
};

// Specials ----------------------------------------------------------------
export const SPECIALS = {
  storm:  { name: 'Paint Storm', desc: 'A raincloud that soaks an area.', duration: 150, radius: 11, range: 220 },
  bubble: { name: 'Bubble Shield', desc: 'A dome that blocks enemy paint for you and allies.', duration: 180, radius: 46 },
  frog:   { name: 'Mecha-Frog', desc: 'Ride an armored frog that stomps huge splashes.', duration: 240, stompEvery: 18, radius: 7, damage: 110 },
};

// Playable felt-puppet animals (cosmetic only, no gameplay difference).
export const CHARACTERS = {
  wolf:    { name: 'Wolf', desc: 'Long snout, scruffy cheeks, tries to look tough.' },
  moose:   { name: 'Moose', desc: 'Giant floppy antlers and a big bulb nose.' },
  deer:    { name: 'Deer', desc: 'Satellite-dish ears and freckles.' },
  rabbit:  { name: 'Rabbit', desc: 'Huge ears (one flops) and buck teeth.' },
  bear:    { name: 'Bear', desc: 'Tubby, round ears, honey muzzle.' },
  raccoon: { name: 'Raccoon', desc: 'Bandit mask and a striped tail.' },
  pig:     { name: 'Pig', desc: 'Big snout, corkscrew tail.' },
  fox:     { name: 'Fox', desc: 'Tall ears and an enormous bushy tail.' },
};

export const DEFAULT_LOADOUT = { main: 'pistol', sub: 'balloon', special: 'storm', char: 'rabbit' };

export function sanitizeLoadout(l) {
  l = l || {};
  return {
    main: MAINS[l.main] ? l.main : DEFAULT_LOADOUT.main,
    sub: SUBS[l.sub] ? l.sub : DEFAULT_LOADOUT.sub,
    special: SPECIALS[l.special] ? l.special : DEFAULT_LOADOUT.special,
    char: CHARACTERS[l.char] ? l.char : DEFAULT_LOADOUT.char,
  };
}

export function sanitizeName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16);
  return n || 'Imp' + Math.floor(Math.random() * 9000 + 1000);
}
