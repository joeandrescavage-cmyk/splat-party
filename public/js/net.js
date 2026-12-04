// Connection to the game server (WebSocket) with automatic reconnect, plus a
// LocalServer that runs the same match simulation inside the browser for
// Training and offline Practice.
import { Match } from '/shared/match.js';
import { COUNTDOWN_SECONDS, MODES, ROSTER } from '/shared/config.js';
import { blankInput } from '/shared/sim.js';

export class Net {
  constructor() {
    this.handlers = new Map();
    this.queue = [];
    this.connected = false;
    this.backoff = 500;
    this.connect();
  }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true; this.backoff = 500;
      for (const m of this.queue.splice(0)) ws.send(m);
      this.emit('open');
    };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.emit(m.t, m); this.emit('*', m); };
    ws.onclose = () => {
      const was = this.connected;
      this.connected = false;
      this.emit('close', { was });
      setTimeout(() => this.connect(), this.backoff);
      this.backoff = Math.min(8000, this.backoff * 2);
    };
    ws.onerror = () => {};
  }

  /** Reconnect now (e.g. after logging in so the socket carries the new session). */
  reconnect() { try { this.ws.close(); } catch {} }

  send(obj) {
    const s = JSON.stringify(obj);
    if (this.connected && this.ws.readyState === 1) this.ws.send(s);
    else if (obj.t !== 'in') this.queue.push(s);
  }

  on(type, fn) { if (!this.handlers.has(type)) this.handlers.set(type, new Set()); this.handlers.get(type).add(fn); return () => this.handlers.get(type).delete(fn); }
  emit(type, m) { for (const fn of this.handlers.get(type) || []) fn(m); }
}

/**
 * Stand-in connection for the offline preview build (no server): menus work,
 * online features explain they need the server, Practice & Training run locally.
 */
export class OfflineNet {
  constructor(welcome) {
    this.handlers = new Map();
    this.connected = false;
    setTimeout(() => this.emit('welcome', welcome), 0);
  }
  reconnect() {}
  send() {}
  on(type, fn) { if (!this.handlers.has(type)) this.handlers.set(type, new Set()); this.handlers.get(type).add(fn); return () => this.handlers.get(type).delete(fn); }
  emit(type, m) { for (const fn of this.handlers.get(type) || []) fn(m); }
}

/**
 * Runs a Match in the browser. Talks to the game exactly like the server does,
 * so the game screen doesn't know the difference.
 */
export class LocalServer {
  constructor({ mode = '1v1', stageId, loadout, name, seconds, passiveBots = false, bots = true, career = null }) {
    this.handlers = new Map();
    const per = MODES[mode]?.perTeam || 1;
    const manual = !!window.SPLAT_MANUAL_CLOCK;   // trailer recording: the recorder steps the match
    // ?lag=120 (ms round trip) fakes a network for testing game feel: half each way, with a little jitter.
    const lagQ = Number(new URLSearchParams(location.search).get('lag')) || 0;
    this.half = lagQ / 2;
    // Like TCP, messages never overtake each other: each direction is one queue, each message due no
    // earlier than the one before, and one timer delivers them strictly in order. (A timer per message
    // looked the same, but a busy or throttled tab fires those timers out of order.)
    const lanes = { in: { q: [], due: 0, t: null }, out: { q: [], due: 0, t: null } };
    const pump = lane => {
      lane.t = null;
      const now = performance.now();
      while (lane.q.length && lane.q[0][0] <= now) lane.q.shift()[1]();
      if (lane.q.length) lane.t = setTimeout(() => pump(lane), Math.max(0, lane.q[0][0] - now));
    };
    this.later = (dir, fn) => {
      if (!this.half) return fn();
      const lane = lanes[dir], now = performance.now();
      lane.due = Math.max(lane.due, now + this.half * (0.85 + Math.random() * 0.3));
      lane.q.push([lane.due, fn]);
      if (!lane.t) lane.t = setTimeout(() => pump(lane), lane.due - now);
    };
    const conn = { send: m => (manual && m.t !== 'start' ? this.emit(m.t, m) : this.half ? this.later('out', () => this.emit(m.t, m)) : setTimeout(() => this.emit(m.t, m), 0)) };
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const players = [{ conn, name, loadout }];
    const names = ['Night Shift', 'Boombox', 'Laserdisc', 'Turbo Tim', 'Mixtape', 'Glowstick', 'Neon Eel', 'Glowfang', 'Arcade Ace', 'Rad Vlad', 'Hi-Top', 'Cassette', 'Synthwave', 'Pixel Pete', 'Pinball', 'Joystick', 'Slingshot', 'Night Owl', 'Crush Hour', 'Big Hair', 'Tubular', 'Tape Deck', 'Retro Rex', 'Cherry Bomb'].sort(() => Math.random() - 0.5);
    // Deal the kids out so a team isn't four of the same one (and not the one you picked, while others are left).
    const deck = () => ROSTER.filter(c => c !== loadout?.char).sort(() => Math.random() - 0.5);
    let chars = deck();
    for (let i = 1; i < per * 2; i++) {
      if (i === per) chars = deck();                 // the other team gets its own deal: no doubles on a team
      players.push({ bot: true, name: names[i - 1], loadout: {
        main: pick(['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket']), sub: pick(['balloon', 'beetle', 'sprinkler']),
        special: pick(['storm', 'bubble', 'frog']), char: (chars.length ? chars : (chars = deck())).pop(),
        hat: Math.random() < 0.5 ? pick(['cap', 'beanie', 'bucket', 'headphones', 'goggles', 'visor', 'shades', 'straw', 'hardhat', 'specs']) : null,
        outfit: Math.random() < 0.3 ? pick(['midnight', 'snow', 'camo', 'neon', 'sunset']) : null,
        pet: Math.random() < 0.7 ? pick(['dog', 'cat', 'bunny', 'chick', 'pig', 'penguin', 'fox', 'panda', 'koala', 'crab', 'bee', 'hog']) : null,
      } });
    }
    const weather = new URLSearchParams(location.search).get('weather');   // ?weather=rain to try a sky in practice
    this.match = new Match({ mode, stageId, players, seconds, career, weather, countdown: passiveBots ? 0 : career ? 3 : COUNTDOWN_SECONDS, onEnd: () => this.stop() });
    if (passiveBots) for (const p of this.match.players) if (p.bot) p.brain.think = () => { p.input = blankInput(p.a); };
    this.timer = null;
    if (manual) window.__splatLocal = this;
    window.__splatPractice = this;                     // for the browser checks in scripts/ (end a match early, etc.)
    setTimeout(() => {
      conn.send(this.match.initMessage(this.match.players[0]));
      if (manual) return;
      let next = performance.now();
      // Catch up after a slow frame (several steps at once) so the match never falls behind
      // the 30 Hz input clock: falling behind drops inputs and drags you backwards.
      const loop = () => {
        if (!this.timer) return;
        let n = 0;
        while (performance.now() >= next && n++ < 8) { this.match.step(); next += 1000 / 30; if (!this.timer) return; }
        if (performance.now() - next > 500) next = performance.now();   // tab was asleep
        this.timer = setTimeout(loop, Math.max(1, next - performance.now()));
      };
      this.timer = setTimeout(loop, 0);
    }, 0);
  }
  get me() { return this.match.players[0]; }
  send(obj) {
    if (this.half && obj.t === 'in') { const o = obj; this.later('in', () => this.match?.setInput(1, o)); return; }
    if (obj.t === 'in') this.match.setInput(1, obj);
    else if (obj.t === 'qc') this.match.events.push({ e: 'qc', p: 1, i: obj.i });
    else if (obj.t === 'tp') this.match.teleport(1, obj.id);
  }
  stop() { clearTimeout(this.timer); this.timer = null; }
  on(type, fn) { if (!this.handlers.has(type)) this.handlers.set(type, new Set()); this.handlers.get(type).add(fn); return () => this.handlers.get(type).delete(fn); }
  emit(type, m) { for (const fn of this.handlers.get(type) || []) fn(m); }
}
