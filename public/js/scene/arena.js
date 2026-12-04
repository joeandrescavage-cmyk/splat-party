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

// Neon toy town after dark: deep floors (carpet, wood, tile, foam mats) so team marks and darts pop,
// dark purple walls and ledges, and glowing neon trim. Holiday levels keep their own night look.
export const THEMES = {
  school:   { floor: '#2b2752', alt: '#25214a', wall: '#2a1150', trim: '#19e3d1', sky: '#2a1150', light: [0.9, 0.88, 1], summer: true },
  bowling:  { floor: '#5a3426', alt: '#4d2c21', wall: '#2a1150', trim: '#ffd23f', sky: '#2a1150', light: [0.92, 0.86, 1], summer: true },
  rink:     { floor: '#47305e', alt: '#3e2953', wall: '#1d0b38', trim: '#ff2e88', sky: '#2a1150', light: [0.9, 0.86, 1], summer: true },
  mall:     { floor: '#332b55', alt: '#2c254b', wall: '#2a1150', trim: '#ff2e88', sky: '#2a1150', light: [0.92, 0.9, 1] },
  bedroom:  { floor: '#3a2463', alt: '#331f58', wall: '#241046', trim: '#ff2e88', sky: '#2a1150', light: [0.9, 0.86, 1], summer: true },
  arcade:   { floor: '#170b30', alt: '#13092a', wall: '#1d0b38', trim: '#19e3d1', sky: '#2a1150', light: [0.92, 0.86, 1], summer: true },
  christmas:{ floor: '#8a5a3a', alt: '#7a4e32', wall: '#7a1c1c', trim: '#ffd23f', sky: '#0f1a33', light: [1, 0.92, 0.8] },
  warehouse:{ floor: '#38324f', alt: '#322c48', wall: '#2a1150', trim: '#ffd23f', sky: '#2a1150', light: [0.92, 0.9, 1] },
  docks:    { floor: '#3a3a5e', alt: '#333354', wall: '#1d0b38', trim: '#19e3d1', sky: '#2a1150', light: [0.9, 0.9, 1] },
  waterpark:{ floor: '#2c2a5c', alt: '#3a2560', wall: '#1d0b38', trim: '#ff2e88', sky: '#2a1150', light: [0.9, 0.9, 1] },
  junkyard: { floor: '#3e3040', alt: '#362a38', wall: '#2a1150', trim: '#ff8a3d', sky: '#2a1150', light: [0.95, 0.88, 0.95] },
  pirate:   { floor: '#4f3446', alt: '#462e3e', wall: '#1d0b38', trim: '#ffd23f', sky: '#2a1150', light: [0.95, 0.9, 1] },
  subway:   { floor: '#2d2d4c', alt: '#282844', wall: '#2a1150', trim: '#ff8a3d', sky: '#2a1150', light: [0.9, 0.9, 1] },
  city:     { floor: '#3a3f55', alt: '#343a4f', wall: '#2a1150', trim: '#ffd23f', sky: '#2a1150', light: [0.92, 0.9, 1] },
  newyear:  { floor: '#2a2340', alt: '#241e38', wall: '#0b0618', trim: '#ffd23f', sky: '#05030c', light: [0.85, 0.85, 1] },
};
// Signature neon colours of the look.
export const NEON = { pink: '#ff2e88', teal: '#19e3d1', orange: '#ff8a3d', yellow: '#ffd23f', violet: '#9b5cff' };

// ---------------------------------------------------------------------------
// Floor texture painters. ppc = pixels per cell.
// Cap iteration count so high-res canvases never loop millions of times
function noise(c, W, H, n, alpha) {
  const count = Math.min(n, 25000);
  for (let i = 0; i < count; i++) {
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
    noise(c, W, H, W * H / 40, 0.08);
    c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1;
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
      c.strokeStyle = 'rgba(200,170,255,.14)'; c.lineWidth = 1.5;
      for (let v = 0; v < 3; v++) {               // marble veins
        c.beginPath(); c.moveTo(x + Math.random() * s, y);
        c.bezierCurveTo(x + Math.random() * s, y + s * 0.3, x + Math.random() * s, y + s * 0.7, x + Math.random() * s, y + s); c.stroke();
      }
    }
    c.strokeStyle = 'rgba(0,0,0,.3)';
    for (let y = 0; y < H; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let x = 0; x < W; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  },
  bedroom(c, W, H, ppc, T) { FLOORS.carpet(c, W, H, ppc, T); },
  arcade(c, W, H, ppc, T) {                     // neon space carpet
    c.fillStyle = T.floor; c.fillRect(0, 0, W, H);
    const cols = ['#ff2e88', '#19e3d1', '#ffd23f', '#9b5cff', '#ff8a3d'];
    for (let i = 0; i < W * H / 1600; i++) {
      c.strokeStyle = cols[i % cols.length]; c.globalAlpha = 0.55; c.lineWidth = 2 + Math.random() * 2;
      const x = Math.random() * W, y = Math.random() * H, s = ppc * (0.6 + Math.random() * 1.2);
      const k = i % 4;
      c.beginPath();
      if (k === 0) { c.arc(x, y, s / 2, 0, 7); }
      else if (k === 1) { c.moveTo(x, y - s / 2); c.lineTo(x + s / 2, y + s / 2); c.lineTo(x - s / 2, y + s / 2); c.closePath(); }
      else if (k === 2) { c.moveTo(x - s, y); c.quadraticCurveTo(x, y - s, x + s, y); }
      else { c.moveTo(x - s / 2, y); c.lineTo(x + s / 2, y); c.moveTo(x, y - s / 2); c.lineTo(x, y + s / 2); }
      c.stroke();
    }
    c.globalAlpha = 1;
  },
  aisle(c, W, H, ppc, T) {                      // polished toy-store concrete: big slabs, faint sheen
    const s = ppc * 10;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      c.fillStyle = ((x + y) / s) % 2 ? T.floor : T.alt; c.fillRect(x, y, s, s);
    }
    noise(c, W, H, W * H / 30, 0.08);
    c.strokeStyle = 'rgba(10,0,30,.35)'; c.lineWidth = 2;
    for (let y = 0; y < H; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let x = 0; x < W; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let i = 0; i < 26; i++) {                // soft reflections of the neon overhead
      const x = Math.random() * W, y = Math.random() * H, r = ppc * (3 + Math.random() * 5);
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, i % 2 ? 'rgba(255,46,136,.07)' : 'rgba(25,227,209,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  },
  boards(c, W, H, ppc, T) {                     // dark painted floorboards
    const plank = ppc * 1.6;
    for (let y = 0; y < H; y += plank) {
      c.fillStyle = Math.random() < 0.5 ? T.floor : T.alt; c.fillRect(0, y, W, plank);
      c.fillStyle = 'rgba(8,0,20,.4)'; c.fillRect(0, y, W, Math.max(1, ppc * 0.12));
      for (let x = Math.random() * 300; x < W; x += 240 + Math.random() * 320) c.fillRect(x, y, Math.max(1, ppc * 0.1), plank);
    }
    noise(c, W, H, W * H / 50, 0.07);
  },
  foam(c, W, H, ppc, T) {                       // interlocking kids' foam play mat, in night colours
    const s = ppc * 6, cols = [T.floor, T.alt, '#203a5e', '#3d2252'];
    for (let y = 0, j = 0; y < H; y += s, j++) for (let x = 0, i = 0; x < W; x += s, i++) {
      c.fillStyle = cols[(i + j * 3) % 4]; c.fillRect(x, y, s, s);
    }
    // Jigsaw tabs along the seams.
    for (let y = 0, j = 0; y < H; y += s, j++) for (let x = 0, i = 0; x < W; x += s, i++) {
      c.fillStyle = cols[(i + j * 3) % 4];
      c.beginPath(); c.arc(x + s, y + s / 2, s * 0.12, 0, 7); c.fill();
      c.beginPath(); c.arc(x + s / 2, y + s, s * 0.12, 0, 7); c.fill();
    }
    c.strokeStyle = 'rgba(8,0,24,.35)'; c.lineWidth = 1.5;
    for (let y = 0; y < H; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let x = 0; x < W; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    noise(c, W, H, W * H / 40, 0.06);
  },
  rubber(c, W, H, ppc, T) {                     // speckled playground rubber
    c.fillStyle = T.floor; c.fillRect(0, 0, W, H);
    const cols = ['rgba(255,46,136,.22)', 'rgba(25,227,209,.18)', 'rgba(255,210,63,.18)', 'rgba(0,0,0,.25)', 'rgba(255,255,255,.08)'];
    for (let i = 0; i < W * H / 14; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(Math.random() * W, Math.random() * H, 1.5 + Math.random() * 1.5, 1.5 + Math.random() * 1.5); }
  },
  carpet(c, W, H, ppc, T) {                     // plush bedroom carpet (you're tiny, so the fibres are big)
    c.fillStyle = T.floor; c.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 22; i++) {
      c.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,200,255' : '10,0,30'},${0.06 + Math.random() * 0.1})`;
      const x = Math.random() * W, y = Math.random() * H;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.random() * 4 - 2, y + Math.random() * 4 - 2); c.stroke();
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

// Levels that borrow another level's floor painter.
const FLOOR_OF = { warehouse: 'aisle', docks: 'boards', pirate: 'boards', waterpark: 'foam', junkyard: 'rubber', subway: 'school', city: 'aisle' };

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
// Round 10 graphics pass: every stage except the two holiday ones (they keep their own night look).
const SHOWCASE = { has: theme => theme !== 'christmas' && theme !== 'newyear' };
// Each stage's main light: the colour of the lamps overhead, baked onto the floor as soft pools.
// Warm where it's cosy (arcade, bedroom, bowling), cool where it's open or wet (docks, subway).
const LAMPS = {
  warehouse: [255, 200, 130], docks: [150, 220, 255], mall: [255, 232, 200], waterpark: [130, 240, 235], junkyard: [255, 170, 100],
  pirate: [255, 205, 120], subway: [190, 215, 255], school: [215, 225, 255], bowling: [255, 190, 130], rink: [255, 150, 210],
  bedroom: [255, 196, 150], arcade: [255, 160, 130], city: [255, 196, 130],
};
/** Lift a dark floor colour to a mid-tone (same hue), so shadows and characters have something to read against. */
function midTone(hex, target = 0.37) {
  const c = B.Color3.FromHexString(hex), lum = 0.3 * c.r + 0.55 * c.g + 0.15 * c.b;
  const k = Math.max(1, Math.min(2.4, target / Math.max(0.05, lum)));
  return new B.Color3(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)).toHexString();
}

function paintFloor(canvas, theme, info, ppc) {
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const T0 = THEMES[theme] || THEMES.school;
  const T = SHOWCASE.has(theme) ? { ...T0, floor: midTone(T0.floor), alt: midTone(T0.alt, 0.34) } : T0;
  (FLOORS[FLOOR_OF[theme] || theme] || FLOORS.school)(c, W, H, ppc, T);
  for (const p of info.props) if (p.floor && DECALS[p.p]) DECALS[p.p](c, p.x * ppc, p.y * ppc, p.w * ppc, p.h * ppc);
  floorLighting(c, theme, W, H, ppc);
  if (theme === 'warehouse') {
    // Warehouse floor paint: yellow lane lines.
    c.save();
    c.strokeStyle = 'rgba(255,210,63,.5)'; c.lineWidth = ppc * 0.45; c.setLineDash([ppc * 5, ppc * 2.2]);
    for (let y = ppc * 20; y < H - ppc * 10; y += ppc * 40) { c.beginPath(); c.moveTo(ppc * 6, y); c.lineTo(W - ppc * 6, y); c.stroke(); }
    for (let x = ppc * 30; x < W - ppc * 10; x += ppc * 60) { c.beginPath(); c.moveTo(x, ppc * 6); c.lineTo(x, H - ppc * 6); c.stroke(); }
    c.setLineDash([]);
    c.restore();
  }
  if (SHOWCASE.has(theme)) {
    // Lamps hanging overhead: pools of light on the floor in the stage's own colour. This is the
    // stage's main light: everything else (pink, teal) is neon spill around the edges.
    const [lr, lg, lb] = LAMPS[theme] || LAMPS.warehouse;
    for (let y = ppc * 14, r = 0; y < H; y += ppc * 30, r++) for (let x = ppc * (r % 2 ? 30 : 15); x < W; x += ppc * 30) {
      const R = ppc * 13, g = c.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(${lr},${lg},${lb},.34)`); g.addColorStop(0.45, `rgba(${lr},${lg},${lb},.14)`); g.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
      c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2);
    }
    // Ambient occlusion where things meet the floor: a tight dark line hugging every base, and a
    // wider soft one falling away from the light.
    c.save();
    for (const [blur, a, ox, oy] of [[ppc * 0.7, 0.75, 0, 0], [ppc * 2.4, 0.55, ppc * 0.7, ppc * 0.9]]) {
      c.shadowColor = `rgba(4,0,18,${a})`; c.shadowBlur = blur; c.fillStyle = 'rgba(4,0,18,.5)';
      for (const p of info.props) {
        if (p.floor) continue;
        c.shadowOffsetX = ox; c.shadowOffsetY = oy;                 // the filled footprint itself is hidden under the prop
        const round = /^(barrel|pillar|fountain)/.test(p.p), inset = round ? 0.12 : 0.3;
        c.beginPath();
        if (round) c.ellipse((p.x + p.w / 2) * ppc, (p.y + p.h / 2) * ppc, (p.w / 2) * (1 - inset) * ppc, (p.h / 2) * (1 - inset) * ppc, 0, 0, 7);
        else c.rect((p.x + inset) * ppc, (p.y + inset) * ppc, (p.w - inset * 2) * ppc, (p.h - inset * 2) * ppc);
        c.fill();
      }
    }
    c.restore();
  }
  // Soft contact shadows under solid props (offset toward the light).
  for (const p of info.props) {
    if (p.floor || SHOWCASE.has(theme)) continue;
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

/** Neon tube lettering: a soft coloured halo, the tube itself and a hot white core. */
function neonText(c, word, x, y, col, size = 30) {
  c.save();
  c.font = `bold ${size}px "Arial Black", sans-serif`; c.lineJoin = 'round';
  c.shadowColor = col; c.shadowBlur = 18; c.strokeStyle = col; c.lineWidth = 5; c.strokeText(word, x, y);
  c.shadowBlur = 6; c.lineWidth = 3; c.strokeText(word, x, y);
  c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2; c.strokeText(word, x, y);
  c.restore();
  return c.measureText(word).width;
}
function neonPath(c, col, draw, width = 4) {
  c.save(); c.lineJoin = c.lineCap = 'round';
  c.shadowColor = col; c.shadowBlur = 16; c.strokeStyle = col; c.lineWidth = width; c.beginPath(); draw(c); c.stroke();
  c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.2; c.beginPath(); draw(c); c.stroke();
  c.restore();
}
// Little neon doodles between the signs: a star, a lightning bolt, a ring planet, a die and a dart.
const DOODLES = [
  (c, x, y, s) => { for (let i = 0; i <= 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? s * 0.42 : s; i ? c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } },
  (c, x, y, s) => { c.moveTo(x + s * 0.3, y - s); c.lineTo(x - s * 0.4, y + s * 0.1); c.lineTo(x + s * 0.1, y + s * 0.1); c.lineTo(x - s * 0.3, y + s); c.lineTo(x + s * 0.45, y - s * 0.15); c.lineTo(x - s * 0.05, y - s * 0.15); c.closePath(); },
  (c, x, y, s) => { c.arc(x, y, s * 0.6, 0, 7); c.moveTo(x + s * 1.1, y); c.ellipse(x, y, s * 1.1, s * 0.3, -0.3, 0, 7); },
  (c, x, y, s) => { c.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6); for (const [dx, dy] of [[-0.4, -0.4], [0, 0], [0.4, 0.4]]) { c.moveTo(x + dx * s + 3, y + dy * s); c.arc(x + dx * s, y + dy * s, 3, 0, 7); } },
  (c, x, y, s) => { c.moveTo(x - s, y + s * 0.5); c.lineTo(x + s * 0.6, y - s * 0.3); c.moveTo(x + s * 0.6, y - s * 0.3); c.arc(x + s * 0.75, y - s * 0.38, s * 0.18, 0, 7); c.moveTo(x - s, y + s * 0.5); c.lineTo(x - s * 1.2, y + s * 0.15); c.moveTo(x - s, y + s * 0.5); c.lineTo(x - s * 0.8, y + s * 0.85); },
];
const SIGNS = {
  school: ['NIGHT CLASS', 'A+', 'RECESS!', 'DART CLUB'],
  bowling: ['STRIKE!', 'NEON', 'SNACKS', 'LANES'],
  rink: ['SKATE', 'ROLL', 'RADICAL', 'NEON'],
  arcade: ['HI SCORE', 'PLAY', 'TOTALLY', 'ARCADE'],
  bedroom: ['LEVEL UP', 'RAD', 'SLEEPOVER', 'NO BEDTIME'],
  mall: ['TOYS', 'GAMES', 'CANDY', 'ARCADE'],
  newyear: ['PARTY', 'CHEERS', '★', 'MIDNIGHT'],
};

/** Room walls around the arena: dark purple with neon tube signs and trim (holiday levels keep their own). */
function wallTexture(scene, theme, lengthUnits) {
  const T = THEMES[theme] || THEMES.school;
  const W = Math.min(2048, Math.round(lengthUnits * 12)), H = 160;
  const t = new B.DynamicTexture('wallTex', { width: W, height: H }, scene, true);
  const c = t.getContext();
  c.fillStyle = T.wall; c.fillRect(0, 0, W, H);
  if (theme === 'christmas') {
    c.fillStyle = T.trim; c.fillRect(0, H - 18, W, 18); c.fillRect(0, 0, W, 8);
    for (let x = 40; x < W - 120; x += 220) {
      c.strokeStyle = '#1f8a3a'; c.lineWidth = 14; c.beginPath(); c.arc(x + 60, 75, 34, 0, 7); c.stroke();
      c.fillStyle = '#e3262f'; c.fillRect(x + 52, 105, 16, 14);
      c.fillStyle = '#1b2a4a'; c.fillRect(x + 120, 30, 80, 90); c.fillStyle = '#fff';
      for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(x + 120 + Math.random() * 80, 30 + Math.random() * 90, 2, 0, 7); c.fill(); }
    }
    t.update();
    return t;
  }
  // Wallpaper: a darker floor band, faint diagonal pinstripes and scattered tiny stars.
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,.25)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(155,92,255,.10)'; c.lineWidth = 6;
  for (let x = -H; x < W; x += 28) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.stroke(); }
  for (let i = 0; i < W / 6; i++) { c.fillStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.25})`; c.fillRect(Math.random() * W, Math.random() * H * 0.8, 1.5, 1.5); }
  // Neon tubes along the top and bottom.
  neonPath(c, NEON.teal, d => { d.moveTo(0, 7); d.lineTo(W, 7); }, 4);
  neonPath(c, NEON.pink, d => { d.moveTo(0, H - 14); d.lineTo(W, H - 14); }, 5);
  const cols = [NEON.pink, NEON.teal, NEON.yellow, NEON.orange, NEON.violet];
  const words = SIGNS[theme] || ['TOY TOWN', 'NEON', 'PLAY', 'DARTS!'];
  const step = 220;
  for (let x = 40, i = 0; x < W - 120; x += step, i++) {
    if (theme === 'school' && i % 2) continue;            // 3D decor covers most of the classroom wall
    const col = cols[i % cols.length];
    if (i % 3 === 2) neonPath(c, col, d => DOODLES[i % DOODLES.length](d, x + 70, 74, 26), 4);
    else {
      const word = words[i % words.length], size = word.length > 8 ? 24 : 32;
      const tw = neonText(c, word, x, 88, col, size);
      neonPath(c, cols[(i + 2) % cols.length], d => d.rect(x - 14, 52, tw + 28, 52), 2.5);     // sign frame
    }
  }
  t.update();
  return t;
}

/** Synthwave play mat beyond the border: deep purple with a glowing grid (one tiling texture). */
function gridTexture(scene, base) {
  // 80s pop checkerboard: deep violet and dark teal squares with a few confetti flecks (two squares per repeat).
  const S = 256, H = S / 2, t = new B.DynamicTexture('gridTex', { width: S, height: S }, scene, true), c = t.getContext();
  c.fillStyle = base; c.fillRect(0, 0, S, S);
  c.fillStyle = '#0d4d5c'; c.fillRect(0, 0, H, H); c.fillRect(H, H, H, H);
  c.strokeStyle = 'rgba(20,6,43,.8)'; c.lineWidth = 3; c.strokeRect(0, 0, S, S); c.beginPath(); c.moveTo(H, 0); c.lineTo(H, S); c.moveTo(0, H); c.lineTo(S, H); c.stroke();
  const fleck = ['#ffe14d', '#ff2e88', '#19e3d1', '#ff8a3d'];
  for (let i = 0; i < 14; i++) { c.fillStyle = fleck[i % 4]; c.globalAlpha = 0.55; c.beginPath(); c.arc(Math.random() * S, Math.random() * S, 2 + Math.random() * 2.5, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

/**
 * A tiny procedural night-sky cube for glossy toy-plastic reflections: dark purple all round, a
 * magenta-orange horizon band, and a pink and a teal "neon softbox" for crisp glints. 16px faces,
 * built once per scene; shared with the level models (scene._stageEnv).
 */
export function stageEnv(scene) {
  if (scene._stageEnv) return scene._stageEnv;
  const S = 16, faces = [];
  const dirs = [   // right, left, up, down, front, back: face pixel (u, v in -1..1) -> direction
    (u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1],
  ];
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  for (const dir of dirs) {
    const px = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const [dx, dy, dz] = dir((x + 0.5) / S * 2 - 1, (y + 0.5) / S * 2 - 1), l = Math.hypot(dx, dy, dz), nx = dx / l, ny = dy / l, nz = dz / l;
      let c = ny > 0 ? lerp([0.9, 0.3, 0.45], [0.1, 0.04, 0.22], Math.min(1, ny * 2.2)) : lerp([0.35, 0.16, 0.45], [0.08, 0.03, 0.16], Math.min(1, -ny * 3));
      if (ny > -0.05 && ny < 0.12) c = lerp(c, [1, 0.37, 0.7], 0.5);                          // hot-pink horizon band
      if (nx * 0.5 + ny * 0.6 + nz * -0.62 > 0.9) c = [1, 0.75, 0.88];                           // pink-white key softbox
      else if (nx * -0.55 + ny * 0.45 + nz * 0.7 > 0.93) c = [0.55, 1, 0.95];                    // teal neon rim softbox
      const o = (y * S + x) * 4; px[o] = c[0] * 255; px[o + 1] = c[1] * 255; px[o + 2] = c[2] * 255; px[o + 3] = 255;
    }
    faces.push(px);
  }
  const tex = new B.RawCubeTexture(scene, faces, S, B.Engine.TEXTUREFORMAT_RGBA, B.Engine.TEXTURETYPE_UNSIGNED_BYTE, false);
  tex.gammaSpace = true;
  scene._stageEnv = tex;
  return tex;
}
/** Shiny toy plastic on a StandardMaterial: crisp white highlights and a faint, fresnel-weighted
 *  sky reflection (skipped on low quality). Albedo colours stay as they are. */
function glossify(m, env, { spec = 0.6, power = 96, refl = 0.22 } = {}) {
  m.specularColor = new B.Color3(spec, spec, spec); m.specularPower = power;
  if (env) {
    m.reflectionTexture = env; m.reflectionTexture.coordinatesMode = B.Texture.CUBIC_MODE;
    m.reflectionFresnelParameters = new B.FresnelParameters();
    m.reflectionFresnelParameters.bias = refl * 0.35; m.reflectionFresnelParameters.power = 2.4;
    m.reflectionFresnelParameters.leftColor = new B.Color3(refl * 2.2, refl * 2.2, refl * 2.2); m.reflectionFresnelParameters.rightColor = new B.Color3(refl * 0.35, refl * 0.35, refl * 0.35);
  }
  return m;
}

/**
 * Hero landmarks: one giant toy standing behind the far wall of the indoor levels, tall enough to
 * see from anywhere on the floor, so each place has a shape you remember it by. (The outdoor
 * levels already have their own world out there.) `k` is lit, `n` glows. Each stands on a toy block.
 */
const LANDMARKS = {
  // A giant pencil and an apple on a stack of books.
  school(k, n, x, z) {
    k.cyl('#ffd23f', 4, 4, 15, [x - 5, 18.5, z], null, 6); k.cyl('#f2c79a', 0.9, 4, 4, [x - 5, 28, z], null, 6); k.cyl('#2a1b3d', 0.05, 0.9, 1.3, [x - 5, 30.6, z], null, 6);
    n.cyl(NEON.pink, 4.15, 4.15, 0.5, [x - 5, 12.2, z], null, 6);
    [['#ff2e88', 0], ['#19e3d1', 0.25], ['#9b5cff', -0.18]].forEach(([c, r], i) => { k.box(c, 10, 2.4, 8, [x + 6, 12.2 + i * 2.5, z], [0, r, 0]); k.box('#fff6e8', 9.6, 1.6, 0.2, [x + 6 - Math.sin(r) * 4, 12.2 + i * 2.5, z - 4.05 * Math.cos(r)], [0, r, 0]); });
    k.sphere('#ff3d3d', 7, [x + 6, 22.4, z], [1, 0.92, 1], 10); k.cyl('#5a3a1c', 0.4, 0.5, 2, [x + 6, 26.2, z], [0, 0, 0.2], 5); k.sphere('#5fe36a', 2.6, [x + 7.6, 26.6, z], [1, 0.25, 0.55], 6, [0, 0, 0.4]);
  },
  // A giant bowling pin and ball.
  bowling(k, n, x, z) {
    k.sphere('#fff6e8', 9, [x - 5, 17, z], [1, 1.45, 1], 12); k.cyl('#fff6e8', 3, 5.4, 5, [x - 5, 24, z], null, 12); k.sphere('#fff6e8', 5.2, [x - 5, 27.6, z], null, 10);
    n.torus(NEON.pink, 4.3, 0.55, [x - 5, 23.4, z]); n.torus(NEON.pink, 3.6, 0.5, [x - 5, 24.8, z]);
    k.sphere('#19b8e3', 10, [x + 7, 16.2, z], null, 14);
    for (const [dx, dy] of [[-1.3, 1.6], [1.3, 1.6], [0, -0.4]]) k.sphere('#0e1030', 1.7, [x + 7 + dx, 17.6 + dy, z - 4.5], [1, 1, 0.4], 6);
    n.torus(NEON.yellow, 10.6, 0.3, [x + 7, 16.2, z], [0.5, 0, 0.3]);
  },
  // A giant mirror ball with a neon ring, and a pair of stars.
  rink(k, n, x, z) {
    k.cyl('#6a6f9a', 0.7, 0.7, 6, [x, 14, z], null, 6);
    k.sphere('#dfe6ff', 12, [x, 22.5, z], null, 12);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, yy = Math.sin(i * 0.9) * 4.6, rr = Math.sqrt(36 - yy * yy) + 0.05; n.box([NEON.pink, NEON.teal, NEON.yellow, '#ffffff'][i % 4], 1.1, 1.1, 0.2, [x + Math.cos(a) * rr, 22.5 + yy, z + Math.sin(a) * rr], [0, -a + Math.PI / 2, 0]); }
    n.torus(NEON.pink, 17, 0.5, [x, 22.5, z], [0.45, 0, 0.25], 28); n.torus(NEON.teal, 20, 0.35, [x, 22.5, z], [-0.3, 0, -0.35], 28);
  },
  // A giant lava lamp.
  bedroom(k, n, x, z) {
    k.cyl('#c9cfe6', 4.2, 7.5, 5, [x, 13.5, z], null, 14); k.cyl('#c9cfe6', 2.4, 3.6, 3.4, [x, 31.7, z], null, 12);
    n.cyl('#7b3dff', 3.6, 6.6, 14, [x, 23, z], null, 16);
    for (const [dy, r, dx, dz] of [[-4.2, 3.6, -1.6, -1.6], [0.5, 2.8, 1.5, -1.1], [4, 2, -0.6, -0.9], [-1.5, 2.2, 2.2, 0.8], [2.4, 1.6, -1.7, 0.6]]) n.sphere(NEON.pink, r, [x + dx, 23 + dy, z + dz], [1, 1.25, 1], 8);
    n.torus(NEON.teal, 7.9, 0.35, [x, 11.4, z]);
  },
  // A giant arcade joystick with two buttons.
  arcade(k, n, x, z) {
    k.box('#2a1b52', 15, 4, 10, [x, 13, z]); n.box(NEON.teal, 15.2, 0.4, 10.2, [x, 11.4, z]); n.box(NEON.pink, 15.2, 0.4, 10.2, [x, 14.8, z]);
    k.cyl('#14102a', 4.6, 5.4, 1.2, [x - 3, 15.6, z], null, 14);
    k.cyl('#c9cfe6', 1.1, 1.1, 10, [x - 2, 20.6, z], [0, 0, -0.2], 8);
    n.sphere('#ff3d5a', 5.4, [x - 1, 26, z], null, 12); k.sphere('#ffffff', 1.2, [x - 2.2, 27.3, z - 2], [1, 1, 0.4], 6);
    n.cyl(NEON.yellow, 3, 3, 1.3, [x + 3.4, 15.7, z - 1.5], null, 12); n.cyl(NEON.teal, 3, 3, 1.3, [x + 5.6, 15.7, z + 2], null, 12);
  },
};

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
  // Clamp floor canvas resolution by quality so mobile/Chromebooks don't allocate huge textures.
  // Both sides shrink by the same factor, so tiles and decals keep their shape.
  const maxFloor = quality === 'low' ? 1024 : quality === 'medium' ? 2048 : 4096;
  const ppc0 = quality === 'low' ? 6 : quality === 'medium' ? 9 : quality === 'ultra' ? 16 : 12;
  const ppc = Math.min(ppc0, maxFloor / w, maxFloor / h);
  const floorW = Math.max(1, Math.floor(w * ppc)), floorH = Math.max(1, Math.floor(h * ppc));
  const floorTex = new B.DynamicTexture('floorTex', { width: floorW, height: floorH }, scene, quality !== 'low');   // no mipmaps on low: saves a third of the memory
  paintFloor(floorTex.getContext().canvas, theme, info, floorW / w);
  floorTex.update();
  floorTex.anisotropicFilteringLevel = quality === 'low' ? 1 : quality === 'ultra' ? 16 : 4;
  const ground = B.MeshBuilder.CreateGround('ground', { width: w, height: h }, scene);
  ground.position.set(w / 2, 0, -h / 2);
  const gm = new B.StandardMaterial('groundMat', scene);
  gm.diffuseTexture = floorTex;
  // Polished, glossy floor: a tight highlight and a faint sky sheen; kept low enough that the team marks on top stay clear.
  const env = quality === 'low' ? null : stageEnv(scene);
  const isWet = !!(W.rate || W.rain || W.sky);                     // any rainy sky makes the floor read wet
  glossify(gm, env, { spec: isWet ? 0.62 : 0.5, power: 128, refl: isWet ? 0.16 : 0.11 });
  ground.material = gm;
  ground.parent = root;
  ground.freezeWorldMatrix(); gm.freeze();

  // Outer floor beyond the walls (so the camera never sees void).
  const outer = B.MeshBuilder.CreateGround('outer', { width: w + 120, height: h + 120 }, scene);
  outer.position.set(w / 2, -0.05, -h / 2);
  const om = new B.StandardMaterial('outerMat', scene);
  const SUR = SURROUND[theme] || null;
  const holiday = theme === 'christmas' || theme === 'newyear';
  const surroundTicks = [];
  if (SUR?.ground === 'water') {
    // Night water: deep indigo with pink and teal neon reflections drifting on the ripples.
    const wt = new B.DynamicTexture('seaTex', { width: 256, height: 256 }, scene, true), c = wt.getContext();
    c.fillStyle = '#16113f'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) {
      const y = (i * 37) % 256, x = (i * 91) % 256;
      c.strokeStyle = i % 5 === 0 ? 'rgba(255,46,136,.55)' : i % 5 === 1 ? 'rgba(25,227,209,.45)' : i % 3 ? 'rgba(160,140,255,.22)' : 'rgba(5,0,25,.45)';
      c.lineWidth = i % 5 < 2 ? 2 : 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 22, y - 9, x + 44, y); c.stroke();
    }
    wt.update(); wt.uScale = 14; wt.vScale = 14;
    om.diffuseTexture = wt; om.emissiveColor = new B.Color3(0.55, 0.55, 0.6); glossify(om, env, { spec: 0.6, power: 64, refl: 0.2 });
    surroundTicks.push(t => { wt.uOffset = t * 0.012; wt.vOffset = Math.sin(t * 0.3) * 0.02; });
    outer.scaling.set(2.2, 1, 2.2);
    outer.material = om; outer.parent = root;
  } else if (!holiday) {
    // A giant 80s pop play mat: a violet-and-teal checkerboard, 6 units to a square.
    const gt = gridTexture(scene, SUR?.ground || '#1b0c36');
    gt.uScale = (w + 120) * 2.2 / 12; gt.vScale = (h + 120) * 2.2 / 12;
    gt.anisotropicFilteringLevel = quality === 'low' ? 1 : 8;
    om.diffuseColor = B.Color3.Black(); om.emissiveTexture = gt; glossify(om, env, { spec: 0.4, power: 72, refl: 0.1 });   // glossy vinyl mat; the grid itself is self-lit
    outer.scaling.set(2.2, 1, 2.2);
    outer.material = om; outer.parent = root; outer.freezeWorldMatrix(); om.freeze();
  } else {
    om.diffuseColor = SUR?.ground ? B.Color3.FromHexString(SUR.ground) : B.Color3.FromHexString(T.alt).scale(0.6); om.specularColor = B.Color3.Black();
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
  const wallTex = wallTexture(scene, theme, Math.max(w, h));
  wallMat.specularColor = B.Color3.Black();
  if (theme === 'christmas') { wallMat.diffuseTexture = wallTex; wallMat.emissiveColor = new B.Color3(0.15, 0.15, 0.18); }
  else { wallMat.diffuseColor = B.Color3.Black(); wallMat.emissiveTexture = wallTex; }   // self-lit neon feature wall (lights only add its glossy glints)
  glossify(wallMat, env, { spec: 0.5, power: 96, refl: 0.12 });
  // Only the far wall stays as a tall "feature wall" (it carries the big decorations).
  // The other three sides are open: low ledges follow the arena's outline, with scenery beyond.
  if (!SUR?.open) {
    const m = B.MeshBuilder.CreateBox('roomWall0', { width: w + 2, height: wallH, depth: 1 }, scene);
    m.position.set(w / 2, wallH / 2, 0.5); m.material = wallMat; m.parent = root; m.freezeWorldMatrix();
  }
  const ledgeK = new Kit(scene, root);
  const neonK = new Kit(scene, root);                           // glowing trim and signs: one unlit mesh
  const ledgeTop = shadeHex(T.wall, -0.12), ledgeSide = shadeHex(T.wall, -0.32);
  for (const e of info.edgeBlocks || []) {
    if (e.y === 0 && e.h === 1 && !SUR) continue;             // the far wall covers the top border row
    if (SUR) { drawLedge(ledgeK, e, SUR.ledge, T, neonK); continue; }
    const tall = (e.w > 3 && e.h > 3) ? 3.6 : 2.6;             // cut-in areas sit a little higher than the thin border
    ledgeK.box(ledgeSide, e.w, tall, e.h, [e.x + e.w / 2, tall / 2, -(e.y + e.h / 2)]);
    ledgeK.box(ledgeTop, e.w + 0.3, 0.35, e.h + 0.3, [e.x + e.w / 2, tall + 0.17, -(e.y + e.h / 2)]);
    neonK.box(T.trim, e.w + 0.36, 0.16, e.h + 0.36, [e.x + e.w / 2, tall - 0.25, -(e.y + e.h / 2)]);
    neonK.box(NEON.violet, e.w + 0.32, 0.08, e.h + 0.32, [e.x + e.w / 2, 0.3, -(e.y + e.h / 2)]);
  }
  const ledges = ledgeK.merge('ledges', null);
  // Scenery beyond the ledges. Structure levels have their own world out there; the rest get a ring of blocks.
  if (SUR) {
    let seed = (w * 7919 + h * 104729) >>> 0 || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (quality !== 'low') SUR.build(ledgeK, { w, h, rand, T, neon: neonK });
  } else if (T.summer) {
    // Toy town after dark: giant blocks, dice, crayons, game pawns, a boombox and a toy car on a neon play mat.
    let seed = (w * 7919 + h * 104729 + [...theme].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 0)) % 2147483646 + 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (quality !== 'low') SCENERY.toyTown(ledgeK, { w, h, rand, T, neon: neonK });
  } else {
    let seed = (w * 7919 + h * 104729) >>> 0 || 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cols = [shadeHex(T.wall, -0.2), shadeHex(T.wall, -0.4), shadeHex(T.alt, -0.25), shadeHex(T.trim, -0.35)];
    const spot = (x, z, depth, low) => {
      const bw = 5 + rand() * 9, bd = 5 + rand() * 9, bh = low ? 1.5 + rand() * 3 : 3 + depth * 0.55 + rand() * (4 + depth * 0.5);
      ledgeK.box(cols[Math.floor(rand() * cols.length)], bw, bh, bd, [x, bh / 2 - 0.1, z]);
      if (rand() < 0.6) ledgeK.box(T.trim, bw + 0.1, 0.4, bd + 0.1, [x, bh * (0.55 + rand() * 0.35), z]);     // glowing band
      if (rand() < 0.35) ledgeK.box(rand() < 0.5 ? NEON.pink : NEON.teal, bw * 0.5, bh * 0.25, bd + 0.12, [x, bh * 0.5, z]);    // big window / sign
    };
    for (let ring = 0; ring < 3; ring++) {
      const d = 7 + ring * 11;
      for (let x = -d; x <= w + d; x += 9 + rand() * 5) spot(x, -h - d - rand() * 4, d, true);    // near side stays low so the overview camera sees in
      for (let z = -h - d; z <= d * 0.2; z += 9 + rand() * 5) { spot(-d - rand() * 4, z, d); spot(w + d + rand() * 4, z, d); }   // left and right
      for (let x = -d; x <= w + d; x += 10 + rand() * 6) spot(x, 6 + d + rand() * 4, d + 8);      // behind the feature wall
    }
  }
  if (LANDMARKS[theme] && !SUR?.open) {
    ledgeK.box(shadeHex(T.wall, -0.3), 26, 11, 11, [w / 2, 5.5, 8]);                 // the toy block it stands on
    LANDMARKS[theme](ledgeK, neonK, w / 2, 8);
  }
  const scenery = ledgeK.merge('scenery', null);
  const neon = neonK.merge('neon', null);
  if (neon) {
    const nm = new B.StandardMaterial('neonMat', scene);
    nm.diffuseColor = B.Color3.Black(); nm.specularColor = B.Color3.Black(); nm.emissiveColor = new B.Color3(1, 1, 1); nm.disableLighting = true;
    neon.material = nm; neon.useVertexColors = true; neon.isPickable = false; neon.freezeWorldMatrix(); nm.freeze();
  }
  const ledgeMat = new B.StandardMaterial('ledgeMat', scene);
  ledgeMat.emissiveColor = new B.Color3(0.2, 0.18, 0.26);
  glossify(ledgeMat, env, { spec: 0.55, power: 80, refl: 0.18 });
  for (const m of [ledges, scenery]) if (m) { m.material = ledgeMat; m.useVertexColors = true; m.isPickable = false; m.freezeWorldMatrix(); }
  ledgeMat.freeze();
  wallMat.freeze();

  // ---- Props
  const propMat = glossMaterial(scene, 'propMat');
  glossify(propMat, env, { spec: 0.7, power: 110, refl: 0.24 });     // shiny toy plastic
  const live = [];
  const propMeshes = [];
  // Phones and Chromebooks: size-aware detail, so small bits (ornaments, bulbs, disco tiles) get few polygons.
  const prevLod = Kit.lod; Kit.lod = quality === 'low' || quality === 'medium';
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
    const mesh = k.merge('propMesh_' + p.p, propMat, SHOWCASE.has(theme) && !p.floor ? 0.42 : 0);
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
  Kit.lod = prevLod;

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
  // Dusk turning to night: a lavender sky fill, a warm pink key from the setting sun and (on capable
  // devices) a teal neon rim from the far side, so props read in two neon tones and stay clear.
  const dusk = T0.sky !== '#0f1a33' && T0.sky !== '#05030c';
  scene.clearColor = B.Color4.FromColor3(B.Color3.FromHexString(dusk ? '#1d0b38' : T.sky), 1);
  const hemi = new B.HemisphericLight('hemi', new B.Vector3(-0.3, 1, -0.4), scene);
  hemi.intensity = 0.84 * (W.light ? 1.06 : 1);                 // overcast: flatter, softer light but just as bright
  hemi.diffuse = new B.Color3(...T.light);
  const sun = new B.DirectionalLight('sun', new B.Vector3(0.35, -1, 0.5), scene);
  sun.intensity = 0.6 * (W.light || 1);
  sun.diffuse = !dusk ? new B.Color3(1, 0.86, 0.74) : W.light ? new B.Color3(0.92, 0.86, 1) : new B.Color3(1, 0.8, 0.84);   // pink sunset key (cooler under clouds)
  hemi.groundColor = dusk ? new B.Color3(0.34, 0.22, 0.52) : new B.Color3(0.36, 0.28, 0.52);   // purple fill from below
  if (dusk && quality !== 'low') {
    const rim = new B.DirectionalLight('neonRim', new B.Vector3(-0.4, -0.35, -1), scene);
    rim.intensity = 0.32; rim.diffuse = B.Color3.FromHexString(NEON.teal); rim.specular = new B.Color3(0.1, 0.4, 0.4);
  }

  // Sky dome. Night themes keep their own colour; everything else gets an 80s pop sky: violet
  // overhead into a hot-pink horizon glow, with big outlined Memphis shapes (squiggles, triangles,
  // rings, zigzags, checker tiles) floating around the skyline. One texture, one draw call.
  {
    const sky = B.Color3.FromHexString(T.sky), white = new B.Color3(1, 1, 1);
    const top = new B.Color3(sky.r * 0.6, sky.g * 0.78, Math.min(1, sky.b * 1.04 + 0.03)), horizon = B.Color3.Lerp(sky, white, sky.r + sky.g + sky.b > 1.2 ? 0.42 : 0.16);
    const SW = 1024, SH = 512;
    const st = new B.DynamicTexture('skyTex', { width: SW, height: SH }, scene, false), sc = st.getContext();
    const gr = sc.createLinearGradient(0, 0, 0, SH);
    const wet = !!W.sky;
    if (dusk) {
      gr.addColorStop(0, wet ? '#1f1838' : '#1a0840'); gr.addColorStop(0.22, wet ? '#2e2450' : '#3a1070');
      gr.addColorStop(0.38, wet ? '#5a3c70' : '#7a1fa0'); gr.addColorStop(0.47, wet ? '#a0607e' : '#e0359e');
      gr.addColorStop(0.5, wet ? '#c87a8a' : '#ff5fb4'); gr.addColorStop(0.53, wet ? '#3a2850' : '#4a1470'); gr.addColorStop(1, wet ? '#241a38' : '#1d0b38');
    } else { gr.addColorStop(0, top.toHexString()); gr.addColorStop(0.48, horizon.toHexString()); gr.addColorStop(1, horizon.toHexString()); }
    sc.fillStyle = gr; sc.fillRect(0, 0, SW, SH);
    if (dusk) {
      let sd = 11;
      const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const INK = '#14062b', POP = wet ? ['#b9a6d9', '#8fc9c4', '#d9b98a', '#d99ab8'] : ['#ffe14d', '#19e3d1', '#ff8a3d', '#ffffff', '#ff2e88'];
      const alpha = wet ? 0.55 : 1;
      // Soft confetti dots high up (the old stars, in pop colours).
      for (let i = 0; i < (wet ? 30 : 110); i++) {
        const y = 30 + rr() * 170; sc.globalAlpha = (0.35 + rr() * 0.5) * alpha; sc.fillStyle = POP[i % POP.length];
        sc.beginPath(); sc.arc(rr() * SW, y, 1.5 + rr() * 2.5, 0, 7); sc.fill();
      }
      // The skyline shapes cost a 4096x160 texture: skipped on low quality (phones, Chromebooks).
      if (quality !== 'low') {
      const BW = 4096, BH = 160;
      const bt = new B.DynamicTexture('skyBand', { width: BW, height: BH }, scene, true), bc = bt.getContext();
      bc.clearRect(0, 0, BW, BH);
      bc.globalAlpha = alpha * (quality === 'medium' ? 0.7 : 1); bc.lineCap = 'round';   // quieter on phones: the action stays the brightest thing on screen bc.lineJoin = 'round';
      const outline = (w) => { bc.strokeStyle = INK; bc.lineWidth = w; bc.stroke(); };
      const shapes = [
        (x, y, s, c) => { bc.beginPath(); bc.moveTo(x - s, y + s * 0.8); bc.lineTo(x, y - s * 0.9); bc.lineTo(x + s, y + s * 0.8); bc.closePath(); bc.fillStyle = c; bc.fill(); outline(5); },          // triangle
        (x, y, s, c) => { bc.beginPath(); bc.arc(x, y, s, 0, 7); bc.fillStyle = c; bc.fill(); outline(5); },                                                                                           // dot
        (x, y, s, c) => { bc.beginPath(); bc.arc(x, y, s, 0, 7); outline(s * 0.55 + 5); bc.strokeStyle = c; bc.lineWidth = s * 0.55; bc.stroke(); },                                                  // ring
        (x, y, s, c) => { bc.beginPath(); bc.moveTo(x - s * 1.6, y); for (let k = 0; k < 4; k++) bc.quadraticCurveTo(x - s * 1.6 + s * 0.8 * (k * 1 + 0.5), y + (k % 2 ? s : -s) * 0.7, x - s * 1.6 + s * 0.8 * (k + 1), y); outline(s * 0.42 + 6); bc.strokeStyle = c; bc.lineWidth = s * 0.42; bc.stroke(); },   // squiggle
        (x, y, s, c) => { bc.beginPath(); bc.moveTo(x - s * 1.5, y + s * 0.4); for (let k = 1; k <= 5; k++) bc.lineTo(x - s * 1.5 + k * s * 0.6, y + (k % 2 ? -s * 0.4 : s * 0.4)); outline(s * 0.36 + 6); bc.strokeStyle = c; bc.lineWidth = s * 0.36; bc.stroke(); },  // zigzag
        (x, y, s, c) => { const n = 4, q = s * 2 / n; bc.save(); bc.translate(x, y); bc.rotate(0.25); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { bc.fillStyle = (i + j) % 2 ? INK : (c === '#ffffff' ? '#fff' : '#fff'); bc.fillRect(-s + i * q, -s + j * q, q, q); } bc.strokeStyle = INK; bc.lineWidth = 5; bc.strokeRect(-s, -s, s * 2, s * 2); bc.restore(); },  // checker tile
        (x, y, s, c) => { bc.beginPath(); bc.moveTo(x - s, y); bc.lineTo(x + s, y); bc.moveTo(x, y - s); bc.lineTo(x, y + s); outline(s * 0.4 + 6); bc.strokeStyle = c; bc.lineWidth = s * 0.4; bc.stroke(); },     // plus
      ];
      // A loose ring of big shapes floating just above the skyline, all the way round.
      const n = wet ? 9 : 16;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.2 + rr() * 0.6) / n * BW, y = 88 + rr() * 42, sz = 13 + rr() * 9;   // 2-7 degrees up, about 2 degrees across
        shapes[(i * 3 + (rr() * 2 | 0)) % shapes.length](x, y, sz, POP[(i + (rr() * 3 | 0)) % POP.length]);
      }
      bc.globalAlpha = 1; bt.hasAlpha = true; bt.wrapU = B.Texture.WRAP_ADDRESSMODE; bt.update();
      const R = 450, y0 = R * Math.tan(1 * Math.PI / 180), y1 = R * Math.tan(15 * Math.PI / 180);
      const band = B.MeshBuilder.CreateCylinder('skyBandRing', { diameter: R * 2, height: y1 - y0, tessellation: 48, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.BACKSIDE }, scene);
      band.position.y = (y0 + y1) / 2;
      const bm = new B.StandardMaterial('skyBandMat', scene);
      bm.diffuseTexture = bt; bm.emissiveTexture = bt; bm.useAlphaFromDiffuseTexture = true; bm.disableLighting = true; bm.fogEnabled = false; bm.backFaceCulling = false;
      band.material = bm; band.infiniteDistance = true; band.isPickable = false; band.applyFog = false; bm.freeze();
      }
      sc.globalAlpha = 1;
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
