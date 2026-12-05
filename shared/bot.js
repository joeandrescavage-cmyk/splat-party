// Server-side bot AI. Bots fill empty slots and replace players who disconnect.
// They produce the same input object a human client would.
import { CELL, MAINS, SUBS, PLAYER, ABILITY } from './config.js';
import { lineBlocked, sightBlocked, blankInput, cellIndex, standAt, groundAt, JUMP } from './sim.js';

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

// ---------------------------------------------------------------- height
// The path grid above is floor only. Decks, bridges and crate tops are "high regions": a flood fill
// of cells at about the same standing height. To get up, a bot walks the floor to the foot of a ramp
// (or to the side of something it can climb), goes up, then walks across the top. To get down it
// walks to an edge and steps off.
const HIGH = 1.2;                   // standing higher than this counts as up on something
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const surface = (w, c) => { const g = groundAt(w, c); return Math.max(w.upper ? w.upper[c] : 0, g < 90 ? g : 0); };
const cellPt = (w, c) => ({ x: (c % w.w + 0.5) * CELL, y: (((c / w.w) | 0) + 0.5) * CELL });

/** Which ramp (if any) covers each cell. Cached per match. */
function rampAt(m, c) {
  const w = m.world;
  if (!m._rampMask) {
    m._rampMask = new Int16Array(w.w * w.h).fill(-1);
    (w.ramps || []).forEach((r, k) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (x >= 0 && y >= 0 && x < w.w && y < w.h) m._rampMask[y * w.w + x] = k; });
  }
  return c < 0 ? -1 : m._rampMask[c];
}

/** The high region someone standing at (x, y, z) is on, or null on the floor (or on a ramp). Cached per match. */
function regionAt(m, x, y, z) {
  const w = m.world, c = cellIndex(w, x, y);
  if (c < 0) return null;
  const ht = standAt(w, c, z || 0);
  if (ht < HIGH || ht >= 90 || rampAt(m, c) >= 0) return null;
  m._regions ??= new Map();
  const key = c * 2 + (w.upper && w.upper[c] && ht === w.upper[c] ? 1 : 0);
  if (m._regions.has(key)) return m._regions.get(key);
  const cells = [], seen = new Set([c]), q = [c];
  while (q.length && cells.length < 6000) {
    const k = q.pop(); cells.push(k);
    const kx = k % w.w, ky = (k / w.w) | 0;
    for (const [dx, dy] of N4) {
      const nx = kx + dx, ny = ky + dy;
      if (nx < 0 || ny < 0 || nx >= w.w || ny >= w.h) continue;
      const n = ny * w.w + nx;
      if (seen.has(n) || Math.abs(surface(w, n) - ht) > 0.75) continue;
      seen.add(n); q.push(n);
    }
  }
  const r = { ht, cells, has: seen };
  for (const k of cells) m._regions.set(k * 2 + (w.upper && w.upper[k] && ht === w.upper[k] ? 1 : 0), r);
  return r;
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

  nearestEnemy(range, overCover = false) {
    const p = this.p;
    let best = null, bd = range;
    for (const q of this.m.players) {
      if (!q.alive || q.squad === p.squad) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > bd) continue;
      if (!overCover && sightBlocked(this.m.world, p.x, p.y, (p.z || 0) + 1.8, q.x, q.y, (q.z || 0) + 1.8)) continue;
      best = q; bd = d;
    }
    return best;
  }

  /** Somewhere to go: the nearest ammo crate when the mag is low, otherwise go hunting. */
  pickTarget(refill) {
    const p = this.p, w = this.m.world, m = this.m;
    if (this.order) { this.target = { ...this.order }; this.planPath(); return; }
    if (refill && m.stations?.length) {
      let st = null, sd = Infinity;
      for (const s of m.stations) { if (s.t >= 0 && s.t !== p.team) continue; const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < sd) { sd = d; st = s; } }
      if (st) { this.target = { x: st.x, y: st.y }; this.planPath(); return; }
    }
    // Hill Yeah: most of the time, get in (or near) the circle.
    if (m.hill && Math.random() < 0.97) {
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
    const dist = q => Math.hypot(q.x - p.x, q.y - p.y);
    // Join the fight that's already happening: a teammate who can see an enemy, or one who has just
    // been hit, is where the action is. (Round 16: bots spent 70-78% of their time with nobody in view.)
    if (!this.isAnchor()) {
      let call = null, cd = 900;
      for (const q of m.players) {
        if (q === p || !q.alive || q.squad !== p.squad) continue;
        const seen = q.brain?.spotted?.alive ? q.brain.spotted : null, hurt = !seen && m.tick - (q.lastHurt || -999) < 75 ? q : null;
        const at = seen || hurt; if (!at) continue;
        const d = dist(at); if (d < cd) { cd = d; call = at; }
      }
      if (call && Math.random() < 0.8) {
        const lat = (this.lane - 0.5) * 110;                         // arrive from this bot's own side
        const dx = call.x - p.x, dy = call.y - p.y, len = Math.hypot(dx, dy) || 1;
        const t = { x: call.x - dy / len * lat, y: call.y + dx / len * lat, z: call.z };
        this.target = this.passable(t) ? t : { x: call.x, y: call.y, z: call.z }; this.planPath(); return;
      }
    }
    if (foes.length && Math.random() < 0.88) {
      // Go for one of the two nearest (not anyone on the map), so hunts are short.
      const near = foes.slice().sort((a, b) => dist(a) - dist(b));
      const q = near[Math.random() < 0.7 ? 0 : Math.min(1, near.length - 1)];
      // Up on a deck or a bridge: go up after them (by the nearest ramp, or climb).
      if ((q.z || 0) > HIGH) { this.target = { x: q.x, y: q.y, z: q.z }; this.planPath(); return; }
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
    // Now and then, take the high ground: up a ramp onto a deck or bridge near this bot's lane.
    if (w.ramps?.length && Math.random() < 0.18) {
      const D = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] };
      const tops = w.ramps.filter(r => !(r.h0 > 0)).map(r => {
        const [dx, dy] = D[r.dir] || [0, 0], half = dx ? r.w / 2 : r.h / 2;
        return { x: (r.x + r.w / 2 + dx * (half + 4)) * CELL, y: (r.y + r.h / 2 + dy * (half + 4)) * CELL, z: r.h1 };
      }).filter(t => Math.abs(t.y / CELL / w.h - this.lane) < 0.3 && Math.hypot(t.x - p.x, t.y - p.y) < 900);
      if (tops.length) { this.target = tops[Math.floor(Math.random() * tops.length)]; this.planPath(); return; }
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
    // Guard duty rotates every 25 seconds, so no one bot spends the whole match away from the fight.
    const bots = mates.filter(q => q.bot).sort((a, b) => a.id - b.id);
    return bots[Math.floor(m.tick / 750) % bots.length] === p;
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
    const p = this.p, m = this.m, t = this.target;
    const mine = (p.z || 0) > HIGH ? regionAt(m, p.x, p.y, p.z) : null;
    const theirs = (t.z || 0) > HIGH ? regionAt(m, t.x, t.y, t.z) : null;
    if (!mine && !theirs) return this.planFloor(p, t);
    const pts = [];
    let from = { x: p.x, y: p.y };
    if (mine && mine === theirs) { this.path = [t]; this.repath = 45; return; }
    if (mine) {                                       // step off the nearest sensible edge first
      const down = this.wayDown(mine, theirs ? null : t);
      if (down) { pts.push(...down); from = down[down.length - 1]; }
    }
    if (theirs) {
      // The cheapest way up whose foot we can actually walk to (some climb spots are boxed in).
      for (const up of this.waysUp(theirs, from, t).slice(0, 6)) {
        if (up.length === 1) { pts.push(...up); break; }
        const route = this.floorRoute(from, up[0]);
        if (!route.length && Math.hypot(up[0].x - from.x, up[0].y - from.y) > COARSE * CELL * 3) continue;
        pts.push(...route, ...up); break;
      }
    } else pts.push(...this.floorRoute(from, t));
    this.path = pts; this.path.push(t);
    this.repath = 45;
  }

  /** Floor route between two points (empty if there isn't one). Either end may sit somewhere the
   *  coarse grid calls blocked (next to a deck, in a tight corner): then the nearest open node is used. */
  floorRoute(a, b) {
    const g = coarseGrid(this.m, this.p.team);
    const node = (pt) => {
      const x = Math.floor(pt.x / CELL / COARSE), y = Math.floor(pt.y / CELL / COARSE);
      for (let r = 0; r <= 3; r++) {
        let best = null, bd = Infinity;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= g.cw || ny >= g.ch || !g.pass[ny * g.cw + nx]) continue;
          const d = Math.hypot((nx + 0.5) * COARSE * CELL - pt.x, (ny + 0.5) * COARSE * CELL - pt.y);
          if (d < bd) { bd = d; best = [nx, ny]; }
        }
        if (best) return best;
      }
      return null;
    };
    const s = node(a), t = node(b);
    if (!s || !t) return [];
    return bfsPath(g, s[0], s[1], t[0], t[1], this.dirs) || [];
  }

  /** Ways up onto a high region (ramps and climbable sides), shortest trip first. Each is a list of
   *  waypoints starting on the floor (the foot of the ramp, or next to the wall to climb). */
  waysUp(r, from, t) {
    const w = this.m.world, enemyNest = c => !w.openNests && w.nest[c] && w.nest[c] !== this.p.team + 1;
    const all = [];
    const D = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] };
    const onRamp = rampAt(this.m, cellIndex(w, from.x, from.y));
    for (const [k, rp] of (w.ramps || []).entries()) {
      if ((rp.h0 || 0) > 0.5 || Math.abs(rp.h1 - r.ht) > 0.8) continue;
      const [dx, dy] = D[rp.dir] || [0, 0], cx = rp.x + rp.w / 2, cy = rp.y + rp.h / 2;
      const half = dx ? rp.w / 2 : rp.h / 2;
      const top = { x: (cx + dx * (half + 1.5)) * CELL, y: (cy + dy * (half + 1.5)) * CELL };
      const foot = { x: (cx - dx * (half + 2.5)) * CELL, y: (cy - dy * (half + 2.5)) * CELL };
      const tc = cellIndex(w, top.x, top.y);
      if (tc < 0 || !r.has.has(tc)) continue;
      if (k === onRamp) return [[top]];                // already on the way up this one
      all.push({ cost: Math.hypot(foot.x - from.x, foot.y - from.y) + Math.hypot(t.x - top.x, t.y - top.y), pts: [foot, top] });
    }
    // Climb: a side of the region that is a solid thing (not a bridge deck) with open floor next to it.
    for (let k = 0; k < r.cells.length; k += 1) {
      const c = r.cells[k];
      if (!w.walls[c] || Math.abs(groundAt(w, c) - r.ht) > 0.75) continue;
      const cx = c % w.w, cy = (c / w.w) | 0;
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy, n = ny * w.w + nx;
        if (nx < 1 || ny < 1 || nx >= w.w - 1 || ny >= w.h - 1 || w.walls[n] || (w.upper && w.upper[n]) || enemyNest(n)) continue;
        const foot = { x: (nx + 0.5 + dx * 1.2) * CELL, y: (ny + 0.5 + dy * 1.2) * CELL }, top = cellPt(w, c);
        all.push({ cost: Math.hypot(foot.x - from.x, foot.y - from.y) + Math.hypot(t.x - top.x, t.y - top.y) + 60, pts: [foot, { ...top, climb: true }] });
      }
    }
    // Neighbouring edge cells give near-identical options: keep the best few that are spread out.
    all.sort((a, b) => a.cost - b.cost);
    const picked = [];
    for (const o of all) { if (picked.every(q => Math.hypot(q.pts[0].x - o.pts[0].x, q.pts[0].y - o.pts[0].y) > 48)) picked.push(o); if (picked.length >= 6) break; }
    return picked.map(o => o.pts);
  }

  /** Off a high region toward a point (or the nearest edge): the edge cell, then the floor beside it. */
  wayDown(r, t) {
    const w = this.m.world, p = this.p;
    let best = null, bc = Infinity;
    for (const c of r.cells) {
      const cx = c % w.w, cy = (c / w.w) | 0;
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy, n = ny * w.w + nx;
        if (nx < 1 || ny < 1 || nx >= w.w - 1 || ny >= w.h - 1 || w.walls[n] || r.has.has(n)) continue;
        const edge = cellPt(w, c), off = { x: (nx + 0.5 + dx * 1.5) * CELL, y: (ny + 0.5 + dy * 1.5) * CELL };
        const cost = Math.hypot(edge.x - p.x, edge.y - p.y) + (t ? Math.hypot(t.x - off.x, t.y - off.y) : 0);
        if (cost < bc) { bc = cost; best = [edge, off]; }
      }
    }
    return best;
  }

  /** Floor to floor: the original path finder. */
  planFloor(p, t) {
    const g = coarseGrid(this.m, p.team);
    const sx = Math.floor(p.x / CELL / COARSE), sy = Math.floor(p.y / CELL / COARSE);
    const tx = Math.floor(t.x / CELL / COARSE), ty = Math.floor(t.y / CELL / COARSE);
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
    this.decide();
    if (this.m.botDebug) this.tally();
  }

  /**
   * Debug counters (only when match.botDebug is set, see scripts/engage.js): ticks alive, moving,
   * with an enemy in sight, with one in sight and in reach of the blaster, firing, and with nobody.
   */
  tally() {
    const p = this.p, d = (this.dbg ||= { alive: 0, moving: 0, sight: 0, inReach: 0, firing: 0, noTarget: 0 });
    if (!p.alive) return;
    d.alive++;
    if (Math.hypot(p.vx, p.vy) > 0.3) d.moving++;
    const q = this.spotted;
    if (q) { d.sight++; if (Math.hypot(q.x - p.x, q.y - p.y) <= this.reach()) d.inReach++; } else d.noTarget++;
    if (p.input?.f) d.firing++;
  }

  /** How far this bot's blaster really reaches (px). */
  reach() { const g = MAINS[this.p.main]; return g.range * (ABILITY.rangeMul?.[this.p.char] || 1); }

  decide() {
    const p = this.p, m = this.m;
    this.spotted = null;
    const inp = blankInput(p.a);
    p.input = inp;
    if (!p.alive) { this.path = []; this.target = null; return; }
    // Rubber band: when a bot team is running away with it against real players, its bots take
    // breathers (stand still, don't shoot) for part of every three seconds. See Match.stepHandicap.
    if (this.handicap > 0 && (m.tick + p.id * 17) % 90 < this.handicap * 17) return;

    const g = MAINS[p.main];
    // Darts: reload (R) when the mag is low and nobody's in sight; an empty mag reloads by itself.
    this.refilling = false;

    // Bots notice an enemy from further off than they can hit one. `reach` is the old firing
    // envelope; a short-range blaster (Bulldozer, Fan Hammer, and the slow, wide Mega Puff) has to
    // get inside `close` to do any good, so its bot runs at what it sees instead of hanging back.
    const reach = g.kind === 'roller' ? 150 : g.kind === 'lob' ? g.range + 12 : g.range + 40;
    const close = g.kind === 'roller' ? 95 : p.main === 'bubbler' ? 120 : 0;
    let spotted = this.nearestEnemy(Math.max(reach, 300));
    // The Lobster's whole job is lobbing over cover: with nobody in plain view (or only someone too
    // far to reach), it goes for an enemy tucked behind a crate inside its throw.
    if (g.kind === 'lob' && (!spotted || Math.hypot(spotted.x - p.x, spotted.y - p.y) > reach)) spotted = this.nearestEnemy(reach, true) || spotted;
    this.spotted = spotted;
    if (spotted && spotted.id === this.seenId) this.seenT++;
    else { this.seenId = spotted ? spotted.id : 0; this.seenT = 0; }
    const enemy = spotted && this.seenT >= this.reaction ? spotted : null;
    const eDist = enemy ? Math.hypot(enemy.x - p.x, enemy.y - p.y) : Infinity;
    const canHit = eDist <= reach;                       // close enough to open fire
    const closing = enemy && close && eDist > close && !p.zombie;
    if (!spotted && p.ink < p.inkMax * 0.4) inp.r = true;

    if (!this.target || --this.repath <= 0) this.pickTarget(this.refilling);

    // Go for the level item when it's up and reasonably close (not perfectly).
    if (m.item && !this.refilling && m.tick % 20 === p.id % 20) {
      const d = Math.hypot(m.item.x - p.x, m.item.y - p.y);
      if (d < (m.hill ? 110 : 420) && Math.random() < 0.7) { this.target = { x: m.item.x, y: m.item.y }; this.planPath(); }   // Hill Yeah: only if it's right there
    }
    // Quack Attack: grab nearby ducks (opponents' to score, your own team's to deny).
    if (m.ducks?.length && !this.refilling && m.tick % 15 === p.id % 15) {
      let duck = null, dd = 360;
      for (const d of m.ducks) { const k = Math.hypot(d.x - p.x, d.y - p.y) * (d.t === p.team ? 1.4 : 1); if (k < dd) { dd = k; duck = d; } }
      if (duck && Math.random() < 0.8) { this.target = { x: duck.x, y: duck.y }; this.planPath(); }
    }
    // Zombies always chase; survivors keep moving.
    if (p.zombie && enemy && m.tick % 20 === 0) { this.target = { x: enemy.x, y: enemy.y, z: enemy.z }; this.planPath(); }
    // Chase enemies (the braver bots more often).
    // Hill Yeah: the hill is the job. Only go after someone who is on or near it; never leave it
    // to chase a kid across the map.
    const hillStay = m.hill && enemy && Math.hypot(enemy.x - m.hill.x, enemy.y - m.hill.y) > m.hill.r * 1.5;
    if (enemy && !hillStay && !this.refilling && (closing ? m.tick % 15 === p.id % 15 : this.aggression > 0.35 && m.tick % 30 === 0) && !(this.isAnchor() && eDist > 160)) {
      // Closing with a short-range blaster: come in off the straight line (this bot's own side), so
      // it isn't a walk down the barrel, then straight at them for the last stretch.
      const side = eDist > 170 && closing ? (this.lane < 0.5 ? -1 : 1) * Math.min(70, eDist * 0.3) : 0;
      const t = { x: enemy.x - (enemy.y - p.y) / eDist * side, y: enemy.y + (enemy.x - p.x) / eDist * side, z: enemy.z };
      this.target = side && !this.passable(t) ? { x: enemy.x, y: enemy.y, z: enemy.z } : t; this.planPath();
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
    // Climbing takes Jump held (not tapped) while pushing into the wall: hold it for a climb waypoint,
    // or when stuck against something climbable and the place we want is up there.
    const wp = this.path[0];
    if (wp?.climb && Math.hypot(wp.x - p.x, wp.y - p.y) < 40) this.climbT = Math.max(this.climbT || 0, 3);
    if (this.stuckT >= 1 && moveAng !== null && !(this.climbT > 0)) {
      const ax = p.x + Math.cos(moveAng) * (PLAYER.radius + 6), ay = p.y + Math.sin(moveAng) * (PLAYER.radius + 6);
      const c = cellIndex(m.world, ax, ay), top = c < 0 ? 99 : groundAt(m.world, c);
      if (top > JUMP.step && top < 90 && (top <= (this.target?.z || 0) + 0.8 || this.stuckT >= 2)) this.climbT = 16;
    }
    if (this.climbT > 0) {
      this.climbT--;
      inp.j = true;
      if (moveAng === null && wp) moveAng = Math.atan2(wp.y - p.y, wp.x - p.x);
      if (moveAng !== null) { inp.mx = Math.cos(moveAng); inp.my = Math.sin(moveAng); }
    } else if (this.stuckT >= 1) {
      // Still stuck: hop (clears crates, bollards and barrels) and slide sideways along whatever is in the way.
      if ((m.tick + p.id * 5) % 24 < 2) inp.j = true;
      if (this.stuckT >= 2 && moveAng !== null) { const side = (p.id % 2 ? 1 : -1) * Math.PI / 2; inp.mx = Math.cos(moveAng + side * 0.8); inp.my = Math.sin(moveAng + side * 0.8); }
    }

    // Sprint between fights (and away from them when out of darts).
    if (this.refilling) { inp.n = this.path.length > 1; return; }
    if (!canHit && this.path.length > 2) { inp.n = true; if (enemy) inp.a = moveAng ?? p.a; return; }
    // Short-range blaster with someone in view but too far to hurt: run in, don't plink from out there.
    if (closing && eDist > reach * 0.9 && moveAng !== null) { inp.n = true; inp.a = moveAng; return; }

    if (enemy && canHit) {
      // A lob hangs in the air, so throw it to where they're walking, not where they were.
      const lead = g.kind === 'lob' ? eDist / g.speed * (0.45 + Math.random() * 0.4) : Math.random() < 0.5 ? 4 : 0;
      const ex = enemy.x + enemy.vx * lead, ey = enemy.y + enemy.vy * lead;
      inp.a = Math.atan2(ey - p.y, ex - p.x) + (Math.random() - 0.5) * (this.aimErr + (this.handicap || 0) * 0.12) * 2;
      inp.d = Math.hypot(ex - p.x, ey - p.y);
      inp.f = (m.tick + p.id * 7) % 45 < this.fireDuty;
      if (g.kind === 'roller') {
        // A fan only fires standing still: inside its reach (but not yet nose to nose)
        // plant your feet and fan, in bursts, instead of only ever running at them.
        const fanNow = g.fan && !p.zombie && eDist > 36 && eDist < g.range * 0.9 && (m.tick + p.id * 11) % 40 < (p.main === 'brush' ? 26 : 12);   // the Bulldozer mostly pushes, and fans now and then
        if (fanNow) { inp.mx = 0; inp.my = 0; } else { inp.mx = Math.cos(inp.a); inp.my = Math.sin(inp.a); }
      }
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
