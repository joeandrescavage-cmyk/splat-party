// Matchmaking: public queues per mode (real players first, bots fill empty
// slots only after the lobby timer expires) and private friend lobbies.
import { MODES, DEFAULT_LOADOUT } from '../shared/config.js';
import { currentRotation } from '../shared/stages.js';
import { Match } from '../shared/match.js';

const BOT_NAMES = [
  'Wobbles', 'Fizzwick', 'Gumbolina', 'Bunsby', 'Lumpkin', 'Snorf', 'Mopsy', 'Grizzlebee',
  'Twiddle', 'Bramble', 'Puddlesworth', 'Zuzu', 'Doodlebop', 'Fluffington', 'Gubbins', 'Noodle',
];

export class Matchmaker {
  constructor({ botFillSeconds = 30, matchSeconds, maxMatches = 500, log = console, onResult }) {
    this.onResult = onResult;
    this.botFillMs = botFillSeconds * 1000;
    this.matchSeconds = matchSeconds;
    this.maxMatches = maxMatches;
    this.log = log;
    this.queues = Object.fromEntries(Object.keys(MODES).map(m => [m, { players: [], since: 0 }]));
    this.lobbies = new Map(); // code -> lobby
    this.matches = new Set();
    this.draining = false;
  }

  // ------------------------------------------------------------ public queue
  enqueue(client, mode) {
    if (!MODES[mode] || this.draining) return client.send({ t: 'error', msg: this.draining ? 'Server is restarting, try again in a moment.' : 'Unknown mode' });
    this.removeEverywhere(client);
    const q = this.queues[mode];
    if (!q.players.length) q.since = Date.now();
    q.players.push(client);
    client.state = { where: 'queue', mode };
    this.broadcastQueue(mode);
    this.tryStartQueue(mode, false);
  }

  broadcastQueue(mode) {
    const q = this.queues[mode];
    const need = MODES[mode].perTeam * 2;
    const fillAt = q.since + this.botFillMs;
    for (const c of q.players.slice(0, need))
      c.send({ t: 'queued', mode, count: Math.min(need, q.players.length), need, fillAt, now: Date.now() });
  }

  tryStartQueue(mode, timerExpired) {
    const q = this.queues[mode];
    const need = MODES[mode].perTeam * 2;
    while (q.players.length >= need) {
      const group = q.players.splice(0, need);
      this.startMatch(mode, group);
      q.since = Date.now();
    }
    if (timerExpired && q.players.length) {
      const group = q.players.splice(0);
      this.startMatch(mode, group);
    }
    if (q.players.length) this.broadcastQueue(mode);
  }

  /** Called every second by the server loop. */
  tickQueues() {
    const now = Date.now();
    for (const mode of Object.keys(this.queues)) {
      const q = this.queues[mode];
      if (q.players.length && now - q.since >= this.botFillMs) this.tryStartQueue(mode, true);
    }
  }

  // ------------------------------------------------------------ private lobbies
  createLobby(client, mode) {
    if (!MODES[mode]) mode = '4v4';
    this.removeEverywhere(client);
    let code;
    do code = Math.random().toString(36).slice(2, 7).toUpperCase(); while (this.lobbies.has(code));
    const lobby = { code, mode, host: client, members: [client], created: Date.now() };
    this.lobbies.set(code, lobby);
    client.state = { where: 'lobby', code };
    this.broadcastLobby(lobby);
  }

  joinLobby(client, code) {
    code = String(code || '').toUpperCase().slice(0, 8);
    const lobby = this.lobbies.get(code);
    if (!lobby) return client.send({ t: 'error', msg: 'No lobby with that code.' });
    if (lobby.members.includes(client)) return;
    if (lobby.members.length >= MODES[lobby.mode].perTeam * 2) return client.send({ t: 'error', msg: 'That lobby is full.' });
    this.removeEverywhere(client);
    lobby.members.push(client);
    client.state = { where: 'lobby', code };
    this.broadcastLobby(lobby);
  }

  setLobbyMode(client, mode) {
    const lobby = this.lobbyOf(client);
    if (!lobby || lobby.host !== client || !MODES[mode]) return;
    if (lobby.members.length > MODES[mode].perTeam * 2) return client.send({ t: 'error', msg: 'Too many players for that mode.' });
    lobby.mode = mode;
    this.broadcastLobby(lobby);
  }

  startLobby(client) {
    const lobby = this.lobbyOf(client);
    if (!lobby || lobby.host !== client) return;
    if (this.draining) return client.send({ t: 'error', msg: 'Server is restarting, try again in a moment.' });
    this.lobbies.delete(lobby.code);
    this.startMatch(lobby.mode, lobby.members, true);
  }

  broadcastLobby(lobby) {
    const msg = {
      t: 'lobby', code: lobby.code, mode: lobby.mode,
      players: lobby.members.map(c => ({ name: c.user ? c.user.username : c.name, host: c === lobby.host })),
    };
    for (const c of lobby.members) c.send({ ...msg, isHost: c === lobby.host });
  }

  lobbyOf(client) {
    return client.state?.where === 'lobby' ? this.lobbies.get(client.state.code) : null;
  }

  // ------------------------------------------------------------ matches
  startMatch(mode, humans, keepTeams = false) {
    if (this.matches.size >= this.maxMatches) {
      for (const c of humans) { c.state = null; c.send({ t: 'error', msg: 'Server is full right now, please try again shortly.' }); }
      return;
    }
    const need = MODES[mode].perTeam * 2;
    const per = MODES[mode].perTeam;
    // Spread humans across teams (friends in a private lobby alternate teams
    // only if they overflow one side; otherwise they team up).
    let ordered;
    if (keepTeams && humans.length <= per) ordered = humans.slice();
    else {
      const a = [], b = [];
      humans.forEach((h, i) => (i % 2 === 0 ? a : b).push(h));
      ordered = [...a, ...Array(per - a.length).fill(null), ...b];
    }
    while (ordered.length < need) ordered.push(null);
    ordered = ordered.slice(0, need);

    const usedNames = new Set(humans.map(h => h.name));
    const slots = ordered.map(c => {
      if (c) return { conn: c, name: c.user ? c.user.username : c.name, loadout: c.loadout };
      let name;
      do name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)]; while (usedNames.has(name) && usedNames.size < BOT_NAMES.length);
      usedNames.add(name);
      const mains = ['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket'], subs = ['balloon', 'beetle', 'sprinkler'], sps = ['storm', 'bubble', 'frog'];
      const pick = a => a[Math.floor(Math.random() * a.length)];
      const chars = ['clownfish', 'hermit', 'octopus', 'blobfish', 'narwhal', 'puffer', 'cucumber', 'turtle', 'jelly', 'manatee'];
      return { conn: null, bot: true, name, loadout: { main: pick(mains), sub: pick(subs), special: pick(sps), char: pick(chars) } };
    });

    const rot = currentRotation();
    const stageId = rot.stages[Math.floor(Math.random() * 2)];
    const match = new Match({
      mode, stageId, players: slots, seconds: this.matchSeconds, isPrivate: keepTeams,
      onEnd: m => this.endMatch(m), onResult: this.onResult,
    });
    this.matches.add(match);
    match.players.forEach(p => {
      if (!p.conn) return;
      p.conn.state = { where: 'match', match, playerId: p.id };
      p.conn.send(match.initMessage(p));
    });
    this.log.info?.(`match ${match.id} start mode=${mode} stage=${stageId} humans=${humans.length}`);
  }

  endMatch(match) {
    if (!this.matches.delete(match)) return;
    for (const p of match.players) if (p.conn && p.conn.state?.match === match) p.conn.state = null;
    this.log.info?.(`match ${match.id} end`);
  }

  step() {
    for (const m of this.matches) m.step();
  }

  // ------------------------------------------------------------ client messages
  input(client, msg) {
    const s = client.state;
    if (s?.where === 'match') s.match.setInput(s.playerId, msg);
  }

  removeEverywhere(client) {
    const s = client.state;
    if (!s) return;
    if (s.where === 'queue') {
      const q = this.queues[s.mode];
      q.players = q.players.filter(c => c !== client);
      this.broadcastQueue(s.mode);
    } else if (s.where === 'lobby') {
      const lobby = this.lobbies.get(s.code);
      if (lobby) {
        lobby.members = lobby.members.filter(c => c !== client);
        if (!lobby.members.length) this.lobbies.delete(lobby.code);
        else {
          if (lobby.host === client) lobby.host = lobby.members[0];
          this.broadcastLobby(lobby);
        }
      }
    } else if (s.where === 'match') {
      s.match.playerLeft(s.playerId);
    }
    client.state = null;
  }

  stats() {
    let humans = 0;
    for (const m of this.matches) humans += m.humanCount();
    return {
      matches: this.matches.size,
      playersInMatches: humans,
      queued: Object.fromEntries(Object.entries(this.queues).map(([k, q]) => [k, q.players.length])),
      lobbies: this.lobbies.size,
    };
  }
}

export { DEFAULT_LOADOUT };
