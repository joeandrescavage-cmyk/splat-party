// Server-side bot AI. Bots fill empty slots and replace players who disconnect.
// They produce the same input object a human client would.
import { CELL, MAINS, SUBS, PLAYER } from './config.js';
import { lineBlocked, blankInput } from './sim.js';

const COARSE = 4; // cells per pathfinding node

function coarseGrid(match, team) {
  if (match.world.openNests) team = 'open';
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
          if (w.walls[i] || (team !== 'open' && w.nest[i] && w.nest[i] !== team + 1)) ok = false;
        }
      pass[cy * cw + cx] = ok ? 1 : 0;
    }
  }
  return (match._coarse[team] = { cw, ch, pass });
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
function bfsPath(grid, sx, sy, tx, ty, dirs = DIRS) {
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
    for (const [dx, dy] of dirs) {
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
    // Each bot has a favourite lane across the map and its own way of breaking ties between equally
    // short routes, so a lobby fans out over side aisles instead of marching single file down the middle.
    this.lane = 0.12 + Math.random() * 0.76;
    this.dirs = DIRS.slice().sort(() => Math.random() - 0.5);
    this.fleeT = 0;
    this.nerve = Math.random();          // Swamp Things: how well this bot keeps its head (some just panic)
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
      if (!q.alive || q.squad === p.squad) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > bd) continue;
      if (lineBlocked(this.m.world, p.x, p.y, q.x, q.y)) continue;
      best = q; bd = d;
    }
    return best;
  }

  /** Somewhere to go: the nearest ammo crate when the mag is low, otherwise go hunting. */
  pickTarget(refill) {
    const p = this.p, w = this.m.world, m = this.m;
    if (refill && m.stations?.length) {
      let st = null, sd = Infinity;
      for (const s of m.stations) { if (s.t >= 0 && s.t !== p.team) continue; const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < sd) { sd = d; st = s; } }
      if (st) { this.target = { x: st.x, y: st.y }; this.planPath(); return; }
    }
    // Hill Yeah: most of the time, get in (or near) the circle.
    if (m.hill && Math.random() < 0.72) {
      const an = Math.random() * Math.PI * 2, d = Math.random() * m.hill.r * 0.8;
      this.target = { x: m.hill.x + Math.cos(an) * d, y: m.hill.y + Math.sin(an) * d };
      if (this.passable(this.target)) { this.planPath(); return; }
    }
    // The anchor holds our half instead of roaming.
    if (this.isAnchor() && Math.random() < 0.85) {
      const t = this.guardSpot();
      if (t) { this.target = t; this.planPath(); return; }
    }
    // Hunting: nobody in sight, so go find someone (roughly where they are, flanking by lane),
    // or roam this bot's own lane through the middle of the map.
    const foes = m.players.filter(q => q.alive && q.squad !== p.squad);
    if (foes.length && Math.random() < 0.72) {
      const q = foes[Math.floor(Math.random() * foes.length)];
      // Flank: offset sideways from the line between us, by this bot's favourite lane.
      const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len; // perpendicular to approach line
      const lat = (this.lane - 0.5) * 180;
      this.target = {
        x: q.x + nx * lat + (Math.random() - 0.5) * 90,
        y: q.y + ny * lat + (Math.random() - 0.5) * 90,
      };
      if (this.passable(this.target)) { this.planPath(); return; }
    }
    let best = null, bs = -Infinity;
    for (let k = 0; k < 50; k++) {
      const x = 1 + Math.floor(Math.random() * (w.w - 2)), y = 1 + Math.floor(Math.random() * (w.h - 2));
      const i = y * w.w + x;
      if (w.walls[i] || (!w.openNests && w.nest[i] && w.nest[i] !== p.team + 1)) continue;
      const cg = coarseGrid(this.m, p.team);                         // only targets the path finder can reach
      if (!cg.pass[Math.floor(y / COARSE) * cg.cw + Math.floor(x / COARSE)]) continue;
      const px = (x + 0.5) * CELL, py = (y + 0.5) * CELL;
      const d = Math.hypot(px - p.x, py - p.y);
      // Lean toward the middle (where the fights are) but stick to this bot's own lane, so the team
      // spreads across the flanks instead of funnelling down one central corridor.
      const s = -Math.abs(x - w.w / 2) / w.w * 1.2 - Math.abs(y / w.h - this.lane) * 4.5 - d / 400 + Math.random() * 2;
      if (s > bs) { bs = s; best = { x: px, y: py }; }
    }
    this.target = best;
    this.planPath();
  }

  /**
   * Team modes (Crew Clash, Duck Heist): one bot per side hangs back and holds the home half, so a
   * rush doesn't walk straight into an empty base. It's the lowest-numbered bot still on the team,
   * and only when the team has at least three players. It still fights anything that comes close.
   */
  isAnchor() {
    const p = this.p, m = this.m;
    if (!(m.rules === 'tdm' || m.rules === 'confirm') || !m.nests?.[p.team]) return false;
    const mates = m.players.filter(q => q.team === p.team);
    if (mates.length < 3) return false;
    const bot = mates.filter(q => q.bot).sort((a, b) => a.id - b.id)[0];
    return bot === p;
  }

  /** A spot on our own side, a third of the way from home toward the middle, spread a little. */
  guardSpot() {
    const p = this.p, m = this.m, w = m.world, n = m.nests[p.team];
    const hx = (n.x + 0.5) * CELL, hy = (n.y + 0.5) * CELL, cx = w.w * CELL / 2, cy = w.h * CELL / 2;
    for (let k = 0; k < 8; k++) {
      const f = 0.3 + Math.random() * 0.15, j = 70;
      const t = { x: hx + (cx - hx) * f + (Math.random() - 0.5) * j * 2, y: hy + (cy - hy) * f + (Math.random() - 0.5) * j * 2 };
      if (this.passable(t)) return t;
    }
    return null;
  }

  passable(t) {
    const g = coarseGrid(this.m, this.p.team), cx = Math.floor(t.x / CELL / COARSE), cy = Math.floor(t.y / CELL / COARSE);
    return cx >= 0 && cy >= 0 && cx < g.cw && cy < g.ch && !!g.pass[cy * g.cw + cx];
  }

  planPath() {
    if (!this.target) return;
    const p = this.p, g = coarseGrid(this.m, p.team);
    const sx = Math.floor(p.x / CELL / COARSE), sy = Math.floor(p.y / CELL / COARSE);
    const tx = Math.floor(this.target.x / CELL / COARSE), ty = Math.floor(this.target.y / CELL / COARSE);
    let path = bfsPath(g, sx, sy, tx, ty, this.dirs);
    // Standing somewhere the coarse grid calls blocked (tight corners, next to props): route from the
    // nearest open node instead of walking straight at the target into a wall.
    for (let r = 1; !path && r <= 3; r++) for (let dy = -r; dy <= r && !path; dy++) for (let dx = -r; dx <= r && !path; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = sx + dx, ny = sy + dy;
      if (nx < 0 || ny < 0 || nx >= g.cw || ny >= g.ch || !g.pass[ny * g.cw + nx]) continue;
      const rest = bfsPath(g, nx, ny, tx, ty, this.dirs);
      if (rest) path = [{ x: (nx + 0.5) * COARSE * CELL, y: (ny + 0.5) * COARSE * CELL }, ...rest];
    }
    this.path = path || [];
    this.path.push(this.target);
    this.repath = 45;
  }

  think() {
    const p = this.p, m = this.m;
    const inp = blankInput(p.a);
    p.input = inp;
    if (!p.alive) { this.path = []; this.target = null; return; }
    // Rubber band: when a bot team is running away with it against real players, its bots take
    // breathers (stand still, don't shoot) for part of every three seconds. See Match.stepHandicap.
    if (this.handicap > 0 && (m.tick + p.id * 17) % 90 < this.handicap * 17) return;

    const g = MAINS[p.main];
    // Darts: head for an ammo crate when the mag runs low.
    if (p.ink < 12 && !this.refilling) { this.refilling = true; this.pickTarget(true); }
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
    // Quack Attack: grab nearby ducks (opponents' to score, your own team's to deny).
    if (m.ducks?.length && !this.refilling && m.tick % 15 === p.id % 15) {
      let duck = null, dd = 360;
      for (const d of m.ducks) { const k = Math.hypot(d.x - p.x, d.y - p.y) * (d.t === p.team ? 1.4 : 1); if (k < dd) { dd = k; duck = d; } }
      if (duck && Math.random() < 0.8) { this.target = { x: duck.x, y: duck.y }; this.planPath(); }
    }
    // Zombies always chase; survivors keep moving.
    if (p.zombie && enemy && m.tick % 20 === 0) { this.target = { x: enemy.x, y: enemy.y }; this.planPath(); }
    // Chase enemies (the braver bots more often).
    if (enemy && !this.refilling && this.aggression > 0.35 && m.tick % 30 === 0 && !(this.isAnchor() && Math.hypot(enemy.x - p.x, enemy.y - p.y) > 160)) {
      this.target = { x: enemy.x, y: enemy.y }; this.planPath();
    }

    // Follow path.
    while (this.path.length && Math.hypot(this.path[0].x - p.x, this.path[0].y - p.y) < 14) this.path.shift();
    let moveAng = null;
    if (this.path.length) {
      moveAng = Math.atan2(this.path[0].y - p.y, this.path[0].x - p.x);
    } else if (this.refilling && m.stationAt?.(p)) {
      moveAng = null;                                  // stand at the ammo crate until reloaded
    } else {
      this.pickTarget(this.refilling);
    }
    if (moveAng !== null) { inp.mx = Math.cos(moveAng); inp.my = Math.sin(moveAng); }
    // Personal space: steer away from anyone right on top of us (breaks up conga lines and clumps).
    if (moveAng !== null) {
      let ax = 0, ay = 0;
      for (const q of m.players) {
        if (q === p || !q.alive) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 34) { const k = (34 - d) / 34; ax += dx / d * k; ay += dy / d * k; }
      }
      if (ax || ay) { inp.mx += ax * 0.9; inp.my += ay * 0.9; const l = Math.hypot(inp.mx, inp.my); inp.mx /= l; inp.my /= l; }
    }
    // Swamp Things: a dry bot with a swampy player closing in runs for it, then kites (backs off
    // while spraying) once it has some room.
    if (m.rules === 'infected' && !p.zombie) {
      let z = null, zd = 115 + this.nerve * 65;
      for (const q of m.players) {
        if (!q.alive || !q.zombie) continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < zd && !lineBlocked(m.world, p.x, p.y, q.x, q.y)) { zd = d; z = q; }
      }
      this.fleeT = z ? this.fleeT + 1 : 0;
      if (z && this.fleeT >= Math.max(4, Math.floor(this.reaction * 0.5))) {
        const away = Math.atan2(p.y - z.y, p.x - z.x);
        const jig = Math.sin((m.tick + p.id * 13) / 14) * 0.65;
        let fa = away + jig;
        if (lineBlocked(m.world, p.x, p.y, p.x + Math.cos(fa) * 44, p.y + Math.sin(fa) * 44)) {
          fa = away + (p.id % 2 ? 1.35 : -1.35);
        }
        inp.mx = Math.cos(fa);
        inp.my = Math.sin(fa);
        // Re-plan a getaway route now and then so it doesn't run itself into a corner.
        if (m.tick % 45 === p.id % 45) { this.target = { x: p.x + Math.cos(away) * 260, y: p.y + Math.sin(away) * 260 }; if (this.passable(this.target)) this.planPath(); else this.target = null; }
        inp.n = zd < 130; // sprint to create separation
        if (zd < 75 && Math.random() < 0.08) inp.ds = true; // Sugar Rush away when pressured close

        if (this.nerve < 0.5 || zd < 80) {
          inp.a = fa;
          return;
        }
        if (!lineBlocked(m.world, p.x, p.y, z.x, z.y)) {
          // Kite: keep moving away/laterally while aiming back to slow/push the zombie
          inp.a = Math.atan2(z.y - p.y, z.x - p.x) + (Math.random() - 0.5) * this.aimErr * 1.8;
          inp.d = zd;
          inp.f = p.ink > 3 && (m.tick + p.id * 7) % 45 < this.fireDuty;
          return;
        }
      }
    }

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

    // Sprint between fights (and away from them when out of darts).
    if (this.refilling) { inp.n = this.path.length > 1; return; }
    if (!enemy && this.path.length > 2) { inp.n = true; return; }

    if (enemy) {
      const lead = Math.random() < 0.5 ? 4 : 0;
      const ex = enemy.x + enemy.vx * lead, ey = enemy.y + enemy.vy * lead;
      inp.a = Math.atan2(ey - p.y, ex - p.x) + (Math.random() - 0.5) * (this.aimErr + (this.handicap || 0) * 0.12) * 2;
      inp.d = Math.hypot(ex - p.x, ey - p.y);
      inp.f = (m.tick + p.id * 7) % 45 < this.fireDuty;
      if (g.kind === 'roller') { inp.mx = Math.cos(inp.a); inp.my = Math.sin(inp.a); }
      if (p.ink > SUBS[p.sub].cost + 15 && Math.random() < 0.008) inp.sb = true;
    } else {
      // Nobody in sight: look where we're going. An anchor at its post watches the middle instead.
      if (moveAng === null && this.isAnchor()) inp.a = Math.atan2(m.world.h * CELL / 2 - p.y, m.world.w * CELL / 2 - p.x);
      else inp.a = moveAng ?? p.a;
    }
    if (p.charge >= PLAYER.specialCells && ((enemy && Math.random() < 0.15) || Math.random() < 0.004)) inp.sp = true;
    // Sugar Rush into (or out of) a fight now and then.
    if (moveAng !== null && ((m.item && Math.random() < 0.03) || (enemy && Math.random() < (p.hp < 50 ? 0.05 : 0.012)))) inp.ds = true;
  }
}
