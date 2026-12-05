// The playable kids: Kenney "Animated Characters: Protagonists" (CC0), one shared
// skinned model with real animations and a summer skin per character (made by
// tools/kids/make-skins.py). Each toy carries a foam-dart blaster (Kenney "Blaster
// Kit", CC0), a long blaster carried across the back, and a team ring.
/* global BABYLON */
import { Kit } from './materials.js';
import { buildGear, buildSwimForm } from './puppet3d.js';
import { makePet } from './pets3d.js';
import { ITEMS as SHOP_ITEMS } from '/shared/shop.js';
const B = BABYLON;

export const KID_CHARS = ['kai', 'rook', 'nova', 'juno', 'zuri', 'dex', 'sage', 'atlas', 'luna', 'finn', 'cole', 'jax', 'mika'];
export const CHAR_MODELS = Object.fromEntries(KID_CHARS.map(c => [c, c]));     // kept for older callers
// Which blaster model each gun uses (roller and brush are built in code).
const BLASTERS = { pistol: 'i', soaker: 'e', tank: 'a', bucket: 'q', bubbler: 'c', brush: 'm' };
const SLING = { main: 'e', alt: 'g' };   // the long blaster on the back (the short rifle if you're already holding the long one)
// Molded toy hair for each character (style, colour matched to their skin), so heads aren't bare domes.
/** Darken (amt < 0) or lighten a hex colour. */
function tint(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}

/**
 * Soft, rounded "molded vinyl toy" hair: smooth overlapping blobs, no spikes or slabs.
 * Head space: the head is about 1.2 units in radius, centred on the origin, face toward +z.
 */
function softHair(k, style, c, R) {
  const d = tint(c, -0.22), hi = tint(c, 0.12);
  const S = 18;
  const blob = (col, size, pos, scale, rot) => k.sphere(col, size, pos, scale, S, rot);
  // Skull cap: the top and back of the head, leaving the face clear.
  // Skull cap shaped like a rounded box, so it hugs the blocky toy head instead of sitting
  // on it like a dome. Covers the top, sides and back above the face.
  const cap = (size = 2.25, slice = 0.52, tilt = -0.45, y = 0.2, strands = true, sq = 0.5) => {
    return;                                                                                       // the hair colour is painted on the head itself
    const m = B.MeshBuilder.CreateSphere('hcap', { diameter: 2, segments: 24, slice, updatable: true }, k.scene);
    const P = m.getVerticesData(B.VertexBuffer.PositionKind);
    for (let q = 0; q < P.length; q += 3) for (let a = 0; a < 3; a++) { const v = P[q + a]; P[q + a] = Math.sign(v) * Math.pow(Math.abs(v), sq) * size / 2; }
    m.updateVerticesData(B.VertexBuffer.PositionKind, P);
    const N = []; B.VertexData.ComputeNormals(P, m.getIndices(), N); m.updateVerticesData(B.VertexBuffer.NormalKind, N);
    m.position.set(0, y, -0.06); m.rotation.x = tilt; m.scaling.set(0.95, 0.9, 1.0);
    k._place(m, c);
    if (strands) for (let i = 0; i < 4; i++) {                                                  // a few soft combed ridges
      const x = -0.54 + i * 0.36;
      blob(i % 2 ? hi : c, 0.9, [x, y + size * 0.45 * 0.9, 0.05], [0.42, 0.26, 1.7], [0, 0, -x * 0.3]);
    }
  };
  // A row of soft fringe lobes along the hairline.
  const fringe = (n, { y = 0.78, z = 0.86, spread = 1.5, size = 0.72, sweep = 0, col = c, sy = 0.7 } = {}) => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5, x = t * spread + sweep * 0.3;
      blob(i % 2 ? col : hi, size, [x, y - Math.abs(t) * 0.35, z - Math.abs(t) * 0.4], [1, sy, 0.62], [0.35, 0, -t * 0.6 + sweep]);
    }
  };
  const sides = (len = 0.9, w = 0.42) => { for (const sx of [-1, 1]) blob(c, 0.95, [sx * 0.98, 0.25 - len * 0.3, 0.1], [w, len, 0.8]); };
  const chain = (pts, d0, d1, c0, c1 = c0) => {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      blob(t > 0.5 ? c1 : c0, d0 + (d1 - d0) * t, pts[i], null);
      if (i < n - 1) {
        const a = pts[i], b = pts[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        blob(c0, (d0 + (d1 - d0) * (t + 0.5 / n)) * 0.95, m, null);
      }
    }
  };
  switch (style) {
    case 'shaggy':
      cap(); fringe(5, { sweep: 0.15 }); sides(0.95);
      for (let i = 0; i < 4; i++) blob(i % 2 ? d : c, 0.8, [-0.5 + i * 0.33, -0.45, -0.95], [1, 1.2, 0.7]);   // nape
      for (let i = 0; i < 5; i++) { const a = R() * Math.PI * 2; blob(hi, 0.7, [Math.sin(a) * 0.5, 1.12, Math.cos(a) * 0.5 - 0.25], [1, 0.6, 1]); }   // tousled top
      break;
    case 'messy':
      cap(2.32); fringe(6, { spread: 1.7, sweep: -0.2 }); sides(1.0);
      for (let i = 0; i < 9; i++) { const a = R() * Math.PI * 2, r = R() * 0.7; blob(i % 3 ? c : hi, 0.65 + R() * 0.25, [Math.sin(a) * r, 1.1 + R() * 0.12, Math.cos(a) * r - 0.2], [1, 0.75, 1]); }
      break;
    case 'crop':
      cap(2.2, 0.48, -0.45, 0.2, false);
      blob(hi, 1.0, [0.12, 1.02, 0.6], [1.35, 0.55, 0.85], [0.3, 0, -0.15]);                     // little quiff
      blob(c, 1.1, [0, 1.0, 0.1], [1.1, 0.4, 1.0]);
      break;
    case 'curly':
      cap(2.25, 0.55, -0.4, 0.15, false);
      for (let i = 0; i < 40; i++) {
        const az = R() * Math.PI * 2, el = 0.1 + R() * 1.4;
        let x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
        if (z > 0.45 && y < 0.7) z = -z;
        const r = 1.12 + R() * 0.12;
        blob(i % 3 ? c : (i % 2 ? d : hi), 0.55 + R() * 0.15, [x * r, y * r + 0.22, z * r - 0.05], null);
      }
      break;
    case 'longwavy':
      cap(); fringe(3, { sweep: 0.35, spread: 1.2, size: 0.85 });
      blob(c, 2.3, [0, -0.9, -0.82], [1.08, 1.75, 0.55]);                                         // long back
      for (let i = 0; i < 5; i++) blob(i % 2 ? d : hi, 0.85, [-0.9 + i * 0.45, -2.25 - Math.sin(i * 1.7) * 0.15, -0.9], [1, 1.1, 0.7]);   // wavy ends
      for (const sx of [-1, 1]) chain([[sx * 1.0, 0.2, 0.25], [sx * 1.08, -0.7, 0.45], [sx * 1.12, -1.6, 0.6], [sx * 1.08, -2.3, 0.65]], 0.9, 0.65, c, d);
      break;
    case 'bob': case 'bobbangs':
      cap();
      blob(c, 2.45, [0, -0.15, -0.42], [1.04, 0.95, 0.75]);                                       // back of the bob
      for (const sx of [-1, 1]) { blob(c, 1.5, [sx * 0.9, -0.3, 0.08], [0.45, 0.98, 0.85]); blob(d, 0.62, [sx * 0.82, -0.95, 0.42], [0.85, 0.6, 0.85]); }
      if (style === 'bobbangs') blob(c, 2.1, [0, 0.62, 0.62], [0.9, 0.32, 0.5], [0.25, 0, 0]);  // blunt bangs
      else fringe(4, { spread: 1.3, sweep: 0.1 });
      break;
    case 'braids':
      cap(2.25, 0.55, -0.45);
      for (let i = 0; i < 16; i++) {
        const az = Math.PI * 0.28 + (i / 15) * Math.PI * 1.44, sx = Math.sin(az), sz = Math.cos(az), front = sz > 0.1;
        const pts = [];
        for (let j = 0; j < 7; j++) { const t = j / 6; pts.push([sx * (0.98 + t * 0.25), 0.4 - t * (front ? 3.0 : 3.6), (front ? 0.2 + t * 0.6 : sz * 0.95 - 0.1 - t * 0.6)]); }
        chain(pts, 0.38, 0.32, i % 5 === 2 ? d : c);
        blob('#e8c25a', 0.3, pts[6].map((v, q) => q === 1 ? v - 0.22 : v), [1, 1.3, 1]);                   // gold cuffs
      }
      break;
    case 'swoop':
      cap(2.2, 0.5, -0.45, 0.2);
      blob(c, 1.5, [0.2, 1.15, 0.25], [1.25, 0.5, 1.2], [0.2, 0, -0.3]);                          // big swoop over the top
      blob(hi, 1.0, [0.55, 1.05, 0.75], [1.3, 0.5, 0.8], [0.3, 0, -0.5]);
      break;
    case 'highpony': {
      cap(); fringe(3, { sweep: 0.3, spread: 1.0, size: 0.8 }); sides(1.1, 0.5);
      k.torus('#1b1b22', 0.62, 0.2, [0, 1.12, -0.72], [0.9, 0, 0], 14);                          // scrunchie
      chain([[0, 1.25, -0.85], [0, 1.6, -1.2], [0.05, 1.25, -1.62], [0.08, 0.4, -1.85], [0.05, -0.5, -1.82], [-0.05, -1.4, -1.6], [0, -2.1, -1.4]], 1.05, 0.55, c, d);
      break;
    }
    // ---- Short 80s boys' cuts.
    case 'spiky':                                                                                 // gelled spikes
      blob(c, 2.3, [0, 0.82, -0.12], [1.02, 0.5, 0.98]);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2, r = i % 2 ? 0.55 : 0.25;
        const x = Math.sin(a) * r, z = Math.cos(a) * r - 0.12;
        blob(i % 3 ? c : hi, 0.62, [x, 1.32, z + 0.12], [0.5, 1.35, 0.5], [-0.45 - z * 0.5, 0, -x * 0.9]);
      }
      break;
    case 'flattop':                                                                               // the classic flat-top
      blob(c, 2.3, [0, 0.95, -0.08], [1.0, 0.62, 0.97]);
      blob(hi, 2.15, [0, 1.36, -0.05], [1.0, 0.16, 0.94]);                                          // the flat deck
      for (const sx of [-1, 1]) blob(d, 1.0, [sx * 0.98, 0.35, -0.15], [0.22, 0.5, 0.9]);            // tight sides
      break;
    case 'mullet':                                                                                // business up front
      blob(c, 2.3, [0, 0.9, -0.1], [1.0, 0.55, 0.98]);
      blob(hi, 1.0, [0.15, 1.12, 0.62], [1.3, 0.5, 0.8], [0.35, 0, -0.2]);                          // little quiff
      blob(c, 1.7, [0, -0.35, -0.95], [1.05, 1.25, 0.5]);                                           // party in the back
      for (let i = 0; i < 4; i++) blob(i % 2 ? d : c, 0.6, [-0.45 + i * 0.3, -1.15, -0.95], [1, 1.1, 0.7]);
      break;
    case 'buzz':                                                                                  // short and neat with a side part
      blob(c, 2.32, [0, 0.82, -0.12], [1.0, 0.5, 0.98]);
      blob(hi, 1.1, [-0.35, 1.08, 0.55], [1.0, 0.35, 0.7], [0.35, 0, 0.2]);
      break;
    default: cap(); fringe(5);
  }
}

// Eight boys, five girls.
const HAIR = {
  kai: ['spiky', '#2a1f1b'], rook: ['crop', '#a7adb6'], nova: ['highpony', '#ff7a2a'], juno: ['bob', '#221a26'],
  zuri: ['braids', '#1d1414'], dex: ['mullet', '#6a3d22'], sage: ['swoop', '#1f1a1c'], atlas: ['curly', '#e0651e'],
  luna: ['bobbangs', '#3a7bff'], finn: ['flattop', '#f2cf6a'], cole: ['crop', '#5a3418'], jax: ['buzz', '#3a2416'], mika: ['longwavy', '#e8743c'],
};
const SCALE = 1.35;
const PITCH_SIGN = 1;                                  // which way 'up' is on this rig (checked in a screenshot)                                  // model units -> game units (kids ~5.5 tall)
const BASE = new URL('../../models/', import.meta.url).href;
// The model's animations under the names the game asks for.
const ANIM_ALIAS = { sprint: 'run', 'holding-right-shoot': 'shoot', 'holding-right': 'shoot', fall: 'jump', 'emote-yes': 'jump', 'emote-no': 'idle', die: 'death' };

/** Load what a scene needs (once per scene). Resolves when buildModelPuppet can be used. */
// ---- Hat models (CC0: Quaternius, KayKit, Kenney; see models/hats/LICENSE.txt).
// Each file has its origin at the bottom centre with the front facing +Z. Seats are in head-node
// units (the head is about 2.5 wide; its top is at y = 1): w = width, y = bottom, z = forward, p = pitch.
/**
 * Each character's own thing (Round 10): one bold piece you can pick out from across the map, built
 * from the idea behind the character and not from the shared body. Same head space as the hair.
 */
const SIGNATURE = {
  // Zoomer: racing goggles pushed up on the forehead, with little speed wings on the strap.
  kai(k) {
    k.torus('#ff2e88', 2.42, 0.2, [0, 0.62, -0.02], [-0.26, 0, 0], 20);
    for (const sx of [-1, 1]) {
      k.cyl('#19e3d1', 0.62, 0.62, 0.22, [sx * 0.4, 0.92, 1.2], [Math.PI / 2 - 0.35, 0, 0], 14);
      // Amber lenses with a glare stripe, so they read as goggles and not as a second pair of eyes.
      k.cyl('#ff9a3d', 0.46, 0.46, 0.26, [sx * 0.4, 0.92, 1.23], [Math.PI / 2 - 0.35, 0, 0], 12);
      k.box('#fff3d6', 0.34, 0.07, 0.04, [sx * 0.4, 0.99, 1.39], [-0.35, 0, 0.7]);
      for (let i = 0; i < 3; i++) k.box('#ffd23f', 0.1, 0.2 - i * 0.03, 0.75 - i * 0.16, [sx * 1.3, 0.62 - i * 0.2, -0.45 - i * 0.1], [0.35, 0, 0]);
    }
  },
  // Rocket: a thruster over each ear, nose cone forward and a flame out the back.
  finn(k) {
    for (const sx of [-1, 1]) {
      const x = sx * 1.34, y = -0.1;
      k.cyl('#f4f0ff', 0.56, 0.56, 1.0, [x, y, -0.1], [Math.PI / 2, 0, 0], 12);
      k.cyl('#ff3d3d', 0, 0.58, 0.55, [x, y, 0.68], [Math.PI / 2, 0, 0], 12);
      k.cyl('#ff3d3d', 0.6, 0.6, 0.16, [x, y, -0.22], [Math.PI / 2, 0, 0], 12);
      k.cyl('#3a3550', 0.5, 0.36, 0.2, [x, y, -0.68], [Math.PI / 2, 0, 0], 10);
      k.cyl('#ffd23f', 0.34, 0, 0.6, [x, y, -1.05], [Math.PI / 2, 0, 0], 8);
      k.cyl('#ff8a3d', 0.2, 0, 0.36, [x, y, -0.95], [Math.PI / 2, 0, 0], 6);
      k.box('#ff3d3d', 0.07, 0.5, 0.4, [x, y + 0.36, -0.42]);
    }
  },
  // Rewind: chunky headphones, the kind that came with a tape deck.
  jax(k) {
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.12 + 0.76 * i / 8); k.box('#1d0b38', 0.5, 0.22, 0.46, [Math.cos(a) * 1.52, Math.sin(a) * 1.52 - 0.1, -0.05], [0, 0, a - Math.PI / 2]); }
    for (const sx of [-1, 1]) {
      k.cyl('#ff2e88', 1.0, 1.0, 0.42, [sx * 1.36, -0.12, -0.02], [0, 0, Math.PI / 2], 16);
      k.cyl('#19e3d1', 0.6, 0.6, 0.46, [sx * 1.4, -0.12, -0.02], [0, 0, Math.PI / 2], 14);
      k.cyl('#1d0b38', 0.26, 0.26, 0.5, [sx * 1.42, -0.12, -0.02], [0, 0, Math.PI / 2], 10);
    }
  },
  // Snack Pack: a sprinkle doughnut worn round her bun.
  nova(k) {
    const y = 1.5, z = -0.12;
    k.torus('#e9b06a', 1.5, 0.52, [0, y, z], null, 18);
    k.torus('#ff5fb4', 1.5, 0.44, [0, y + 0.14, z], null, 18);
    const cols = ['#19e3d1', '#ffd23f', '#f4f0ff', '#9b5cff'];
    for (let i = 0; i < 12; i++) { const a = i * 0.55 + 0.2, r = 0.75 + (i % 3 - 1) * 0.1; k.box(cols[i % 4], 0.2, 0.07, 0.07, [Math.cos(a) * r, y + 0.36, z + Math.sin(a) * r], [0, i * 1.3, 0]); }
  },
  // Know-It-All: big round glasses and a pencil behind the ear.
  zuri(k) {
    for (const sx of [-1, 1]) {
      k.torus('#ffd23f', 0.72, 0.11, [sx * 0.43, 0.0, 1.08], [Math.PI / 2, 0, 0], 16);
      k.box('#ffd23f', 0.08, 0.08, 0.9, [sx * 0.95, 0.04, 0.6], [0, sx * 0.25, 0]);
    }
    k.box('#ffd23f', 0.2, 0.08, 0.08, [0, 0.04, 1.12]);
    k.cyl('#ffb347', 0.12, 0.12, 1.25, [1.22, 0.3, 0.1], [Math.PI / 2 - 0.25, 0, 0], 6);
    k.cyl('#ff5fb4', 0.13, 0.13, 0.16, [1.22, 0.13, -0.5], [Math.PI / 2 - 0.25, 0, 0], 6);
    k.cyl('#3a3550', 0, 0.12, 0.2, [1.22, 0.48, 0.8], [Math.PI / 2 - 0.25, 0, 0], 6);
  },
  // Bolt: two lightning bolts crackling up off her cap.
  luna(k) {
    for (const sx of [-1, 1]) {
      const x = sx * 0.62;
      k.box('#ffd23f', 0.3, 0.75, 0.16, [x, 1.3, -0.1], [0, 0, sx * 0.5]);
      k.box('#ffd23f', 0.52, 0.2, 0.16, [x + sx * 0.12, 1.62, -0.1], [0, 0, -sx * 0.2]);
      k.box('#fff3a8', 0.26, 0.8, 0.16, [x + sx * 0.3, 2.0, -0.1], [0, 0, sx * 0.5]);
      k.cyl('#fff3a8', 0, 0.26, 0.4, [x + sx * 0.56, 2.52, -0.1], [0, 0, -sx * 0.5], 4);
    }
  },
  // Statue: a gold laurel wreath, like the marble ones.
  rook(k) {
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.62 + 0.36 * i / 5) * sx - Math.PI / 2 * (sx - 1) * 0, ang = Math.PI / 2 + sx * (0.5 + i * 0.42);
      const x = Math.cos(ang) * 1.2, z = Math.sin(ang) * 1.2 - 0.05;
      k.sphere(i % 2 ? '#ffd23f' : '#efb92c', 0.5, [x, 0.5 + i * 0.07, z], [0.42, 1.25, 0.8], 6, [0.2, -ang, sx * (0.5 - i * 0.05)]);
    }
    k.sphere('#ffd23f', 0.24, [0, 0.86, -1.36], null, 6);
  },
};

// ---- Faces (Round 10). The skins used to carry a tiny painted face; the playable cast now gets a
// modelled one (big eyes, brows, an open grin) that can change expression. [iris, brow, lashes]
const FACES = {
  kai: ['#6b3f1d', '#2a1f1b', 0], finn: ['#2f8fd8', '#b98a2e', 0], jax: ['#4a2c14', '#3a2415', 0], nova: ['#2fae6a', '#d85f17', 1],
  zuri: ['#5a3413', '#1c1412', 1], luna: ['#3a7bff', '#2456c8', 1], rook: ['#8a93a3', '#8e96a3', 0],
};
/** The skin texture with the old painted eyes, brows and mouth covered in skin colour. */
function faceless(scene, url) {
  const t = new B.DynamicTexture('skin' + url, { width: 512, height: 512 }, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE, undefined, false);
  const img = new Image();
  img.onload = () => {
    const c = t.getContext(); if (!c) return;                            // the scene was closed before the picture arrived
    c.drawImage(img, 0, 0, 512, 512);
    try {
      const px = c.getImageData(133, 124, 1, 1).data; c.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
      c.beginPath(); c.ellipse(161, 107, 36, 13, 0, 0, 7); c.fill();                 // eyes and brows
      c.beginPath(); c.ellipse(161, 138, 20, 10, 0, 0, 7); c.fill();                 // mouth
    } catch { /* tainted canvas: keep the painted face */ }
    t.update(false); t._faceReady = true; t.onLoadObservable.notifyObservers(t);
  };
  img.onerror = () => { t._faceReady = true; t.onLoadObservable.notifyObservers(t); };
  img.src = url;
  t.isReady = () => !!t._faceReady;
  return t;
}
const EXPR = {
  //        eyes [sx, sy]    brows dy    mouth [sx, sy]
  idle:  { eye: [1, 1],       brow: 0,     mouth: [1, 1] },
  hit:   { eye: [1.05, 0.25], brow: -0.14, mouth: [0.5, -0.7] },      // squeezed shut, mouth flipped to an "ow"
  out:   { eye: [1, 0.12],    brow: -0.06, mouth: [0.7, -0.5] },
  cheer: { eye: [1.05, 0.82], brow: 0.14,  mouth: [1.2, 1.25] },      // laughing eyes, huge grin
  aim:   { eye: [1, 0.7],     brow: -0.1,  mouth: [0.8, 0.8] },
};
function buildFace(scene, hn, char, id, material, live) {
  const [iris, brow, lashes] = FACES[char];
  const fn = new B.TransformNode('face' + id, scene); fn.parent = hn; fn.scaling.setAll(0.72); fn.position.set(0, 0.12, 0.25);
  const mk = (name, y, build) => { const n = new B.TransformNode(name + id, scene); n.parent = fn; n.position.set(0, y, 0); const k = new Kit(scene, n); build(k); const m = k.merge(name + 'm' + id, material); if (m) m.isPickable = false; return { n, m }; };
  const EY = 0.02, EZ = 0.98;
  const eyes = mk('eyes', EY, k => {
    for (const sx of [-1, 1]) {
      // Big almond eyes: wide, tapering to the corners, tipped up a little at the outside, with a
      // dark upper lid line that ends in a flick.
      const x = sx * 0.45, tilt = [0, 0, sx * 0.14];
      k.sphere('#1b1220', 0.7, [x, 0, EZ - 0.05], [1.36, 0.98, 0.3], 10, tilt);
      k.sphere('#ffffff', 0.62, [x, 0, EZ], [1.36, 0.96, 0.36], 10, tilt);
      k.sphere(iris, 0.5, [x - sx * 0.04, 0, EZ + 0.09], [1, 1, 0.3], 8);
      k.sphere('#140c18', 0.3, [x - sx * 0.04, 0, EZ + 0.14], [1, 1, 0.3], 6);
      k.sphere('#ffffff', 0.14, [x + 0.08, 0.1, EZ + 0.19], [1, 1, 0.4], 5);            // the sparkle
      // The upper lid: a dark line that follows the curve of the eye and ends in a little flick.
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.22 + 0.5 * i / 4), cx = Math.cos(a) * 0.44 * sx, cy = Math.sin(a) * 0.31;
        k.box('#1b1220', 0.2, 0.07, 0.08, [x + cx, cy + cx * sx * 0.14, EZ + 0.1 - Math.abs(cx) * 0.2], [0, 0, sx * (Math.atan2(-Math.cos(a) * 0.31, Math.sin(a) * 0.44) + 0.14)]);
      }
      k.box('#1b1220', 0.2, 0.07, 0.08, [x + sx * 0.47, 0.2, EZ], [0, 0, sx * 0.55]);
      if (lashes) k.box('#1b1220', 0.2, 0.06, 0.06, [x + sx * 0.5, 0.36, EZ - 0.02], [0, 0, sx * 0.95]);
    }
  });
  const brows = mk('brows', 0.56, k => { for (const sx of [-1, 1]) {   // a soft arch, high over the eye: open and friendly
    k.box(brow, 0.26, 0.09, 0.12, [sx * 0.33, 0, EZ + 0.02], [0, 0, sx * 0.3]);
    k.box(brow, 0.26, 0.09, 0.12, [sx * 0.56, 0.02, EZ - 0.02], [0, 0, -sx * 0.22]);
  } });
  const mouth = mk('mouth', -0.52, k => {
    // A big happy smile: a curved line turning up at both ends, with a row of teeth showing inside it.
    const R = 0.5, cy = 0.34;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (1.2 + 0.6 * i / 8), x = Math.cos(a) * R, y = cy + Math.sin(a) * R, mid = 1 - Math.abs(i - 4) / 4;
      k.box('#6e1030', 0.16, 0.09 + 0.05 * mid, 0.07, [x, y, EZ + 0.17], [0, 0, a + Math.PI / 2]);
      if (i > 0 && i < 8) k.box('#ffffff', 0.15, 0.1 + 0.08 * mid, 0.05, [x * 0.9, y + 0.1 + 0.03 * mid, EZ + 0.16], [0, 0, a + Math.PI / 2]);
    }
    for (const sx of [-1, 1]) k.sphere('#ff8fa3', 0.26, [sx * 0.72, 0.08, EZ + 0.02], [1, 0.7, 0.3], 6);   // rosy cheeks
  });
  const parts = [eyes.m, brows.m, mouth.m].filter(Boolean);
  let want = EXPR.idle, blink = 2 + Math.random() * 3, t = 0;
  const cur = { ex: 1, ey: 1, b: 0, mx: 1, my: 1 };
  const face = {
    parts,
    set(name) { want = EXPR[name] || EXPR.idle; },
    tick(dt) {
      if (!live) return;
      t += dt; blink -= dt;
      const shut = blink < 0.12; if (blink < 0) blink = 2.2 + Math.random() * 3.5;
      const k = Math.min(1, dt * 16);
      cur.ex += (want.eye[0] - cur.ex) * k; cur.ey += ((shut ? 0.08 : want.eye[1]) - cur.ey) * Math.min(1, dt * 30);
      cur.b += (want.brow - cur.b) * k; cur.mx += (want.mouth[0] - cur.mx) * k; cur.my += (want.mouth[1] - cur.my) * k;
      eyes.n.scaling.set(cur.ex, cur.ey, 1); brows.n.position.y = 0.46 + cur.b; mouth.n.scaling.set(cur.mx, cur.my, 1);
    },
  };
  return face;
}

// Toy-battle kit (Round 10): every kid is dressed for a foam dart war: a chest protector, knee pads
// and wrist guards, in their own two colours. [plate, trim].
const KIT_COLS = {
  kai: ['#ff8a3d', '#19e3d1'], finn: ['#f4f0ff', '#ff3d3d'], jax: ['#ff2e88', '#19e3d1'], nova: ['#ff5fb4', '#ffd23f'],
  zuri: ['#ffd23f', '#9b5cff'], luna: ['#3a7bff', '#ffd23f'], rook: ['#d6dbe6', '#ffd23f'],
};
const KIT_TUNE = { s: 1 };   // adjusted while previewing
function battleKit(scene, attach, char, id, material, full, teamColor = null) {
  // In a team match the plates are the team's colour with plain cream trim, so you can tell a
  // friend from a foe by their kit at a glance. Anywhere else each kid wears their own two colours.
  const [c1, c2] = teamColor ? [teamColor, '#fff6e8'] : KIT_COLS[char] || KIT_COLS.kai, out = [];
  const piece = (bone, pos, build) => { const n = attach(bone, pos); const k = new Kit(scene, n); build(k); const m = k.merge('kit' + bone + id, material); if (m) { m.isPickable = false; out.push(m); } };
  // Chest protector: a chunky plate with a badge, shoulder straps over the top.
  piece('UpperChest', [0, 0, 0], k => {
    k.sphere(c1, 1.3, [0, -0.08, 0.42], [1, 0.82, 0.42], 10);
    k.box(c2, 1.1, 0.16, 0.2, [0, -0.52, 0.5]);
    k.box('#f4f0ff', 0.44, 0.44, 0.2, [0, -0.04, 0.62], [0, 0, Math.PI / 4]);
    k.box(c2, 0.24, 0.24, 0.24, [0, -0.04, 0.63], [0, 0, Math.PI / 4]);
    for (const sx of [-1, 1]) { k.box(c2, 0.24, 0.16, 1.05, [sx * 0.4, 0.4, 0]); k.box(c2, 0.24, 0.6, 0.14, [sx * 0.4, 0.1, -0.48]); }
    // Team match (Round 16): the colour has to read from across the map and from behind, so add a
    // back plate and chunky shoulder caps in the team colour.
    if (teamColor) {
      k.sphere(c1, 1.24, [0, -0.06, -0.4], [1, 0.84, 0.4], 10);
      k.box(c2, 0.5, 0.5, 0.16, [0, -0.02, -0.6], [0, 0, Math.PI / 4]);
      for (const sx of [-1, 1]) { k.sphere(c1, 0.96, [sx * 0.78, 0.36, 0], [1, 0.74, 1.05], 8); k.torus(c2, 0.8, 0.09, [sx * 0.78, 0.2, 0], null, 10); }
    }
  });
  if (!full) return out;
  for (const side of ['Left', 'Right']) {
    piece(side + 'Leg', [0, 0, 0], k => { k.sphere(c1, 0.64, [0, -0.42, 0.2], [1, 1.2, 0.6], 8); k.sphere('#f4f0ff', 0.36, [0, -0.42, 0.33], [1, 1.2, 0.5], 6); k.box(c2, 0.5, 0.1, 0.44, [0, -0.64, 0.02]); k.box(c2, 0.5, 0.1, 0.44, [0, -0.2, 0.02]); });
    // Team match (Round 17): shoulders and upper arms carry the colour, since they show from every side.
    if (teamColor) piece(side + 'Arm', [0, 0, 0], k => { k.cyl(c1, 0.62, 0.56, 0.74, [0, 0.42, 0], null, 10); k.cyl(c2, 0.6, 0.6, 0.09, [0, 0.82, 0], null, 10); });
    piece(side + 'ForeArm', [0, 0, 0], k => { k.cyl(c1, 0.52, 0.46, teamColor ? 0.62 : 0.4, [0, teamColor ? 0.22 : 0.3, 0], null, 10); k.cyl(c2, 0.54, 0.54, 0.1, [0, 0.5, 0], null, 10); });
  }
  return out;
}

export const HAT_MODELS = {
  crown:      { f: 'crown',      w: 1.9, y: 1.3, z: -0.05, gold: true },
  headphones: { f: 'headphones', w: 2.75, y: -1.0, z: -0.05 },
  shades:     { f: 'sunglasses', w: 2.0, y: -0.22, z: 0.5 },
  specs:      { f: 'glasses',    w: 2.0, y: -0.22, z: 0.5 },
  tophat:     { f: 'top-hat',    w: 2.2, y: 0.85, z: -0.05 },
  straw:      { f: 'straw-hat',  w: 3.1, y: 0.62, z: -0.05 },
  bear:       { f: 'bear-hat',   w: 2.75, y: 0.12, z: -0.22 },
  hardhat:    { f: 'hard-hat',   w: 2.5, y: 0.6, z: 0.05 },
  wizard:     { f: 'wizard-hat', w: 2.5, y: 0.95, z: -0.05 },
};
function loadHats(scene) {
  scene._models.hats ||= {};
  return Promise.all(Object.values(HAT_MODELS).map(h => scene._models.hats[h.f] ? null :
    (scene._models.hats['job_' + h.f] ||= B.SceneLoader.LoadAssetContainerAsync(BASE + 'hats/', h.f + '.glb', scene).then(ct => {
      for (const m of ct.materials) { shine(m, scene); if (m.albedoColor && !m.albedoTexture) m.albedoColor = m.albedoColor.scale(1.35); }   // flat-colour pieces are dark in linear space
      let lo = null, hi = null;
      for (const m of ct.meshes) if (m.getTotalVertices() > 0) { m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox; lo = lo ? B.Vector3.Minimize(lo, b.minimumWorld) : b.minimumWorld.clone(); hi = hi ? B.Vector3.Maximize(hi, b.maximumWorld) : b.maximumWorld.clone(); }
      ct._width = hi ? Math.max(0.001, hi.x - lo.x) : 1;
      if (h.gold) for (const m of ct.materials) { m.albedoColor = B.Color3.FromHexString('#ffc533'); m.metallic = 0.6; m.roughness = 0.25; if (m.emissiveColor) m.emissiveColor = new B.Color3(0.18, 0.12, 0); }
      scene._models.hats[h.f] = ct;
    }).catch(err => console.warn('hat failed', h.f, err)))));
}

export async function loadCharModels(scene, chars = KID_CHARS, gears = Object.keys(BLASTERS)) {
  scene._models ||= { kid: null, skins: {}, blasters: {} };
  const jobs = [];
  if (!scene._models.kid) jobs.push(scene._models.kidJob ||= B.SceneLoader.LoadAssetContainerAsync(BASE + 'kids/', 'kid.glb', scene).then(ct => {
    for (const m of ct.materials) shine(m, scene);
    for (const g of ct.animationGroups) g.stop();
    scene._models.kid = ct;
  }));
  for (const c of new Set(chars)) {
    const id = KID_CHARS.includes(c) ? c : 'kai';
    if (!scene._models.skins[id]) {
      const t = FACES[id] ? faceless(scene, BASE + 'kids/skins/' + id + '.png') : new B.Texture(BASE + 'kids/skins/' + id + '.png', scene, false, false);
      scene._models.skins[id] = t;
      jobs.push(new Promise(r => { if (t.isReady()) r(); else t.onLoadObservable.addOnce(() => r()); setTimeout(r, 8000); }));
    }
  }
  for (const g of new Set([...gears, '_sling', '_slingAlt'])) {
    const f = g === '_sling' ? SLING.main : g === '_slingAlt' ? SLING.alt : BLASTERS[g];
    if (f && !scene._models.blasters[f]) jobs.push(B.SceneLoader.LoadAssetContainerAsync(BASE + 'blasters/', `blaster-${f}.glb`, scene).then(ct => { for (const m of ct.materials) shine(m, scene); scene._models.blasters[f] = ct; }));
  }
  await Promise.all(jobs);
  return scene._models;
}
export const modelsReady = (scene, char, gear) =>
  !!scene._models?.kid && (!BLASTERS[gear] || !!scene._models.blasters[BLASTERS[gear]]);

// ---- "Shiny and new": the Kenney models ship fully matte (roughness 1, nothing to reflect).
// Give them a glossy vinyl-toy finish: lower roughness, a clear coat, and a small studio
// environment built in code (soft sky, dark floor, two bright softboxes) so they catch
// crisp window-like highlights. One tiny 32px cube per scene; no downloads.
function toyEnv(scene) {
  if (scene._toyEnv) return scene._toyEnv;
  const S = 32, caps = scene.getEngine().getCaps();
  const hdr = !!(caps.textureFloat && caps.textureFloatLinearFiltering);     // bright softboxes need values above "white"
  const key = new B.Vector3(-0.45, 0.75, -0.5).normalize(), back = new B.Vector3(0.7, 0.35, 0.6).normalize(), fill = new B.Vector3(0.6, 0.55, -0.6).normalize();
  // Cube faces in Babylon's order: +X, -X, +Y, -Y, +Z, -Z.
  const dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
  const faces = [], ambient = [];
  for (const d of dirs) {
    const px = hdr ? new Float32Array(S * S * 4) : new Uint8Array(S * S * 4), amb = new Float32Array(S * S * 4);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const [x, y, z] = d((i + 0.5) / S * 2 - 1, (j + 0.5) / S * 2 - 1), len = Math.hypot(x, y, z), nx = x / len, ny = y / len, nz = z / len;
      let r, g, b;
      if (ny > 0) { const t = Math.pow(ny, 0.6); r = 0.55 + 0.2 * t; g = 0.6 + 0.2 * t; b = 0.72 + 0.18 * t; }   // soft sky
      else { const t = Math.min(1, -ny * 2.5); r = 0.42 - 0.32 * t; g = 0.4 - 0.3 * t; b = 0.44 - 0.32 * t; }       // floor
      const o = (j * S + i) * 4;
      amb[o] = r; amb[o + 1] = g; amb[o + 2] = b; amb[o + 3] = 1;
      const k = nx * key.x + ny * key.y + nz * key.z, bk = nx * back.x + ny * back.y + nz * back.z, fl = nx * fill.x + ny * fill.y + nz * fill.z;
      const boost = hdr ? 1 : 0;
      if (k > 0.93) r = g = b = 1 + 13 * boost;                                                  // key softbox
      else if (bk > 0.96) { r = 0.9 + 7 * boost; g = 0.95 + 7.5 * boost; b = 1 + 8 * boost; }   // cool rim softbox
      else if (fl > 0.97) r = g = b = 1 + 4 * boost;                                             // small fill card
      if (hdr) { px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 1; }
      else { px[o] = r * 255; px[o + 1] = g * 255; px[o + 2] = b * 255; px[o + 3] = 255; }
    }
    faces.push(px); ambient.push(amb);
  }
  const tex = new B.RawCubeTexture(scene, faces, S, B.Engine.TEXTUREFORMAT_RGBA, hdr ? B.Engine.TEXTURETYPE_FLOAT : B.Engine.TEXTURETYPE_UNSIGNED_BYTE, true);
  tex.gammaSpace = !hdr;
  try {
    // Ambient fill comes from the soft sky only (no softboxes), kept low so colors stay punchy.
    const sp = B.CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
      size: S, right: ambient[0], left: ambient[1], up: ambient[2], down: ambient[3], front: ambient[4], back: ambient[5],
      format: B.Engine.TEXTUREFORMAT_RGBA, type: B.Engine.TEXTURETYPE_FLOAT, gammaSpace: false,
    });
    sp.scaleInPlace(0.45);
    tex.sphericalPolynomial = sp;
  } catch (err) { console.warn('toy env irradiance', err); }
  scene._toyEnv = tex;
  return tex;
}
/** A light greyscale copy of a texture, so a tint on top comes out clean instead of muddy. */
function grayOf(scene, tex) {
  const cache = scene._grayTex ||= new Map();
  if (cache.has(tex.uniqueId)) return cache.get(tex.uniqueId);
  const pr = new Promise(res => {
    const go = () => {
      const { width, height } = tex.getSize();
      const r = tex.readPixels?.();
      if (!r || !width) return res(null);
      Promise.resolve(r).then(buf => {
        const out = new Uint8Array(width * height * 4);
        for (let i = 0; i < out.length; i += 4) {
          const l = (0.3 * buf[i] + 0.59 * buf[i + 1] + 0.11 * buf[i + 2]) / 255, v = Math.round(255 * Math.min(1, 0.42 + l * 0.75));
          out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = 255;
        }
        const g = B.RawTexture.CreateRGBATexture(out, width, height, scene, false, tex.invertY === false ? false : true, B.Texture.NEAREST_SAMPLINGMODE);
        g.vScale = tex.vScale; g.uScale = tex.uScale; g.wrapU = tex.wrapU; g.wrapV = tex.wrapV;
        res(g);
      }).catch(() => res(null));
    };
    tex.isReady() ? go() : B.Texture.WhenAllReady?.([tex], go) ?? tex.onLoadObservable?.addOnce(go);
  });
  cache.set(tex.uniqueId, pr);
  return pr;
}
/** Blaster skin: a recoloured copy of the blaster's material (cached per skin), looks only. */
function applyWrap(scene, mesh, wrapId) {
  const w = wrapId && SHOP_ITEMS['wrap:' + wrapId]?.wrap, src = mesh.material;
  if (!w || !src) return;
  const cache = scene._wrapMats ||= new Map(), key = src.uniqueId + ':' + wrapId;
  let m = cache.get(key);
  if (!m) {
    m = src.clone(src.name + '_' + wrapId);
    const tint = B.Color3.FromHexString(w.tint);
    if ('albedoColor' in m) {
      m.albedoColor = tint.scale(m.albedoTexture ? 1.0 : 1.35);
      if (m.albedoTexture) grayOf(scene, m.albedoTexture).then(g => { if (g) { m.albedoTexture = g; if (w.glow) m.emissiveTexture = g; } });
      if (w.metal !== undefined) m.metallic = w.metal;
      if (w.rough !== undefined) m.roughness = w.rough;
    } else if ('diffuseColor' in m) m.diffuseColor = tint;
    if (w.glow) { m.emissiveColor = B.Color3.FromHexString(w.glow).scale(0.7); if (m.albedoTexture) m.emissiveTexture = m.albedoTexture; }
    cache.set(key, m);
  }
  mesh.material = m;
}
export function shine(mat, scene) {
  if (!mat || mat._shiny || !('roughness' in mat)) return;
  mat._shiny = true;
  mat.metallic = 0; mat.roughness = 0.36;
  mat.reflectionTexture = toyEnv(scene); mat.environmentIntensity = 1;
  if (Kit.detail > 1) { mat.clearCoat.isEnabled = true; mat.clearCoat.intensity = 0.8; mat.clearCoat.roughness = 0.05; }   // skipped on low quality
}

function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

// Bone sockets. The Kenney rig's bones have mirrored axes, so instead of parenting
// to a bone we copy its world position and rotation onto a plain node every frame
// (after animations). In a socket's "frame" child: +y is up the bone, -z is forward.
function makeSockets(scene, root) {
  const list = [];
  const chainOf = n => { const c = []; for (let x = n; x; x = x.parent) c.unshift(x); return c; };
  const sc = new B.Vector3(), r = new B.Quaternion(), p = new B.Vector3();
  const obs = scene.onAfterAnimationsObservable.add(() => {
    if (!list.length || !root.isEnabled()) return;
    const done = new Set();
    for (const s of list) {
      for (const n of s.chain) if (!done.has(n)) { n.computeWorldMatrix(true); done.add(n); }
      s.bone.getWorldMatrix().decompose(sc, r, p);
      s.node.position.copyFrom(p); s.node.rotationQuaternion.copyFrom(r);
      const k = Math.abs(root.absoluteScaling.y) * SCALE;           // model units, whatever the rig's own scale
      s.node.scaling.setAll(k);
    }
  });
  return {
    add(bone, id) {
      const node = new B.TransformNode('sock' + id, scene); node.rotationQuaternion = new B.Quaternion();
      const frame = new B.TransformNode('sockf' + id, scene); frame.parent = node; frame.rotation.x = Math.PI;
      list.push({ bone, node, chain: chainOf(bone) });
      return frame;
    },
    dispose() { scene.onAfterAnimationsObservable.remove(obs); for (const s of list) s.node.dispose(); },
  };
}

/**
 * Build a character. Same return shape as the old puppets (root, tilt, body,
 * newtNode, subNode, limbs, parts...) plus `anim(name, speed)` to switch animations.
 */
export function buildModelPuppet(scene, { char, teamColor, gear, id, material, outfit, hat, wrap = null, recolor, tune = {}, gauge: wantGauge = false, pet = null, petSide = 1, teamKit = false }) {
  const M = scene._models;
  const cid = KID_CHARS.includes(char) ? char : 'kai';
  const root = new B.TransformNode('pup' + id, scene);
  const tilt = new B.TransformNode('tilt' + id, scene); tilt.parent = root;
  const holder = new B.TransformNode('holder' + id, scene); holder.parent = tilt; holder.scaling.setAll(SCALE);

  const inst = M.kid.instantiateModelsToScene(n => `${n}_${id}`, true, { doNotInstantiate: true });
  const model = inst.rootNodes[0]; model.parent = holder;
  const meshes = model.getChildMeshes(false).filter(m => m.getTotalVertices() > 0);
  const nodes = {}; for (const t of model.getChildTransformNodes(false)) nodes[t.name.replace(`_${id}`, '')] = t;
  for (const m of meshes) if (m.material) {
    m.material.albedoTexture = M.skins[cid];
    // Satin vinyl, not high gloss: a shiny bald toy head reads badly, and the hair is painted on it.
    if ('roughness' in m.material) { m.material.roughness = 0.68; m.material.metallic = 0; m.material.metallicF0Factor = 0.3; if (m.material.clearCoat) m.material.clearCoat.isEnabled = false; }   // satin skin and painted hair: no plastic sheen
    m.material.albedoColor = recolor?.top ? B.Color3.FromHexString(recolor.top).scale(0.35).add(new B.Color3(0.65, 0.65, 0.65)) : B.Color3.White();
  }

  // ---- Animations
  // Every clip fades in and out by weight instead of hard-switching, so a change of gait never
  // pops. Walk and run start at the same point in the stride as the clip they replace, so the
  // feet never scissor mid-blend.
  const groups = {}; for (const g of inst.animationGroups) { g.stop(); groups[g.name.replace(`_${id}`, '')] = g; g.enableBlending = false; }
  for (const [k, v] of Object.entries(ANIM_ALIAS)) if (!groups[k] && groups[v]) groups[k] = groups[v];
  const ONCE = new Set(['jump', 'fall', 'death', 'die']);
  const CYCLE = new Set(['walk', 'run', 'sprint']);
  const live = new Map();          // group -> { w, goal }
  let current = null, fadeMs = 140;
  const phaseOf = g => { const a = g.animatables[0]; if (!a) return 0; const len = (g.to - g.from) || 1; return (((a.masterFrame - g.from) / len) % 1 + 1) % 1; };
  const anim = (name, speed = 1, loop = true) => {
    const g = groups[name] || groups.idle;
    if (!g) return;
    if (ONCE.has(name)) loop = false;
    if (g === current) { g.speedRatio = speed; return; }
    const prev = current;
    current = g;
    // Snappy into the air and into a slide, softer between ground gaits.
    fadeMs = ONCE.has(name) ? 90 : name === 'idle' ? 200 : 150;
    let st = live.get(g);
    if (!st || !g.isPlaying || !loop) {
      g.start(loop, speed, g.from, g.to, false);
      // One-shots (jump, fall) hold their last frame instead of snapping back.
      if (!loop) g.onAnimationGroupEndObservable.addOnce(() => { if (current === g) { g.start(true, 0, Math.max(g.from, g.to - 1), g.to, false); g.weight = live.get(g)?.w ?? 1; } });
      // Pick up the stride where the outgoing cycle left it.
      if (prev && CYCLE.has(name) && [...CYCLE].some(c => groups[c] === prev)) g.goToFrame(g.from + phaseOf(prev) * (g.to - g.from));
      st = st || { w: live.size ? 0 : 1 };
      g.weight = st.w;
      live.set(g, st);
    } else g.speedRatio = speed;
  };
  const blendObs = scene.onBeforeAnimationsObservable.add(() => {
    if (!live.size) return;
    const step = Math.min(1, scene.getEngine().getDeltaTime() / fadeMs);
    let total = 0;
    for (const [g, st] of live) { st.w += ((g === current ? 1 : 0) - st.w) * step; total += st.w; }
    for (const [g, st] of live) {
      if (g !== current && st.w < 0.01) { g.stop(); live.delete(g); continue; }
      g.weight = st.w / (total || 1);                   // weights always add up to one: no drifting back to the bind pose
    }
  });
  anim('idle');
  // Legs vs upper body: the hips turn toward where the kid is actually going and the spine turns
  // back by the same amount, so the chest and blaster stay on the aim. Strafing while shooting
  // then shows legs running sideways instead of a forward run cycle gliding sideways ("sliding").
  let legYaw = 0;
  const hipBone = nodes.Hips, spineBone = nodes.Spine || nodes.Chest, upAx = new B.Vector3();
  const legObs = hipBone && spineBone ? scene.onAfterAnimationsObservable.add(() => {
    if (Math.abs(legYaw) < 0.01) return;
    root.computeWorldMatrix(true);
    B.Vector3.TransformNormalToRef(B.Axis.Y, root.getWorldMatrix(), upAx); upAx.normalize();
    hipBone.computeWorldMatrix(true); hipBone.rotate(upAx, legYaw, B.Space.WORLD);
    spineBone.computeWorldMatrix(true); spineBone.rotate(upAx, -legYaw, B.Space.WORLD);
  }) : null;
  const legs = yaw => { legYaw = Math.max(-1.5, Math.min(1.5, yaw || 0)); };
  // Aim while running: legs keep the run cycle, the gun arm holds the aiming pose from "shoot".
  const armBones = ['RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'].map(n => nodes[n]).filter(Boolean);
  const aimPose = new Map();
  const sg = groups.shoot;
  if (sg) for (const ta of sg.targetedAnimations) {
    const bone = armBones.find(b => b === ta.target || b.name === ta.target.name);
    if (bone && ta.animation.targetProperty === 'rotationQuaternion') { const k = ta.animation.getKeys(); const v = k[Math.floor(k.length / 2)]?.value; if (v) aimPose.set(bone, v.clone()); }
  }
  // Aim pitch: the chest leans a little and the gun arm does the rest, so the blaster points where
  // the dart will go (up at a deck, down at a kid below you).
  let aimOn = false, aimW = 0, aimPt = 0, ptNow = 0;
  const pitchBones = [[nodes.Chest || nodes.Spine, 0.35], [nodes.RightArm, 0.65]].filter(x => x[0]);
  const rightAx = new B.Vector3();
  const aimObs = aimPose.size ? scene.onAfterAnimationsObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime();
    aimW += ((aimOn ? 1 : 0) - aimW) * Math.min(1, dt / 90);
    ptNow += (aimPt - ptNow) * Math.min(1, dt / 60);
    if (aimW > 0.02) for (const [b, q] of aimPose) if (b.rotationQuaternion) B.Quaternion.SlerpToRef(b.rotationQuaternion, q, aimW, b.rotationQuaternion);
    const amt = ptNow * aimW;
    if (Math.abs(amt) > 0.01 && pitchBones.length) {
      root.computeWorldMatrix(true);
      B.Vector3.TransformNormalToRef(B.Axis.X, root.getWorldMatrix(), rightAx); rightAx.normalize();
      for (const [b, share] of pitchBones) { b.computeWorldMatrix(true); b.rotate(rightAx, -amt * share * PITCH_SIGN, B.Space.WORLD); }
    }
  }) : null;
  const aim = (on, pitch = 0) => { aimOn = !!on; aimPt = Math.max(-0.75, Math.min(0.8, pitch || 0)); };

  // ---- Extras in game units (the kid is ~5.5 tall), following bones through sockets.
  const sockets = makeSockets(scene, root);
  const attach = (boneName, pos, rot) => {
    const f = sockets.add(nodes[boneName] || model, id + boneName);
    const n = new B.TransformNode('att' + id, scene); n.parent = f; n.scaling.setAll(1 / SCALE);
    n.rotation.y = Math.PI;                                       // +z forward, like the old rig
    if (pos) n.position.set(...pos); if (rot) n.rotation.set(rot[0], rot[1] + Math.PI, rot[2]);
    return n;
  };
  const extras = [];
  let face = null;
  // A long blaster carried diagonally across the back (no strap).
  const backNode = attach('Chest', tune.back || [0, 0.1, 0.5]);
  const slingF = gear === 'soaker' ? SLING.alt : SLING.main, sct = M.blasters[slingF];
  if (sct) {
    const sw = new B.TransformNode('sling' + id, scene); sw.parent = backNode;
    sw.position.set(0.1, 0.25, 0.3); sw.rotation.set(0, 0, 0.72); sw.scaling.setAll((tune.gunScale || 1.6) * 1.3);
    const up = new B.TransformNode('slingu' + id, scene); up.parent = sw; up.rotation.set(-Math.PI / 2, 0, Math.PI / 2);   // barrel up over the shoulder, side against the back
    const si = sct.instantiateModelsToScene(n => `${n}_${id}s`, false), sr = si.rootNodes[0];
    sr.parent = up; sr.rotationQuaternion = null; sr.rotation.set(0, 0, 0);
    for (const m of sr.getChildMeshes(false)) { m.isPickable = false; applyWrap(scene, m, wrap); extras.push(m); }
  }
  if (KID_CHARS.includes(char)) extras.push(...battleKit(scene, attach, char, id, material, Kit.charDetail >= 0.9, teamKit ? teamColor : null));
  let gauge = null;
  if (wantGauge) {
    const H = 1.0;
    const slot = B.MeshBuilder.CreateBox('gslot' + id, { width: 0.34, height: H + 0.08, depth: 0.06 }, scene);
    const sm = new B.StandardMaterial('gslotm' + id, scene); sm.diffuseColor = new B.Color3(0.05, 0.05, 0.08); sm.specularColor = B.Color3.Black(); slot.material = sm;
    slot.parent = backNode; slot.position.set(0, 0, -0.45);
    gauge = B.MeshBuilder.CreateBox('gauge' + id, { width: 0.24, height: H, depth: 0.07 }, scene);
    const gm = new B.StandardMaterial('gaugem' + id, scene); gm.emissiveColor = B.Color3.FromHexString(teamColor); gm.disableLighting = true; gauge.material = gm;
    gauge.parent = backNode; gauge.position.set(0, 0, -0.48); gauge.metadata = { base: 0, h: H };
    extras.push(slot, gauge);
  }
  // Gear in the right hand.
  const handF = sockets.add(nodes.RightHand || model, id + 'hand');
  if (BLASTERS[gear] && M.blasters[BLASTERS[gear]]) {
    const bh = new B.TransformNode('bh' + id, scene); bh.parent = handF; bh.scaling.setAll(tune.gunScale || 1.6);
    const bi = M.blasters[BLASTERS[gear]].instantiateModelsToScene(n => `${n}_${id}g`, false);
    const bm = bi.rootNodes[0]; bm.parent = bh; bm.rotationQuaternion = null; bm.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
    for (const m of bm.getChildMeshes(false)) { applyWrap(scene, m, wrap); extras.push(m); }
    const kt = new Kit(scene, bh); kt.sphere(teamColor, 0.09, [0, 0.12, 0.05], null, 8);   // team-colored sight light
    const bulb = kt.merge('bulb' + id, material); if (bulb) extras.push(bulb);
  } else {
    const gn = new B.TransformNode('gn' + id, scene); gn.parent = handF; gn.scaling.setAll(1 / SCALE); gn.rotation.set(-Math.PI / 2, Math.PI, 0);
    const kg = new Kit(scene, gn);
    buildGear(kg, gear, teamColor, [0, 0, 0], kg);
    extras.push(kg.merge('gear' + id, material));
  }
  // Molded hair piece on the head.
  {
    const hs = HAIR[KID_CHARS.includes(char) ? char : 'kai'];
    const headNode = attach('Head', tune.head || [0, 0.44, 0.02]); headNode.scaling.setAll((1 / SCALE) * 0.8);
    const hn = new B.TransformNode('hairn' + id, scene); hn.parent = headNode;
    hn.position.set(...(tune.hairPos || (hs[0] === 'curly' ? [0, 0.32, -0.2] : [0, 0.02, -0.12]))); hn.scaling.setAll(tune.hairS || 1.22);
    const kh = new Kit(scene, hn);
    let seed = [...String(char)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 2147483647 || 7;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    softHair(kh, hs[0], hs[1], R);
    // Matte, so the hair reads as a molded piece instead of a shiny dome.
    const hmat = scene._hairMat ||= Object.assign(new B.StandardMaterial('hairMat', scene), { specularColor: B.Color3.Black() });
    const hm = kh.merge('hair' + id, hmat); if (hm) { hm.isPickable = false; extras.push(hm); }
    if (FACES[char]) { face = buildFace(scene, hn, char, id, material, Kit.charDetail >= 0.9); extras.push(...face.parts); }
    const sig = SIGNATURE[KID_CHARS.includes(char) ? char : ''];
    if (sig) { const ks = new Kit(scene, hn); sig(ks); const sm = ks.merge('sig' + id, material); if (sm) { sm.isPickable = false; extras.push(sm); } }
  }
  // Team marker: a little coloured triangle floating over your head.
  let marker = null;
  {
    const tri = B.MeshBuilder.CreateCylinder('tri' + id, { diameterTop: 1.15, diameterBottom: 0, height: 0.95, tessellation: 3 }, scene);
    const tm = new B.StandardMaterial('trim' + id, scene), tc = B.Color3.FromHexString(teamColor);
    tm.diffuseColor = tc; tm.emissiveColor = tc.scale(0.75); tm.specularColor = B.Color3.Black(); tri.material = tm;
    tri.parent = root; tri.position.y = 6.55; tri.isPickable = false;
    tri.enableEdgesRendering(); tri.edgesWidth = 3; tri.edgesColor = new B.Color4(0, 0, 0, 0.8);
    const spin = scene.onBeforeRenderObservable.add(() => { tri.rotation.y += scene.getEngine().getDeltaTime() * 0.0012; });
    tri.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(spin));
    extras.push(tri); marker = tri;
  }
  if (false) {
    const headNode = attach('Head', tune.head || [0, 0.44, 0.02]); headNode.scaling.setAll((1 / SCALE) * 0.8);
    const kh = new Kit(scene, headNode);
    const hd = !outfit && HAT_MODELS[hat], ct = hd && M.hats?.[hd.f];
    if (ct) {
      const hi = ct.instantiateModelsToScene(n => `${n}_${id}h`, false), r = hi.rootNodes[0];
      const s = hd.w / ct._width, wrap = new B.TransformNode('hatw' + id, scene);
      wrap.parent = headNode; wrap.position.set(0, hd.y, hd.z); wrap.rotation.x = hd.p || 0; wrap.scaling.setAll(s);
      r.parent = wrap;
      for (const m of r.getChildMeshes(false)) { m.isPickable = false; extras.push(m); }
    } else {
      if (outfit) holidayHat(kh, outfit); else shopHat(kh, hat, teamColor);
      const hm = kh.merge('hat' + id, material); if (hm) extras.push(hm);
    }
  }
  // Team ring on the floor.
  const ring = B.MeshBuilder.CreateTorus('ring' + id, { diameter: 3.4, thickness: 0.28, tessellation: 28 }, scene);
  ring.parent = root; ring.position.y = 0.08; ring.scaling.y = 0.25;
  const rm = new B.StandardMaterial('ringMat' + id, scene); rm.emissiveColor = B.Color3.FromHexString(teamColor); rm.disableLighting = true; rm.alpha = 0.85;
  ring.material = rm;

  // ---- Swim form and submerged eyes (unchanged look).
  const { newtNode, newtMesh, subNode, subMesh } = buildSwimForm(scene, root, { teamColor, id, material, outfit, char: cid });

  const body = meshes[0] || null;
  const parts = [...meshes, ...extras.filter(Boolean), ring, newtMesh, subMesh].filter(Boolean);
  const jawPivot = new B.TransformNode('jaw' + id, scene); jawPivot.parent = tilt;
  let dead = false;
  const out = { root, tilt, body, jawPivot, jawMesh: null, newtNode, newtMesh, subNode, subMesh, limbs: {}, parts, ring, char: cid, anim, aim, legs, groups, animNow: () => current,  gauge, marker, face, model: true, seed: hashStr(id + char),
    hand: handF,                                    // the gun hand (world position = where darts leave the blaster)
    pet: null,
    dispose() {
      dead = true; out.pet?.dispose();
      if (aimObs) scene.onAfterAnimationsObservable.remove(aimObs);
      if (legObs) scene.onAfterAnimationsObservable.remove(legObs);
      scene.onBeforeAnimationsObservable.remove(blendObs);
      sockets.dispose();
      for (const g of inst.animationGroups) g.dispose();
      for (const m of meshes) m.material?.dispose(false, false);
      root.dispose(false, false);
    } };
  // The pet loads on its own and trots after the kid.
  if (pet) makePet(scene, pet, root, { id, side: petSide }).then(p => { if (dead) p?.dispose(); else out.pet = p; }).catch(() => {});
  return out;
}

/**
 * First-person view of your own blaster: the same model the kid carries, with a gloved hand on
 * the grip, built under `parent` (a node fixed to the camera, +z forward). Drawn in its own
 * pass on top of the world, so it never pokes through a wall you are standing against.
 */
export function buildViewBlaster(scene, parent, { gear, char, teamColor, material, wrap }) {
  const M = scene._models, meshes = [];
  const node = new B.TransformNode('vmGun', scene); node.parent = parent; node.scaling.setAll(0.87);   // Round 15: a bit smaller on screen
  const [c1, c2] = KIT_COLS[char] || KIT_COLS.kai;
  if (BLASTERS[gear] && M?.blasters[BLASTERS[gear]]) {
    const bh = new B.TransformNode('vmB', scene); bh.parent = node; bh.scaling.setAll(1.9);
    const bi = M.blasters[BLASTERS[gear]].instantiateModelsToScene(n => `${n}_vm`, false);
    const bm = bi.rootNodes[0]; bm.parent = bh; bm.rotationQuaternion = null; bm.rotation.set(0, Math.PI, 0);
    for (const m of bm.getChildMeshes(false)) { applyWrap(scene, m, wrap); meshes.push(m); }
    const kt = new Kit(scene, node); kt.sphere(teamColor, 0.14, [0, 0.42, 0.1], null, 8);
    const bulb = kt.merge('vmBulb', material); if (bulb) meshes.push(bulb);
  } else {
    const gn = new B.TransformNode('vmG', scene); gn.parent = node; gn.scaling.setAll(0.42); gn.position.set(0, -0.1, 0.2);
    const kg = new Kit(scene, gn); buildGear(kg, gear, teamColor, [0, 0, 0], kg);
    const g = kg.merge('vmGear', material); if (g) meshes.push(g);
  }
  // The glove on the grip and a bit of sleeve running back out of view.
  const kh = new Kit(scene, node);
  kh.sphere(c2, 0.36, [0, -0.3, -0.1], [1, 1.15, 1.1], 8);
  kh.sphere(c2, 0.17, [-0.15, -0.17, 0.02], [1, 1, 1.5], 6);
  kh.cyl(c1, 0.3, 0.36, 0.6, [0.05, -0.5, -0.48], [1.15, 0, -0.1], 8);
  kh.torus('#fff6e8', 0.34, 0.07, [0.03, -0.4, -0.27], [1.15, 0, -0.1], 10);
  const hand = kh.merge('vmHand', material); if (hand) meshes.push(hand);
  const muzzle = new B.TransformNode('vmMuzzle', scene); muzzle.parent = node; muzzle.position.set(0, 0.1, 1.2);
  for (const m of meshes) { m.renderingGroupId = 1; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; }
  return { node, meshes, muzzle, dispose() { for (const m of meshes) m.dispose(); node.dispose(false); } };
}
