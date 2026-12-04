// Movement & water helpers shared by the authoritative server and the
// client's local prediction, so both compute identical movement.
// Movement states (p.form): 0 = on foot, 1 = sprinting, 2 = Sugar Rush.
import { CELL, PLAYER, MAINS, ABILITY } from './config.js';
import { NEST_RADIUS } from './stages.js';

/** Build the nest ownership grid: 0 = none, 1 = team 0 nest, 2 = team 1 nest. */
export function buildNestGrid(w, h, nests) {
  const g = new Uint8Array(w * h);
  nests.forEach((n, t) => {
    for (let y = n.y - NEST_RADIUS; y <= n.y + NEST_RADIUS; y++)
      for (let x = n.x - NEST_RADIUS; x <= n.x + NEST_RADIUS; x++)
        if (x >= 0 && y >= 0 && x < w && y < h && (x - n.x) ** 2 + (y - n.y) ** 2 <= NEST_RADIUS * NEST_RADIUS)
          g[y * w + x] = t + 1;
  });
  return g;
}

export function cellIndex(world, px, py) {
  const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL);
  if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return -1;
  return cy * world.w + cx;
}

export function paintUnder(world, p) {
  const i = cellIndex(world, p.x, p.y);
  return i < 0 ? 0 : world.paint[i];
}

/**
 * Spread for a player's shot, from the input's sequence number: the same on server and client, so
 * your own dart can be drawn the moment you fire and still match the server's. 0..1.
 */
export function shotRoll(seq) {
  let t = Math.imul((seq | 0) ^ 0x5bd1e995, 0x2c1b3c6d); t ^= t >>> 15; t = Math.imul(t, 0x297a2d39); t ^= t >>> 13;
  return (t >>> 0) / 4294967296;
}

export const JUMP = { vel: 0.62, gravity: 0.055, fallMul: 1.35, step: 0.7 };   // fallMul: fall a bit faster than you rise
// Bounce pads throw you high enough to reach a deck or a bridge, and forward the way you're heading.
export const PAD = { vz: 1.08, push: 3.4, cd: 20 };
export const STRIP_MUL = 1.5;      // slick water strips: everyone runs (and slides) faster along them

/** Height of the surface at a cell (0 = floor). */
export function groundAt(world, i) { return world.walls[i] ? (world.heights ? world.heights[i] : 99) : 0; }
/**
 * What you'd be standing on at a cell, given how high you are: a bridge deck if you are at or
 * above it, otherwise whatever is underneath (the floor, or the top of a solid thing).
 */
export function standAt(world, i, z, form = 0) {
  const g = groundAt(world, i), u = world.upper ? world.upper[i] : 0;
  return u > g && g < 90 && (z || 0) >= u - 0.7 ? u : g;
}

function blockedCell(world, p, i) {
  if (world.walls[i]) {
    const top = world.heights ? world.heights[i] : 99;
    if (top >= 90) return true;                                      // outer walls
    // You can only move onto a surface you're already level with
    // (walking on top of things, or landing on them from a jump).
    return top > (p.z || 0) + JUMP.step;
  }
  if (world.openNests) return false;                                // free-for-all and zombies: no home bases
  const n = world.nest[i];
  return n !== 0 && n !== p.team + 1; // enemy nests are sealed off
}

export function collides(world, p, x, y) {
  const r = PLAYER.radius;
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
  const y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return true;
      const i = cy * world.w + cx;
      if (!blockedCell(world, p, i)) continue;
      const nx = Math.max(cx * CELL, Math.min(x, cx * CELL + CELL));
      const ny = Math.max(cy * CELL, Math.min(y, cy * CELL + CELL));
      if ((nx - x) ** 2 + (ny - y) ** 2 < r * r) return true;
    }
  }
  return false;
}

/** Nobody hides under the water any more (kept for older callers). */
export function isSubmerged() { return false; }

export function moveSpeed(world, p, firing) {
  const slide = p.dashT > 0 ? 1 + (PLAYER.slideMul - 1) * Math.min(1, p.dashT / 5) : 1;   // Sugar Rush: full speed, easing out at the end
  return baseSpeed(world, p, firing) * (p.speedMul || 1) * (p.slowed ? 0.45 : 1) * slide;
}

/**
 * Sprint and Sugar Rush (shared by server & prediction). Hold Sprint while moving to run
 * faster (no shooting while you sprint). Press Rush while moving for a quick burst of speed:
 * a few fast strides, then back to normal. Sets p.form: 0 on foot, 1 sprint, 2 rush.
 */
export function stepMoveState(world, p, inp) {
  const ml = Math.hypot(inp.mx || 0, inp.my || 0), moving = ml > 0.2;
  if (inp.ds && !p.prevDs && (p.dashCd || 0) <= 0 && !(p.frog > 0) && moving) {
    p.dashT = PLAYER.slideTicks;
    p.dashCd = Math.round(PLAYER.slideCooldown * (ABILITY.dashCdMul[p.char] || 1));
    p.slx = inp.mx / ml; p.sly = inp.my / ml; p.slideHalf = 0;
  }
  p.prevDs = !!inp.ds;
  if (p.dashT > 0) p.dashT--;
  if (p.dashCd > 0) p.dashCd--;
  p.form = p.dashT > 0 ? 2 : inp.n && moving && !inp.f && !(p.frog > 0) ? 1 : 0;
}
export const stepDash = (p, inp, world) => stepMoveState(world, p, inp);

function baseSpeed(world, p, firing) {
  if (p.frog > 0) return 3.6;
  let s = PLAYER.impSpeed * (ABILITY.swimMul[p.char] || 1) * (p.perkFx?.swimMul || 1);
  if (p.form === 1) s *= PLAYER.sprintMul;
  if (world.strip) { const i = cellIndex(world, p.x, p.y); if (i >= 0 && world.strip[i]) s *= STRIP_MUL; }
  if (firing && p.form !== 2) s *= MAINS[p.main]?.moveMul ?? 1;
  return s;
}

/** Advance one tick of movement for player p given input {mx,my,f}. */
export function stepMovement(world, p, input) {
  stepHorizontal(world, p, input);
  stepVertical(world, p, input);
}

function stepHorizontal(world, p, input) {
  let mx = input.mx || 0, my = input.my || 0;
  const len = Math.hypot(mx, my);
  // Pushes that aren't from your stick: a bounce-pad launch.
  const ci0 = cellIndex(world, p.x, p.y);
  let ex = p.kx || 0, ey = p.ky || 0;
  if (ex || ey) {
    const air = ci0 >= 0 && (p.z || 0) > standAt(world, ci0, p.z, p.form) + 0.05;
    const k = air ? 0.965 : 0.7; p.kx = ex * k; p.ky = ey * k;
    if (Math.abs(p.kx) + Math.abs(p.ky) < 0.05) { p.kx = 0; p.ky = 0; }
  }
  // Sugar Rush: you keep going the way you started, but can still steer a fair bit (it's running, not gliding).
  if (p.dashT > 0 && p.slx !== undefined) {
    const k = len > 0.01 ? 0.45 : 0;
    mx = p.slx * (1 - k) + (len > 0.01 ? mx / len : 0) * k; my = p.sly * (1 - k) + (len > 0.01 ? my / len : 0) * k;
  } else if (len < 0.01) {
    // Let go of the stick: brake quickly instead of stopping dead.
    // (mvx/mvy is the eased walking velocity; vx/vy is how far you actually moved this step.)
    // Stops are quicker than starts (about 0.07 s vs 0.16 s): planted, not icy.
    p.mvx = (p.mvx || 0) * 0.32; p.mvy = (p.mvy || 0) * 0.32;
    if (Math.abs(p.mvx) + Math.abs(p.mvy) < 0.15) { p.mvx = 0; p.mvy = 0; }
    p.vx = p.mvx; p.vy = p.mvy;
    if (p.mvx || p.mvy || ex || ey) slide(world, p, p.mvx + ex, p.mvy + ey);
    return;
  }
  const l2 = Math.hypot(mx, my); if (l2 > 1) { mx /= l2; my /= l2; }
  const speed = moveSpeed(world, p, input.f && p.form !== 1);
  const dx = mx * speed, dy = my * speed;
  // Ease into speed and turns (about a sixth of a second), so motion reads as weight, not twitch.
  // A Sugar Rush is a burst, so it applies at once.
  // Round 14 numbers: running the way you face picks up a touch quicker than strafing or
  // back-pedalling; a sprint winds up and winds down instead of switching on (same top speeds).
  let ox = p.mvx || 0, oy = p.mvy || 0;
  const fwd = typeof input.a === 'number' ? Math.abs(mx * Math.cos(input.a) + my * Math.sin(input.a)) / (l2 > 1 ? 1 : l2 || 1) : 1;
  const carried = Math.hypot(ox, oy);
  const acc = p.dashT > 0 ? 1 : p.form === 1 ? 0.28 : carried > speed * 1.08 ? 0.3 : 0.34 + 0.08 * fwd;
  // Starting from (nearly) still: step off at 60% pace, then ease the rest of the way.
  if (Math.hypot(ox, oy) < speed * 0.6) { ox = dx * 0.6; oy = dy * 0.6; }
  if (acc < 1) {
    // Split what you're carrying into "along where you want to go" and "sideways to it". Sideways
    // drift dies off fast (strafes and turns bite instead of floating), and anything carrying you
    // backwards is braked hard, so turning round never feels like sliding through.
    const ux = dx / (speed || 1), uy = dy / (speed || 1);
    let along = ox * ux + oy * uy;
    const sx = ox - along * ux, sy = oy - along * uy;
    if (along < 0) along *= 0.2;                                   // reversing: harder than the stop brake
    // Sideways speed kept per tick. With the trigger down you're planted: drift from the run you
    // were on dies at once, so the first darts go where the crosshair is, not where you were sliding.
    const side = input.f && p.form !== 1 ? 0.25 : 0.45;
    ox = along * ux + sx * side; oy = along * uy + sy * side;
  }
  p.mvx = ox + (dx - ox) * acc; p.mvy = oy + (dy - oy) * acc;
  p.vx = p.mvx; p.vy = p.mvy;
  slide(world, p, p.mvx + ex, p.mvy + ey);
}

/** Move by (dx, dy), stopping at walls, in small steps. */
function slide(world, p, dx, dy) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
  dx /= steps; dy /= steps;
  for (let s = 0; s < steps; s++) {
    if (!collides(world, p, p.x + dx, p.y)) p.x += dx;
    if (!collides(world, p, p.x, p.y + dy)) p.y += dy;
  }
}

/**
 * Vertical movement: jumping, gravity, landing on tops, climbing painted walls.
 * Called once per input after horizontal movement (server and prediction).
 */
export function stepVertical(world, p, inp) {
  const i = cellIndex(world, p.x, p.y);
  const ground = i < 0 ? 0 : standAt(world, i, p.z, p.form);
  const grounded = (p.z || 0) <= ground + 0.01 && (p.vz || 0) <= 0;
  if (inp.j && !p.prevJ && grounded && !(p.frog > 0)) p.vz = JUMP.vel;   // you can hop out of a swim too
  p.prevJ = !!inp.j;
  p.jHold = inp.j ? (p.jHold || 0) + 1 : 0;
  // Bounce pads: step on one at floor level and you're launched up and forward.
  if (p.padCd > 0) p.padCd--;
  else if (world.pads && grounded && (p.z || 0) < 0.3 && !(p.frog > 0)) {
    for (const pad of world.pads) {
      if (Math.hypot(p.x - pad.x, p.y - pad.y) > pad.r) continue;
      const ml = Math.hypot(inp.mx || 0, inp.my || 0);
      const dx = ml > 0.1 ? inp.mx / ml : Math.cos(inp.a ?? p.a ?? 0), dy = ml > 0.1 ? inp.my / ml : Math.sin(inp.a ?? p.a ?? 0);
      p.vz = PAD.vz; p.kx = dx * PAD.push; p.ky = dy * PAD.push; p.padCd = PAD.cd; p.padHit = pad.id;
      break;
    }
  }
  // Climbing: keep holding Jump while pushing into a wall and you clamber up it, then step onto
  // the top. (A quick tap is just a jump.)
  p.climb = 0;
  const ml = Math.hypot(inp.mx || 0, inp.my || 0);
  if (p.jHold > 5 && ml > 0.3 && !(p.frog > 0) && !(p.dashT > 0)) {
    // Feel ahead (straight on and to both sides) for the wall you're pushing against.
    const ux = inp.mx / ml, uy = inp.my / ml, r = PLAYER.radius + 6;
    let top = -1;
    for (const side of [0, -0.75, 0.75]) {
      const ai = cellIndex(world, p.x + ux * r - uy * side * PLAYER.radius, p.y + uy * r + ux * side * PLAYER.radius);
      if (ai < 0) { top = 99; break; }
      if (world.walls[ai]) top = Math.max(top, groundAt(world, ai));
    }
    if (top > 0 && top < 90 && top > (p.z || 0) + 0.01 && top > JUMP.step) {
      p.z = Math.min(top, (p.z || 0) + PLAYER.climbRate);
      p.vz = 0; p.climb = 1;
      return;
    }
  }
  // Fall a little faster than you rise: the same jump height, a snappier landing.
  p.vz = (p.vz || 0) - JUMP.gravity * ((p.vz || 0) < 0 ? JUMP.fallMul : 1);
  p.z = (p.z || 0) + p.vz;
  const g = ground >= 90 ? 0 : ground;
  if (p.z <= g) { p.z = g; p.vz = 0; }
}

/** If an imp ended up inside a wall (e.g. left newt form mid-climb), drop it to the nearest floor. */
export function ejectFromWalls(world, p) {
  if (!collides(world, p, p.x, p.y)) return;
  for (let r = 2; r < 200; r += 2) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const x = p.x + Math.cos(ang) * r, y = p.y + Math.sin(ang) * r;
      if (!collides(world, p, x, y)) { p.x = x; p.y = y; return; }
    }
  }
}

/** Can someone at height h0 see (and hit) someone at height h1? Same rule as a dart flying between
 *  them: the line's height goes straight from one to the other, and only something taller than the
 *  line at that point gets in the way. So you can see over a crate, and onto a deck from below. */
export function sightBlocked(world, x0, y0, h0, x1, y1, h1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(d / (CELL / 2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = cellIndex(world, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (c < 0) return true;
    if (world.walls[c] && (world.heights ? world.heights[c] : 99) > h0 + (h1 - h0) * t) return true;
  }
  return false;
}

/** Does the straight line between two points cross a wall? */
export function lineBlocked(world, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(d / (CELL / 2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = cellIndex(world, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (c < 0 || world.walls[c]) return true;
  }
  return false;
}

/**
 * The one input contract shared by people (client -> Match.setInput), bots and prediction:
 *   mx, my  move direction (-1..1)        a   aim yaw (radians)     pt  aim pitch (radians, null = auto)
 *   d       throw distance (px)           f   fire                   n   sprint
 *   ds      rush                          j   jump                   sb  secondary   sp  special
 *   seq     input sequence number
 * blankInput() gives every key a safe default, so nothing reads `undefined`.
 */
export const blankInput = (a = 0) => ({ mx: 0, my: 0, a, pt: null, d: 120, f: false, n: false, ds: false, j: false, sb: false, sp: false, seq: 0 });

// ---------------------------------------------------------------- trigger & reload
/**
 * One input's worth of trigger and reload, run in input order by the server (shared/match.js) and
 * by the shooter's own screen (public/js/game3d.js predictFire), so both agree on every dart and
 * every reload even when inputs arrive in a bunch.
 *   s: { ink, reload, reloadT, lastShot, cooldown }  (the player on the server; a copy on the client)
 *   mv: the input ({ f, r })
 *   o: { g: the main's gear, inkMax, now: input clock (seq; ticks for bots), rate: reload speed this
 *        input (ammo crate x2, final minute x1.2), station: standing at an ammo crate, form,
 *        free: giant / frog / unlimited-ammo buff (no mag), next: cost of the next shot,
 *        fire(): try to fire (spends ink, sets cooldown) and return true if it did }
 * Order: (1) cooldown and reload tick down, (2) the trigger tries to fire, (3) a reload starts if
 * R was pressed, the mag can't pay for the next dart, or it's been idle a while.
 * Returns 1 when a reload started, 2 when one finished, else 0.
 */
// Ammo is a float (each dart is 1/mag of the mag), so 6 x (100/6) can come out a hair under 100.
// Every "can I afford this dart?" check uses the same slack, so the server, the reload rule and the
// shooter's screen never disagree about the last dart.
export const INK_EPS = 1e-6;

export function stepTrigger(s, mv, o) {
  if (s.cooldown > 0) s.cooldown--;
  let ev = 0;
  if (o.free) { s.reload = 0; }
  else if (s.reload > 0) {
    s.reload -= o.rate;
    if (s.reload <= 1e-9) { s.reload = 0; s.ink = o.inkMax; ev = 2; }
  }
  if (mv.f && o.form !== 1) {
    s.lastShot = o.now;
    if (o.free || !(s.reload > 0)) o.fire();
  }
  if (!o.free && !(s.reload > 0) && s.ink < o.inkMax - INK_EPS) {
    const idle = o.now - (s.lastShot ?? -1e9);
    if (mv.r || (o.station && idle > 10) || s.ink < o.next - INK_EPS || idle > PLAYER.reloadIdle) {
      s.reload = s.reloadT = o.g.reload || 45;
      ev = 1;
    }
  }
  return ev;
}
