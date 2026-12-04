// Matchmaking & parties.
//
// - Public queues per mode. Real players are matched first; bots fill empty
//   slots only after the lobby timer (BOT_FILL_SECONDS) expires.
// - Parties ("lobbies") persist between matches. Friends can join a party
//   even while it is mid-match and wait; everyone returns to the party when
//   the match ends. The leader can queue the whole party into public
//   matchmaking (party members always share a team) or start a private match.
import { MODES, DEFAULT_MODE, COUNTDOWN_SECONDS, CAREER_SECONDS, LAUNCH_PLAYLIST, ROSTER } from '../shared/config.js';
// Any mode but career can be queued (the hidden 1v1/2v2/4v4 presets are for practice and tests).
const playable = mode => !!MODES[mode] && MODES[mode].rules !== 'career';
import { MISSIONS, CHAPTERS, chapterUnlocked, currentChapter } from '../shared/career.js';
import { pickStage, currentRotation, STAGES } from '../shared/stages.js';
import crypto from 'node:crypto';
import { Match } from '../shared/match.js';
import { matchmakingModes } from '../shared/season.js';

const BOT_NAMES = ['Night Shift', 'Boombox', 'Laserdisc', 'Turbo Tim', 'Mixtape', 'Glowstick', 'Neon Eel', 'Glowfang', 'Arcade Ace', 'Rad Vlad', 'Hi-Top', 'Cassette', 'Synthwave', 'Pixel Pete', 'Pinball', 'Joystick', 'Slingshot', 'Night Owl', 'Crush Hour', 'Big Hair', 'Tubular', 'Tape Deck', 'Retro Rex', 'Cherry Bomb'];
const MAINS = ['pistol', 'soaker', 'tank', 'roller', 'brush', 'bucket'];
const SUBS = ['balloon', 'beetle', 'sprinkler'];
const SPS = ['storm', 'bubble', 'frog'];
const BOT_HATS = ['cap', 'beanie', 'bucket', 'headphones', 'goggles', 'visor', 'shades', 'straw', 'hardhat', 'specs'];
const BOT_PETS = ['dog', 'cat', 'bunny', 'chick', 'pig', 'penguin', 'fox', 'panda', 'koala', 'monkey', 'crab', 'parrot', 'bee', 'cow', 'hog', 'beaver'];
const BOT_OUTFITS = ['midnight', 'snow', 'camo', 'neon', 'sunset'];
const CHARS = ROSTER;
const pick = a => a[Math.floor(Math.random() * a.length)];
// The name other players see: kid accounts are shown under a generated name (set at connect).
const displayName = c => (c.user ? c.user.shownName || c.user.username : c.name);
const INVITE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O, 1/I: easy to read out and type
const INVITE_MS = 30 * 60 * 1000;                          // invite links work for 30 minutes
const INVITE_BAD = 'That invite isn\'t valid. Ask your friend for a new link.';
const REJOIN_MS = 20000;   // how long a dropped player's match slot waits for them
const KID_PARTIES = 'Parties are off on kid accounts. Ask a parent to turn them on. You can still play matches with everyone!';
const KID_LINK_OFF = 'Parties on kid accounts stay friends-only: only your friends can join with the link.';
const KID_PARTY_ENDED = 'Parties are off on your account now, so you left the party. You can still play matches with everyone!';
const JOIN_PER_MIN = 10;                                   // join attempts per connection per minute (twice that per address)

/** Three stages to vote on while waiting: holiday stages first, then the rotation, then a wildcard. */
export function voteOptions(now = Date.now()) {
  const r = currentRotation(now);
  const out = [...new Set([...r.eventStages, ...r.stages])];
  const inPlaylist = st => !LAUNCH_PLAYLIST.on || !LAUNCH_PLAYLIST.stages?.length || LAUNCH_PLAYLIST.stages.includes(st.id);
  const extra = STAGES.filter(st => !st.event && !st.career && !st.classic && !out.includes(st.id) && inPlaylist(st));
  while (out.length < 3 && extra.length) out.push(extra.splice(Math.floor(Math.random() * extra.length), 1)[0].id);
  return out.slice(0, 3);
}

/** Most-voted stage among these players (ties broken at random; no votes: random option). */
export function voteWinner(options, votes, clients) {
  const tally = Object.fromEntries(options.map(id => [id, 0]));
  for (const c of clients) { const v = votes.get(c); if (v in tally) tally[v]++; }
  const top = Math.max(...Object.values(tally));
  const best = options.filter(id => tally[id] === top);
  return best[Math.floor(Math.random() * best.length)];
}

export class Matchmaker {
  constructor({ botFillSeconds = 30, matchSeconds, countdownSeconds, maxMatches = 500, log = console, onResult, onStatus, onCareerReward, careerDone, rejoinMs }) {
    this.onCareerReward = onCareerReward; this.careerDone = careerDone;
    this.botFillMs = botFillSeconds * 1000;
    this.matchSeconds = matchSeconds;
    this.countdownSeconds = countdownSeconds;
    this.maxMatches = maxMatches;
    this.log = log;
    this.onResult = onResult;
    this.onStatus = onStatus || (() => {});
    // queue entries are groups: { clients: [...], party: lobby|null, at }
    this.queues = Object.fromEntries(Object.keys(MODES).map(m => [m, { groups: [], since: 0, options: [], votes: new Map() }]));
    this.lobbies = new Map(); // code -> lobby
    this.invites = new Map(); // invite code -> lobby
    this.joinByIp = new Map(); // address -> recent join attempt times
    this.matches = new Set();
    this.rejoins = new Map();   // rejoin token -> { match, playerId, userId, code, until }
    this.rejoinMs = rejoinMs ?? REJOIN_MS;
    this.draining = false;
  }

  setState(client, state) {
    client.state = state;
    this.onStatus(client);
  }

  // ------------------------------------------------------------ public queue
  enqueue(client, mode) {
    if (!playable(mode)) return client.send({ t: 'error', msg: 'Unknown mode' });
    if (LAUNCH_PLAYLIST.on && !matchmakingModes().includes(mode)) return client.send({ t: 'error', msg: `${MODES[mode].name} is in Practice and private parties for now.` });
    if (this.draining) return client.send({ t: 'error', msg: 'Server is restarting, try again in a moment.' });
    this.removeEverywhere(client);
    this.addGroup(mode, [client], null);
  }

  /**
   * The party this client leads, if they may still lead one. Every host action asks here, so a kid
   * whose party permission was withdrawn can't keep running the party they already had.
   */
  hostLobby(client) {
    const lobby = this.lobbyOf(client);
    if (!lobby || lobby.host !== client) return null;
    if (this.canParty && !this.canParty(client)) { this.revokeParty(client); return null; }
    return lobby;
  }

  /**
   * Take a player who may no longer be in parties out of theirs (a parent withdrew permission).
   * A party they led ends (its invite stops working); a party they were in gets a fresh invite code,
   * since they knew the old one. Everyone is told. A match already running finishes normally.
   */
  revokeParty(client) {
    const lobby = this.lobbyOf(client);
    if (!lobby || !lobby.members.includes(client)) return false;
    if (lobby.queued) for (const c of lobby.members.slice()) if (c.state?.where === 'queue') { this.removeFromQueue(c); break; }   // the whole party stops searching
    const host = lobby.host === client;
    const out = host ? lobby.members.slice() : [client];
    for (const c of out) {
      lobby.members = lobby.members.filter(x => x !== c);
      if (c.state?.where === 'match') c.state.code = null;               // finish this match, then back to the menu
      else { this.setState(c, null); c.send({ t: 'menu' }); }
      c.send(c === client ? { t: 'error', msg: KID_PARTY_ENDED } : { t: 'toast', msg: 'The party ended.', kind: 'party' });
    }
    if (host || !lobby.members.length) {
      this.lobbies.delete(lobby.code);
      if (lobby.invite) this.invites.delete(lobby.invite.code);
    } else {
      this.newInvite(lobby);
      for (const c of lobby.members) c.send({ t: 'toast', msg: `${displayName(client)} left the party.`, kind: 'party' });
      this.broadcastLobby(lobby);
    }
    return true;
  }

  /** Every few seconds: anyone in a party who may no longer be (permission withdrawn) leaves it. */
  sweepParties() {
    if (!this.canParty) return;
    for (const lobby of [...this.lobbies.values()]) for (const c of lobby.members.slice()) if (!this.canParty(c)) this.revokeParty(c);
  }

  /** Party leader queues the whole party. */
  queueParty(client, mode) {
    const lobby = this.hostLobby(client);
    if (!lobby || lobby.match || lobby.queued) return;
    if (!playable(mode)) return;
    if (LAUNCH_PLAYLIST.on && !matchmakingModes().includes(mode)) return client.send({ t: 'error', msg: `${MODES[mode].name} is in Practice and private parties for now. Start a private match instead.` });
    if (this.draining) return client.send({ t: 'error', msg: 'Server is restarting, try again in a moment.' });
    if (lobby.members.length > MODES[mode].perTeam)
      return client.send({ t: 'error', msg: `Your party is too big for ${MODES[mode].name}. Try a bigger mode or a private match.` });
    lobby.queued = mode;
    this.addGroup(mode, lobby.members.slice(), lobby);
    this.broadcastLobby(lobby);
  }

  addGroup(mode, clients, party) {
    const q = this.queues[mode];
    if (!q.groups.length) { q.since = Date.now(); q.options = voteOptions(); q.votes = new Map(); }
    q.groups.push({ clients, party, at: Date.now() });
    for (const c of clients) this.setState(c, { where: 'queue', mode, code: party?.code });
    this.tryStartQueue(mode, false);
    this.broadcastQueue(mode);
  }

  /** A queued player votes for one of the three stages. */
  vote(client, stageId) {
    const mode = client.state?.where === 'queue' ? client.state.mode : null;
    const q = mode && this.queues[mode];
    if (!q || !q.options.includes(stageId) || !q.groups.some(g => g.clients.includes(client))) return;
    q.votes.set(client, stageId);
    this.broadcastQueue(mode);
  }

  queuedCount(mode) { return this.queues[mode].groups.reduce((n, g) => n + g.clients.length, 0); }

  broadcastQueue(mode) {
    const q = this.queues[mode];
    const need = MODES[mode].perTeam * 2;
    const count = Math.min(need, this.queuedCount(mode));
    const tally = Object.fromEntries(q.options.map(id => [id, 0]));
    for (const v of q.votes.values()) if (v in tally) tally[v]++;
    for (const g of q.groups) for (const c of g.clients)
      c.send({ t: 'queued', mode, count, need, fillAt: q.since + this.botFillMs, now: Date.now(), party: !!g.party,
        options: q.options, tally, myVote: q.votes.get(c) || null });
  }

  /** Pack groups into two teams without splitting any party. */
  packTeams(mode, groups) {
    const per = MODES[mode].perTeam;
    const teams = [[], []], used = [];
    for (const g of groups) {
      const n = g.clients.length;
      const order = teams[0].length <= teams[1].length ? [0, 1] : [1, 0];
      const slot = order.find(i => teams[i].length + n <= per);
      if (slot === undefined) continue;
      teams[slot].push(...g.clients);
      used.push(g);
      if (teams[0].length + teams[1].length === per * 2) break;
    }
    return { teams, used };
  }

  tryStartQueue(mode, timerExpired) {
    const q = this.queues[mode];
    const per = MODES[mode].perTeam;
    for (;;) {
      if (!q.groups.length) return;
      const { teams, used } = this.packTeams(mode, q.groups);
      const full = teams[0].length + teams[1].length === per * 2;
      if (!full && !timerExpired) return;
      q.groups = q.groups.filter(g => !used.includes(g));
      const players = used.flatMap(g => g.clients);
      const stageId = q.options.length ? voteWinner(q.options, q.votes, players) : undefined;
      for (const c of players) q.votes.delete(c);
      this.startMatch(mode, teams, used.map(g => g.party).filter(Boolean), false, { stageId });
      q.since = Date.now();
      if (!full) return;
    }
  }

  tickQueues() {
    const now = Date.now();
    for (const mode of Object.keys(this.queues)) {
      const q = this.queues[mode];
      if (q.groups.length && now - q.since >= this.botFillMs) {
        this.tryStartQueue(mode, true);
        this.broadcastQueue(mode);
      }
    }
  }

  removeFromQueue(client) {
    for (const [mode, q] of Object.entries(this.queues)) {
      const g = q.groups.find(g => g.clients.includes(client));
      if (!g) continue;
      q.groups = q.groups.filter(x => x !== g);
      for (const c of g.clients) q.votes.delete(c);
      if (!q.groups.length) { q.since = 0; q.votes = new Map(); q.options = []; }   // empty: the next group starts a fresh timer and vote
      if (g.party) {
        // Leaving a queued party takes the whole party out of the queue.
        g.party.queued = null;
        // Only bring back members still waiting in this queue, never someone who already left or disconnected.
        for (const c of g.clients) if (c !== client && c.state?.where === 'queue') this.setState(c, { where: 'lobby', code: g.party.code });
        this.broadcastLobby(g.party);
      }
      this.broadcastQueue(mode);
      return;
    }
  }

  // ------------------------------------------------------------ parties
  // A party has two codes:
  //   lobby.code         its private id (16 random characters), known only to members and to friends
  //                      it was sent to; joining by it needs a friend invite (lobby.invited).
  //   lobby.invite.code  the shareable invite (10 characters, no look-alike letters), good for
  //                      INVITE_MS; the leader can make a new one, which cancels the old one.
  // lobby.access: 'link' (anyone with the invite) or 'friends' (only friends of someone inside).
  // Under-13 accounts start friends-only.
  createLobby(client, mode) {
    if (this.canParty && !this.canParty(client)) { client.send({ t: 'error', msg: KID_PARTIES }); return null; }
    if (!playable(mode)) mode = DEFAULT_MODE;
    this.removeEverywhere(client);
    let code;
    do code = crypto.randomBytes(12).toString('base64url'); while (this.lobbies.has(code));
    const lobby = { code, mode, host: client, members: [client], match: null, queued: null, waitFor: new Set(), created: Date.now(), seconds: 180, bots: true,
      invited: new Set(), access: this.defaultAccess?.(client) || 'link', invite: null };
    this.lobbies.set(code, lobby);
    this.newInvite(lobby);
    this.setState(client, { where: 'lobby', code });
    this.broadcastLobby(lobby);
    return lobby;
  }

  /** Make a fresh invite code for a party (the old one stops working at once). */
  newInvite(lobby) {
    if (lobby.invite) this.invites.delete(lobby.invite.code);
    let code;
    do code = Array.from(crypto.randomBytes(10), b => INVITE_ABC[b % INVITE_ABC.length]).join(''); while (this.invites.has(code));
    lobby.invite = { code, expires: Date.now() + INVITE_MS };
    this.invites.set(code, lobby);
  }

  /** Stop searching but stay in your party (a party member pressed Cancel in the queue). */
  unqueue(client) {
    const s = client.state;
    if (s?.where !== 'queue') return;
    this.removeFromQueue(client);
    const lobby = s.code ? this.lobbies.get(s.code) : null;
    if (lobby && lobby.members.includes(client)) { this.setState(client, { where: 'lobby', code: lobby.code }); this.broadcastLobby(lobby); }
    else { this.setState(client, null); client.send({ t: 'menu' }); }
  }

  /** Party leader: new invite link, or who may use it. */
  setInvite(client, { renew, access } = {}) {
    const lobby = this.hostLobby(client);
    if (!lobby) return;
    // A kid host's party stays friends-only (Joe's call, Round 13): only 13+ hosts and guests can
    // open a party to anyone with the link.
    if (access === 'link' && this.defaultAccess?.(client) === 'friends') client.send({ t: 'error', msg: KID_LINK_OFF });
    else if (access === 'link' || access === 'friends') lobby.access = access;
    if (renew) this.newInvite(lobby);
    this.broadcastLobby(lobby);
  }

  /** Too many join attempts from this connection or address in the last minute? */
  joinLimited(client) {
    const now = Date.now(), cut = now - 60000;
    client.joinTries = (client.joinTries || []).filter(t => t > cut); client.joinTries.push(now);
    if (this.joinByIp.size > 5000) for (const [k, v] of this.joinByIp) if (!v.some(t => t > cut)) this.joinByIp.delete(k);
    const ip = client.ip || '?', list = (this.joinByIp.get(ip) || []).filter(t => t > cut); list.push(now); this.joinByIp.set(ip, list);
    return client.joinTries.length > JOIN_PER_MIN || list.length > JOIN_PER_MIN * 2;
  }

  /**
   * Join a party with a code a player typed, a link, or an accepted friend invite.
   * trusted: an internal call that already checked the player may join (e.g. joining a friend).
   */
  joinLobby(client, rawCode, { trusted = false } = {}) {
    if (this.canParty && !this.canParty(client)) return client.send({ t: 'error', msg: KID_PARTIES });
    let lobby = null;
    if (trusted) lobby = this.lobbies.get(rawCode);
    else {
      if (this.joinLimited(client)) {
        this.log?.warn?.(`join rate limit ip=${client.ip || '?'} user=${client.user?.id || 'guest'}`);
        return client.send({ t: 'error', msg: 'Too many tries. Wait a minute and try again.' });
      }
      const raw = String(rawCode || '').slice(0, 40);
      const byId = this.lobbies.get(raw);
      if (byId && client.user && byId.invited.has(client.user.id)) lobby = byId;      // accepted a friend's invite
      else {
        const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const inv = this.invites.get(code);
        // Wrong, expired, friends-only and blocked all get the same answer, so a guesser learns nothing.
        const ok = inv && inv.invite.expires >= Date.now()
          && !(inv.access === 'friends' && !inv.members.includes(client) && !this.friendOfMember?.(client, inv))
          && !(this.canShareParty && !this.canShareParty(client, inv));
        if (!ok) {
          client.joinMisses = (client.joinMisses || 0) + 1;
          if (client.joinMisses % 5 === 0) this.log?.warn?.(`join misses=${client.joinMisses} ip=${client.ip || '?'} user=${client.user?.id || 'guest'}`);
          return client.send({ t: 'error', msg: INVITE_BAD });
        }
        lobby = inv;
      }
    }
    if (!lobby) return client.send({ t: 'error', msg: INVITE_BAD });
    const code = lobby.code;
    if (lobby.members.includes(client)) return lobby;
    if (lobby.members.length >= 8) return client.send({ t: 'error', msg: 'That party is full.' });
    if (lobby.queued) return client.send({ t: 'error', msg: 'That party is searching for a match. Try again in a moment.' });
    if (this.canShareParty && !this.canShareParty(client, lobby)) return client.send({ t: 'error', msg: INVITE_BAD });
    this.removeEverywhere(client);
    lobby.members.push(client);
    if (client.user) lobby.waitFor.delete(client.user.id);
    // Joining mid-match: you wait in the party until the match ends.
    this.setState(client, { where: 'lobby', code });
    for (const c of lobby.members) if (c !== client) c.send({ t: 'toast', msg: `🎉 ${displayName(client)} joined your party!`, kind: 'party' });
    this.broadcastLobby(lobby);
    return lobby;
  }

  setLobbyMode(client, mode) {
    const lobby = this.hostLobby(client);
    if (!lobby || !playable(mode) || lobby.match || lobby.queued) return;
    lobby.mode = mode;
    this.broadcastLobby(lobby);
  }

  /** Party leader's options for private matches: match length (2, 3 or 5 minutes) and bots on/off. */
  setLobbyOptions(client, { seconds, bots } = {}) {
    const lobby = this.hostLobby(client);
    if (!lobby || lobby.match || lobby.queued) return;
    if ([120, 180, 300].includes(seconds)) lobby.seconds = seconds;
    if (typeof bots === 'boolean') lobby.bots = bots;
    this.broadcastLobby(lobby);
  }

  /** Private match with just the party (+ bots). */
  startLobby(client, versus = false) {
    const lobby = this.hostLobby(client);
    if (!lobby || lobby.match || lobby.queued) return;
    if (this.draining) return client.send({ t: 'error', msg: 'Server is restarting, try again in a moment.' });
    const per = MODES[lobby.mode].perTeam;
    if (lobby.members.length > per * 2) return client.send({ t: 'error', msg: 'Too many players for that mode.' });
    let teams;
    if (lobby.members.length <= per && !(versus && lobby.members.length > 1)) teams = [lobby.members.slice(), []];   // friends team up
    else {
      const a = [], b = [];
      lobby.members.forEach((m, i) => (i % 2 ? b : a).push(m));          // or split evenly
      teams = [a, b];
    }
    if (!lobby.bots && (!teams[0].length || !teams[1].length))
      return client.send({ t: 'error', msg: 'With bots off, you need friends on both teams: pick Versus, or turn bots on.' });
    this.startMatch(lobby.mode, teams, [lobby], true, { seconds: lobby.seconds, noBots: !lobby.bots });
  }

  /** Career mode: Splat City. Solo, or co-op with a party of two. */
  startCareer(client, guestDone, chapter) {
    if (this.draining) return client.send({ t: 'error', msg: 'Server is restarting, try again in a moment.' });
    let lobby = this.lobbyOf(client);
    let crew = [client];
    if (lobby && lobby.host === client && this.canParty && lobby.members.some(c => !this.canParty(c))) { this.sweepParties(); lobby = this.lobbyOf(client); }
    if (lobby) {
      if (lobby.host !== client || lobby.match || lobby.queued) return;
      if (lobby.members.length > 2) return client.send({ t: 'error', msg: 'Splat City is for 1 or 2 players. Start a private match for bigger parties.' });
      crew = lobby.members.slice();
    } else this.removeEverywhere(client);
    const ids = new Set(MISSIONS.map(m => m.id));
    const done = client.user ? (this.careerDone?.(client) || []) : (Array.isArray(guestDone) ? [...new Set(guestDone)].filter(x => ids.has(x)).slice(0, MISSIONS.length) : []);
    let ch = Number.isInteger(chapter) ? chapter : currentChapter(done);
    if (!CHAPTERS[ch] || !chapterUnlocked(done, ch)) ch = currentChapter(done);
    this.startMatch('career', [crew, []], lobby ? [lobby] : [], true, { stageId: CHAPTERS[ch].stage, seconds: CAREER_SECONDS, countdown: 3, career: { done, chapter: ch } });
  }

  lobbyView(lobby) {
    const m = lobby.match;
    return {
      t: 'lobby', code: lobby.code, mode: lobby.mode, queued: lobby.queued, seconds: lobby.seconds || 180, bots: lobby.bots !== false,
      invite: lobby.invite ? { code: lobby.invite.code, expires: lobby.invite.expires } : null, access: lobby.access, now: Date.now(),
      inMatch: m ? { stage: m.stage.name, mode: m.mode, secondsLeft: Math.ceil(Math.max(0, m.duration - m.tick) / 30) } : null,
      players: lobby.members.map(c => ({
        name: displayName(c), host: c === lobby.host, char: c.loadout?.char, account: !!c.user,
        playing: c.state?.where === 'match',
      })),
    };
  }

  broadcastLobby(lobby) {
    const v = this.lobbyView(lobby);
    for (const c of lobby.members) if (c.state?.where !== 'match') c.send({ ...v, isHost: c === lobby.host });
  }

  lobbyOf(client) {
    const code = client.state?.code;
    return code ? this.lobbies.get(code) : null;
  }

  leaveLobby(client, lobby) {
    lobby.members = lobby.members.filter(c => c !== client);
    if (!lobby.members.length) { this.lobbies.delete(lobby.code); if (lobby.invite) this.invites.delete(lobby.invite.code); return; }
    if (lobby.host === client) lobby.host = lobby.members.find(c => c.state?.where !== 'match') || lobby.members[0];
    if (lobby.host && this.defaultAccess?.(lobby.host) === 'friends') lobby.access = 'friends';   // a kid took over: friends-only
    this.broadcastLobby(lobby);
  }

  // ------------------------------------------------------------ matches
  startMatch(mode, teams, parties, isPrivate, extra = {}) {
    const humans = [...teams[0], ...teams[1]];
    if (this.matches.size >= this.maxMatches) {
      for (const c of humans) {
        const code = c.state?.code;
        this.setState(c, code && this.lobbies.has(code) ? { where: 'lobby', code } : null);
        c.send({ t: 'error', msg: 'Servers are full right now, please try again shortly.' });
      }
      for (const p of parties) { p.queued = null; this.broadcastLobby(p); }
      return;
    }
    const per = MODES[mode].perTeam;
    const usedNames = new Set(humans.map(displayName));
    // Deal the kids out without repeats (until the roster runs out), skipping the ones people brought.
    const taken = new Set(humans.map(h => h.loadout?.char));
    const deck = () => CHARS.filter(c => !taken.has(c)).sort(() => Math.random() - 0.5);
    let chars = deck();
    const botSlot = () => {
      let name;
      do name = pick(BOT_NAMES); while (usedNames.has(name) && usedNames.size < BOT_NAMES.length);
      usedNames.add(name);
      return { conn: null, bot: true, name, loadout: { main: pick(MAINS), sub: pick(SUBS), special: pick(SPS), char: (chars.length ? chars : (chars = deck().length ? deck() : CHARS.slice())).pop(),
        hat: null, outfit: Math.random() < 0.3 ? pick(BOT_OUTFITS) : null, wrap: Math.random() < 0.35 ? pick(['hotpink', 'ice', 'midnight', 'toxic', 'chrome', 'galaxy', 'neon']) : null,
        pet: Math.random() < 0.7 ? pick(BOT_PETS) : null } };
    };
    const slots = [];
    for (const t of [0, 1]) for (let i = 0; i < per; i++) {
      if (i === 0) chars = deck();                           // each team gets its own deal: no doubles on a team
      const c = teams[t][i];
      if (!c && extra.noBots) continue;                      // bots off: only the real players
      slots.push(c ? { conn: c, name: displayName(c), loadout: c.loadout, rookie: !!c.rookie, team: t } : { ...botSlot(), team: t });
    }

    const stageId = extra.stageId || pickStage();
    let match;
    match = new Match({
      mode, stageId, players: slots, seconds: extra.seconds || this.matchSeconds, isPrivate, countdown: extra.countdown ?? this.countdownSeconds ?? COUNTDOWN_SECONDS,
      onEnd: m => this.endMatch(m), onResult: extra.career ? null : this.onResult,
      career: extra.career ? { ...extra.career, onReward: (ms, repeat) => this.onCareerReward?.(match, ms, repeat) } : null,
    });
    match.parties = parties;
    this.matches.add(match);
    for (const p of parties) { p.match = match; p.queued = null; }
    match.rejoinTokens = [];
    match.players.forEach(p => {
      if (!p.conn) return;
      this.setState(p.conn, { where: 'match', match, playerId: p.id, code: p.conn.state?.code });
      // A private token that lets this player's next connection take the slot back after a drop.
      const token = crypto.randomBytes(16).toString('base64url');
      this.rejoins.set(token, { match, playerId: p.id, userId: p.conn.user?.id ?? null, code: p.conn.state?.code || null, until: 0 });
      match.rejoinTokens.push(token);
      p.conn.rejoinToken = token;
      p.conn.send({ ...match.initMessage(p), rejoin: token });
    });
    for (const p of parties) this.broadcastLobby(p); // members waiting in the party see "in match"
    this.log.info?.(`match ${match.id} start mode=${mode} stage=${stageId} humans=${humans.length}`);
  }

  endMatch(match) {
    if (!this.matches.delete(match)) return;
    for (const t of match.rejoinTokens || []) this.rejoins.delete(t);
    // Free the parties first, so anything that runs while players are moved back sees them as idle.
    for (const lobby of match.parties || []) lobby.match = null;
    for (const p of match.players) {
      const c = p.conn;
      if (!c || c.state?.match !== match) continue;
      const code = c.state.code;
      // Party members go back to their party; everyone else to the menu.
      this.setState(c, code && this.lobbies.has(code) ? { where: 'lobby', code } : null);
      // Friends who pressed "Join & Wait": pull this player into their party.
      if (!code && c.user) this.deliverToWaitingParty(c);
    }
    for (const lobby of match.parties || []) if (this.lobbies.has(lobby.code)) this.broadcastLobby(lobby);
    this.log.info?.(`match ${match.id} end`);
  }

  deliverToWaitingParty(client) {
    for (const lobby of this.lobbies.values()) {
      if (!lobby.waitFor.has(client.user.id) || lobby.match || lobby.queued) continue;
      lobby.waitFor.delete(client.user.id);
      const host = displayName(lobby.host);
      if (this.joinLobby(client, lobby.code, { trusted: true })) {
        client.send({ t: 'toast', msg: `${host} was waiting for you, so you joined their party!`, kind: 'party' });
        return true;
      }
    }
    return false;
  }

  step() { for (const m of this.matches) m.step(); }

  // ------------------------------------------------------------ client messages
  /** Preset callouts to teammates (0..5), at most one per 1.5 seconds. */
  quickChat(client, i) {
    const st = client.state;
    if (!st || st.where !== 'match' || !Number.isInteger(i) || i < 0 || i > 5) return;
    const now = Date.now();
    if (now - (client.lastQc || 0) < 1500) return;
    client.lastQc = now;
    st.match.events.push({ e: 'qc', p: st.playerId, i });
  }

  input(client, msg) {
    const s = client.state;
    if (s?.where === 'match') s.match.setInput(s.playerId, msg);
  }

  /** Jump to a teammate (minimap tap). */
  teleport(client, targetId) {
    const s = client.state;
    if (s?.where === 'match' && Number.isInteger(targetId)) s.match.teleport(s.playerId, targetId);
  }

  /** Leave whatever the client is doing (queue, party, match). `dropped`: the connection closed
   *  (not a quit), so a match slot is kept for a little while in case they reconnect. */
  removeEverywhere(client, { dropped = false } = {}) {
    const s = client.state;
    if (!s) return;
    if (s.where === 'queue') this.removeFromQueue(client);
    if (s.where === 'match') {
      const ticket = client.rejoinToken && this.rejoins.get(client.rejoinToken);
      if (dropped && ticket && ticket.match === s.match) {
        ticket.until = Date.now() + this.rejoinMs;
        s.match.playerLeft(s.playerId, { graceMs: this.rejoinMs });
      } else {
        if (client.rejoinToken) this.rejoins.delete(client.rejoinToken);
        s.match.playerLeft(s.playerId);
      }
    }
    const lobby = s.code ? this.lobbies.get(s.code) : null;
    if (lobby) this.leaveLobby(client, lobby);
    this.setState(client, null);
  }

  /** A new connection hands in the token from its last match: within the time limit, and from the
   *  same account (or, for a guest, just the private token), it takes its slot back from the bot. */
  rejoin(client, token) {
    const t = this.rejoins.get(String(token || ''));
    const fail = () => client.send({ t: 'rejoinFail' });
    if (!t || !t.until || Date.now() > t.until || !this.matches.has(t.match)) return fail();
    if (t.userId !== (client.user?.id ?? null)) return fail();
    if (client.state) this.removeEverywhere(client);
    if (!t.match.playerRejoined(t.playerId, client)) return fail();
    t.until = 0;
    client.rejoinToken = token;
    // Back into the party too, if it's still there and has room.
    const lobby = t.code ? this.lobbies.get(t.code) : null;
    let code = null;
    if (lobby && lobby.match === t.match && lobby.members.length < 8 && !(this.canShareParty && !this.canShareParty(client, lobby))) {
      if (!lobby.members.includes(client)) lobby.members.push(client);
      code = lobby.code;
    }
    this.setState(client, { where: 'match', match: t.match, playerId: t.playerId, code });
    const p = t.match.players[t.playerId - 1];
    client.send({ ...t.match.initMessage(p), rejoin: token, rejoined: true });
    if (lobby && code) this.broadcastLobby(lobby);
    this.log?.info?.(`match ${t.match.id} player ${t.playerId} rejoined`);
  }

  /** Quit a match early but stay in the party. */
  leaveMatch(client) {
    const s = client.state;
    if (s?.where !== 'match') return;
    if (client.rejoinToken) this.rejoins.delete(client.rejoinToken);
    s.match.playerLeft(s.playerId);
    this.setState(client, s.code && this.lobbies.has(s.code) ? { where: 'lobby', code: s.code } : null);
    const lobby = this.lobbyOf(client);
    if (lobby) this.broadcastLobby(lobby);
  }

  /** What friends see about this client. */
  describe(client) {
    const s = client.state;
    if (!s) return { where: 'menu' };
    if (s.where === 'queue') return { where: 'queue', mode: s.mode, party: s.code || null };
    if (s.where === 'match') {
      const m = s.match;
      return {
        where: 'match', mode: m.mode, stage: m.stage.name, party: s.code || null,
        endsAt: Date.now() + Math.max(0, m.duration - m.tick) / 30 * 1000, private: m.isPrivate,
      };
    }
    if (s.where === 'lobby') {
      const l = this.lobbies.get(s.code);
      return { where: 'lobby', party: s.code, size: l?.members.length || 1, inMatch: !!l?.match };
    }
    return { where: 'menu' };
  }

  stats() {
    let humans = 0;
    for (const m of this.matches) humans += m.humanCount();
    return {
      matches: this.matches.size,
      playersInMatches: humans,
      queued: Object.fromEntries(Object.keys(this.queues).filter(k => !MODES[k].hidden).map(k => [k, this.queuedCount(k)])),
      parties: this.lobbies.size,
    };
  }
}
