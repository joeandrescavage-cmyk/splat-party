// Menus, accounts, friends, parties, results: everything outside the match.
/* global BABYLON */
import { MAINS, SUBS, SPECIALS, CHARACTERS, ROSTER, MODES, PUBLIC_MODES, LAUNCH_PLAYLIST, DEFAULT_MODE, TICK_RATE, DEFAULT_LOADOUT, sanitizeLoadout, CAREER_SECONDS, RESULTS_SECONDS } from '/shared/config.js';
const modeName = m => MODES[m]?.name || m;
import { STAGES, stageById, currentRotation } from '/shared/stages.js';
import { AWARDS, MEDALS, RANKS, xpForLevel, levelFromXp, rankForLevel, applyMatch, emptyStats } from '/shared/progression.js';
import { mountPodium } from './podium3d.js';
import { eventBadgeInfo } from '/shared/events.js';
import { itemForStage } from '/shared/items.js';
import { Net, LocalServer, OfflineNet } from './net.js';
import { CHAPTERS, careerOverview, currentChapter, careerRank } from '/shared/career.js';
import { seasonInfo, weekInfo, passReward, PASS_TIERS, PASS_POINTS_PER_TIER, matchmakingModes } from '/shared/season.js';
import { pad, startMenuNav } from './gamepad.js';
import { Game, detectQuality, loadBinds, saveBinds, DEFAULT_BINDS, loadPadSens } from './game3d.js';
import { Audio } from './audio.js';
import { gearIcon } from './icons.js';
import { Training } from './training.js';
import { Voice } from './voice.js';
import { CHAR_COLORS } from './scene/puppet3d.js';
import { loadCharModels, buildModelPuppet } from './scene/charmodel.js';
import { glossMaterial, toonMaterial } from './scene/materials.js';
import { CATALOG, ITEMS, SHOP_TABS, ownsItem, enforceOwnership, CASH_RULES, RARITY, rarityOf } from '/shared/shop.js';
import { mountLockerStage } from './lockerStage.js';
import { drawBeachPad, SUN, POOL, AQUA } from './scene/summerpad.js';
import { loadStick, saveStick, loadAssist, ASSIST, loadTouchSens } from './touch.js';
import { revealReward, revealOpen } from './reveal.js';
import { showTitle } from './title.js';
import { autoFullscreenOn, attachMatchOverlay, setAutoFullscreen, isTouchDevice, canFullscreen } from './fullscreen.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const audio = new Audio();
// The offline preview build (no game server) sets window.SPLAT_OFFLINE.
const OFFLINE = !!window.SPLAT_OFFLINE;
const net = OFFLINE ? new OfflineNet({ t: 'welcome', rotation: currentRotation(), now: Date.now(), user: null, ice: [] }) : new Net();
const offlineNote = () => toast('Online play turns on once the game is running on its server. Try Practice or Training Island!', 'party');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

// Guest progress lives in 'sp_guest_stats'; 'sp_guest' is the guest's name. (A build briefly saved
// the stats under 'sp_guest': move them over and give the guest back a name.)
{ const old = store.get('sp_guest', null); if (old && typeof old === 'object') { store.set('sp_guest_stats', old); store.set('sp_guest', 'Guest' + Math.floor(Math.random() * 9000 + 1000)); } }
const S = {
  user: null, googleEnabled: false, rotation: null, events: [],
  loadout: sanitizeLoadout(store.get('sp_loadout', DEFAULT_LOADOUT)),
  guestName: store.get('sp_guest', 'Guest' + Math.floor(Math.random() * 9000 + 1000)),
  friends: [], blocked: [], party: null, queue: null, game: null, lastEnd: null, voice: null,
};
store.set('sp_guest', S.guestName);
window.addEventListener('sp-toast', e => toast(e.detail.msg, e.detail.kind));

// ===================================================================== screens
// Menu music: starts on the first tap or key press (browsers need one), plays on every menu
// screen, and comes back when a match ends.
let gestured = false;
function menuMusic() {
  if (!gestured || S.game) return;
  if (audio.playing && audio.style?.name === 'Lobby Party') return;
  audio.startMusic('menu');
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { if (!gestured) { gestured = true; setTimeout(menuMusic, 50); } }, { passive: true });

// Controller: d-pad / left stick moves between buttons, A presses, B goes back.
startMenuNav({ inMenu: () => !S.game, onBack: () => { if (!$('#home').classList.contains('hidden')) return; show('home'); } });
window.addEventListener('sp-pad', () => { gestured = true; audio.ensure(); menuMusic(); toast('Controller connected. D-pad to move, A to select, B to go back.', 'friend'); });
window.addEventListener('gamepadconnected', () => { /* the first button press announces it */ });

function show(id) {
  if (id !== 'results') { clearInterval(S.resTimer); S.resTimer = null; S.podiumOff?.(); S.podiumOff = null; }
  setTimeout(menuMusic, 100);
  for (const s of $$('.screen')) s.classList.toggle('hidden', s.id !== id);
  document.body.dataset.screen = id;
  $('#game').classList.add('hidden');
  $('#app').classList.remove('hidden');
  if (id === 'home') { refreshHome(); startPreview(); } else stopPreview();
  if (id !== 'locker' && S.lockerStage) { S.lockerStage.dispose(); S.lockerStage = null; S.tryOn = null; }
}
for (const b of $$('.screen .back:not(#party-leave)')) b.onclick = () => { audio.click(); show('home'); };

function toast(msg, kind = 'info', actions = []) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<span>${esc(msg)}</span>`;
  for (const [label, fn] of actions) {
    const b = document.createElement('button'); b.textContent = label; b.onclick = () => { fn(); el.remove(); };
    el.appendChild(b);
  }
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), actions.length ? 12000 : 4200);
}

function modal(html, onMount, { drawer = false } = {}) {
  $('#modal-body').innerHTML = html;
  $('#modal').classList.toggle('drawer', drawer);
  $('#modal').classList.remove('hidden');
  // Every slider shows its value next to it, live.
  for (const r of $('#modal-body').querySelectorAll('input[type=range]')) {
    const out = document.createElement('output'); out.className = 'range-val';
    const show = () => { out.textContent = r.max <= 1 ? Math.round(r.value * 100) + '%' : Number(r.value).toFixed(Number(r.step) < 0.1 ? 2 : 1) + '×'; };
    r.after(out); show(); r.addEventListener('input', show);
  }
  onMount?.($('#modal-body'));
}
const closeModal = () => { $('#modal').classList.add('hidden'); $('#modal').classList.remove('drawer'); };
$('#modal .close').onclick = closeModal;
$('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };

const displayName = () => (S.user ? S.user.username : S.guestName);

// ===================================================================== account
async function refreshMe() {
  if (OFFLINE) { renderTop(); return; }
  try {
    const r = await (await fetch('/api/me', { cache: 'no-store' })).json();
    S.user = r.user; S.account = r.account || null; S.googleEnabled = r.googleEnabled; S.history = r.history || [];
    if (S.account?.cabined) kidWelcome();
    if (r.needsAge && !S.askedAge) { S.askedAge = true; setTimeout(ageModal, 400); }
    if (S.user?.loadout) S.loadout = sanitizeLoadout(S.user.loadout);
    S.loadout = enforceOwnership(S.loadout, S.user?.owned || null);
  } catch {}
  renderTop();
}

function renderTop() {
  $('#me-name').textContent = displayName();
  const guest = S.user ? null : store.get('sp_guest_stats', null);
  $('#me-level').textContent = S.user ? `Lv ${S.user.level}` : `Lv ${guest?.level || 1}`;
  $('#btn-cash').hidden = !S.user;
  if (S.user) $('#me-cash').textContent = (S.user.cash || 0).toLocaleString();
  $('#btn-friends').hidden = !S.user;
  const on = S.friends.filter(f => f.status === 'friends' && f.online).length;
  $('#friends-online').textContent = on || '';
}

function authModal(tab = 'login') {
  const g = S.googleEnabled ? `<button type="button" class="google" id="g-signin"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.3 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.7-4-13.5-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button><p class="hint" style="text-align:center">or</p>` : '';
  modal(`
    <h2>Save your progress</h2>
    <p class="hint">Keep your XP, levels and badges, add friends, and join parties.</p>
    <div class="tabs"><button data-t="login">Log in</button><button data-t="register">Sign up</button></div>
    ${g}
    <form id="auth-form">
      <input name="username" placeholder="Username" autocomplete="username" maxlength="16" required>
      <input name="password" type="password" placeholder="Password (8+ characters)" autocomplete="current-password" minlength="8" maxlength="128" required>
      <fieldset class="age-q" hidden><legend>Are you 13 or older?</legend>
        <label><input type="radio" name="age" value="13plus"> Yes</label>
        <label><input type="radio" name="age" value="under13"> No</label></fieldset>
      <div class="err"></div>
      <button id="auth-go">Log in</button>
      <p class="hint">Pick a username that isn't your real name. We never ask for your email.</p>
    </form>`, body => {
    let mode = tab;
    const setTab = t => {
      mode = t;
      body.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
      body.querySelector('#auth-go').textContent = t === 'login' ? 'Log in' : 'Create account';
      body.querySelector('[name=password]').autocomplete = t === 'login' ? 'current-password' : 'new-password';
      body.querySelector('.age-q').hidden = t === 'login';
    };
    setTab(tab);
    body.querySelectorAll('.tabs button').forEach(b => (b.onclick = () => setTab(b.dataset.t)));
    // The age question comes before Google too, so a new account is made with its answer.
    body.querySelector('#g-signin')?.addEventListener('click', () => {
      const age = body.querySelector('[name=age]:checked')?.value;
      if (!age) {
        body.querySelector('.age-q').hidden = false;
        body.querySelector('.err').textContent = 'Please answer: are you 13 or older?';
        return;
      }
      location.href = `/api/auth/google?age=${age}`;
    });
    body.querySelector('#auth-form').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const err = body.querySelector('.err');
      err.textContent = '';
      if (mode === 'register' && !fd.get('age')) { err.textContent = 'Please answer: are you 13 or older?'; return; }
      try {
        const r = await fetch(`/api/${mode}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: fd.get('username'), password: fd.get('password'), age: fd.get('age') || undefined }) });
        const j = await r.json();
        if (!r.ok) { err.textContent = j.error || 'Something went wrong.'; return; }
        closeModal();
        await refreshMe();
        net.reconnect();   // the socket picks up the new login
        toast(mode === 'login' ? `Welcome back, ${S.user.username}!` : `Welcome to Splat Party, ${S.user.username}!`, 'friend');
        saveLoadout();
      } catch { err.textContent = 'Could not reach the server.'; }
    };
  });
}

/** One question, asked once, for accounts that never answered it (Google sign-in, older accounts). */
// Neutral on purpose: no hint about what either answer changes, nothing pre-selected. Voice chat
// explains its own age rule on the voice screen, only to players it applies to.
function ageModal() {
  modal(`
    <h2>Quick question</h2>
    <p>Are you 13 or older?</p>
    <div class="row"><button data-age="13plus" class="secondary">Yes</button><button data-age="under13" class="secondary">No</button></div>`, body => {
    for (const b of body.querySelectorAll('[data-age]')) b.onclick = async () => {
      try { await fetch('/api/age', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ age: b.dataset.age }) }); } catch {}
      closeModal();   // the server tells every open tab the new voice status
    };
  });
}
// Answered in another tab: close this tab's copy of the question.
net.on('voiceStatus', m => { if (m.reason !== 'age' && !$('#modal').classList.contains('hidden') && $('#modal [data-age]')) closeModal(); });

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  S.user = null; S.friends = [];
  S.loadout = enforceOwnership(S.loadout, null);
  renderTop(); net.reconnect(); show('home');
}

function saveLoadout() {
  S.loadout = enforceOwnership(S.loadout, S.user?.owned || null);
  store.set('sp_loadout', S.loadout);
  net.send({ t: 'hello', name: displayName(), loadout: S.loadout, rookie: store.get('sp_played', 0) < 3 });
}

// ===================================================================== home
function refreshHome() {
  renderDaily();
  renderLoadoutSummary();
  const r = S.rotation;
  const list = $('#rotation-list');
  if (r && list) {
    const items = [...r.stages.map(id => ({ id, ev: false })), ...(r.eventStages || []).map(id => ({ id, ev: true }))];
    list.innerHTML = items.map(({ id, ev }) => {
      const st = stageById(id), it = itemForStage(id);
      return `<div class="stage ${ev ? 'event' : ''}"><span><b>${esc(st.name)}</b><br><small>${esc(st.blurb || '')}</small></span><small title="${esc(it.desc)}">${it.icon}</small></div>`;
    }).join('');
    const mins = Math.max(0, Math.round((r.endsAt - Date.now()) / 60000));
    $('#rotation-timer').textContent = `New stages in ${Math.floor(mins / 60)}h ${mins % 60}m`;
  }
  const ev = (S.rotation?.events || [])[0];
  const banner = $('#event-banner');
  if (ev) {
    const days = Math.ceil((ev.end - Date.now()) / 86400000);
    banner.hidden = false;
    banner.className = `event ${ev.id}`;
    banner.innerHTML = `${ev.id === 'newyear' ? '🎆' : '🎄'} ${esc(ev.name)} is on! <small>Glowing snow stage, festive fits and a limited badge.</small>`; void days;
  } else banner.hidden = true;
  renderPlay();
}

// ---- The big Play button: one tap into a match. The chips under it pick the mode (remembered).
const modeSub = m => `${MODES[m].rules === 'ffa' ? `${MODES[m].perTeam * 2} players · no teams` : `${MODES[m].perTeam}v${MODES[m].perTeam}`} · 3 min`;
const isRookie = () => store.get('sp_played', 0) < 1;
// First-timers go straight into Crew Clash, the easiest mode to understand; the featured mode comes later.
function playMode() { const m = store.get('sp_mode', null), list = matchmakingModes(); return list.includes(m) ? m : isRookie() ? DEFAULT_MODE : (weekInfo().featured || DEFAULT_MODE); }
function renderPlay() {
  const box = $('#mode-chips'); if (!box) return;
  const cur = playMode(), feat = weekInfo().featured;
  box.innerHTML = matchmakingModes().map(m => `<button class="lb-chip mode ${m === cur ? 'on' : ''} ${m === feat ? 'featured' : ''}" data-mode="${m}" role="radio" aria-checked="${m === cur}" title="${esc(MODES[m].desc)}"><span>${MODES[m].icon}</span>${esc(MODES[m].short || MODES[m].name)}${m === feat ? '<em>+50%</em>' : ''}</button>`).join('');
  for (const b of box.querySelectorAll('.lb-chip')) b.onclick = () => { audio.click(); store.set('sp_mode', b.dataset.mode); renderPlay(); };
  $('#play-name').textContent = MODES[cur].name;
  $('#play-sub').textContent = `${modeSub(cur)} · ${MODES[cur].desc}`;
  $('#play-k').textContent = cur === feat ? 'Quick match · featured +50%' : 'Quick match';
  // Until the first match is done, the home screen is just the big Play button (and your kid).
  const rookie = isRookie();
  document.body.classList.toggle('rookie', rookie);
  if (rookie) { $('#play-k').textContent = 'Your first match'; $('#play-name').textContent = 'Play now'; $('#play-sub').textContent = `${MODES[cur].name} · ${modeSub(cur)} · ${MODES[cur].desc}`; }
}
function showBoard() {
  modal('<h2>🏆 Top players</h2><ol id="leaderboard" class="board"><li class="hint">Loading…</li></ol>');
  if (OFFLINE) { $('#leaderboard').innerHTML = '<li class="hint">The leaderboard goes live once the game is on its server.</li>'; return; }
  fetch('/api/leaderboard').then(r => r.json()).then(j => {
    $('#leaderboard').innerHTML = j.top.slice(0, 20).map(p => `<li><b>${esc(p.username)}</b> <small>Lv ${p.level} · ${esc(p.rank)}</small></li>`).join('') || '<li class="hint">Be the first!</li>';
  }).catch(() => {});
}

function renderLoadoutSummary() {
  const l = S.loadout, c = CHARACTERS[l.char];
  $('#loadout-summary').innerHTML = `<div class="ls-name">${esc(c.name)}</div><div class="ls-ab"><b>${esc(c.ability)}</b> ${esc(c.abilityDesc)}</div>
    <div class="ls-gear"><span>${esc(MAINS[l.main].name)}</span><span>${esc(SUBS[l.sub].name)}</span><span>${esc(SPECIALS[l.special].name)}</span></div>`;
}

// The home screen's hero stage: your character on a beach-ball pool float with two
// crewmates behind, drifting neon confetti and a slow camera sway.
let preview = null;
function startPreview() {
  stopPreview();
  const canvas = $('#char-preview');
  if (!window.BABYLON || !canvas.offsetParent) return;
  try {
    const B = BABYLON;
    const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, alpha: true, antialias: true });
    engine.setHardwareScalingLevel(1 / Math.min(1.5, window.devicePixelRatio || 1));
    const scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0, 0, 0, 0);
    const cam = new B.ArcRotateCamera('c', -Math.PI / 2, 1.38, 29, new B.Vector3(0, 2.2, 0), scene);
    cam.fov = 0.6;
    new B.HemisphericLight('h', new B.Vector3(0.3, 1, -0.5), scene).intensity = 1.05;
    new B.DirectionalLight('d', new B.Vector3(-0.4, -1, 0.6), scene).intensity = 0.8;
    const mat = toonMaterial(scene, 'pv');
    const outfit = null;                                  // your own look in the lobby; holiday outfits are for the holiday level
    const TEAM = POOL, TEAM2 = SUN;
    // Podium: a glossy disc with a big paint splat, plus a glowing ring.
    const pod = B.MeshBuilder.CreateCylinder('pod', { diameter: 9.5, height: 0.7, tessellation: 48 }, scene);
    pod.position.y = -0.35;
    const pt = new B.DynamicTexture('pt', { width: 512, height: 512 }, scene, true), g = pt.getContext();
    drawBeachPad(g, 512);
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    pt.update();
    const pm = new B.StandardMaterial('pm', scene); pm.diffuseTexture = pt; pm.emissiveTexture = pt; pm.emissiveColor = new B.Color3(0.7, 0.7, 0.7); pm.specularPower = 64;
    pod.material = pm;
    const glow = B.MeshBuilder.CreateTorus('glow', { diameter: 10.2, thickness: 0.22, tessellation: 64 }, scene);
    const gm = new B.StandardMaterial('gm', scene); gm.emissiveColor = B.Color3.FromHexString(TEAM2); gm.disableLighting = true; glow.material = gm; glow.position.y = 0.02;
    // Drifting neon confetti.
    const blobs = [], CONF = [AQUA, POOL, SUN, '#ff8a3d'];
    for (let i = 0; i < 14; i++) {
      const sz = 0.25 + rnd() * 0.3, m = B.MeshBuilder.CreateBox('b' + i, { width: sz, height: sz * 0.25, depth: sz * 1.6 }, scene);
      const bm = new B.StandardMaterial('bm' + i, scene); bm.emissiveColor = B.Color3.FromHexString(CONF[i % 4]); bm.disableLighting = true; m.material = bm;
      blobs.push({ m, a: rnd() * 7, r: 4 + rnd() * 5, y: rnd() * 9, v: 0.5 + rnd() * 0.9 });
    }
    let p = null, t = 0; const crew = [];
    const want = { char: S.loadout.char, gear: S.loadout.main };
    const others = ROSTER.filter(c => c !== want.char).sort(() => Math.random() - 0.5).slice(0, 2);
    loadCharModels(scene, [want.char, ...others], [want.gear, 'soaker', 'tank']).then(() => {
      if (scene.isDisposed) return;
      p = buildModelPuppet(scene, { char: want.char, teamColor: TEAM, gear: want.gear, id: 1, material: mat, outfit,
        hat: S.loadout.hat, wrap: S.loadout.wrap, recolor: ITEMS['outfit:' + S.loadout.outfit]?.colors, pet: S.loadout.pet || null, petSide: -1 });
      p.ring.setEnabled(false);
      others.forEach((c, i) => {
        const q = buildModelPuppet(scene, { char: c, teamColor: TEAM, gear: i ? 'tank' : 'soaker', id: 2 + i, material: mat, outfit });
        q.ring.setEnabled(false); q.root.position.set(i ? 5.4 : -5.4, 0, 3.6); q.root.scaling.setAll(0.82); q.root.rotation.y = Math.PI + (i ? -0.35 : 0.35);
        q.anim(i ? 'idle' : 'emote-yes'); crew.push(q);
      });
    }).catch(() => {});
    engine.runRenderLoop(() => {
      const dt = engine.getDeltaTime() / 1000; t += dt;
      if (p) { p.root.rotation.y = Math.PI + Math.sin(t * 0.6) * 0.7; p.anim(Math.floor(t / 4) % 3 === 1 ? 'holding-right-shoot' : Math.floor(t / 4) % 3 === 2 ? 'emote-yes' : 'idle'); }
      for (const b of blobs) { b.y += b.v * dt; if (b.y > 10) b.y = -0.5; b.m.position.set(Math.cos(b.a + t * 0.2) * b.r, b.y, Math.sin(b.a + t * 0.2) * b.r * 0.6 + 1); b.m.rotation.set(t * b.v * 1.7 + b.a, t * 0.9 + b.a, t * b.v); }
      glow.scaling.setAll(1 + Math.sin(t * 2.2) * 0.015);
      cam.alpha = -Math.PI / 2 + Math.sin(t * 0.35) * 0.12;
      scene.render();
    });
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    preview = { engine, scene, onResize };
  } catch { preview = null; }
}
function stopPreview() { if (preview) { window.removeEventListener('resize', preview.onResize); preview.engine.dispose(); preview = null; } }

// ===================================================================== locker
const owns = id => ownsItem(S.user?.owned || null, id);
// The Locker: a big 3D stage with your character, tabs for each slot, rarity-colored cards.
// Hover (or tap) to try things on; owned items equip with a cheer, others link to the Shop.
const BIND_LABELS = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', jump: 'Jump / climb', swim: 'Sprint', dash: 'Sugar Rush', sub: 'Secondary', special: 'Special', fire2: 'Shoot (key)', reload: 'Reload', map: 'Map' };
const LOCKER_TABS = [
  { id: 'char', name: 'Character', hint: 'Characters are free. Each one has a small ability.' },
  { id: 'main', name: 'Blaster', hint: 'Your main dart blaster.' },
  { id: 'sub', name: 'Secondary', hint: 'Q, middle-click or RB.' },
  { id: 'special', name: 'Special', hint: 'E or Y. Charges up as you tag people.' },
  { id: 'perk', name: 'Perk', hint: 'One small boost.' },
  { id: 'wrap', name: 'Blaster Skin', hint: 'Just for looks. Earn them on the Splat Pass or in the shop.' },
  { id: 'outfit', name: 'Outfit', hint: 'Tap one to try it on.' },
  { id: 'pet', name: 'Pet', hint: 'A buddy that follows you around. Just for looks.' },
];
const STARTER_ICON = { pistol: '🎯', roller: '🚧', balloon: '💣', storm: '🌩️' };
let lockerTab = 'char';
const lockerLook = () => ({ ...S.loadout, ...(S.tryOn ? { [S.tryOn.kind]: S.tryOn.id || null } : {}) });
function lockerItems(kind) {
  if (kind === 'char') return ROSTER.map(id => [id, CHARACTERS[id]]).map(([id, c]) => ({ id, name: c.name, desc: c.abilityDesc, tag: '⭐ ' + c.ability, stat: c.stat, color: CHAR_COLORS[id] }));
  const src = { main: MAINS, sub: SUBS, special: SPECIALS }[kind];
  if (src) return Object.entries(src).map(([id, g]) => ({ id, name: g.name, desc: g.desc, key: `${kind}:${id}`, icon: gearIcon(`${kind}:${id}`) || ITEMS[`${kind}:${id}`]?.icon || STARTER_ICON[id] || '🎨', bars: kind === 'main' ? gearBars(id) : '' }));
  const cat = { perk: 'perks', hat: 'hats', wrap: 'wraps', outfit: 'outfits', pet: 'pets' }[kind];
  return [{ id: '', name: 'None', desc: kind === 'perk' ? 'No boost.' : kind === 'pet' ? 'Go solo.' : 'Keep it simple.', icon: '✖️' },
    ...CATALOG.filter(i => i.cat === cat).map(i => ({ id: i.id.split(':')[1], name: i.name, desc: i.desc, key: i.id, icon: i.icon, colors: i.colors }))];
}
const lockerOwned = it => !it.key || owns(it.key);
// Blaster stats as 1-5 pips, relative to the best blaster at each: damage per dart, range, shots per second.
function gearBars(id) {
  const all = Object.values(MAINS), g = MAINS[id];
  const rate = x => TICK_RATE / x.cooldown;
  const pips = (v, max) => Math.max(1, Math.min(5, Math.round(v / max * 5)));
  const row = (label, n) => `<span class="gb"><i>${label}</i>${'<b class="on"></b>'.repeat(n)}${'<b></b>'.repeat(5 - n)}</span>`;
  return `<span class="gear-bars">${row('Damage', pips(g.damage, Math.max(...all.map(x => x.damage))))}${row('Range', pips(g.range, Math.max(...all.map(x => x.range))))}${row('Fire rate', pips(rate(g), Math.max(...all.map(rate))))}</span>`;
}
function lockerStageShow(opts = {}) { S.lockerStage?.show(lockerLook(), opts); }
function renderLockerInfo() {
  const l = S.loadout, look = lockerLook(), c = CHARACTERS[look.char];
  const t = S.tryOn, it = t?.key ? ITEMS[t.key] : null;
  const tryBox = t ? `<div class="try-box r-${rarityOf(t.key)}"><span>Trying on <b>${esc(it?.name || '')}</b></span>
      <button id="try-get">${S.user ? `Get it · ${(it?.price || 0).toLocaleString()} 💰` : 'Sign up to unlock'}</button>
      <button id="try-back" class="secondary">Back to my look</button></div>` : '';
  const chip = (k, src) => `<span>${esc(src[l[k]]?.name || '')}</span>`;
  $('#locker-info').innerHTML = `${tryBox}<div class="li-name">${esc(c.name)}</div>
    <div class="li-ab"><b>${esc(c.ability)}</b> ${esc(c.abilityDesc)}${c.stat ? ` <span class="li-stat">${esc(c.stat)}</span>` : ''}</div>
    <div class="li-gear">${chip('main', MAINS)}${chip('sub', SUBS)}${chip('special', SPECIALS)}${l.perk ? `<span>${esc(ITEMS['perk:' + l.perk]?.name || '')}</span>` : ''}</div>`;
  $('#try-get')?.addEventListener('click', () => { audio.click(); if (!S.user) return authModal('register'); renderShop(it.cat); show('shop'); });
  $('#try-back')?.addEventListener('click', () => { audio.click(); S.tryOn = null; lockerStageShow(); renderLocker(); });
}
function renderLocker() {
  const l = S.loadout, kind = lockerTab;
  $('#locker-tabs').innerHTML = LOCKER_TABS.map(t => `<button role="tab" data-t="${t.id}" class="${t.id === kind ? 'on' : ''}">${t.name}</button>`).join('');
  $('#locker-tabhint').textContent = LOCKER_TABS.find(t => t.id === kind).hint;
  for (const b of $$('#locker-tabs button')) b.onclick = () => { audio.click(); lockerTab = b.dataset.t; renderLocker(); };
  const items = lockerItems(kind);
  $('#locker-grid').innerHTML = items.map(it => {
    const rar = it.key ? rarityOf(it.key) : 'common', have = lockerOwned(it);
    const on = (l[kind] || '') === it.id, trying = S.tryOn?.kind === kind && S.tryOn.id === it.id;
    const art = kind === 'char' ? `<img class="lk-portrait" src="/img/portraits/${esc(it.id)}.png" alt="" loading="lazy" style="--pc:${it.color || '#ff2e88'}">`
      : it.color ? `<span class="lk-sw" style="background:${it.color}"></span>`
      : it.colors ? `<span class="lk-sws">${Object.values(it.colors).map(c => `<i style="background:${c}"></i>`).join('')}</span>`
      : `<span class="lk-icon">${it.icon}</span>`;
    return `<button class="lk-card r-${rar} ${on ? 'on' : ''} ${have ? '' : 'locked'} ${trying ? 'trying' : ''}" data-id="${esc(it.id)}">
      ${it.key ? `<span class="lk-rar">${RARITY[rar].name}</span>` : ''}${art}
      <b>${esc(it.name)}</b>${it.tag ? `<span class="ab">${esc(it.tag)}</span>` : ''}${it.stat ? `<span class="lk-stat">${esc(it.stat)}</span>` : ''}<small>${esc(it.desc)}</small>${it.bars || ''}
      ${on ? '<span class="lk-eq">✔ Equipped</span>' : have ? '' : `<span class="lock">🔒 ${(ITEMS[it.key]?.price || 0).toLocaleString()} 💰</span>`}</button>`;
  }).join('');
  const visual = ['char', 'main', 'hat', 'wrap', 'outfit', 'pet'].includes(kind);
  const canHover = matchMedia('(hover: hover)').matches;
  let hoverT = null;
  for (const b of $$('#locker-grid .lk-card')) {
    const it = items.find(x => x.id === b.dataset.id);
    if (visual && canHover) {
      b.onpointerenter = () => { clearTimeout(hoverT); hoverT = setTimeout(() => S.lockerStage?.show({ ...lockerLook(), [kind]: it.id || null }), 140); };
      b.onpointerleave = () => { clearTimeout(hoverT); hoverT = setTimeout(() => lockerStageShow(), 220); };
    }
    b.onclick = () => {
      clearTimeout(hoverT);
      if (lockerOwned(it)) {
        audio.click(); audio.ding?.();
        S.tryOn = null;
        S.loadout = sanitizeLoadout({ ...S.loadout, [kind]: kind === 'pet' ? it.id : it.id || null }); saveLoadout();
        lockerStageShow({ celebrate: true, rarity: RARITY[it.key ? rarityOf(it.key) : 'common'].color });
      } else if (visual) {
        audio.click();
        S.tryOn = { kind, id: it.id, key: it.key };
        lockerStageShow({ rarity: RARITY[rarityOf(it.key)].color });
      } else { audio.click(); renderShop(ITEMS[it.key]?.cat || 'weapons'); show('shop'); return; }
      renderLocker();
    };
  }
  renderLockerInfo();
}
function openLocker() {
  S.tryOn = null;
  show('locker');
  if (!S.lockerStage && window.BABYLON) S.lockerStage = mountLockerStage($('#locker-canvas'));
  renderLocker(); lockerStageShow();
}

// ===================================================================== Splat Shop
let shopTab = 'weapons';
function renderShop(tab = shopTab) {
  shopTab = tab;
  $('#shop-cash').textContent = (S.user?.cash || 0).toLocaleString();
  $('#shop-note').innerHTML = S.user
    ? `Earn Splat Cash every match: <b>${CASH_RULES.played}</b> for playing, more for tags and medals, and <b>+${CASH_RULES.win}</b> for a win.`
    : `<b>Make a free account</b> to earn Splat Cash and shop. Guests play with the starter gear.`;
  $('#shop-tabs').innerHTML = SHOP_TABS.map(t => `<button data-t="${t.id}" class="${t.id === tab ? 'on' : ''}">${t.name}</button>`).join('');
  for (const b of $$('#shop-tabs button')) b.onclick = () => { audio.click(); renderShop(b.dataset.t); };
  const cash = S.user?.cash || 0;
  $('#shop-grid').innerHTML = CATALOG.filter(i => i.cat === tab).map(i => {
    const have = owns(i.id), afford = cash >= i.price;
    const btn = have ? `<button class="secondary" disabled>✔ Owned</button>`
      : !S.user ? `<button data-signup>Sign up to buy</button>`
      : `<button data-buy="${i.id}" ${afford ? '' : 'disabled'}>${afford ? 'Buy' : 'Need'} ${i.price.toLocaleString()} 💰</button>`;
    const sw = i.colors ? `<span class="swatches">${Object.values(i.colors).map(c => `<i style="background:${c}"></i>`).join('')}</span>` : '';
    return `<div class="shop-item ${have ? 'have' : ''}"><div class="si-icon">${gearIcon(i.id) || i.icon}</div><b>${esc(i.name)}</b>${sw}<small>${esc(i.desc)}</small>${btn}</div>`;
  }).join('');
  for (const b of $$('#shop-grid [data-signup]')) b.onclick = () => authModal('register');
  for (const b of $$('#shop-grid [data-buy]')) b.onclick = async () => {
    b.disabled = true;
    try {
      const r = await fetch('/api/shop/buy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: b.dataset.buy }) });
      const j = await r.json();
      if (!r.ok) { toast(j.error || 'Could not buy that.', 'error'); b.disabled = false; return; }
      S.user = j.user; renderTop();
      const it = ITEMS[b.dataset.buy];
      // Equip it right away.
      const [kind, id] = it.id.split(':');
      const slot = { main: 'main', sub: 'sub', special: 'special', perk: 'perk', hat: 'hat', outfit: 'outfit', wrap: 'wrap', pet: 'pet' }[kind];
      S.loadout = sanitizeLoadout({ ...S.loadout, [slot]: id }); saveLoadout();
      renderShop();
      revealReward({ kicker: 'Yours!', icon: gearIcon(it.id) || it.icon, name: it.name, rarity: RARITY[rarityOf(it.id)], sub: 'Equipped and ready to blast.' }, { sound: () => audio.fanfare?.(true) });
    } catch { toast('Could not reach the server.', 'error'); b.disabled = false; }
  };
}
$('#btn-shop').onclick = () => { audio.click(); renderShop(); show('shop'); };
$('#btn-cash').onclick = () => { audio.click(); renderShop(); show('shop'); };
$('#locker-shop').onclick = () => { audio.click(); renderShop(); show('shop'); };
$('#btn-locker').onclick = () => { audio.click(); openLocker(); };

// ===================================================================== play
$('#btn-play').onclick = () => {
  const mode = playMode(); audio.click(); audio.ensure();
  if (OFFLINE) return startLocal({ mode, stageId: (S.rotation?.stages || [])[0] || 'homeroom' });
  saveLoadout(); net.send({ t: 'queue', mode }); showQueue(mode);
};
$('#btn-board').onclick = () => { audio.click(); showBoard(); };
$('#btn-party').onclick = () => { if (OFFLINE) return offlineNote(); if (kidOff('parties')) return kidNote('parties'); audio.click(); saveLoadout(); net.send({ t: 'create', mode: DEFAULT_MODE }); };
$('#btn-joincode').onclick = () => OFFLINE ? offlineNote() : kidOff('parties') ? kidNote('parties') : modal(`<h2>Join a Party</h2><form id="jf"><input name="c" placeholder="Invite code (e.g. ABCDE-FGHJK)" maxlength="16" style="text-transform:uppercase" autocomplete="off" required><button>Join</button></form>`, b => {
  b.querySelector('#jf').onsubmit = e => { e.preventDefault(); saveLoadout(); net.send({ t: 'join', code: new FormData(e.target).get('c') }); closeModal(); };
});
$('#btn-practice').onclick = () => modal(`<h2>Practice vs Bots</h2><p class="hint">Plays right in your browser. No waiting, no pressure.</p>
  <form id="pf"><select name="mode">${PUBLIC_MODES.map(m => `<option value="${m}">${MODES[m].icon} ${esc(MODES[m].name)}</option>`).join('')}<option value="1v1">⚔️ 1v1 Me</option></select>
  <select name="stage">${STAGES.filter(s => !s.career).map(s => `<option value="${s.id}">${s.classic ? 'Classic: ' : ''}${esc(s.name)}</option>`).join('')}</select><button>Start</button></form>`, b => {
  b.querySelector('#pf').onsubmit = e => {
    e.preventDefault(); const fd = new FormData(e.target); closeModal();
    startLocal({ mode: fd.get('mode'), stageId: fd.get('stage') });
  };
});
$('#btn-train').onclick = () => { audio.click(); audio.ensure(); trainingMenu(); };
function trainingMenu() {
  modal(`<h2>🏝️ Training</h2>
    <div class="train-pick">
      <button id="tr-quick"><b>⚡ Quick start</b><span>5 steps, about a minute: move, aim, shoot, sprint, tag a dummy. Then straight into a match with bots.</span></button>
      <button id="tr-full" class="secondary"><b>🏝️ Full training</b><span>All 12 steps on Training Island: jumping, climbing, reloading, secondaries, specials and more.</span></button>
    </div>`, b => {
    b.querySelector('#tr-quick').onclick = () => { closeModal(); startTraining(true); };
    b.querySelector('#tr-full').onclick = () => { closeModal(); startTraining(false); };
  });
}

// Career mode: Splat City. Online it runs on the server (saves rewards, allows co-op); offline it runs in the browser.
const careerDoneLocal = id => { const d = store.get('sp_career', []); if (!d.includes(id)) { d.push(id); store.set('sp_career', d); } };
const careerDone = () => (S.user ? S.user.career || [] : store.get('sp_career', []));
function careerMenu(coop) {
  const done = careerDone(), list = careerOverview(done), cur = currentChapter(done), total = list.reduce((a, c) => a + c.have, 0), all = list.reduce((a, c) => a + c.of, 0);
  modal(`<h2>🌆 Splat City ${coop ? 'Co-op' : 'Career'}</h2>
    <p class="hint">The sun's going down, the toys are waking up, and every crew in town wants to throw the biggest party. Tag the rival crews, grab party supplies and win over all nine districts.</p>
    <p class="hint"><b>${careerRank(total)}</b> · ${total} of ${all} missions done. Finish every mission in a district to unlock the next. ${S.user ? '' : 'Guests keep progress on this device only; make a free account to earn Splat Cash.'}</p>
    <div class="districts">${list.map((c, i) => `<button class="district ${c.open ? '' : 'locked'} ${i === cur ? 'cur' : ''}" data-ch="${i}" ${c.open ? '' : 'disabled'}>
      <span class="d-n">${c.open ? (c.have === c.of ? '✅' : i + 1) : '🔒'}</span><span class="d-t"><b>${esc(c.name)}</b><small>${esc(c.open ? c.intro : 'Finish the district before this one')}</small></span>
      <span class="d-p">${c.have}/${c.of}</span></button>`).join('')}</div>
    <p class="hint">Open world: every mission in a district is live at once, so roam and do them in any order. Each visit lasts 20 minutes; finished missions are saved as you go, so leave whenever you like.</p>`, body => {
    for (const el of body.querySelectorAll('.district:not(.locked)')) el.onclick = () => {
      const ch = Number(el.dataset.ch); closeModal(); audio.click(); audio.ensure(); saveLoadout();
      if (!OFFLINE && net.connected) return net.send({ t: 'career', done: store.get('sp_career', []), chapter: ch });
      startLocal({ mode: 'career', stageId: CHAPTERS[ch].stage, seconds: CAREER_SECONDS, career: { done, chapter: ch, onReward: (ms, repeat) => { if (!repeat) careerDoneLocal(ms.id); } } });
    };
  });
}
$('#btn-career').onclick = () => { audio.click(); careerMenu(false); };
net.on('careerPay', m => {
  if (m.profile) { S.user = m.profile; renderTop(); }
  else if (!m.repeat) careerDoneLocal(m.id);
  revealPass(m.passRewards);
  for (const c of m.weeklyDone || []) toast(`Weekly challenge done: ${c.text} (+${c.cash} cash)`, 'friend');
});

function startLocal(opts) {
  audio.ensure();
  const local = new LocalServer({ ...opts, loadout: S.loadout, name: displayName() });
  const off = local.on('start', init => { off(); startGame(init, local); });
}

function startTraining(quick = false) {
  const local = new LocalServer({ mode: '1v1', stageId: 'homeroom', loadout: S.loadout, name: displayName(), seconds: 3600, passiveBots: true });
  const off = local.on('start', init => { off(); startGame(init, local, new Training(local, { quick, onDone: () => {
    store.set('sp_trained', true);
    if (quick) {
      // Straight into a real match with bots (the same as pressing Play).
      setTimeout(() => { local.stop(); endGameToHome(); $('#btn-play').click(); }, 1800);
      return;
    }
    toast('Training complete! You are ready to blast. 🎉', 'friend');
    setTimeout(() => { local.stop(); endGameToHome(); }, 2500);
  } })); });
}

// Queue overlay.
function showQueue(mode) {
  S.queue = { mode };
  $('#queue-title').textContent = `Finding a ${modeName(mode)} match...`;
  $('#queue-count').textContent = '';
  $('#queue-bots').textContent = '';
  $('#queue-vote').hidden = true;
  $('#queue-overlay').classList.remove('hidden');
}
function hideQueue() { S.queue = null; $('#queue-overlay').classList.add('hidden'); clearInterval(S.queueTimer); }
$('#queue-cancel').onclick = () => { net.send({ t: S.party ? 'unqueue' : 'cancel' }); hideQueue(); };
net.on('queued', m => {
  if ($('#queue-overlay').classList.contains('hidden')) showQueue(m.mode);
  $('#queue-count').textContent = `${m.count} of ${m.need} players found`;
  const skew = Date.now() - m.now;
  clearInterval(S.queueTimer);
  const tick = () => {
    const s = Math.max(0, Math.ceil((m.fillAt + skew - Date.now()) / 1000));
    $('#queue-bots').textContent = s > 0 ? `Not enough players? Bots jump in after ${s}s.` : 'Bots jumping in...';
  };
  tick(); S.queueTimer = setInterval(tick, 500);
  renderVote(m);
});
// Map vote: three stage cards; the most-voted map wins when the match starts.
function renderVote(m) {
  const box = $('#queue-vote');
  if (!m.options?.length) { box.hidden = true; return; }
  box.hidden = false;
  const total = Object.values(m.tally || {}).reduce((a, b) => a + b, 0);
  const evs = new Set(S.rotation?.eventStages || []);
  box.querySelector('.qv-opts').innerHTML = m.options.map(id => {
    const st = stageById(id), n = m.tally?.[id] || 0, mine = m.myVote === id;
    return `<button class="qv-opt ${mine ? 'on' : ''} ${evs.has(id) ? 'ev' : ''} th-${esc(st.theme || 'x')}" role="radio" aria-checked="${mine}" data-stage="${esc(id)}">
      ${evs.has(id) ? '<span class="qv-ev">Holiday</span>' : ''}<b>${esc(st.name)}</b><small>${esc(st.blurb || '')}</small>
      <span class="qv-bar"><i style="width:${total ? Math.round(n / total * 100) : 0}%"></i></span><span class="qv-n">${n} vote${n === 1 ? '' : 's'}${mine ? ' · yours' : ''}</span></button>`;
  }).join('');
  for (const b of box.querySelectorAll('.qv-opt')) b.onclick = () => { audio.click(); net.send({ t: 'vote', stage: b.dataset.stage }); };
}

// ===================================================================== match
function startGame(init, conn, tutorial) {
  hideQueue(); closeModal(); stopPreview();
  if (S.game) { S.game.destroy(); S.game = null; }
  S.fsOverlay?.(); S.fsOverlay = attachMatchOverlay($('#game'));
  $('#app').classList.add('hidden');
  $('#game').classList.remove('hidden');
  S.game = new Game({
    canvas: $('#view'), hud: $('#hud'), net: conn, init, audio, tutorial,
    onEnd: (endMsg, game) => showResults(endMsg, game, conn),
  });
  $('#view').focus?.();
  updateMic();
}
net.on('start', init => {
  stopReconnect();
  S.rejoinToken = init.rejoin || null;
  startGame(init, net);
  if (init.rejoined) toast("You're back in!", 'friend');
});

$('#quit').onclick = () => {
  if (!S.game) return;
  modal(`<h2>Leave this match?</h2><p>A bot will take your place.</p><div class="row"><button class="danger" id="q-yes">Leave</button><button class="secondary" id="q-no">Keep playing</button></div>`, m => {
    m.querySelector('#q-no').onclick = closeModal;
    m.querySelector('#q-yes').onclick = () => {
      closeModal();
      if (!S.game) return;
      if (S.game.net === net) net.send({ t: S.party ? 'leaveMatch' : 'leave' });
      else S.game.net.stop?.();
      endGameToHome();
    };
  });
};

function endGameToHome() {
  stopReconnect(); S.rejoinToken = null;
  if (S.game) { S.game.destroy(); S.game = null; }
  S.fsOverlay?.(); S.fsOverlay = null; updateMic();
  if (S.party) showParty(); else show('home');
}

/** The big word at the top of the results. */
function resultTitle(rules, won, draw, me, sc, myTeam) {
  if (rules === 'ffa') return me?.place === 1 ? 'ALPHA.' : me?.place <= 3 ? `${['', '1ST', '2ND', '3RD'][me.place]} PLACE` : 'SKILL ISSUE';
  if (rules === 'infected') return won ? (me?.zombie ? 'SWAMP WINS.' : 'SQUEAKY CLEAN.') : me?.zombie ? 'SWAMPED.' : 'SWAMPED.';
  if (draw) return "IT'S A TIE!";
  return won ? 'DUB.' : (sc[1 - myTeam] - sc[myTeam] <= 3 ? 'SO CLOSE' : 'GOT COOKED');
}
/** The final score line under it. */
function resultScore(rules, sc, myTeam, colors, me, n) {
  if (rules === 'ffa') return `You placed <b>#${me?.place || '?'}</b> of ${n} with <b>${me?.splats || 0}</b> tags`;
  if (rules === 'infected') return `<b style="color:${colors[0]}">${sc[0]}</b> untagged · <b style="color:#7bd34a">${sc[1]}</b> swamped`;
  return `<b style="color:${colors[myTeam]}">${sc[myTeam]}</b> <span>–</span> <b style="color:${colors[1 - myTeam]}">${sc[1 - myTeam]}</b>${rules === 'confirm' ? ' ducks' : rules === 'hill' ? ' hill points' : ' tags'}`;
}

function showResults(endMsg, game, conn) {
  const res = endMsg.result, you = endMsg.you;
  const colors = game.colors, myTeam = game.myTeam;
  const meLine = res.players.find(p => p.id === you);
  const won = meLine?.won ?? res.winner === myTeam, draw = meLine?.draw ?? res.winner === -1;
  const rules = res.rules || 'tdm', scores = res.scores || res.percent || [0, 0];
  const prog = endMsg.progress;
  game.destroy(); S.game = null;
  if (conn === net) { store.set('sp_played', store.get('sp_played', 0) + 1); saveLoadout(); }
  S.fsOverlay?.(); S.fsOverlay = null; updateMic();
  $('#app').classList.remove('hidden'); $('#game').classList.add('hidden');
  // Every Kid for Themselves draws you in one colour and everyone else in the other (same as in the match).
  if (rules === 'ffa') for (const p of res.players) p.team = p.id === you ? 0 : 1;
  const zc = '#7bd34a';
  const row = p => `
      <div class="res-row ${p.id === you ? 'me' : ''}">
        <span class="nm">${rules === 'ffa' ? `<b class="place">#${p.place}</b> ` : ''}${esc(p.name)}${p.bot ? ' 🤖' : ''}${rules === 'infected' && p.zombie ? ' 🧟' : ''}</span>
        ${p.medals.map(m => `<span class="medal" title="${esc(MEDALS[m]?.name)}">${MEDALS[m]?.icon || ''}</span>`).join('')}
        <small>🎯 ${p.splats} tags · 💥 ${p.deaths} tagged out${rules === 'confirm' ? ` · 🦆 ${p.ducks || 0}${p.saves ? ` · 🛟 ${p.saves}` : ''}` : ''}</small>
        ${S.user && !p.bot && p.id !== you ? `<button class="small secondary addf" data-name="${esc(p.name)}">+ Friend</button><button class="small ghost blockp" data-name="${esc(p.name)}" title="Block">🚫</button>` : ''}
      </div>`;
  const byScore = (a, b) => (b.splats + (b.ducks || 0)) - (a.splats + (a.ducks || 0)) || a.deaths - b.deaths;
  const teamBlock = t => {
    if (rules === 'ffa') return t === myTeam ? `<div class="res-team wide" style="border-color:${colors[0]}"><b>Final standings</b>${res.players.slice().sort((a, b) => a.place - b.place).map(row).join('')}</div>` : '';
    if (rules === 'infected') {
      const list = res.players.filter(p => (t === 0 ? !p.zombie : p.zombie)).sort(byScore);
      return `<div class="res-team" style="border-color:${t === 0 ? colors[0] : zc}"><b>${t === 0 ? `Untagged: ${list.length}` : `Swamp: ${list.length}`}</b>${list.map(row).join('') || '<p class="hint">Nobody!</p>'}</div>`;
    }
    return `<div class="res-team" style="border-color:${colors[t]}"><b>${t === myTeam ? 'Your team' : 'Other team'}: ${scores[t]}${rules === 'confirm' ? ' 🦆' : rules === 'hill' ? ' 👑' : ' tags'}</b>${res.players.filter(p => p.team === t).sort(byScore).map(row).join('')}</div>`;
  };
  let xp = '';
  if (prog) {
    const newB = prog.newAwards.map(id => {
      const a = AWARDS.find(x => x.id === id) || eventBadgeInfo(id);
      return a ? `<span class="newbadge">${a.icon} ${esc(a.name)}</span>` : '';
    }).join('');
    xp = `<div class="xp-box"><h2>+${prog.xpGained} XP ${prog.cashGained ? `<span class="cashgain">+${prog.cashGained} 💰 Splat Cash</span>` : ''} ${prog.levelAfter > prog.levelBefore ? `<span class="newbadge">⬆️ Level ${prog.levelAfter}!</span>` : ''}</h2>
      ${(() => {   // one progress bar: the Splat Pass
        const v = prog.profile?.season; if (!v) return '';
        const pct = Math.round(v.into / v.per * 100);
        return `<div class="res-pass"><span>🎟️ Splat Pass · Tier ${v.tier}</span><div class="pass-bar"><i style="width:${pct}%"></i></div><b>+${prog.passPts || 0} pts</b></div>`;
      })()}
      ${(prog.weeklyDone || []).map(c => `<div class="line daily-done"><span>🏆 Weekly: ${esc(c.text)}</span><b>+${c.cash} 💰</b></div>`).join('')}
      ${(prog.passRewards || []).map(r => `<div class="line pass-line"><span>🎁 Pass tier ${r.tier} unlocked</span><b>${rewardText(r)}</b></div>`).join('')}
      ${newB ? `<h2 class="mt">New badges!</h2>${newB}` : ''}
      <details class="res-more"><summary>Details</summary>
        ${prog.breakdown.map(([k, v]) => `<div class="line"><span>${esc(k)}</span><b>+${v}</b></div>`).join('')}
        ${(prog.dailyDone || []).map(c => `<div class="line daily-done"><span>✅ Today: ${esc(c.text)}</span><b>+${c.cash} 💰</b></div>`).join('')}
        ${(prog.cashBonus || []).map(([k, v]) => `<div class="line daily-done"><span>🔥 ${esc(k)}</span><b>+${v}% 💰</b></div>`).join('')}
      </details></div>`;
    S.user = prog.profile; renderTop();
  } else if (!S.user && res.mode !== 'career') {
    // Guests: progress is saved on this device.
    const line = res.players.find(p => p.id === you);
    if (line) {
      const g = applyMatch(store.get('sp_guest_stats', null) || emptyStats(), { painted: line.painted, splats: line.splats, deaths: line.deaths, specials: line.specials, won, draw,
        mode: res.mode, stage: res.stage, main: line.main, private: conn !== net, medals: line.medals, events: [] });
      store.set('sp_guest_stats', g.stats); renderTop();
      xp = `<div class="xp-box"><h2>+${g.xpGained} XP ${g.levelAfter > g.levelBefore ? `<span class="newbadge">⬆️ Level ${g.levelAfter}!</span>` : ''}</h2>
        ${g.breakdown.map(([k, v]) => `<div class="line"><span>${esc(k)}</span><b>+${v}</b></div>`).join('')}
        <p class="hint">Saved on this device · Level ${g.levelAfter}. <button id="res-signup" class="small">Make a free account</button> to keep it on every device and earn Splat Cash.</p></div>`;
    }
  }
  const isLocal = conn !== net;
  // Podium: the top three. Soaks count most, then ducks grabbed and saved; free-for-all goes by place.
  const score = p => (rules === 'ffa' ? -p.place * 1e6 : 0) + p.splats * 100 + (p.ducks || 0) * 90 + (p.saves || 0) * 40 - p.deaths * 10 + p.painted * 0.02;
  const ranked = res.players.slice().sort((a, b) => score(b) - score(a)).slice(0, 3);
  const mostSplats = Math.max(...res.players.map(p => p.splats)), mostDucks = Math.max(...res.players.map(p => p.ducks || 0));
  const badges = (p, i) => [i === 0 ? 'MVP' : '', mostSplats > 0 && p.splats === mostSplats ? 'Top Tagger' : '', mostDucks > 0 && p.ducks === mostDucks ? 'Duck Thief' : '', rules === 'infected' && !p.zombie ? 'Untagged' : ''].filter(Boolean).slice(0, 2);
  const podium = ranked.length ? `<div class="podium"><canvas id="res-podium"></canvas><div class="pod-names">${[1, 0, 2].map(i => ranked[i] ? `<div class="pod-card p${i + 1} ${ranked[i].id === you ? 'me' : ''}">
      <span class="pod-dot" style="background:${rules === 'infected' && ranked[i].zombie ? zc : colors[ranked[i].team]}"></span><b>${esc(ranked[i].name)}${ranked[i].bot ? ' 🤖' : ''}</b>${badges(ranked[i], i).map(t => `<em>${t}</em>`).join('')}</div>` : '<div class="pod-card"></div>').join('')}</div></div>` : '';
  const auto = res.mode !== 'career';
  $('#results-body').innerHTML = `
    <div class="verdict">
      <h1 class="${won ? 'win' : 'lose'}">${resultTitle(rules, won, draw, meLine, scores, myTeam)}</h1>
      <p class="final-score">${resultScore(rules, scores, myTeam, colors, meLine, res.players.length)}</p>
      ${(() => {   // your own line, right under the score: what you did, and any podium badges you earned
        const me = res.players.find(p => p.id === you); if (!me) return '';
        const ri = ranked.findIndex(p => p.id === you), mine = ri >= 0 ? badges(ranked[ri], ri) : [];
        return `<p class="my-line"><b>You</b><span><i>${me.splats}</i> tag${me.splats === 1 ? '' : 's'}</span><span><i>${me.deaths}</i> out${me.deaths === 1 ? '' : 's'}</span>${me.ducks ? `<span><i>${me.ducks}</i> duck${me.ducks === 1 ? '' : 's'}</span>` : ''}${(me.medals || []).map(m => MEDALS[m] ? `<em>${MEDALS[m].icon} ${esc(MEDALS[m].name)}</em>` : '').join('')}${mine.map(t => `<em>🏅 ${t}</em>`).join('')}</p>`;
      })()}
      <p class="hint">${esc(res.stageName)} · ${esc(modeName(res.mode))}</p>
      <p class="hint res-count">${(() => { const b = res.players.filter(p => p.bot).length, h = res.players.length - b; return `${h} player${h === 1 ? '' : 's'}${b ? ` + ${b} 🤖 bot${b === 1 ? '' : 's'}` : ''}`; })()}</p>
    </div>
    ${podium}
    <div class="res-players">${teamBlock(myTeam)}${teamBlock(1 - myTeam)}</div>
    ${prog?.private ? '<p class="res-private">🔒 Private match: XP and half cash. Splat Pass and challenges count in public matches.</p>' : ''}
    ${xp}
    <div class="res-bar">
      <div class="res-bar-in">
        ${S.party ? '<button id="res-party" class="big">🎉 Back to Party</button>' : `<button id="res-again" class="big">${res.mode === 'career' ? '🌆 Next Visit' : '▶ Play Again'}</button>`}
        <button id="res-home" class="secondary">🏠 Home</button>
        ${!isLocal ? '<button id="res-invite" class="secondary" aria-label="Invite a friend">🔗<span class="lbl"> Invite</span></button>' : ''}
        ${auto ? `<div class="next-cd" id="res-cd"><span>${S.party ? 'Back to your party' : 'Next match'} in <b>${RESULTS_SECONDS}</b></span><button class="secondary" id="res-stay">Stay here</button></div>` : ''}
      </div>
    </div>`;
  show('results');
  if (ranked.length && detectQuality() !== 'low') S.podiumOff = mountPodium($('#res-podium'), ranked.map(p => ({ char: p.char || 'kai', hat: p.hat, outfit: p.outfit, main: p.main, color: colors[p.team] })));
  if (auto) {
    let left = RESULTS_SECONDS;
    S.resTimer = setInterval(() => {
      if (revealOpen()) return;
      left--; const b = $('#res-cd b'); if (b) b.textContent = left;
      if (left > 0) return;
      clearInterval(S.resTimer); S.resTimer = null;
      if (S.party) showParty(); else $('#res-again')?.click();
    }, 1000);
    $('#res-stay').onclick = () => { clearInterval(S.resTimer); S.resTimer = null; $('#res-cd').innerHTML = '<span>Staying here. Play when you\'re ready.</span>'; };
  }
  if (prog?.passRewards?.length) { const pr = prog.passRewards; setTimeout(() => { if (!$('#results').classList.contains('hidden')) revealPass(pr); }, 4200); }
  for (const b of $$('.addf')) b.onclick = () => { if (kidOff('friends')) return kidNote('friends'); net.send({ t: 'friendAdd', username: b.dataset.name }); b.disabled = true; b.textContent = 'Sent'; };
  for (const b of $$('.blockp')) b.onclick = () => confirmBlock(b.dataset.name, () => { b.disabled = true; b.textContent = 'Blocked'; });
  $('#res-signup')?.addEventListener('click', () => authModal('register'));
  $('#res-home').onclick = () => { clearInterval(S.resTimer); S.resTimer = null; if (S.party) net.send({ t: 'leave' }); S.party = null; show('home'); };
  $('#res-party')?.addEventListener('click', showParty);
  $('#res-invite')?.addEventListener('click', () => inviteFromResults(res.mode));
  $('#res-again')?.addEventListener('click', () => {
    clearInterval(S.resTimer); S.resTimer = null;
    if (res.mode === 'career') { show('home'); careerMenu(false); return; }
    // Practice moves on to the next level in the rotation.
    const order = STAGES.filter(st => !st.classic && !st.career && !st.event), at = order.findIndex(st => st.id === res.stage);
    if (isLocal) startLocal({ mode: res.mode, stageId: (order[(at + 1) % order.length] || order[0]).id });
    else { net.send({ t: 'queue', mode: res.mode }); showQueue(res.mode); }
  });
}

// ===================================================================== party
net.on('lobby', m => {
  S.party = { ...m };
  hideQueue();
  if (!S.game) showParty();
  else S.game.partyNote = m;
  S.voice?.setParty(m.code);
});
function showParty() {
  const p = S.party;
  if (!p) return show('home');
  show('party');
  // The heading shows the invite code (grouped for reading out); the party's own id stays private.
  const ic = p.invite?.code || '';
  $('#party-code').textContent = ic ? `${ic.slice(0, 5)}-${ic.slice(5)}` : '';
  const mins = p.invite ? Math.max(0, Math.round((p.invite.expires - (p.now || Date.now())) / 60000)) : 0;
  $('#invite-note').textContent = p.access === 'friends' ? `Friends only: only your friends can join with it. Works for ${mins} more min.` : `Anyone with the link can join. Works for ${mins} more min.`;
  $('#invite-opts').hidden = !p.isHost;
  const kidHost = !!(S.user && S.account?.cabined);                  // kid parties stay friends-only (server enforces it too)
  for (const b of $$('#opt-access button')) {
    b.classList.toggle('on', b.dataset.a === p.access); b.onclick = () => net.send({ t: 'invite', access: b.dataset.a });
    b.disabled = kidHost && b.dataset.a === 'link'; b.title = b.disabled ? 'Parties on kid accounts stay friends-only.' : '';
  }
  $('#invite-renew').onclick = () => { net.send({ t: 'invite', renew: true }); toast('New invite link made. The old one no longer works.', 'party'); };
  $('#party-members').innerHTML = p.players.map(pl => `<div class="member ${pl.playing ? 'playing' : ''}">
    <b>${esc(pl.name)}</b><br><span class="tag">${pl.host ? '👑 Leader' : ''}${pl.playing ? ' 🎮 In a match' : ''}</span>
    <br><small class="hint">${esc(CHARACTERS[pl.char]?.name || '')}</small>
    ${S.user && pl.account && pl.name !== S.user.username ? `<br><button class="small ghost blockp" data-name="${esc(pl.name)}">🚫 Block</button>` : ''}</div>`).join('');
  for (const b of $$('#party-members .blockp')) b.onclick = () => confirmBlock(b.dataset.name);
  $('#party-status').textContent = p.inMatch ? `Your party is in a ${modeName(p.inMatch.mode)} match on ${p.inMatch.stage} (${p.inMatch.secondsLeft}s left). You'll play together next round!`
    : p.queued ? `Searching for a ${p.queued} match...` : (p.isHost ? 'Pick a mode and start!' : 'Waiting for the party leader to start...') + ` Private matches: ${Math.round((p.seconds || 180) / 60)} min, bots ${p.bots === false ? 'off' : 'on'}.`;
  $('#party-host-controls').classList.toggle('hidden', !p.isHost || !!p.inMatch);
  for (const b of $$('.mode-pick[data-mode]')) { b.classList.toggle('on', b.dataset.mode === p.mode); b.onclick = () => net.send({ t: 'mode', mode: b.dataset.mode }); }
  $('#party-queue').onclick = () => { net.send({ t: 'queueParty', mode: p.mode }); showQueue(p.mode); };
  $('#party-start').onclick = () => net.send({ t: 'start' });
  $('#party-versus').onclick = () => net.send({ t: 'start', versus: true });
  for (const b of $$('#opt-len button')) { b.classList.toggle('on', Number(b.dataset.s) === (p.seconds || 180)); b.onclick = () => net.send({ t: 'lobbyOpt', seconds: Number(b.dataset.s) }); }
  for (const b of $$('#opt-bots button')) { b.classList.toggle('on', (b.dataset.b === '1') === (p.bots !== false)); b.onclick = () => net.send({ t: 'lobbyOpt', bots: b.dataset.b === '1' }); }
  $('#party-versus').hidden = p.players.length < 2;
  $('#party-career').onclick = () => careerMenu(true);
  $('#party-career').hidden = p.players.length > 2;
  renderVoiceBox();
}
$('#party-leave').onclick = () => { net.send({ t: 'leave' }); S.party = null; S.voice?.setParty(null); show('home'); };
net.on('menu', () => { if (!S.game && S.party) { S.party = null; show('home'); } });

function confirmBlock(name, done) {
  modal(`<h2>Block ${esc(name)}?</h2>
    <p>You won't hear each other in voice chat, they can't send you friend requests or invites, and you won't be put in the same party.</p>
    <p class="hint">You can unblock them later from your Friends list.</p>
    <div class="row"><button class="danger" id="cb-yes">Block</button><button class="secondary" id="cb-report">Block & Report</button><button class="ghost" id="cb-no">Cancel</button></div>`, m => {
    m.querySelector('#cb-yes').onclick = () => { net.send({ t: 'blockName', username: name }); closeModal(); done?.(); };
    m.querySelector('#cb-report').onclick = () => { net.send({ t: 'blockName', username: name }); net.send({ t: 'report', username: name, reason: 'blocked & reported' }); closeModal(); done?.(); };
    m.querySelector('#cb-no').onclick = closeModal;
  });
}

// ===================================================================== friends
$('#btn-friends').onclick = () => { $('#friends-panel').classList.toggle('hidden'); renderFriends(); };
$('#friends-panel .close').onclick = () => $('#friends-panel').classList.add('hidden');
// Find-a-friend: search as you type.
{
  const input = $('#friend-add input'), box = $('#friend-search');
  let timer = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { box.innerHTML = ''; return; }
    timer = setTimeout(() => net.send({ t: 'friendSearch', q }), 350);
  });
  net.on('friendSearch', m => {
    if (m.q !== input.value.trim()) return;
    box.innerHTML = m.list.length ? m.list.map(u => `<div class="friend ${u.online ? 'online' : ''}"><span class="dot"></span><div class="who"><b>${esc(u.username)}</b> <small>Lv ${u.level}</small></div>
      ${u.status === 'friends' ? '<small>Friends ✓</small>' : u.status ? '<small>Request pending</small>' : `<button data-add="${esc(u.username)}">Add</button>`}</div>`).join('')
      : '<p class="hint">No players found with that name.</p>';
    for (const b of box.querySelectorAll('[data-add]')) b.onclick = () => { net.send({ t: 'friendAdd', username: b.dataset.add }); b.disabled = true; b.textContent = 'Sent'; };
  });
}
$('#friend-add').onsubmit = e => { e.preventDefault(); const u = e.target.u.value.trim(); if (u) net.send({ t: 'friendAdd', username: u }); e.target.reset(); };

function activity(f) {
  if (!f.online) return 'Offline';
  switch (f.where) {
    case 'match': { const s = Math.max(0, Math.round((f.endsAt - Date.now()) / 1000)); return `🎮 In a ${modeName(f.mode)} match on ${f.stage} (${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left)`; }
    case 'queue': return `🔎 Searching for a ${modeName(f.mode)} match`;
    case 'lobby': return `🎉 In a party (${f.size} player${f.size === 1 ? '' : 's'})${f.inMatch ? ', mid-match' : ''}`;
    default: return '🏠 In menus';
  }
}
// ---- Kid accounts: the whole game, but friends, parties and voice wait for a parent's OK.
// Buttons stay visible and say why they're off (and who can turn them on), rather than vanishing.
const kidOff = what => !!(S.user && S.account?.cabined && !S.account[what]);
const KID_TEXT = {
  friends: 'Friends are off on kid accounts. Ask a parent to turn them on.',
  parties: 'Parties are off on kid accounts. Ask a parent to turn them on. You can still play matches with everyone!',
};
function kidNote(what) {
  modal(`<h2>🧸 Kid account</h2><p>${KID_TEXT[what]}</p>
    <p class="hint">Other players see you as <b>${esc(S.account?.publicName || '')}</b>, never your username.</p>
    <div class="row"><button id="kid-ok">OK</button></div>`, b => { b.querySelector('#kid-ok').onclick = closeModal; });
}
function kidWelcome() {
  const key = 'sp_kidnote_' + (S.user?.username || '');
  if (store.get(key, false)) return;
  store.set(key, true);
  setTimeout(() => modal(`<h2>🧸 Your kid account</h2>
    <p>You can play <b>everything</b>: every mode, Splat City, the Splat Pass, the shop and the locker.</p>
    <p>Friends, parties and voice chat stay off until a parent turns them on. If parties are on, only your friends can join them.</p>
    <p class="hint">Other players see you as <b>${esc(S.account?.publicName || '')}</b>. You still log in with your own username.</p>
    <div class="row"><button id="kid-ok">Let's play!</button></div>`, b => { b.querySelector('#kid-ok').onclick = closeModal; }), 600);
}

function renderFriends() {
  const kidLocked = kidOff('friends');
  $('#friend-add').hidden = kidLocked;
  if (kidLocked) {
    $('#friend-requests').innerHTML = '';
    $('#friend-list').innerHTML = `<div class="kid-box"><b>🧸 Kid account</b><p>${KID_TEXT.friends}</p><small>Other players see you as <b>${esc(S.account.publicName)}</b>.</small></div>`;
    return;
  }
  const reqs = S.friends.filter(f => f.status === 'incoming');
  const out = S.friends.filter(f => f.status === 'outgoing');
  const fr = S.friends.filter(f => f.status === 'friends').sort((a, b) => (b.online - a.online) || a.username.localeCompare(b.username));
  $('#friend-requests').innerHTML = (reqs.length ? '<h3>Friend requests</h3>' : '') + reqs.map(f => `<div class="friend"><div class="who"><b>${esc(f.username)}</b><small>wants to be friends</small></div>
      <button data-a="accept" data-id="${f.id}">✓</button><button class="secondary" data-a="decline" data-id="${f.id}">✕</button></div>`).join('')
    + out.map(f => `<div class="friend"><div class="who"><b>${esc(f.username)}</b><small>request sent</small></div><button class="ghost" data-a="decline" data-id="${f.id}">Cancel</button></div>`).join('');
  $('#friend-list').innerHTML = fr.length ? fr.map(f => {
    const busy = f.where === 'match' || f.where === 'lobby' || f.where === 'queue';
    return `<div class="friend ${f.online ? 'online' : ''}"><span class="dot"></span>
      <div class="who"><b>${esc(f.username)}</b> <small>Lv ${f.level}</small><small>${esc(activity(f))}</small></div>
      ${f.online ? `<button data-a="join" data-id="${f.id}" title="${busy ? 'Join their party, or wait for their match to end' : 'Start a party together'}">${f.where === 'match' ? 'Join & Wait' : f.where === 'lobby' ? 'Join' : 'Invite'}</button>` : ''}
      <button class="ghost" data-a="more" data-id="${f.id}" data-name="${esc(f.username)}">⋯</button></div>`;
  }).join('') : '<p class="hint">No friends yet. Add someone by their exact username, or add players after a match!</p>';
  $('#friend-list').innerHTML += S.blocked.length ? `<h3 class="mt">Blocked</h3>` + S.blocked.map(u => `<div class="friend"><div class="who"><b>${esc(u.username)}</b><small>blocked</small></div><button class="ghost" data-a="unblock" data-id="${u.id}">Unblock</button></div>`).join('') : '';
  for (const b of $$('#friends-panel [data-a]')) b.onclick = () => {
    const id = Number(b.dataset.id);
    if (b.dataset.a === 'accept') net.send({ t: 'friendAccept', id });
    if (b.dataset.a === 'decline') net.send({ t: 'friendDecline', id });
    if (b.dataset.a === 'join') { saveLoadout(); net.send({ t: 'joinFriend', id }); }
    if (b.dataset.a === 'unblock') net.send({ t: 'unblock', id });
    if (b.dataset.a === 'more') modal(`<h2>${esc(b.dataset.name)}</h2><div class="row">
        <button class="secondary" id="fm-remove">Remove friend</button><button class="danger" id="fm-block">Block</button><button class="danger" id="fm-report">Report</button></div>`, m => {
      m.querySelector('#fm-remove').onclick = () => { net.send({ t: 'friendRemove', id }); closeModal(); };
      m.querySelector('#fm-block').onclick = () => { closeModal(); confirmBlock(b.dataset.name); };
      m.querySelector('#fm-report').onclick = () => { net.send({ t: 'report', username: b.dataset.name, reason: 'reported from friends list' }); closeModal(); };
    });
  };
}
net.on('friends', m => { S.friends = m.list; S.blocked = m.blocked; renderTop(); renderFriends(); });
net.on('friend', m => {
  const i = S.friends.findIndex(f => f.id === m.f.id);
  if (i >= 0) S.friends[i] = { ...S.friends[i], ...m.f }; else S.friends.push(m.f);
  renderTop(); renderFriends();
});
net.on('invite', m => toast(`${m.from} invited you to their party!`, 'party', [['Join', () => { saveLoadout(); net.send({ t: 'joinParty', code: m.code }); }]]));
net.on('toast', m => toast(m.msg, m.kind));
net.on('error', m => { hideQueue(); toast(m.msg, 'error'); });

// ===================================================================== profile
$('#btn-profile').onclick = () => { audio.click(); if (OFFLINE) return offlineNote(); if (!S.user) return authModal('register'); renderProfile(); show('profile'); };
function renderProfile() {
  const u = S.user, s = u.stats;
  const cur = xpForLevel(u.level), nxt = xpForLevel(u.level + 1);
  const pct = Math.min(100, ((u.xp - cur) / (nxt - cur)) * 100);
  const eventBadges = u.awards.filter(a => a.startsWith('event:')).map(eventBadgeInfo).filter(Boolean);
  $('#profile-body').innerHTML = `
    <div class="card profile-top">
      <div class="lvl">${u.level}</div>
      <div><h2>${esc(u.username)}</h2><div>${esc(u.rank)}</div>
        <div class="xpbar"><i style="width:${pct}%"></i></div><small class="hint">${u.xp - cur} / ${nxt - cur} XP to level ${u.level + 1}</small></div>
      <div class="spacer" style="flex:1"></div>
      <button class="secondary small" id="pf-rename">Change username</button>
      <button class="ghost small" id="pf-logout">Log out</button>
    </div>
    <div class="stats">
      ${[['Matches', s.matches], ['Wins', s.wins], ['Spots peppered', s.turf.toLocaleString()], ['Tags', s.splats], ['Best streak', s.bestStreak], ['Win rate', s.matches ? Math.round(s.wins / s.matches * 100) + '%' : '-']]
        .map(([k, v]) => `<div class="stat"><small class="hint">${BIND_LABELS[k] || k}</small><b>${v}</b></div>`).join('')}
    </div>
    <h2>Badges <small>${u.awards.length} earned</small></h2>
    <div class="badges">
      ${eventBadges.map(b => `<div class="badge event"><span class="ic">${b.icon}</span><b>${esc(b.name)}</b><br>${esc(b.desc)}</div>`).join('')}
      ${AWARDS.map(a => `<div class="badge ${u.awards.includes(a.id) ? '' : 'locked'}"><span class="ic">${a.icon}</span><b>${esc(a.name)}</b><br>${esc(a.desc)}</div>`).join('')}
    </div>
    <h2 class="mt">Ranks</h2><p class="hint">${RANKS.map((r, i) => `${i * 5 + 1}+: ${esc(r)}`).join(' · ')}</p>
    <h2 class="mt">Recent matches</h2>
    ${(S.history || []).slice(0, 10).map(h => `<div class="res-row"><span class="nm">${h.result === 'win' ? '🏆' : h.result === 'draw' ? '🤝' : '💥'} ${esc(stageById(h.stage).name)} · ${esc(modeName(h.mode))}</span><small>🎯 ${h.splats} tags · +${h.xp} XP</small></div>`).join('') || '<p class="hint">No matches yet.</p>'}`;
  $('#pf-logout').onclick = logout;
  $('#pf-rename').onclick = () => modal(`<h2>Change username</h2><form id="rn"><input name="u" value="${esc(u.username)}" maxlength="16" required><div class="err"></div><button>Save</button></form>`, b => {
    b.querySelector('#rn').onsubmit = async e => {
      e.preventDefault();
      const r = await fetch('/api/rename', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: e.target.u.value }) });
      const j = await r.json();
      if (!r.ok) { b.querySelector('.err').textContent = j.error; return; }
      S.user = j.user; renderTop(); renderProfile(); closeModal(); net.reconnect();
    };
  });
}

// ===================================================================== settings
$('#btn-settings').onclick = () => {
  const binds = loadBinds();
  const q = store.get('sp_quality', 'auto');
  const stick = loadStick();
  modal(`<h2>Settings</h2>
    <label>Music <input type="range" id="st-music" min="0" max="1" step="0.05" value="${audio.musicVol}"></label><br>
    <label>Sound effects <input type="range" id="st-sfx" min="0" max="1" step="0.05" value="${audio.sfxVol}"></label><br>
    <label>Mouse sensitivity <input type="range" id="st-sens" min="0.2" max="3" step="0.05" value="${store.get('sp_sens', 1)}"></label>
    <label>Field of view <span class="range-val" id="st-fov-val">${store.get('sp_fov', 95)}°</span> <input type="range" id="st-fov" min="80" max="110" step="1" value="${store.get('sp_fov', 95)}"></label>
    <label>Controller sensitivity <input type="range" id="st-padsens" min="0.4" max="2.2" step="0.1" value="${loadPadSens()}"></label>
    <label>Aim assist (touch and controller) <select id="st-assist"><option value="off">Off</option><option value="low">Low</option><option value="medium">Medium</option></select></label>
    ${isTouchDevice() ? `<br><label><input type="checkbox" id="st-af" ${store.get('sp_autofire', true) ? 'checked' : ''}> Auto-fire: shoots by itself when your crosshair is on someone, and pushing the stick all the way forward sprints</label>
    <label>Look speed (touch) <input type="range" id="st-touchsens" min="0.5" max="2" step="0.1" value="${loadTouchSens()}"></label>` : ''}
    ${isTouchDevice() ? `<h3>Joystick</h3>
      <label>Size <input type="range" id="st-stsize" min="0.7" max="1.5" step="0.05" value="${stick.size}"></label>
      <label>Style <select id="st-stmode"><option value="float">Floating: appears under your thumb</option><option value="fixed">Fixed: always in the same spot</option></select></label>
      <div class="stick-place" id="st-place" aria-label="Drag the joystick to where your thumb rests"><span class="sp-dot"></span></div>
      <p class="hint" id="st-placehint">Drag the circle to where your left thumb rests.</p>` : ''}
    ${isTouchDevice() ? `<br><label><input type="checkbox" id="st-fs" ${store.get('sp_fs', true) ? 'checked' : ''}> Full screen when a match starts${canFullscreen() ? '' : ' (on iPhone: Share → Add to Home Screen)'}</label>` : ''}
    <h3>Graphics</h3>
    <select id="st-q"><option value="auto">Auto (recommended)${q === 'auto' ? ` · ${detectQuality()}` : ''}</option><option value="ultra">Ultra (gaming PCs)</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low (older Chromebooks)</option></select>
    <h3>Controls</h3>
    <p class="hint">Click the game to lock the mouse · Move WASD (forward/back, sidestep) · Turn with the mouse or ←/→ · Shoot left-click · Aim hold right-click · Jump Space (hold at a wall to climb) · Sprint hold Shift · Reload R · Sugar Rush F · Secondary Q or middle-click · Special E · Big map M/Tab. Gamepads and touch work too.</p>
    <div class="stats">${Object.keys(DEFAULT_BINDS).map(k => `<label class="stat"><small class="hint">${k}</small><input data-bind="${k}" value="${esc(binds[k] === ' ' ? 'space' : binds[k])}" maxlength="10" style="width:100%"></label>`).join('')}</div>
    <button id="st-save">Save</button>`, b => {
    b.querySelector('#st-q').value = q;
    b.querySelector('#st-assist').value = loadAssist();
    // Sensitivity applies straight away, even mid-match (the drawer already shows each slider's number).
    for (const id of ['st-sens', 'st-padsens']) {
      const inp = b.querySelector('#' + id);
      inp.addEventListener('input', () => {
        if (S.game && id === 'st-sens') S.game.mouseSens = Number(inp.value);
        if (S.game && id === 'st-padsens') S.game.padSens = Number(inp.value);
      });
    }
    {   // field of view: shows its number and applies straight away
      const f = b.querySelector('#st-fov'), fv = b.querySelector('#st-fov-val');
      f.addEventListener('input', () => { fv.textContent = f.value + '°'; store.set('sp_fov', Number(f.value)); if (S.game) S.game.fovDeg = Number(f.value); });
    }
    const place = b.querySelector('#st-place');
    if (place) {
      const dot = place.querySelector('.sp-dot'), modeSel = b.querySelector('#st-stmode'), sizeIn = b.querySelector('#st-stsize');
      modeSel.value = stick.mode;
      const draw = () => {
        const w = place.clientWidth || 360, sz = 124 * stick.size * (w / Math.max(640, window.innerWidth));
        dot.style.width = dot.style.height = `${Math.max(22, sz)}px`;
        dot.style.left = `${stick.x * 100}%`; dot.style.top = `${stick.y * 100}%`;
        place.classList.toggle('floating', stick.mode !== 'fixed');
        b.querySelector('#st-placehint').hidden = stick.mode !== 'fixed';
      };
      const preview = () => { draw(); S.game?.touch?.applyStick?.(stick); };
      sizeIn.oninput = () => { stick.size = Number(sizeIn.value); preview(); };
      modeSel.onchange = () => { stick.mode = modeSel.value; preview(); };
      let drag = false;
      const at = e => { const r = place.getBoundingClientRect();
        stick.x = Math.min(0.4, Math.max(0.06, (e.clientX - r.left) / r.width));
        stick.y = Math.min(0.9, Math.max(0.3, (e.clientY - r.top) / r.height)); preview(); };
      place.onpointerdown = e => { if (stick.mode !== 'fixed') return; drag = true; place.setPointerCapture?.(e.pointerId); at(e); };
      place.onpointermove = e => { if (drag) at(e); };
      place.onpointerup = place.onpointercancel = () => { drag = false; };
      requestAnimationFrame(draw);
    }
    b.querySelector('#st-music').oninput = e => audio.setVolumes(Number(e.target.value), audio.sfxVol);
    b.querySelector('#st-sfx').oninput = e => audio.setVolumes(audio.musicVol, Number(e.target.value));
    b.querySelector('#st-save').onclick = () => {
      const nb = {};
      for (const i of b.querySelectorAll('[data-bind]')) { const v = i.value.trim().toLowerCase(); nb[i.dataset.bind] = v === 'space' ? ' ' : (v || DEFAULT_BINDS[i.dataset.bind]); }
      saveBinds(nb);
      store.set('sp_quality', b.querySelector('#st-q').value);
      S.game?.applyQuality?.(b.querySelector('#st-q').value);              // takes effect right away, even mid-match
      store.set('sp_padsens', Number(b.querySelector('#st-padsens').value));
      if (S.game) S.game.padSens = Number(b.querySelector('#st-padsens').value);
      store.set('sp_sens', Number(b.querySelector('#st-sens').value));
      if (S.game) S.game.mouseSens = Number(b.querySelector('#st-sens').value);
      const as = b.querySelector('#st-assist').value;
      store.set('sp_assist', as);
      if (S.game) { S.game.assistLevel = as; if (S.game.touch) S.game.touch.aimAssist = ASSIST[as]; }
      const tsn = b.querySelector('#st-touchsens');
      if (tsn) { store.set('sp_touchsens', Number(tsn.value)); if (S.game?.touch) S.game.touch.sens = Number(tsn.value); }
      const af = b.querySelector('#st-af');
      if (af) { store.set('sp_autofire', af.checked); if (S.game) S.game.autoFire = af.checked; }
      if (b.querySelector('#st-place')) { saveStick(stick); S.game?.touch?.applyStick?.(stick); }
      const fs = b.querySelector('#st-fs');
      if (fs) { store.set('sp_fs', fs.checked); setAutoFullscreen(fs.checked); }
      closeModal(); toast('Settings saved');
    };
  }, { drawer: true });
};

// ===================================================================== voice chat (party, friends only)
function renderVoiceBox() {
  const box = $('#voice-box');
  if (!S.user) { box.innerHTML = '<b>🎙️ Party voice chat</b><p class="hint">Log in to voice chat with friends in your party.</p>'; return; }
  S.voice ||= new Voice(net, { onChange: () => { renderVoiceBox(); updateMic(); }, onToast: toast, onBlock: name => confirmBlock(name), onHelp: () => helpModal('voice') });
  box.innerHTML = S.voice.renderHtml();
  S.voice.bind(box);
}

// ===================================================================== boot
// Stay on the same version as the server: reload once if it has been updated under us.
const MY_BUILD = document.querySelector('meta[name="sp-build"]')?.content || '';
function refreshIfStale(serverBuild) {
  if (!MY_BUILD || !serverBuild || serverBuild === MY_BUILD) return false;
  let tried = ''; try { tried = sessionStorage.getItem('sp_reloaded') || ''; } catch { /* private mode */ }
  if (tried === serverBuild) return false;                       // already tried for this version: don't loop
  try { sessionStorage.setItem('sp_reloaded', serverBuild); } catch { /* ignore */ }
  toast('Splat Party was updated. Loading the new version...', 'friend');
  setTimeout(() => location.reload(), S.game ? 4000 : 900);
  return true;
}
document.body.classList.toggle('q-low', detectQuality() === 'low');
window.addEventListener('sp-stale', () => {
  let done = false; try { done = !!sessionStorage.getItem('sp_stale'); sessionStorage.setItem('sp_stale', '1'); } catch { /* ignore */ }
  if (done) return;                                              // only once per tab
  toast('This tab is on an old version of the game. Reloading...', 'error'); setTimeout(() => location.reload(), 2500);
});

net.on('welcome', async m => {
  if (refreshIfStale(m.build)) return;
  // The server decides the launch playlist (it can be switched on in .env); use the same one here.
  if (m.playlist) { Object.assign(LAUNCH_PLAYLIST, m.playlist); renderPlay(); }
  S.rotation = m.rotation;
  S.ice = m.ice;
  if (m.account !== undefined) S.account = m.account;   // kid account? what's on? (also refreshed by /api/me)
  if (m.user && !S.user) await refreshMe();
  S.voice?.setIce(m.ice);
  saveLoadout();
  if (!$('#home').classList.contains('hidden')) refreshHome();
  $('#loading').classList.add('hidden');
});
// Dropped mid-match: the server keeps your slot for 20 seconds (a bot plays it meanwhile). Show a
// countdown over the game and hand the rejoin token back as soon as the connection returns.
const REJOIN_SECONDS = 20;
function stopReconnect() { clearInterval(S.reconnect?.timer); S.reconnect?.el.remove(); S.reconnect = null; }
function giveUpReconnect(msg) { stopReconnect(); S.rejoinToken = null; if (S.game?.net === net) { toast(msg, 'error'); endGameToHome(); } }
net.on('close', () => {
  if (!(S.game && S.game.net === net)) return;
  if (!S.rejoinToken) { toast('Connection lost. Reconnecting...', 'error'); endGameToHome(); return; }
  if (S.reconnect) return;
  const el = document.createElement('div');
  el.className = 'reconnect';
  el.innerHTML = `<div><b>Reconnecting… <span>${REJOIN_SECONDS}</span></b><p>A bot is keeping your spot.</p><button class="secondary">Leave match</button></div>`;
  $('#game').appendChild(el);
  const until = Date.now() + REJOIN_SECONDS * 1000;
  S.reconnect = { el, timer: setInterval(() => {
    const left = Math.ceil((until - Date.now()) / 1000);
    if (left <= 0) giveUpReconnect('Connection lost. A bot finished your match.');
    else el.querySelector('span').textContent = left;
  }, 250) };
  el.querySelector('button').onclick = () => { net.send({ t: 'leave' }); giveUpReconnect('You left the match.'); };
});
net.on('welcome', () => { if (S.reconnect && S.rejoinToken) net.send({ t: 'rejoin', token: S.rejoinToken }); });
net.on('rejoinFail', () => { if (S.reconnect) giveUpReconnect('Connection lost. The match went on without you.'); });

(async () => {
  await refreshMe();
  const err = new URLSearchParams(location.search).get('auth_error');
  if (err) { toast(err, 'error'); history.replaceState(null, '', '/'); }
  show('home');
  setTimeout(() => $('#loading').classList.add('hidden'), 4000);   // works offline too (Practice/Training)
  // Animated title screen first; the menu (and its 3D preview) starts when PLAY is pressed.
  stopPreview();
  showTitle({
    hat: S.loadout.hat,
    onPlay: () => {
      audio.ensure(); audio.click();
      if (!$('#home').classList.contains('hidden') && !S.game) startPreview();
      if (!store.get('sp_trained', false) && !isRookie()) setTimeout(() => toast('New here? Quick start takes about a minute.', 'party', [['Quick start', () => startTraining(true)]]), 1200);
    },
  });
})();

// ===================================================================== full screen on phones
setAutoFullscreen(store.get('sp_fs', true));
autoFullscreenOn('#btn-play, #btn-party, #party-queue, #party-start, #btn-train, #pf button, #res-again, #res-party, #jf button, .fs-start, .title-play, #party-versus, #btn-career, #party-career');

// ===================================================================== in-match push-to-talk button (phones and PCs)
function updateMic() {
  const v = S.voice, mic = $('#mic');
  const ok = !!(v && v.on && v.status?.canTalk && v.canModerate && S.game);
  mic.classList.toggle('hidden', !ok);
  mic.classList.toggle('talking', !!v?.talking);
  mic.querySelector('small').textContent = v?.talking ? 'LIVE' : 'HOLD';
}
{
  const mic = $('#mic');
  const start = e => { e.preventDefault(); e.stopPropagation(); S.voice?.startTalking(); updateMic(); };
  const stop = e => { e?.stopPropagation?.(); S.voice?.stopTalking(); updateMic(); };
  mic.addEventListener('pointerdown', start);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) mic.addEventListener(ev, stop);
  mic.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });   // keep it away from the move stick
  mic.addEventListener('contextmenu', e => e.preventDefault());
}

// ===================================================================== help: how to play, controls, voice chat
const HELP = {
  play: ['How to play', `
    <p><b>Foam dart fight!</b> Grab a blaster, tag everyone and stay untagged yourself. Matches last three minutes, or end early when someone hits the target.</p>
    <ul>
      <li><b>🎯 Crew Clash:</b> four on four. Every tag scores for your crew.</li>
      <li><b>🐺 Lone Wolf:</b> six players, no teams. Most tags wins.</li>
      <li><b>🧟 Swamp Things:</b> one player goes swampy. Anyone they tag turns too. Stay untagged until the buzzer.</li>
      <li><b>🦆 Duck Heist:</b> tagged-out players drop a rubber duck. Grab the other team's ducks to score, and grab your own team's to stop them.</li>
    </ul>
    <ul>
      <li><b>Hit meter:</b> every dart that hits you fills it. When it's full you're tagged out and sit out a few seconds. Stay out of trouble for a moment and you shake it off.</li>
      <li><b>Dart mag:</b> every blaster holds a mag of darts (the counter at the bottom). Press <b>R</b> to reload; an empty mag reloads by itself. You can't shoot while reloading, and an <b>ammo crate</b> by your base or out on the map reloads twice as fast.</li>
      <li><b>Sprint</b> to get around (you can't shoot while sprinting). <b>Sugar Rush</b> for a quick burst of speed. Hold <b>Jump</b> against a low wall to <b>climb</b> it.</li>
      <li><b>Aim</b> over your shoulder for careful shots. Your <b>special</b> fills up as you hit people. <b>Power-ups</b> appear in the middle of each level twice a match.</li>
      <li>Earn <b>XP</b> and <b>Splat Cash</b> every match. Spend cash in the <b>Splat Shop</b> on blasters, pets and outfits.</li>
      <li><b>Private matches</b> with your party give XP and half cash. Splat Pass points and challenges only count in public matches (Splat City counts in full).</li>
    </ul>`],
  controls: ['Controls', `
    <h3>Keyboard and mouse</h3>
    <p>Click the game to aim with the mouse. <kbd>W A S D</kbd> move · <kbd>Left-click</kbd> shoot · hold <kbd>Right-click</kbd> aim over the shoulder · <kbd>Space</kbd> jump (hold against a wall to climb) · hold <kbd>Shift</kbd> sprint · <kbd>R</kbd> reload · <kbd>F</kbd> Sugar Rush · <kbd>Q</kbd> or middle-click throw your secondary · <kbd>E</kbd> special · <kbd>M</kbd> big map · hold <kbd>V</kbd> talk · <kbd>1</kbd>–<kbd>6</kbd> quick chat to your team.</p>
    <h3>Phone or tablet</h3>
    <p>Left thumb moves. Drag the right side of the screen to aim. <b>FIRE</b> shoots, <b>JUMP</b> jumps (hold it against a wall to climb), hold <b>SPRINT</b> to run, tap <b>RUSH</b> for a Sugar Rush, tap the dart counter to reload (an empty mag reloads by itself). <b>SUB</b> and <b>SPECIAL</b> are top right, under the mini-map. Tap 💬 for quick chat to your team. Turn your phone sideways and tap for full screen.</p>
    <h3>Controller</h3>
    <p>Works with most wired and wireless controllers on PC, phone or console. Pair it, then press any button.</p>
    <p><b>Left stick</b> move · <b>right stick</b> turn · <b>RT</b> shoot · <b>LT</b> aim · <b>left stick click</b> or <b>LB</b> sprint · <b>A</b> jump (hold to climb) · <b>X</b> reload · <b>B</b> Sugar Rush · <b>RB</b> secondary · <b>Y</b> or <b>right stick click</b> special · <b>D-pad</b> quick chat · <b>View</b> map · <b>Menu</b> leave. Controller sensitivity is in Settings.</p>
    <p>In menus: <b>D-pad</b> or left stick moves, <b>A</b> selects, <b>B</b> goes back. While waiting to respawn, <b>D-pad left/right</b> picks a teammate to land beside.</p>
    <p class="hint">You can change keys in Settings ⚙️.</p>`],
  voice: ['Voice chat', `
    <p>Talk with <b>friends in your party</b> while you play. It's push-to-talk: nobody hears you unless you hold the button.</p>
    <ol>
      <li><b>Sign in.</b> Guests can't use voice chat.</li>
      <li><b>Add friends:</b> open 👥 Friends and type the start of a player's name to find them, then tap Add.</li>
      <li><b>Make a party:</b> tap 🎉 Squad Up, then send the 🔗 invite link, or use Join / Invite next to a friend in your friends list.</li>
      <li>On the Party screen, find <b>🎙️ Party voice chat</b> and tap <b>Turn voice on</b>. Say yes when your browser asks to use the microphone.</li>
      <li><b>Hold to talk:</b> in a match, hold the 🎙️ button (top left) or the <kbd>V</kbd> key. Let go to stop.</li>
    </ol>
    <h3>Good to know</h3>
    <ul>
      <li>Only <b>friends in your party</b> can hear you. Strangers never can.</li>
      <li>Kid accounts (under 13): voice is off unless a parent turns on both <b>voice</b> and <b>friends</b>.</li>
      <li>Talking needs <b>Chrome or Edge</b> (computer, Chromebook or Android). On iPhone you can listen but may not be able to talk.</li>
      <li>A safety filter listens for bad words while you talk. Bad words or sharing phone numbers and addresses gets you muted for a while.</li>
      <li>Voice is never recorded.</li>
      <li>Next to each voice in the Party screen you can <b>Mute</b>, <b>Block</b> or <b>Report</b> that player.</li>
    </ul>`],
  safety: ['Staying safe', `
    <ul>
      <li>Don't use your real name as your username, and never share your address, school, phone number or password.</li>
      <li><b>Block</b> anyone from the Friends list, the Party screen or the results screen. Blocked players can't talk to you, invite you or join your party.</li>
      <li><b>Report</b> players who are being mean. We review every report.</li>
      <li>Kid accounts: a parent decides on friends, parties and voice, and can switch any of them off again. Kids' parties are friends-only.</li>
      <li>Parents: see our <a href="/privacy" target="_blank">Privacy Policy</a> or email <a href="mailto:support@splatparty.io">support@splatparty.io</a>.</li>
    </ul>`],
};
function helpModal(tab = 'play') {
  modal(`<h2>Help</h2><div class="tabs help-tabs">${Object.entries(HELP).map(([k, [name]]) => `<button data-h="${k}">${name}</button>`).join('')}</div><div id="help-body" class="help-body"></div>`, b => {
    const set = k => {
      b.querySelector('#help-body').innerHTML = HELP[k][1];
      for (const t of b.querySelectorAll('[data-h]')) t.classList.toggle('on', t.dataset.h === k);
    };
    for (const t of b.querySelectorAll('[data-h]')) t.onclick = () => { audio.click(); set(t.dataset.h); };
    set(tab);
  });
}
$('#btn-help').onclick = () => { audio.click(); helpModal('play'); };
// Create voice chat up front (signed-in players) so its status is ready before the Party screen opens.
net.on('welcome', m => { if (m.user) renderVoiceBox(); });

// ===================================================================== daily bonus + challenges
// ---- Splat Pass, weekly challenges, featured mode
const rewardText = r => r.item ? `${ITEMS[r.item]?.icon || '🎁'} ${ITEMS[r.item]?.name || 'Gear'}` : `${r.cash} 💰`;
// Big reveal for Splat Pass tiers: gear gets its own card, cash tiers share one.
function revealPass(rewards) {
  const list = rewards || [];
  for (const r of list.filter(r => r.item && ITEMS[r.item])) {
    const it = ITEMS[r.item];
    revealReward({ kicker: `Splat Pass · Tier ${r.tier}`, icon: gearIcon(it.id) || it.icon, name: it.name, rarity: RARITY[rarityOf(it.id)], sub: 'It\'s in your Locker.' }, { sound: () => audio.fanfare?.(true) });
  }
  const cash = list.filter(r => !r.item || !ITEMS[r.item]);
  if (cash.length) {
    const total = cash.reduce((n, r) => n + (r.cash || 0), 0), tiers = cash.map(r => r.tier);
    revealReward({ kicker: tiers.length > 1 ? `Splat Pass · Tiers ${tiers[0]}-${tiers[tiers.length - 1]}` : `Splat Pass · Tier ${tiers[0]}`,
      icon: '💰', name: `+${total.toLocaleString()} Splat Cash`, rarity: { name: 'Pass reward', color: '#ffc93c' }, sub: 'Spend it in the Splat Shop.' }, { sound: () => audio.ding?.() });
  }
}
function renderSeason() {
  const card = $('#pass-card'); if (!card) return;
  const si = seasonInfo(), wi = weekInfo(), v = S.user?.season;
  const tier = v ? v.tier : 0, pct = v ? Math.round(v.into / v.per * 100) : 0;
  card.innerHTML = `<div class="lb-label">Splat Pass</div>
    <div class="pass-top"><div class="pass-tier"><b>${tier}</b><span>/ ${PASS_TIERS}</span></div>
      <div class="pass-info"><b>${esc(si.name)}</b><span>${v ? (v.next ? `Next reward: ${rewardText(v.next)}` : 'Pass complete. Legend.') : 'Free rewards every tier. Sign up to start.'}</span></div></div>
    <div class="pass-bar"><i style="width:${pct}%"></i></div>`;
  void wi;   // weekend double points still apply; the pass screen explains them (one tap away)
  card.onclick = () => { audio.click(); if (!S.user && !OFFLINE) return authModal('register'); passModal(); };
  const w = $('#weekly');
  if (w) w.innerHTML = v ? `${v.weekly.map(c => `<div class="chal ${c.done ? 'done' : ''}"><span>${c.done ? '✅' : '🏆'} ${esc(c.text)}</span><i><u style="width:${Math.round(c.have / c.goal * 100)}%"></u></i><b>${c.done ? 'Done' : `+${c.cash}`}</b></div>`).join('')}` : '';
}
function passModal() {
  const v = S.user?.season, si = seasonInfo(), tier = v ? v.tier : 0;
  modal(`<h2>Splat Pass: ${esc(si.name)}</h2>
    <p class="hint">Free for everyone. Play matches and career missions to earn pass points (${PASS_POINTS_PER_TIER} per tier). The featured mode pays +50%, weekends pay double, and weekly challenges give a big boost. A new pass starts every month.</p>
    <div class="pass-track">${Array.from({ length: PASS_TIERS }, (_, i) => { const r = passReward(i + 1), got = i < tier; return `<div class="pt ${got ? 'got' : ''} ${i === tier ? 'next' : ''} ${r.item ? 'gear' : ''}"><span>${i + 1}</span><b>${rewardText(r)}</b><i>${got ? '✓' : ''}</i></div>`; }).join('')}</div>`);
}

function renderDaily() {
  renderSeason();
  const el = $('#daily'); if (!el) return;
  if (OFFLINE) { el.innerHTML = ''; return; }
  const d = S.user?.daily;
  if (!d) { el.innerHTML = `<div class="daily-head"><b>🎁 Free rewards</b><button id="daily-signup" class="small">Sign up to earn 💰</button></div>`; $('#daily-signup').onclick = () => authModal('register'); return; }
  // Kept small on purpose: the weekly three are the main goals. Today's extras sit one tap away,
  // with no streak counter or countdowns on the main screen (missing a day costs nothing).
  const openN = d.challenges.filter(c => !c.done).length;
  el.innerHTML = `
    <div class="daily-head daily-mini">${d.claimed ? `<span class="hint">🎁 Today's bonus collected</span>` : `<button id="daily-claim" class="small">🎁 Claim ${d.nextBonus} 💰</button>`}</div>
    <details class="daily-more"><summary>Today's extras${openN ? ` · ${openN} to go` : ' · all done ✅'}</summary>
      ${d.challenges.map(c => `<div class="chal ${c.done ? 'done' : ''}"><span>${c.done ? '✅' : '🎯'} ${esc(c.text)}</span><i><u style="width:${Math.round(c.have / c.goal * 100)}%"></u></i><b>${c.done ? 'Done' : `+${c.cash} 💰`}</b></div>`).join('')}
    </details>`;
  const btn = $('#daily-claim');
  if (btn) btn.onclick = async () => {
    btn.disabled = true;
    try {
      const r = await fetch('/api/daily/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const j = await r.json();
      if (!r.ok) { toast(j.error || 'Could not claim.', 'error'); return; }
      S.user = j.user; renderTop(); renderDaily(); audio.fanfare?.(true);
      toast(`🎁 +${j.cash} Splat Cash! ${j.user.daily.streak > 1 ? `${j.user.daily.streak}-day streak!` : 'Come back tomorrow for more.'}`, 'party');
    } catch { toast('Could not reach the server.', 'error'); btn.disabled = false; }
  };
}

// ===================================================================== invite link: splatparty.io/?join=CODE
async function shareInvite(code) {
  const url = `${location.origin}/?join=${code}`;
  try {
    if (navigator.share && isTouchDevice()) { await navigator.share({ title: 'Splat Party', text: 'Join my foam dart fight!', url }); toast('🔗 Invite sent! We\'ll tell you when they join.', 'party'); }
    else { await navigator.clipboard.writeText(url); toast('🔗 Link copied! Paste it to a friend. We\'ll tell you when they join.', 'party'); }
  } catch (e) {
    if (e?.name === 'AbortError') return;   // closed the share sheet
    modal(`<h2>Invite link</h2><p>Copy this and send it to a friend:</p><input value="${url}" readonly style="width:100%" onfocus="this.select()">`); }
}
$('#party-invite').onclick = () => {
  const inv = S.party?.invite; if (!inv) return;
  if (inv.expires - (S.party.now || Date.now()) > 60000) return shareInvite(inv.code);
  // Expired (or about to): make a fresh link first, then share it.
  let done = false;
  const off = net.on('lobby', m => { if (done || !m.invite || m.invite.code === inv.code) return; done = true; off?.(); shareInvite(m.invite.code); });
  net.send({ t: 'invite', renew: true });
};
/** Results screen: invite a friend. Makes a party first if you're not in one. */
function inviteFromResults(mode) {
  if (kidOff('parties')) return kidNote('parties');
  clearInterval(S.resTimer); S.resTimer = null; $('#res-cd')?.remove();
  if (S.party?.invite) return shareInvite(S.party.invite.code);
  saveLoadout();
  let done = false;
  const off = net.on('lobby', m => { if (done || !m.invite) return; done = true; off?.(); shareInvite(m.invite.code); });
  net.send({ t: 'create', mode: PUBLIC_MODES.includes(mode) ? mode : DEFAULT_MODE });
}
{
  const code = new URLSearchParams(location.search).get('join');
  if (code && !OFFLINE) {
    history.replaceState(null, '', location.pathname);
    let done = false;
    net.on('welcome', () => { if (done) return; done = true; setTimeout(() => { saveLoadout(); net.send({ t: 'join', code: code.slice(0, 20) }); }, 300); });
  }
}
