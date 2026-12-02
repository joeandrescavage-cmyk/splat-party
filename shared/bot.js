// Server-side bot AI. Bots fill empty slots and replace players who disconnect.
// They produce the same input object a human client would.
import { CELL, MAINS, SUBS, PLAYER } from './config.js';
import { lineBlocked, isSubmerged, paintUnder } from './sim.js';

const COARSE = 4; // cells per pathfinding node

function coarseGrid(match, team) {
  match._coarse ??= {};
  if (match._coarse[team]) return match._coarse[team];
  const w = match.world;
  const cw = Math.ceil(w.w / COARSE), ch = Math.ceil(w.h / COARSE);
  const pass = new Uint8Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      // A node is passable if all cells in its inner area are floor & not an enemy nest.
      let ok = true;
      for (let y = cy * COARSE; y < cy * COARSE + COARSE && ok; y++)
        for (let x = cx * COARSE; x < cx * COARSE + COARSE && ok; x++) {
          if (x >= w.w || y >= w.h) { ok = false; break; }
          const i = y * w.w + x;
          if (w.walls[i] || (w.nest[i] && w.nest[i] !== team + 1)) ok = false;
        }
      pass[cy * cw + cx] = ok ? 1 : 0;
    }
  }
  return (match._coarse[team] = { cw, ch, pass });
}

function bfsPath(grid, sx, sy, tx, ty) {
  const { cw, ch, pass } = grid;
  const start = sy * cw + sx, goal = ty * cw + tx;
  if (!pass[goal]) return null;
  const prev = new Int32Array(cw * ch).fill(-1);
  prev[start] = start;
  const q = [start];
  let head = 0;
  while (head < q.length) {
    const c = q[head++];
    if (c === goal) break;
    const x = c % cw, y = (c / cw) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
      const n = ny * cw + nx;
      if (!pass[n] || prev[n] !== -1) continue;
      if (dx && dy && (!pass[y * cw + nx] || !pass[ny * cw + x])) continue; // no corner cutting
      prev[n] = c; q.push(n);
    }
  }
  if (prev[goal] === -1) return null;
  const path = [];
  for (let c = goal; c !== start; c = prev[c]) path.push(c);
  path.reverse();
  return path.map(c => ({ x: ((c % cw) + 0.5) * COARSE * CELL, y: (((c / cw) | 0) + 0.5) * COARSE * CELL }));
}

export class BotBrain {
  constructor(p, match) {
    this.p = p; this.m = match;
    this.path = []; this.target = null;
    this.repath = 0; this.refilling = false;
    this.lastPos = { x: p.x, y: p.y }; this.stuckT = 0;
    // Moderate skill: noticeable aim wobble and a human-like reaction delay.
    this.aimErr = 0.24 + Math.random() * 0.12;
    this.reaction = 12 + Math.floor(Math.random() * 8); // ticks before reacting to a new enemy
    this.seenId = 0; this.seenT = 0;
    this.aggression = 0.2 + Math.random() * 0.4;
    this.fireDuty = 33;   // of every 45 ticks, how many it holds the trigger
    this.wander = Math.random() * Math.PI * 2;
  }

  /** Easier profile, used for an all-bot team playing against humans. */
  easier() {
    this.aimErr += 0.1;
    this.reaction += 5;
    this.aggression *= 0.7;
    this.fireDuty = 27;
  }

  nearestEnemy(range) {
    const p = this.p;
    let best = null, bd = range;
    for (const q of this.m.players) {
      if (!q.alive || q.team === p.team) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > bd) continue;
      if (isSubmerged(this.m.world, q) && d > 50) continue; // bots can't see hidden newts either
      if (lineBlocked(this.m.world, p.x, p.y, q.x, q.y)) continue;
      best = q; bd = d;
    }
    return best;
  }

  pickTarget(wantOwnPaint) {
    const p = this.p, w = this.m.world;
    let best = null, bs = -Infinity;
    for (let k = 0; k < 50; k++) {
      const x = 1 + Math.floor(Math.random() * (w.w - 2)), y = 1 + Math.floor(Math.random() * (w.h - 2));
      const i = y * w.w + x;
      if (w.walls[i] || (w.nest[i] && w.nest[i] !== p.team + 1)) continue;
      const cg = coarseGrid(this.m, p.team);                         // only targets the path finder can reach
      if (!cg.pass[Math.floor(y / COARSE) * cg.cw + Math.floor(x / COARSE)]) continue;
      const px = (x + 0.5) * CELL, py = (y + 0.5) * CELL;
      const d = Math.hypot(px - p.x, py - p.y);
      const v = w.paint[i];
      let s;
      if (wantOwnPaint) s = (v === p.team + 1 ? 5 : -5) - d / 60;
      else s = (v === p.team + 1 ? -2 : v === 0 ? 3 : 4) - d / 180 + Math.random();
      if (s > bs) { bs = s; best = { x: px, y: py }; }
    }
    this.target = best;
    this.planPath();
  }

  planPath() {
    if (!this.target) return;
    const p = this.p, g = coarseGrid(this.m, p.team);
    const sx = Math.floor(p.x / CELL / COARSE), sy = Math.floor(p.y / CELL / COARSE);
    const tx = Math.floor(this.target.x / CELL / COARSE), ty = Math.floor(this.target.y / CELL / COARSE);
    let path = bfsPath(g, sx, sy, tx, ty);
    // Standing somewhere the coarse grid calls blocked (tight corners, next to props): route from the
    // nearest open node instead of walking straight at the target into a wall.
    for (let r = 1; !path && r <= 3; r++) for (let dy = -r; dy <= r && !path; dy++) for (let dx = -r; dx <= r && !path; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = sx + dx, ny = sy + dy;
      if (nx < 0 || ny < 0 || nx >= g.cw || ny >= g.ch || !g.pass[ny * g.cw + nx]) continue;
      const rest = bfsPath(g, nx, ny, tx, ty);
      if (rest) path = [{ x: (nx + 0.5) * COARSE * CELL, y: (ny + 0.5) * COARSE * CELL }, ...rest];
    }
    this.path = path || [];
    this.path.push(this.target);
    this.repath = 45;
  }

  think() {
    const p = this.p, m = this.m;
    const inp = { mx: 0, my: 0, a: p.a, d: 120, f: false, n: false, sb: false, sp: false, seq: 0 };
    p.input = inp;
    if (!p.alive) { this.path = []; this.target = null; return; }
    // Rubber band: when a bot team is running away with it against real players, its bots take
    // breathers (stand still, don't shoot) for part of every three seconds. See Match.stepHandicap.
    if (this.handicap > 0 && (m.tick + p.id * 17) % 90 < this.handicap * 17) return;

    const g = MAINS[p.main];
    // Ink management.
    if (p.ink < 12) { this.refilling = true; this.pickTarget(true); }
    if (this.refilling && p.ink > 85) { this.refilling = false; this.pickTarget(false); }

    const spotted = this.nearestEnemy(g.kind === 'roller' ? 150 : g.range + 40);
    if (spotted && spotted.id === this.seenId) this.seenT++;
    else { this.seenId = spotted ? spotted.id : 0; this.seenT = 0; }
    const enemy = spotted && this.seenT >= this.reaction ? spotted : null;

    if (!this.target || --this.repath <= 0) this.pickTarget(this.refilling);

    // Go for the level item when it's up and reasonably close (not perfectly).
    if (m.item && !this.refilling && m.tick % 20 === p.id % 20) {
      const d = Math.hypot(m.item.x - p.x, m.item.y - p.y);
      if (d < 420 && Math.random() < 0.7) { this.target = { x: m.item.x, y: m.item.y }; this.planPath(); }
    }
    // Chase enemies sometimes.
    if (enemy && !this.refilling && this.aggression > 0.5 && m.tick % 30 === 0) {
      this.target = { x: enemy.x, y: enemy.y }; this.planPath();
    }

    // Follow path.
    while (this.path.length && Math.hypot(this.path[0].x - p.x, this.path[0].y - p.y) < 14) this.path.shift();
    let moveAng = null;
    if (this.path.length) {
      moveAng = Math.atan2(this.path[0].y - p.y, this.path[0].x - p.x);
    } else if (this.refilling && isSubmerged(m.world, p)) {
      // Swim around in our own paint while refilling.
      this.wander += (Math.random() - 0.5) * 0.6;
      moveAng = this.wander;
      if (m.tick % 20 === 0) this.pickTarget(true);
    } else {
      this.pickTarget(this.refilling);
    }
    if (moveAng !== null) { inp.mx = Math.cos(moveAng); inp.my = Math.sin(moveAng); }

    // Stuck detection.
    if (m.tick % 30 === 0) {
      if (Math.hypot(p.x - this.lastPos.x, p.y - this.lastPos.y) < 6) {
        this.stuckT++;
        this.target = null; this.path = [];
        this.wander = Math.random() * Math.PI * 2;
      } else this.stuckT = 0;
      this.lastPos = { x: p.x, y: p.y };
    }
    if (this.stuckT > 0 && moveAng === null) { inp.mx = Math.cos(this.wander); inp.my = Math.sin(this.wander); }
    // Still stuck: hop (clears crates, bollards and barrels) and slide sideways along whatever is in the way.
    if (this.stuckT >= 1) {
      if ((m.tick + p.id * 5) % 24 < 2) inp.j = true;
      if (this.stuckT >= 2 && moveAng !== null) { const side = (p.id % 2 ? 1 : -1) * Math.PI / 2; inp.mx = Math.cos(moveAng + side * 0.8); inp.my = Math.sin(moveAng + side * 0.8); }
    }

    if (this.refilling) {
      inp.n = paintUnder(m.world, p) === p.team + 1 || !enemy;
      return;
    }

    // Swim to travel fast over own paint when no enemy is around.
    // The choice sticks for a moment (about half a second) so bots don't pop in and out of the paint every tick.
    const ownUnder = paintUnder(m.world, p) === p.team + 1;
    if (this.swimHold > 0) this.swimHold--;
    if (this.surfHold > 0) this.surfHold--;
    let canSwim = !enemy && ownUnder && this.path.length > 3 && p.ink > 50;
    if (canSwim) {
      const nxt = this.path[1];
      canSwim = m.world.paint[Math.floor(nxt.y / CELL) * m.world.w + Math.floor(nxt.x / CELL)] === p.team + 1;
    }
    if (canSwim && (this.swimming || !this.surfHold)) {
      if (!this.swimming) { this.swimming = true; this.swimHold = 15; }
      inp.n = true; return;
    }
    if (this.swimming && !enemy && ownUnder && this.swimHold > 0) { inp.n = true; return; }
    if (this.swimming) { this.swimming = false; this.surfHold = 15; }

    if (enemy) {
      const lead = Math.random() < 0.5 ? 4 : 0;
      const ex = enemy.x + enemy.vx * lead, ey = enemy.y + enemy.vy * lead;
      inp.a = Math.atan2(ey - p.y, ex - p.x) + (Math.random() - 0.5) * (this.aimErr + (this.handicap || 0) * 0.12) * 2;
      inp.d = Math.hypot(ex - p.x, ey - p.y);
      inp.f = (m.tick + p.id * 7) % 45 < this.fireDuty;
      if (g.kind === 'roller') { inp.mx = Math.cos(inp.a); inp.my = Math.sin(inp.a); }
      if (p.ink > SUBS[p.sub].cost + 15 && Math.random() < 0.008) inp.sb = true;
    } else {
      // Paint the floor ahead while walking.
      const ang = moveAng ?? p.a;
      inp.a = ang + Math.sin(m.tick * 0.15 + p.id) * 0.5;
      inp.d = g.kind === 'lob' ? 90 + Math.random() * 60 : 120;
      inp.f = true;
      if (p.ink > SUBS[p.sub].cost + 25 && Math.random() < 0.004) inp.sb = true;
    }
    if (p.charge >= PLAYER.specialCells && ((enemy && Math.random() < 0.15) || Math.random() < 0.004)) inp.sp = true;
    if ((m.item && Math.random() < 0.03) || (enemy && p.hp < 50 && Math.random() < 0.05)) inp.ds = true;
  }
}
