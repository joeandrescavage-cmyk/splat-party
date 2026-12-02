// Movement & paint helpers shared by the authoritative server and the
// client's local prediction, so both compute identical movement.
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

export const JUMP = { vel: 0.62, gravity: 0.055, step: 0.7 };
// Bounce pads throw you high enough to reach a deck or a bridge, and forward the way you're heading.
export const PAD = { vz: 1.08, push: 3.4, cd: 20 };
export const STRIP_MUL = 1.55;     // swimming on a speed strip
export const BELT = 1.15;          // conveyor push, pixels per tick (walking is 2.9)

/** Height of the surface at a cell (0 = floor). */
export function groundAt(world, i) { return world.walls[i] ? (world.heights ? world.heights[i] : 99) : 0; }
/**
 * What you'd be standing on at a cell, given how high you are: a bridge deck if you are at or
 * above it, otherwise whatever is underneath (the floor, or the top of a solid thing).
 */
export function standAt(world, i, z, form = 0) {
  const g = groundAt(world, i), u = world.upper ? world.upper[i] : 0;
  if (form === 1 && world.grate && world.grate[i]) return g;       // swimmers slip through a grate
  return u > g && g < 90 && (z || 0) >= u - 0.7 ? u : g;
}

function blockedCell(world, p, i) {
  if (world.walls[i]) {
    const top = world.heights ? world.heights[i] : 99;
    if (top >= 90) return true;                                      // outer walls
    // Swim form suction-climbs walls coated in your team's paint.
    if (p.form === 1 && world.paint[i] === p.team + 1) return false;
    // Otherwise you can only move onto a surface you're already level with
    // (walking on top of things, or landing on them from a jump).
    return top > (p.z || 0) + JUMP.step;
  }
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

/** Is the player a submerged newt (hidden, fast, refilling)? */
export function isSubmerged(world, p) {
  return p.form === 1 && paintUnder(world, p) === p.team + 1;
}

export function moveSpeed(world, p, firing) {
  return baseSpeed(world, p, firing) * (p.speedMul || 1) * (p.slowed ? 0.45 : 1) * (p.dashT > 0 ? PLAYER.dashMul : 1);
}

/** Dash: press to get a 1-second speed burst, then a cooldown. Shared by server & prediction. */
export function stepDash(p, inp) {
  if (inp.ds && !p.prevDs && (p.dashCd || 0) <= 0 && p.frog <= 0) {
    p.dashT = PLAYER.dashTicks; p.dashCd = Math.round(PLAYER.dashCooldown * (ABILITY.dashCdMul[p.char] || 1));
  }
  p.prevDs = !!inp.ds;
  if (p.dashT > 0) p.dashT--;
  if (p.dashCd > 0) p.dashCd--;
}

function baseSpeed(world, p, firing) {
  const under = paintUnder(world, p);
  const own = under === p.team + 1, enemy = under !== 0 && !own;
  if (p.frog > 0) return 3.6;
  if (p.form === 1 && world.strip) { const i = cellIndex(world, p.x, p.y); if (i >= 0 && world.strip[i]) return PLAYER.newtSwim * (ABILITY.swimMul[p.char] || 1) * (p.perkFx?.swimMul || 1) * STRIP_MUL; }
  if (p.form === 1) {
    if (own) return PLAYER.newtSwim * (ABILITY.swimMul[p.char] || 1) * (p.perkFx?.swimMul || 1);
    return enemy ? (ABILITY.enemyPaintSpeed[p.char] ?? PLAYER.enemyPaintNewt) : PLAYER.newtDry;
  }
  let s = enemy ? (ABILITY.enemyPaintSpeed[p.char] ?? PLAYER.enemyPaintImp) : PLAYER.impSpeed;
  if (firing) s *= MAINS[p.main]?.moveMul ?? 1;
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
  // Pushes that aren't from your stick: a bounce-pad launch, and conveyor belts underfoot.
  const ci0 = cellIndex(world, p.x, p.y);
  let ex = p.kx || 0, ey = p.ky || 0;
  if (ex || ey) {
    const air = ci0 >= 0 && (p.z || 0) > standAt(world, ci0, p.z, p.form) + 0.05;
    const k = air ? 0.965 : 0.7; p.kx = ex * k; p.ky = ey * k;
    if (Math.abs(p.kx) + Math.abs(p.ky) < 0.05) { p.kx = 0; p.ky = 0; }
  }
  if (world.belt && ci0 >= 0 && world.belt[ci0] && (p.z || 0) < 0.35) { const c = world.belt[ci0]; ex += c === 1 ? BELT : c === 2 ? -BELT : 0; ey += c === 3 ? BELT : c === 4 ? -BELT : 0; }
  if (len < 0.01) {
    p.vx = 0; p.vy = 0;
    if (ex || ey) slide(world, p, ex, ey);
    return;
  }
  if (len > 1) { mx /= len; my /= len; }
  let speed = moveSpeed(world, p, input.f && p.form === 0);
  // Swimming up a painted wall: you rise along its face first, then carry on over the top
  // (otherwise a fast swimmer shoots straight across anything narrow and falls off the far side).
  if (p.form === 1) {
    const ci = cellIndex(world, p.x, p.y);
    if (ci >= 0 && world.walls[ci] && world.paint[ci] === p.team + 1 && (p.z || 0) < groundAt(world, ci) - 0.01 && groundAt(world, ci) < 90) speed *= 0.2;
  }
  let dx = mx * speed, dy = my * speed;
  p.vx = dx; p.vy = dy;
  slide(world, p, dx + ex, dy + ey);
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
  // Swimming up a painted wall: ride up to its top.
  if (p.form === 1 && i >= 0 && world.walls[i] && world.paint[i] === p.team + 1 && ground < 90) {
    p.z = Math.min(ground, (p.z || 0) + 0.6);
    p.vz = 0;
    return;
  }
  p.vz = (p.vz || 0) - JUMP.gravity;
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
