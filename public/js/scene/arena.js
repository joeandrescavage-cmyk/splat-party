// Builds a stage's 3D arena: themed floor (detailed canvas texture with baked
// soft prop shadows), surrounding room walls, props, and paint-coat skins.
/* global BABYLON */
import { SURROUND, drawLedge, P as SCENERY } from './surround.js';
import { Kit, glossMaterial, gooMaterial } from './materials.js';
import { PROPS } from './props.js';
import { buildDecor, floorLighting } from './decor.js';
import { WEATHER } from '/shared/config.js';
const B = BABYLON;
const PI = Math.PI;

export const THEMES = {
  school:   { floor: '#d9d4c7', alt: '#c9c3b4', wall: '#9fd9e8', trim: '#ff8a5c', sky: '#8fd8ff', light: [1, 0.98, 0.92], summer: true },
  bowling:  { floor: '#d8a464', alt: '#c99357', wall: '#ff7f6b', trim: '#ffd23f', sky: '#8fd8ff', light: [1, 0.98, 0.92], summer: true },
  rink:     { floor: '#7fd3e6', alt: '#6cc6db', wall: '#2bb5c9', trim: '#ff5fa2', sky: '#9fe0ff', light: [1, 0.98, 0.94], summer: true },
  mall:     { floor: '#f3ead6', alt: '#e6dbc2', wall: '#fff6e0', trim: '#ff8a5c', sky: '#a9e4ff', light: [1, 1, 0.96] },
  bedroom:  { floor: '#6fc4e8', alt: '#5fb6dc', wall: '#ffe08a', trim: '#ff5fa2', sky: '#9fe0ff', light: [1, 0.97, 0.9], summer: true },
  arcade:   { floor: '#5b46c9', alt: '#5240b8', wall: '#7a3fb0', trim: '#ffb347', sky: '#ffb889', light: [1, 0.92, 0.86], summer: true },
  christmas:{ floor: '#8a5a3a', alt: '#7a4e32', wall: '#7a1c1c', trim: '#ffd23f', sky: '#0f1a33', light: [1, 0.92, 0.8] },
  warehouse:{ floor: '#c9c2b4', alt: '#bdb6a8', wall: '#4fb3d9', trim: '#ffd23f', sky: '#8fd8ff', light: [1, 0.98, 0.92] },
  docks:    { floor: '#7c8794', alt: '#727d8a', wall: '#3f6c8f', trim: '#ffd23f', sky: '#9fd4ff', light: [1, 0.98, 0.95] },
  waterpark:{ floor: '#f6e2b3', alt: '#ecd49c', wall: '#37b6e8', trim: '#ff5fa2', sky: '#8fdcff', light: [1, 1, 0.96] },
  junkyard: { floor: '#a08462', alt: '#937857', wall: '#7a5a3c', trim: '#ffb703', sky: '#ffd9a8', light: [1, 0.93, 0.82] },
  pirate:   { floor: '#ecd9a4', alt: '#e0cb92', wall: '#2b8aa8', trim: '#ffd23f', sky: '#8fe0ff', light: [1, 0.98, 0.9] },
  subway:   { floor: '#d9d2c2', alt: '#cdc6b6', wall: '#f4f7fb', trim: '#ff8a5c', sky: '#8fd8ff', light: [1, 0.98, 0.92] },
  city:     { floor: '#a3aab8', alt: '#979eac', wall: '#7fc8e8', trim: '#ffd23f', sky: '#8fd8ff', light: [1, 0.98, 0.92] },
  newyear:  { floor: '#2a2340', alt: '#241e38', wall: '#0b0618', trim: '#ffd23f', sky: '#05030c', light: [0.85, 0.85, 1] },
};

// ---------------------------------------------------------------------------
// Floor texture painters. ppc = pixels per cell.
function noise(c, W, H, n, alpha) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * alpha})`;
    c.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

const FLOORS = {
  school(c, W, H, ppc, T) {                     // linoleum tiles with flecks
    const s = ppc * 6;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      c.fillStyle = ((x + y) / s) % 2 ? T.floor : T.alt; c.fillRect(x, y, s, s);
    }
    noise(c, W, H, W * H / 40, 0.12);
    c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 1;
    for (let y = 0; y < H; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let x = 0; x < W; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  },
  bowling(c, W, H, ppc, T) {                    // polished wood lanes
    const plank = ppc * 1.2;
    for (let y = 0; y < H; y += plank) {
      c.fillStyle = Math.random() < 0.5 ? T.floor : T.alt; c.fillRect(0, y, W, plank);
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, y, W, 1);
      for (let x = Math.random() * 300; x < W; x += 200 + Math.random() * 300) c.fillRect(x, y, 1, plank);
    }
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.12)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  },
  rink(c, W, H, ppc, T) {
    FLOORS.bowling(c, W, H, ppc, T);
    c.fillStyle = 'rgba(80,0,120,.10)'; c.fillRect(0, 0, W, H);
  },
  mall(c, W, H, ppc, T) {                       // marble tiles
    const s = ppc * 8;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      c.fillStyle = ((x + y) / s) % 2 ? T.floor : T.alt; c.fillRect(x, y, s, s);
      c.strokeStyle = 'rgba(120,110,100,.25)'; c.lineWidth = 1.5;
      for (let v = 0; v < 3; v++) {               // marble veins
        c.beginPath(); c.moveTo(x + Math.random() * s, y);
        c.bezierCurveTo(x + Math.random() * s, y + s * 0.3, x + Math.random() * s, y + s * 0.7, x + Math.random() * s, y + s); c.stroke();
      }
    }
    c.strokeStyle = 'rgba(0,0,0,.15)';
    for (let y = 0; y < H; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let x = 0; x < W; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  },
  bedroom(c, W, H, ppc, T) {                    // fuzzy carpet (you're tiny, so the fibers are big!)
    c.fillStyle = T.floor; c.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 25; i++) {
      c.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '20,20,80'},${0.08 + Math.random() * 0.12})`;
      const x = Math.random() * W, y = Math.random() * H;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.random() * 4 - 2, y + Math.random() * 4 - 2); c.stroke();
    }
    // Crumbs & a lost game cartridge.
    for (let i = 0; i < 40; i++) { c.fillStyle = '#e8c27a'; c.fillRect(Math.random() * W, Math.random() * H, ppc * 0.3, ppc * 0.25); }
  },
  arcade(c, W, H, ppc, T) {                     // neon space carpet
    c.fillStyle = T.floor; c.fillRect(0, 0, W, H);
    const cols = ['#ff3fa4', '#48e5ff', '#ffd23f', '#9b5de5', '#7bd33f'];
    for (let i = 0; i < W * H / 2500; i++) {
      c.strokeStyle = cols[i % cols.length]; c.lineWidth = 2 + Math.random() * 2;
      const x = Math.random() * W, y = Math.random() * H, s = ppc * (0.6 + Math.random() * 1.2);
      const k = i % 4;
      c.beginPath();
      if (k === 0) { c.arc(x, y, s / 2, 0, 7); }
      else if (k === 1) { c.moveTo(x, y - s / 2); c.lineTo(x + s / 2, y + s / 2); c.lineTo(x - s / 2, y + s / 2); c.closePath(); }
      else if (k === 2) { c.moveTo(x - s, y); c.quadraticCurveTo(x, y - s, x + s, y); }
      else { c.moveTo(x - s / 2, y); c.lineTo(x + s / 2, y); c.moveTo(x, y - s / 2); c.lineTo(x, y + s / 2); }
      c.stroke();
    }
  },
  christmas(c, W, H, ppc, T) {                  // warm workshop planks dusted with snow
    FLOORS.bowling(c, W, H, ppc, T);
    for (let i = 0; i < W * H / 200; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`; c.beginPath(); c.arc(Math.random() * W, Math.random() * H, Math.random() * 2.2, 0, 7); c.fill(); }
  },
  newyear(c, W, H, ppc, T) {                    // rooftop deck tiles with scattered confetti
    const s = ppc * 5;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { c.fillStyle = ((x + y) / s) % 2 ? T.floor : T.alt; c.fillRect(x, y, s, s); }
    const cols = ['#ffd23f', '#7b5cff', '#ff3fa4', '#48e5ff', '#ffffff'];
    for (let i = 0; i < W * H / 600; i++) {
      c.save(); c.translate(Math.random() * W, Math.random() * H); c.rotate(Math.random() * 3);
      c.fillStyle = cols[i % cols.length]; c.fillRect(-ppc * 0.25, -ppc * 0.1, ppc * 0.5, ppc * 0.2); c.restore();
    }
  },
};

// Floor decals (walkable props flagged floor: true).
const DECALS = {
  rug(c, x, y, w, h) {
    c.fillStyle = '#c0392b'; c.fillRect(x, y, w, h);
    c.strokeStyle = '#f5d76e'; c.lineWidth = w * 0.03; c.strokeRect(x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.88);
    c.fillStyle = '#2e4053'; c.fillRect(x + w * 0.3, y + h * 0.3, w * 0.4, h * 0.4);
    for (let i = 0; i < 10; i++) { c.fillStyle = '#f5d76e'; c.fillRect(x - 6, y + (i + 0.5) * h / 10, 6, 3); c.fillRect(x + w, y + (i + 0.5) * h / 10, 6, 3); }
  },
  paperBall(c, x, y, w, h) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x + w / 2, y + h / 2, w / 2, 0, 7); c.fill(); c.strokeStyle = '#bbb'; c.stroke(); },
  laneArrows(c, x, y, w, h) {
    c.fillStyle = 'rgba(30,20,60,.55)';
    for (let i = 0; i < 7; i++) {
      const ax = x + w * 0.7, ay = y + (i + 0.5) * h / 7, s = h / 18;
      c.beginPath(); c.moveTo(ax + s * 2, ay); c.lineTo(ax, ay - s); c.lineTo(ax, ay + s); c.fill();
    }
    for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(x + w * 0.2, y + (i + 0.5) * h / 10, 3, 0, 7); c.fill(); }
  },
  rinkLines(c, x, y, w, h) {
    c.strokeStyle = 'rgba(255,63,164,.5)'; c.lineWidth = 6;
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.42, h * 0.4, 0, 0, 7); c.stroke();
    c.strokeStyle = 'rgba(72,229,255,.5)';
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.3, h * 0.27, 0, 0, 7); c.stroke();
    c.strokeStyle = 'rgba(255,210,63,.4)'; c.setLineDash([20, 20]);
    c.beginPath(); c.moveTo(x + w / 2, y + h * 0.1); c.lineTo(x + w / 2, y + h * 0.9); c.stroke(); c.setLineDash([]);
  },
  mallTiles(c, x, y, w, h) {
    const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) / 2;
    for (let i = 0; i < 16; i++) {                // compass rose inlay
      c.fillStyle = i % 2 ? '#c9a66b' : '#6b8fb3';
      c.beginPath(); c.moveTo(cx, cy);
      c.arc(cx, cy, r * (i % 2 ? 0.7 : 1), (i / 16) * PI * 2, ((i + 1) / 16) * PI * 2); c.fill();
    }
  },
  rugRound(c, x, y, w, h) {
    const cx = x + w / 2, cy = y + h / 2;
    const cols = ['#ffd23f', '#ff7a00', '#f72585', '#7b5cff', '#18c2ff'];
    for (let i = 0; i < 5; i++) { c.fillStyle = cols[i]; c.beginPath(); c.ellipse(cx, cy, w / 2 * (1 - i * 0.18), h / 2 * (1 - i * 0.18), 0, 0, 7); c.fill(); }
  },
  sock(c, x, y, w, h) {
    c.fillStyle = '#fff'; c.fillRect(x, y, w * 0.7, h); c.beginPath(); c.ellipse(x + w * 0.75, y + h / 2, w * 0.25, h * 0.6, 0, 0, 7); c.fill();
    c.fillStyle = '#e01e37'; c.fillRect(x, y, w * 0.12, h); c.fillRect(x + w * 0.2, y, w * 0.08, h);
  },
  dancePad(c, x, y, w, h) {
    c.fillStyle = '#222'; c.fillRect(x, y, w, h);
    const cols = ['#ff3fa4', '#48e5ff', '#ffd23f', '#7bd33f'];
    const s = w / 3;
    [[1, 0], [0, 1], [2, 1], [1, 2]].forEach(([gx, gy], i) => {
      c.fillStyle = cols[i]; c.fillRect(x + gx * s + 4, y + gy * (h / 3) + 4, s - 8, h / 3 - 8);
    });
  },
  snowRug(c, x, y, w, h) {
    c.fillStyle = 'rgba(255,255,255,.9)';
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(200,230,255,.8)';
    for (let i = 0; i < 6; i++) {                 // snowflake
      c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(i * PI / 3);
      c.fillRect(-3, 0, 6, Math.min(w, h) * 0.35); c.fillRect(-14, Math.min(w, h) * 0.2, 28, 5); c.restore();
    }
  },
  danceFloor(c, x, y, w, h) {
    const n = 8, sw = w / n, sh = h / n, cols = ['#ffd23f', '#7b5cff', '#ff3fa4', '#48e5ff'];
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
      c.fillStyle = cols[(gx * 3 + gy * 5) % cols.length]; c.globalAlpha = 0.55;
      c.fillRect(x + gx * sw + 2, y + gy * sh + 2, sw - 4, sh - 4);
    }
    c.globalAlpha = 1;
  },
};

/** Paint the floor canvas: base, decals, baked soft shadows under props. */
function paintFloor(canvas, theme, info, ppc) {
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const T = THEMES[theme] || THEMES.school;
  (FLOORS[theme] || FLOORS.school)(c, W, H, ppc, T);
  for (const p of info.props) if (p.floor && DECALS[p.p]) DECALS[p.p](c, p.x * ppc, p.y * ppc, p.w * ppc, p.h * ppc);
  floorLighting(c, theme, W, H, ppc);
  // Soft contact shadows under solid props (offset toward the light).
  for (const p of info.props) {
    if (p.floor) continue;
    const cx = (p.x + p.w / 2 + 0.6) * ppc, cy = (p.y + p.h / 2 + 0.8) * ppc;
    const rx = (p.w / 2 + 1.2) * ppc, ry = (p.h / 2 + 1.2) * ppc;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(0,0,0,.38)'); g.addColorStop(0.7, 'rgba(0,0,0,.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, 7); c.fill();
  }
  // Team nests: glowing launch pads.
  info.nests.forEach((n, t) => {
    const cx = (n.x + 0.5) * ppc, cy = (n.y + 0.5) * ppc, r = 5.5 * ppc;
    c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = ppc * 0.4; c.setLineDash([ppc, ppc * 0.6]);
    c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); c.setLineDash([]);
  });
}

function shadeHex(hex, amt) {
  const c = B.Color3.FromHexString(hex);
  const f = v => Math.max(0, Math.min(1, amt < 0 ? v * (1 + amt) : v + (1 - v) * amt));
  return new B.Color3(f(c.r), f(c.g), f(c.b)).toHexString();
}

/** Room walls around the arena, with themed details painted on. */
function wallTexture(scene, theme, lengthUnits) {
  const T = THEMES[theme] || THEMES.school;
  const W = Math.min(2048, Math.round(lengthUnits * 12)), H = 160;
  const t = new B.DynamicTexture('wallTex', { width: W, height: H }, scene, true);
  const c = t.getContext();
  c.fillStyle = T.wall; c.fillRect(0, 0, W, H);
  c.fillStyle = T.trim; c.fillRect(0, H - 18, W, 18); c.fillRect(0, 0, W, 8);
  const step = 220;
  for (let x = 40; x < W - 120; x += step) {
    switch (theme) {
      case 'school':   // 3D wall decor covers the back wall; side walls get a few posters
        if ((x / step) % 2 < 1) { c.fillStyle = ['#ffd23f', '#7bd33f', '#ff9fb6'][(x / step) % 3 | 0]; c.fillRect(x + 40, 40, 80, 70); c.fillStyle = '#333'; c.font = 'bold 14px sans-serif'; c.fillText(['SUMMER!', 'NO HW!', 'BYE!'][(x / step) % 3 | 0], x + 48, 82); }
        break;
      case 'schoolOld':
        if ((x / step) % 3 < 1) { c.fillStyle = '#2f4f3f'; c.fillRect(x, 30, 160, 90); c.strokeStyle = '#8b5a2b'; c.lineWidth = 6; c.strokeRect(x, 30, 160, 90); c.fillStyle = '#eee'; c.font = '18px sans-serif'; c.fillText('2 + 2 = 🐟', x + 30, 80); }
        else if ((x / step) % 3 < 2) { c.fillStyle = '#cfefff'; c.fillRect(x + 20, 30, 120, 90); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(x + 20, 30, 120, 90); c.beginPath(); c.moveTo(x + 80, 30); c.lineTo(x + 80, 120); c.stroke(); }
        else { c.fillStyle = '#ffd23f'; c.fillRect(x + 40, 40, 80, 70); c.fillStyle = '#333'; c.font = 'bold 14px sans-serif'; c.fillText('READ!', x + 55, 82); }
        break;
      case 'bowling': case 'rink': case 'arcade': case 'newyear': {  // neon signs
        const cols = theme === 'newyear' ? ['#ff3fa4', '#48e5ff', '#ffd23f', '#9b5de5'] : ['#ffffff', '#ffd23f', '#ff5fa2', '#7ad3ff'];
        const words = { bowling: ['STRIKE!', 'NEON', 'SNACKS', 'LANES'], rink: ['SKATE', 'NEON', 'ROLL', 'RADICAL'], arcade: ['HI SCORE', 'PLAY', 'TOTALLY', 'ARCADE'], newyear: ['PARTY', 'CHEERS', '★', 'MIDNIGHT'] }[theme];
        const word = words[(x / step) % 4 | 0];
        if (theme === 'newyear') { c.shadowColor = cols[(x / step) % 4 | 0]; c.shadowBlur = 16; c.strokeStyle = c.shadowColor; c.lineWidth = 5; c.font = 'bold 34px sans-serif'; c.strokeText(word, x, 90); c.shadowBlur = 0; }
        else { c.font = 'bold 30px sans-serif'; const tw = c.measureText(word).width; c.fillStyle = cols[(x / step) % 4 | 0]; c.fillRect(x - 10, 56, tw + 20, 46); c.fillStyle = '#222'; c.fillText(word, x, 90); }
        break;
      }
      case 'mall':     // storefronts
        c.fillStyle = ['#ffb3c6', '#bde0fe', '#caffbf', '#ffd6a5'][(x / step) % 4 | 0]; c.fillRect(x, 24, 180, 112);
        c.fillStyle = '#eaf6ff'; c.fillRect(x + 12, 56, 156, 72);
        c.fillStyle = '#333'; c.font = 'bold 18px sans-serif'; c.fillText(['SWIM SHOP', 'SUNGLASSES', 'ICE CREAM', 'SURF'][(x / step) % 4 | 0], x + 30, 48);
        break;
      case 'bedroom':  // posters, window, shelf
        if ((x / step) % 2 < 1) { c.fillStyle = ['#7b5cff', '#ff3fa4', '#18c2ff'][(x / step) % 3 | 0]; c.fillRect(x + 20, 30, 110, 90); c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.fillText(['SURF TOUR', 'LEVEL UP', 'BEACH!'][(x / step) % 3 | 0], x + 30, 80); }
        else { c.fillStyle = '#9fd8ff'; c.fillRect(x, 26, 150, 100); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(x, 26, 150, 100); }
        break;
      case 'christmas': // wreaths, windows with snow
        c.strokeStyle = '#1f8a3a'; c.lineWidth = 14; c.beginPath(); c.arc(x + 60, 75, 34, 0, 7); c.stroke();
        c.fillStyle = '#e3262f'; c.fillRect(x + 52, 105, 16, 14);
        c.fillStyle = '#1b2a4a'; c.fillRect(x + 120, 30, 80, 90); c.fillStyle = '#fff';
        for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(x + 120 + Math.random() * 80, 30 + Math.random() * 90, 2, 0, 7); c.fill(); }
        break;
    }
  }
  t.update();
  return t;
}

/**
 * Build the arena. info = { w, h, walls, nests, props, theme }
 * Returns { root, propMeshes: [{mesh, skin, box}], live: [{tex, draw}], ground, paintTex, paintData, gooMats }
 */
export function buildArena(scene, info, { colors, quality, liquid = { color: '#5cc8ff', alpha: 0.62 } }) {
  const { w, h } = info;
  const theme = info.theme;
  const W = WEATHER[info.weather] || WEATHER.sun;
  // Rainy days: a soft grey-blue sky (never dark) and a little less sun.
  const T0 = THEMES[theme] || THEMES.school;
  const T = W.sky ? { ...T0, sky: B.Color3.Lerp(B.Color3.FromHexString(T0.sky), B.Color3.FromHexString(W.sky), 0.75).toHexString(), light: T0.light.map(v => v * 0.96) } : T0;
  const root = new B.TransformNode('arena', scene);

  // ---- Floor
  const ppc = quality === 'low' ? 6 : quality === 'medium' ? 9 : quality === 'ultra' ? 16 : 12;
  const floorTex = new B.DynamicTexture('floorTex', { width: Math.min(4096, w * ppc), height: Math.min(4096, h * ppc) }, scene, true);
  paintFloor(floorTex.getContext().canvas, theme, info, floorTex.getSize().width / w);
  floorTex.update();
  floorTex.anisotropicFilteringLevel = quality === 'low' ? 1 : quality === 'ultra' ? 16 : 4;
  const ground = B.MeshBuilder.CreateGround('ground', { width: w, height: h }, scene);
  ground.position.set(w / 2, 0, -h / 2);
  const gm = new B.StandardMaterial('groundMat', scene);
  gm.diffuseTexture = floorTex;
  gm.specularColor = W.rate ? new B.Color3(0.32, 0.34, 0.38) : new B.Color3(0.08, 0.08, 0.08);   // wet floors shine in the rain
  if (W.rate) gm.specularPower = 48;
  ground.material = gm;
  ground.parent = root;
  ground.freezeWorldMatrix(); gm.freeze();

  // Outer floor beyond the walls (so the camera never sees void).
  const outer = B.MeshBuilder.CreateGround('outer', { width: w + 120, height: h + 120 }, scene);
  outer.position.set(w / 2, -0.05, -h / 2);
  const om = new B.StandardMaterial('outerMat', scene);
  const SUR = SURROUND[theme] || null;
  const surroundTicks = [];
  if (SUR?.ground === 'water') {
    // Animated sea: a tiling wave texture that drifts.
    const wt = new B.DynamicTexture('seaTex', { width: 256, height: 256 }, scene, true), c = wt.getContext();
    c.fillStyle = '#1f8fd0'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { const y = (i * 37) % 256, x = (i * 91) % 256; c.strokeStyle = i % 3 ? 'rgba(255,255,255,.28)' : 'rgba(10,70,140,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 22, y - 9, x + 44, y); c.stroke(); }
    wt.update(); wt.uScale = 14; wt.vScale = 14;
    om.diffuseTexture = wt; om.emissiveColor = new B.Color3(0.12, 0.22, 0.3); om.specularColor = new B.Color3(0.4, 0.4, 0.4);
    surroundTicks.push(t => { wt.uOffset = t * 0.012; wt.vOffset = Math.sin(t * 0.3) * 0.02; });
    outer.scaling.set(2.2, 1, 2.2);
    outer.material = om; outer.parent = root;
  } else {
    om.diffuseColor = SUR?.ground ? B.Color3.FromHexString(SUR.ground) : T.summer ? B.Color3.FromHexString('#86d06a') : B.Color3.FromHexString(T.alt).scale(0.6); om.specularColor = B.Color3.Black();
    outer.material = om; outer.parent = root; outer.freezeWorldMatrix(); om.freeze();
  }

  // ---- Neon hit marks (1 texel per cell; R = team 1, G = team 2, value = how fresh).
  const wetCols = [colors[0], colors[1]];
  const paintData = new Uint8Array(w * h * 4);
  const paintTex = B.RawTexture.CreateRGBATexture(paintData, w, h, scene, false, false, B.Texture.BILINEAR_SAMPLINGMODE);
  paintTex.wrapU = paintTex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
  const gooFloor = gooMaterial(scene, paintTex, w, h, wetCols, { name: 'gooFloor', opacity: liquid.alpha });
  const paintPlane = B.MeshBuilder.CreateGround('paintPlane', { width: w, height: h, subdivisions: 1 }, scene);
  paintPlane.position.set(w / 2, 0.03, -h / 2);
  paintPlane.material = gooFloor;
  paintPlane.parent = root;
  paintPlane.freezeWorldMatrix();
  const gooSkin = gooMaterial(scene, paintTex, w, h, wetCols, { name: 'gooSkin', inflate: 0.11, sampleIn: 0.56, opacity: Math.min(1, liquid.alpha + 0.1) });   // must sit outside the outline shell (0.07), or the outline's depth hides the paint

  // ---- Room walls (just outside the playable border)
  const wallH = 11.5;
  const wallMat = new B.StandardMaterial('wallMat', scene);
  wallMat.diffuseTexture = wallTexture(scene, theme, Math.max(w, h));
  wallMat.specularColor = B.Color3.Black();
  wallMat.emissiveColor = new B.Color3(0.15, 0.15, 0.18);
  // Only the far wall stays as a tall "feature wall" (it carries the big decorations).
  // The other three sides are open: low ledges follow the arena's outline, with scenery beyond.
  if (!SUR?.open) {
    const m = B.MeshBuilder.CreateBox('roomWall0', { width: w + 2, height: wallH, depth: 1 }, scene);
    m.position.set(w / 2, wallH / 2, 0.5); m.material = wallMat; m.parent = root; m.freezeWorldMatrix();
  }
  const ledgeK = new Kit(scene, root);
  const ledgeTop = shadeHex(T.wall, -0.12), ledgeSide = shadeHex(T.wall, -0.32);
  for (const e of info.edgeBlocks || []) {
    if (e.y === 0 && e.h === 1 && !SUR) continue;             // the far wall covers the top border row
    if (SUR) { drawLedge(ledgeK, e, SUR.ledge, T); continue; }
    const tall = (e.w > 3 && e.h > 3) ? 3.6 : 2.6;             // cut-in areas sit a little higher than the thin border
    ledgeK.box(ledgeSide, e.w, tall, e.h, [e.x + e.w / 2, tall / 2, -(e.y + e.h / 2)]);
    ledgeK.box(ledgeTop, e.w + 0.3, 0.35, e.h + 0.3, [e.x + e.w / 2, tall + 0.17, -(e.y + e.h / 2)]);
    ledgeK.box(T.trim, e.w + 0.34, 0.14, e.h + 0.34, [e.x + e.w / 2, tall - 0.25, -(e.y + e.h / 2)]);
  }
  const ledges = ledgeK.merge('ledges', null);
  // Scenery beyond the ledges. Structure levels have their own world out there; the rest get a ring of blocks.
  if (SUR) {
    let seed = (w * 7919 + h * 104729) >>> 0 || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (quality !== 'low') SUR.build(ledgeK, { w, h, rand, T });
  } else if (T.summer) {
    // Summer neighbourhood: beach huts, palm trees, umbrellas and a backyard pool or two on green grass.
    let seed = (w * 7919 + h * 104729) >>> 0 || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (quality !== 'low') {
      const cs = ['#ff5fa2', '#ffd23f', '#18c2ff', '#7bdc3c', '#ff8a5c'];
      let i = 0;
      for (let x = 2; x <= w; x += 13 + rand() * 4) SCENERY.hut(ledgeK, x, 12 + rand() * 5, 1.1 + rand() * 0.3, cs[i++ % 5]);
      for (let z = -h + 4; z <= 0; z += 14 + rand() * 5) { SCENERY.hut(ledgeK, -11 - rand() * 4, z, 1, cs[i++ % 5], PI / 2); SCENERY.hut(ledgeK, w + 11 + rand() * 4, z, 1, cs[i++ % 5], PI / 2); }
      for (let n = 0; n < 10; n++) SCENERY.palm(ledgeK, rand() * w, 22 + rand() * 10, 1 + rand() * 0.5);
      for (let n = 0; n < 7; n++) { SCENERY.palm(ledgeK, -24 - rand() * 12, -rand() * h, 0.9 + rand() * 0.5); SCENERY.palm(ledgeK, w + 24 + rand() * 12, -rand() * h, 0.9 + rand() * 0.5); }
      for (let n = 0; n < 6; n++) SCENERY.umbrella(ledgeK, rand() < 0.5 ? -30 - rand() * 10 : w + 30 + rand() * 10, -rand() * h, 0.9, cs[n % 4]);
      SCENERY.pool(ledgeK, -36, -h * 0.35, 1.2); SCENERY.pool(ledgeK, w + 36, -h * 0.7, 1.2);
      for (let x = 4; x < w; x += 18 + rand() * 6) SCENERY.umbrella(ledgeK, x, -h - 9 - rand() * 4, 0.7, cs[i++ % 4]);   // near side stays low
    }
  } else {
    let seed = (w * 7919 + h * 104729) >>> 0 || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cols = [shadeHex(T.wall, -0.2), shadeHex(T.wall, -0.4), shadeHex(T.alt, -0.25), shadeHex(T.trim, -0.35)];
    const spot = (x, z, depth, low) => {
      const bw = 5 + rand() * 9, bd = 5 + rand() * 9, bh = low ? 1.5 + rand() * 3 : 3 + depth * 0.55 + rand() * (4 + depth * 0.5);
      ledgeK.box(cols[Math.floor(rand() * cols.length)], bw, bh, bd, [x, bh / 2 - 0.1, z]);
      if (rand() < 0.6) ledgeK.box(T.trim, bw + 0.1, 0.4, bd + 0.1, [x, bh * (0.55 + rand() * 0.35), z]);     // glowing band
      if (rand() < 0.35) ledgeK.box(shadeHex(T.sky, 0.1), bw * 0.5, bh * 0.25, bd + 0.12, [x, bh * 0.5, z]);    // big window / sign
    };
    for (let ring = 0; ring < 3; ring++) {
      const d = 7 + ring * 11;
      for (let x = -d; x <= w + d; x += 9 + rand() * 5) spot(x, -h - d - rand() * 4, d, true);    // near side stays low so the overview camera sees in
      for (let z = -h - d; z <= d * 0.2; z += 9 + rand() * 5) { spot(-d - rand() * 4, z, d); spot(w + d + rand() * 4, z, d); }   // left and right
      for (let x = -d; x <= w + d; x += 10 + rand() * 6) spot(x, 6 + d + rand() * 4, d + 8);      // behind the feature wall
    }
  }
  const scenery = ledgeK.merge('scenery', null);
  const ledgeMat = new B.StandardMaterial('ledgeMat', scene);
  ledgeMat.specularColor = B.Color3.Black(); ledgeMat.emissiveColor = new B.Color3(0.16, 0.16, 0.2);
  for (const m of [ledges, scenery]) if (m) { m.material = ledgeMat; m.useVertexColors = true; m.isPickable = false; m.freezeWorldMatrix(); }
  ledgeMat.freeze();
  wallMat.freeze();

  // ---- Props
  const propMat = glossMaterial(scene, 'propMat');
  propMat.specularColor = new B.Color3(0.25, 0.25, 0.25);
  propMat.specularPower = 32;
  const live = [];
  const propMeshes = [];
  for (const p of info.props) {
    if (p.floor) continue;
    const builder = PROPS[p.p];
    if (!builder) continue;
    const node = new B.TransformNode('prop_' + p.p, scene);
    node.parent = root;
    node.position.set(p.x + p.w / 2, 0, -(p.y + p.h / 2));
    // Every prop faces the camera (south), so players see its recognizable front.
    // Rect footprints are symmetric under a 180° turn, so collision is unchanged.
    node.rotation.y = PI;
    const k = new Kit(scene, node);
    const extras = [];
    const helpers = {
      theme, dir: p.dir, hgt: p.hgt, h0: p.h0, h1: p.h1, grate: p.grate,
      screen(draw, sw, sh, pos, rot, isLive = false, texW = 256, texH = 128) {
        const tex = new B.DynamicTexture('scr', { width: texW, height: texH }, scene, true);
        draw(tex.getContext(), 0); tex.update();
        const m = new B.StandardMaterial('scrMat', scene);
        m.diffuseColor = B.Color3.Black(); m.emissiveTexture = tex; m.disableLighting = true;
        const pl = B.MeshBuilder.CreatePlane('scrPlane', { width: sw, height: sh }, scene);
        pl.position.set(...pos); pl.rotation.set(...rot); pl.material = m; pl.parent = node;
        extras.push(pl);
        if (isLive) live.push({ tex, draw });
      },
    };
    builder(k, p.w, p.h, helpers);
    const mesh = k.merge('propMesh_' + p.p, propMat);
    if (!mesh) continue;
    // Paint coat skin sharing the same geometry (shows paint on climbable walls).
    const skin = mesh.clone('skin_' + p.p);
    skin.material = gooSkin;
    skin.parent = node;
    // The paint coat must always be drawn after the object it coats. (Merged objects can be treated
    // as see-through because of their vertex colors, and then drew over their own paint.)
    mesh.hasVertexAlpha = false; mesh.alphaIndex = 0; skin.alphaIndex = 1;
    mesh.computeWorldMatrix(true);
    skin.computeWorldMatrix(true);
    if (quality !== 'low') {
      mesh.renderOutline = true;
      mesh.outlineWidth = quality === 'medium' ? 0.05 : 0.07;
      mesh.outlineColor = new B.Color3(0.1, 0.07, 0.14);
    }
    const bb = mesh.getHierarchyBoundingVectors(true);
    propMeshes.push({ mesh, skin, extras, node, min: bb.min, max: bb.max, fade: 1, type: p.p, w: p.w, d: p.h, round: !!p.round });
  }

  // ---- Contact shadows: a soft dark patch under every object so it sits on the floor (one draw call).
  if (quality !== 'low') {
    const S = 128, ct = new B.DynamicTexture('contactTex', { width: S, height: S }, scene, true), cc = ct.getContext();
    const img = cc.createImageData(S, S), m = 30;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = Math.max(m - x, 0, x - (S - 1 - m)), dy = Math.max(m - y, 0, y - (S - 1 - m)), d = Math.hypot(dx, dy) / m;
      img.data[(y * S + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - d) ** 2);
    }
    cc.putImageData(img, 0, 0); ct.update(); ct.hasAlpha = true;
    const quads = [];
    for (const p of info.props) {
      if (p.floor) continue;
      const q = B.MeshBuilder.CreateGround('cs', { width: p.w + 2.2, height: p.h + 2.2 }, scene);
      q.position.set(p.x + p.w / 2, 0.055, -(p.y + p.h / 2)); quads.push(q);
    }
    if (quads.length) {
      const cs = B.Mesh.MergeMeshes(quads, true, true);
      const cm = new B.StandardMaterial('contactMat', scene);
      cm.diffuseColor = B.Color3.Black(); cm.specularColor = B.Color3.Black(); cm.emissiveColor = new B.Color3(0.02, 0.02, 0.05);
      cm.disableLighting = true; cm.opacityTexture = ct; cm.alpha = 0.42; cm.zOffset = -1;
      cs.name = 'contactShadows'; cs.material = cm; cs.parent = root; cs.isPickable = false; cs.freezeWorldMatrix(); cm.freeze();
    }
  }

  // ---- Set dressing (clutter + wall decorations)
  const decor = buildDecor(scene, info, theme, propMat, { density: quality === 'low' ? 0.5 : 1 });
  for (const f of decor.live) live.push({ tick: f });
  for (const f of surroundTicks) live.push({ tick: f });

  // ---- Lights & sky
  scene.clearColor = B.Color4.FromColor3(B.Color3.FromHexString(T0.sky === '#0f1a33' || T0.sky === '#05030c' ? T.sky : '#ff9a5e'), 1);
  const hemi = new B.HemisphericLight('hemi', new B.Vector3(-0.3, 1, -0.4), scene);
  hemi.intensity = 0.8 * (W.light ? 1.06 : 1);                  // overcast: flatter, softer light but just as bright
  hemi.diffuse = new B.Color3(...T.light);
  hemi.groundColor = new B.Color3(0.3, 0.34, 0.48);             // cool fill from below
  const sun = new B.DirectionalLight('sun', new B.Vector3(0.35, -1, 0.5), scene);
  sun.intensity = 0.62 * (W.light || 1); sun.diffuse = W.light ? new B.Color3(0.95, 0.9, 1) : new B.Color3(1, 0.86, 0.74);   // low golden sun (cooler under clouds)
  hemi.groundColor = new B.Color3(0.36, 0.28, 0.52);            // purple dusk fill from below

  // Sky dome. Night themes keep their own colour; everything else plays at sunset: deep purple
  // overhead, magenta into orange at the horizon, and a big striped sun low in the sky (one draw call).
  const dusk = T0.sky !== '#0f1a33' && T0.sky !== '#05030c';
  {
    const sky = B.Color3.FromHexString(T.sky), white = new B.Color3(1, 1, 1);
    const top = new B.Color3(sky.r * 0.6, sky.g * 0.78, Math.min(1, sky.b * 1.04 + 0.03)), horizon = B.Color3.Lerp(sky, white, sky.r + sky.g + sky.b > 1.2 ? 0.42 : 0.16);
    const st = new B.DynamicTexture('skyTex', { width: 512, height: 256 }, scene, false), sc = st.getContext();
    const gr = sc.createLinearGradient(0, 0, 0, 256);
    if (dusk) {
      const wet = !!W.sky;
      gr.addColorStop(0, wet ? '#3b2d5c' : '#2a1052'); gr.addColorStop(0.26, wet ? '#6a4a7e' : '#6b1f86');
      gr.addColorStop(0.4, wet ? '#b56a8a' : '#e8457f'); gr.addColorStop(0.47, wet ? '#e8a07a' : '#ffa25a'); gr.addColorStop(1, wet ? '#e8a07a' : '#ffb86b');
    } else { gr.addColorStop(0, top.toHexString()); gr.addColorStop(0.48, horizon.toHexString()); gr.addColorStop(1, horizon.toHexString()); }
    sc.fillStyle = gr; sc.fillRect(0, 0, 512, 256);
    if (dusk) {
      const cx = 140, cy = 108, r = 26;
      const sg = sc.createLinearGradient(0, cy - r, 0, cy + r); sg.addColorStop(0, '#fff07a'); sg.addColorStop(1, '#ff4f8b');
      sc.save(); sc.shadowColor = 'rgba(255,90,140,.9)'; sc.shadowBlur = 18; sc.fillStyle = sg; sc.beginPath(); sc.arc(cx, cy, r, 0, 7); sc.fill(); sc.restore();
      // Cut the classic stripes through the lower half by repainting the sky over them.
      for (let i = 0; i < 4; i++) { const y = cy + 4 + i * 6; sc.fillStyle = gr; sc.fillRect(cx - r - 2, y, r * 2 + 4, 1.5 + i * 0.6); }
    }
    st.update(false);
    const dome = B.MeshBuilder.CreateSphere('skyDome', { diameter: 1000, segments: 16, sideOrientation: B.Mesh.BACKSIDE }, scene);
    const dm = new B.StandardMaterial('skyMat', scene);
    dm.emissiveTexture = st; dm.diffuseColor = B.Color3.Black(); dm.specularColor = B.Color3.Black(); dm.disableLighting = true; dm.fogEnabled = false;
    dome.material = dm; dome.infiniteDistance = true; dome.isPickable = false; dome.applyFog = false;
    dm.freeze();
  }

  return { root, ground, paintTex, paintData, gooMats: [gooFloor, gooSkin], propMeshes, live, propMat, sun, sceneryMesh: scenery, ownSurround: !!SUR || !!T.summer };
}
