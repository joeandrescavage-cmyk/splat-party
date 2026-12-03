// Friends, online presence, party invites and party voice chat (signaling +
// moderation). Voice audio itself flows peer-to-peer over WebRTC; the server
// only decides WHO may talk to whom and relays the connection setup.
import { STRIKE_LADDER_MS } from '../shared/wordfilter.js';
import { permissionsFor, ASK_PARENT } from './permissions.js';

const MAX_FRIENDS = 200;
const MAX_PENDING = 30;

export function createSocial({ db, mm, log, voiceSweepMs = 5000, voiceEnabled = true }) {
  const online = new Map();     // userId -> Set<client>
  const byCid = new Map();      // connection id -> client
  let nextCid = 1;
  const pendingStatus = new Map(); // userId -> timer (debounce)
  const perms = id => permissionsFor(db, id);
  const shown = id => perms(id).publicName;   // the name other players see (kid accounts: a generated one)

  // ------------------------------------------------------------ presence
  function statusOf(userId) {
    const set = online.get(userId);
    if (!set || !set.size) return { online: false };
    // Most "interesting" connection wins: match > queue > lobby > menu.
    const rank = { match: 3, queue: 2, lobby: 1, menu: 0 };
    let best = { where: 'menu' };
    for (const c of set) {
      const d = mm.describe(c);
      if (rank[d.where] > rank[best.where]) best = d;
    }
    return { online: true, ...best };
  }

  function friendEntries(userId) {
    if (!perms(userId).friends) return [];
    return db.friendList(userId).filter(f => perms(f.id).friends)
      .map(f => ({ ...f, username: shown(f.id), ...(f.status === 'friends' ? statusOf(f.id) : { online: false }) }));
  }

  function sendToUser(userId, msg) {
    for (const c of online.get(userId) || []) c.send(msg);
  }

  function pushFriends(userId) {
    if (!online.has(userId)) return;
    sendToUser(userId, { t: 'friends', list: friendEntries(userId), blocked: db.blockList(userId) });
  }

  /** Tell this user's friends about a change (debounced so quick changes coalesce). */
  function announce(userId, toast) {
    if (!perms(userId).friends) return;   // kid account without friends: nobody hears about it
    if (toast) {
      for (const f of db.friendList(userId)) if (f.status === 'friends' && perms(f.id).friends) sendToUser(f.id, { t: 'toast', msg: toast, kind: 'friend' });
    }
    clearTimeout(pendingStatus.get(userId));
    pendingStatus.set(userId, setTimeout(() => {
      pendingStatus.delete(userId);
      const me = db.userById(userId);
      if (!me) return;
      const st = statusOf(userId);
      for (const f of db.friendList(userId)) {
        if (f.status !== 'friends' || !online.has(f.id) || !perms(f.id).friends) continue;
        sendToUser(f.id, { t: 'friend', f: { id: userId, username: shown(me.id), level: me.stats.level, status: 'friends', ...st } });
      }
    }, 250));
  }

  function onConnect(client) {
    client.cid = nextCid++;
    byCid.set(client.cid, client);
    if (!client.user) return;
    const id = client.user.id;
    const first = !online.has(id) || !online.get(id).size;
    if (!online.has(id)) online.set(id, new Set());
    online.get(id).add(client);
    pushFriends(id);
    client.send({ t: 'voiceStatus', ...voiceStatus(id) });
    if (first) announce(id, `${shown(client.user.id)} is online!`);
  }

  function onDisconnect(client) {
    byCid.delete(client.cid);
    if (client.voiceOn) { client.voiceOn = false; }
    if (!client.user) return;
    const set = online.get(client.user.id);
    set?.delete(client);
    if (set && !set.size) online.delete(client.user.id);
    announce(client.user.id);
  }

  /** Called by the matchmaker whenever a client's activity changes. */
  function onStatus(client) {
    const prevCode = client._voiceCode;
    const code = client.state?.code || null;
    client._voiceCode = code;
    if (prevCode && prevCode !== code) {
      if (client.voicePeers?.size) { client.voicePeers = new Set(); client.send({ t: 'voicePeers', peers: [], me: client.cid }); }
      refreshVoice(prevCode);
    }
    if (code) refreshVoice(code);
    if (!client.user) return;
    const prev = client._lastWhere;
    client._lastWhere = client.state?.where || 'menu';
    if (prev === 'match' && client._lastWhere !== 'match') announce(client.user.id, `${shown(client.user.id)} finished their match.`);
    else announce(client.user.id);
  }

  // ------------------------------------------------------------ friend actions
  const err = (c, msg) => c.send({ t: 'error', msg });

  function addFriend(client, username) {
    const me = client.user;
    if (!perms(me.id).friends) return err(client, ASK_PARENT.friends);
    const name = typeof username === 'string' ? username.trim() : '';
    const other = name ? db.userByShownName(name) : null;
    // Kid accounts can only be found by the name others see, and only once a parent allowed friends.
    const op = other && perms(other.id);
    if (!other || other.id === me.id || !op.friends || (op.cabined && op.publicName.toLowerCase() !== name.toLowerCase()))
      return err(client, 'No player with that exact username.');
    if (db.isBlocked(me.id, other.id)) return err(client, 'You can\'t add that player.');
    const f = db.friendship(me.id, other.id);
    if (f?.status === 'friends') return err(client, `You're already friends with ${shown(other.id)}.`);
    if (f && f.requester === me.id) return err(client, 'Friend request already sent.');
    if (f && f.requester === other.id) return acceptFriend(client, other.id); // they asked first
    if (db.pendingSent(me.id) >= MAX_PENDING) return err(client, 'Too many pending friend requests. Wait for some answers first.');
    if (db.friendCount(me.id) >= MAX_FRIENDS) return err(client, 'Your friends list is full.');
    db.requestFriend(me.id, other.id);
    client.send({ t: 'toast', msg: `Friend request sent to ${shown(other.id)}.`, kind: 'friend' });
    sendToUser(other.id, { t: 'toast', msg: `${shown(me.id)} wants to be friends!`, kind: 'request' });
    pushFriends(me.id); pushFriends(other.id);
  }

  function acceptFriend(client, otherId) {
    const me = client.user;
    if (!perms(me.id).friends) return err(client, ASK_PARENT.friends);
    const f = db.friendship(me.id, otherId);
    if (!f || f.status !== 'pending' || f.requester === me.id) return;
    if (db.friendCount(me.id) >= MAX_FRIENDS) return err(client, 'Your friends list is full.');
    db.acceptFriend(me.id, otherId);
    const other = db.userById(otherId);
    sendToUser(otherId, { t: 'toast', msg: `${shown(me.id)} accepted your friend request!`, kind: 'friend' });
    client.send({ t: 'toast', msg: `You and ${shown(otherId)} are now friends!`, kind: 'friend' });
    pushFriends(me.id); pushFriends(otherId);
    if (client.state?.code) refreshVoice(client.state.code);
  }

  function removeFriend(client, otherId) {
    db.removeFriend(client.user.id, otherId);
    pushFriends(client.user.id); pushFriends(otherId);
    if (client.state?.code) refreshVoice(client.state.code);
  }

  function block(client, otherId) {
    if (otherId === client.user.id) return;
    db.block(client.user.id, otherId);
    // If you're in the same party, the blocker stays and the blocked player is moved out.
    const lobby = mm.lobbyOf(client);
    if (lobby) for (const c of [...lobby.members]) if (c.user?.id === otherId && c.state?.where !== 'match') {
      mm.removeEverywhere(c);
      c.send({ t: 'menu' });
      c.send({ t: 'toast', msg: 'You left the party.', kind: 'info' });
    }
    pushFriends(client.user.id); pushFriends(otherId);
    if (client.state?.code) refreshVoice(client.state.code);
  }

  // Friends only count while both accounts are allowed friends (a kid account needs a parent's OK).
  const areFriends = (a, b) => db.friendship(a, b)?.status === 'friends' && perms(a).friends && perms(b).friends;
  function friendClients(userId) { return [...(online.get(userId) || [])]; }

  /** "Join" on a friend: join their party, or wait for them to finish. */
  function joinFriend(client, friendId) {
    const me = client.user;
    if (!perms(me.id).parties) return err(client, ASK_PARENT.parties);
    if (!perms(friendId).parties) return err(client, 'Your friend can\'t join parties right now.');
    if (!areFriends(me.id, friendId)) return err(client, 'You can only join friends.');
    const conns = friendClients(friendId);
    if (!conns.length) return err(client, 'Your friend is offline.');
    const friend = db.userById(friendId);
    const busy = conns.find(c => c.state?.code) || conns.find(c => c.state?.where === 'match') || conns.find(c => c.state?.where === 'queue') || conns[0];
    const st = busy.state;

    if (st?.code && mm.lobbies.has(st.code)) {
      const lobby = mm.lobbies.get(st.code);
      if (lobby.queued) return err(client, `${shown(friendId)}'s party is searching for a match. Try again in a moment!`);
      mm.joinLobby(client, st.code, { trusted: true });   // friendship checked above
      if (lobby.match) client.send({ t: 'toast', msg: `You joined ${shown(friendId)}'s party. They're mid-match, so hang tight!`, kind: 'party' });
      return;
    }
    // Friend is solo (menu / queue / match): open a party and wait for them.
    let lobby = mm.lobbyOf(client);
    if (!lobby || lobby.host !== client) lobby = mm.createLobby(client, 'soak');
    if (st?.where === 'match' || st?.where === 'queue') {
      lobby.waitFor.add(friendId);
      sendToUser(friendId, { t: 'toast', msg: `${shown(me.id)} is waiting for you in a party. You'll join after this match.`, kind: 'party' });
      client.send({ t: 'toast', msg: `Waiting for ${shown(friendId)}. They'll join your party when their match ends.`, kind: 'party' });
    } else {
      lobby.invited.add(friendId);
      sendToUser(friendId, { t: 'invite', from: shown(me.id), fromId: me.id, code: lobby.code });
      client.send({ t: 'toast', msg: `Invite sent to ${shown(friendId)}!`, kind: 'party' });
    }
    mm.broadcastLobby(lobby);
  }

  function inviteFriend(client, friendId) {
    const me = client.user;
    if (!perms(me.id).parties) return err(client, ASK_PARENT.parties);
    if (!perms(friendId).parties) return err(client, 'Your friend can\'t join parties right now.');
    if (!areFriends(me.id, friendId)) return;
    let lobby = mm.lobbyOf(client);
    if (!lobby) lobby = mm.createLobby(client, 'soak');
    lobby.invited.add(friendId);   // lets this friend join by the party's private id
    sendToUser(friendId, { t: 'invite', from: shown(me.id), fromId: me.id, code: lobby.code });
    client.send({ t: 'toast', msg: 'Invite sent!', kind: 'party' });
  }

  // ------------------------------------------------------------ voice
  function voiceStatus(userId) {
    const v = db.voice(userId);
    const now = Date.now();
    const banned = v.muted_until === -1;
    const muted = banned || v.muted_until > now;
    // Party voice chat (friends only): 13+ accounts, or a kid account whose parent turned voice on
    // (see permissions.js). Moderator bans and strike mutes still apply on top.
    // VOICE_ENABLED=0 on the server switches voice off for everyone at once (the sweep cuts live calls).
    const ageOk = perms(userId).voice;
    const allowed = voiceEnabled && ageOk && !banned;
    const reason = !voiceEnabled ? 'off' : banned ? 'banned' : !v.age_group ? 'age' : !ageOk ? 'parent' : muted ? 'muted' : null;
    return { allowed, reason, canTalk: allowed && !muted, mutedUntil: v.muted_until, banned, strikes: v.strikes };
  }

  /** Take one connection out of voice right now: voice off, no peers, and it's told why. */
  function dropVoice(c) {
    c.voiceOn = false; c.voicePeers = new Set();
    c.send({ t: 'voiceStatus', ...voiceStatus(c.user.id) }); c.send({ t: 'voicePeers', peers: [], me: c.cid });
  }

  /** Recompute who can hear whom inside a party and tell everyone. Only players who may talk right
   *  now get peers: banned (or age-blocked) players are switched off, and muted players are left out
   *  of everyone's peer lists until the mute ends (the sweep below puts them back), so the server
   *  relays no call setup for them at all. Nothing depends on other players' games honouring a flag. */
  function refreshVoice(code) {
    const lobby = mm.lobbies.get(code);
    for (const c of lobby?.members || []) if (c.voiceOn && c.user && !voiceStatus(c.user.id).allowed) dropVoice(c);
    const members = lobby ? lobby.members.filter(c => c.voiceOn && c.user && c.state?.code === code) : [];
    for (const c of members) if (!voiceStatus(c.user.id).canTalk && c.voicePeers?.size) {
      c.voicePeers = new Set(); c.send({ t: 'voicePeers', peers: [], me: c.cid });
    }
    const talkers = members.filter(c => voiceStatus(c.user.id).canTalk);
    for (const c of talkers) {
      const peers = talkers.filter(o => o !== c && areFriends(c.user.id, o.user.id) && !db.isBlocked(c.user.id, o.user.id))
        .map(o => ({ cid: o.cid, name: shown(o.user.id), canTalk: voiceStatus(o.user.id).canTalk }));
      c.voicePeers = new Set(peers.map(p => p.cid));
      c.send({ t: 'voicePeers', peers, me: c.cid });
    }
  }

  /** A moderator action or strike landed: every open connection of this player loses voice peers at
   *  once (banned players are switched off), and each party they're in is recomputed. */
  function revokeVoice(userId) {
    const parties = new Set();
    for (const c of online.get(userId) || []) {
      const st = voiceStatus(userId);
      c._voiceKey = voiceKey(st);
      if (!st.allowed && c.voiceOn) dropVoice(c);
      else { c.send({ t: 'voiceStatus', ...st }); if (c.voicePeers?.size) { c.voicePeers = new Set(); c.send({ t: 'voicePeers', peers: [], me: c.cid }); } }
      if (c.state?.code) parties.add(c.state.code);
    }
    for (const code of parties) refreshVoice(code);
  }

  // Moderators mute and ban from the admin tool, a separate process that only writes the database,
  // and mutes run out on their own. So every few seconds re-check everyone with voice on, and when
  // their status changed, tell them and refresh their party at once.
  const voiceKey = st => `${st.allowed}|${st.canTalk}|${st.reason}`;
  const sweep = setInterval(() => {
    const parties = new Set();
    for (const set of online.values()) for (const c of set) {
      if (!c.voiceOn || !c.user) continue;
      const st = voiceStatus(c.user.id), k = voiceKey(st);
      if (c._voiceKey === undefined) { c._voiceKey = k; continue; }
      if (k === c._voiceKey) continue;
      c._voiceKey = k;
      c.send({ t: 'voiceStatus', ...st });
      if (c.state?.code) parties.add(c.state.code);
    }
    for (const code of parties) refreshVoice(code);
  }, voiceSweepMs);
  sweep.unref?.();

  function voiceStrike(client, cat, word) {
    const id = client.user.id;
    const v = db.voice(id);
    const now = Date.now();
    if (v.muted_until === -1 || v.muted_until > now) return; // already muted; ignore duplicates
    const strikes = v.strikes + 1;
    const dur = STRIKE_LADDER_MS[Math.min(strikes, STRIKE_LADDER_MS.length) - 1];
    const until = dur === Infinity ? -1 : now + dur;
    db.setVoice(id, { ...v, strikes, muted_until: until });
    db.addStrike(id, String(cat).slice(0, 20), String(word).slice(0, 40));
    log.info(`voice strike user=${id} n=${strikes} cat=${cat}`);
    sendToUser(id, { t: 'voiceStatus', ...voiceStatus(id), struck: { cat, strikes } });
    revokeVoice(id);
  }

  // ------------------------------------------------------------ message router
  function handle(client, msg) {
    switch (msg.t) {
      case 'friendSearch':
      case 'friendAdd': case 'friendAccept': case 'friendDecline': case 'friendRemove':
      case 'block': case 'blockName': case 'unblock': case 'joinFriend': case 'inviteFriend': case 'report':
      case 'voiceSetup': case 'voiceOn': case 'voiceOff': case 'voiceStrike': case 'rtc':
        if (!client.user) { err(client, 'Log in to use friends and voice chat.'); return true; }
        break;
      case 'joinParty': // accept an invite
        mm.joinLobby(client, msg.code); return true;
      case 'queueParty': mm.queueParty(client, String(msg.mode)); return true;
      case 'leaveMatch': mm.leaveMatch(client); return true;
      default: return false;
    }
    const num = v => (Number.isInteger(v) ? v : -1);
    switch (msg.t) {
      case 'friendSearch': {       // find players by the start of their username
        const q = String(msg.q || '').trim().slice(0, 16), now = Date.now();
        if (q.length < 2 || now - (client.lastSearch || 0) < 300) break;
        client.lastSearch = now;
        const list = db.searchUsers(q, 10)
          .filter(u => u.id !== client.user.id && !db.isBlocked(client.user.id, u.id) && !perms(u.id).cabined)
          .slice(0, 8)
          .map(u => ({ username: u.username, level: u.level, online: !!online.get(u.id)?.size, status: db.friendship(client.user.id, u.id)?.status || null }));
        client.send({ t: 'friendSearch', q, list });
        break;
      }
      case 'friendAdd': addFriend(client, msg.username); break;
      case 'friendAccept': acceptFriend(client, num(msg.id)); break;
      case 'friendDecline': case 'friendRemove': removeFriend(client, num(msg.id)); break;
      case 'block': block(client, num(msg.id)); break;
      case 'blockName': {
        const other = typeof msg.username === 'string' ? db.userByShownName(msg.username) : null;
        if (!other) { err(client, 'Guests can\'t be blocked, but you can mute them.'); break; }
        block(client, other.id);
        client.send({ t: 'toast', msg: `Blocked ${shown(other.id)}. You won't hear each other or be in the same party.`, kind: 'info' });
        break;
      }
      case 'unblock': db.unblock(client.user.id, num(msg.id)); pushFriends(client.user.id); break;
      case 'joinFriend': joinFriend(client, num(msg.id)); break;
      case 'inviteFriend': inviteFriend(client, num(msg.id)); break;
      case 'report': {
        const other = typeof msg.username === 'string' ? db.userByShownName(msg.username) : null;
        if (other && other.id !== client.user.id) {
          db.report(client.user.id, other.id, msg.reason);
          client.send({ t: 'toast', msg: 'Thanks. Our team will review this report.', kind: 'info' });
        }
        break;
      }
      case 'voiceSetup':   // status only. The age answer is set in one place: POST /api/age (or at sign-up).
        client.send({ t: 'voiceStatus', ...voiceStatus(client.user.id) });
        break;
      case 'voiceOn': {
        const st = voiceStatus(client.user.id);
        if (!st.allowed) { client.send({ t: 'voiceStatus', ...st }); break; }
        client.voiceOn = true; client._voiceKey = voiceKey(st);
        if (client.state?.code) refreshVoice(client.state.code);
        break;
      }
      case 'voiceOff':
        client.voiceOn = false;
        if (client.state?.code) refreshVoice(client.state.code);
        break;
      case 'voiceStrike': voiceStrike(client, msg.cat, msg.word); break;
      case 'rtc': {
        // Relay WebRTC setup only between current voice peers.
        const to = byCid.get(num(msg.to));
        if (!to || !client.voicePeers?.has(to.cid) || !to.voicePeers?.has(client.cid)) break;
        // Re-check both players now, not just the peer lists: a ban or mute stops the relay at once.
        if (!to.user || !voiceStatus(client.user.id).canTalk || !voiceStatus(to.user.id).canTalk) break;
        const data = msg.data;
        if (!data || typeof data !== 'object' || JSON.stringify(data).length > 12000) break;
        to.send({ t: 'rtc', from: client.cid, data });
        break;
      }
    }
    return true;
  }

  /** Matchmaker hook: is this player a friend of someone in the party? (friends-only invites) */
  function friendOfMember(client, lobby) {
    if (!client.user) return false;
    return lobby.members.some(m => m.user && areFriends(client.user.id, m.user.id));
  }

  /** Matchmaker hook: how a new party starts. Kid accounts (under 13 or no answer, see
   *  permissions.js) start friends-only; guests keep link parties (Joe's call, Round 6). */
  function defaultAccess(client) {
    return client.user && perms(client.user.id).cabined ? 'friends' : 'link';
  }

  /** Matchmaker hook: may this player create or join parties? (Guests: yes, Joe's call, Round 6.) */
  function canParty(client) { return !client.user || perms(client.user.id).parties; }

  /** Matchmaker hook: blocked players can't share a party. */
  function canShareParty(client, lobby) {
    if (!client.user) return true;
    return !lobby.members.some(m => m.user && db.isBlocked(client.user.id, m.user.id));
  }

  /** The age answer was saved (POST /api/age): tell every open tab of that player. */
  function pushVoiceStatus(userId) { sendToUser(userId, { t: 'voiceStatus', ...voiceStatus(userId) }); }

  return { canShareParty, friendOfMember, defaultAccess, canParty, perms, onConnect, onDisconnect, onStatus, handle, statusOf, voiceStatus, revokeVoice, pushVoiceStatus, online };
}
