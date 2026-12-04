// Authoritative match simulation. One Match instance = one arena.
import { CareerDirector } from './career.js';
import {
  TICK_RATE, SNAPSHOT_EVERY, CELL, MATCH_SECONDS, FINAL_MINUTE, RESPAWN_TICKS, JUDGE_SECONDS,
  MODES, PLAYER, COLOR_PAIRS, MAINS, SUBS, SPECIALS, ABILITY, LIQUIDS, ZOMBIE, DUCK, HILL, LADDER, LADDER_TAGS, OVERTIME_SECONDS, STREAKS, STREAK, GIANT_SOAKER, maxHpFor, inkMaxFor, WEATHER, pickWeather,
} from './config.js';
import { buildStage, stageById, NEST_RADIUS } from './stages.js';
import { activeEvents, eventById } from './events.js';
import {
  buildNestGrid, cellIndex, paintUnder, stepMovement, stepMoveState, ejectFromWalls, isSubmerged, collides, blankInput, shotRoll, stepTrigger, INK_EPS,
} from './sim.js';
import { BotBrain } from './bot.js';
import { PERKS } from './shop.js';
import { itemForStage, ITEM_SPAWN_SECONDS_LEFT, ITEM_PICKUP_RADIUS, BUFF_TICKS, ITEM_CODES } from './items.js';

let nextMatchId = 1;
// Works in Node (server) and in the browser (offline Training / Practice).
const toB64 = (u8) => {
  if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
  let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s);
};
const r2 = v => Math.round(v * 10) / 10;
const DRY_EVERY = 10;      // ticks between drying passes
/** Who a shot, blast or gadget belongs to (for telling friend from foe). */
const sqOf = x => (x.owner ? x.owner.squad : x.team);

export class Match {
  /**
   * @param {object} opts { mode, stageId, players: [{conn|null, name, loadout, bot}] , onEnd }
   */
  constructor({ mode, stageId, players, onEnd, onResult, seconds, isPrivate, countdown = 0, career = null, weather = null }) {
    this.id = nextMatchId++;
    this.mode = mode;
    const m = MODES[mode];
    this.rules = career ? 'career' : (m.rules || 'tdm');
    this.ladder = !career && !!m.ladder;
    const stage = buildStage(stageId, m.w, m.h);
    this.stage = stageById(stageId);
    this.world = {
      w: stage.w, h: stage.h, walls: stage.walls, heights: stage.heights, upper: stage.upper,
      ramps: (stage.props || []).filter(pr => pr.p === 'ramp'),   // bots use these to get up onto decks and bridges
      grate: stage.grate, strip: stage.strip,
      pads: (stage.interactives || []).filter(it => it.t === 'pad').map(it => ({ id: it.id, x: it.x * CELL, y: it.y * CELL, r: it.r * CELL })),
      paint: new Uint8Array(stage.w * stage.h),
      wetT: new Int16Array(stage.w * stage.h),       // ticks until each wet cell dries
      liquid: 'water',
      nest: buildNestGrid(stage.w, stage.h, stage.nests),
      openNests: this.rules === 'ffa' || this.rules === 'infected',
    };
    this.nests = stage.nests;
    this.stations = this.placeStations();
    // Shootable things: paint barrels (burst into the last hitter's paint, come back after 25 s)
    // and the plaza totem (the team that breaks it owns its paint sprinkler for 15 s).
    this.objs = (stage.interactives || []).filter(it => it.t === 'barrel' || it.t === 'totem').map(it => ({
      id: it.id, t: it.t, x: it.x * CELL, y: it.y * CELL, r: (it.t === 'totem' ? 2.3 : 1.9) * CELL, tall: it.t === 'totem' ? 6.5 : 5.5,
      max: it.t === 'totem' ? 100 : 80, hp: it.t === 'totem' ? 100 : 80, team: -1, by: null, respawn: 0, capT: 0, capTeam: -1,
    }));
    // Level item: spawns in the middle of the arena at set times.
    this.itemDef = itemForStage(stageId);
    this.item = null;
    this.itemSpot = this.centerFloor();
    this.colors = COLOR_PAIRS[Math.floor(Math.random() * COLOR_PAIRS.length)];
    // Seasonal events: holiday outfits on every stage; holiday colors on the event stage.
    this.seasonal = activeEvents();   // kept apart from this.events, the per-snapshot gameplay queue
    const stageEvent = this.stage.event ? eventById(this.stage.event) : null;
    this.outfit = stageEvent?.outfit || null;          // holiday hats belong to the holiday level only
    if (stageEvent) this.colors = stageEvent.colors.slice();
    this.liquid = LIQUIDS[stageEvent?.ammo] ? stageEvent.ammo : 'water';   // holiday levels throw snow, slime or soda
    this.world.liquid = this.liquid;
    this.weather = weather && WEATHER[weather] ? weather : pickWeather(this.stage.theme);
    this.dryTicks = Math.round(PLAYER.dryTicks * WEATHER[this.weather].dry);
    if (Math.random() < 0.5) this.colors = [this.colors[1], this.colors[0]];
    this.duration = (seconds || MATCH_SECONDS) * TICK_RATE;
    // Reaching the target ends the match early. Scaled to the match length (party leaders can pick it).
    this.target = m.target ? (m.ladder ? m.target : Math.max(5, Math.round(m.target * (seconds || MATCH_SECONDS) / MATCH_SECONDS))) : 0;
    this.scores = [0, 0];
    this.ducks = []; this.nextDuck = 1;
    if (this.rules === 'hill') {
      // The circle hops between spots on the centre line, so both crews are always the same run away.
      this.hillSpots = HILL.spots.map(f => this.floorNear(0.5, f)).filter(Boolean);
      this.hill = { i: 0, x: this.hillSpots[0].x, y: this.hillSpots[0].y, r: HILL.radius, t: -1 };
    }
    this.tick = 0;
    // countdown (5,4,3,2,1,GO! with everyone frozen) -> play -> judging -> done
    this.cdLeft = Math.max(0, Math.round(countdown * TICK_RATE));
    this.state = this.cdLeft > 0 ? 'countdown' : 'play';
    this.onEnd = onEnd;
    this.onResult = onResult;
    this.isPrivate = !!isPrivate;
    this.paintDiff = [];
    this.events = [];
    this.projectiles = [];
    this.gadgets = [];     // sprinklers, storms
    this.nextEnt = 1;

    // Nests start pre-painted.
    // Bases start (and stay) dry: water never lands on them.

    this.players = players.map((pl, idx) => {
      let team = pl.team ?? (idx < m.perTeam ? 0 : 1);       // private no-bot matches say which team
      if (this.rules === 'infected') team = 0;                 // everyone starts dry; the first zombie turns soon
      else if (this.rules === 'ffa') team = idx % 2;           // only picks a colour and a side to start on
      const p = {
        id: idx + 1, name: pl.name, team, squad: this.rules === 'ffa' ? 100 + idx : team, bot: !!pl.bot, conn: pl.conn || null,
        main: this.ladder ? LADDER[0] : pl.loadout.main, sub: pl.loadout.sub, special: pl.loadout.special, char: pl.loadout.char || 'kai',
        hat: null, outfit: pl.loadout.outfit || null, wrap: pl.loadout.wrap || null, pet: pl.loadout.pet || null, perk: PERKS[pl.loadout.perk] ? pl.loadout.perk : null,
        x: 0, y: 0, vx: 0, vy: 0, a: team === 0 ? 0 : Math.PI, form: 0,
        hp: PLAYER.maxHp, ink: PLAYER.inkMax, reload: 0, reloadT: 1, charge: 0, alive: true, respawn: 0,
        cooldown: 0, lastHurt: 0, frog: 0, bubble: 0, stompCd: 0, buff: null, speedMul: 1, slowed: false, dashT: 0, dashCd: 0, prevDs: false, z: 0, vz: 0, prevJ: false,
        input: blankInput(),
        prevSb: false, prevSp: false, prevF: false,
        painted: 0, splats: 0, deaths: 0, specials: 0, ducks: 0, saves: 0, infected: 0, streak: 0, bestStreak: 0, giant: 0, lastSeq: 0, disconnected: false, inQ: [],
        userId: pl.conn?.user?.id || null,
      };
      p.maxHp = maxHpFor(p.char); p.inkMax = Math.round(inkMaxFor(p.char) * (PERKS[p.perk]?.inkMul || 1));
      p.perkFx = PERKS[p.perk] || {};
      if (p.bot) p.brain = new BotBrain(p, this);
      return p;
    });
    for (const p of this.players) this.spawn(p);
    // Fairness: in a match with people in it, every bot plays a notch easier, on BOTH sides. Easing
    // only the other team left a new player's own bot teammates at full strength, and they won the
    // match for her 39-8. Bots fill seats; the people decide the result.
    const humans = [0, 1].map(t => this.players.filter(p => p.team === t && !p.bot).length);
    const anyPeople = humans[0] + humans[1] > 0;
    if (anyPeople) for (const p of this.players) if (p.bot) p.brain.easier();
    // Brand-new players (every human in the match is on their first few games): all bots go two
    // notches gentler still, the same on both sides, so first tags come easily without a walkover.
    const people = players.filter(pl => !pl.bot);
    this.rookieMatch = people.length > 0 && people.every(pl => pl.rookie);
    if (this.rookieMatch) for (const p of this.players) if (p.bot) { p.brain.easier(); p.brain.easier(); }
    // A duel against a bot is one-on-one with nowhere to hide: that bot plays gentler still.
    if (m.perTeam === 1) for (const p of this.players) if (p.bot && humans[1 - p.team] > 0) p.brain.easier();
    this.revealed = new Set();
    this.cans = []; this.nextCan = 1; this.canTimer = 6 * TICK_RATE;
    // Career (Splat City): missions, golden cans, a gentle rival crew.
    if (career) {
      this.career = new CareerDirector(this, career);
      // Early districts have gentle rivals; the last ones don't hold back.
      for (const p of this.players) if (p.bot && p.team === 1) for (let i = 0; i < this.career.chapter.ease; i++) p.brain.easier();
    }
  }

  /**
   * Keeps bot-only teams from steamrolling real players: the further ahead they are on turf,
   * the more breathers their bots take (handicap 0-4). They play normally when it's close or
   * when they're behind, so a good player still gets a real fight.
   */
  stepHandicap() {
    // Rubber band, bots only: whenever bots are running away with it against real people, the
    // leading side's bots aim worse and react slower (0..4). Humans are never handicapped.
    const h = lead => lead > 30 ? 4 : lead > 22 ? 3 : lead > 14 ? 2 : lead > 7 ? 1 : 0;
    const anyHuman = this.players.some(p => !p.bot);
    if (!anyHuman) return;
    if (this.rules === 'ffa') {
      // Lone Wolf: each bot eases off by how far it's ahead of the best human.
      const best = Math.max(0, ...this.players.filter(p => !p.bot).map(p => p.splats));
      const goal = this.target || 15;
      for (const p of this.players) if (p.brain) p.brain.handicap = h((p.splats - best) / goal * 100);
      return;
    }
    if (this.rules === 'infected') {
      // Swamp Things: if the swamp is swallowing the people fast, its bots slow down a little.
      const dryHumans = this.players.filter(p => !p.bot && !p.zombie).length, dry = this.players.filter(p => !p.zombie).length;
      const lead = dryHumans ? (1 - dry / this.players.length) * 100 - 40 : 0;   // past 40% swamped, start easing
      for (const p of this.players) if (p.brain) p.brain.handicap = p.zombie ? h(lead) : 0;
      return;
    }
    if (this.rules !== 'tdm' && this.rules !== 'confirm' && this.rules !== 'hill') return;
    const teams = [0, 1].map(t => this.players.filter(p => p.team === t));
    const humans = teams.map(ps => ps.filter(p => !p.bot).length);
    const goal = this.target || 40;
    for (const t of [0, 1]) {
      // Any team that's ahead of a side with people on it: its bots ease off (people never do).
      const lead = humans[1 - t] ? (this.scores[t] - this.scores[1 - t]) / goal * 100 : 0;
      const hh = h(lead);            // a mixed team's bots ease off in full too: they must not carry a runaway
      for (const p of teams[t]) if (p.brain) p.brain.handicap = hh;
    }
  }

  stepCans() {
    const w = this.world;
    if (--this.canTimer <= 0 && this.cans.length < 6) {
      this.canTimer = 9 * TICK_RATE;
      for (let i = 0; i < 60; i++) {
        const x = 8 + Math.floor(Math.random() * (w.w / 2 - 10)), y = 6 + Math.floor(Math.random() * (w.h - 12)), c = y * w.w + x;
        if (w.walls[c] || w.walls[c + 1] || w.walls[c - 1] || w.walls[c + w.w] || w.walls[c - w.w] || w.nest[c]) continue;
        if (Math.hypot(x - this.nests[0].x, y - this.nests[0].y) < 18) continue;
        for (const [cx, cy] of [[x, y], [w.w - 1 - x, w.h - 1 - y]]) {
          const can = { id: this.nextCan++, x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL };
          this.cans.push(can); this.events.push({ e: 'can', id: can.id, x: Math.round(can.x), y: Math.round(can.y) });
        }
        break;
      }
    }
    for (const p of this.players) {
      if (!p.alive) continue;
      for (let i = this.cans.length - 1; i >= 0; i--) {
        const c = this.cans[i];
        if (Math.hypot(p.x - c.x, p.y - c.y) > 16 + PLAYER.radius) continue;
        this.cans.splice(i, 1);
        p.ink = p.inkMax; p.reload = 0; p.charge = Math.min(PLAYER.specialCells, p.charge + PLAYER.specialCells * 0.08);
        this.events.push({ e: 'canGot', id: c.id, p: p.id });
      }
    }
  }

  centerFloor() { return this.floorNear(0.5, 0.5); }

  /** The nearest open floor cell (with a little room round it) to a spot given as fractions of the map. */
  floorNear(fx, fy) {
    const w = this.world, cx = w.w * fx, cy = w.h * fy;
    let best = null, bd = Infinity;
    for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
      const i = y * w.w + x;
      if (w.walls[i] || w.nest[i]) continue;
      // Needs a little room around it.
      if (w.walls[i - 1] || w.walls[i + 1] || w.walls[i - w.w] || w.walls[i + w.w]) continue;
      const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
      if (d < bd - 1e-9) { bd = d; best = [{ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL }]; }
      else if (Math.abs(d - bd) <= 1e-9) best.push({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
    }
    // Equally close spots come in mirrored pairs (one nearer each team): pick one at random, so the
    // level item isn't always on the same team's side of the middle.
    return best ? best[Math.floor(Math.random() * best.length)] : null;
  }

  stepItem() {
    const left = this.duration - this.tick;
    if (!this.item && this.itemSpot && ITEM_SPAWN_SECONDS_LEFT.some(sec => left === sec * TICK_RATE)) {
      this.item = { x: this.itemSpot.x, y: this.itemSpot.y };
      this.events.push({ e: 'itemSpawn', k: this.itemDef.id, x: r2(this.item.x), y: r2(this.item.y) });
    }
    if (this.item) {
      for (const p of this.players) {
        if (!p.alive || p.zombie || Math.hypot(p.x - this.item.x, p.y - this.item.y) > ITEM_PICKUP_RADIUS + PLAYER.radius) continue;
        this.item = null;
        this.grantItem(p);
        break;
      }
    }
    // Buff upkeep + Snow Globe slow aura.
    for (const p of this.players) p.slowed = false;
    for (const p of this.players) {
      if (!p.buff) continue;
      if (this.tick >= p.buff.until || !p.alive) { p.buff = null; p.speedMul = p.zombie ? ZOMBIE.speed : 1; continue; }
      const d = this.itemDef;
      if (p.buff.effect === 'freeze') {
        for (const q of this.players) if (q.alive && q.squad !== p.squad && Math.hypot(q.x - p.x, q.y - p.y) < d.radius) q.slowed = true;
      }
    }
  }

  grantItem(p) {
    const d = this.itemDef;
    this.events.push({ e: 'itemTake', k: d.id, v: p.id, t: p.team });
    if (d.effect === 'bowling') {
      this.projectiles.push({ id: this.nextEnt++, k: 'bowl', owner: p, team: p.team, x: p.x, y: p.y,
        vx: Math.cos(p.a) * 6, vy: Math.sin(p.a) * 6, life: 110, bounces: 2, hit: new Set() });
      return;
    }
    if (d.effect === 'firework') {
      const dist = Math.min(280, Math.max(60, p.input.d || 200));
      const { x: tx, y: ty } = this.clampToArena(p.x + Math.cos(p.a) * dist, p.y + Math.sin(p.a) * dist);
      this.projectiles.push({ id: this.nextEnt++, k: 'firework', owner: p, team: p.team, x: p.x, y: p.y,
        sx: p.x, sy: p.y, tx, ty, t: 0, dur: 32 });
      return;
    }
    p.buff = { effect: d.effect, until: this.tick + BUFF_TICKS, code: ITEM_CODES.indexOf(d.id) + 1 };
    p.speedMul = d.speedMul || 1;
  }

  /** Keep a target point inside the playable arena. */
  clampToArena(x, y) {
    const m = CELL * 3, W = this.world.w * CELL, H = this.world.h * CELL;
    return { x: Math.max(m, Math.min(W - m, x)), y: Math.max(m, Math.min(H - m, y)) };
  }

  /** Effective splash radius multiplier for a player's paint (Golden Ticket). */
  splashMul(p) { return p?.buff?.effect === 'splash' ? this.itemDef.splashMul : 1; }
  rangeMul(p) { return (ABILITY.rangeMul[p.char] || 1) * (p.buff?.effect === 'power' ? this.itemDef.rangeMul : 1); }

  /**
   * A safe place to come back in: open floor on your side of the map, as far from enemies as
   * possible, ideally on your own paint. Stops anyone from camping a base.
   */
  safeSpot(p) {
    const w = this.world, team = p.team, open = w.openNests; let best = null, bs = -Infinity;
    for (let k = 0; k < 90; k++) {
      const fx = Math.random() * (open ? 1 : 0.62), x = Math.floor((team === 0 || open ? fx : 1 - fx) * (w.w - 8)) + 4, y = 4 + Math.floor(Math.random() * (w.h - 8)), c = y * w.w + x;
      if (w.walls[c] || w.walls[c + 1] || w.walls[c - 1] || w.walls[c + w.w] || w.walls[c - w.w] || (!open && w.nest[c] && w.nest[c] !== team + 1)) continue;
      if (w.upper && w.upper[c]) continue;
      const px = (x + 0.5) * CELL, py = (y + 0.5) * CELL;
      let near = 500;
      for (const q of this.players) if (q !== p && q.alive && q.squad !== p.squad && (q.x || q.y)) near = Math.min(near, Math.hypot(q.x - px, q.y - py));
      if (near < (open ? 110 : 150)) continue;
      const s = Math.min(near, 420) + (w.paint[c] === team + 1 ? 90 : 0) + Math.random() * 60;
      if (s > bs) { bs = s; best = { x: px, y: py }; }
    }
    return best;
  }

  /**
   * While you wait to come back in, tap a teammate on the minimap to land beside them.
   * Only works during the respawn countdown; it just records the choice.
   */
  teleport(playerId, targetId) {
    const p = this.players[playerId - 1], q = this.players[targetId - 1];
    if (!p || !q || p === q || p.squad !== q.squad || p.alive || !q.alive || this.state !== 'play') return false;
    p.dropTo = q.id;
    return true;
  }

  spawn(p, drop = false) {
    p.mvx = 0; p.mvy = 0; p.vx = 0; p.vy = 0;                // no momentum carried through a respawn
    const n = this.nests[p.team];
    const mates = this.players ? this.players.filter(q => q.team === p.team).indexOf(p) : 0;
    const ang = (mates / 4) * Math.PI * 2;
    p.x = (n.x + 0.5) * CELL + Math.cos(ang) * 14;
    p.y = (n.y + 0.5) * CELL + Math.sin(ang) * 14;
    p.hp = p.maxHp; p.ink = p.inkMax; p.reload = 0; p.alive = true; p.form = 0; p.z = 0; p.vz = 0;
    p.frog = 0; p.bubble = 0; p.spawnShield = 60;
    // Free-for-all and zombies have no home bases: everyone starts spread around the map.
    if (this.world.openNests && !drop) { const s0 = this.safeSpot(p); if (s0) { p.x = s0.x; p.y = s0.y; } }
    // Respawns drop you in somewhere safe, with a longer shield while you fall.
    let s = null, to = 0;
    if (drop) {
      // Chosen teammate first (if they're still up), otherwise the safest open spot.
      const q = p.dropTo ? this.players[p.dropTo - 1] : null;
      if (q && q.alive && q.squad === p.squad) {
        for (let a = 0; a < 8 && !s; a++) {
          const ang = (a / 8) * Math.PI * 2, x = q.x + Math.cos(ang) * 22, y = q.y + Math.sin(ang) * 22, c = cellIndex(this.world, x, y);
          if (c >= 0 && !this.world.walls[c]) { s = { x, y, z: (q.z || 0) }; to = q.id; }
        }
      }
      s ||= this.safeSpot(p);
    }
    p.dropTo = null;
    if (s) { p.x = s.x; p.y = s.y; p.z = (s.z || 0) + 15; p.vz = 0; p.spawnShield = 90; this.events.push({ e: 'drop', p: p.id, to, x: r2(s.x), y: r2(s.y) }); }
  }

  // ---------------------------------------------------------------- input
  setInput(playerId, msg) {
    const p = this.players[playerId - 1];
    if (!p || p.bot) return;
    const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
    const inp = {
      mx: num(msg.mx, -1, 1), my: num(msg.my, -1, 1), a: num(msg.a, -10, 10),
      d: num(msg.d, 0, 1000),
      pt: typeof msg.pt === 'number' ? num(msg.pt, -0.7, 0.9) : null,   // aim pitch (radians, up is positive); null = automatic
      f: !!msg.f, n: !!msg.n, sb: !!msg.sb, sp: !!msg.sp, ds: !!msg.ds, j: !!msg.j, r: !!msg.r,
      seq: Math.max(0, Math.floor(num(msg.s, 0, 1e9))),
    };
    // Inputs are queued and consumed one per tick so client prediction matches.
    p.inQ.push(inp);
    if (p.inQ.length > 12) p.inQ.splice(0, p.inQ.length - 12);
  }

  // ---------------------------------------------------------------- paint
  /** Paint a disc of cells (radius in cells) for team. Returns newly painted floor cells. */
  paint(px, py, rCells, team) {
    const w = this.world;
    const val = team + 1;
    const cx = px / CELL, cy = py / CELL;
    let fresh = 0;
    const rr = rCells * rCells;
    for (let y = Math.floor(cy - rCells); y <= cy + rCells; y++) {
      if (y < 0 || y >= w.h) continue;
      for (let x = Math.floor(cx - rCells); x <= cx + rCells; x++) {
        if (x < 0 || x >= w.w) continue;
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > rr) continue;
        const i = y * w.w + x;
        if (w.nest[i]) continue;
        // Outer wall border never gets wet.
        if (x === 0 || y === 0 || x === w.w - 1 || y === w.h - 1) continue;
        const was = w.wetT[i];
        w.wetT[i] = this.dryTicks;
        if (w.paint[i] === val) { if (was < this.dryTicks / 2) this.paintDiff.push(i * 4 + val); continue; }
        w.paint[i] = val;
        this.paintDiff.push(i * 4 + val);
        if (!w.walls[i]) fresh++;
      }
    }
    return fresh;
  }

  /** Spilled water dries up after a while (clients run the same timer, so no extra traffic). */
  stepDrying() {
    const w = this.world, t = w.wetT;
    for (let i = 0; i < t.length; i++) {
      if (t[i] <= 0) continue;
      t[i] -= DRY_EVERY;
      if (t[i] <= 0 && w.paint[i]) { w.paint[i] = 0; this.paintDiff.push(i * 4); }
    }
  }

  /** The last minute of a timed match (not career). */
  surge() { return !this.career && this.state === 'play' && this.duration - this.tick <= FINAL_MINUTE * TICK_RATE; }

  /** Count splashed ground for the stats (water no longer charges the special). */
  credit(p, cells) {
    if (!p || cells <= 0) return;
    p.painted += cells;
  }
  /** The special gauge fills as you land water on opponents. */
  chargeFor(p, hp) {
    if (!p || hp <= 0 || p.zombie || p.frog > 0 || p.bubble > 0 || this.gadgets.some(g => g.k === 'storm' && g.owner === p)) return;
    p.charge = Math.min(PLAYER.specialCells, p.charge + hp * PLAYER.chargePerHp * (this.surge() ? 1.25 : 1) * (ABILITY.chargeMul[p.char] || 1) * (p.perkFx?.chargeMul || 1));
  }

  /** Hoses and sprinklers: stand next to one to fill your tank fast. */
  stationAt(p) {
    for (const s of this.stations) if (Math.hypot(p.x - s.x, p.y - s.y) < PLAYER.stationRadius && (p.z || 0) < 1.5) return s;
    return null;
  }
  /** Where the ammo crates go: a depot at each base, and ammo drops out on each side (mirrored). */
  placeStations() {
    const w = this.world, out = [];
    this.nests.forEach((n, t) => out.push({ id: out.length, k: 'hose', t, x: (n.x + 0.5) * CELL, y: (n.y + 0.5) * CELL + NEST_RADIUS * CELL * 0.55 }));
    const open = (x, y) => {
      if (x < 2 || y < 2 || x >= w.w - 2 || y >= w.h - 2) return false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (y + dy) * w.w + x + dx; if (w.walls[i] || w.nest[i] || (w.upper && w.upper[i])) return false; }
      const j = (w.h - 1 - y) * w.w + (w.w - 1 - x);
      return !w.walls[j];
    };
    for (const [fx, fy] of [[0.3, 0.22], [0.3, 0.78]]) {
      const tx = Math.round(fx * w.w), ty = Math.round(fy * w.h);
      let spot = null;
      for (let r = 0; r < 20 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && open(tx + dx, ty + dy)) spot = [tx + dx, ty + dy];
      if (!spot) continue;
      for (const [cx, cy] of [spot, [w.w - 1 - spot[0], w.h - 1 - spot[1]]]) out.push({ id: out.length, k: 'sprinkler', t: -1, x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL });
    }
    return out;
  }

  // ---------------------------------------------------------------- damage
  shielded(target, fromX, fromY) {
    if (target.spawnShield > 0) return true;
    for (const q of this.players) {
      if (q.alive && q.bubble > 0 && q.squad === target.squad) {
        const r = SPECIALS.bubble.radius;
        const dIn = Math.hypot(target.x - q.x, target.y - q.y) < r;
        const srcOut = fromX === undefined || Math.hypot(fromX - q.x, fromY - q.y) > r;
        if (dIn && srcOut) return true;
      }
    }
    return false;
  }

  damage(target, amount, attacker, fromX, fromY) {
    if (!target.alive || this.state !== 'play') return;
    if (attacker && attacker.squad === target.squad) return;
    if (this.shielded(target, fromX, fromY)) return;
    if (attacker?.buff?.effect === 'power') amount *= this.itemDef.dmgMul;
    if (attacker?.bot && !target.bot) amount *= 0.8;   // bots hit humans a bit softer
    if (attacker?.zombie) amount *= ZOMBIE.dmgMul;     // zombies need to get up close and stay there
    if (target.frog > 0) amount *= 0.3;
    amount *= target.perkFx?.dmgTakenMul || 1;          // Raincoat perk
    // Shelby's Can Armor: tougher while standing still.
    if (ABILITY.armorStill[target.char] && target.form === 0 && Math.hypot(target.vx, target.vy) < 0.3) amount *= ABILITY.armorStill[target.char];
    this.chargeFor(attacker, Math.min(amount, target.hp));
    target.hp -= amount;
    target.lastHurt = this.tick;
    if (attacker && amount >= 3 && (target._hitT || 0) + 4 <= this.tick) { target._hitT = this.tick; this.events.push({ e: 'hit', k: attacker.id, v: target.id, d: Math.round(amount) }); }
    if (target.hp <= 0) this.splat(target, attacker);
  }

  splat(target, attacker) {
    target.alive = false;
    target.hp = 0;
    target.deaths++;
    target.respawn = target.zombie ? ZOMBIE.respawnTicks : RESPAWN_TICKS + (ABILITY.respawnTicks[target.char] || 0) + (target.perkFx?.respawnTicks || 0);
    target.frog = 0; target.bubble = 0; target.buff = null; target.speedMul = 1;
    const team = attacker ? attacker.team : 1 - target.team;
    this.credit(attacker, this.paint(target.x, target.y, 4, team));
    // Dex's Water Bomb: bursts like a water balloon, splashing kids nearby.
    if (target.char === 'dex' && this.state === 'play') this.explode(target.x, target.y, 6, target.team, target, 45);
    if (attacker) attacker.splats++;
    target.streak = 0; target.giant = 0;
    this.events.push({ e: 'splat', x: r2(target.x), y: r2(target.y), t: team, v: target.id, k: attacker ? attacker.id : 0 });
    if (attacker && attacker.squad !== target.squad && this.state === 'play') this.addStreak(attacker);   // after the soak, so its callout wins
    if (this.state === 'play') this.scoreSoak(target, attacker);
  }

  // ---------------------------------------------------------------- streaks
  /** One more soak in a row. At 3, 5 and 7 the reward kicks in straight away. */
  addStreak(p) {
    if (p.zombie) return;
    p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak);
    const s = STREAKS.find(x => x.at === p.streak);
    if (!s) return;
    this.events.push({ e: 'streak', p: p.id, k: s.k, n: p.streak });
    if (s.k === 'turret') {
      this.gadgets = this.gadgets.filter(g => !(g.k === 'turret' && g.owner === p));
      this.gadgets.push({ id: this.nextEnt++, k: 'turret', owner: p, team: p.team, x: p.x, y: p.y, life: STREAK.turretLife, cd: 0, a: p.a });
    } else if (s.k === 'airstrike') {
      // A line of balloons along your aim, landing one after another.
      const dist = Math.max(120, Math.min(300, p.input.d || 220)), ca = Math.cos(p.a), sa = Math.sin(p.a);
      for (let i = 0; i < STREAK.strikeBalloons; i++) {
        const f = i / (STREAK.strikeBalloons - 1), along = dist * (0.55 + f * 0.9), side = (i % 2 ? 1 : -1) * (12 + (i % 3) * 10);
        const t = this.clampToArena(p.x + ca * along - sa * side, p.y + sa * along + ca * side);
        this.projectiles.push({ id: this.nextEnt++, k: 'drop', owner: p, team: p.team, x: t.x, y: t.y, wait: 12 + i * 5, t: 0, dur: STREAK.strikeFall, z: 160 });
      }
    } else if (s.k === 'soaker') {
      p.giant = STREAK.soakerTicks;
    }
  }

  stepTurret(g) {
    if (g.cd > 0) { g.cd--; return; }
    let best = null, bd = STREAK.turretRange;
    for (const q of this.players) {
      if (!q.alive || q.squad === sqOf(g)) continue;
      const d = Math.hypot(q.x - g.x, q.y - g.y);
      if (d < bd && !this.blocked(g.x, g.y, q.x, q.y)) { bd = d; best = q; }
    }
    if (!best) { g.a += 0.08; return; }
    g.cd = STREAK.turretEvery;
    const gun = STREAK.turretGun, ang = Math.atan2(best.y - g.y, best.x - g.x) + (Math.random() - 0.5) * 0.12;
    g.a = ang;
    this.projectiles.push({
      id: this.nextEnt++, k: gun.proj, owner: g.owner, team: g.team, g: gun, sx: g.x, sy: g.y,
      x: g.x + Math.cos(ang) * 10, y: g.y + Math.sin(ang) * 10, h: 2.2, h0: 2.2, hT: (best.z || 0) + 1.8, dT: Math.max(20, bd), trav: 10,
      vx: Math.cos(ang) * gun.speed, vy: Math.sin(ang) * gun.speed, left: gun.range,
    });
  }

  /** Is there a tall wall between two points? (turret line of sight) */
  blocked(x0, y0, x1, y1) {
    const w = this.world, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / CELL);
    for (let i = 1; i < n; i++) {
      const c = cellIndex(w, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
      if (c >= 0 && w.walls[c] && w.heights[c] > 2.5) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- modes
  /** A kid just got soaked: score it the way this mode does. */
  scoreSoak(target, attacker) {
    const r = this.rules, foe = attacker && attacker.squad !== target.squad;
    if (r === 'tdm' && foe) this.scores[attacker.team]++;
    else if (r === 'ffa' && foe) {
      if (this.ladder) {
        // Hand-Me-Downs: every couple of tags you're handed the next blaster on the pile.
        const main = LADDER[Math.min(LADDER.length - 1, Math.floor(attacker.splats / LADDER_TAGS))];
        if (main !== attacker.main) {
          // A new blaster comes with a full mag of its own: never half of the old one, never the old reload.
          attacker.main = main; attacker.cooldown = 8;
          attacker.ink = attacker.inkMax; attacker.reload = 0; attacker.reloadT = 0;
          this.events.push({ e: 'regun', p: attacker.id, main, n: LADDER.indexOf(main) });
        }
      }
      if (this.target && attacker.splats >= this.target) this.endMatch();
      return;
    }
    else if (r === 'hill') return;                                    // only holding the circle scores
    else if (r === 'confirm') {
      // The duck pops out where they got soaked; it floats there until someone grabs it.
      const d = { id: this.nextDuck++, x: target.x, y: target.y, t: target.team, life: DUCK.life };
      this.ducks.push(d);
      this.events.push({ e: 'duck', id: d.id, x: r2(d.x), y: r2(d.y), t: d.t });
    } else if (r === 'infected' && !target.zombie) {
      this.zombify(target, attacker);
      if (!this.players.some(p => !p.zombie)) this.endMatch();       // nobody left dry: the zombies win
      return;
    }
    if (this.target && (this.scores[0] >= this.target || this.scores[1] >= this.target)) this.endMatch();
  }

  /** Soggy Zombies: turn a kid. They keep their name and pet but roll a big soggy roller now. */
  zombify(p, by = null) {
    p.zombie = true; p.team = 1; p.squad = 1;
    p.main = ZOMBIE.main; p.maxHp = ZOMBIE.hp; p.speedMul = ZOMBIE.speed; p.charge = 0; p.buff = null;
    if (p.alive) p.hp = p.maxHp; else p.respawn = Math.min(p.respawn, ZOMBIE.respawnTicks);   // newly turned kids are back up fast
    if (by) by.infected++;
    this.events.push({ e: 'infect', v: p.id, k: by ? by.id : 0, main: p.main });
  }

  /** Quack Attack ducks: grab an opponent's duck to score, grab your own team's to deny it. */
  stepDucks() {
    for (let i = this.ducks.length - 1; i >= 0; i--) {
      const d = this.ducks[i];
      if (--d.life <= 0) { this.ducks.splice(i, 1); this.events.push({ e: 'duckGone', id: d.id }); continue; }
      for (const p of this.players) {
        if (!p.alive || (p.z || 0) > 6 || Math.hypot(p.x - d.x, p.y - d.y) > DUCK.radius + PLAYER.radius) continue;
        this.ducks.splice(i, 1);
        const scored = p.team !== d.t;
        if (scored) { this.scores[p.team]++; p.ducks++; } else p.saves++;
        this.events.push({ e: 'duckGot', id: d.id, p: p.id, c: scored ? 1 : 0, t: p.team });
        if (this.target && this.scores[p.team] >= this.target) this.endMatch();
        break;
      }
    }
  }

  /** Hill Yeah: the team with more kids standing in the circle holds it and scores a point a second. */
  stepHill() {
    const h = this.hill;
    if (this.tick > 0 && this.tick % HILL.moveEvery === 0 && this.duration - this.tick > 8 * TICK_RATE) {
      h.i = (h.i + 1) % this.hillSpots.length;
      const s = this.hillSpots[h.i];
      if (s.x !== h.x || s.y !== h.y) { h.x = s.x; h.y = s.y; h.t = -1; this.events.push({ e: 'hill', x: h.x, y: h.y, t: -1, mv: 1 }); }
    }
    const n = [0, 0];
    for (const p of this.players) if (p.alive && Math.hypot(p.x - h.x, p.y - h.y) <= h.r) { n[p.team]++; if (this.tick % TICK_RATE === 0) p.hillTime = (p.hillTime || 0) + 1; }
    const t = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : n[0] ? -2 : -1;      // -2 = contested, -1 = empty
    if (t !== h.t) { h.t = t; this.events.push({ e: 'hill', x: h.x, y: h.y, t }); }
    if (t >= 0 && this.tick % TICK_RATE === 0) {
      this.scores[t]++;
      if (this.target && this.scores[t] >= this.target) this.endMatch();
    }
  }

  /** Infected: the first zombie turns a few seconds after GO (a bot if there's one, so people get to run). */
  stepInfected() {
    // >= plus a flag: the first swamp thing always appears, even if that exact tick is ever skipped.
    if (this.infectedStarted || this.tick < ZOMBIE.firstAt) return;
    if (this.players.some(p => p.zombie)) { this.infectedStarted = true; return; }
    const pool = this.players.filter(p => p.alive);
    const bots = pool.filter(p => p.bot);
    const from = bots.length && Math.random() < 0.7 ? bots : pool;
    const pick = from[Math.floor(Math.random() * from.length)];
    if (pick) { this.zombify(pick); this.infectedStarted = true; }
  }

  /** Live scores for the HUD race bars: team totals, survivors/zombies, or everyone's soaks in free-for-all. */
  liveScores() {
    if (this.rules === 'ffa') return this.players.map(p => p.splats);
    if (this.rules === 'infected') { const z = this.players.filter(p => p.zombie).length; return [this.players.length - z, z]; }
    return this.scores;
  }

  /** Final whistle (time's up, or someone reached the target): freeze, show the score, then results. */
  endMatch() {
    if (this.state !== 'play') return;
    this.state = 'judging';
    this.judgeEnd = this.tick + JUDGE_SECONDS * TICK_RATE;
    this.result = this.score();
    this.events.push({ e: 'freeze', sc: this.result.scores, win: this.result.winner, top: this.result.top });
    this.broadcastSnapshot();
  }

  explode(x, y, radiusCells, team, owner, dmgCenter, blastPx) {
    this.credit(owner, this.paint(x, y, radiusCells, team));
    const reach = blastPx || radiusCells * CELL, sq = owner ? owner.squad : team;
    for (const q of this.players) {
      if (!q.alive || q.squad === sq) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < reach + PLAYER.radius) this.damage(q, dmgCenter * (1 - 0.5 * Math.min(1, d / reach)), owner, x, y);
    }
    for (const o of this.objs) if (o.hp > 0 && Math.hypot(o.x - x, o.y - y) < reach + o.r) this.hurtObj(o, dmgCenter * 0.6, owner, team);
    this.events.push({ e: 'boom', x: r2(x), y: r2(y), r: reach, t: team });
  }

  // ---------------------------------------------------------------- barrels & totem
  /** A shot at (x, y, height h): does it hit a barrel or the totem? */
  hitObj(x, y, h, amount, owner, team) {
    for (const o of this.objs) {
      if ((o.hp <= 0 && o.t === 'barrel') || h > o.tall || Math.hypot(x - o.x, y - o.y) > o.r) continue;
      this.hurtObj(o, amount, owner, team);
      return true;
    }
    return false;
  }

  hurtObj(o, amount, by, team) {
    if (o.hp <= 0 || this.state !== 'play' || (o.t === 'totem' && o.capT > 0)) return;
    o.hp -= amount; o.team = team; o.by = by || null;
    if (o.hp > 0) { if ((o.hitT || 0) + 5 <= this.tick) { o.hitT = this.tick; this.events.push({ e: 'objHit', id: o.id, t: team }); } return; }
    o.hp = 0;
    if (o.t === 'barrel') {
      o.respawn = 25 * TICK_RATE;
      this.events.push({ e: 'objBoom', id: o.id, x: r2(o.x), y: r2(o.y), t: team });
      this.explode(o.x, o.y, 7, team, o.by, 65, 5.2 * CELL);
    } else {
      o.capT = 15 * TICK_RATE; o.capTeam = team;
      this.events.push({ e: 'totem', id: o.id, t: team, p: o.by ? o.by.id : 0 });
    }
  }

  stepObjects() {
    for (const o of this.objs) {
      if (o.t === 'barrel' && o.hp <= 0 && o.respawn > 0 && --o.respawn === 0) { o.hp = o.max; o.team = -1; o.by = null; this.events.push({ e: 'objBack', id: o.id }); }
      if (o.t === 'totem' && o.capT > 0) {
        o.capT--;
        if (this.tick % 2 === 0) {                  // the sprinkler rains the owner's paint around the plaza
          const a = Math.random() * Math.PI * 2, d = (0.25 + Math.sqrt(Math.random()) * 0.75) * 10 * CELL;
          const n = this.paint(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 1.7, o.capTeam);
          if (o.by && o.by.team === o.capTeam) this.credit(o.by, n);
        }
        if (o.capT === 0) { o.hp = o.max; o.capTeam = -1; o.team = -1; o.by = null; this.events.push({ e: 'totemReset', id: o.id }); }
      }
    }
  }

  // ---------------------------------------------------------------- tick
  step() {
    if (this.state === 'done') return;
    if (this.emptyDeadline && Date.now() > this.emptyDeadline && this.players.every(q => !q.conn)) {
      this.state = 'done'; this.onEnd?.(this); return;
    }
    if (this.state === 'countdown') {
      // Everyone stays put; inputs are dropped (but acknowledged) until GO.
      for (const p of this.players) if (p.inQ?.length) { p.lastSeq = p.inQ[p.inQ.length - 1].seq; p.inQ.length = 0; }
      this.cdTick = (this.cdTick || 0) + 1;
      if (--this.cdLeft <= 0) { this.state = 'play'; this.events.push({ e: 'go' }); this.broadcastSnapshot(); }
      else if (this.cdTick % SNAPSHOT_EVERY === 0) this.broadcastSnapshot();
      return;
    }
    this.tick++;
    if (this.state === 'judging') {
      if (this.tick >= this.judgeEnd) this.finish();
      else if ((this.tick % SNAPSHOT_EVERY) === 0) this.broadcastSnapshot();
      return;
    }

    this.stepItem();
    if (this.tick % DRY_EVERY === 0) this.stepDrying();
    for (const p of this.players) {
      if (p.bot) p.brain.think();
      this.stepPlayer(p);
    }
    this.stepProjectiles();
    this.stepGadgets();
    if (this.objs.length) this.stepObjects();
    this.career?.step();
    if (this.tick % 60 === 0) this.stepHandicap();
    if (!this.career) this.stepCans();
    if (this.ducks.length) this.stepDucks();
    if (this.rules === 'infected') this.stepInfected();
    if (this.hill) this.stepHill();

    // Tied at the buzzer in a team mode: sudden death. The next point wins it.
    if (this.overtime && this.scores[0] !== this.scores[1]) this.endMatch();
    if (this.tick >= this.duration) {
      const team = this.rules === 'tdm' || this.rules === 'confirm' || this.rules === 'hill';
      if (team && !this.overtime && this.scores[0] === this.scores[1] && this.scores[0] > 0) {   // a dead 0-0 lobby just ends
        this.overtime = true; this.duration += OVERTIME_SECONDS * TICK_RATE;
        this.events.push({ e: 'overtime' });
      } else this.endMatch();
    }
    if (this.state === 'play' && this.tick % SNAPSHOT_EVERY === 0) this.broadcastSnapshot();
  }

  stepPlayer(p) {
    // Movement is applied once per input actually received (exactly like the
    // client's prediction), never extrapolated from a stale input. That keeps
    // the player's own screen in agreement with the server even when inputs
    // arrive in bursts (phones, throttled tabs, flaky Wi-Fi), so no shaking.
    // A token bucket caps the average at one input per tick, so flooding
    // inputs can't be used as a speed hack.
    let moves = [];
    if (p.bot) moves = [p.input];
    else {
      p.inTokens = Math.min(6, (p.inTokens ?? 3) + 1);
      if (p.inQ.length > 12) p.inQ.splice(0, p.inQ.length - 12);
      // A backlog that sticks around is pure input lag: the bucket hands out one input a tick, so a
      // queue built up at the start, after a hiccup, or by a client clock running a hair fast never
      // drained, and every move and shot landed 6+ ticks late. If more than 2 inputs have been
      // waiting for half a second, drop the oldest one every 5 ticks until it's back to 2. One input
      // at a time keeps each correction on the player's screen under 3 px (invisible once smoothed);
      // no extra movement, so still no speed hack. Any jump/secondary/special press is kept.
      p.backlogT = p.inQ.length > 2 ? (p.backlogT || 0) + 1 : 0;
      if (p.backlogT >= 15) {
        const [old] = p.inQ.splice(0, 1), next = p.inQ[0];
        next.sb = next.sb || old.sb; next.sp = next.sp || old.sp; next.j = next.j || old.j; next.r = next.r || old.r;   // never the trigger: that dart was fired on the dropped input
        p.backlogT = 10;
      }
      while (p.inQ.length && p.inTokens >= 1 && moves.length < 4) { moves.push(p.inQ.shift()); p.inTokens--; }
      if (moves.length) {
        // Never lose a sub/special press from any input in the batch.
        const last = moves[moves.length - 1];
        last.sb = moves.some(m => m.sb); last.sp = moves.some(m => m.sp);
        p.input = last;
      }
    }
    const inp = p.input;
    p.lastSeq = inp.seq;
    if (!p.alive) {
      if (--p.respawn <= 0) this.spawn(p, true);
      return;
    }
    if (p.spawnShield > 0) p.spawnShield--;
    p.a = inp.a;

    if (!moves.length) { p.vx = 0; p.vy = 0; }
    if (p.giant > 0) { p.giant--; p.ink = p.inkMax; p.reload = 0; }
    // Each input is one ordered unit, exactly as the shooter's own screen predicts it: move, then
    // pull the trigger from THAT position with that input's sprint state and ammo-crate reach
    // (stepTrigger in shared/sim.js). So when inputs arrive in a bunch, every dart still leaves from
    // where the player was on that input, and a reload runs at the right speed for each one.
    // Empty mag, R, or a long pause starts a reload; no firing until it's done. An ammo crate reloads
    // twice as fast (and tops you up as soon as you stop shooting there).
    const frog = p.frog > 0, gm = MAINS[p.main], surgeMul = this.surge() ? 1.2 : 1;
    const free = p.giant > 0 || p.buff?.effect === 'ink';
    for (const mv of moves) {
      const dashBefore = p.dashT;
      stepMoveState(this.world, p, mv);
      if (p.dashT > dashBefore) this.events.push({ e: 'dash', v: p.id, x: Math.round(p.x), y: Math.round(p.y) });
      const padBefore = p.padCd || 0;
      stepMovement(this.world, p, mv);
      if ((p.padCd || 0) > padBefore) this.events.push({ e: 'pad', p: p.id, id: p.padHit });
      ejectFromWalls(this.world, p);
      if (frog) continue;
      const station = !!this.stationAt(p), now = p.bot ? this.tick : mv.seq;
      const next = gm.kind === 'roller' ? (Math.hypot(p.vx, p.vy) > 0.5 ? gm.cost : gm.flickCost) : gm.cost;
      const ev = stepTrigger(p, mv, {
        g: gm, inkMax: p.inkMax, now, rate: (station ? PLAYER.stationReloadMul : 1) * surgeMul, station, form: p.form, free, next,
        fire: () => { p.input = mv; p.a = mv.a; p.spawnShield = 0; this.fireMain(p); },
      });
      if (ev) this.events.push({ e: 'reload', p: p.id, s: ev === 1 ? 1 : 0 });
    }
    if (frog) { if (p.cooldown > 0) p.cooldown--; p.reload = 0; this.stepFrog(p); }
    else { p.input = inp; p.a = inp.a; if (free) { p.ink = p.inkMax; p.reload = 0; } }

    // Drying off: a while after the last hit, the soak meter drains.
    if (this.tick - p.lastHurt > PLAYER.regenDelay * (ABILITY.regenDelayMul[p.char] || 1) && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + PLAYER.regenRate * (ABILITY.regenRateMul[p.char] || 1));
    }

    // Jelly's Glow Sting: enemies right next to her get stung.
    if (p.char === 'luna' && !isSubmerged(this.world, p)) {
      for (const q of this.players)
        if (q.alive && q.squad !== p.squad && Math.hypot(q.x - p.x, q.y - p.y) < ABILITY.stingRange) this.damage(q, ABILITY.stingDps, p, p.x, p.y);
    }

    if (p.buff?.effect === 'skates' && Math.hypot(p.vx, p.vy) > 0.5) this.credit(p, this.paint(p.x, p.y, 1.8, p.team));

    if (p.bubble > 0) p.bubble--;

    // Sub & special trigger on press (edge).
    if (inp.sb && !p.prevSb && p.form !== 1 && p.frog <= 0) this.useSub(p);
    if (inp.sp && !p.prevSp && p.charge >= PLAYER.specialCells) this.useSpecial(p);
    p.prevSb = inp.sb; p.prevSp = inp.sp; p.prevF = inp.f;
  }

  fireMain(p) {
    const g = p.giant > 0 ? GIANT_SOAKER : MAINS[p.main];
    if (g.kind === 'roller') {
      const moving = Math.hypot(p.vx, p.vy) > 0.5;
      if (moving && p.ink >= g.cost - INK_EPS) {
        p.ink -= g.cost;
        const ang = Math.atan2(p.vy, p.vx);
        const fx = p.x + Math.cos(ang) * 12, fy = p.y + Math.sin(ang) * 12;
        this.credit(p, this.paint(fx, fy, g.width * this.splashMul(p), p.team));
        for (const q of this.players) {
          if (q.alive && q.squad !== p.squad && Math.hypot(q.x - fx, q.y - fy) < g.width * CELL + PLAYER.radius)
            this.damage(q, g.rollDamage, p, fx, fy);
        }
        return;
      }
      if (!moving && !p.zombie && p.cooldown <= 0 && p.ink >= g.flickCost - INK_EPS) {   // zombies can't flick: they have to catch you
        p.ink -= g.flickCost;
        p.cooldown = g.cooldown;
        const half = (g.fan - 1) / 2;
        for (let k = -half; k <= half; k++) this.spawnShot(p, g, p.a + k * g.fanStep, g.range * this.rangeMul(p) * (1 - Math.abs(k) * 0.12));
      }
      return;
    }
    if (p.cooldown > 0 || p.ink < g.cost - INK_EPS) return;
    p.ink = Math.max(0, p.ink - g.cost);
    p.cooldown = g.cooldown;
    if (g.kind === 'lob') {
      const range = g.range * this.rangeMul(p);
      const dist = Math.max(40, Math.min(range, p.input.d || range));
      const { x: tx, y: ty } = this.clampToArena(p.x + Math.cos(p.a) * dist, p.y + Math.sin(p.a) * dist);
      this.projectiles.push({
        id: this.nextEnt++, k: 'lob', owner: p, team: p.team, g,
        x: p.x, y: p.y, sx: p.x, sy: p.y, tx, ty, t: 0, dur: Math.max(10, Math.round(dist / g.speed)),
      });
      return;
    }
    // People: spread comes from the input's number so their own screen can draw the same dart
    // straight away (see shotRoll). Bots: plain random.
    const roll = p.bot || !p.input?.seq ? Math.random() : shotRoll(p.input.seq);
    const pr = this.spawnShot(p, g, p.a + (roll - 0.5) * 2 * g.spread, g.range * this.rangeMul(p));
    if (pr && !(p.giant > 0)) { pr.mine = true; pr.seq = p.input?.seq || 0; }   // the shooter's screen already shows this one (fired on input #seq)
  }

  spawnShot(p, g, ang, range) {
    // Darts fly where you point them: when the client sends its pitch, the dart follows the
    // crosshair exactly (the client already solved the aim), so what you predicted is what the
    // server flies. Bots and old clients send no pitch and keep the soft lock-on.
    const h0 = (p.z || 0) + 1.8;
    const pt = typeof p.input?.pt === 'number' ? p.input.pt : null;
    let hT = h0 > 3 ? 1.4 : h0, dT = range, best = Infinity;
    if (pt === null) for (const q of this.players) {
      if (!q.alive || q.squad === p.squad) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > range * 1.05 || d < 12 || d >= best) continue;
      let da = Math.atan2(q.y - p.y, q.x - p.x) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.22) continue;
      best = d; hT = (q.z || 0) + 1.8; dT = d;
    }
    const pr = {
      id: this.nextEnt++, k: g.proj, owner: p, team: p.team, g,
      x: p.x + Math.cos(ang) * 10, y: p.y + Math.sin(ang) * 10, h: h0, h0, trav: 10,
      vx: Math.cos(ang) * g.speed, vy: Math.sin(ang) * g.speed, left: range,
    };
    if (pt === null) { pr.hT = hT; pr.dT = Math.max(20, dT); }
    else pr.sl = Math.tan(pt);
    this.projectiles.push(pr);
    return pr;
  }

  useSub(p) {
    const s = { ...SUBS[p.sub], cost: SUBS[p.sub].cost * (ABILITY.subCostMul[p.char] || 1) };
    if (p.ink < s.cost) return;
    if (p.sub === 'sprinkler') {
      // Only one active sprinkler per player.
      this.gadgets = this.gadgets.filter(g => !(g.k === 'sprinkler' && g.owner === p));
      this.gadgets.push({ id: this.nextEnt++, k: 'sprinkler', owner: p, team: p.team, x: p.x, y: p.y, life: s.life });
    } else if (p.sub === 'balloon') {
      this.projectiles.push({
        id: this.nextEnt++, k: 'balloon', owner: p, team: p.team, s,
        x: p.x, y: p.y, vx: Math.cos(p.a) * s.speed, vy: Math.sin(p.a) * s.speed, life: s.fuse,
      });
    } else if (p.sub === 'beetle') {
      this.projectiles.push({
        id: this.nextEnt++, k: 'beetle', owner: p, team: p.team, s,
        x: p.x, y: p.y, vx: Math.cos(p.a) * s.speed, vy: Math.sin(p.a) * s.speed, life: s.life,
      });
    }
    p.ink -= s.cost;
    this.events.push({ e: 'sub', x: r2(p.x), y: r2(p.y), t: p.team });
  }

  useSpecial(p) {
    p.charge = 0;
    p.specials++;
    const sp = SPECIALS[p.special];
    if (p.special === 'storm') {
      const dist = Math.min(sp.range, p.input.d || sp.range);
      const t = this.clampToArena(p.x + Math.cos(p.a) * dist, p.y + Math.sin(p.a) * dist);
      this.gadgets.push({ id: this.nextEnt++, k: 'storm', owner: p, team: p.team, x: t.x, y: t.y, life: sp.duration });
    } else if (p.special === 'bubble') {
      p.bubble = sp.duration;
    } else if (p.special === 'frog') {
      p.frog = sp.duration; p.stompCd = 10; p.form = 0;
    }
    this.events.push({ e: 'special', x: r2(p.x), y: r2(p.y), t: p.team, k: p.special, v: p.id });
  }

  stepFrog(p) {
    const sp = SPECIALS.frog;
    p.frog--;
    p.ink = p.inkMax;
    this.credit(p, this.paint(p.x, p.y, 1.5, p.team));
    if (p.stompCd > 0) p.stompCd--;
    if (p.input.f && p.stompCd <= 0) {
      p.stompCd = sp.stompEvery;
      const x = p.x + Math.cos(p.a) * 40, y = p.y + Math.sin(p.a) * 40;
      this.explode(x, y, sp.radius, p.team, p, sp.damage);
    }
  }

  stepProjectiles() {
    const w = this.world;
    const keep = [];
    for (const pr of this.projectiles) {
      let alive = true;
      if (pr.k === 'shot' || pr.k === 'blob' || pr.k === 'stream' || pr.k === 'bubble') {
        const g = pr.g;
        const sub = Math.max(2, Math.ceil(g.speed / 5));          // small steps: fast darts never skip through a thin wall
        for (let s = 0; s < sub && alive; s++) {
          pr.x += pr.vx / sub; pr.y += pr.vy / sub;
          pr.left -= g.speed / sub;
          if (pr.dT) { pr.trav += g.speed / sub; pr.h = Math.max(1, pr.h0 + (pr.hT - pr.h0) * (pr.trav / pr.dT)); }
          else if (pr.sl !== undefined) {
            pr.trav += g.speed / sub;
            const u = pr.trav / CELL;
            pr.h = pr.h0 + pr.sl * u - 0.0016 * u * u;
            if (pr.h < 0.2) {                                   // nosed into the floor
              this.credit(pr.owner, this.paint(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team));
              alive = false; break;
            }
          }
          const ci = cellIndex(w, pr.x, pr.y);
          // Blocked by enemy bubble shields.
          if (this.hitsEnemyBubble(pr)) { alive = false; break; }
          if (this.objs.length && this.hitObj(pr.x, pr.y, pr.h ?? 1.8, g.damage, pr.owner, pr.team)) {
            this.credit(pr.owner, this.paint(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team));
            alive = false; break;
          }
          if (ci < 0 || (w.walls[ci] && w.heights[ci] > (pr.h ?? 1.8))) {
            this.credit(pr.owner, this.paint(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team));
            if (g.blast) this.explode(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team, pr.owner, g.blastDamage, g.blast);
            alive = false; break;
          }
          for (const q of this.players) {
            if (!q.alive || q.squad === sqOf(pr)) continue;
            if (Math.hypot(q.x - pr.x, q.y - pr.y) < PLAYER.radius + 3 && Math.abs((pr.h ?? 1.8) - ((q.z || 0) + 1.8)) < 2.6) {
              this.damage(q, g.damage, pr.owner, pr.sx ?? pr.owner.x, pr.sy ?? pr.owner.y);
              this.credit(pr.owner, this.paint(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team));
              if (g.blast) this.explode(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team, pr.owner, 0, g.blast);
              alive = false; break;
            }
          }
          if (alive && pr.left <= 0) {
            this.credit(pr.owner, this.paint(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team));
            if (g.blast) this.explode(pr.x, pr.y, g.splash * this.splashMul(pr.owner), pr.team, pr.owner, g.blastDamage, g.blast);
            alive = false;
          }
        }
        if (alive && g.trail && this.tick % 2 === 0) this.credit(pr.owner, this.paint(pr.x, pr.y, 0.9, pr.team));
      } else if (pr.k === 'lob') {
        pr.t++;
        const t = pr.t / pr.dur;
        pr.x = pr.sx + (pr.tx - pr.sx) * t;
        pr.y = pr.sy + (pr.ty - pr.sy) * t;
        pr.z = Math.sin(Math.PI * t) * 40;
        if (pr.t >= pr.dur) {
          this.explode(pr.x, pr.y, pr.g.splash * this.splashMul(pr.owner), pr.team, pr.owner, pr.g.blastDamage, pr.g.blast);
          alive = false;
        }
      } else if (pr.k === 'balloon') {
        pr.life--;
        pr.vx *= 0.97; pr.vy *= 0.97;
        const nx = pr.x + pr.vx, ny = pr.y + pr.vy;
        const cx = cellIndex(w, nx, pr.y), cy = cellIndex(w, pr.x, ny);
        if (cx < 0 || w.walls[cx]) pr.vx = -pr.vx * 0.8; else pr.x = nx;
        if (cy < 0 || w.walls[cy]) pr.vy = -pr.vy * 0.8; else pr.y = ny;
        if (pr.life <= 0) {
          this.explode(pr.x, pr.y, pr.s.radius * this.splashMul(pr.owner), pr.team, pr.owner, pr.s.damage);
          alive = false;
        }
      } else if (pr.k === 'beetle') {
        pr.life--;
        const nx = pr.x + pr.vx, ny = pr.y + pr.vy;
        const ci = cellIndex(w, nx, ny);
        if (ci < 0 || w.walls[ci]) {
          // Turn along the wall.
          const ang = Math.atan2(pr.vy, pr.vx) + Math.PI / 2;
          pr.vx = Math.cos(ang) * pr.s.speed; pr.vy = Math.sin(ang) * pr.s.speed;
        } else { pr.x = nx; pr.y = ny; }
        this.credit(pr.owner, this.paint(pr.x, pr.y, 1.6, pr.team));
        const near = this.players.some(q => q.alive && q.squad !== sqOf(pr) && Math.hypot(q.x - pr.x, q.y - pr.y) < 26);
        if (near || pr.life <= 0) {
          this.explode(pr.x, pr.y, pr.s.radius * this.splashMul(pr.owner), pr.team, pr.owner, pr.s.damage);
          alive = false;
        }
      }
      if (pr.k === 'drop') {
        // Airstrike balloon: waits its turn, then falls out of the sky and bursts.
        if (pr.wait > 0) { pr.wait--; keep.push(pr); continue; }
        pr.t++;
        pr.z = 160 * (1 - pr.t / pr.dur) ** 1.6;
        if (pr.t >= pr.dur) { this.explode(pr.x, pr.y, STREAK.strikeRadius, pr.team, pr.owner, STREAK.strikeDamage); alive = false; }
      }
      if (pr.k === 'bowl') {
        // Lucky Bowling Ball: rolls straight, paints a wide lane, splats on contact, bounces off walls.
        pr.life--;
        const nx = pr.x + pr.vx, ny = pr.y + pr.vy;
        const cxI = cellIndex(w, nx, pr.y), cyI = cellIndex(w, pr.x, ny);
        let bounced = false;
        if (cxI < 0 || w.walls[cxI]) { pr.vx = -pr.vx; bounced = true; } else pr.x = nx;
        if (cyI < 0 || w.walls[cyI]) { pr.vy = -pr.vy; bounced = true; } else pr.y = ny;
        if (bounced && --pr.bounces < 0) pr.life = 0;
        this.credit(pr.owner, this.paint(pr.x, pr.y, 3.2, pr.team));
        for (const q of this.players) {
          if (!q.alive || q.squad === sqOf(pr) || pr.hit.has(q.id)) continue;
          if (Math.hypot(q.x - pr.x, q.y - pr.y) < 18 + PLAYER.radius) { pr.hit.add(q.id); this.damage(q, 150, pr.owner, pr.x, pr.y); }
        }
        if (pr.life <= 0) { this.explode(pr.x, pr.y, 5, pr.team, pr.owner, 60); alive = false; }
      } else if (pr.k === 'firework') {
        pr.t++;
        const t = pr.t / pr.dur;
        pr.x = pr.sx + (pr.tx - pr.sx) * t; pr.y = pr.sy + (pr.ty - pr.sy) * t;
        pr.z = Math.sin(Math.PI * t * 0.5) * 70;
        if (pr.t >= pr.dur) { this.explode(pr.x, pr.y, 10, pr.team, pr.owner, 110, 80); alive = false; }
      }
      if (alive) keep.push(pr);
    }
    this.projectiles = keep;
  }

  hitsEnemyBubble(pr) {
    for (const q of this.players) {
      if (q.alive && q.bubble > 0 && q.squad !== sqOf(pr) &&
          Math.hypot(pr.x - q.x, pr.y - q.y) < SPECIALS.bubble.radius) return true;
    }
    return false;
  }

  stepGadgets() {
    const keep = [];
    for (const g of this.gadgets) {
      g.life--;
      if (g.k === 'sprinkler') {
        if (this.tick % 4 === 0) {
          const ang = Math.random() * Math.PI * 2, d = Math.random() * SUBS.sprinkler.radius * CELL;
          this.credit(g.owner, this.paint(g.x + Math.cos(ang) * d, g.y + Math.sin(ang) * d, 1.5, g.team));
        }
        for (const q of this.players)
          if (q.alive && q.squad !== sqOf(g) && Math.hypot(q.x - g.x, q.y - g.y) < 40) this.damage(q, 1.2, g.owner, g.x, g.y);
      } else if (g.k === 'turret') {
        this.stepTurret(g);
      } else if (g.k === 'storm') {
        const R = SPECIALS.storm.radius * CELL;
        for (let k = 0; k < 3; k++) {
          const ang = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * R;
          this.credit(g.owner, this.paint(g.x + Math.cos(ang) * d, g.y + Math.sin(ang) * d, 1.4, g.team));
        }
        for (const q of this.players)
          if (q.alive && q.squad !== sqOf(g) && Math.hypot(q.x - g.x, q.y - g.y) < R) this.damage(q, 1.6, g.owner, g.x, g.y);
      }
      if (g.life > 0) keep.push(g);
    }
    this.gadgets = keep;
  }

  // ---------------------------------------------------------------- scoring
  score() {
    const r = this.rules;
    let scores = this.scores.slice(), winner, top = [];
    // Free-for-all places: most soaks first (fewest times soaked breaks ties).
    const ranked = this.players.slice().sort((a, b) => b.splats - a.splats || a.deaths - b.deaths);
    const place = new Map();
    ranked.forEach((p, i) => place.set(p.id, i > 0 && ranked[i - 1].splats === p.splats && ranked[i - 1].deaths === p.deaths ? place.get(ranked[i - 1].id) : i + 1));
    if (r === 'ffa') {
      winner = -1;
      top = ranked.filter(p => place.get(p.id) === 1).map(p => p.id);
      scores = [ranked[0]?.splats || 0, ranked[1]?.splats || 0];
    } else if (r === 'infected') {
      const dry = this.players.filter(p => !p.zombie);
      scores = [dry.length, this.players.length - dry.length];
      winner = dry.length ? 0 : 1;
      // Survivors win as a group; when the swamp wins, its best spreaders take the podium.
      top = dry.length ? dry.map(p => p.id)
        : this.players.slice().sort((a, b) => (b.infected || 0) - (a.infected || 0) || b.splats - a.splats).slice(0, 3).map(p => p.id);
    } else winner = scores[0] === scores[1] ? -1 : scores[0] > scores[1] ? 0 : 1;
    const wonBy = p => (r === 'ffa' ? place.get(p.id) === 1 : r === 'infected' ? (winner === 0 ? !p.zombie : p.zombie) : winner === p.team);
    // Per-match medals.
    const best = (key, min) => {
      const top = Math.max(...this.players.map(p => p[key]));
      return top >= min ? this.players.filter(p => p[key] === top).map(p => p.id) : [];
    };
    const medals = {
      topPainter: best('painted', 1),
      splatMaster: best('splats', 2),
      duckHunter: best('ducks', 3),
      specialist: best('specials', 2),
      survivor: this.players.filter(p => p.deaths === 0 && p.painted > 200).map(p => p.id),
    };
    return {
      scores, winner, top, rules: r, target: this.target, mode: this.mode, stage: this.stage.id, stageName: this.stage.name,
      percent: scores,                                   // older clients read this
      events: this.seasonal.map(e => ({ id: e.id, year: e.year })),
      players: this.players.map(p => ({
        id: p.id, name: p.name, team: p.team, bot: p.bot && !p.disconnected,
        painted: p.painted, splats: p.splats, deaths: p.deaths, specials: p.specials, ducks: p.ducks, saves: p.saves, hill: p.hillTime || 0, zombie: !!p.zombie, bestStreak: p.bestStreak,
        main: p.main, char: p.char, hat: p.hat, outfit: p.outfit, pet: p.pet, place: place.get(p.id),
        won: wonBy(p), draw: r !== 'ffa' && r !== 'infected' && winner === -1,
        medals: Object.keys(medals).filter(k => medals[k].includes(p.id)),
      })),
    };
  }

  // ---------------------------------------------------------------- networking
  initMessage(forPlayer) {
    return {
      t: 'start',
      matchId: this.id, mode: this.mode, rules: this.rules, target: this.target,
      ducks: this.ducks.map(d => [d.id, Math.round(d.x), Math.round(d.y), d.t]),
      item: this.itemDef, itemSpot: this.itemSpot,
      hill: this.hill ? { x: this.hill.x, y: this.hill.y, r: this.hill.r, t: this.hill.t } : undefined,
      ladder: this.ladder ? LADDER : undefined, overtime: this.overtime || undefined,
      stage: { id: this.stage.id, name: this.stage.name, theme: this.stage.theme },
      outfit: this.outfit,
      w: this.world.w, h: this.world.h, cell: CELL,
      walls: toB64(this.world.walls),
      paint: toB64(this.world.paint),
      nests: this.nests,
      stations: this.stations.map(st => ({ id: st.id, k: st.k, t: st.t, x: Math.round(st.x), y: Math.round(st.y) })),
      colors: this.colors,
      liquid: this.liquid,
      weather: this.weather,
      duration: this.duration, tick: this.tick, cd: this.cdLeft,
      career: this.career ? this.career.view() : undefined,
      cans: this.career ? undefined : this.cans.map(c => [c.id, Math.round(c.x), Math.round(c.y)]),
      you: forPlayer.id,
      players: this.players.map(p => ({
        id: p.id, name: p.name, team: p.team, squad: p.squad, zombie: !!p.zombie, bot: p.bot, main: p.main, sub: p.sub, special: p.special, char: p.char,
        hat: p.hat, outfit: p.outfit, wrap: p.wrap, pet: p.pet, perk: p.perk,
      })),
    };
  }

  broadcastSnapshot() {
    const pd = this.paintDiff; this.paintDiff = [];
    const ev = this.events; this.events = [];
    const left = Math.max(0, this.duration - this.tick);
    const proj = this.projectiles.filter(pr => !(pr.wait > 0)).map(pr =>
      [pr.id, pr.k, r2(pr.x), r2(pr.y), pr.team, pr.z ? Math.round(pr.z) : 0, pr.h ? r2(pr.h) : 0, pr.mine ? pr.owner.id : 0, pr.mine ? pr.seq : 0]);
    const gad = this.gadgets.map(g => [g.id, g.k, r2(g.x), r2(g.y), g.team, g.life, g.k === 'turret' ? Math.round(g.a * 100) / 100 : 0]);
    const sc = this.liveScores();
    const ob = this.objs.length ? this.objs.map(o => [o.id, Math.round(Math.max(0, o.hp) / o.max * 100), Math.ceil(o.respawn / TICK_RATE), o.capTeam, Math.ceil(o.capT / TICK_RATE)]) : undefined;
    for (const viewer of this.players) {
      if (!viewer.conn || viewer.disconnected) continue;
      const pl = [];
      for (const p of this.players) {
        const sub = isSubmerged(this.world, p);
        // Hide submerged enemies unless very close: the client can't cheat to see them.
        let hidden = false;
        if (p.team !== viewer.team && sub && p.alive) {
          const key = viewer.team + ':' + p.id;
          const r = this.revealed.has(key) ? 64 : 48;
          hidden = !this.players.some(q => q.team === viewer.team && q.alive && Math.hypot(q.x - p.x, q.y - p.y) < r);
          if (hidden) this.revealed.delete(key); else this.revealed.add(key);
        }
        pl.push(hidden
          ? [p.id, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]
          : [p.id, r2(p.x), r2(p.y), Math.round(p.a * 100) / 100, p.climb ? 3 : p.form, Math.round(p.hp),
             p.alive ? 1 : Math.ceil(p.respawn / TICK_RATE) * -1,
             p.frog > 0 ? 1 : 0, p.bubble > 0 ? 1 : 0, sub ? 1 : 0, 0,
             p.input.f && p.form !== 1 && p.alive ? 1 : 0, p.buff ? p.buff.code : 0, r2(p.z || 0), p.giant > 0 ? 1 : 0,
             typeof p.input.pt === 'number' ? Math.round(p.input.pt * 100) / 100 : 0]);
      }
      const me = viewer;
      viewer.conn.send({
        t: 's', k: this.tick, l: left, fm: left <= FINAL_MINUTE * TICK_RATE ? 1 : 0, st: this.state, cd: this.cdLeft, sc,
        ack: me.lastSeq,
        me: [Math.round(me.ink / me.inkMax * 1e4) / 100, Math.round(me.charge / PLAYER.specialCells * 100), me.cooldown, me.spawnShield > 0 ? 1 : 0,
             me.buff ? Math.ceil((me.buff.until - this.tick) / TICK_RATE) : 0, Math.round(me.speedMul * 100) / 100, me.slowed ? 1 : 0,
             me.dashT, me.dashCd, Math.round((me.z || 0) * 1000) / 1000, Math.round((me.vz || 0) * 1000) / 1000,
             Math.round((me.kx || 0) * 1000) / 1000, Math.round((me.ky || 0) * 1000) / 1000, me.padCd || 0,
             Math.round((me.slx || 0) * 1000) / 1000, Math.round((me.sly || 0) * 1000) / 1000, me.slideHalf || 0, me.jHold || 0, me.streak, Math.ceil(me.giant / TICK_RATE), Math.round((me.mvx || 0) * 1e4) / 1e4, Math.round((me.mvy || 0) * 1e4) / 1e4, me.reload > 0 ? Math.max(1, Math.round((1 - me.reload / (me.reloadT || 1)) * 100)) : 0, me.inkMax,
             Math.round(me.ink * 1000) / 1000, Math.round((me.reload || 0) * 1000) / 1000, me.reloadT || 0, me.lastShot ?? null],
        it: this.item ? [r2(this.item.x), r2(this.item.y)] : null,
        p: pl, pr: proj, g: gad, pd, ev, ob,
      });
    }
  }

  finish() {
    this.state = 'done';
    const res = this.result || this.score();
    let progress = {};
    try { progress = this.onResult?.(this, res) || {}; } catch (err) { console.error('progress save failed', err); }
    for (const p of this.players) {
      if (p.conn && !p.disconnected) p.conn.send({ t: 'end', result: res, you: p.id, progress: progress[p.id] || null });
    }
    this.onEnd?.(this);
  }

  /** A player left. A bot plays their slot. With `graceMs` (their connection dropped, they didn't
   *  quit) the slot can be given back by playerRejoined, and a match with nobody left waits that
   *  long before it ends, in case they come back. */
  playerLeft(playerId, { graceMs = 0 } = {}) {
    const p = this.players[playerId - 1];
    if (!p || p.disconnected) return;
    // Hand the slot to a bot so the match stays fair for everyone else.
    p.disconnected = true;
    // Freeze what the player earned themselves; the bot's play after this doesn't count for them.
    p.leftWith = { painted: p.painted, splats: p.splats, deaths: p.deaths, specials: p.specials };
    p.conn = null;
    p.bot = true;
    p.realName = p.name;
    p.name = p.name + ' (bot)';
    p.brain = new BotBrain(p, this);
    if (this.players.every(q => !q.conn)) {
      if (graceMs > 0 && this.state !== 'done') { this.emptyDeadline = Date.now() + graceMs; return; }
      this.state = 'done';
      this.onEnd?.(this);
    }
  }

  /** The player's connection came back in time: they take their slot back from the bot, with the
   *  score they had when they dropped. Returns false if the slot can't be given back. */
  playerRejoined(playerId, conn) {
    const p = this.players[playerId - 1];
    if (!p || !p.disconnected || this.state === 'done') return false;
    p.disconnected = false; p.bot = false; p.brain = null; p.conn = conn;
    p.name = p.realName || p.name;
    Object.assign(p, p.leftWith || {}); p.leftWith = null;
    p.input = blankInput(p.a); p.inQ = []; p.lastSeq = 0;   // the new game counts inputs from 1 again
    this.emptyDeadline = null;
    return true;
  }

  humanCount() { return this.players.filter(p => p.conn).length; }
}
