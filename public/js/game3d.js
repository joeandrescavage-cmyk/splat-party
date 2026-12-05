// The live match screen: 3D scene, client-side prediction for your own
// character, interpolation for everyone else, input (keyboard/mouse/touch),
// effects, and the in-match HUD.
/* global BABYLON */
import { NEST_RADIUS } from '/shared/stages.js';
import { gearIcon } from './icons.js';
import { CELL, TICK_RATE, FINAL_MINUTE, MAINS, SUBS, SPECIALS, CHARACTERS, PLAYER, LIQUIDS, MODES, STREAKS, WEATHER, ABILITY, maxHpFor } from '/shared/config.js';
import { buildNestGrid, stepMovement, stepMoveState, ejectFromWalls, paintUnder, isSubmerged, groundAt, standAt, cellIndex, shotRoll, stepTrigger, INK_EPS, sightBlocked } from '/shared/sim.js';
import { stageById, buildStage, PROP_HEIGHTS } from '/shared/stages.js';
import { upgradeArena } from './scene/propmodels.js';
import { ITEM_CODES, ITEMS } from '/shared/items.js';
import { Kit, glossMaterial, toonMaterial, blobTexture, setupPostFX } from './scene/materials.js';
import { pad } from './gamepad.js';
import { buildArena } from './scene/arena.js';
import { buildFrog } from './scene/puppet3d.js';
import { loadCharModels, buildModelPuppet, buildViewBlaster } from './scene/charmodel.js';
import { Ultra, strongGPU } from './scene/ultra.js';
import { PERKS, ITEMS as SHOP_ITEMS } from '/shared/shop.js';
import { TouchControls, loadAssist } from './touch.js';
import { TouchCoach, coachDone } from './coach.js';

const B = BABYLON;
const PI = Math.PI;
export const QUICK_CHAT = ['👍 Nice!', '🆘 Help!', '👉 This way!', '📦 Need ammo!', '⚠️ Watch out!', '😄 GG!'];
const POP_WORDS = ['POW!', 'BONK!', 'THWACK!', 'ZAP!', 'SPLAT!', 'OOF!', 'BOOM!', 'YEET!', 'WHAM!', 'RIP!'];
const U = 1 / CELL;                       // world px -> 3D units
const toX = x => x * U, toZ = y => -y * U;
const INTERP_MS = 110;
// Chase camera (Splatoon-style): behind and above you, facing where you aim.
const CAM = { dist: 16, height: 11.2, lookAhead: 18, lookY: 3.0 };   // over the shoulder: you see the paint ahead and what towers over you
const loadSens = () => { try { return Number(localStorage.getItem('sp_sens')) || 1; } catch { return 1; } };
const lerp = (a, b, t) => a + (b - a) * t;
// Feet stay planted: play the stride clips at the rate that matches ground speed (px/s).
// Measured from the model: one walk cycle covers ~2 units/s at 1x, one run cycle ~7 units/s.
const INPUT_HISTORY = 120;   // inputs kept for replay after a snapshot: movement and trigger share it, so they can't drift apart
const WALK_RATE = s => Math.max(0.6, Math.min(2.4, s / 16)), RUN_RATE = s => Math.max(0.75, Math.min(2.7, s / 56));
// Aim pitch in radians (up is positive). Level-ish by default: darts fly flat across the room.
// Recoil per shot by blaster (arm kick and body rock). Longshot thumps; Hailstorm rattles.
const KICK = { pistol: 0.45, soaker: 1.2, tank: 0.28, bubbler: 0.7 };
const EYE = 3.9;            // eye height of a kid, in world units
/** Vertical field of view (radians) for the player's chosen horizontal one (degrees), on this screen shape. */
export const loadFov = () => { let v = 95; try { v = Number(JSON.parse(localStorage.getItem('sp_fov') ?? '95')) || 95; } catch { /* default */ } return Math.max(80, Math.min(110, v)); };
const PITCH0 = 0.03, clampPitch = v => Math.max(-0.75, Math.min(0.8, v));
const lerpAng = (a, b, t) => { let d = ((b - a + PI) % (2 * PI)) - PI; if (d < -PI) d += 2 * PI; return a + d * t; };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// Normal play uses the real clock; trailer recording sets window.__splatNow.
const clockNow = () => (window.__splatNow ?? performance.now());
/** Does the 2D segment (ax,az)->(bx,bz) pass through a box's footprint? (slab test) */
function segmentHitsBox(ax, az, bx, bz, min, max) {
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[ax, bx - ax, min.x - 0.4, max.x + 0.4], [az, bz - az, min.z - 0.4, max.z + 0.4]]) {
    if (Math.abs(d) < 1e-6) { if (a < lo || a > hi) return false; continue; }
    let u = (lo - a) / d, v = (hi - a) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return false;
  }
  return t1 > 0 && t0 < 0.97;
}
const fmtTime = ticks => { const s = Math.ceil(ticks / TICK_RATE); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function loadPadSens() { try { return Number(localStorage.getItem('sp_padsens')) || 1; } catch { return 1; } }
export function detectQuality() {
  try { const q = localStorage.getItem('sp_quality'); if (q && q !== 'auto') return q; } catch {}
  if (/Xbox/i.test(navigator.userAgent)) return 'low';
  const mobile = /Android|iPhone|iPad|Mobile|CrOS/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if (!mobile && strongGPU()) return 'ultra';
  if (mobile && cores <= 4) return 'low';
  if (mobile || cores <= 4) return 'medium';
  return 'high';
}

export class Game {
  /**
   * @param {object} opts { canvas, hud, net, init, audio, onEnd(endMsg), training }
   */
  constructor({ canvas, hud, net, init, audio, onEnd, tutorial }) {
    this.canvas = canvas; this.hud = hud; this.net = net; this.init = init; this.audio = audio;
    this.onEnd = onEnd; this.tutorial = tutorial || null;
    this.quality = detectQuality();
    Kit.detail = { ultra: 2.4, high: 1.8, medium: 1.3, low: 0.8 }[this.quality] || 1;
    Kit.charDetail = { ultra: 1.5, high: 1.15, medium: 0.9, low: 0.75 }[this.quality] || 1;
    this.disposers = [];
    this.setupWorld();
    this.setupScene();
    this.setupHud();     // the HUD must exist before input adds touch controls into it
    this.setupQuickChat();
    this.setupInput();
    this.bindNet();
    this.lastFrame = clockNow();
    this.acc = 0;
    // Recording mode (used only to render trailer clips): the recorder drives
    // one input tick, one game step and one rendered frame at a time.
    window.__splatGame = this;   // handy for debugging from the console
    if (window.SPLAT_MANUAL_CLOCK) {
      this.onResize = () => this.engine.resize();
      return;
    }
    this.engine.runRenderLoop(() => this.frame());
    // Controls are sampled on a steady 30 Hz clock, independent of frame rate,
    // so slow devices stay responsive and match the server's tick exactly.
    this.inputNext = performance.now();
    const inputLoop = () => {
      if (this.destroyed) return;
      const now = performance.now();
      let n = 0;
      while (now >= this.inputNext && n++ < 6) { this.inputNext += 1000 / TICK_RATE; this.inputTick(); }
      if (now - this.inputNext > 500) this.inputNext = now;   // tab was asleep: don't flood
      this.inputTimer = setTimeout(inputLoop, Math.max(1, this.inputNext - performance.now()));
    };
    inputLoop();
    this.onResize = () => this.engine.resize();
    window.addEventListener('resize', this.onResize);
    this.audio?.startMusic(init.stage.id);
  }

  // ------------------------------------------------------------------ setup
  setupWorld() {
    const m = this.init;
    this.w = m.w; this.h = m.h;
    this.world = { w: m.w, h: m.h, walls: fromB64(m.walls), paint: fromB64(m.paint), nest: buildNestGrid(m.w, m.h, m.nests), liquid: m.liquid || 'water' };
    this.wetAt = new Float64Array(m.w * m.h);     // when each puddle was last topped up (for the drying fade)
    this.colors = m.colors;
    this.rgb = m.colors.map(hexRGB);
    this.myId = m.you;
    this.rules = m.rules || (m.career ? 'career' : 'tdm');
    this.world.openNests = this.rules === 'ffa' || this.rules === 'infected';
    // Every Kid for Themselves: everyone else is an opponent, so draw it that way (you in one colour, them in the other).
    if (this.rules === 'ffa') for (const p of m.players) p.team = p.id === m.you ? 0 : 1;
    // Bots wear a small 🤖 everywhere their name shows (nameplates, feed, banners), so a match with
    // bots never pretends to be all real people.
    for (const p of m.players) if (p.bot && !String(p.name).startsWith('🤖')) p.name = `🤖 ${p.name}`;
    this.infos = new Map(m.players.map(p => [p.id, p]));
    const me = this.infos.get(this.myId);
    this.myTeam = me.team;
    this.me = {
      id: me.id, team: me.team, char: me.char, main: me.main, perkFx: PERKS[me.perk] || {}, x: 0, y: 0, vx: 0, vy: 0, form: 0, a: 0,
      alive: true, hp: maxHpFor(me.char), maxHp: maxHpFor(me.char), speedMul: 1, slowed: false, frog: 0,
      ink: 100, charge: 0, buffSecs: 0, dashT: 0, dashCd: 0, prevDs: false, z: 0, vz: 0, prevJ: false,
    };
    this.snaps = [];
    this.pending = [];
    this.seq = 0;
    this.left = m.duration - m.tick;
    this.state = m.cd > 0 ? 'countdown' : 'play';
    this.cdLeft = m.cd || 0;
    // The countdown doubles as a flyover of the level, ending behind your character on GO.
    this.fly = this.cdLeft > 45 ? { start: performance.now(), dur: this.cdLeft / TICK_RATE * 1000 } : null;
    this.havePos = false;
    this.renderOffset = { x: 0, y: 0 };
    this.item = null;
  }

  setupScene() {
    const engine = new B.Engine(this.canvas, true, { stencil: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }, false);
    this.engine = engine;
    this.dpr = Math.min(window.devicePixelRatio || 1, { ultra: 2, high: 2, medium: 1.75, low: 1 }[this.quality] || 1);
    engine.setHardwareScalingLevel(1 / this.dpr);
    const scene = new B.Scene(engine);
    this.scene = scene;
    scene.skipPointerMovePicking = true;
    scene.autoClearDepthAndStencil = true;

    const st = stageById(this.init.stage.id);
    // The client rebuilds prop placement from the same shared stage definition
    // the server used, so visuals line up exactly with the collision walls.
    const built = buildStage(st.id, this.w, this.h);
    this.world.heights = built.heights; this.world.upper = built.upper;
    this.world.grate = built.grate; this.world.strip = built.strip;
    this.world.pads = built.interactives.filter(it => it.t === 'pad').map(it => ({ id: it.id, x: it.x * CELL, y: it.y * CELL, r: it.r * CELL }));
    this.interactives = built.interactives;
    const info = { w: this.w, h: this.h, walls: this.world.walls, nests: this.init.nests, props: built.props, edgeBlocks: built.edgeBlocks, theme: this.init.stage.theme || st.theme, weather: this.init.weather || 'sun' };
    // If this browser is running an older copy of the game than the server, what we draw won't match
    // what blocks you. Say so, so the page can reload itself.
    { let diff = 0; const a = this.world.walls, b2 = built.walls; for (let i = 0; i < a.length; i++) if (!!a[i] !== !!b2[i]) diff++;
      if (diff > 0) { console.warn('level mismatch with server:', diff, 'cells'); window.dispatchEvent(new CustomEvent('sp-stale')); } }
    this.arena = buildArena(scene, info, { colors: this.colors, quality: this.quality, liquid: LIQUIDS[this.world.liquid] || LIQUIDS.water });
    upgradeArena(scene, this.arena, info, { heights: PROP_HEIGHTS, quality: this.quality }).catch(err => console.warn('level models failed', err));
    // Seed paint from the initial state.
    this.paintData = this.arena.paintData;
    for (let i = 0; i < this.world.paint.length; i++) this.setPaintTexel(i, this.world.paint[i]);
    this.paintDirty = true;

    this.charMat = toonMaterial(scene, 'charMat');
    // Character and blaster models load in the background (ready well before the countdown ends).
    this.modelsReady = false;
    loadCharModels(scene, this.init.players.map(p => p.char), [...this.init.players.map(p => p.main), ...(this.init.ladder || [])]).then(() => { this.modelsReady = true; }).catch(err => console.error('models failed to load', err));

    // Camera.
    const cam = new B.UniversalCamera('cam', new B.Vector3(this.w / 2, 27, -this.h / 2 - 27), scene);
    cam.fov = 0.95; cam.minZ = 0.12; cam.maxZ = 600;
    cam.inputs.clear();
    this.cam = cam;
    this.camTarget = new B.Vector3(this.w / 2, 0, -this.h / 2);
    this.fx = setupPostFX(scene, cam, this.quality);
    if (this.quality === 'ultra') {
      this.ultra = new Ultra(scene, cam, this.arena, { sun: this.arena.sun });
      this.ultra.tiltShift(this.fx, cam, CAM.dist);
    }

    // Shared effect resources.
    this.blobTex = blobTexture(scene, 'blob', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    this.shadowTex = blobTexture(scene, 'shadow', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0)');
    {
      // Blob shadow under every character, on every quality level: a dark core right at the feet
      // and a soft edge, so you can always read where someone stands and how high they've jumped.
      const sm = this.charShadowMat = new B.StandardMaterial('charShadowMat', scene);
      sm.diffuseColor = B.Color3.Black(); sm.specularColor = B.Color3.Black(); sm.emissiveColor = new B.Color3(0.02, 0, 0.07);
      sm.opacityTexture = this.blobTex; sm.alpha = 0.92; sm.disableLighting = true; sm.zOffset = -2;
    }
    this.teamMats = this.colors.map((c, i) => {
      const m = new B.StandardMaterial('teamMat' + i, scene);
      m.diffuseColor = B.Color3.FromHexString(c);
      m.emissiveColor = B.Color3.FromHexString(c).scale(0.45);
      m.specularColor = new B.Color3(0.6, 0.6, 0.6);
      return m;
    });
    // Foam darts and pops in full team colour, so you always know whose shot is whose.
    this.fxColors = this.colors.slice();
    this.buildProjectileTemplates();
    this.particles = this.fxColors.map((c, i) => this.makeParticles(c, i));
    this.dustPs = this.makePuff('dust', 'rgba(255,250,240,0.9)', 0.55);
    this.muzzlePs = this.makePuff('muzzle', 'rgba(255,255,255,0.95)', 0.35);
    this.puppets = new Map();
    this.projViews = new Map();
    this.gadgetViews = new Map();
    this.buildItemView();
    this.setupCans();
    this.setupStations();
    this.setupWeather();
    for (const [id, x, y, t] of this.init.ducks || []) this.addDuck(id, x, y, t);
    this.setupInteractives();
    this.setupLandmarks();
    if (this.init.hill) this.setupHill(this.init.hill);
    // Auto-fire (touch): the blaster shoots by itself while the crosshair is on someone. On unless switched off.
    try { this.autoFire = JSON.parse(localStorage.getItem('sp_autofire')) !== false; } catch { this.autoFire = true; }
    if (this.init.career) this.setupCareer();
    // Aim line for touch players: shows exactly where you're aiming.
    const al = B.MeshBuilder.CreateGround('aimLine', { width: 0.45, height: 18 }, scene);
    al.bakeTransformIntoVertices(B.Matrix.Translation(0, 0, 9.5));
    const am = new B.StandardMaterial('aimMat', scene);
    am.emissiveColor = B.Color3.White(); am.disableLighting = true; am.alpha = 0.4;
    al.material = am; al.isPickable = false; al.setEnabled(false);
    this.aimLine = al;
  }

  /** One puddle cell. `wet` (0..1) shrinks the puddle as it dries. */
  setPaintTexel(i, v, wet = 1) {
    const o = i * 4;
    const ch = v === 2 ? 1 : 0;                                        // team 1 in red, team 2 in green: the floor glows in team colours
    this.paintData[o + ch] = v ? Math.round(255 * (0.4 + 0.6 * wet)) : 0;
    this.paintData[o + 1 - ch] = 0;
    this.paintData[o + 2] = 0;
    this.paintData[o + 3] = v ? 255 : 0;
  }
  /** Puddles shrink over their last few seconds, then the server says they're gone. */
  stepDrying(now) {
    if (now - (this.dryPass || 0) < 250) return;
    this.dryPass = now;
    const P = this.world.paint, at = this.wetAt, life = PLAYER.dryTicks * (WEATHER[this.init.weather]?.dry || 1) / TICK_RATE * 1000, fade = 4000;
    let dirty = false;
    for (let i = 0; i < P.length; i++) {
      if (!P[i] || this.world.nest[i] || !at[i]) continue;
      const left = life - (now - at[i]);
      if (left > fade) continue;
      const o = i * 4 + (P[i] === 2 ? 1 : 0), r = Math.round(255 * (0.4 + 0.6 * Math.max(0, left / fade)));
      if (this.paintData[o] !== r) { this.paintData[o] = r; dirty = true; }
    }
    if (dirty) this.paintDirty = true;
  }

  // ------------------------------------------------------------------ effects resources
  buildProjectileTemplates() {
    const s = this.scene;
    this.projTemplates = {};
    const mk = (kind, buildFn) => {
      this.projTemplates[kind] = this.colors.map((c, t) => {
        const mesh = buildFn(t);
        mesh.isPickable = false;
        mesh.setEnabled(false);
        return mesh;
      });
    };
    // Wet paint: bright, glossy, with a hard white highlight so it catches the light.
    this.wetMats = this.fxColors.map((c, i) => {
      const m = new B.StandardMaterial('wet' + i, s), col = B.Color3.FromHexString(c);
      m.diffuseColor = col; m.emissiveColor = col.scale(0.42); m.specularColor = new B.Color3(1, 1, 1); m.specularPower = 140;
      return m;
    });
    // A gob of paint: a fat head with a tapering tail of droplets behind it (it flies toward +z).
    const gob = (t, head, len, n) => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1), d = head * (1 - f * 0.78);
        const m = B.MeshBuilder.CreateSphere('pj', { diameter: d, segments: i === 0 ? 10 : 6 }, s);
        m.position.z = -f * len; m.position.y = Math.sin(i * 2.1) * head * 0.08 * i; m.scaling.z = 1.5 - f * 0.4;
        parts.push(m);
      }
      const m = B.Mesh.MergeMeshes(parts, true, true); m.material = this.wetMats[t]; return m;
    };
    // Water-gun shots: a long, thin jet of paint. Fired fast, they join up into one stream.
    const jet = (t, r, len) => {
      const body = B.MeshBuilder.CreateCapsule('pj', { radius: r, height: len, tessellation: 8, subdivisions: 2 }, s);
      body.rotation.x = Math.PI / 2; body.position.z = -len / 2 + r * 2;
      const head = B.MeshBuilder.CreateSphere('pj', { diameter: r * 3.1, segments: 8 }, s);
      const m = B.Mesh.MergeMeshes([body, head], true, true); m.material = this.wetMats[t]; return m;
    };
    // Foam darts: a team-coloured foam body, a soft rubber tip and a little stripe. They fly toward +z.
    this.foamMats = this.fxColors.map((c, i) => {
      const m = new B.StandardMaterial('foam' + i, s), col = B.Color3.FromHexString(c);
      m.diffuseColor = col; m.emissiveColor = col.scale(0.35); m.specularColor = new B.Color3(0.05, 0.05, 0.05);
      return m;
    });
    const dart = (t, r, len, tip = '#ffd23f') => {
      const k = new Kit(s, null);
      k.cyl(this.fxColors[t], r * 2, r * 2, len, [0, 0, 0], [Math.PI / 2, 0, 0], 10);               // foam body
      k.sphere(tip, r * 2.25, [0, 0, len / 2], [1, 1, 0.8], 10);                                   // rubber tip
      k.cyl('#ffffff', r * 2.08, r * 2.08, len * 0.12, [0, 0, -len * 0.18], [Math.PI / 2, 0, 0], 10);   // stripe
      k.cyl('#1b1b22', r * 1.5, r * 1.5, len * 0.04, [0, 0, -len / 2], [Math.PI / 2, 0, 0], 8);      // hollow back
      return k.merge('dart', this.charMat);
    };
    this.dartTpl = t => dart(t, 0.2, 1.7);
    // A glowing streak behind each dart in flight (additive, team colour, tapering away behind it).
    this.streakTpl = this.fxColors.map((c, t) => {
      const m = B.MeshBuilder.CreateCylinder('streak', { diameterTop: 0, diameterBottom: 0.34, height: 3.4, tessellation: 6 }, s);
      m.rotation.x = -Math.PI / 2; m.position.z = -2.4; m.bakeCurrentTransformIntoVertices();
      const sm = new B.StandardMaterial('streakMat' + t, s); sm.emissiveColor = B.Color3.FromHexString(c); sm.disableLighting = true; sm.alpha = 0.55;
      sm.alphaMode = B.Engine.ALPHA_ADD; sm.backFaceCulling = false; m.material = sm;
      m.isPickable = false; m.setEnabled(false); return m;
    });
    mk('shot', t => dart(t, 0.2, 1.7));
    mk('stream', t => dart(t, 0.17, 1.4, '#ff5a8c'));
    // Bubble Blaster: a big, clear, team-tinted bubble.
    this.bubbleMats = this.fxColors.map((c, i) => {
      const m = new B.StandardMaterial('bubbleMat' + i, s), col = B.Color3.FromHexString(c);
      m.diffuseColor = col; m.emissiveColor = col.scale(0.55); m.specularColor = new B.Color3(1, 1, 1); m.specularPower = 220; m.alpha = 0.5; m.backFaceCulling = false;
      return m;
    });
    // Mega Puff: a big squishy foam ball with a stripe.
    mk('bubble', t => { const k = new Kit(s, null); k.sphere(this.fxColors[t], 1.9, [0, 0, 0], null, 14); k.torus('#ffffff', 1.9, 0.18, [0, 0, 0], [0.4, 0, 0.3], 18); return k.merge('puff', this.charMat); });
    // Longshot: one big heavy dart. Lobster: a finned foam rocket.
    mk('blob', t => dart(t, 0.32, 2.6, '#ff3d3d'));
    mk('lob', t => {
      const k = new Kit(s, null);
      k.cyl(this.fxColors[t], 0.84, 0.84, 1.8, [0, 0, 0], [Math.PI / 2, 0, 0], 10);
      k.sphere('#ffd23f', 0.95, [0, 0, 0.9], [1, 1, 1.1], 10);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box('#ffffff', 0.08, 0.7, 0.6, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, -0.7], [0, 0, a]); }
      return k.merge('rocket', this.charMat);
    });
    this.setupSplashFx();
    // Toy-soldier gear: army green plastic with a band of your team's colour.
    const ARMY = '#5f8a3c', ARMY2 = '#7fa04f', STEEL = '#c9cfe6', TYRE = '#2a2440';
    // Dart Frag: a grooved toy grenade with a lever and a pull ring.
    mk('balloon', t => {
      const k = new Kit(s, null);
      k.sphere(ARMY, 1.7, [0, 0.95, 0], [1, 1.2, 1], 10);
      for (const y of [0.6, 0.95, 1.3]) k.torus(ARMY2, 1.72 - Math.abs(y - 0.95) * 0.5, 0.1, [0, y, 0], null, 12);
      k.cyl(this.colors[t], 1.76, 1.76, 0.22, [0, 0.95, 0], null, 12);
      k.cyl(STEEL, 0.6, 0.7, 0.45, [0, 2.1, 0], null, 8);
      k.box(STEEL, 0.22, 1.1, 0.4, [0.5, 1.75, 0], [0, 0, 0.35]);
      k.torus('#ffd23f', 0.6, 0.09, [-0.5, 2.2, 0], [Math.PI / 2, 0, 0], 10);
      const m = k.merge('balloon', this.charMat); return m;
    });
    // RC Buggy: a radio-control car with a dart charge on its back and a whip aerial.
    mk('beetle', t => {
      const k = new Kit(s, null);
      k.box(ARMY, 1.3, 0.45, 2.0, [0, 0.5, 0]);
      k.box(ARMY2, 1.0, 0.4, 0.8, [0, 0.9, 0.3]);
      k.box(this.colors[t], 1.34, 0.14, 2.04, [0, 0.5, 0]);
      k.cyl(this.colors[t], 0.55, 0.55, 0.9, [0, 0.95, -0.55], [Math.PI / 2, 0, 0], 8);
      for (const sx of [-1, 1]) for (const sz of [-0.65, 0.65]) k.cyl(TYRE, 0.7, 0.7, 0.3, [sx * 0.75, 0.35, sz], [0, 0, Math.PI / 2], 8);
      k.cyl(STEEL, 0.04, 0.06, 1.6, [0.4, 1.6, -0.8], [0.25, 0, 0], 4);
      k.box(this.colors[t], 0.04, 0.3, 0.45, [0.4, 2.3, -1.15]);
      return k.merge('beetle', this.charMat);
    });
    mk('bowl', t => {
      const k = new Kit(s, null);
      k.sphere(this.colors[t], 3.4, [0, 1.7, 0], null, 14);
      for (const [x, y] of [[0.4, 2.6], [-0.3, 2.7], [0.05, 3.1]]) k.sphere('#111', 0.5, [x, y, 1.45], null, 6);
      return k.merge('bowl', this.charMat);
    });
    // Airstrike balloon: a big one, falling out of the sky.
    mk('drop', t => {
      const k = new Kit(s, null);
      k.sphere(this.colors[t], 3.2, [0, 1.6, 0], [1, 1.2, 1], 12);
      k.cyl(this.colors[t], 0.7, 0, 0.6, [0, -0.2, 0], null, 6);
      k.sphere('#ffffff', 0.8, [0.7, 2.6, 0.7], null, 6);
      return k.merge('drop', this.charMat);
    });
    mk('firework', t => {
      const k = new Kit(s, null);
      k.cyl(this.colors[t], 0.6, 0.6, 1.6, [0, 0, 0], null, 10);
      k.cyl('#ffd23f', 0, 0.7, 0.7, [0, 1.1, 0], null, 10);
      return k.merge('firework', this.charMat);
    });
    // Gadgets.
    this.gadgetTemplates = {
      // Trip Mine: a flat disc with a warning light and two feelers (it turns slowly, scanning).
      sprinkler: this.colors.map((c, t) => {
        const k = new Kit(s, null);
        k.cyl(ARMY, 2.0, 2.4, 0.45, [0, 0.22, 0], null, 12);
        k.cyl(ARMY2, 1.3, 1.6, 0.3, [0, 0.58, 0], null, 10);
        k.sphere(c, 0.8, [0, 0.8, 0], [1, 0.7, 1], 8);
        for (const sx of [-1, 1]) { k.cyl(STEEL, 0.05, 0.07, 1.5, [sx * 0.9, 1.2, 0], [0, 0, -sx * 0.5], 4); k.sphere('#ffd23f', 0.22, [sx * 1.26, 1.86, 0], null, 5); }
        const m = k.merge('sprinkler', this.charMat); m.setEnabled(false); return m;
      }),
      // Streak: a sprinkler turret that turns to face whoever it's spraying.
      turret: this.colors.map((c, t) => {
        const k = new Kit(s, null);
        k.cyl('#ffd23f', 2.6, 3.0, 0.5, [0, 0.25, 0], null, 16);
        k.cyl(c, 1.2, 1.5, 1.8, [0, 1.4, 0], null, 12);
        k.sphere(c, 1.7, [0, 2.5, 0], null, 10);
        k.cyl('#3d8bff', 0.5, 0.7, 2.0, [0, 2.6, 1.0], [Math.PI / 2, 0, 0], 10);
        k.cyl('#ffffff', 0.62, 0.62, 0.3, [0, 2.6, 2.0], [Math.PI / 2, 0, 0], 10);
        const m = k.merge('turret', this.charMat); m.setEnabled(false); return m;
      }),
      // Air Raid: a toy bomber circling overhead (the whole thing turns slowly), darts falling under it.
      storm: this.colors.map((c, t) => {
        const k = new Kit(s, null), R = 5.5, Y = 12.5;
        k.sphere(ARMY, 2.2, [R, Y, 0], [1, 1, 3.6], 10);                                   // fuselage, nose toward +z
        k.box(ARMY2, 9.5, 0.3, 2.2, [R, Y + 0.1, 0.8]);                                    // wings
        k.box(c, 1.6, 0.34, 2.24, [R - 3.6, Y + 0.1, 0.8]); k.box(c, 1.6, 0.34, 2.24, [R + 3.6, Y + 0.1, 0.8]);
        k.box(ARMY2, 3.6, 0.25, 1.1, [R, Y + 0.2, -3.3]); k.box(ARMY, 0.25, 1.6, 1.2, [R, Y + 0.9, -3.4]);   // tail
        k.sphere('#19e3d1', 1.3, [R, Y + 0.7, 1.9], [1, 0.8, 1.5], 8);                     // cockpit glass
        k.cyl(STEEL, 0.5, 0.2, 0.6, [R, Y, 4.2], [Math.PI / 2, 0, 0], 6); k.box('#ffd23f', 3.2, 0.3, 0.08, [R, Y, 4.5], [0, 0, 0.6]);   // propeller
        for (const sx of [-1, 1]) k.cyl(ARMY, 0.8, 0.8, 1.6, [R + sx * 2.2, Y - 0.35, 1.0], [Math.PI / 2, 0, 0], 8);   // engines
        for (let i = 0; i < 16; i++) { const x = Math.cos(i * 2.3) * 4, z = Math.sin(i * 1.7) * 4, y = 4.5 + (i % 4) * 1.6; k.cyl('#ff8a3d', 0.16, 0.16, 1.5, [x, y, z], null, 4); k.sphere(c, 0.34, [x, y - 0.85, z], null, 5); }
        const m = k.merge('storm', this.charMat); m.setEnabled(false); return m;
      }),
    };
  }

  makeParticles(color, team) {
    const cap = { low: 250, medium: 600, high: 1200, ultra: 2500 }[this.quality] || 600;
    const ps = new B.ParticleSystem('paint' + team, cap, this.scene);
    // Bits of foam, not droplets: little tumbling chips in the team colour, some white like dart tips.
    if (!this.chipTex) {
      const ct = new B.DynamicTexture('chipTex', { width: 32, height: 32 }, this.scene, true), g = ct.getContext();
      g.clearRect(0, 0, 32, 32); g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(4, 10, 24, 12, 5) : g.rect(4, 10, 24, 12); g.fill();
      ct.hasAlpha = true; ct.update(); this.chipTex = ct;
    }
    ps.particleTexture = this.chipTex;
    ps.minInitialRotation = 0; ps.maxInitialRotation = Math.PI * 2; ps.minAngularSpeed = -9; ps.maxAngularSpeed = 9;
    const c = B.Color3.FromHexString(color);
    ps.color1 = new B.Color4(c.r, c.g, c.b, 1);
    ps.color2 = new B.Color4(1, 0.97, 0.9, 1);
    ps.colorDead = new B.Color4(c.r, c.g, c.b, 0);
    ps.minSize = 0.3; ps.maxSize = 0.9;
    ps.minLifeTime = 0.25; ps.maxLifeTime = 0.6;
    ps.gravity = new B.Vector3(0, -30, 0);
    ps.minEmitPower = 6; ps.maxEmitPower = 14;
    ps.direction1 = new B.Vector3(-1, 1.5, -1); ps.direction2 = new B.Vector3(1, 3, 1);
    ps.emitRate = 0;
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitter = new B.Vector3(0, 0, 0);
    ps.start();
    return ps;
  }

  /** Soft white puffs (landing dust, muzzle puffs): cheap, short-lived, capped per quality. */
  makePuff(name, color, life) {
    const cap = { low: 40, medium: 90, high: 160, ultra: 240 }[this.quality] || 90;
    const ps = new B.ParticleSystem(name, cap, this.scene);
    ps.particleTexture = blobTexture(this.scene, name + 'Tex', color, 'rgba(255,255,255,0)', 64);
    ps.color1 = new B.Color4(1, 1, 1, 0.7); ps.color2 = new B.Color4(1, 0.97, 0.92, 0.55); ps.colorDead = new B.Color4(1, 1, 1, 0);
    ps.minSize = 0.5; ps.maxSize = 1.1; ps.minLifeTime = life * 0.6; ps.maxLifeTime = life;
    ps.addSizeGradient(0, 0.6); ps.addSizeGradient(1, 1.6);
    ps.gravity = new B.Vector3(0, 1.5, 0); ps.emitRate = 0;
    ps.minEmitPower = 1; ps.maxEmitPower = 3;
    ps.direction1 = new B.Vector3(-1, 0.1, -1); ps.direction2 = new B.Vector3(1, 0.5, 1);
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitter = new B.Vector3(0, -50, 0);
    ps.start();
    return ps;
  }
  /** Puff at a 3D point; dir (optional) pushes it the way the shot went. */
  puff(ps, pos, count, dir = null) {
    if (!ps) return;
    ps.emitter = pos.clone();
    if (dir) { ps.direction1 = dir.scale(2).add(new B.Vector3(-0.6, -0.3, -0.6)); ps.direction2 = dir.scale(4).add(new B.Vector3(0.6, 0.6, 0.6)); }
    else { ps.direction1 = new B.Vector3(-1, 0.1, -1); ps.direction2 = new B.Vector3(1, 0.5, 1); }
    ps.manualEmitCount = Math.max(1, Math.round(count * (this.quality === 'low' ? 0.5 : 1)));
  }

  burst(team, x, y, count, height = 1, power = 1) {
    const ps = this.particles[team];
    if (!ps) return;
    const scale = this.quality === 'low' ? 0.4 : this.quality === 'medium' ? 0.7 : 1;
    ps.emitter = new B.Vector3(toX(x), height, toZ(y));
    ps.minEmitPower = 6 * power; ps.maxEmitPower = 14 * power;
    ps.manualEmitCount = Math.round(count * scale);
  }

  // ------------------------------------------------------------------ paint effects
  setupSplashFx() {
    const s = this.scene;
    // Splash rings: flat discs that pop outward and fade where paint lands.
    this.rings = []; this.ringN = 0;
    this.ringMats = this.fxColors.map((c, i) => { const m = new B.StandardMaterial('ring' + i, s); m.emissiveColor = B.Color3.FromHexString(c); m.disableLighting = true; m.alpha = 0.8; m.backFaceCulling = false; return m; });
    const n = this.quality === 'low' ? 8 : 20;
    for (let i = 0; i < n; i++) {
      const m = B.MeshBuilder.CreateTorus('splashRing' + i, { diameter: 2, thickness: 0.34, tessellation: 20 }, s);
      m.scaling.y = 0.25; m.isPickable = false; m.setEnabled(false); m.visibility = 0;
      this.rings.push({ m, t: 1, size: 1 });
    }
    // Wakes: a separate small pool of thin rings, so swimming never steals the splash rings.
    this.wakes = []; this.wakeN = 0;
    for (let i = 0; i < (this.quality === 'low' ? 0 : 24); i++) {
      const m = B.MeshBuilder.CreateTorus('wake' + i, { diameter: 2, thickness: 0.16, tessellation: 18 }, s);
      m.scaling.y = 0.2; m.isPickable = false; m.setEnabled(false); m.visibility = 0;
      this.wakes.push({ m, t: 1 });
    }
    // Footprints: a pool of little shoe-print decals.
    {
      const ft = new B.DynamicTexture('printTex', { width: 64, height: 128 }, s, true), f = ft.getContext();
      f.clearRect(0, 0, 64, 128); f.fillStyle = '#fff';
      f.beginPath(); f.ellipse(32, 44, 22, 40, 0, 0, 7); f.fill();                 // sole
      f.beginPath(); f.ellipse(32, 106, 17, 18, 0, 0, 7); f.fill();                // heel
      f.globalCompositeOperation = 'destination-out'; for (let y = 16; y < 80; y += 14) f.fillRect(8, y, 48, 4);   // tread
      ft.update(); ft.hasAlpha = true;
      const pm = new B.StandardMaterial('printMat', s);
      pm.diffuseColor = new B.Color3(0.05, 0.05, 0.1); pm.specularColor = B.Color3.Black(); pm.opacityTexture = ft; pm.disableLighting = true; pm.emissiveColor = new B.Color3(0.05, 0.05, 0.1); pm.zOffset = -2;
      const n = this.quality === 'low' ? 30 : 110;
      this.prints = []; this.printN = 0;
      for (let i = 0; i < n; i++) {
        const m = B.MeshBuilder.CreateGround('print' + i, { width: 0.85, height: 1.5 }, s);
        m.material = pm; m.isPickable = false; m.setEnabled(false);
        this.prints.push({ m, life: 0 });
      }
    }
    // Bubbles: clear little spheres with a bright rim and a highlight, drifting up and popping.
    const bt = new B.DynamicTexture('bubbleTex', { width: 64, height: 64 }, s, true), c = bt.getContext();
    c.clearRect(0, 0, 64, 64);
    const gr = c.createRadialGradient(32, 32, 14, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(32, 32, 30, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2.5; c.beginPath(); c.arc(32, 32, 26, 0, 7); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.ellipse(22, 20, 7, 4, -0.7, 0, 7); c.fill();
    c.beginPath(); c.arc(42, 44, 2.5, 0, 7); c.fill();
    bt.update(); bt.hasAlpha = true;
    const cap = { low: 40, medium: 120, high: 260, ultra: 400 }[this.quality] || 120;
    const bp = new B.ParticleSystem('bubbles', cap, s);
    bp.particleTexture = bt; bp.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    bp.color1 = new B.Color4(1, 1, 1, 0.95); bp.color2 = new B.Color4(1, 1, 1, 0.7); bp.colorDead = new B.Color4(1, 1, 1, 0);
    bp.minSize = 0.22; bp.maxSize = 0.7; bp.minLifeTime = 0.6; bp.maxLifeTime = 1.4;
    bp.gravity = new B.Vector3(0, 2.4, 0); bp.minEmitPower = 0.6; bp.maxEmitPower = 2.6;
    bp.direction1 = new B.Vector3(-1, 0.6, -1); bp.direction2 = new B.Vector3(1, 2, 1);
    bp.minEmitBox = new B.Vector3(-0.8, 0, -0.8); bp.maxEmitBox = new B.Vector3(0.8, 0.3, 0.8);
    bp.emitRate = 0; bp.emitter = new B.Vector3(0, 0, 0); bp.start();
    this.bubblePs = bp;
    // Glints: quick four-point sparkles, like sun catching wet paint.
    const gt = new B.DynamicTexture('glintTex', { width: 64, height: 64 }, s, true), g2 = gt.getContext();
    g2.clearRect(0, 0, 64, 64); g2.fillStyle = '#fff';
    g2.beginPath(); g2.moveTo(32, 2); g2.quadraticCurveTo(34, 30, 62, 32); g2.quadraticCurveTo(34, 34, 32, 62); g2.quadraticCurveTo(30, 34, 2, 32); g2.quadraticCurveTo(30, 30, 32, 2); g2.fill();
    gt.update(); gt.hasAlpha = true;
    const gp = new B.ParticleSystem('glints', Math.round(cap * 0.6), s);
    gp.particleTexture = gt; gp.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;   // (additive blending blacked out the whole frame through the bloom pass)
    gp.color1 = new B.Color4(1, 1, 1, 1); gp.color2 = new B.Color4(1, 1, 0.85, 1); gp.colorDead = new B.Color4(1, 1, 1, 0);
    gp.minSize = 0.5; gp.maxSize = 1.4; gp.minLifeTime = 0.12; gp.maxLifeTime = 0.3;
    gp.gravity = new B.Vector3(0, 0, 0); gp.minEmitPower = 0; gp.maxEmitPower = 0.4;
    gp.direction1 = new B.Vector3(-0.2, 0.2, -0.2); gp.direction2 = new B.Vector3(0.2, 0.6, 0.2);
    gp.emitRate = 0; gp.emitter = new B.Vector3(0, 0, 0); gp.start();
    this.glintPs = gp;
    this.disposers.push(() => { bp.dispose(); gp.dispose(); });
  }
  /** Leave one footprint at a world-pixel position. side: +1 right foot, -1 left. */
  footprint(x, y, surf, ang, side) {
    const pr = this.prints[this.printN++ % this.prints.length];
    const ox = -Math.sin(ang) * 3.2 * side, oy = Math.cos(ang) * 3.2 * side;
    pr.m.position.set(toX(x + ox), surf + 0.075, toZ(y + oy));
    pr.m.rotation.y = Math.atan2(Math.cos(ang), -Math.sin(ang));
    pr.life = 1; pr.m.setEnabled(true);
  }
  /** Pulsing landing ring for 1.2 seconds (everyone sees it: fair warning). */
  landingRing(team, x, y) {
    const s = this.scene;
    const m = B.MeshBuilder.CreateTorus('landRing', { diameter: 4.2, thickness: 0.3, tessellation: 28 }, s);
    m.material = this.ringMats[team]; m.isPickable = false; m.scaling.y = 0.25;
    const ci = cellIndex(this.world, x, y), surf = ci < 0 ? 0 : Math.min(groundAt(this.world, ci), 20);
    m.position.set(toX(x), surf + 0.12, toZ(y));
    const t0 = performance.now();
    const obs = s.onBeforeRenderObservable.add(() => {
      const t = (performance.now() - t0) / 1200;
      if (t >= 1) { s.onBeforeRenderObservable.remove(obs); m.dispose(); return; }
      const k = 1 + Math.sin(t * Math.PI * 6) * 0.12; m.scaling.set(k * (1.2 - t * 0.4), 0.25, k * (1.2 - t * 0.4)); m.visibility = 0.9 - t * 0.5;
    });
  }
  /** One wake ring at a world-pixel position. */
  wake(team, x, y, surf) {
    const r = this.wakes?.[this.wakeN++ % (this.wakes.length || 1)]; if (!r) return;
    r.t = 0; r.m.material = this.ringMats[team]; r.m.position.set(toX(x), surf + 0.09, toZ(y)); r.m.setEnabled(true);
  }
  /** Sun glint at a 3D point. */
  glint(x, y, z) { const g = this.glintPs; if (!g) return; g.emitter = new B.Vector3(x, y, z); g.manualEmitCount = 1; }
  /** Paint landing: droplets fly up, a ring pops outward, bubbles drift off. x,y in world pixels; h = height. */
  splash(team, x, y, h = 1.2, size = 1, bubbles = false) {
    const ci = cellIndex(this.world, x, y), ground = ci < 0 ? 0 : Math.min(standAt(this.world, ci, h), 20);
    const top = Math.abs(h - ground) < 2.2 ? ground : h;                   // on the floor/top of something, or against a wall
    this.burst(team, x, y, Math.round(5 * size), top + 0.3, 0.55 * size);
    this.spentDart(team, x, y, ground);
    if (top === h && h > ground + 0.3) this.wobbleProp(toX(x), toZ(y));                  // hit the side of something: it flinches
    bubbles = false;
    const r = size < 1.2 && (this.ringSkip = !this.ringSkip) ? null : this.rings?.[this.ringN++ % this.rings.length];   // rapid fire: a ring for every other shot
    if (r) { r.t = 0; r.size = size; r.m.material = this.ringMats[team]; r.m.position.set(toX(x), top + 0.12, toZ(y)); r.m.setEnabled(true); }
    const bp = this.bubblePs;
    if (bp && bubbles && this.quality !== 'low') { bp.emitter = new B.Vector3(toX(x), top + 0.2, toZ(y)); bp.manualEmitCount = (bp.manualEmitCount > 0 ? bp.manualEmitCount : 0) + Math.round(3 + size * 3); }
  }
  /** A dart thumps into a crate or barrel: the prop gives a quick rubbery wobble. Big structures stay put. */
  wobbleProp(wx, wz) {
    if (this.quality === 'low') return;
    const list = this.arena?.propMeshes; if (!list) return;
    const pm = list.find(p => p.w <= 6 && p.d <= 6 && wx > p.min.x - 0.7 && wx < p.max.x + 0.7 && wz > p.min.z - 0.7 && wz < p.max.z + 0.7);
    if (!pm || pm.wobT0) { if (pm) pm.wobT0 = performance.now(); return; }
    pm.wobT0 = performance.now();
    const s = this.scene, n = pm.node;
    const obs = s.onBeforeRenderObservable.add(() => {
      const t = (performance.now() - pm.wobT0) / 1000, a = Math.max(0, 1 - t / 0.35), w = Math.sin(t * 46) * 0.045 * a;
      n.scaling.set(1 + w, 1 - w * 1.2, 1 + w);
      if (a <= 0) { n.scaling.setAll(1); pm.wobT0 = 0; s.onBeforeRenderObservable.remove(obs); }
    });
  }
  /** A foam dart that hit someone stays stuck on them (suction cup first) until they're tagged out. */
  stickDart(shooterId, victimId) {
    const view = this.puppets?.get(victimId), sv = this.puppets?.get(shooterId), team = this.infos.get(shooterId)?.team;
    if (!view || team === undefined || !this.dartTpl) return;
    this.stuckTpl ||= this.colors.map((c, t) => { const m = this.dartTpl(t); m.isPickable = false; m.setEnabled(false); return m; });
    const max = this.quality === 'low' ? 3 : 7;
    view.stuck ||= [];
    if (view.stuck.length >= max) view.stuck.shift().dispose();
    // Direction the dart came from, in the victim's own (rotating) frame.
    const root = view.p.root;
    let wa = Math.random() * Math.PI * 2;
    if (sv && sv.lx !== undefined && view.lx !== undefined) wa = Math.atan2(toX(view.lx) - toX(sv.lx), toZ(view.ly) - toZ(sv.ly));
    const la = wa - root.rotation.y + (Math.random() - 0.5) * 0.9, s = root.scaling.x || 1;
    const d = this.stuckTpl[team].clone('stuck'); d.setEnabled(true); d.isPickable = false;   // a clone: instances parented to a skinned kid draw in the wrong place
    d.parent = root;
    const h = 2.2 + Math.random() * 1.5, r = 1.25;
    d.position.set(-Math.sin(la) * r / s, h / s, -Math.cos(la) * r / s);
    d.rotation.set((Math.random() - 0.5) * 0.5, la, (Math.random() - 0.5) * 0.6);
    d.scaling.setAll(0.62 / s);
    view.stuck.push(d);
  }
  /** Tagged out: a referee whistle, a toy box that pops up and snaps shut, and a "TIME OUT!" sign. */
  timeOut(x, y, team) {
    const s = this.scene;
    if (!this.toBoxTpl) {
      const k = new Kit(s, null);
      k.box('#ff2e88', 2.2, 1.6, 2.2, [0, 0.8, 0]); k.box('#ffd23f', 2.3, 0.22, 2.3, [0, 1.62, 0]);
      k.box('#19e3d1', 0.5, 1.62, 2.24, [0, 0.8, 0]); k.box('#19e3d1', 2.24, 1.62, 0.5, [0, 0.8, 0]);
      this.toBoxTpl = k.merge('toybox', this.charMat); this.toBoxTpl.isPickable = false; this.toBoxTpl.setEnabled(false);
      const tex = new B.DynamicTexture('toTex', { width: 512, height: 160 }, s, true), g = tex.getContext();
      g.font = 'bold 92px "Lilita One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 16; g.strokeStyle = '#1d0b38'; g.strokeText('TIME OUT!', 256, 84);
      g.fillStyle = '#ffd23f'; g.fillText('TIME OUT!', 256, 84); tex.hasAlpha = true; tex.update();
      const pm = new B.StandardMaterial('toMat', s); pm.diffuseTexture = tex; pm.emissiveColor = B.Color3.White(); pm.disableLighting = true; pm.useAlphaFromDiffuseTexture = true; pm.backFaceCulling = false;
      this.toSignTpl = B.MeshBuilder.CreatePlane('toSign', { width: 6, height: 1.9 }, s); this.toSignTpl.material = pm;
      this.toSignTpl.billboardMode = B.Mesh.BILLBOARDMODE_ALL; this.toSignTpl.isPickable = false; this.toSignTpl.setEnabled(false);
    }
    const ci = cellIndex(this.world, x, y), ground = ci < 0 ? 0 : Math.min(standAt(this.world, ci, 1.2), 20);
    const box = this.toBoxTpl.createInstance('tob'), sign = this.toSignTpl.clone('tos');
    box.position.set(toX(x), ground, toZ(y)); sign.position.set(toX(x), ground + 5.2, toZ(y));
    sign.setEnabled(true); box.setEnabled(true);
    const t0 = performance.now();
    const obs = s.onBeforeRenderObservable.add(() => {
      const t = (performance.now() - t0) / 1000;
      const pop = t < 0.25 ? t / 0.25 * 1.15 : t < 0.4 ? 1.15 - (t - 0.25) / 0.15 * 0.15 : t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.3) : 1;
      box.scaling.set(pop, pop * (1 + Math.sin(t * 18) * 0.05 * (t < 0.6 ? 1 : 0)), pop); box.rotation.y = t * 1.5;
      sign.scaling.setAll(Math.min(1, t / 0.18) * (t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.3) : 1)); sign.position.y = ground + 5.2 + t * 0.6;
      if (t > 1.85) { s.onBeforeRenderObservable.remove(obs); box.dispose(); sign.dispose(); }
    });
    // A pop of confetti foam in every team's colour: festive, small, and gone in a moment.
    const n = this.quality === 'low' ? 3 : 7;
    for (let t = 0; t < this.particles.length; t++) this.burst(t, x, y, n, ground + 2.4, 1.15);
  }
  /** A spent foam dart lying where it landed; it fades out after a few seconds. */
  spentDart(team, x, y, ground) {
    if (!this.dartTpl || this.quality === 'low' && Math.random() < 0.5) return;
    this.spent ||= [];
    const max = { low: 30, medium: 70, high: 120, ultra: 180 }[this.quality] || 70;
    this.spentTpl ||= this.colors.map((c, t) => { const m = this.dartTpl(t); m.isPickable = false; m.setEnabled(false); return m; });
    let d = this.spent.length < max ? null : this.spent.shift();
    if (d && d.team !== team) { d.m.dispose(); d = null; }
    if (!d) d = { m: this.spentTpl[team].createInstance('spent'), team };
    d.m.setEnabled(true); d.m.isPickable = false;
    d.m.position.set(toX(x + (Math.random() - 0.5) * 6), ground + 0.2, toZ(y + (Math.random() - 0.5) * 6));
    d.m.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.3);
    d.m.scaling.setAll(0.85); d.born = performance.now();
    this.spent.push(d);
  }
  stepSplashFx() {
    const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
    if (this.spent?.length) { const now = performance.now(); for (const d of this.spent) { const age = (now - d.born) / 1000; if (age > 6) d.m.setEnabled(false); else if (age > 5) d.m.scaling.setAll(0.85 * (6 - age)); } }
    for (const pr of this.prints || []) {
      if (pr.life <= 0) continue;
      pr.life -= dt / 5;                                                   // prints last about five seconds
      if (pr.life <= 0) pr.m.setEnabled(false); else pr.m.visibility = Math.min(0.42, pr.life * 0.8);
    }
    for (const r of this.wakes || []) {
      if (r.t >= 1) continue;
      r.t = Math.min(1, r.t + dt / 0.55);
      const e = 1 - (1 - r.t) * (1 - r.t), sc = 0.45 + e * 1.3;
      r.m.scaling.set(sc, 0.2, sc); r.m.visibility = 0.55 * (1 - r.t);
      if (r.t >= 1) r.m.setEnabled(false);
    }
    for (const r of this.rings || []) {
      if (r.t >= 1) continue;
      r.t = Math.min(1, r.t + dt / 0.38);
      const e = 1 - (1 - r.t) * (1 - r.t), sc = (0.4 + e * 2.6) * r.size;
      r.m.scaling.set(sc, 0.25 * (1 - e * 0.7), sc); r.m.visibility = 0.85 * (1 - r.t);
      if (r.t >= 1) r.m.setEnabled(false);
    }
  }

  // ------------------------------------------------------------------ team landmarks
  /** Each base gets its team's color: a glowing ring round the nest and two tall waving flags behind it. */
  setupLandmarks() {
    const s = this.scene, flags = [];
    (this.init.nests || []).forEach((n, t) => {
      const col = B.Color3.FromHexString(this.colors[t]);
      const gm = new B.StandardMaterial('baseGlow' + t, s); gm.emissiveColor = col; gm.disableLighting = true; gm.alpha = 0.75;
      const ring = B.MeshBuilder.CreateTorus('baseRing' + t, { diameter: (NEST_RADIUS + 0.6) * 2, thickness: 0.32, tessellation: 40 }, s);
      ring.material = gm; ring.scaling.y = 0.25; ring.position.set(n.x + 0.5, 0.08, -(n.y + 0.5)); ring.isPickable = false;
      // 80s pop pennant: team colour with a swallowtail cut, a checker strip at the pole, a white zigzag
      // stripe and a star, all outlined in ink. Hung from its edge on a white pole with a glowing cap.
      const ft = new B.DynamicTexture('baseFlagTex' + t, { width: 256, height: 160 }, s, true), c = ft.getContext();
      const INK = '#14062b', shape = () => { c.beginPath(); c.moveTo(3, 3); c.lineTo(253, 3); c.lineTo(196, 80); c.lineTo(253, 157); c.lineTo(3, 157); c.closePath(); };
      c.clearRect(0, 0, 256, 160);
      c.save(); shape(); c.clip();
      c.fillStyle = this.colors[t]; c.fillRect(0, 0, 256, 160);
      for (let y = 0; y < 160; y += 20) for (let x = 0; x < 40; x += 20) { c.fillStyle = ((x + y) / 20) % 2 ? INK : '#fff'; c.fillRect(x, y, 20, 20); }
      c.lineCap = c.lineJoin = 'round';
      const zig = () => { c.beginPath(); c.moveTo(40, 118); for (let k = 1; k <= 9; k++) c.lineTo(40 + k * 24, k % 2 ? 104 : 132); };
      zig(); c.strokeStyle = INK; c.lineWidth = 16; c.stroke(); zig(); c.strokeStyle = '#fff'; c.lineWidth = 8; c.stroke();
      c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 15 : 34, an = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(110 + Math.cos(an) * r, 56 + Math.sin(an) * r); } c.closePath();
      c.fillStyle = '#fff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 6; c.stroke();
      c.restore();
      shape(); c.strokeStyle = INK; c.lineWidth = 7; c.stroke();
      ft.hasAlpha = true; ft.update();
      const fm = new B.StandardMaterial('baseFlag' + t, s);
      fm.diffuseTexture = ft; fm.emissiveTexture = ft; fm.emissiveColor = new B.Color3(0.55, 0.55, 0.55); fm.useAlphaFromDiffuseTexture = true;
      fm.backFaceCulling = false; fm.specularColor = new B.Color3(0.3, 0.3, 0.3); fm.specularPower = 48;
      const pm = new B.StandardMaterial('basePole' + t, s); pm.diffuseColor = new B.Color3(0.95, 0.95, 1); pm.specularColor = new B.Color3(0.8, 0.8, 0.8); pm.specularPower = 96;
      const bx = t === 0 ? 1.2 : this.w - 1.2;
      for (const dy of [-9, 9]) {
        const z = -(n.y + 0.5 + dy);
        const pole = B.MeshBuilder.CreateCylinder('basePoleM', { diameter: 0.35, height: 12, tessellation: 10 }, s);
        pole.material = pm; pole.position.set(bx, 6, z); pole.isPickable = false;
        const cap = B.MeshBuilder.CreateSphere('basePoleCap', { diameter: 0.85, segments: 10 }, s);
        cap.material = gm; cap.position.set(bx, 12.2, z); cap.isPickable = false;
        // The cloth: a strip of quads hinged at the pole, streaming away from the middle of the base.
        const hinge = new B.TransformNode('baseFlagHinge', s); hinge.position.set(bx, 10.3, z); hinge.rotation.y = dy < 0 ? -Math.PI / 2 : Math.PI / 2;
        const flag = B.MeshBuilder.CreateGround('baseFlagM', { width: 4.2, height: 2.6, subdivisionsX: 12, subdivisionsY: 1, updatable: true }, s);
        flag.parent = hinge; flag.position.x = 2.1; flag.rotation.x = -Math.PI / 2; flag.material = fm; flag.isPickable = false;
        flags.push({ flag, hinge, ph: dy + t * 3, base: flag.getVerticesData(B.VertexBuffer.PositionKind).slice() });
      }
    });
    let tm = 0;
    const obs = s.onBeforeRenderObservable.add(() => {
      tm += s.getEngine().getDeltaTime() / 1000;
      for (const f of flags) {
        // A ripple that runs out from the pole and grows toward the free end, plus a slow sway on the hinge.
        const P = f.flag.getVerticesData(B.VertexBuffer.PositionKind);
        for (let i = 0; i < P.length; i += 3) { const x = f.base[i] + 2.1; P[i + 1] = Math.sin(tm * 4.2 + f.ph - x * 1.5) * 0.22 * (x / 4.2); }
        f.flag.updateVerticesData(B.VertexBuffer.PositionKind, P);
        f.hinge.rotation.x = Math.sin(tm * 1.3 + f.ph) * 0.04;
      }
    });
    this.disposers.push(() => s.onBeforeRenderObservable.remove(obs));
  }

  // ------------------------------------------------------------------ interactive things
  setupInteractives() {
    const s = this.scene, list = this.interactives || [];
    this.padViews = new Map(); this.objViews = new Map(); this.zoneMats = [];
    if (!list.length) return;
    const glow = (hex, a = 1) => { const m = new B.StandardMaterial('glow' + hex, s); m.emissiveColor = B.Color3.FromHexString(hex); m.disableLighting = true; m.alpha = a; return m; };
    const metal = new B.StandardMaterial('padMetal', s); metal.diffuseColor = new B.Color3(0.2, 0.22, 0.28); metal.specularColor = new B.Color3(0.4, 0.4, 0.45);
    const gold = glow('#ffd23f'), cream = glow('#fff3c4', 0.9);
    // Floor zones (speed strips): a scrolling texture on a flat strip, seen through with paint under it.
    const zoneTex = (kind) => {
      const t = new B.DynamicTexture('zone' + kind, { width: 128, height: 64 }, s, true), c = t.getContext();
      c.clearRect(0, 0, 128, 64);
      if (kind === 'strip') { c.fillStyle = '#ffffff'; for (const ox of [0, 64]) { c.beginPath(); c.moveTo(ox + 10, 8); c.lineTo(ox + 40, 32); c.lineTo(ox + 10, 56); c.lineTo(ox + 26, 56); c.lineTo(ox + 56, 32); c.lineTo(ox + 26, 8); c.closePath(); c.fill(); } }
      else { c.fillStyle = 'rgba(20,24,34,0.85)'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#ffb703'; for (let x = 0; x < 128; x += 32) c.fillRect(x, 0, 12, 64); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(0, 4, 128, 4); c.fillRect(0, 56, 128, 4); }
      t.update(); t.hasAlpha = true; t.wrapU = B.Texture.WRAP_ADDRESSMODE;
      return t;
    };
    const strips = list.filter(it => it.t === 'strip');
    for (const kind of ['strip']) {
      const zs = strips.filter(z => z.t === kind); if (!zs.length) continue;
      const tex = zoneTex(kind), m = new B.StandardMaterial('zoneMat' + kind, s);
      m.diffuseTexture = tex; m.emissiveTexture = tex; m.opacityTexture = tex; m.disableLighting = true; m.alpha = kind === 'strip' ? 0.55 : 0.9; m.zOffset = -2;
      if (kind === 'strip') m.emissiveColor = new B.Color3(0.6, 0.95, 1);
      for (const z of zs) {
        const along = z.w >= z.h, len = along ? z.w : z.h, wid = along ? z.h : z.w;
        const pl = B.MeshBuilder.CreateGround('zone', { width: len, height: wid }, s);
        pl.material = m; pl.isPickable = false;
        pl.position.set(z.x + z.w / 2, 0.05, -(z.y + z.h / 2));
        // Texture runs along the strip; flip it for strips that run the other way.
        pl.rotation.y = (along ? 0 : -Math.PI / 2) + (z.dir === 'w' || z.dir === 'n' ? Math.PI : 0);
        const uv = pl.getVerticesData(B.VertexBuffer.UVKind); for (let i = 0; i < uv.length; i += 2) uv[i] *= len / 4; pl.setVerticesData(B.VertexBuffer.UVKind, uv);
        pl.freezeWorldMatrix();
      }
      this.zoneMats.push({ tex, speed: kind === 'strip' ? -1.4 : -(1.15 * 30 / CELL) / 4 });
    }
    for (const it of list) {
      const x = toX(it.x * CELL), z = toZ(it.y * CELL);
      if (it.t === 'pad') {
        const base = B.MeshBuilder.CreateCylinder('padBase', { diameter: it.r * 2.1, height: 0.32, tessellation: 8 }, s);
        base.material = metal; base.position.set(x, 0.16, z);
        const top = B.MeshBuilder.CreateCylinder('padTop', { diameter: it.r * 1.5, height: 0.06, tessellation: 8 }, s);
        top.material = cream; top.position.set(x, 0.34, z);
        const ring = B.MeshBuilder.CreateTorus('padRing', { diameter: it.r * 1.85, thickness: 0.22, tessellation: 24 }, s);
        ring.material = gold; ring.position.set(x, 0.36, z);
        for (const m of [base, top, ring]) m.isPickable = false;
        this.padViews.set(it.id, { ring, top, kick: 0, phase: it.id });
      } else if (it.t === 'barrel' || it.t === 'totem') {
        const node = new B.TransformNode('obj' + it.id, s); node.position.set(x, it.t === 'totem' ? 2.6 : 2.2, z);
        const k = new Kit(s, node);
        let head = null;
        if (it.t === 'barrel') {
          k.cyl('#eef0f6', 3.0, 3.0, 3.2, [0, 1.6, 0], null, 18);
          for (const y of [0.4, 2.8]) k.cyl('#9aa3b4', 3.12, 3.12, 0.28, [0, y, 0], null, 18);
          k.cyl('#ffd23f', 3.08, 3.08, 0.7, [0, 1.6, 0], null, 18);
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.box('#1d2433', 0.4, 0.72, 0.1, [Math.cos(a) * 1.54, 1.6, Math.sin(a) * 1.54], [0, -a + Math.PI / 2, 0.5]); }
          k.cyl('#c9ced8', 2.2, 2.2, 0.2, [0, 3.3, 0], null, 18);
        } else {
          k.cyl('#9aa3b4', 0.5, 0.6, 3.4, [0, 1.7, 0], null, 10);
          k.sphere('#eef0f6', 1.3, [0, 3.6, 0], null, 12);
        }
        const mesh = k.merge('objMesh' + it.id, this.charMat);
        if (it.t === 'totem') {             // sprinkler head: spins and turns your team's color when captured
          head = new B.TransformNode('totemHead', s); head.parent = node; head.position.y = 3.6;
          const hk = new Kit(s, head);
          for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; hk.box('#eef0f6', 2.6, 0.26, 0.5, [Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4], [0, -a, 0]); hk.sphere('#eef0f6', 0.62, [Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7], null, 8); }
          head.mesh = hk.merge('totemArms', null);
          head.mat = new B.StandardMaterial('totemMat', s); head.mat.diffuseColor = new B.Color3(0.92, 0.93, 0.96); head.mesh.material = head.mat; head.mesh.useVertexColors = false;
        }
        // While a barrel is away: a faint hologram of it.
        const ghost = B.MeshBuilder.CreateCylinder('ghost', { diameter: 3.0, height: 3.2, tessellation: 18 }, s);
        ghost.material = glow('#bfeaff', 0.18); ghost.position.set(x, 3.8, z); ghost.setEnabled(false); ghost.isPickable = false;
        if (mesh) mesh.isPickable = false;
        this.objViews.set(it.id, { node, mesh, head, ghost, t: it.t, wob: 0, pop: 0, team: -1, x: it.x * CELL, y: it.y * CELL });
      }
    }
    let t = 0;
    const obs = s.onBeforeRenderObservable.add(() => {
      const dt = Math.min(0.05, s.getEngine().getDeltaTime() / 1000); t += dt;
      for (const z of this.zoneMats) z.tex.uOffset = (z.tex.uOffset + z.speed * dt) % 1;
      for (const v of this.padViews.values()) {
        v.kick = Math.max(0, v.kick - dt * 2.5);
        const k = 1 + Math.sin(t * 3 + v.phase) * 0.05 + v.kick * 0.5;
        v.ring.scaling.set(k, 1, k); v.ring.position.y = 0.36 + v.kick * 1.4; v.top.scaling.y = 1 + v.kick * 3;
      }
      for (const o of this.objViews.values()) {
        o.wob = Math.max(0, o.wob - dt * 4); o.pop = Math.max(0, o.pop - dt * 3);
        const sq = 1 + Math.sin(t * 40) * 0.06 * o.wob - o.pop * 0.3;
        o.node.scaling.set(1 + (1 - sq) * 0.5, sq, 1 + (1 - sq) * 0.5);
        if (o.ghost.isEnabled()) o.ghost.visibility = 0.5 + Math.sin(t * 4) * 0.3;
        if (o.head) {
          o.head.rotation.y += dt * (o.team >= 0 ? 7 : 0.4);
          if (o.team >= 0 && Math.random() < 0.7) { const a = Math.random() * Math.PI * 2, d = (0.25 + Math.random() * 0.75) * 10 * CELL; this.burst(o.team, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 2, 7, 0.4); }
        }
      }
    });
    this.disposers.push(() => s.onBeforeRenderObservable.remove(obs));
  }
  /** Barrel / totem state from the server: [id, hp %, respawn s, captured-by team, captured s]. */
  updateObjects(ob) {
    for (const [id, hp, , capTeam] of ob) {
      const o = this.objViews?.get(id); if (!o) continue;
      if (o.t === 'barrel') { const up = hp > 0; if (o.node.isEnabled() !== up) { o.node.setEnabled(up); o.ghost.setEnabled(!up); } }
      else if (o.team !== capTeam) {
        o.team = capTeam;
        o.head.mat.diffuseColor = capTeam >= 0 ? B.Color3.FromHexString(this.colors[capTeam]) : new B.Color3(0.92, 0.93, 0.96);
        o.head.mat.emissiveColor = capTeam >= 0 ? B.Color3.FromHexString(this.colors[capTeam]).scale(0.45) : B.Color3.Black();
      }
    }
  }

  // ------------------------------------------------------------------ career (Splat City)
  setupCans() {
    const s = this.scene;
    this.cans = new Map();
    const k = new Kit(s, null);
    k.cyl('#ffd23f', 1.5, 1.5, 2.0, [0, 0, 0], null, 14); k.cyl('#fff3a0', 1.6, 1.6, 0.2, [0, 1.0, 0], null, 14); k.cyl('#c99a00', 1.6, 1.6, 0.2, [0, -1.0, 0], null, 14);
    k.box('#ff2fa0', 1.1, 0.9, 0.1, [0, 0, 0.76]);
    this.canSrc = k.merge('canSrc', this.charMat); this.canSrc.setEnabled(false);
    this.canBeam = B.MeshBuilder.CreateCylinder('canBeam', { diameterTop: 0.3, diameterBottom: 1.6, height: 22, tessellation: 10 }, s);
    const bm = new B.StandardMaterial('canBeamMat', s); bm.emissiveColor = B.Color3.FromHexString('#ffe680'); bm.alpha = 0.22; bm.disableLighting = true;
    this.canBeam.material = bm; this.canBeam.isPickable = false; this.canBeam.setEnabled(false);
    for (const [id, x, y] of this.init.career?.cans || this.init.cans || []) this.addCan(id, x, y);
    let t = 0;
    const obs = s.onBeforeRenderObservable.add(() => {
      t += s.getEngine().getDeltaTime() / 1000;
      for (const c of this.cans.values()) { c.node.rotation.y = t * 1.8 + c.id; c.node.position.y = 2.2 + Math.sin(t * 2.4 + c.id) * 0.35; }
    });
    this.disposers.push(() => s.onBeforeRenderObservable.remove(obs));
  }
  /**
   * Ammo stations: a crate depot at each base and ammo drops out on the map.
   * Stand in the ring to reload fast.
   */
  setupStations() {
    const s = this.scene, list = this.init.stations || [];
    if (!list.length) return;
    const R = PLAYER.stationRadius / CELL;
    this.stationViews = [];
    for (const st of list) {
      const node = new B.TransformNode('station' + st.id, s);
      node.position.set(toX(st.x), 0, toZ(st.y));
      const k = new Kit(s, null);
      let head = null;
      if (st.k === 'hose') {
        // Base ammo depot: a stack of toy crates in the team colour with foam darts poking out.
        const team = this.colors[st.t] || '#ff2e88';
        k.box(team, 2.6, 1.3, 1.8, [0, 0.65, 0]);
        k.box('#ffd23f', 2.7, 0.18, 1.9, [0, 1.3, 0]);
        k.box('#1d0b38', 1.5, 1.0, 1.3, [0.3, 1.9, 0.05], [0, 0.25, 0]);
        k.box(team, 1.6, 0.14, 1.4, [0.3, 2.45, 0.05], [0, 0.25, 0]);
        for (let d = 0; d < 6; d++) { const x = -0.9 + (d % 3) * 0.32, z = -0.3 + Math.floor(d / 3) * 0.5; k.cyl(d % 2 ? '#ff2e88' : '#19e3d1', 0.22, 0.22, 0.9, [x, 1.75, z], null, 8); k.sphere('#ffd23f', 0.28, [x, 2.2, z], null, 8); }
      } else {
        // Ammo drop: a neon pad with a post; a bundle of darts spins on top.
        k.cyl('#1d0b38', 2.2, 2.4, 0.3, [0, 0.15, 0], null, 18);
        k.cyl('#ffd23f', 2.0, 2.0, 0.08, [0, 0.32, 0], null, 18);
        k.cyl('#9b5cff', 0.3, 0.3, 1.6, [0, 1.1, 0], null, 10);
      }
      const mesh = k.merge('stationMesh' + st.id, this.charMat); mesh.parent = node;
      if (st.k !== 'hose') {
        const hk = new Kit(s, null);
        hk.box('#ff8a3d', 1.4, 0.8, 1.0, [0, 0, 0]);
        hk.box('#ffd23f', 1.46, 0.12, 1.06, [0, 0.4, 0]);
        for (let d = 0; d < 3; d++) { hk.cyl(['#ff2e88', '#19e3d1', '#ffffff'][d], 0.2, 0.2, 0.8, [-0.35 + d * 0.35, 0.7, 0], null, 8); hk.sphere('#ffd23f', 0.26, [-0.35 + d * 0.35, 1.1, 0], null, 8); }
        head = hk.merge('stationHead' + st.id, this.charMat); head.parent = node; head.position.y = 2.3;
      }
      // The refill ring on the floor.
      const ring = B.MeshBuilder.CreateTorus('stationRing' + st.id, { diameter: R * 2, thickness: 0.22, tessellation: 40 }, s);
      const rm = new B.StandardMaterial('stationRingMat' + st.id, s); rm.emissiveColor = B.Color3.FromHexString(st.k === 'hose' ? (this.colors[st.t] || '#ffd23f') : '#ffd23f'); rm.disableLighting = true; rm.alpha = 0.85;
      ring.material = rm; ring.parent = node; ring.position.y = 0.08; ring.isPickable = false;
      // A few neon sparkles drifting up out of the ring.
      const cap = this.quality === 'low' ? 16 : 40;
      const ps = new B.ParticleSystem('stationSpark' + st.id, cap, s);
      ps.particleTexture = this.blobTex;
      ps.color1 = new B.Color4(1, 0.82, 0.25, 0.9); ps.color2 = new B.Color4(0.1, 0.89, 0.82, 0.9); ps.colorDead = new B.Color4(1, 0.18, 0.53, 0);
      ps.minSize = 0.12; ps.maxSize = 0.28; ps.minLifeTime = 0.8; ps.maxLifeTime = 1.4;
      ps.gravity = new B.Vector3(0, 2, 0);
      ps.emitter = new B.Vector3(node.position.x, 0.4, node.position.z);
      ps.minEmitBox = new B.Vector3(-R * 0.8, 0, -R * 0.8); ps.maxEmitBox = new B.Vector3(R * 0.8, 0, R * 0.8);
      ps.minEmitPower = 0.5; ps.maxEmitPower = 1.5;
      ps.direction1 = new B.Vector3(-0.1, 1, -0.1); ps.direction2 = new B.Vector3(0.1, 1, 0.1);
      ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
      ps.emitRate = this.quality === 'low' ? 6 : 16;
      ps.start();
      this.stationViews.push({ st, node, head, ring, ps });
    }
    let t = 0;
    const obs = s.onBeforeRenderObservable.add(() => {
      t += s.getEngine().getDeltaTime() / 1000;
      for (const v of this.stationViews) {
        if (v.head) { v.head.rotation.y = t * 1.6 + v.st.id; v.head.position.y = 2.3 + Math.sin(t * 2 + v.st.id) * 0.15; }
        v.ring.scaling.setAll(1 + Math.sin(t * 3 + v.st.id) * 0.03);
      }
    });
    this.disposers.push(() => { s.onBeforeRenderObservable.remove(obs); for (const v of this.stationViews) v.ps.dispose(); });
  }

  /**
   * Weather: rain streaks falling around the camera, little splashes on the ground, a soft
   * rain sound, and a rainbow over the far side of the stage during a sun shower.
   */
  setupWeather() {
    const W = WEATHER[this.init.weather];
    if (!W || !W.rate) return;
    const s = this.scene, low = this.quality === 'low', q = low ? 0.35 : this.quality === 'medium' ? 0.65 : 1;
    // A thin bright streak texture for the drops.
    const tex = new B.DynamicTexture('rainTex', { width: 16, height: 64 }, s, false), c = tex.getContext();
    const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.6, 'rgba(235,248,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g; c.fillRect(6, 0, 4, 64); tex.update(); tex.hasAlpha = true;
    const rain = new B.ParticleSystem('rain', Math.round(3000 * q * W.rate) + 50, s);
    rain.particleTexture = tex;
    rain.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED;
    rain.emitter = new B.Vector3(0, 0, 0);
    rain.minEmitBox = new B.Vector3(-38, 26, -30); rain.maxEmitBox = new B.Vector3(38, 34, 30);
    rain.direction1 = new B.Vector3(-1.5, -40, 0.5); rain.direction2 = new B.Vector3(-0.5, -46, 1.5);
    rain.minEmitPower = 1; rain.maxEmitPower = 1;
    rain.minLifeTime = 0.72; rain.maxLifeTime = 0.82;
    rain.minSize = 0.09; rain.maxSize = 0.14; rain.minScaleY = 9; rain.maxScaleY = 14;
    rain.color1 = new B.Color4(0.85, 0.93, 1, 0.75); rain.color2 = new B.Color4(1, 1, 1, 0.6); rain.colorDead = new B.Color4(1, 1, 1, 0.3);
    rain.emitRate = Math.round(3600 * q * W.rate);
    rain.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    rain.preWarmCycles = 40; rain.preWarmStepOffset = 4;
    rain.start();
    // Splashes where drops land.
    const splash = new B.ParticleSystem('rainSplash', Math.round(600 * q * W.rate) + 20, s);
    splash.particleTexture = this.blobTex;
    splash.emitter = new B.Vector3(0, 0, 0);
    splash.minEmitBox = new B.Vector3(-26, 0.12, -20); splash.maxEmitBox = new B.Vector3(26, 0.12, 20);
    splash.direction1 = new B.Vector3(-1, 3, -1); splash.direction2 = new B.Vector3(1, 5, 1);
    splash.minEmitPower = 0.6; splash.maxEmitPower = 1.2; splash.gravity = new B.Vector3(0, -30, 0);
    splash.minLifeTime = 0.18; splash.maxLifeTime = 0.3; splash.minSize = 0.07; splash.maxSize = 0.17;
    splash.color1 = new B.Color4(0.9, 0.97, 1, 0.8); splash.color2 = new B.Color4(1, 1, 1, 0.6); splash.colorDead = new B.Color4(1, 1, 1, 0);
    splash.emitRate = Math.round(900 * q * W.rate);
    splash.start();
    // A rainbow arching over the far side of the stage.
    let bow = null;
    if (W.rainbow && !low) {
      const cols = ['#ff5a5a', '#ff9f43', '#ffd23f', '#6ad66a', '#4fb8ff', '#6f74ff', '#b06bff'];
      const R = Math.max(45, this.w * 0.42), meshes = [];
      cols.forEach((col, i) => {
        const r = R - i * 2.2, path = [];
        for (let a = 0; a <= 32; a++) { const t = Math.PI * a / 32; path.push(new B.Vector3(this.w / 2 + Math.cos(t) * r, Math.sin(t) * r * 0.7 - 4, 60)); }
        const tube = B.MeshBuilder.CreateTube('bow' + i, { path, radius: 1.15, tessellation: 6 }, s);
        const m = new B.StandardMaterial('bowMat' + i, s); m.emissiveColor = B.Color3.FromHexString(col); m.disableLighting = true; m.alpha = 0.38; m.backFaceCulling = false; m.fogEnabled = false;
        tube.material = m; tube.isPickable = false; meshes.push(tube);
      });
      bow = meshes;
    }
    const obs = s.onBeforeRenderObservable.add(() => {
      const t = this.camTarget || new B.Vector3(this.w / 2, 0, -this.h / 2);
      rain.emitter.set(t.x, 0, t.z); splash.emitter.set(t.x, 0, t.z);
    });
    this.audio?.rain?.(W.rate);
    this.disposers.push(() => { s.onBeforeRenderObservable.remove(obs); rain.dispose(); splash.dispose(); tex.dispose(); bow?.forEach(m => m.dispose()); this.audio?.rain?.(0); });
  }

  setupCareer() {
    this.career = this.init.career;
    this.renderCareer();
    setTimeout(() => { if (this.hudEls) this.toast(`${this.career.district} (district ${this.career.ci + 1} of ${this.career.districts}): ${this.career.intro}`); }, 3500);
  }
  addCan(id, x, y) {
    if (!this.cans || this.cans.has(id)) return;
    const node = new B.TransformNode('can' + id, this.scene); node.position.set(x * U, 2.2, -y * U);
    const m = this.canSrc.createInstance('canI' + id); m.parent = node; m.isPickable = false;
    const b = this.canBeam.createInstance('canB' + id); b.parent = node; b.position.y = 10; b.isPickable = false;
    this.cans.set(id, { id, x, y, node });
  }
  renderCareer() {
    const el = this.hud.querySelector('.career'), c = this.career;
    if (!el || !c) return;
    const row = (ms, big) => {
      const pct = Math.min(100, Math.round(ms.have / ms.goal * 100)), u = ms.pct ? '%' : '';
      return `<div class="c-ms ${big ? 'big' : ''}"><div class="c-t"><b>${ms.title}</b><span>+${ms.cash}</span></div>${big ? `<p>${ms.text}</p>` : ''}
        <div class="c-bar"><i style="width:${pct}%"></i><span>${ms.have.toLocaleString('en-US')}${u} / ${ms.goal.toLocaleString('en-US')}${u}${ms.left != null ? ` · ${ms.left}s` : ''}</span></div></div>`;
    };
    // Closest to done goes first; the tracker shows three at a time.
    const list = [...c.missions].sort((a, b) => b.have / b.goal - a.have / a.goal).slice(0, 3);
    el.innerHTML = `<div class="c-rank">${c.district} · ${c.n}/${c.of} done · ${c.rank}</div>${list.map((ms, i) => row(ms, i === 0)).join('')}
      ${c.missions.length > 3 ? `<small>+${c.missions.length - 3} more missions live. Do them in any order.</small>` : ''}`;
  }

  buildItemView() {
    const def = this.init.item;
    if (!def) return;
    const s = this.scene;
    const k = new Kit(s, null);
    const gold = '#ffd23f';
    switch (def.id) {
      case 'hallpass': k.box(gold, 2.6, 1.6, 0.2, [0, 0, 0]); k.box('#fff', 2.0, 0.3, 0.22, [0, 0.3, 0]); break;
      case 'bowling': k.sphere('#7b2cbf', 2.4, [0, 0, 0], null, 14); for (const [x, y] of [[0.3, 0.6], [-0.3, 0.6], [0, 0.95]]) k.sphere('#111', 0.4, [x, y, 1.0], null, 6); break;
      case 'skates': for (const sx of [-0.8, 0.8]) { k.box('#ff3fa4', 1.0, 1.2, 1.6, [sx, 0.3, 0]); for (const z of [-0.5, 0.5]) k.cyl(gold, 0.6, 0.6, 0.35, [sx, -0.45, z], [0, 0, PI / 2], 10); k.cyl('#ff7a00', 0.3, 0.6, 0.8, [sx, 0, -1.1], [PI / 2, 0, 0], 8); } break;
      case 'smoothie': k.cyl('#ff9fd8', 1.4, 1.1, 2.2, [0, 0, 0], null, 12); k.sphere('#fff', 1.5, [0, 1.1, 0], [1, 0.5, 1], 10); k.cyl('#e01e37', 0.15, 0.15, 1.6, [0.3, 1.6, 0], [0, 0, 0.3], 6); break;
      case 'cheatcode': k.box('#ffd23f', 2.6, 0.6, 1.4, [0, 0, 0]); for (const sx of [-1, 1]) k.sphere(gold, 1.2, [sx * 1.1, -0.1, 0.2], [1, 0.5, 1.2], 10); k.cyl('#e01e37', 0.4, 0.4, 0.3, [0.8, 0.4, 0], null, 8); break;
      case 'ticket': k.box(gold, 3.0, 1.4, 0.15, [0, 0, 0]); k.box('#ff7a00', 2.4, 0.9, 0.17, [0, 0, 0]); break;
      case 'snowglobe': k.cyl('#8b5a2b', 1.6, 1.8, 0.6, [0, -0.9, 0], null, 12); k.sphere('#bfeaff', 2.2, [0, 0.4, 0], null, 14); k.sphere('#fff', 0.8, [0, 0, 0], null, 8); break;
      case 'firework': k.cyl('#7b5cff', 0.9, 0.9, 2.2, [0, 0, 0], null, 10); k.cyl(gold, 0, 1.0, 1.0, [0, 1.6, 0], null, 10); k.cyl('#c0c0c0', 0.08, 0.08, 1.0, [0, -1.5, 0], null, 4); break;
      default: k.sphere(gold, 2, [0, 0, 0], null, 10);
    }
    const mesh = k.merge('itemMesh', this.charMat);
    const halo = B.MeshBuilder.CreateTorus('itemHalo', { diameter: 4.4, thickness: 0.25, tessellation: 24 }, s);
    const hm = new B.StandardMaterial('haloMat', s); hm.emissiveColor = B.Color3.FromHexString('#ffd23f'); hm.disableLighting = true; halo.material = hm;
    const beam = B.MeshBuilder.CreateCylinder('itemBeam', { diameterTop: 0.4, diameterBottom: 3, height: 30, tessellation: 16 }, s);
    const bm = new B.StandardMaterial('beamMat', s); bm.emissiveColor = B.Color3.FromHexString('#fff3a0'); bm.alpha = 0.18; bm.disableLighting = true; beam.material = bm;
    this.itemView = { mesh, halo, beam };
    for (const m of [mesh, halo, beam]) m.setEnabled(false);
  }

  // ------------------------------------------------------------------ networking
  bindNet() {
    this.disposers.push(this.net.on('s', m => this.onSnapshot(m)));
    this.disposers.push(this.net.on('end', m => this.finish(m)));
  }

  onSnapshot(m) {
    const now = clockNow();
    // Paint diffs.
    const pd = m.pd;
    for (let i = 0; i < pd.length; i++) {
      const v = pd[i] & 3, idx = pd[i] >> 2;
      this.world.paint[idx] = v;
      this.wetAt[idx] = v ? now : 0;
      this.setPaintTexel(idx, v);
    }
    if (pd.length) this.paintDirty = true;
    this.left = m.l;
    if (m.fm && !this.finalMinute) {
      this.finalMinute = true; this.audio?.overdrive(true);
      this.banner('FINAL MINUTE!', 'final');
      if (!this.init.career) this.toast('Final minute: darts reload faster and specials charge quicker.');
    }
    if (m.sc) this.updateRace(m.sc);
    if (this.state === 'countdown') {
      this.cdLeft = m.cd || 0;
      if (m.st !== 'countdown') this.startPlay();
    }
    if (m.st === 'judging' && this.state === 'play') this.startJudging();

    // My stats.
    const [ink, charge, , shield, buffSecs, speedMul, slowed, dashT, dashCd, meZ, meVz, meKx, meKy, mePadCd, meSlx, meSly, meSlh, meJh, meStreak, meGiant, meMvx, meMvy, meReload, meInkMax, meInkRaw, meRl, meRlT, meLastShot] = m.me;
    this.me.streak = meStreak || 0; this.me.giantSecs = meGiant || 0;
    if (charge >= 100 && this.me.charge < 100) this.audio?.chime();
    this.me.ink = ink; this.me.inkMax = meInkMax || 100; this.me.reloadPct = meReload || 0;
    this.trigSrv = { ink: meInkRaw ?? (ink * (meInkMax || 100) / 100), reload: meRl || 0, reloadT: meRlT || 1, lastShot: meLastShot, cooldown: m.me[2] || 0 };
    this.me.ink = ink; this.me.charge = charge; this.me.shield = shield; this.me.buffSecs = buffSecs;
    this.me.speedMul = speedMul || 1; this.me.slowed = !!slowed;
    this.item = m.it;

    // Players.
    const players = new Map();
    for (const a of m.p) {
      players.set(a[0], { id: a[0], x: a[1], y: a[2], a: a[3], form: a[4], hp: a[5], life: a[6], frog: a[7], bubble: a[8], sub: a[9], hidden: a[10], firing: a[11], buff: a[12], z: a[13] || 0, giant: a[14] || 0, pt: a[15] || 0 });
    }
    this.snaps.push({ t: now, players, proj: m.pr, gad: m.g });
    if (m.ob) this.updateObjects(m.ob);
    while (this.snaps.length > 30) this.snaps.shift();

    // Reconcile my predicted position with the server.
    const meS = players.get(this.myId);
    if (meS) {
      const wasAlive = this.me.alive;
      this.me.alive = meS.life > 0;
      this.me.hp = meS.hp; this.me.frog = meS.frog; this.me.respawn = meS.life <= 0 ? -meS.life : 0;
      if (!this.me.alive) { this.me.x = meS.x; this.me.y = meS.y; this.pending = []; }
      if (this.me.alive && !wasAlive && this.havePos) this.audio?.respawn();
      else {
        const before = { x: this.me.x, y: this.me.y };
        this.me.x = meS.x; this.me.y = meS.y; this.me.form = meS.form;
        this.me.dashT = dashT || 0; this.me.dashCd = dashCd || 0; this.me.kx = meKx || 0; this.me.ky = meKy || 0; this.me.padCd = mePadCd || 0;
        this.me.slx = meSlx || 0; this.me.sly = meSly || 0; this.me.slideHalf = meSlh || 0; this.me.jHold = meJh || 0; this.me.mvx = meMvx || 0; this.me.mvy = meMvy || 0;
        this.me.z = meZ || 0; this.me.vz = meVz || 0; this.me.prevJ = false;
        this.pending = this.pending.filter(p => p.s > m.ack);
        this.me.prevDs = false;
        // Replay my inputs since the server's last one: each is move, then trigger from that
        // replayed position (the same ordered unit the server runs).
        // A new blaster in this same snapshot (Hand-Me-Downs): switch first, so the inputs still in
        // flight replay against the new blaster's mag, not the old one's.
        for (const e of m.ev) if (e.e === 'regun' && e.p === this.myId && MAINS[e.main]) this.me.main = e.main;
        const replayTrig = this.trigSrv ? this.syncTrigger(m.ack, this.trigSrv) : null;
        for (const p of this.pending) { this.predictStep(p); replayTrig?.(p); }
        if (this.havePos && wasAlive) {
          // Smooth out the correction instead of snapping.
          const dx = before.x - this.me.x, dy = before.y - this.me.y;
          if (dx * dx + dy * dy < 40 * 40) { this.renderOffset.x += dx; this.renderOffset.y += dy; }
        }
        this.havePos = true;
      }
    }

    for (const e of m.ev) this.onEvent(e);
  }

  onEvent(e) {
    const info = id => this.infos.get(id);
    switch (e.e) {
      case 'splat': {
        this.burst(e.t, e.x, e.y, 70, 2, 1.6);
        this.timeOut(e.x, e.y, e.t);
        this.audio?.splat();
        const v = info(e.v), k = info(e.k);
        if (v) this.feed(k ? `${k.name} tagged ${v.name}` : `${v.name} got tagged out`, e.t);
        if (k && e.k === this.myId) {
          setTimeout(() => this.audio?.voice(k.char), 120); this.hitMarker(true); this.shake = Math.max(this.shake || 0, 0.05);
          // Quick multi-splats get their own callout.
          const now = performance.now(); this.splatRun = now - (this.lastSplatAt || 0) < 4500 ? (this.splatRun || 1) + 1 : 1; this.lastSplatAt = now;
          const run = ['', '', 'DOUBLE TAG!', 'TRIPLE TAG!', 'MEGA TAG!'][this.splatRun] || (this.splatRun > 4 ? 'NEON RAMPAGE!' : '');
          // Payback: you just tagged whoever tagged you last. First tag of the match gets a shout too.
          const payback = !run && this.nemesis && this.nemesis === e.v;
          if (payback) this.nemesis = 0;
          const first = !run && !payback && !this.anyTag;
          this.banner(run || (payback ? `PAYBACK! ${v ? v.name.toUpperCase() : ''} GOT SERVED` : first ? 'FIRST TAG! YOU STARTED IT' : `TAGGED ${v ? v.name.toUpperCase() : ''}!`), run || payback || first ? 'final' : 'good');
          this.popText(e.v, POP_WORDS[Math.floor(Math.random() * POP_WORDS.length)], 'word');
        }
        this.anyTag = true;
        if (e.v === this.myId && e.k) this.nemesis = e.k;
        if (e.v === this.myId) this.killer = k ? `${k.name} (${MAINS[k.main]?.name || 'darts'})` : '';
        if (e.v === this.myId) { this.flash('splatted'); pad.rumble(420, 1, 0.8); }
        break;
      }
      case 'boom': this.burst(e.t, e.x, e.y, 30, 1, 1.2); this.audio?.boom(); break;
      case 'special': {
        this.audio?.special();
        const p = info(e.v);
        if (p) this.feed(`${p.name} used ${SPECIALS[e.k]?.name}!`, e.t);
        break;
      }
      case 'itemSpawn': this.banner(`${this.init.item.icon} ${this.init.item.name} appeared!`, 'item'); this.audio?.fanfare(true); break;
      case 'itemTake': {
        const p = info(e.v);
        if (p) this.banner(`${p.id === this.myId ? 'You' : p.name} grabbed the ${this.init.item.name}!`, e.t === this.myTeam ? 'good' : 'bad');
        if (e.v === this.myId) { this.toast(this.init.item.desc); this.audio?.sparkle(); }
        break;
      }
      case 'career': this.career = e; this.renderCareer(); break;
      case 'can': this.addCan(e.id, e.x, e.y); break;
      case 'reload':                                   // my own are predicted (predictFire); others' are heard nearby
        if (e.p !== this.myId) { const v = this.puppets.get(e.p); if (v) { if (e.s) v.reloadAt = performance.now(); else v.reloadAt = 0; } }
        break;
      case 'canGot': {
        const c = this.cans?.get(e.id);
        if (c) { this.burst(this.myTeam, c.x, c.y, 40, 1.5, 1.4); c.node.dispose(false, false); this.cans.delete(e.id); }
        const p = info(e.p); if (p) this.feed(`${p.id === this.myId ? 'You' : p.name} found a golden can!`, p.team);
        if (e.p === this.myId) this.audio?.sparkle();
        break;
      }
      case 'careerDone': this.banner(`MISSION COMPLETE! ${e.title}  +${e.cash} cash`, 'good'); this.audio?.fanfare(true); break;
      case 'careerMsg': this.toast(e.msg); break;
      case 'pad': {
        const v = this.padViews?.get(e.id); if (v) v.kick = 1;
        if (e.p === this.myId) { this.audio?.bounce(); pad.rumble(120, 0.4, 0.6); }
        break;
      }
      case 'objHit': { const o = this.objViews?.get(e.id); if (o) o.wob = 1; break; }
      case 'objBoom': {
        const o = this.objViews?.get(e.id);
        if (o) { o.node.setEnabled(false); o.ghost.setEnabled(true); }
        this.splash(e.t, e.x, e.y, 0, 3); this.burst(e.t, e.x, e.y, 90, 3, 2.2); this.audio?.boom();
        if (Math.hypot(this.me.x - e.x, this.me.y - e.y) < 260) this.shake = Math.max(this.shake || 0, 0.18);
        break;
      }
      case 'objBack': { const o = this.objViews?.get(e.id); if (o) { o.node.setEnabled(true); o.ghost.setEnabled(false); o.pop = 1; } break; }
      case 'totem': {
        const p = info(e.p), mine = e.t === this.myTeam;
        this.banner(mine ? 'YOUR TEAM TOOK THE TOTEM!' : 'THEY TOOK THE TOTEM!', mine ? 'good' : 'bad');
        if (p) this.feed(`${p.id === this.myId ? 'You' : p.name} broke the plaza totem`, e.t);
        this.audio?.fanfare(mine);
        break;
      }
      case 'drop': {
        const a = info(e.p), b2 = e.to ? info(e.to) : null;
        this.landingRing(a?.team ?? 0, e.x, e.y);
        this.splash(a?.team ?? 0, e.x, e.y, 0, 1.6);
        if (a && b2 && a.team === this.myTeam) this.feed(`${a.id === this.myId ? 'You' : a.name} dropped in beside ${b2.id === this.myId ? 'you' : b2.name}`, a.team);
        if (e.p === this.myId) { this.banner('DROPPING IN!', 'good'); this.dropTo = null; this.hudEls.map.classList.remove('big', 'pick'); this.pending = []; }
        break;
      }
      case 'chapterDone': setTimeout(() => { this.banner(`DISTRICT COMPLETE: ${e.name}!`, 'final'); this.toast(e.next ? `${e.next} is now unlocked! Keep roaming for street jobs, or leave and head there.` : 'You finished the whole career. You are a City Legend!'); this.audio?.fanfare(true); }, 2600); break;
      case 'freeze': this.audio?.whistle(); this.finalResult = { sc: e.sc || [0, 0], win: e.win, top: e.top || [] }; break;
      case 'duck': this.addDuck(e.id, e.x, e.y, e.t); break;
      case 'duckGone': this.removeDuck(e.id, false); break;
      case 'duckGot': {
        const d = this.ducks?.get(e.id), p = info(e.p), mineTeam = e.t === this.myTeam;
        if (d) this.burst(e.t, d.x, d.y, 40, 1.5, 1.4);
        this.removeDuck(e.id, true);
        if (p) this.feed(e.c ? `${p.id === this.myId ? 'You' : p.name} grabbed a duck: +1 ${mineTeam ? 'for us' : 'for them'}` : `${p.id === this.myId ? 'You' : p.name} saved a duck`, e.t);
        if (e.p === this.myId) { this.banner(e.c ? '🦆 QUACK! +1' : '🦆 SAVED!', 'good'); this.audio?.sparkle(); }
        else if (e.c) this.audio?.blip?.();
        break;
      }
      case 'infect': this.onInfect(e); break;
      case 'regun': this.onRegun(e); break;
      case 'hill': this.onHill(e); break;
      case 'overtime': this.overtime = true; this.banner('⚡ OVERTIME! NEXT POINT WINS', 'final'); this.audio?.fanfare(true); pad.rumble(400, 0.9, 0.9); break;
      case 'streak': {
        const p = info(e.p), s = STREAKS.find(x => x.k === e.k); if (!p || !s) break;
        if (e.p === this.myId) {
          this.banner(`${s.icon} ${s.name.toUpperCase()}! · ${e.n} IN A ROW`, 'final');
          this.toast(s.desc); this.audio?.fanfare(true); pad.rumble(300, 0.8, 0.8);
        } else this.feed(`${p.name} is on a ${e.n}-tag streak: ${s.icon} ${s.name}!`, p.team);
        break;
      }
      case 'dash': {           // Sugar Rush: a pop of candy-bright sparkles at the feet
        if (e.v === this.myId) this.audio?.dash();
        const t = this.infos.get(e.v)?.team;
        if (t !== undefined && e.x !== undefined) this.burst(t, e.x, e.y, 6, 0.4, 0.45);
        break;
      }
      case 'qc': {
        const p = info(e.p);
        if (!p || p.team !== this.myTeam) break;                     // team callouts only
        const text = QUICK_CHAT[e.i]; if (!text) break;
        this.feed(`${p.id === this.myId ? 'You' : p.name}: ${text}`, p.team);
        const pv = this.puppets.get(p.id); if (pv) pv.cheerUntil = performance.now() + 1400;   // a little cheer
        const tag = this.nameTags?.get(p.id);
        if (tag) { let bub = tag.querySelector('.bubble'); if (!bub) { bub = document.createElement('span'); bub.className = 'bubble'; tag.prepend(bub); }
          bub.textContent = text; bub.classList.remove('show'); void bub.offsetWidth; bub.classList.add('show'); }
        this.audio?.blip?.();
        break;
      }
      case 'hit':
        this.stickDart(e.k, e.v);
        if (e.k === this.myId) {
          const now = performance.now(); this.hitCombo = now - (this.lastHitAt || 0) < 700 ? (this.hitCombo || 0) + 1 : 1; this.lastHitAt = now;
          this.audio?.hit(this.hitCombo); this.hitMarker(false);
          if (e.d) this.popText(e.v, e.d, e.d >= 60 ? 'num big' : 'num');
        }
        else if (e.v === this.myId) { this.audio?.ouch(); this.shake = Math.max(this.shake || 0, 0.08); pad.rumble(90, 0.5, 0.3); this.damageFrom(e.k); }
        this.hitFlash(e.v);
        break;
    }
  }

  // ------------------------------------------------------------------ input
  setupInput() {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, right: false };
    this.edge = { sb: false, sp: false, r: false };
    const binds = this.binds = loadBinds();
    const kd = e => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === binds.sub) this.edge.sb = true;
      if (k === binds.special) this.edge.sp = true;
      if (k === binds.reload) this.edge.r = true;
      if (k === 'tab' || k === binds.map) { e.preventDefault(); this.hudEls.map.classList.add('big'); }
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    };
    const ku = e => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === 'tab' || k === binds.map) this.hudEls.map.classList.remove('big');
    };
    // Pointer events (the 3D engine cancels the older mouse events).
    this.mouseSens = loadSens();          // Settings can change this mid-match (main.js sets it)
    const mm = e => {
      if (e.pointerType === 'touch') return;
      this.usingMouse = true;
      if (document.pointerLockElement === this.canvas) {
        // Shooter-style mouse look: left/right turns, up/down tilts your aim.
        const fine = this.aimZoom > 0.5 ? 0.6 : 1;                // finer control while aiming down the sights
        // Raw mouse deltas, no smoothing or acceleration.
        const sens = 0.0026 * this.mouseSens;
        this.yaw = (this.yaw ?? 0) + e.movementX * sens * fine;
        this.pitch = clampPitch((this.pitch ?? PITCH0) - e.movementY * sens * 0.85 * fine);
        return;
      }
      const r = this.canvas.getBoundingClientRect(); this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
    };
    const md = e => {
      if (e.pointerType === 'touch') return;
      mm(e);
      // Click locks the mouse to the game (Esc frees it), like PC shooters.
      if (document.pointerLockElement !== this.canvas && this.state === 'play') {
        try { const r = this.canvas.requestPointerLock?.(); if (r?.catch) r.catch(() => {}); } catch {}
      }
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.mouse.right = true;          // hold right-click to aim (over the shoulder)
      if (e.button === 1) { this.edge.sb = true; e.preventDefault(); }   // middle-click throws your secondary
      this.audio?.ensure();
    };
    const mu = e => { if (e.pointerType === 'touch') return; if (e.button === 0) this.mouse.down = false; if (e.button === 2) this.mouse.right = false; };
    const cm = e => e.preventDefault();
    const blur = () => { this.keys.clear(); this.mouse.down = false; this.mouse.right = false; };   // alt-tab never leaves you stuck aiming or firing
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    this.canvas.addEventListener('pointermove', mm); this.canvas.addEventListener('pointerdown', md);
    window.addEventListener('pointerup', mu); this.canvas.addEventListener('contextmenu', cm);
    window.addEventListener('blur', blur);
    this.disposers.push(() => {
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      this.canvas.removeEventListener('pointermove', mm); this.canvas.removeEventListener('pointerdown', md);
      window.removeEventListener('pointerup', mu); this.canvas.removeEventListener('contextmenu', cm);
      window.removeEventListener('blur', blur);
    });
    // Touch controls (phones, tablets, touchscreen Chromebooks).
    this.touch = new TouchControls(this.hud, { onPress: () => this.audio?.ensure() });
    this.touch.onLook = (dyaw, dpit) => { this.yaw = (this.yaw ?? 0) + dyaw; this.pitch = clampPitch((this.pitch ?? PITCH0) + dpit); };   // the view turns with the thumb, not on the next tick
    {   // the touch buttons show the gadget and special you actually brought
      const me = this.init.players.find(p => p.id === this.init.you) || {};
      for (const [cls, key] of [['sub', 'sub:' + me.sub], ['spc', 'special:' + me.special]]) { const ic = gearIcon(key), el = this.hud.querySelector(`.tbtn.${cls} span`); if (ic && el) el.innerHTML = ic; }
    }
    this.disposers.push(() => this.touch.destroy());
    try { this.subKnown = localStorage.getItem('sp_subused') === '1'; } catch { this.subKnown = false; }
    this.touch.setSubKnown(this.subKnown);
    this.disposers.push(() => this.coach?.destroy());
    // Gamepad support comes for free via the Gamepad API.
  }

  /** Read current controls into one input frame. */
  readInput() {
    const k = this.keys, b = this.binds, step = 1 / TICK_RATE;
    if (this.yaw === undefined) this.yaw = this.me.team === 0 ? 0 : Math.PI;   // face the enemy side
    if (this.pitch === undefined) this.pitch = PITCH0;
    // Camera-relative movement: forward = the way you're facing.
    let fwd = 0, side = 0;
    if (k.has(b.up) || k.has('arrowup')) fwd += 1;
    if (k.has(b.down) || k.has('arrowdown')) fwd -= 1;
    if (k.has(b.left)) side -= 1;
    if (k.has(b.right)) side += 1;
    if (k.has('arrowleft')) this.yaw -= 2.6 * step;       // arrow keys turn (keyboard-only play)
    if (k.has('arrowright')) this.yaw += 2.6 * step;
    let fire = this.mouse.down || k.has(b.fire2);
    let sprint = k.has(b.swim);          // the 'swim' binding is Sprint now (kept so saved key setups still work)
    let dash = k.has(b.dash);            // Sugar Rush
    let ads = this.mouse.right;
    let jump = k.has(b.jump);

    // Mouse not locked: steer by holding the pointer toward a screen edge.
    const t = this.touch.state();
    if (this.usingMouse && !t.active && document.pointerLockElement !== this.canvas) {
      const w = this.canvas.clientWidth || 1, off = (this.mouse.x - w / 2) / (w / 2);
      if (Math.abs(off) > 0.3) this.yaw += Math.sign(off) * (Math.abs(off) - 0.3) * 4 * step;
    }
    if (t.active) {
      if (t.move) { side = t.move.x; fwd = -t.move.y; }
      this.yaw += t.aimDelta;                               // swipe turns the camera
      // Just running (not aiming)? Gently turn to face where you're going.
      if (!t.aiming && t.sinceLook > 800 && (fwd || side) && fwd > -0.3) this.yaw += Math.atan2(side, Math.max(0.01, fwd)) * 0.04;
      this.pitch = clampPitch(this.pitch + t.rangeDelta);                  // already in radians (see touch.js)
      // Thumb off the aim pad for a bit: ease back to level so you're never stuck staring at the sky or floor.
      const auto = this.autoFire && this.xhOnTarget && this.me.alive;   // auto-fire: only when the dart would land
      const help = this.autoFire && this.xhHot && this.me.alive;        // someone close to the crosshair: assist eases you onto them
      // (Not while there's someone by the crosshair: that pulled the view down off enemies on a deck.)
      if (!t.aiming && t.sinceLook > 1200 && !help) this.pitch += (PITCH0 - this.pitch) * Math.min(1, step * 2);
      fire = fire || t.firing || auto;
      if (t.aiming || help) { const as = this.touch.assist(this.yaw, this.pitch, this.xhairX ?? -1e4, this.xhairY ?? -1e4, this.assistTargets(), { always: help }); this.yaw = as.yaw; this.pitch = clampPitch(as.pitch); }
      else if (fire) this.yaw = this.aimAssist(this.yaw);
      sprint = sprint || t.swim;
      // Auto-fire also sprints for you: stick pushed most of the way forward while you're not aiming.
      if (this.autoFire && !t.aiming && !t.firing && fwd > 0.85) sprint = true;
      dash = dash || t.dash;
      jump = jump || t.jump;
      if (t.sub) { this.edge.sb = true; if (!this.subKnown) { this.subKnown = true; this.touch.setSubKnown(true); try { localStorage.setItem('sp_subused', '1'); } catch { /* private mode */ } } }
      if (t.special) this.edge.sp = true;
      // First match on a phone: three small lessons, each done by doing it.
      if (!this.coach && !this.tutorial && !coachDone() && this.state === 'play') this.coach = new TouchCoach(this.hud, { autoFire: this.autoFire });
      if (this.coach && !this.coach.done && this.state === 'play' && this.me.alive) {
        const look = (this.touch.lookTotal || 0) - (this.coachLook || 0); this.coachLook = this.touch.lookTotal || 0;
        const tags = this.me.streak || 0, tagged = tags > (this.coachTags ?? tags); this.coachTags = tags;
        this.coach.update({ dt: step, look, moving: !!t.move && Math.hypot(t.move.x, t.move.y) > 0.35, fired: fire && (t.firing || this.xhOnTarget), tagged });
      }
    }
    // ---- Controller: left stick moves, right stick turns, RT shoots, LT aims, L3 or LB sprints, A jumps
    // (hold to climb), B or X Sugar Rush, RB secondary, Y or R3 special, d-pad quick chat, View map, Menu leaves.
    const gp = pad.read();
    this.padFire = false;
    if (gp) {
      if (gp.lx || gp.ly) { side = gp.lx; fwd = -gp.ly; }
      // Aim: fine control near the centre of the stick, fast turns at the edge.
      const sens = this.padSens ?? (this.padSens = loadPadSens());
      this.yaw += gp.rx * (0.9 + Math.abs(gp.rx) * 3.3) * sens * step;
      if (gp.ry) this.pitch = clampPitch(this.pitch - gp.ry * (0.6 + Math.abs(gp.ry) * 1.2) * sens * step);
      if (gp.held[7]) { fire = true; this.padFire = true; if (Math.abs(gp.rx) < 0.35) this.yaw = this.aimAssist(this.yaw); }
      sprint = sprint || gp.held[10] || gp.held[4];
      ads = ads || gp.held[6];
      jump = jump || gp.held[0];
      dash = dash || gp.held[1];
      if (gp.hit[2]) this.edge.r = true;                                 // X / Square: reload
      if (gp.hit[5]) this.edge.sb = true;
      if (gp.hit[3] || gp.hit[11]) this.edge.sp = true;
      if (pad.active) this.usingMouse = false;
      if (gp.hit[8]) this.hudEls.map.classList.toggle('big');
      if (gp.hit[9]) document.querySelector('#quit')?.click();
      if (this.me.alive) { for (const [btn, i] of [[12, 0], [15, 1], [13, 2], [14, 3]]) if (gp.hit[btn]) this.net.send({ t: 'qc', i }); }
      else if (this.hasMates && (gp.hit[14] || gp.hit[15] || gp.hit[0])) {
        // Waiting to respawn: d-pad left/right (or A) steps through teammates to land beside.
        const last = this.snaps[this.snaps.length - 1], mates = [];
        if (last) for (const [id, p] of last.players) if (id !== this.myId && this.infos.get(id).team === this.myTeam && p.life > 0) mates.push(id);
        if (mates.length) { const at = mates.indexOf(this.dropTo); this.dropTo = mates[(at + (gp.hit[14] ? mates.length - 1 : 1) + mates.length) % mates.length]; this.net.send({ t: 'tp', id: this.dropTo }); this.audio?.blip?.(); }
      }
    }
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    // Convert to world directions (server coords: x right, y down).
    const fx = Math.cos(this.yaw), fy = Math.sin(this.yaw);
    let mx = fx * fwd - fy * side, my = fy * fwd + fx * side;
    const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
    // Darts go where the crosshair is: find what's under it and aim the dart (which leaves your
    // chest, not the camera) at that point. Without this, targets nearer than the crosshair's
    // set distance got darts in the floor and farther ones got darts over their heads.
    const sol = this.aimSolve();
    // Is the crosshair really on someone? (The "hot" colour is deliberately generous, about 9 degrees,
    // to help you find a target; a dart only lands if the crosshair ray itself meets a body.)
    // Auto-fire goes by this, so it never sprays darts past an enemy who is merely nearby.
    this.xhOnTarget = !!sol?.body || (!sol && !!this.xhHot && (this.xhDist || 1e9) < 24);
    const aimAng = sol ? sol.yaw : this.yaw;
    this.me.a = aimAng;
    this.aiming = !!ads && this.me.alive && this.state === 'play';
    if (this.aiming && fire) sprint = false;
    // Lobbed things (bucket, storm) still want a distance: tilt up to throw further.
    const dist = Math.max(50, Math.min(300, 145 + (this.pitch - PITCH0) * 260));
    this.me.pt = this.pitch;
    const sendPt = sol ? sol.pitch : this.pitch;
    this.me.aimPt = sendPt;
    const inp = { t: 'in', s: ++this.seq, mx, my, a: Math.round(aimAng * 1e4) / 1e4, d: dist, pt: Math.round(sendPt * 1000) / 1000, f: !!fire, n: !!sprint && !this.aiming, ds: !!dash, j: !!jump, sb: this.edge.sb, sp: this.edge.sp, r: !!this.edge.r };
    this.edge.sb = false; this.edge.sp = false; this.edge.r = false;
    return inp;
  }

  /** My blaster's range in px (as the server works it out, minus short-lived item boosts). */
  myRange() {
    const g = this.me.giantSecs > 0 ? null : MAINS[this.me.main];
    return (g?.range || 200) * (ABILITY.rangeMul[this.me.char] || 1);
  }

  /**
   * What's under the crosshair, and the aim that puts a dart there. Casts a ray from the camera
   * through the crosshair; the aim point is the first player, wall or floor it meets (ahead of
   * you), or the blaster's range. Returns { yaw, pitch, x, y, h } in server units (pitch solves
   * the server's dart curve: h = h0 + tan(pitch) * u - 0.0016 * u^2, u in cells from your centre).
   */
  aimSolve() {
    if (!this.cam || this.xhairX === undefined || !this.me.alive) return null;
    const w = this.world, me = this.me, z0 = me.z || 0, h0 = z0 + 1.8;
    const k = this.engine.getRenderWidth() / (this.canvas.clientWidth || 1), r = this.canvas.getBoundingClientRect();
    const ray = this.scene.createPickingRay((this.xhairX - r.left) * k, (this.xhairY - r.top) * k, B.Matrix.Identity(), this.cam);
    const o = ray.origin, d = ray.direction;
    const mx = me.x / CELL, my = me.y / CELL, fx = Math.cos(this.yaw), fy = Math.sin(this.yaw);
    const maxR = this.myRange() / CELL;
    // Enemies you can see (alive, shown; drawn positions, so you aim at what's on screen). Teammates
    // don't count: darts fly through them on the server, so the aim looks past them to what's behind.
    const bodies = this.drawnEnemies().map(q => ({ x: q.x / CELL, y: q.y / CELL, z: q.z }));
    // The server's hit size: within PLAYER.radius + 3 px across, and 2.6 above or below chest height.
    const BR = (PLAYER.radius + 3) / CELL, B_LO = 1.8 - 2.6, B_HI = 1.8 + 2.6;
    let hit = null;
    for (let t = 0, step = 0.25; t < 160; t += step) {
      const wx = o.x + d.x * t, wy = o.y + d.y * t, sx = wx, sy = -(o.z + d.z * t);
      const along = (sx - mx) * fx + (sy - my) * fy;
      if (along < 1) continue;                                       // still behind or beside you
      const R = Math.hypot(sx - mx, sy - my);
      if (R >= maxR) { hit = { x: sx, y: sy, h: wy, R }; break; }
      const ci = cellIndex(w, sx * CELL, sy * CELL);
      if (ci < 0) { hit = { x: sx, y: sy, h: wy, R }; break; }
      if (wy <= Math.min(groundAt(w, ci), 20) + 0.05 || (w.upper && w.upper[ci] && wy <= w.upper[ci] && wy >= w.upper[ci] - 0.6)) { hit = { x: sx, y: sy, h: Math.max(wy, 0.4), R }; break; }
      // A body under the crosshair (or just over its head, up close): aim at its middle.
      const b = bodies.find(b => Math.hypot(b.x - sx, b.y - sy) < BR && wy > b.z + B_LO && wy < b.z + B_HI);
      if (b) { hit = { x: b.x, y: b.y, h: Math.max(b.z + 1, Math.min(b.z + 3, wy)), R: Math.hypot(b.x - mx, b.y - my), body: true }; break; }
    }
    if (!hit || hit.R < 2.2) return null;                           // right on top of you: plain camera aim
    const sl = (hit.h - h0 + 0.0016 * hit.R * hit.R) / hit.R;
    return { yaw: Math.atan2(hit.y - my, hit.x - mx), pitch: Math.max(-0.7, Math.min(0.9, Math.atan(sl))), x: hit.x * CELL, y: hit.y * CELL, h: hit.h, body: !!hit.body };
  }

  /** Enemies on screen for touch aim assist: client-pixel position plus the yaw/pitch that hits them. */
  assistTargets() {
    const last = this.snaps[this.snaps.length - 1];
    if (!last || !this.cam) return [];
    const w = this.engine.getRenderWidth(), h = this.engine.getRenderHeight(), k = (this.canvas.clientWidth || w) / w;
    const r = this.canvas.getBoundingClientRect(), vp = this.cam.viewport.toGlobal(w, h), tm = this.scene.getTransformMatrix();
    const out = [];
    for (const [id, p] of last.players) {
      const info = this.infos.get(id);
      if (!info || info.team === this.myTeam || p.life <= 0 || p.hidden) continue;
      const dx = p.x - this.me.x, dy = p.y - this.me.y, d = Math.hypot(dx, dy);
      if (d < 12 || d > 300 || this.cantSee(p)) continue;
      const sp = B.Vector3.Project(new B.Vector3(toX(p.x), (p.z || 0) + 2.4, toZ(p.y)), B.Matrix.Identity(), tm, vp);
      if (sp.z < 0 || sp.z > 1) continue;                                   // behind the camera
      // The view pitch that puts the crosshair on their chest: the line from your eyes through the
      // crosshair (which sits on the dart's path 22 cells out) has to pass through it. Feet-to-feet
      // angle, as before, pulled high or low on decks and ramps.
      const u = Math.max(1, d / CELL), slope = ((p.z || 0) - (this.me.z || 0) + 1.8 - EYE) / Math.max(0.5, u - 0.3);
      const pitch = Math.atan((slope * 21.7 + EYE + 0.0016 * 22 * 22 - 1.8) / 22);
      out.push({ sx: r.left + sp.x * k, sy: r.top + sp.y * k, yaw: Math.atan2(dy, dx), pitch });
    }
    return out;
  }

  /** Is this player behind something from where I stand? The same height-aware check the bots use. */
  cantSee(p) {
    return sightBlocked(this.world, this.me.x, this.me.y, (this.me.z || 0) + 1.8, p.x, p.y, (p.z || 0) + 1.8);
  }

  /** Light mobile aim assist: nudge toward a visible enemy close to where you're aiming. */
  aimAssist(a) {
    const last = this.snaps[this.snaps.length - 1];
    if (!last) return a;
    let best = null, bestScore = Infinity;
    for (const [id, p] of last.players) {
      const info = this.infos.get(id);
      if (!info || info.team === this.myTeam || p.life <= 0 || p.hidden) continue;
      const dx = p.x - this.me.x, dy = p.y - this.me.y, d = Math.hypot(dx, dy);
      if (d > 260) continue;
      let off = Math.atan2(dy, dx) - a;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) > 0.45) continue;           // ~26 degrees
      // Height counts: someone on a deck above or the street below isn't "near the crosshair" just
      // because they line up on the map. And never pull toward anyone behind a wall.
      const up = Math.abs(Math.atan2((p.z || 0) - (this.me.z || 0), Math.max(1, d / CELL)) - (this.me.aimPt ?? 0));
      if (up > 0.4 || this.cantSee(p)) continue;
      const score = Math.abs(off) + up * 0.8 + d / 2000;
      if (score < bestScore) { bestScore = score; best = off; }
    }
    // Settings: Off / Low / Medium (share of the gap closed per tick). It used to close 35% a tick,
    // which on a controller felt like a lock-on.
    const pull = { off: 0, low: 0.12, medium: 0.25 }[this.assistLevel ?? (this.assistLevel = loadAssist())] ?? 0.12;
    return best === null ? a : a + best * pull;
  }

  groundPoint(sx, sy) {
    const ray = this.scene.createPickingRay(sx, sy, B.Matrix.Identity(), this.cam);
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const t = -ray.origin.y / ray.direction.y;
    if (t < 0) return null;
    return ray.origin.add(ray.direction.scale(t));
  }

  /** Where to draw me this frame: the predicted position, eased between 30 Hz ticks so it glides at any refresh rate. */
  meDraw() {
    const b = this.tickBack, me = this.me;
    const u = b ? 1 - Math.min(1, (clockNow() - (this.tickAt || 0)) * TICK_RATE / 1000) : 0;
    return { x: me.x + this.renderOffset.x + (b ? b.x * u : 0), y: me.y + this.renderOffset.y + (b ? b.y * u : 0), z: (me.z || 0) + (b ? b.z * u : 0) };
  }

  /** Apply one input to my local copy (prediction). Uses the shared movement code. */
  predictStep(inp) {
    const p = this.me;
    if (!p.alive) return;
    stepMoveState(this.world, p, inp);
    stepMovement(this.world, p, inp);
    ejectFromWalls(this.world, p);
  }

  // ------------------------------------------------------------------ frame
  frame() {
    const now = clockNow();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time = (this.time || 0) + dt;

    // (Input + prediction run on their own 30 Hz clock: see inputTick.)
    // Ease out prediction corrections.
    const k = Math.min(1, dt * 10);
    this.renderOffset.x -= this.renderOffset.x * k;
    this.renderOffset.y -= this.renderOffset.y * k;

    this.stepDrying(now);
    if (this.paintDirty) { this.arena.paintTex.update(this.paintData); this.paintDirty = false; }
    for (const m of this.arena.gooMats) m.setFloat('time', this.time);
    for (const l of this.arena.live) {
      if (l.tick) l.tick(this.time);
      else if ((this.liveT = (this.liveT || 0) + dt) > 0.25) { l.draw(l.tex.getContext(), this.time); l.tex.update(); }
    }
    if (this.liveT > 0.25) this.liveT = 0;

    this.renderPlayers(now, dt);
    this.renderProjectiles(now);
    this.renderLocalDarts(now);
    this.renderItem();
    this.updateCamera(dt);
    this.fadeOccluders(dt);
    this.updateHud(dt);
    this.adaptQuality(dt);
    this.scene.render();
  }

  interp(now) {
    const t = now - INTERP_MS;
    const s = this.snaps;
    if (!s.length) return null;
    let i = s.length - 1;
    while (i > 0 && s[i - 1].t > t) i--;
    const b = s[i], a = s[Math.max(0, i - 1)];
    const f = b.t === a.t ? 1 : Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
    return { a, b, f };
  }

  renderPlayers(now, dt) {
    const ip = this.interp(now);
    if (!ip) return;
    const { a, b, f } = ip;
    this.nameTags ||= new Map();
    for (const [id, info] of this.infos) {
      let view = this.puppets.get(id);
      if (!view) { if (!this.modelsReady) continue; view = this.makePuppetView(id, info); }
      const pb = b.players.get(id), pa = a.players.get(id) || pb;
      if (!pb) continue;
      let x, y, ang, form = pb.form, alive = pb.life > 0, hidden = pb.hidden;
      if (hidden && view.lx !== undefined) { x = view.lx; y = view.ly; }
      if (id === this.myId && this.me.alive) {
        const md = this.meDraw(); x = md.x; y = md.y; view.mz = md.z; ang = this.me.a; form = this.me.form; alive = true; hidden = 0;
      } else {
        if (pb.hidden) { x = view.lx ?? pb.x; y = view.ly ?? pb.y; }
        else if (pa.hidden) { x = pb.x; y = pb.y; }
        else { x = lerp(pa.x, pb.x, f); y = lerp(pa.y, pb.y, f); }
        ang = lerpAng(pa.a, pb.a, f);
      }
      // Moving, held for a beat so the facing and gait never twitch between frames.
      const stepLen = Math.hypot(x - (view.lx ?? x), y - (view.ly ?? y));
      view.moveHold = stepLen > 0.05 ? 0.12 : Math.max(0, (view.moveHold || 0) - dt);
      const moving = view.moveHold > 0;
      const mvAng = stepLen > 0.05 ? lerpAng(view.mvAng ?? Math.atan2(y - view.ly, x - view.lx), Math.atan2(y - view.ly, x - view.lx), 1 - Math.exp(-dt * 16)) : (view.mvAng ?? ang);
      if (!hidden) { view.lx = x; view.ly = y; }
      view.mvAng = mvAng;

      // Swimmers slipping out of sight fade away instead of blinking out. Other kids standing
      // between the camera and you go see-through so they never block your view.
      let goal = hidden ? 0 : 1;
      if (!hidden && id !== this.myId && this.cam && this.me?.alive) {
        const cx = this.cam.position.x, cz = this.cam.position.z, mx = toX(this.me.x), mz = toZ(this.me.y);
        const vx = mx - cx, vz = mz - cz, L2 = vx * vx + vz * vz || 1, px = toX(x) - cx, pz = toZ(y) - cz;
        const t = (px * vx + pz * vz) / L2, side = Math.abs(px * vz - pz * vx) / Math.sqrt(L2);
        if (t > -0.1 && t < 1.15 && side < 3.2) goal = 0.28;
      }
      view.vis = lerp(view.vis ?? 1, goal, Math.min(1, dt * 10));
      if (!hidden && alive && (view.vis ?? 1) < 0.2 && !view.wasHidden) view.vis = 1;
      view.wasHidden = hidden;
      const vis = view.vis;
      if (vis < 0.98 || view.lastVis < 0.98) for (const m of view.p.parts) m.visibility = vis;
      view.lastVis = vis;
      const show = alive && vis > 0.03;
      if (id === this.myId && this.aimLine) {
        const on = false;                                  // the screen crosshair does this job now
        this.aimLine.setEnabled(on);
        if (on) { this.aimLine.position.set(toX(x), 0.12, toZ(y)); this.aimLine.rotation.y = Math.atan2(Math.cos(ang), -Math.sin(ang)); }
      }
      if (!alive && view.stuck?.length) { for (const d of view.stuck) d.dispose(); view.stuck.length = 0; }
      view.p.root.setEnabled(show);
      view.shadow.setEnabled(show);
      if (!show) { this.setTag(id, null); continue; }
      const pz = id === this.myId && this.me.alive ? view.mz ?? (this.me.z || 0) : lerp(pa.z || 0, pb.z || 0, f);
      const ci = cellIndex(this.world, x, y), surf = ci < 0 ? 0 : Math.min(standAt(this.world, ci, pz), 20);
      view.p.root.position.set(toX(x), pz, toZ(y));
      view.shadow.position.set(toX(x), surf + 0.06, toZ(y));
      { const up = Math.max(0, pz - surf), k = 1 / (1 + up * 0.22); view.shadow.scaling.set(k, 1, k); view.shadow.visibility = Math.max(0.35, 1 - up * 0.12); }   // jump: the shadow shrinks and fades, the gap tells you the height
      const wasAir = view.air;
      view.air = pz > surf + 0.25;
      // Landing from a real drop: a little ring of dust at your feet.
      if (view.air) view.airTop = Math.max(view.airTop ?? pz, pz);
      else if (wasAir) { if ((view.airTop ?? 0) - surf > 0.9 && !this.reducedMotion) this.puff(this.dustPs, new B.Vector3(toX(x), surf + 0.2, toZ(y)), 7); view.airTop = undefined; }

      if (false) {          // no wet wakes with foam darts
        view.wakeT = (view.wakeT || 0) + dt;
        if (view.wakeT >= 0.08) { view.wakeT = 0; this.wake(info.team, x, y, surf); }
      }
      const mine = id === this.myId;
      const ally = info.team === this.myTeam;
      // Movement state: 0 on foot, 1 sprinting, 2 Sugar Rush, 3 climbing.
      const imp = true;
      view.form = form;
      view.p.tilt.setEnabled(true);
      view.p.newtNode.setEnabled(false);
      view.p.subNode.setEnabled(false);
      if (view.frog) view.frog.setEnabled(!!pb.frog);
      if (pb.frog) {
        if (!view.frog) { view.frog = buildFrog(this.scene, this.colors[info.team], this.charMat); view.frog.parent = view.p.root; }
        view.p.tilt.position.y = 3.2;
      } else view.p.tilt.position.y = 0;

      // Sprinting and sliding face where you're going; otherwise you face where you aim.
      // Face where you run (no moonwalking); turn to aim when shooting or standing still.
      // Holding aim, or shot in the last 0.6 s: keep facing the aim and strafe/back-pedal (legs use the
      // sidestep pose), so tap-firing while moving doesn't spin the body back and forth every shot.
      const shooting = mine0 => (mine0 ? this.isFiring() : !!pb.firing);
      if (shooting(id === this.myId)) view.lastShotAt = now;
      const holdAim = (id === this.myId && this.aiming) || now - (view.lastShotAt || -1e9) < 600;
      const faceAng = form === 1 || form === 2 || (moving && !holdAim) ? mvAng : ang;
      const ry = Math.atan2(Math.cos(faceAng), -Math.sin(faceAng));
      // Turn smoothly (fast enough that aiming still feels instant) and remember how fast we turned.
      const prevRy = view.ry ?? ry;
      // Aiming turns stay crisp; turning to face a new running direction swings round more naturally.
      const aimingTurn = faceAng === ang && holdAim;
      view.holdAim = holdAim && form !== 1 && form !== 2;
      view.aimPt = id === this.myId ? (this.me.aimPt ?? this.pitch ?? 0) : (pb.pt || 0);
      view.ry = lerpAng(prevRy, ry, 1 - Math.exp(-dt * (aimingTurn ? 22 : 11)));
      view.turnRate = lerp(view.turnRate || 0, Math.atan2(Math.sin(view.ry - prevRy), Math.cos(view.ry - prevRy)) / Math.max(dt, 1e-3), Math.min(1, dt * 8));
      view.p.root.rotation.y = view.ry;
      // Legs head where you're going while the chest stays on the aim. Going mostly backwards, the
      // legs face forward and the run cycle plays in reverse (a back-pedal), never a sideways glide.
      if (view.p.legs) {
        const wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
        let goal = 0, back = false;
        if (moving && (view.spd || 0) > 12 && !view.air && form === 0) {
          const rel = wrap(Math.atan2(Math.cos(mvAng), -Math.sin(mvAng)) - view.ry);
          back = Math.abs(rel) > 1.75 && (view.back ? true : Math.abs(rel) > 1.95);
          goal = back ? wrap(rel - Math.PI) : rel;
        }
        view.back = back;
        view.legYaw = lerpAng(view.legYaw || 0, goal, 1 - Math.exp(-dt * 12));
        view.p.legs(view.legYaw);
      }
      // Velocity relative to where we're facing: forward/back and sideways (px/s, smoothed).
      const vxNow = (x - (view.px ?? x)) / Math.max(dt, 1e-3), vyNow = (y - (view.py ?? y)) / Math.max(dt, 1e-3);
      view.vxs = lerp(view.vxs || 0, Math.abs(vxNow) > 400 ? 0 : vxNow, Math.min(1, dt * 10));
      view.vys = lerp(view.vys || 0, Math.abs(vyNow) > 400 ? 0 : vyNow, Math.min(1, dt * 10));
      const fwdNow = view.vxs * Math.cos(ang) + view.vys * Math.sin(ang);
      view.accel = lerp(view.accel || 0, (fwdNow - (view.fwd ?? fwdNow)) / Math.max(dt, 1e-3), Math.min(1, dt * 6));
      view.fwd = fwdNow;
      view.side = -view.vxs * Math.sin(ang) + view.vys * Math.cos(ang);
      // Bouncy walk, puffer inflates when firing, jaw flaps while firing.
      const t = this.time + id;
      view.jaw = lerp(view.jaw || 0, (mine ? this.isFiring() : pb.firing) ? 0.5 + 0.25 * Math.sin(t * 28) : 0, Math.min(1, dt * 14));
      view.p.jawPivot.rotation.x = view.jaw;
      view.reloading = mine ? (this.trig ? this.trig.reload > 0 : this.me.reloadPct > 0) && !(this.me.giantSecs > 0)
        : !!view.reloadAt && performance.now() - view.reloadAt < 2200;
      this.animateBody(view, info, imp, moving, mine ? this.isFiring() : !!pb.firing, dt, t, view.spd || 0);
      // Hit: a quick white flash and a squish (cheap: an overlay colour on the body meshes).
      if (view.hitT > 0 || view.flashOn) {
        view.hitT = Math.max(0, (view.hitT || 0) - dt * 6);
        const on = view.hitT > 0.02;
        for (const m of view.p.parts) if (m && m.renderOverlay !== undefined) { m.renderOverlay = on; if (on) { m.overlayColor = B.Color3.White(); m.overlayAlpha = 0.55 * view.hitT; } }
        view.flashOn = on;
        const q = view.hitT * 0.12; view.p.tilt.scaling.x *= 1 + q; view.p.tilt.scaling.z *= 1 + q; view.p.tilt.scaling.y *= 1 - q;
      }
      // Ground speed measured over a short window: positions arrive in ticks, so frame-to-frame speed flickers.
      view.sAcc = (view.sAcc || 0) + Math.min(60, Math.hypot(x - (view.px ?? x), y - (view.py ?? y))); view.tAcc = (view.tAcc || 0) + dt;
      if (view.tAcc >= 0.13) { view.spd = lerp(view.spd || 0, view.sAcc / view.tAcc, 0.7); view.sAcc = 0; view.tAcc = 0; }
      view.px = x; view.py = y;
      // Bubble shield & buff glow.
      view.bubble.setEnabled(!!pb.bubble);
      if (pb.bubble) view.bubble.position.set(toX(x), 2.5, toZ(y));
      view.big = lerp(view.big || 1, pb.giant ? 1.3 : 1, Math.min(1, dt * 6));
      view.p.tilt.scaling.setAll(view.big);
      view.glow.setEnabled(!!pb.buff || !!pb.giant);
      if (pb.buff || pb.giant) { view.glow.position.set(toX(x), 0.1, toZ(y)); view.glow.rotation.y = t * 2; }
      // Footprints in the paint (walking only).
      if (imp && !view.air && this.prints) {
        view.stepAcc = (view.stepAcc || 0) + Math.min(30, Math.hypot(x - (view.fpx ?? x), y - (view.fpy ?? y)));
        view.fpx = x; view.fpy = y;
        if (view.stepAcc > 12) {
          view.stepAcc = 0; view.foot = !view.foot;
          if (false) this.footprint(x, y, surf, view.mvAng ?? ang, view.foot ? 1 : -1);
        }
      }
      this.setTag(id, view, x, y, pb, info, mine);
    }
    this.declutterTags();
  }

  /** Nameplates: far ones fade, and when several overlap only the nearest keeps its name. */
  /**
   * Show only the names that matter: on screen, close to you or the crosshair (or a zombie in
   * Swamp Things), not overlapping one already shown, and at most 8 at once on phones and low
   * quality (14 otherwise). Zombies go first, then nearest. Classes only change when the answer
   * changes, and a tag's width is measured once, so this costs no layout work per frame.
   */
  declutterTags() {
    const w = this.engine.getRenderWidth() / this.dpr, h = this.engine.getRenderHeight() / this.dpr;
    const cx = w * 0.5, cy = h * 0.45;
    const maxShown = (this.touch?.active || this.quality === 'low') ? 8 : 14;
    const setQuiet = (tag, q) => { if (tag._quiet !== q) { tag._quiet = q; tag.classList.toggle('quiet', q); } };
    const list = [];
    for (const tag of this.nameTags.values()) {
      if (!tag._show || tag._sx === undefined) continue;
      if (tag._sx < -80 || tag._sx > w + 80 || tag._sy < -60 || tag._sy > h + 60) { setQuiet(tag, true); continue; }
      list.push(tag);
    }
    list.sort((a, b) => (b._hot - a._hot) || (a._d - b._d));
    const kept = [];
    for (const tag of list) {
      const near = tag._hot || tag._d < 150 || Math.hypot(tag._sx - cx, tag._sy - cy) < 95;
      if (!tag._w) tag._w = tag.offsetWidth;   // names never change, so measure once
      const padX = Math.max(68, (tag._w || 64) * 0.55);
      const padY = tag.querySelector('.bubble.show') ? 44 : 26;
      const hit = kept.some(k => Math.abs(k._sx - tag._sx) < padX && Math.abs(k._sy - tag._sy) < padY);
      const showName = near && !hit && kept.length < maxShown;
      setQuiet(tag, !showName);
      if (showName) kept.push(tag);
    }
  }

  /** Trailer recording: advance exactly one tick (input, game step, rendered frame). */
  clipTick() {
    window.__splatNow = (window.__splatNow || 0) + 1000 / TICK_RATE;
    this.inputTick();
    window.__splatLocal?.match.step();
    this.frame();
  }

  inputTick() {
    if (this.state !== 'play') return;   // frozen during the countdown
    try {
      const inp = this.readInput();
      this.net.send(inp);
      if (this.havePos) {
        const prevForm = this.me.form, bx = this.me.x, by = this.me.y, bz = this.me.z || 0;
        this.predictStep(inp); this.pending.push(inp); this.moveSounds(prevForm, inp);
        this.predictFire(inp);
        // Remember this tick's step so frames in between can glide along it (see meDraw).
        const sx = bx - this.me.x, sy = by - this.me.y;
        this.tickBack = sx * sx + sy * sy < 30 * 30 ? { x: sx, y: sy, z: bz - (this.me.z || 0) } : null;
        this.tickAt = clockNow();
      }
      if (this.pending.length > INPUT_HISTORY) this.pending.shift();
      this.tutorial?.onInput?.(inp, this);
    } catch (err) { console.error(err); }
  }

  /** Little movement sounds: dive/surface, swim bubbles, footsteps, wall squeaks. */
  moveSounds(prevForm, inp) {
    const me = this.me, a = this.audio;
    if (!a || !me.alive) return;
    const under = paintUnder(this.world, me);
    const own = under === me.team + 1;
    if (inp.j && me.vz > 0.5) a.jump?.();
    const moving = Math.hypot(me.vx || 0, me.vy || 0) > 0.5;
    this.stepT = (this.stepT || 0) + 1;
    const w = this.world, ci = Math.floor(me.y / CELL) * w.w + Math.floor(me.x / CELL);
    void own; void ci; void w;
    if (me.form === 2 && this.stepT % 3 === 0) a.step(false);                         // quick patter of a Sugar Rush
    if (me.climb && this.stepT % 6 === 0) a.squeak();                                  // scrambling up a wall
    if ((me.form === 0 || me.form === 1) && moving && this.stepT % (me.form === 1 ? 6 : 9) === 0 && under) a.step(true);   // footsteps
  }

  /** Walk cycle, arm swing, recoil, breathing and waddle: puppets feel alive instead of sliding. */
  animateBody(view, info, imp, moving, firing, dt, t, speed) {
    const p = view.p, L = p.limbs, k = Math.min(1, dt * 12);
    const footless = false;
    // Faces: a wince when a dart lands, a cheer after a tag, a squint down the sights, and blinking.
    if (p.face) {
      p.face.set((view.hitT || 0) > 0.25 ? 'hit' : (view.cheerUntil || 0) > performance.now() ? 'cheer' : firing || view.holdAim ? 'aim' : 'idle');
      p.face.tick(dt);
    }
    // Modelled characters: pick the right skeletal animation for what the player is doing.
    if (p.anim) {
      const zv = view.zv || 0;
      if (view.form === 2) p.anim('sprint', 2.7);                              // Sugar Rush: legs going flat out
      else if (view.form === 3) p.anim('walk', 1.7);                          // scrambling up a wall
      else if (view.form === 1 && !view.air) p.anim('sprint', RUN_RATE(speed));
      else if (view.air) p.anim(zv >= 0 ? 'jump' : 'fall', 1, false);
      else if ((view.cheerUntil || 0) > performance.now() && (view.gait || 0) === 0 && !firing) p.anim('emote-yes', 1.25);
      else {
        // Gait from smoothed ground speed, with a little slack so it never flickers between cycles.
        const g = view.gait || 0;
        view.gait = speed > (g === 2 ? 30 : 40) ? 2 : speed > (g ? 6 : 12) ? 1 : 0;
        const dir = view.back ? -1 : 1;                                      // back-pedal: the cycle runs backwards
        if (view.gait === 2) p.anim('sprint', dir * RUN_RATE(speed));
        else if (view.gait === 1) p.anim('walk', dir * WALK_RATE(speed));
        else if (firing) p.anim('holding-right-shoot', 1.4);
        else p.anim('idle');
      }
      view.recoil = Math.max(0, (view.recoil || 0) - dt * 7);
      // Reloading: blaster tipped down across the body with a little shake as the darts go in.
      // The gun arm is its own layer, so it stays on target through a jump and on landing.
      if (view.reloading) p.aim?.(true, -0.62 + Math.sin(t * 15) * 0.07);
      else {
        // Blaster up and pointing ahead whenever you are on your feet: held at the ready when not
        // shooting, so it never swings out to the side with the run. Only a flat-out sprint or a
        // cheer lets the arm go.
        const shooting = firing || view.holdAim || view.recoil > 0.05;
        const loose = view.form === 1 || view.form === 2 || ((view.cheerUntil || 0) > performance.now() && !firing);
        p.aim?.(shooting || !loose, shooting ? view.aimPt + view.recoil * 0.22 : (view.aimPt || 0) * 0.5 - 0.12);
      }   // each shot kicks the blaster up
    }
    // Walk phase advances with actual ground speed (px/s), so steps match movement.
    const pace = moving ? Math.min(1.6, speed / 90) : 0;
    view.walk = (view.walk || 0) + dt * 13 * pace;
    view.pace = lerp(view.pace || 0, pace > 0.05 ? 1 : 0, k);
    const s = Math.sin(view.walk), a = view.pace;
    // Body: bob on each step, lean into the run, waddle side to side, breathe when idle.
    const breath = Math.sin(t * 2.4) * 0.03 * (1 - a);
    const pm = p.anim ? 0 : 1;          // modelled characters already bob and sway in their animations
    p.tilt.position.y += Math.abs(s) * 0.26 * a * (p.anim ? 0.5 : 1) + (footless ? Math.sin(t * 3) * 0.15 : 0);   // a springy bob on every step
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    // Lean into the run, back when braking or backpedaling; bank into turns and sidesteps.
    const fwdLean = clamp((view.fwd || 0) / 140, 1) * 0.2 + clamp((view.accel || 0) / 900, 1) * 0.1;
    const sideLean = clamp((view.side || 0) / 140, 1) * -0.14 - clamp((view.turnRate || 0) / 9, 1) * 0.12;
    // Sugar Rush: head-down lean into the burst. Climbing: lean into the wall.
    const poseLean = view.form === 2 ? 0.3 : view.form === 3 ? 0.35 : fwdLean;
    const flinch = Math.max(0, view.hitT || 0);                                   // a dart landed: rock back and twist away for a moment
    p.tilt.rotation.x = lerp(p.tilt.rotation.x, poseLean, view.form === 2 ? Math.min(1, dt * 16) : k) - (view.recoil || 0) * 0.05 - flinch * 0.16;   // and rocks the body back a touch
    view.bank = lerp(view.bank || 0, sideLean, k);
    // Weight shift when idle; waddle + hip sway when walking.
    const idleSway = (1 - a) * Math.sin(t * 0.9 + view.p.seed) * 0.035;
    p.tilt.rotation.z = s * 0.07 * a * pm + view.bank + idleSway * pm + (footless ? Math.sin(t * 2.2) * 0.05 : 0) + flinch * 0.1 * (view.p.seed % 2 < 1 ? 1 : -1);
    p.tilt.rotation.y = Math.cos(view.walk) * (0.12 + 0.08 * Math.min(1, pace / 1.2)) * a * pm;   // shoulders twist against the hips
    // Head stays steadier than the body and glances around when idle.
    if (L.head) {
      L.head.rotation.x = -p.tilt.rotation.x * 0.6 + Math.sin(view.walk * 2) * 0.03 * a;
      L.head.rotation.z = -p.tilt.rotation.z * 0.5;
      const look = (1 - a) * Math.max(-1, Math.min(1, Math.sin(t * 0.37 + view.p.seed) * 2.2)) * 0.28;
      L.head.rotation.y = lerp(L.head.rotation.y, -p.tilt.rotation.y * 0.8 + look + clamp((view.side || 0) / 160, 1) * 0.25, k);
    }
    // Stretch on take-off, squash on landing.
    if (view.air && !view.wasAir) view.stretch = 1;
    if (!view.air && view.wasAir) view.land = 1;
    view.wasAir = view.air;
    view.stretch = Math.max(0, (view.stretch || 0) - dt * 4);
    view.land = Math.max(0, (view.land || 0) - dt * 5);
    const puff = 1;
    view.puff = lerp(view.puff || 1, puff, Math.min(1, dt * 10));
    const sq = 1 - view.land * 0.28 + view.stretch * 0.17;
    p.tilt.scaling.set(view.puff * (1 + (1 - sq) * 0.6), view.puff * (1 + breath - Math.abs(s) * 0.04 * a) * sq, view.puff * (1 + (1 - sq) * 0.6));
    // ---- Limbs: every joint eases toward a target pose, so motion stays loose and springy.
    const ease = (m, ax, target, rate = 14) => { if (m) m.rotation[ax] = lerp(m.rotation[ax], target, Math.min(1, dt * rate)); };
    const c = Math.cos(view.walk), run = Math.min(1, pace / 1.2);          // run: 0 walk .. 1 sprint
    const stride = (0.62 + 0.38 * run) * a, back = (view.fwd || 0) < -20 ? 0.6 : 1;
    let hipL = s * stride * back, hipR = -s * stride * back;
    // Knees: fold high on the forward swing, stay soft on the planted leg (never locked straight).
    let kneeL = a * (0.22 + (0.95 + 0.45 * run) * Math.max(0, -c)), kneeR = a * (0.22 + (0.95 + 0.45 * run) * Math.max(0, c));
    // Arms: opposite the legs, pumping harder at speed, elbows flexing through the swing.
    let shL = -s * (0.5 + 0.45 * run) * a + Math.sin(t * 1.7 + view.p.seed) * 0.05 * (1 - a);
    let elL = -0.14 - a * (0.75 + 0.35 * run) - a * 0.35 * Math.max(0, s);
    let shR = (firing ? -0.18 * Math.abs(Math.sin(t * 22)) : 0) + s * (firing ? 0.08 : 0.3 + 0.2 * run) * a;
    let elR = firing ? -0.08 : -0.1 * a - a * 0.25 * Math.max(0, -s);
    let liftL = Math.max(0, -s) * (0.22 + 0.16 * run) * a, liftR = Math.max(0, s) * (0.22 + 0.16 * run) * a;
    // Sidestepping: legs cross and open sideways instead of only swinging front to back.
    const sideAmt = Math.max(-1, Math.min(1, (view.side || 0) / 120));
    const splay = Math.abs(sideAmt) * 0.22 * Math.abs(s);
    // In the air: rise = knees tucked, arm thrown up; fall = legs reach for the ground, arm out for balance.
    const zNow = p.root.position.y; view.zv = lerp(view.zv || 0, (zNow - (view.zPrev ?? zNow)) / Math.max(dt, 1e-3), Math.min(1, dt * 12)); view.zPrev = zNow;
    if (view.air) {
      const up = Math.max(0, Math.min(1, view.zv / 8)), down = Math.max(0, Math.min(1, -view.zv / 8));
      hipL = -0.9 * up - 0.25 * down; hipR = -0.55 * up + 0.15 * down;
      kneeL = 1.5 * up + 0.35 * down; kneeR = 1.1 * up + 0.2 * down;
      shL = -2.2 * up - 1.1 * down; elL = -0.5 * up - 0.2 * down;
      shR += -0.25 * up; liftL = liftR = 0;
      p.tilt.scaling.y *= 1 + 0.07 * up;
    }
    // Landing: knees soak it up for a moment.
    if (view.land > 0) { kneeL += view.land * 0.9; kneeR += view.land * 0.9; hipL -= view.land * 0.45; hipR -= view.land * 0.45; elL -= view.land * 0.4; }
    if (L.tail) L.tail.rotation.y = Math.sin(t * 2.6 + view.p.seed) * 0.16 + s * 0.22 * a;
    ease(L.footL, 'x', hipL, 18); ease(L.footR, 'x', hipR, 18);
    for (const [m, lift, sign] of [[L.footL, liftL, -1], [L.footR, liftR, 1]]) {
      if (!m) continue;
      m.baseZ ??= m.rotation.z;                       // the built-in stance (feet apart)
      m.position.y = lerp(m.position.y, lift, k);
      m.rotation.z = m.baseZ + sign * splay;
    }
    ease(L.shinL, 'x', kneeL, 18); ease(L.shinR, 'x', kneeR, 18);
    ease(L.armL, 'x', shL, 16); ease(L.foreL, 'x', elL, 16);
    ease(L.armR, 'x', shR, 20); ease(L.foreR, 'x', elR, 15);
    // Shoulders roll a little with the stride; arms hang slightly away from the body when sprinting.
    ease(L.armL, 'z', -0.06 - 0.1 * run * a, 10); ease(L.armR, 'z', 0.04 * run * a, 10);
    // Idle fidget every few seconds: a little hop of the shoulders.
    const fidget = !moving && !firing ? Math.max(0, Math.sin(t * 0.7 + view.p.seed) - 0.97) * 6 : 0;
    p.tilt.position.y += fidget * 0.4;
  }

  isFiring() {
    if (!this.me.alive || this.me.form !== 0) return false;
    const t = this.touch.peek();
    return this.mouse.down || this.keys.has(this.binds.fire2) || (t.active && (t.firing || (this.autoFire && t.aiming))) || !!this.padFire;
  }

  makePuppetView(id, info) {
    const p = buildModelPuppet(this.scene, {
      char: info.char, teamColor: this.colors[info.team], gear: info.main, id, material: this.charMat, outfit: this.init.outfit,
      hat: info.hat, wrap: info.wrap, recolor: SHOP_ITEMS['outfit:' + info.outfit]?.colors, gauge: id === this.myId,
      pet: this.quality === 'low' ? null : info.pet, teamKit: this.rules !== 'ffa' && this.rules !== 'infected',
    });
    const parts = p.parts;
    if (id === this.myId) p.marker?.setEnabled(false);          // you know which one is you; it only sat under the crosshair
    if (info.zombie) for (const m of parts) { m.renderOverlay = true; m.overlayColor = new B.Color3(0.42, 0.85, 0.25); m.overlayAlpha = 0.42; }
    // Characters are always drawn (no off-screen culling guesses = no flicker).
    for (const m of parts) { m.alwaysSelectAsActiveMesh = true; m.isPickable = false; }
    p.parts = parts;
    // Outlines cost a second draw of each piece: every piece on strong devices, just body and head otherwise.
    // Enemies wear a rim in their team colour so they don't get lost against the bright scenery.
    // Teammates and you stay plain: the rim itself means "not one of yours".
    const outlined = info.team !== this.myTeam && id !== this.myId && !info.zombie && p.body ? [p.body] : [];
    if (!this.outlinesOff) for (const m of outlined) { m.renderOutline = true; m.outlineWidth = 0.05; m.outlineColor = B.Color3.FromHexString(this.colors[info.team] || '#ff3d8b'); }
    if (this.ultra) for (const m of parts) this.ultra.addCaster(m);
    const shadow = B.MeshBuilder.CreateGround('shadow' + id, { width: 4.6, height: 4.6 }, this.scene);
    shadow.material = this.charShadowMat; shadow.isPickable = false;
    const bubble = B.MeshBuilder.CreateSphere('bubble' + id, { diameter: (SPECIALS.bubble.radius * 2) * U, segments: 16 }, this.scene);
    const bm = new B.StandardMaterial('bubMat' + id, this.scene);
    bm.diffuseColor = B.Color3.FromHexString(this.colors[info.team]); bm.alpha = 0.22; bm.emissiveColor = bm.diffuseColor.scale(0.6);
    bm.emissiveFresnelParameters = new B.FresnelParameters(); bm.emissiveFresnelParameters.bias = 0.2; bm.emissiveFresnelParameters.power = 2;
    bubble.material = bm; bubble.isPickable = false; bubble.setEnabled(false);
    const glow = B.MeshBuilder.CreateTorus('glow' + id, { diameter: 4.2, thickness: 0.35, tessellation: 24 }, this.scene);
    const gm = new B.StandardMaterial('glowMat' + id, this.scene); gm.emissiveColor = B.Color3.FromHexString('#ffd23f'); gm.disableLighting = true; glow.material = gm;
    glow.setEnabled(false);
    const view = { p, shadow, bubble, glow };
    this.puppets.set(id, view);
    return view;
  }

  /** A comic-book pop at a player's head: damage numbers when you land a dart, a word when you tag them out. */
  popText(id, text, cls) {
    const tag = this.nameTags?.get(id); if (!tag || tag._sx === undefined || tag.style.display === 'none') return;
    const el = document.createElement('div');
    el.className = 'pop-text ' + cls; el.textContent = text;
    const j = cls === 'word' ? 0 : (Math.random() - 0.5) * 46;
    el.style.left = `${tag._sx + j}px`; el.style.top = `${tag._sy - 18}px`;
    el.style.setProperty('--rot', `${(Math.random() - 0.5) * 24}deg`);
    this.hudEls.tags.appendChild(el);
    setTimeout(() => el.remove(), cls === 'word' ? 900 : 650);
  }

  setTag(id, view, x, y, pb, info, mine) {
    let tag = this.nameTags.get(id);
    if (!view) { if (tag) tag.style.display = 'none'; return; }
    if (!tag) {
      tag = document.createElement('div');
      tag.className = 'nametag' + (info.team === this.myTeam ? ' ally' : ' enemy'); tag.style.setProperty('--tc', this.colors[info.team] || '#fff');
      tag.innerHTML = `<span class="nm"></span><span class="hp"><i></i></span>`;
      tag.querySelector('.nm').textContent = mine ? '' : info.name;
      this.hudEls.tags.appendChild(tag);
      this.nameTags.set(id, tag);
    }
    const pos = B.Vector3.Project(new B.Vector3(toX(x), 6.9, toZ(y)), B.Matrix.Identity(), this.scene.getTransformMatrix(),
      this.cam.viewport.toGlobal(this.engine.getRenderWidth(), this.engine.getRenderHeight()));
    const sx = pos.x / this.dpr, sy = pos.y / this.dpr;
    // A name that would land on the score panel is hidden: the panel wins that corner.
    const top = this.hudTopRect && performance.now() - this.hudTopAt < 2000 ? this.hudTopRect : (this.hudTopAt = performance.now(), this.hudTopRect = this.hud.querySelector('.hud-top')?.getBoundingClientRect() || null);
    const under = !!top && sy < top.bottom + 14 && sx > top.left - 30 && sx < top.right + 30;
    // No reading names through walls: an enemy you can't see has no tag.
    const hiddenFoe = info.team !== this.myTeam && this.me.alive && this.cantSee({ x, y, z: pb.z || 0 });
    const show = pos.z > 0 && pos.z < 1 && !under && !hiddenFoe && !(pb.form === 1 && pb.sub && info.team !== this.myTeam);
    tag.style.display = show ? '' : 'none';
    tag._show = show && !mine; tag._sx = sx; tag._sy = sy; tag._d = Math.hypot(x - this.me.x, y - this.me.y);
    tag._hot = this.rules === 'infected' && !!pb.zombie;
    tag.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
    const max = maxHpFor(info.char);
    const hp = Math.max(0, Math.min(1, pb.hp / max));
    tag.querySelector('.hp').style.display = hp < 0.999 ? '' : 'none';
    tag.querySelector('.hp i').style.width = `${hp * 100}%`;
  }

  renderProjectiles(now) {
    const ip = this.interp(now);
    if (!ip) return;
    const { a, b, f } = ip;
    const prevMap = new Map(a.proj.map(p => [p[0], p]));
    const seen = new Set();
    this.ownHidden ||= new Set();
    for (const p of b.proj) {
      const [id, kind, x, y, team, z, hgt, owner, fseq] = p;
      seen.add(id);
      // My own darts are already on screen (predicted the moment I fired): skip the server's copy.
      if (this.ownHidden.has(id)) continue;
      let v = this.projViews.get(id);
      if (!v && owner && owner === this.myId) { const d = this.claimPredicted(fseq); if (d) { this.ownHidden.add(id); d.sid = id; continue; } }
      if (!v) {
        const tpl = this.projTemplates[kind]?.[team];
        if (!tpl) continue;
        const stream = kind === 'shot' || kind === 'stream' || kind === 'blob' || kind === 'lob' || kind === 'bubble';
        v = stream ? tpl.createInstance('pj' + id) : tpl.clone('pj' + id);
        v.setEnabled(true);
        v.born = now; v.fx = stream ? { team, kind } : null;
        if ((kind === 'shot' || kind === 'stream' || kind === 'blob') && this.streakTpl && this.quality !== 'low') {
          v.streak = this.streakTpl[team].createInstance('st' + id); v.streak.isPickable = false;
        }
        const shooter = owner ? this.puppets.get(owner) : null;
        if (shooter) shooter.recoil = Math.min(1.4, (shooter.recoil || 0) + (KICK[this.infos.get(owner)?.main] || 0.5));
        if ((kind === 'shot' || kind === 'stream') && now - (this.thwipT || 0) > 75 && this.me && Math.hypot(x - this.me.x, y - this.me.y) < 420) { this.thwipT = now; this.audio?.fire(kind, this.infos.get(owner)?.main); }
        this.projViews.set(id, v);
        if (kind === 'drop') { this.landingRing(team, x, y); if (now - (this.fallSnd || 0) > 600) { this.fallSnd = now; this.audio?.fall?.(); } }
        else if (kind !== 'stream' && kind !== 'shot') this.audio?.fire(kind);
      }
      const q = prevMap.get(id) || p;
      const px = lerp(q[2], x, f), py = lerp(q[3], y, f), pz = lerp(q[5] || 0, z || 0, f);
      const baseY = { shot: 1.8, stream: 1.8, blob: 1.8, bubble: 2.1, lob: 1.5, balloon: 0.3, beetle: 0, bowl: 0, firework: 1, drop: 0.3 }[kind] ?? 1;
      const lift = (kind === 'shot' || kind === 'stream' || kind === 'blob' || kind === 'lob') ? 0.5 * Math.max(0, 1 - (now - (v.born ?? now)) / 220) : 0;
      const ph = hgt ? lerp(q[6] || hgt, hgt, f) : 0;                         // dart height, smoothed between snapshots
      const nx = toX(px), ny = (ph || baseY) + pz * U + lift + (kind === 'bubble' ? Math.sin(now * 0.006 + id) * 0.35 : 0), nz = toZ(py);
      if (v.fx) {
        // Point along the flight path, stretch with speed and wobble like liquid.
        const dx = nx - v.position.x, dy = ny - v.position.y, dz = nz - v.position.z, hl = Math.hypot(dx, dz);
        if (v.fx.seen && hl > 0.01) { v.rotation.y = Math.atan2(dx, dz); v.rotation.x = Math.max(-0.9, Math.min(0.9, -Math.atan2(dy, hl))); }
        if (kind === 'bubble') { const wb = Math.sin(now * 0.012 + id * 1.3) * 0.1; v.scaling.set(1 + wb, 1 - wb, 1 + wb * 0.5); }
        else if (kind === 'lob') v.rotation.z += 0.15;                      // foam rockets spin; darts fly true
        v.fx.seen = true; v.fx.x = px; v.fx.y = py; v.fx.h = ny;
      }
      v.position.set(nx, ny, nz);
      if (v.streak) { v.streak.position.copyFrom(v.position); v.streak.rotation.copyFrom(v.rotation); }
      if (kind === 'bowl') v.rotation.x += 0.2;
      if (kind === 'balloon') v.rotation.y += 0.05;
      if (kind === 'drop') { v.rotation.y += 0.03; v.rotation.z = Math.sin(now * 0.008 + id) * 0.15; }
    }
    for (const id of this.ownHidden) if (!seen.has(id)) this.ownHidden.delete(id);
    for (const [id, v] of this.projViews) if (!seen.has(id)) {
      if (v.fx?.seen) this.splash(v.fx.team, v.fx.x, v.fx.y, v.fx.h, v.fx.kind === 'blob' || v.fx.kind === 'lob' ? 1.7 : v.fx.kind === 'bubble' ? 1.4 : v.fx.kind === 'stream' ? 0.7 : 1, v.fx.kind === 'bubble');
      v.streak?.dispose(); v.dispose(); this.projViews.delete(id);
    }
    this.stepSplashFx();

    // Gadgets (sprinklers, storms).
    const gseen = new Set();
    for (const g of b.gad) {
      const [id, kind, x, y, team, , ga] = g;
      gseen.add(id);
      let v = this.gadgetViews.get(id);
      if (!v) {
        v = this.gadgetTemplates[kind]?.[team]?.clone('g' + id);
        if (!v) continue;
        v.setEnabled(true);
        this.gadgetViews.set(id, v);
      }
      v.position.set(toX(x), 0, toZ(y));
      if (kind === 'turret') v.rotation.y = Math.atan2(Math.cos(ga), -Math.sin(ga)) - Math.PI / 2;
      else v.rotation.y += kind === 'sprinkler' ? 0.25 : 0.01;
      if (kind === 'turret' && Math.random() < 0.25) this.burst(team, x, y, 1, 2.6, 0.3);
      if (kind === 'storm' && Math.random() < 0.6) this.burst(team, x + (Math.random() - 0.5) * 120, y + (Math.random() - 0.5) * 120, 3, 8, 0.2);
    }
    for (const [id, v] of this.gadgetViews) if (!gseen.has(id)) { v.dispose(); this.gadgetViews.delete(id); }
  }

  // ------------------------------------------------------------------ predicted darts (Round 9)
  // Your own darts are drawn the tick you fire: same start, angle, spread (shotRoll) and flight maths
  // as the server, leaving from the blaster's barrel. The server still decides every hit; its copy
  // of each predicted dart is hidden (matched first-in, first-out by owner).

  /** One input tick: fire a predicted dart when the server will too (same cooldown and ink rules). */
  predictFire(inp) {
    const me = this.me, g = MAINS[me.main];
    const t = this.trig ||= { ink: 100, reload: 0, reloadT: 1, lastShot: null, cooldown: 0 };
    if (!g || !me.alive) return;
    // Same rules, same order as the server (stepTrigger in shared/sim.js), one input at a time: so
    // my screen draws exactly the darts the server fires and starts and ends reloads on the same
    // inputs. Snapshots rewind this to the server's state and replay the inputs since (syncTrigger).
    const o = this.trigOpts(g);
    (this.trigO ||= new Map()).set(inp.s, o);
    if (this.trigO.size > INPUT_HISTORY) this.trigO.delete(this.trigO.keys().next().value);
    const wasReloading = t.reload > 0;
    const ev = this.runTrigger(t, inp, o, g, true);
    if (ev === 1) { this.audio?.reloadStart?.(); }
    else if (ev === 2) this.audio?.reloadDone?.();
    // Pulling the trigger on an empty or reloading blaster: a dry click, so you know without looking.
    // Same click when the mag runs out mid-burst and the reload starts with the trigger still down.
    if (inp.f && !o.free && ((!this.prevTrig && (wasReloading || t.reload > 0)) || (ev === 1 && this.prevTrig))) this.audio?.dry?.();
    this.prevTrig = !!inp.f;
  }

  /** What the trigger rules need to know about this input (kept so it can be replayed). */
  trigOpts(g) {
    const me = this.me;
    const surge = !this.init.career && this.state === 'play' && this.left <= FINAL_MINUTE * TICK_RATE;
    const free = me.giantSecs > 0 || !!me.frog || (me.buffSecs > 0 && this.init.item?.effect === 'ink');
    // Rollers and lobbers aren't drawn ahead of the server: for them this just mirrors its state.
    return this.trigPlace({ surge, free, predict: g.kind === 'shot' && !(me.giantSecs > 0) && !me.frog });
  }

  /** The parts that depend on where I am on this input (recomputed when an input is replayed). */
  trigPlace(o) {
    const me = this.me;
    o.station = (me.z || 0) < 1.5 && (this.init.stations || []).some(st => Math.hypot(me.x - st.x, me.y - st.y) < PLAYER.stationRadius);
    o.rate = (o.station ? PLAYER.stationReloadMul : 1) * (o.surge ? 1.2 : 1);
    o.form = me.form;
    return o;
  }

  runTrigger(t, inp, o, g, live) {
    if (!o.predict) return 0;
    return stepTrigger(t, inp, {
      g, inkMax: this.me.inkMax || 100, now: inp.s, rate: o.rate, station: o.station, form: o.form, free: o.free, next: g.cost,
      fire: () => {
        if (t.cooldown > 0 || (t.ink < g.cost - INK_EPS && !o.free)) return;
        if (!o.free) t.ink = Math.max(0, t.ink - g.cost);
        t.cooldown = g.cooldown;
        if (live) this.spawnLocalDart(inp, g);
      },
    });
  }

  /** Server trigger state at the input it last processed. Returns the replay step for one input,
   *  to run right after that input's movement replay. */
  syncTrigger(ack, st) {
    const g = MAINS[this.me.main];
    const t = this.trig = { ink: st.ink, reload: st.reload, reloadT: st.reloadT || 1, lastShot: st.lastShot, cooldown: st.cooldown || 0 };
    if (!g) return null;
    for (const k of (this.trigO || new Map()).keys()) if (k <= ack) this.trigO.delete(k);
    return p => { const o = this.trigO?.get(p.s); if (o) this.runTrigger(t, p, this.trigPlace(o), g, false); };
  }

  /** A server dart of mine (fired on input #seq) just showed up: the predicted dart for that input, if any. */
  claimPredicted(seq) {
    const now = clockNow(), q = this.predQ || [];
    while (q.length && now - q[0].born > 1500) q.shift();           // never matched: the server didn't fire it
    const i = q.findIndex(d => d.seq === seq);
    if (i < 0) return null;
    const d = q[i]; q.splice(0, i + 1);                              // earlier ones were never fired (or never seen)
    return d;
  }

  /** Bodies as drawn on my screen (server px), for lock-on and predicted hits. */
  drawnEnemies() {
    const out = [];
    for (const [id, v] of this.puppets) {
      if (id === this.myId) continue;
      const info = this.infos.get(id);
      if (!info || info.team === this.myTeam || !v.p?.root?.isEnabled()) continue;
      const r = v.p.root.position; out.push({ id, x: r.x * CELL, y: -r.z * CELL, z: r.y });
    }
    return out;
  }

  spawnLocalDart(inp, g) {
    const me = this.me, range = g.range * (ABILITY.rangeMul[me.char] || 1);
    const ang = inp.a + (shotRoll(inp.s) - 0.5) * 2 * g.spread;
    const h0 = (me.z || 0) + 1.8, pt = typeof inp.pt === 'number' ? inp.pt : null;
    const d = { seq: inp.s, x0: me.x, y0: me.y, ang, h0, speed: g.speed, range, team: this.myTeam, kind: g.proj, born: clockNow(), trav: 10, main: me.main };
    // Same path the server flies: straight along my pitch, no lock-on (the aim solve did the work).
    if (pt === null) { d.hT = h0 > 3 ? 1.4 : h0; d.dT = Math.max(20, range); } else d.sl = Math.tan(pt);
    // Leave from the barrel: start at the hand, ease onto the true path over ~0.12 s.
    const start = this.dartPos(d, 10), dir = new B.Vector3(Math.cos(ang), 0, -Math.sin(ang));
    const hand = this.puppets.get(this.myId)?.p?.hand, vmz = this.fp && this.vm?.node.isEnabled() ? this.vm.muzzle : null;
    if (vmz) { this.cam.computeWorldMatrix(true); vmz.computeWorldMatrix(true); }
    const muzzle = vmz ? vmz.getAbsolutePosition().clone() : hand ? hand.getAbsolutePosition().add(dir.scale(1.1)) : new B.Vector3(start.wx, start.h, start.wz);
    d.off = muzzle.subtract(new B.Vector3(start.wx, start.h, start.wz));
    if (d.off.length() > 4) d.off.setAll(0);
    const tpl = this.projTemplates[d.kind]?.[d.team];
    if (tpl) {
      d.v = tpl.createInstance('lp' + (this.lpN = (this.lpN || 0) + 1)); d.v.setEnabled(true); d.v.isPickable = false;
      if (this.streakTpl && this.quality !== 'low') { d.st = this.streakTpl[d.team].createInstance('lps' + this.lpN); d.st.isPickable = false; }
    }
    (this.localDarts ||= []).push(d);
    (this.predQ ||= []).push(d);
    // The shot itself: sound, puff and kick on this very tick.
    this.audio?.fire('shot', me.main);
    if (!this.reducedMotion) this.puff(this.muzzlePs, muzzle, me.main === 'soaker' ? 6 : 3, dir);
    const view = this.puppets.get(this.myId);
    if (view) view.recoil = Math.min(1.4, (view.recoil || 0) + (KICK[me.main] || 0.5));
    // The view feels it too: a Longshot thumps the lens out a touch, a Hailstorm barely tickles it.
    // (Field of view only, so the crosshair and the aim never move.)
    if (!this.reducedMotion && this.cam) this.cam.fov = Math.min(1.5, this.cam.fov + (KICK[me.main] || 0.5) * 0.022);
    if (me.main === 'soaker' && !this.reducedMotion) this.shake = Math.max(this.shake || 0, 0.05);
  }

  /** Where a dart is after travelling s px (server maths: shared/match.js stepProjectiles). */
  dartPos(d, s) {
    const x = d.x0 + Math.cos(d.ang) * s, y = d.y0 + Math.sin(d.ang) * s;
    let h;
    if (d.sl !== undefined) { const u = s / CELL; h = d.h0 + d.sl * u - 0.0016 * u * u; }
    else h = Math.max(1, d.h0 + (d.hT - d.h0) * (s / d.dT));
    return { x, y, h, wx: toX(x), wz: toZ(y) };
  }

  renderLocalDarts(now) {
    const list = this.localDarts;
    if (!list?.length) return;
    const w = this.world, enemies = this.drawnEnemies();
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i];
      const t = (now - d.born) / 1000, goal = 10 + d.speed * TICK_RATE * t;
      let end = null, at = null;
      for (let s = d.trav; s < goal && !end;) {
        s = Math.min(goal, s + 4);
        at = this.dartPos(d, s);
        if (s - 10 >= d.range) end = 'range';
        else if (d.sl !== undefined && at.h < 0.2) end = 'floor';
        else {
          const ci = cellIndex(w, at.x, at.y);
          if (ci < 0 || (w.walls[ci] && w.heights[ci] > at.h)) end = 'wall';
          else if (enemies.some(q => Math.hypot(q.x - at.x, q.y - at.y) < PLAYER.radius + 3 && Math.abs(at.h - (q.z + 1.8)) < 2.6)) end = 'hit';
        }
        d.trav = s;
      }
      if (!at) at = this.dartPos(d, d.trav);
      if (end || t > 3) {
        this.splash(d.team, at.x, at.y, at.h, 1);
        if (end === 'hit') this.hitMarker('pred');
        d.v?.dispose(); d.st?.dispose(); list.splice(i, 1);
        continue;
      }
      if (!d.v) continue;
      const k = Math.max(0, 1 - t / 0.12), nx = at.wx + d.off.x * k, ny = at.h + d.off.y * k, nz = at.wz + d.off.z * k;
      const ahead = this.dartPos(d, d.trav + 4);
      const dx = ahead.wx - at.wx, dy = ahead.h - at.h, dz = ahead.wz - at.wz;
      d.v.rotation.y = Math.atan2(dx, dz); d.v.rotation.x = Math.max(-0.9, Math.min(0.9, -Math.atan2(dy, Math.hypot(dx, dz))));
      d.v.position.set(nx, ny, nz);
      if (d.st) { d.st.position.copyFrom(d.v.position); d.st.rotation.copyFrom(d.v.rotation); }
    }
  }

  renderItem() {
    const v = this.itemView;
    if (!v) return;
    const on = !!this.item;
    for (const m of [v.mesh, v.halo, v.beam]) m.setEnabled(on);
    if (!on) return;
    const x = toX(this.item[0]), z = toZ(this.item[1]);
    const t = this.time;
    v.mesh.position.set(x, 3 + Math.sin(t * 3) * 0.6, z);
    v.mesh.rotation.y = t * 2;
    v.halo.position.set(x, 0.2, z); v.halo.scaling.setAll(1 + Math.sin(t * 5) * 0.08);
    v.beam.position.set(x, 15, z);
  }

  updateCamera(dt) {
    const live = this.state === 'play' && this.me?.alive && !this.reducedMotion;
    // Aim zoom: hold right-click (or LT) to bring the blaster up to your eye with a narrower view.
    this.aimZoom = lerp(this.aimZoom || 0, live && this.aiming ? 1 : 0, Math.min(1, dt * 12));
    const zm = this.aimZoom;
    const sliding = live && this.me.form === 2, sprinting = live && this.me.form === 1;
    // Field of view: the player's wide setting is horizontal, so every screen shape sees the same
    // width. Sugar Rush opens it a touch more; aiming narrows it.
    const aspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
    const hf = (this.fovDeg || (this.fovDeg = loadFov())) * Math.PI / 180;
    const base = Math.min(1.5, 2 * Math.atan(Math.tan(hf / 2) / Math.max(1, aspect)));
    const fovGoal = base * ((sliding ? 1.1 : sprinting ? 1.04 : 1) - zm * 0.26);
    this.cam.fov += (fovGoal - this.cam.fov) * Math.min(1, dt * (sliding ? 12 : 7));
    const md = this.meDraw(), tx = toX(md.x), tz = toZ(md.y);
    if (!this.havePos || this.overview) {
      // Whole-arena view (before spawning and while the judges decide).
      this.fp = false;
      const goalPos = new B.Vector3(this.w / 2, Math.max(this.w, this.h) * 0.75, -this.h / 2 - this.h * 0.62);
      const k = this.overview ? 1 - Math.pow(0.05, dt) : 1;
      this.cam.position = B.Vector3.Lerp(this.cam.position, goalPos, k);
      this.camTarget = B.Vector3.Lerp(this.camTarget, new B.Vector3(this.w / 2, 0, -this.h / 2), k);
      this.cam.setTarget(this.camTarget);
      this.updateViewModel(dt);
      return;
    }
    // First person: the camera is your eyes, and it turns exactly with your aim (mouse, stick or
    // thumb) with no easing, so a flick stops when your hand does.
    this.camYaw = this.yaw ?? 0;
    const fx = Math.cos(this.camYaw), fz = -Math.sin(this.camYaw);
    this.camPitch = this.pitch ?? PITCH0;
    const camZ = (this.camZ = lerp(this.camZ || 0, md.z, Math.min(1, dt * 16)));
    const view = this.puppets.get(this.myId), big = view?.big || 1;
    const P = new B.Vector3(tx, 1.6 + camZ, tz);
    // A small dip on landing and a gentle bob with each step (none with reduced motion).
    this.fpDip = lerp(this.fpDip || 0, 0, Math.min(1, dt * 9));
    if (view && !view.air && this.fpWasAir) this.fpDip = 0.5;
    this.fpWasAir = !!view?.air;
    const pace = Math.min(1, (view?.spd || 0) / 70) * (view?.air ? 0 : 1);
    this.fpPace = lerp(this.fpPace || 0, pace, Math.min(1, dt * 8));
    this.fpStep = (this.fpStep || 0) + dt * (6 + 7 * pace) * (pace > 0.05 ? 1 : 0);
    const bob = this.reducedMotion ? 0 : Math.abs(Math.sin(this.fpStep)) * 0.09 * this.fpPace - (this.reducedMotion ? 0 : this.fpDip);
    // The view is centred on the point your next dart reaches about 20 m out, so the crosshair
    // sits in the middle of the screen and tells the truth.
    const D = 22, pt = this.camPitch;
    const eye = new B.Vector3(tx + fx * 0.3, camZ + EYE * big + bob, tz + fz * 0.3);
    const look = new B.Vector3(tx + fx * D, camZ + 1.8 + Math.tan(pt) * D - 0.0016 * D * D + (EYE - 1.8) * 0.55, tz + fz * D);
    if (this.state === 'countdown' && this.fly) {
      const u = Math.min(1, (performance.now() - this.fly.start) / this.fly.dur);
      if (u < 1) {
        // Start high over the far side, sweep across the middle, then swoop down into your own eyes.
        this.fp = false;
        const W = this.w, H = this.h, ease = t => t * t * (3 - 2 * t);
        const far = new B.Vector3(W - tx + (tx < W / 2 ? 24 : -24), Math.max(W, H) * 0.3, -H - tz - H * 0.3);
        const mid = new B.Vector3(W / 2, Math.max(W, H) * 0.42, -H / 2 - H * 0.5);
        const centre = new B.Vector3(W / 2, 0, -H / 2);
        const behind = new B.Vector3(tx - fx * 9, camZ + 6.5, tz - fz * 9);
        let pos, tgt;
        if (u < 0.5) { const t = ease(u / 0.5); pos = B.Vector3.Lerp(far, mid, t); tgt = centre; }
        else if (u < 0.88) { const t = ease((u - 0.5) / 0.38); pos = B.Vector3.Lerp(mid, behind, t); tgt = B.Vector3.Lerp(centre, P, t); }
        else { const t = ease((u - 0.88) / 0.12); pos = B.Vector3.Lerp(behind, eye, t); tgt = B.Vector3.Lerp(P, look, t); }
        this.cam.position = pos; this.camTarget = tgt; this.cam.setTarget(tgt);
        this.updateViewModel(dt);
        return;
      }
      this.fly = null;
    }
    if (this.me && !this.me.alive && this.state === 'play') {
      // Tagged out: step back out of your own head and watch the time-out from behind.
      this.fp = false;
      const m = 1.6;
      // Back off as far as there's room: with a wall or a crate right behind you the camera stays
      // close and high instead of ending up inside it.
      let back = 1.5;
      for (const d of [9, 7, 5, 3]) {
        const cx = md.x - Math.cos(this.yaw ?? 0) * d * CELL, cy = md.y - Math.sin(this.yaw ?? 0) * d * CELL, ci = cellIndex(this.world, cx, cy);
        if (ci >= 0 && groundAt(this.world, ci) < camZ + 5 && !sightBlocked(this.world, md.x, md.y, camZ + 3, cx, cy, camZ + 7)) { back = d; break; }
      }
      const goal = new B.Vector3(Math.max(m, Math.min(this.w - m, tx - fx * back)), camZ + 7 + (9 - back) * 0.45, Math.max(-this.h + m, Math.min(-m, tz - fz * back)));
      const k = 1 - Math.pow(0.004, dt);
      this.cam.position = B.Vector3.Lerp(this.cam.position, goal, k);
      this.camTarget = B.Vector3.Lerp(this.camTarget, new B.Vector3(tx, camZ + 2.4, tz), k);
      this.cam.setTarget(this.camTarget);
      this.hudEls?.xhair?.classList.add('off');
      this.updateViewModel(dt);
      return;
    }
    this.fp = true;
    this.cam.position = eye; this.camTarget = look; this.cam.setTarget(look);
    this.placeCrosshair(tx, tz, camZ);
    if (this.ultra?.on) { this.ultra.follow(P); this.ultra.setFocus(12); }
    // Light shake on getting splatted.
    if (this.shake > 0) {
      this.shake -= dt;
      if (!this.reducedMotion) this.cam.position.addInPlace(new B.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.12));
    }
    this.updateViewModel(dt);
  }

  /**
   * Your own blaster in first person. It rides low and to the right, comes up to the middle when
   * you aim, kicks with each shot, tips down to reload and drops out of the way when you sprint.
   * Your own body is hidden while you are looking out of its eyes (its shadow stays).
   */
  updateViewModel(dt) {
    const view = this.puppets.get(this.myId), fp = !!this.fp;
    if (view?.p && view.p._fpHidden !== fp) {
      view.p._fpHidden = fp;
      const mask = fp ? 0 : 0x0FFFFFFF;
      for (const m of [...(view.p.parts || []), view.p.marker, ...(view.p.root?.getChildMeshes?.(false) || [])]) if (m && m !== view.p.ring && 'layerMask' in m) m.layerMask = mask;
    }
    const me = this.me, info = this.infos?.get(this.myId);
    const key = info ? `${me?.main || info.main}|${info.char}|${this.modelsReady ? 1 : 0}` : '';
    if (info && this.modelsReady && this.vmKey !== key) {
      this.vm?.dispose(); this.vmKey = key;
      if (!this.vmRoot) { this.vmRoot = new B.TransformNode('vmRoot', this.scene); this.vmRoot.parent = this.cam; }
      this.vm = buildViewBlaster(this.scene, this.vmRoot, { gear: me?.main || info.main, char: info.char, teamColor: this.colors[info.team], material: this.charMat, wrap: info.wrap });
    }
    if (!this.vm) return;
    const show = fp && !(me?.frog) && this.state !== 'over';
    this.vm.node.setEnabled(show);
    if (!show) return;
    const zm = this.aimZoom || 0, form = me?.form || 0, run = form === 1 || form === 2 ? 1 : 0;
    this.vmRun = lerp(this.vmRun || 0, run, Math.min(1, dt * 9));
    this.vmReload = lerp(this.vmReload || 0, view?.reloading ? 1 : 0, Math.min(1, dt * 10));
    const rec = this.reducedMotion ? 0 : Math.min(1.4, view?.recoil || 0), r = this.vmRun, rl = this.vmReload, t = this.time || 0;
    // Sway: the blaster trails a turn by a hair and settles, which sells the weight.
    let dy = (this.yaw ?? 0) - (this.vmYaw ?? this.yaw ?? 0); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.vmYaw = this.yaw ?? 0;
    this.vmSway = lerp(this.vmSway || 0, this.reducedMotion ? 0 : Math.max(-0.12, Math.min(0.12, dy * 1.6)), Math.min(1, dt * 10));
    const step = this.reducedMotion ? 0 : this.fpPace || 0, sw = Math.sin((this.fpStep || 0));
    const n = this.vm.node;
    n.position.set(
      lerp(0.52, 0, zm) + sw * 0.03 * step - r * 0.18 - rl * 0.2,
      lerp(-0.5, -0.4, zm) - Math.abs(sw) * 0.035 * step - r * 0.28 - rl * 0.34 + rec * 0.03,
      lerp(1.45, 1.5, zm) - rec * 0.22);
    n.rotation.set(-rec * 0.13 + r * 0.25 + rl * (0.55 + Math.sin(t * 15) * 0.05), -0.05 * (1 - zm) - r * 0.75 - rl * 0.3 + this.vmSway, -this.vmSway * 0.6 - rl * 0.25);
  }

  /** Put the crosshair where your next dart will be about 20 m out, and light it up over an enemy. */
  placeCrosshair(tx, tz, camZ) {
    const el = this.hudEls?.xhair;
    if (!el) return;
    const on = this.state === 'play' && this.me.alive && this.me.form !== 1;
    el.classList.toggle('off', !on);
    if (!on) { this.xhHot = false; return; }
    const D = 22, pt = this.pitch ?? PITCH0, a = this.yaw ?? 0;
    const h = camZ + 1.8 + Math.tan(pt) * D - 0.0016 * D * D;
    const pos = new B.Vector3(tx + Math.cos(a) * D, h, tz - Math.sin(a) * D);
    const w = this.engine.getRenderWidth(), hh = this.engine.getRenderHeight();
    const sp = B.Vector3.Project(pos, B.Matrix.Identity(), this.scene.getTransformMatrix(), this.cam.viewport.toGlobal(w, hh));
    const k = (this.canvas.clientWidth || w) / w;
    // Squeezed against a wall the camera rides high, so keep the crosshair clear of the score panel.
    const ch = this.canvas.clientHeight || hh * k, cy = Math.max(ch * 0.24, Math.min(ch * 0.82, sp.y * k));
    el.style.transform = `translate(${(sp.x * k).toFixed(1)}px, ${cy.toFixed(1)}px)`;
    this.xhLocal = { x: sp.x * k, y: cy };
    const cr = this.canvas.getBoundingClientRect(); this.xhairX = cr.left + sp.x * k; this.xhairY = cr.top + cy;
    // Enemy close to the line of fire (the same soft lock-on the server uses)? Go hot.
    // States: neutral (nothing there), hot (an enemy in the firing line), blocked (an enemy is in
    // line but a wall or crate is in the way, so the dart won't get there).
    let hot = false, blocked = false;
    const last = this.snaps[this.snaps.length - 1];
    if (last) for (const [id, p] of last.players) {
      const info = this.infos.get(id);
      if (!info || id === this.myId || info.team === this.myTeam || p.life <= 0 || p.hidden) continue;
      const d = Math.hypot(p.x - this.me.x, p.y - this.me.y);
      if (d < 12 || d > 300) continue;
      let da = Math.atan2(p.y - this.me.y, p.x - this.me.x) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.16) continue;
      if (Math.abs(Math.atan2((p.z || 0) - (this.me.z || 0), d / CELL) - pt) > 0.3) continue;
      if (this.cantSee(p)) { blocked = true; continue; }
      hot = true; this.xhDist = d; break;
    }
    el.classList.toggle('hot', hot);
    this.xhHot = hot;
    el.classList.toggle('blocked', blocked && !hot);
    // The first few times a wall is in the way, say so under the crosshair; after that only now and then.
    this.blockedT = blocked && !hot ? (this.blockedT || 0) + 1 : 0;
    if (this.blockedT === 12 && performance.now() > (this.blockHintAt || 0)) {
      const n = this.blockHints = (this.blockHints ?? (Number(localStorage.getItem('sp_blockhints')) || 0)) + 1;
      try { localStorage.setItem('sp_blockhints', n); } catch {}
      this.blockHintAt = performance.now() + (n <= 3 ? 8000 : 180000);
      const h = el.querySelector('em'); if (h) { h.classList.remove('show'); void h.offsetWidth; h.classList.add('show'); }
    }
  }

  /** Fade tall props standing between the camera and your character. */
  fadeOccluders(dt) {
    const px = toX(this.me.x), pz = toZ(this.me.y);
    for (const pm of this.arena.propMeshes) {
      const walkOn = pm.type === 'ramp' || pm.type === 'platform' || pm.type === 'bridge';     // things you stand on never fade
      const behind = this.state === 'play' && !walkOn && pm.max.y > 4 && segmentHitsBox(this.cam.position.x, this.cam.position.z, px, pz, pm.min, pm.max);
      pm.fade = lerp(pm.fade, behind ? 0.5 : 1, Math.min(1, dt * 8));
      if (pm.fade > 0.99) pm.fade = 1;                              // fully solid again (a hair under 1 would keep it in the see-through pass)
      pm.mesh.visibility = pm.fade;
      pm.skin.visibility = pm.fade;
      for (const e of pm.extras) e.visibility = pm.fade;
    }
  }

  adaptQuality(dt) {
    // If frames are slow for a few seconds, lower the internal resolution.
    this.fpsT = (this.fpsT || 0) + dt;
    this.fpsN = (this.fpsN || 0) + 1;
    if (this.fpsT < 3) return;
    const fps = this.fpsN / this.fpsT;
    this.fpsT = 0; this.fpsN = 0;
    // Ultra steps down to High first if this device can't keep up.
    if (this.ultra?.on && fps < 45) { this.ultra.dispose(); this.quality = 'high'; return; }
    // Slow frames: shed extras first (post effects, then outlines). Only then lower the resolution,
    // gently and never below a floor, so the game stays sharp instead of going pixelated.
    const maxDpr = Math.min(window.devicePixelRatio || 1, { ultra: 2, high: 2, medium: 1.75, low: 1 }[this.quality] || 1);
    const floor = Math.min(maxDpr, this.quality === 'low' ? 0.85 : 1);
    if (fps < 40) {
      if (this.fx && !this.fxLean) { this.fxLean = true; this.fx.bloomEnabled = false; this.fx.sharpenEnabled = false; this.fx.samples = 1; this.fx.fxaaEnabled = true; }
      else if (!this.outlinesOff) { this.outlinesOff = true; for (const v of this.puppets.values()) for (const m of v.p.parts) m.renderOutline = false; }
      else if (this.dpr > floor) { this.dpr = Math.max(floor, this.dpr * 0.88); this.engine.setHardwareScalingLevel(1 / this.dpr); }
    } else if (fps > 56 && this.dpr < maxDpr) { this.dpr = Math.min(maxDpr, this.dpr * 1.1); this.engine.setHardwareScalingLevel(1 / this.dpr); }
  }

  // ------------------------------------------------------------------ HUD
  setupHud() {
    const h = this.hud;
    h.innerHTML = `
      <div class="hud-top">
        <div class="team-dot" style="background:${this.colors[this.myTeam]}"></div>
        <div class="timer">3:00</div>
        ${this.init.career ? '' : `<div class="race"><div class="rb me"><i></i><span class="rl"></span><b>0</b></div><div class="rb them"><i></i><span class="rl"></span><b>0</b></div></div>`}
        <div class="team-dot" style="background:${this.colors[1 - this.myTeam]}"></div>
      </div>
      <div class="soak" aria-label="Hit meter"><div class="soak-fill"></div><span>💥 HITS</span></div>
      <div class="goal-tip">${this.goalText()}</div>
      ${this.init.career ? '<div class="career"></div>' : ''}
      <div class="tags"></div>
      <div class="feed"></div>
      <div class="banner"></div>
      <div class="center-msg"></div>
      <div class="lineup hide"></div>
      <div class="hud-bottom">
        <div class="ammo" role="button" aria-label="Darts left. Tap to reload."><div class="ammo-num"><b>0</b><small>/0</small></div><div class="ammo-bar"><i></i></div><span class="ammo-tip">DARTS</span></div>
        <div class="special"><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.5"/><circle class="fg" cx="18" cy="18" r="15.5"/></svg><i class="sp-ico"></i><b>E</b><span class="sp-name"></span></div>
        <div class="dash"><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.5"/><circle class="fg" cx="18" cy="18" r="15.5"/></svg><b>🍭</b><span>RUSH</span></div>
        <div class="buff"></div>
        ${`<div class="streak" aria-label="Tag streak">${STREAKS.map(s => `<span data-at="${s.at}" title="${s.at} in a row: ${s.name}"><i>${s.icon}</i><small>${s.at}</small></span>`).join('')}<b></b></div>`}
      </div>
      <canvas class="minimap" width="${this.w}" height="${this.h}"></canvas>
      <div class="hurt"></div>
      <div class="dmgdir"><i></i></div>
      <div class="hitmark"></div>
      <div class="xhair off"><i></i><b></b><em>Blocked: find another angle</em></div>
      <div class="qc"><button class="qc-open" aria-label="Quick chat">💬</button><div class="qc-menu">${QUICK_CHAT.map((q, i) => `<button data-qc="${i}"><kbd>${i + 1}</kbd> ${q}</button>`).join('')}</div></div>
      <canvas class="owls"></canvas>`;
    const q = s => h.querySelector(s);
    if (this.state === 'countdown' && !this.init.career) this.showLineup(q('.lineup'));
    this.hudEls = {
      timer: q('.timer'), tags: q('.tags'), feed: q('.feed'), banner: q('.banner'), center: q('.center-msg'),
      race: q('.race'), raceMe: q('.race .me'), raceThem: q('.race .them'), dots: h.querySelectorAll('.team-dot'),
      ammoN: q('.ammo-num b'), ammoOf: q('.ammo-num small'), ammoFill: q('.ammo-bar i'), ammoTip: q('.ammo-tip'), inkBox: q('.ammo'), soak: q('.soak'), soakFill: q('.soak-fill'), spFg: q('.special .fg'), special: q('.special'), buff: q('.buff'),
      streak: q('.streak'), streakPips: h.querySelectorAll('.streak span'), streakN: q('.streak b'),
      map: q('.minimap'), hurt: q('.hurt'), xhair: q('.xhair'), hitmark: q('.hitmark'), dmgdir: q('.dmgdir'), owls: q('.owls'), tip: q('.goal-tip'), dash: q('.dash'), dashFg: q('.dash .fg'),
    };
    q('.sp-name').textContent = SPECIALS[this.infos.get(this.myId).special]?.name || '';
    q('.sp-ico').innerHTML = gearIcon('special:' + this.infos.get(this.myId).special);
    this.hudEls.inkBox.style.setProperty('--team', '#ffd23f');   // the dart magazine
    this.hudEls.inkBox.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); if (this.edge) this.edge.r = true; });   // tap the counter to reload
    this.hudEls.special.style.setProperty('--team', this.colors[this.myTeam]);
    setTimeout(() => this.hudEls.tip?.classList.add('hide'), 6000);
    this.mapCtx = this.hudEls.map.getContext('2d');
    // While you wait to respawn, tap a teammate on the minimap to land beside them. Otherwise a tap enlarges the map.
    const map = this.hudEls.map; map.style.pointerEvents = 'auto'; map.style.cursor = 'pointer'; map.style.touchAction = 'none';   // taps on the map never scroll or zoom the page
    const onMap = e => {
      e.preventDefault(); e.stopPropagation();
      const r = map.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * this.w * CELL, py = (e.clientY - r.top) / r.height * this.h * CELL;
      const last = this.snaps[this.snaps.length - 1]; let best = null, bd = 14 * CELL;
      if (last) for (const [id, p] of last.players) { const inf = this.infos.get(id); if (id === this.myId || inf.team !== this.myTeam || p.life <= 0) continue; const d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = id; } }
      if (!this.me.alive && this.state === 'play') {
        if (best) { this.dropTo = best; this.net.send({ t: 'tp', id: best }); this.audio?.blip?.(); }
      } else map.classList.toggle('big');
    };
    map.addEventListener('pointerdown', onMap);
    const eat = e => e.stopPropagation();                       // keep the touch controls from treating this as aiming
    map.addEventListener('touchstart', eat, { passive: true });
    this.disposers.push(() => map.removeEventListener('pointerdown', onMap));
    const mates = [...this.infos.values()].filter(i => i.team === this.myTeam).length;
    this.hasMates = mates > 1;
    this.mapImg = this.mapCtx.createImageData(this.w, this.h);
    this.mapT = 0;
    const wx = WEATHER[this.init.weather], wtxt = wx && this.init.weather !== 'sun' ? ` · ${wx.icon} ${wx.name}` : '';
    this.banner(`${MODES[this.init.mode]?.icon || ''} ${MODES[this.init.mode]?.name || ''} · ${this.init.stage.name}${wtxt}`.trim(), 'stage');
    this.paintRace();
  }

  /** One line under the timer telling you how this mode is won. */
  goalText() {
    const t = this.init.target;
    switch (this.rules) {
      case 'career': return 'Splat City: roam free. Do the mission, hunt golden cans, or just blast around!';
      case 'ffa': return this.init.ladder ? `Hand-Me-Downs. Every 2 tags you get the next blaster. First through all ${this.init.ladder.length} wins.` : `Lone Wolf. No teams, no friends. First to ${t} tags.`;
      case 'hill': return `Hill Yeah. Stand in the glowing circle to score. It moves. First to ${t}.`;
      case 'infected': return 'Swamp Things. Stay untagged. Get tagged and you turn swampy.';
      case 'confirm': return `Duck Heist. Tagged players drop a duck. Steal theirs. First to ${t}.`;
      default: return `Crew Clash. Your crew vs theirs. First to ${t} tags.`;
    }
  }

  /** Race bar colours and labels (they change when you turn into a zombie). */
  paintRace() {
    const e = this.hudEls; if (!e?.race) return;
    const zc = '#7bd34a';
    const cMe = this.rules === 'infected' && this.myTeam === 1 ? zc : this.colors[this.myTeam];
    const cThem = this.rules === 'infected' ? (this.myTeam === 1 ? this.colors[0] : zc) : this.colors[1 - this.myTeam];
    e.raceMe.querySelector('i').style.background = cMe; e.raceThem.querySelector('i').style.background = cThem;
    if (e.dots[0]) e.dots[0].style.background = cMe;
    if (e.dots[1]) e.dots[1].style.background = cThem;
    this.hudEls.special.style.setProperty('--team', cMe);
    this.hudEls.special.style.visibility = this.rules === 'infected' && this.myTeam === 1 ? 'hidden' : '';   // zombies have no special
    if (this.lastSc) this.updateRace(this.lastSc, true);
  }

  /** Live race bars: each side fills toward the target. Callouts in the last 30 seconds and near the finish. */
  updateRace(sc, quiet = false) {
    this.lastSc = sc;
    const e = this.hudEls; if (!e?.race) return;
    let a, b, la, lb, max = this.init.target || 1;
    if (this.rules === 'ffa') {
      const ids = [...this.infos.keys()].sort((x, y) => x - y);
      const mine = sc[ids.indexOf(this.myId)] || 0;
      let best = -1, bestId = 0;
      ids.forEach((id, i) => { if (id !== this.myId && (sc[i] || 0) > best) { best = sc[i] || 0; bestId = id; } });
      a = mine; b = Math.max(0, best); la = 'You'; lb = bestId ? (mine > best ? '2nd: ' : 'Leader: ') + this.infos.get(bestId).name : '';
    } else if (this.rules === 'infected') {
      const dry = sc[0], z = sc[1]; max = Math.max(1, dry + z);
      if (this.myTeam === 1) { a = z; b = dry; la = 'Swamp'; lb = 'Untagged'; } else { a = dry; b = z; la = 'Untagged'; lb = 'Swamp'; }
    } else { a = sc[this.myTeam] || 0; b = sc[1 - this.myTeam] || 0; const ic = this.rules === 'confirm' ? '🦆 ' : this.rules === 'hill' ? '👑 ' : ''; la = ic + 'Us'; lb = ic + 'Them'; }
    const set = (el, v, label) => {
      el.querySelector('i').style.width = `${Math.min(100, v / max * 100)}%`;
      el.querySelector('b').textContent = this.rules === 'infected' || this.rules === 'ffa' && !this.init.target ? v : `${v}/${max}`;
      el.querySelector('.rl').textContent = label;
    };
    set(e.raceMe, a, la); set(e.raceThem, b, lb);
    e.raceMe.classList.toggle('lead', a > b); e.raceThem.classList.toggle('lead', b > a);
    if (quiet || this.state !== 'play') return;
    // Announcer: the lead changing hands late, and anyone closing in on the target.
    const lead = a > b ? 1 : b > a ? -1 : 0, late = this.left <= 30 * TICK_RATE;
    if (late && !this.said30) { this.said30 = true; this.announce('30 SECONDS LEFT!', 'final'); }
    if (late && this.lastLead !== undefined && lead !== this.lastLead && this.rules !== 'infected') {
      this.announce(lead > 0 ? (this.rules === 'ffa' ? 'YOU TAKE THE LEAD!' : 'WE TAKE THE LEAD!') : lead < 0 ? (this.rules === 'ffa' ? 'YOU LOST THE LEAD!' : 'THEY TAKE THE LEAD!') : 'ALL TIED UP!', lead >= 0 ? 'good' : 'bad');
    }
    this.lastLead = lead;
    if (this.init.target && this.rules !== 'infected') {
      const near = k => this.init.target - k <= 5 && this.init.target - k > 0;
      if (near(a) && !this.saidNearA) { this.saidNearA = true; this.announce(`${this.init.target - a} TO WIN!`, 'good'); }
      if (near(b) && !this.saidNearB) { this.saidNearB = true; this.announce(this.rules === 'ffa' ? `${lb.replace(/^\w+: /, '').toUpperCase()} IS ${this.init.target - b} AWAY!` : `THEY NEED ${this.init.target - b}!`, 'bad'); }
    }
    if (this.rules === 'infected' && this.myTeam === 0 && a === 1 && !this.saidLast) { this.saidLast = true; this.announce("YOU'RE THE LAST ONE UNTAGGED!", 'final'); }
  }

  /** A big announcer call (banner + a little sting). */
  announce(text, kind) { this.banner(text, kind); this.audio?.blip?.(); }

  /** Drop a player's 3D character so it gets rebuilt (new team colour or a new blaster in their hands). */
  rebuildPuppet(id) {
    const view = this.puppets.get(id);
    if (view) { try { view.p.dispose(); view.shadow.dispose(); view.bubble.dispose(); view.glow.dispose(); } catch { /* ignore */ } this.puppets.delete(id); }
    const tag = this.nameTags?.get(id); if (tag) { tag.remove(); this.nameTags.delete(id); }
  }

  /** Hand-Me-Downs: someone climbed a rung and got handed the next blaster. */
  onRegun(e) {
    const inf = this.infos.get(e.p), g = MAINS[e.main]; if (!inf || !g) return;
    inf.main = e.main; this.rebuildPuppet(e.p);
    const of = this.init.ladder?.length || 7, last = e.n === of - 1;
    if (e.p === this.myId) {
      this.me.main = e.main;
      // The dart count was already set from this snapshot (full mag of the new blaster, plus my inputs in flight).
      this.banner(last ? `🪜 LAST ONE: ${g.name.toUpperCase()}. ONE TAG WINS!` : `🪜 ${g.name.toUpperCase()} · BLASTER ${e.n + 1}/${of}`, last ? 'final' : 'good');
      this.toast(g.desc); this.audio?.fanfare(last); pad.rumble(200, 0.6, 0.6);
    } else {
      this.feed(`${inf.name} got handed the ${g.name} (${e.n + 1}/${of})`, 1);
      if (last) this.banner(`${inf.name.toUpperCase()} IS ON THE LAST BLASTER!`, 'bad');
    }
  }

  /** Hill Yeah: the scoring circle. A glowing ring, a soft disc and a tall beam you can see from anywhere. */
  setupHill(h) {
    const s = this.scene, r = h.r * U;
    const node = new B.TransformNode('hill', s);
    const mat = new B.StandardMaterial('hillMat', s); mat.disableLighting = true; mat.alpha = 0.9;
    const soft = new B.StandardMaterial('hillSoft', s); soft.disableLighting = true; soft.alpha = 0.16; soft.backFaceCulling = false;
    const ring = B.MeshBuilder.CreateTorus('hillRing', { diameter: r * 2, thickness: 0.45, tessellation: 56 }, s);
    ring.scaling.y = 0.3; ring.position.y = 0.1; ring.material = mat; ring.parent = node;
    const disc = B.MeshBuilder.CreateDisc('hillDisc', { radius: r, tessellation: 48 }, s);
    disc.rotation.x = Math.PI / 2; disc.position.y = 0.06; disc.material = soft; disc.parent = node;
    const wall = B.MeshBuilder.CreateCylinder('hillWall', { diameter: r * 2, height: 2.2, tessellation: 48, cap: B.Mesh.NO_CAP }, s);
    wall.position.y = 1.1; wall.material = soft; wall.parent = node;
    const beam = B.MeshBuilder.CreateCylinder('hillBeam', { diameterTop: 0.5, diameterBottom: 1.4, height: 60, tessellation: 10, cap: B.Mesh.NO_CAP }, s);
    beam.position.y = 30; beam.material = soft; beam.parent = node;
    const crown = B.MeshBuilder.CreateTorus('hillCrown', { diameter: 3.2, thickness: 0.5, tessellation: 5 }, s);
    crown.position.y = 9; crown.material = mat; crown.parent = node;
    for (const m of [ring, disc, wall, beam, crown]) m.isPickable = false;
    this.hillView = { node, mat, soft, crown, ring, x: h.x, y: h.y, r: h.r, t: h.t, moved: 0 };
    node.position.set(toX(h.x), 0, toZ(h.y));
    let tm = 0;
    const obs = s.onBeforeRenderObservable.add(() => {
      const v = this.hillView, dt = s.getEngine().getDeltaTime() / 1000; tm += dt;
      const flash = v.t === -2 ? (Math.sin(tm * 14) > 0 ? 1 : 0) : -1;             // contested: strobe between both crews' colours
      const hex = v.t >= 0 ? this.colors[v.t] : flash === 1 ? this.colors[0] : flash === 0 ? this.colors[1] : '#ffffff';
      const col = B.Color3.FromHexString(hex);
      v.mat.emissiveColor = col; v.soft.emissiveColor = col;
      v.soft.alpha = 0.14 + Math.sin(tm * 3) * 0.04;
      v.crown.rotation.y = tm * 1.4; v.crown.position.y = 9 + Math.sin(tm * 2) * 0.5;
      v.moved = Math.max(0, v.moved - dt); const pop = 1 + v.moved * 0.6;         // it pops when it lands somewhere new
      v.ring.scaling.set(pop, 0.3, pop);
    });
    this.disposers.push(() => s.onBeforeRenderObservable.remove(obs));
  }

  onHill(e) {
    const v = this.hillView; if (!v) return;
    const was = v.t; v.t = e.t;
    if (e.mv) {
      v.x = e.x; v.y = e.y; v.node.position.set(toX(e.x), 0, toZ(e.y)); v.moved = 0.6;
      this.banner('👑 THE HILL MOVED! FOLLOW THE BEAM', 'item'); this.audio?.fanfare(true);
      return;
    }
    if (e.t === this.myTeam && was !== e.t) { this.feed('We hold the hill. Stay in it!', this.myTeam); this.audio?.blip?.(); }
    else if (e.t === 1 - this.myTeam && was !== e.t) { this.feed('They hold the hill. Kick them out!', 1 - this.myTeam); }
    else if (e.t === -2) this.feed('Hill contested!', this.myTeam);
  }

  /** Soggy Zombies: someone turned. Rebuild their character green (and you, if it's you). */
  onInfect(e) {
    const inf = this.infos.get(e.v); if (!inf) return;
    inf.team = 1; inf.squad = 1; inf.zombie = true; inf.main = e.main || inf.main;
    this.rebuildPuppet(e.v);
    const k = e.k ? this.infos.get(e.k) : null;
    if (e.v === this.myId) {
      this.myTeam = 1; this.me.team = 1; this.me.main = inf.main;
      this.banner("YOU'RE SWAMPY NOW. GET THEM.", 'bad'); this.audio?.boom();
      this.toast('Swamp Things roll a big soggy roller, run faster and come back quick. Get up close.');
      this.paintRace();
    } else {
      this.feed(k ? `${k.id === this.myId ? 'You' : k.name} turned ${inf.name} swampy!` : `${inf.name} went swampy first. Run.`, 1);
      if (!k) this.banner(`🧟 PATIENT ZERO: ${inf.name.toUpperCase()}`, 'final');
    }
  }

  /** Quack Attack: a rubber duck bobbing where a kid got soaked, on a ring in their team's colour. */
  addDuck(id, x, y, t) {
    this.ducks ||= new Map();
    if (this.ducks.has(id)) return;
    const s = this.scene, node = new B.TransformNode('duck' + id, s);
    node.position.set(toX(x), 0, toZ(y));
    const k = new Kit(s, null);
    k.sphere('#ffd23f', 1.9, [0, 0.9, 0], [1, 0.8, 1.25], 12);           // body
    k.sphere('#ffd23f', 1.15, [0, 1.85, 0.55], null, 12);                // head
    k.box('#ff8a1f', 0.55, 0.22, 0.55, [0, 1.75, 1.15]);                 // beak
    k.sphere('#1a1a1a', 0.2, [0.32, 2.05, 0.95], null, 6); k.sphere('#1a1a1a', 0.2, [-0.32, 2.05, 0.95], null, 6);
    k.sphere('#ffc21a', 0.7, [0, 1.25, -0.95], [1, 0.6, 1], 8);          // tail
    const body = k.merge('duckMesh' + id, this.charMat); body.parent = node; body.isPickable = false;
    const ring = B.MeshBuilder.CreateTorus('duckRing' + id, { diameter: 3.6, thickness: 0.3, tessellation: 28 }, s);
    const rm = new B.StandardMaterial('duckRingMat' + id, s); rm.emissiveColor = B.Color3.FromHexString(this.colors[t] || '#fff'); rm.disableLighting = true;
    ring.material = rm; ring.parent = node; ring.position.y = 0.1; ring.isPickable = false;
    this.ducks.set(id, { id, x, y, t, node, body, ring, rm, born: performance.now() });
    if (!this.duckObs) {
      this.duckObs = s.onBeforeRenderObservable.add(() => {
        const now = performance.now();
        for (const d of this.ducks.values()) {
          const a = (now - d.born) / 1000;
          d.body.position.y = 0.4 + Math.abs(Math.sin(a * 3 + d.id)) * 0.5 + Math.min(0, a - 0.3) * -2;
          d.body.rotation.y = a * 1.4 + d.id;
          d.ring.scaling.setAll(1 + Math.sin(a * 4) * 0.06);
        }
      });
      this.disposers.push(() => s.onBeforeRenderObservable.remove(this.duckObs));
    }
  }
  removeDuck(id) {
    const d = this.ducks?.get(id); if (!d) return;
    d.node.dispose(false, true); this.ducks.delete(id);
  }

  updateHud(dt) {
    const e = this.hudEls;
    e.timer.textContent = fmtTime(this.left);
    const needLock = this.state === 'play' && this.usingMouse && !this.touch.active && document.pointerLockElement !== this.canvas;
    if (needLock !== this.lockHintShown) {
      this.lockHintShown = needLock;
      e.tip.textContent = needLock ? '🖱️ Click to aim with the mouse · Esc frees it' : this.goalText();
      e.tip.classList.toggle('hide', !needLock);
    }
    e.timer.classList.toggle('final', this.left <= 60 * TICK_RATE);
    if (this.state === 'countdown') {
      const s = Math.max(1, Math.ceil(this.cdLeft / TICK_RATE));
      if (s !== this.lastCd) {
        this.lastCd = s; e.center.textContent = s; e.center.className = 'center-msg start-count';
        void e.center.offsetWidth; e.center.classList.add('pop');
        this.audio?.blip();
      }
    }
    if (this.state === 'play' && this.left <= 10 * TICK_RATE && this.left > 0) {
      const s = Math.ceil(this.left / TICK_RATE);
      if (s !== this.lastCount) { this.lastCount = s; e.center.textContent = s; e.center.className = 'center-msg count'; this.audio?.blip(); }
    }
    // Dart counter: darts left / mag, a bar with one notch per dart (or per few, for big drums),
    // and while reloading the bar sweeps back up.
    const gm = MAINS[this.me.main], giant = this.me.giantSecs > 0, frog = !!this.me.frog;
    const costP = gm ? (gm.kind === 'roller' ? gm.flickCost : gm.cost) * 100 / (this.me.inkMax || 100) : 1;
    const tr = gm?.kind === 'shot' && this.trig ? this.trig : null;     // my predicted mag (shot blasters)
    const magN = Math.max(1, Math.floor(100 / costP + 1e-6));
    const ammoP = Math.max(0, Math.min(100, tr ? tr.ink * 100 / (this.me.inkMax || 100) : this.me.ink ?? 100));
    const left = giant || frog ? magN : Math.floor(ammoP / costP + 1e-6);
    const reloading = !giant && !frog && (tr ? tr.reload > 0 : this.me.reloadPct > 0);
    const rlPct = tr ? (1 - tr.reload / (tr.reloadT || 1)) * 100 : this.me.reloadPct || 0;
    const low = !reloading && !giant && left <= Math.max(1, Math.ceil(magN * 0.25));
    if (e.ammoState !== `${left}/${magN}/${reloading}/${low}`) {
      e.ammoState = `${left}/${magN}/${reloading}/${low}`;
      e.ammoN.textContent = reloading ? '···' : giant || frog ? '∞' : String(left);
      e.ammoOf.textContent = reloading || giant || frog ? '' : `/${magN}`;
      e.inkBox.style.setProperty('--notch', `${100 / Math.min(magN, 12)}%`);
      e.inkBox.classList.toggle('reloading', reloading);
      e.inkBox.classList.toggle('low', low);
      e.ammoTip.textContent = reloading ? 'RELOADING' : low ? (this.hud?.classList.contains('touch-on') ? 'TAP: RELOAD' : `${(this.binds?.reload || 'r').toUpperCase()}: RELOAD`) : 'DARTS';
    }
    const fillP = reloading ? Math.max(0, Math.min(100, rlPct)) : giant || frog ? 100 : left / magN * 100;
    e.ammoFill.style.width = `${fillP}%`;
    const gv = this.puppets.get(this.myId)?.p.gauge;
    if (gv) { const f = Math.max(0.04, Math.min(1, fillP / 100)); gv.scaling.y = f; gv.position.y = gv.metadata.base - (1 - f) * gv.metadata.h / 2; }
    const full = this.me.charge >= 100;
    e.spFg.style.strokeDashoffset = `${97.4 * (1 - this.me.charge / 100)}`;
    e.special.classList.toggle('full', full);
    this.touch.setSpecialReady(full);
    const cd = this.me.dashCd / PLAYER.slideCooldown;
    e.dashFg.style.strokeDashoffset = `${97.4 * cd}`;
    e.dash.classList.toggle('ready', cd <= 0);
    this.touch.setRushReady(cd <= 0);
    e.buff.textContent = this.me.giantSecs > 0 ? `💥 ${this.me.giantSecs}s` : this.me.buffSecs > 0 ? `${this.init.item.icon} ${this.me.buffSecs}s` : '';
    if (e.streak) {
      const n = this.me.streak || 0;
      if (n !== this.lastStreakN) {
        this.lastStreakN = n;
        e.streakPips.forEach(el => el.classList.toggle('on', n >= Number(el.dataset.at)));
        e.streakN.textContent = n ? `🔥${n}` : '';
        e.streak.classList.toggle('hot', n > 0);
      }
      e.streak.style.visibility = this.rules === 'infected' && this.myTeam === 1 ? 'hidden' : '';
    }
    e.buff.style.display = this.me.buffSecs > 0 ? '' : 'none';
    // Damage vignette & respawn message.
    const hpFrac = this.me.hp / this.me.maxHp;
    e.hurt.style.opacity = this.me.alive ? Math.max(0, (0.7 - hpFrac) * 1.2) : 0;
    // Soak meter: fills as you get hit, drains as you dry off. Full = soaked (out until you respawn).
    const soaked = this.me.alive ? Math.max(0, Math.min(1, 1 - hpFrac)) : 1;
    e.soakFill.style.width = `${soaked * 100}%`;
    e.soak.classList.toggle('show', soaked > 0.01 && this.state === 'play');
    e.soak.classList.toggle('danger', soaked > 0.7 && this.me.alive);
    if (!this.me.alive && this.state === 'play') {
      e.center.className = 'center-msg respawn';
      const pick = this.dropTo ? this.infos.get(this.dropTo)?.name : null;
      e.center.textContent = `${this.killer ? `Tagged out by ${this.killer}!` : 'Tagged out!'} Dropping in ${this.me.respawn || ''}... ${this.hasMates ? (pick ? `Landing beside ${pick}.` : (pad.active ? 'D-pad left/right picks a teammate to land beside.' : 'Tap a teammate on the map to land beside them.')) : ''}`;
      if (this.hasMates) this.hudEls.map.classList.add('big', 'pick');
      this.wasDead = true;
    } else if (this.wasDead) { this.wasDead = false; e.center.textContent = ''; e.center.className = 'center-msg'; }

    // Minimap (refresh ~5x/sec).
    this.mapT += dt;
    if (this.mapT > 0.2) {
      this.mapT = 0;
      const d = this.mapImg.data, wl = this.world.walls, pt = this.world.paint;
      const [ra, ga, ba] = this.rgb[0], [rb, gb, bb] = this.rgb[1];
      for (let i = 0; i < pt.length; i++) {
        const o = i * 4;
        // Dark floor, pale walls: the bright dots (you, your team, the other team) are what you read.
        if (wl[i]) { d[o] = 132; d[o + 1] = 118; d[o + 2] = 188; d[o + 3] = 255; }
        else if (pt[i]) { d[o] = 44; d[o + 1] = 34; d[o + 2] = 84; d[o + 3] = 235; }
        else { d[o] = 24; d[o + 1] = 14; d[o + 2] = 50; d[o + 3] = 225; }
      }
      this.mapCtx.putImageData(this.mapImg, 0, 0);
      // Allies & me as dots.
      const last = this.snaps[this.snaps.length - 1];
      if (last) for (const [id, p] of last.players) {
        const info = this.infos.get(id);
        if (p.life <= 0 || p.hidden) continue;
        if (id === this.myId) continue;
        // Teammates: round, your colour, white edge. The other team: a diamond in theirs, dark edge.
        const mate = info.team === this.myTeam, c = this.mapCtx, x = p.x / CELL, y = p.y / CELL;
        c.fillStyle = this.colors[info.team] || (mate ? '#fff' : '#ff2d55'); c.strokeStyle = mate ? '#fff' : '#000'; c.lineWidth = 0.9;
        c.beginPath(); if (mate) c.arc(x, y, 2.3, 0, 7); else { c.moveTo(x, y - 3); c.lineTo(x + 3, y); c.lineTo(x, y + 3); c.lineTo(x - 3, y); c.closePath(); }
        c.fill(); c.stroke();
      }
      // You: a white arrow pointing the way you're facing.
      { const c = this.mapCtx, mex = this.me.x / CELL, mey = this.me.y / CELL, ya = this.yaw ?? 0, co = Math.cos(ya), si = Math.sin(ya);
        c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 0.9; c.beginPath();
        c.moveTo(mex + co * 5.5, mey + si * 5.5); c.lineTo(mex - co * 3 - si * 3.4, mey - si * 3 + co * 3.4); c.lineTo(mex - co * 1.2, mey - si * 1.2); c.lineTo(mex - co * 3 + si * 3.4, mey - si * 3 - co * 3.4);
        c.closePath(); c.fill(); c.stroke(); }
      if (this.hillView) {
        const h = this.hillView, c = this.mapCtx;
        c.strokeStyle = h.t >= 0 ? this.colors[h.t] : '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(h.x / CELL, h.y / CELL, h.r / CELL, 0, 7); c.stroke();
      }
      if (this.item) { this.mapCtx.fillStyle = '#ffd23f'; this.mapCtx.fillRect(this.item[0] / CELL - 2, this.item[1] / CELL - 2, 4, 4); }
      if (last && !this.me.alive) {      // choosing where to drop: teammates get a ring, your pick a bright one
        for (const [id, p] of last.players) { const inf = this.infos.get(id); if (id === this.myId || inf.team !== this.myTeam || p.life <= 0) continue;
          this.mapCtx.strokeStyle = id === this.dropTo ? '#c8ff1a' : '#fff'; this.mapCtx.lineWidth = id === this.dropTo ? 2.2 : 1.2;
          this.mapCtx.beginPath(); this.mapCtx.arc(p.x / CELL, p.y / CELL, id === this.dropTo ? 6 : 4.6, 0, 7); this.mapCtx.stroke(); } }
      for (const it of this.interactives || []) {
        if (it.t === 'pad') { this.mapCtx.strokeStyle = '#ffd23f'; this.mapCtx.lineWidth = 1.2; this.mapCtx.beginPath(); this.mapCtx.arc(it.x, it.y, it.r * 0.8, 0, 7); this.mapCtx.stroke(); }
        else if (it.t === 'barrel' || it.t === 'totem') { const o = this.objViews?.get(it.id); if (o && (o.t === 'totem' || o.node.isEnabled())) { this.mapCtx.fillStyle = o.team >= 0 ? this.colors[o.team] : '#fff'; this.mapCtx.fillRect(it.x - 1.6, it.y - 1.6, 3.2, 3.2); } }
      }
      if (this.cans) { this.mapCtx.fillStyle = '#ffd23f'; this.mapCtx.strokeStyle = '#000'; this.mapCtx.lineWidth = 0.6; for (const c of this.cans.values()) { this.mapCtx.beginPath(); this.mapCtx.arc(c.x / CELL, c.y / CELL, 2.2, 0, 7); this.mapCtx.fill(); this.mapCtx.stroke(); } }
    }
  }

  banner(text, kind) {
    const b = this.hudEls.banner;
    b.textContent = text; b.className = `banner show ${kind || ''}`;
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => { b.className = 'banner'; }, 2600);
  }

  toast(text) { window.dispatchEvent(new CustomEvent('sp-toast', { detail: { msg: text, kind: 'info' } })); }

  feed(text, team) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.borderColor = this.colors[team];
    this.hudEls.feed.prepend(el);
    setTimeout(() => el.remove(), 4500);
    while (this.hudEls.feed.children.length > 4) this.hudEls.feed.lastChild.remove();
  }

  flash() { this.shake = 0.25; }

  /** Crosshair "X" when your paint lands; bigger and gold for a splat. */
  /** Hit marker on the crosshair. kind: 'pred' (my dart touched someone on my screen), false (the
   *  server confirmed a hit), true (tagged out). A confirmed hit replaces a predicted tick. */
  hitMarker(kind) {
    const el = this.hudEls?.hitmark || this.hud.querySelector('.hitmark');
    if (!el) return;
    if (kind === 'pred' && /\bon\b/.test(el.className) && !/pred/.test(el.className)) return;   // a real one is showing
    if (this.xhLocal) { el.style.left = `${this.xhLocal.x}px`; el.style.top = `${this.xhLocal.y}px`; }
    el.className = 'hitmark'; void el.offsetWidth;
    el.className = 'hitmark on' + (kind === true ? ' splat' : kind === 'pred' ? ' pred' : '');
  }

  /** Whoever got hit flashes white and squishes for a moment. */
  hitFlash(id) {
    const v = this.puppets.get(id); if (!v) return;
    v.hitT = 1;
  }

  /** Red arc at the edge of the screen pointing at whoever just hit me (fades in ~0.8 s). */
  damageFrom(attackerId) {
    const el = this.hudEls?.dmgdir; if (!el) return;
    const v = this.puppets.get(attackerId);
    if (!v?.p?.root) return;
    const r = v.p.root.position, md = this.meDraw();
    const dx = r.x - toX(md.x), dz = r.z - toZ(md.y);
    // Angle relative to where the camera looks (server angles: y points down, so + is to your right).
    // 0 = straight ahead, drawn at the top of the screen; CSS rotates clockwise like the server does.
    let rel = Math.atan2(-dz, dx) - (this.camYaw ?? 0); rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    el.style.setProperty('--rot', `${(rel * 180 / Math.PI).toFixed(1)}deg`);
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }

  /** Quick chat: preset callouts to your team. */
  setupQuickChat() {
    const box = this.hud.querySelector('.qc');
    if (!box) return;
    const stop = e => e.stopPropagation();
    box.addEventListener('touchstart', stop, { passive: true }); box.addEventListener('pointerdown', stop);
    box.querySelector('.qc-open').onclick = () => box.classList.toggle('open');
    for (const b of box.querySelectorAll('[data-qc]')) b.onclick = () => { this.net.send({ t: 'qc', i: Number(b.dataset.qc) }); box.classList.remove('open'); };
    const key = e => {
      if (this.state !== 'play' || e.repeat || e.target.tagName === 'INPUT') return;
      const i = '123456'.indexOf(e.key);
      if (i >= 0 && i < QUICK_CHAT.length) this.net.send({ t: 'qc', i });
    };
    window.addEventListener('keydown', key);
    this.disposers.push(() => window.removeEventListener('keydown', key));
  }

  // ------------------------------------------------------------------ end of match
  /**
   * The line-up shown over the fly-in: who is on which side, with faces, before the match starts.
   * Team modes put your side on the left; free-for-all modes show everyone in one row.
   */
  showLineup(box) {
    if (!box) return;
    const solo = this.rules === 'ffa' || this.rules === 'infected';
    const side = (list, cls, color, label) => {
      const row = document.createElement('div'); row.className = 'lu-side ' + cls; row.style.setProperty('--tc', solo ? '#ff3fa4' : color);
      if (label) { const l = document.createElement('em'); l.textContent = label; row.append(l); }
      list = list.slice().sort((a, b) => (b.id === this.myId) - (a.id === this.myId));   // you first
      for (const p of list) {
        const c = document.createElement('div'); c.className = 'lu-kid' + (p.id === this.myId ? ' me' : '');
        c.style.setProperty('--tc', solo ? '#ff3fa4' : color);
        const img = document.createElement('img'); img.alt = ''; img.src = `/img/portraits/${encodeURIComponent(p.char)}.png`;
        img.onerror = () => { img.style.visibility = 'hidden'; };
        const n = document.createElement('span'); n.textContent = p.id === this.myId ? 'YOU' : p.name;
        const f = document.createElement('i'); f.append(img);
        c.append(f, n); row.append(c);
      }
      return row;
    };
    const ps = this.init.players;
    if (solo) box.append(side(ps, 'all'));
    else {
      const vs = document.createElement('b'); vs.className = 'lu-vs'; vs.textContent = 'VS';
      box.append(side(ps.filter(p => p.team === this.myTeam), 'mine', this.colors[this.myTeam], 'YOUR CREW'), vs,
        side(ps.filter(p => p.team !== this.myTeam), 'theirs', this.colors[1 - this.myTeam], 'THEM'));
    }
    box.classList.remove('hide');
    this.hud.classList.add('lining');          // the dart counter and buttons step aside until GO
  }

  /** Countdown finished: GO! */
  startPlay() {
    this.state = 'play';
    const lu = this.hud?.querySelector('.lineup');
    if (lu) { lu.classList.add('out'); setTimeout(() => lu.remove(), 450); }
    this.hud?.classList.remove('lining');
    const c = this.hudEls?.center;
    if (c) {
      c.textContent = 'GO!'; c.className = 'center-msg start-count go';
      setTimeout(() => { if (this.hudEls && c.textContent === 'GO!') { c.textContent = ''; c.className = 'center-msg'; } }, 900);
    }
    this.audio?.fanfare?.(true);
  }

  startJudging() {
    this.state = 'judging';
    this.hudEls.center.className = 'center-msg judge';
    this.hudEls.center.textContent = this.left > 0 ? 'GAME!' : "TIME'S UP!";
    this.audio?.stopMusic();
    // The final whistle: a big card with the result while the camera pulls up, then the podium.
    setTimeout(() => {
      if (!this.hudEls || this.state !== 'judging') return;
      this.hudEls.center.textContent = '';
      const r = this.finalResult || { sc: this.lastSc || [0, 0], win: -1, top: [] };   // the freeze event arrives in the same snapshot
      const me = this.myTeam, el = document.createElement('div');
      let title, score;
      if (this.rules === 'ffa') {
        const champ = r.top.includes(this.myId) ? null : this.infos.get(r.top[0]);
        title = champ ? `${champ.name} wins!` : 'You win!';
        score = `<b>${r.sc[0]}</b><small>tags</small>`;
      } else if (this.rules === 'infected') {
        title = r.win === 0 ? (me === 0 ? 'You stayed untagged!' : 'The untagged made it.') : (me === 1 ? 'The swamp got everyone.' : 'Everyone got swamped.');
        score = `<b style="color:${this.colors[0]}">${r.sc[0]}</b><small>untagged</small><s>·</s><b style="color:#7bd34a">${r.sc[1]}</b><small>swamp</small>`;
      } else {
        title = r.win === -1 ? "It's a tie!" : r.win === me ? 'Your team wins!' : 'The other team wins!';
        score = `<b style="color:${this.colors[me]}">${r.sc[me]}</b><s>–</s><b style="color:${this.colors[1 - me]}">${r.sc[1 - me]}</b>`;
      }
      const won = this.rules === 'ffa' ? r.top.includes(this.myId) : this.rules === 'infected' ? (r.win === 0 ? me === 0 : me === 1) : r.win === me;
      el.className = 'finale ' + (r.win === -1 && this.rules !== 'ffa' ? 'tie' : won ? 'win' : 'lose');
      el.innerHTML = `<div class="fn-title">${title}</div><div class="fn-score">${score}</div>`;
      el.querySelector('.fn-title').textContent = title;
      this.hud.appendChild(el); this.judgeEl = el;
      this.audio?.verdict?.(); pad.rumble(260, 0.9, 0.6);
    }, 900);
    // Pull the camera up for a view of the whole arena.
    this.havePos = true;
    this.camSnapped = true;
    this.overview = true;
    try { document.exitPointerLock?.(); } catch {}
  }

  /** Switch graphics quality mid-match (Settings). Resolution, effects and outlines change at once. */
  applyQuality(choice) {
    const q = choice === 'auto' ? detectQuality() : choice;
    if (q === this.quality) return;
    const B2 = BABYLON;
    if (this.ultra && q !== 'ultra') { try { this.ultra.dispose(); } catch { /* ignore */ } this.ultra = null; }
    this.quality = q;
    this.dpr = Math.min(window.devicePixelRatio || 1, { ultra: 2, high: 2, medium: 1.75, low: 1 }[q] || 1);
    this.engine.setHardwareScalingLevel(1 / this.dpr);
    try { this.fx?.dispose(); } catch { /* ignore */ }
    this.fx = setupPostFX(this.scene, this.cam, q); this.fxLean = false;
    const lines = q !== 'low';
    this.outlinesOff = !lines;
    for (const pm of this.arena.propMeshes) if (pm.mesh) pm.mesh.renderOutline = lines;
    for (const v of this.puppets.values()) for (const m of v.p.parts) if (m.renderOutline !== undefined && m.outlineWidth) m.renderOutline = lines;
    this.fpsT = 0; this.fpsN = 0;
    document.body.classList.toggle('q-low', q === 'low');
    void B2;
  }

  finish(endMsg) {
    this.state = 'done';
    this.audio?.stopMusic();
    const line = endMsg.result.players?.find(p => p.id === this.myId);
    this.audio?.fanfare(line?.won ?? endMsg.result.winner === this.myTeam);
    setTimeout(() => this.onEnd?.(endMsg, this), 300);
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.inputTimer);
    for (const d of this.disposers) d();
    window.removeEventListener('resize', this.onResize);
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
    this.judgeEl = null;
    this.hud.innerHTML = '';
    this.hudEls = null;
    this.audio?.stopMusic();
  }
}

// Key bindings (saved per device; remappable in Settings).
export const DEFAULT_BINDS = { up: 'w', down: 's', left: 'a', right: 'd', jump: ' ', swim: 'shift', dash: 'f', sub: 'q', special: 'e', fire2: 'g', map: 'm', reload: 'r' };
export function loadBinds() {
  try {
    const saved = JSON.parse(localStorage.getItem('sp_binds') || '{}');
    // Older saves used Space for swim and Shift for dash: move to the new layout.
    if (!saved.jump && (saved.swim === ' ' || saved.dash === 'shift')) { delete saved.swim; delete saved.dash; }
    return { ...DEFAULT_BINDS, ...saved };
  } catch { return { ...DEFAULT_BINDS }; }
}
export function saveBinds(b) { try { localStorage.setItem('sp_binds', JSON.stringify(b)); } catch {} }
