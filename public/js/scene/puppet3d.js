// 3D characters: cartoon "toy figure" kids in streetwear (about 5 feet tall,
// big friendly heads, bead eyes, chunky sneakers). Team color shows on the shoe
// stripes and a clothing accent. In ink they morph into a glowing paint critter.
// Other art styles (and the older axolotl look: axo: true) are kept in STYLES.
// Body = one merged mesh; head, jaw, arms, legs are separate meshes to animate.
/* global BABYLON */
import { Kit } from './materials.js';
const B = BABYLON;
const PI = Math.PI;

const MOUTH = '#5a1a28';
const TONGUE = '#ff7a8f';

// Each teen's look.
//  outer: hoodie | flannel | varsity | vest | sweater | denim | track | longsleeve | patchwork | offshoulder
//  legs:  jeans | ripped | baggy | cargo | joggers | leggings | wide | skirt
//  shoes: hitop | chunky | boots | platform | runner | canvas
const LOOKS = {
  kai:   { skin: '#f2c9a8', axo: '#ffa98a', hair: '#1fb3a6', hair2: '#0d7f80', style: 'shaggy', iris: '#ffb347',
           outer: 'flannel', top: '#c4612a', top2: '#4a2a18', inner: '#c9c9cc', legs: 'ripped', pants: '#9fb6cf', shoes: 'hitop', shoe: '#1d1d22', acc: 'capGoggles' , mood: 'grin' },
  rook:  { skin: '#7a4a2e', axo: '#ff9fb0', hair: '#2a1a12', hair2: '#4a2e1e', style: 'curly', iris: '#d9a35a',
           outer: 'vest', top: '#4d5338', top2: '#2e3322', inner: '#ece4cf', sleeve2: '#202024', legs: 'cargo', pants: '#1f1f24', shoes: 'chunky', shoe: '#2b2b30', build: 1.06 , mood: 'frown' },
  nova:  { skin: '#ffe0cc', axo: '#ffa8a0', hair: '#ffe08a', hair2: '#ff8fc0', style: 'longwavy', iris: '#2fd0c8',
           outer: 'varsity', top: '#1f2440', top2: '#f4f1ea', inner: '#ffffff', legs: 'skirt', pants: '#1f2440', socks: '#ffffff', shoes: 'platform', shoe: '#ff9fb8', female: true , mood: 'smirk' },
  juno:  { skin: '#f6d8c6', axo: '#ffaed0', hair: '#b79cf0', hair2: '#8f74d8', style: 'bob', iris: '#9b8cff',
           outer: 'patchwork', top: '#3a7bd5', inner: '#1b1b22', legs: 'baggy', pants: '#6f8fb8', shoes: 'chunky', shoe: '#c9b8ff', sleepy: true , mood: 'smirk' },
  zuri:  { skin: '#5a3424', axo: '#ff8f9a', hair: '#1d1416', hair2: '#e05a8a', style: 'braids', iris: '#c0602a',
           outer: 'offshoulder', top: '#f07a6a', legs: 'cargo', pants: '#6b6844', shoes: 'boots', shoe: '#6a2230', female: true , mood: 'smirk' },
  dex:   { skin: '#f3d3bd', axo: '#ff9fa8', hair: '#16161c', hair2: '#2b2b38', style: 'messy', iris: '#8a5a3a',
           outer: 'denim', top: '#4f7fb0', inner: '#151518', legs: 'jeans', pants: '#22252e', shoes: 'canvas', shoe: '#1b1b20', acc: 'glasses' , mood: 'grin' },
  sage:  { skin: '#f7ebe6', axo: '#ffb0a0', hair: '#f2f2f6', hair2: '#c9cad6', style: 'fluffy', iris: '#a7a2b8',
           outer: 'hoodie', top: '#c9c3b8', legs: 'joggers', pants: '#26262c', shoes: 'runner', shoe: '#f2f2f2', acc: 'headphones' , mood: 'smirk' },
  atlas: { skin: '#f5d5c8', axo: '#ffaec8', hair: '#ff9ec7', hair2: '#e070a0', style: 'swoop', iris: '#4fb0e8',
           outer: 'longsleeve', top: '#6b4a8a', legs: 'wide', pants: '#c2ab88', shoes: 'canvas', shoe: '#e8dcc6', build: 1.12 , mood: 'grin' },
  luna:  { skin: '#9fd4b0', axo: '#ff8a66', hair: '#ff7a4a', hair2: '#e0502a', style: 'highpony', iris: '#ffd23f',
           outer: 'track', top: '#ff7a6a', top2: '#1b1b22', legs: 'leggings', pants: '#1b1b22', shoes: 'runner', shoe: '#ff7a6a', female: true , mood: 'frown' },
  finn:  { skin: '#f6cfae', axo: '#ffb0a0', hair: '#f0cf6a', hair2: '#c99a3a', style: 'shaggy', iris: '#3aa0e8', mood: 'smirk',
           outer: 'hoodie', top: '#2fa8a0', legs: 'jeans', pants: '#c9b28a', shoes: 'canvas', shoe: '#f4f2ea' },
  cole:  { skin: '#f3c9a6', axo: '#ffb0a0', hair: '#6b4424', hair2: '#4a2e18', style: 'crop', iris: '#5a8a3a', mood: 'grin',
           outer: 'varsity', top: '#c0282e', top2: '#f4f1ea', inner: '#ffffff', legs: 'jeans', pants: '#2b3a55', shoes: 'hitop', shoe: '#f4f4f4', acc: 'capBack' },
  jax:   { skin: '#b9825a', axo: '#ffb0a0', hair: '#17120f', hair2: '#2a201a', style: 'crop', iris: '#6a4a2a', mood: 'frown',
           outer: 'denim', top: '#3d4a2e', inner: '#e8e2d6', legs: 'joggers', pants: '#1f1f24', shoes: 'chunky', shoe: '#e8e8ea', build: 1.05 },
  mika:  { skin: '#ffd9e0', axo: '#ff9cc0', hair: '#ff8fbf', hair2: '#e86aa2', style: 'bobbangs', iris: '#7a4a6a',
           outer: 'sweater', top: '#ff9cc0', inner: '#ffffff', legs: 'skirt', pants: '#b9b2d8', socks: null, spots: true, shoes: 'boots', shoe: '#1b1b20', female: true , mood: 'grin' },
};

// Main color per character (Locker swatches & swim-form accent).
// Swatch color per character in the Locker (matches each model's outfit).
export const CHAR_COLORS = { kai: '#20bebe', rook: '#2d3a5a', nova: '#ffd23f', juno: '#2878e6', zuri: '#8a5cff', dex: '#f0c070', sage: '#e8443c', atlas: '#ff6a3c', luna: '#4f8ef0', mika: '#2a2a36', finn: '#3fae6a', cole: '#4f7fe0', jax: '#7f86a8' };

// Body layout (world units inside the character).
// Bodies are built at full size, then squashed to an 11-13-year-old build (BODY_S);
// the head is built at "chibi" size and scaled down by HEAD_S.
// Art styles (proportions + face). 'anime' is the current look; the others are
// human cartoon options. headS = head scale, body = body squash, limb = limb thickness.
const STYLES = {
  anime:  { headS: 0.7,  body: [0.9, 0.78, 0.9],   limb: 1,    face: 'anime',  shape: [0.9, 1, 0.92] },
  kid:    { headS: 0.6,  body: [0.92, 0.86, 0.92], limb: 1.05, face: 'kid',    shape: [0.88, 1, 0.9] },
  toy:    { headS: 0.76, body: [0.92, 0.72, 0.92], limb: 1.15, face: 'toy',    shape: [0.96, 0.94, 0.94] },
  noodle: { headS: 0.66, body: [0.82, 0.86, 0.82], limb: 0.72, face: 'noodle', shape: [0.86, 1.08, 0.88] },
  sporty: { headS: 0.5,  body: [0.96, 0.92, 0.96], limb: 1.12, face: 'sporty', shape: [0.84, 1.05, 0.9] },
  // Classic adventure-game look: big round head, short chunky body, huge expressive eyes, mitten hands.
  adventure: { headS: 0.72, body: [0.96, 0.78, 0.96], limb: 1.16, face: 'adventure', shape: [0.93, 1.0, 0.94], hand: 1.3, stance: 0.09 },
};
export const STYLE_NAMES = Object.keys(STYLES);
export let DEFAULT_STYLE = 'adventure';  // chosen look: classic adventure-game cartoon kids
let CUR = STYLES.anime;
let BODY_S = CUR.body, HEAD_S = CUR.headS;
const headPos = () => [0, 5.27 * BODY_S[1] + 0.74 * HEAD_S, 0.04];
const SH_Y = 4.72, SH_X = 0.72;                     // shoulders
const HIP_Y = 3.1, HIP_X = 0.27;                    // hips
const HAND = [0.78, 3.8, 0.9];                      // where the gear is held

function shade(hex, amt) {
  const c = B.Color3.FromHexString(hex);
  const f = v => Math.max(0, Math.min(1, amt < 0 ? v * (1 + amt) : v + (1 - v) * amt));
  return new B.Color3(f(c.r), f(c.g), f(c.b)).toHexString();
}
function mix(a, b, t) {
  const x = B.Color3.FromHexString(a), y = B.Color3.FromHexString(b);
  return B.Color3.Lerp(x, y, t).toHexString();
}

// While a character is being built, the animated parts go into their own meshes.
let RIG = null;

/** Point mesh m's local +Y from a to b, centered between them. */
function orient(m, a, b) {
  const A = new B.Vector3(...a), Bv = new B.Vector3(...b);
  const mid = A.add(Bv).scale(0.5); m.position.copyFrom(mid);
  const dir = Bv.subtract(A).normalize(), up = new B.Vector3(0, 1, 0), axis = B.Vector3.Cross(up, dir);
  if (axis.length() > 1e-4) m.rotationQuaternion = B.Quaternion.RotationAxis(axis.normalize(), Math.acos(Math.max(-1, Math.min(1, B.Vector3.Dot(up, dir)))));
  else if (dir.y < 0) m.rotationQuaternion = B.Quaternion.RotationAxis(new B.Vector3(1, 0, 0), PI);
  return B.Vector3.Distance(A, Bv);
}
/** A tube from a to b (optionally tapering, optionally capped with a ball). */
function limb(k, color, from, to, thick, cap, thick2 = thick) {
  const len = B.Vector3.Distance(new B.Vector3(...from), new B.Vector3(...to));
  const m = k.cyl(color, thick2, thick, len, null, null, 14);
  orient(m, from, to);
  if (cap) k.sphere(cap, thick2 * 1.3, to, null, 8);
  return m;
}
/** A hair lock: a cone, wide at `from`, pointed at `to`. */
function spike(k, color, from, to, w) {
  const len = B.Vector3.Distance(new B.Vector3(...from), new B.Vector3(...to));
  const m = k.cyl(color, 0, w, len, null, null, 7);
  orient(m, from, to);
  return m;
}
const rnd = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------------------------------------------------------------- head (built at chibi size around the origin, then scaled)

function eye(k, x, y, z, L, side) {
  (k.eyes ||= []).push({ x, y, z, d: 0.62 });
  k.sphere('#ffffff', 0.78, [x, y, z], [0.82, 1.08, 0.35], 14);                          // white
  k.sphere(L.iris, 0.64, [x + side * 0.03, y - 0.05, z + 0.08], [0.78, 1.05, 0.3], 14);  // big iris
  k.sphere(shade(L.iris, 0.4), 0.38, [x + side * 0.03, y - 0.17, z + 0.1], [0.8, 0.7, 0.3], 10);   // lighter lower iris
  k.sphere(shade(L.iris, -0.65), 0.3, [x + side * 0.03, y - 0.03, z + 0.13], [0.85, 1.05, 0.3], 10);
  k.sphere('#ffffff', 0.2, [x - 0.1, y + 0.14, z + 0.17], null, 6);                      // anime highlights
  k.sphere('#ffffff', 0.08, [x + 0.1, y - 0.18, z + 0.17], null, 4);
  k.box('#1a1420', 0.68, 0.09, 0.07, [x + side * 0.03, y + 0.43, z + 0.04], [0, 0, side * 0.16]);   // lash line
  k.box('#1a1420', L.female ? 0.22 : 0.12, 0.06, 0.05, [x + side * 0.38, y + 0.37, z + 0.02], [0, 0, side * 0.65]);
  if (L.female) k.box('#1a1420', 0.16, 0.05, 0.05, [x + side * 0.4, y + 0.24, z + 0.02], [0, 0, side * 0.35]);
  if (L.sleepy) {
    const lid = B.MeshBuilder.CreateSphere('lid', { diameter: 0.82, segments: 10, slice: 0.5 }, k.scene);
    lid.position.set(x, y + 0.02, z + 0.02); lid.scaling.set(0.84, 1.1, 0.42); lid.rotation.x = -0.25;
    k._place(lid, L.skin);
  }
}

/** Feathery axolotl gill-frills: three fronds per side, team-colored tips. */
function gills(k, axo, team, scale, at) {
  const [cx, cy, cz] = at, base = shade(axo, -0.12), tipC = mix(axo, team, 0.6);
  const fronds = [[0.95, 1.3], [0.38, 1.5], [-0.2, 1.2]];
  for (const s of [-1, 1]) fronds.forEach(([ang, len], i) => {
    const b = [cx + s * 0.9 * scale, cy + (0.32 - i * 0.3) * scale, cz - i * 0.06 * scale];
    const dir = new B.Vector3(s * Math.cos(ang), Math.sin(ang), -0.3).normalize();
    const e = [b[0] + dir.x * len * scale, b[1] + dir.y * len * scale, b[2] + dir.z * len * scale];
    limb(k, base, b, e, 0.16 * scale, null, 0.07 * scale);
    const phi = Math.atan2(dir.y, dir.x);
    for (let j = 1; j <= 6; j++) {
      const t = j / 6.6, p = [b[0] + (e[0] - b[0]) * t, b[1] + (e[1] - b[1]) * t, b[2] + (e[2] - b[2]) * t];
      const lb = (0.5 - t * 0.22) * scale, col = t > 0.62 ? tipC : (j % 2 ? axo : shade(axo, 0.15));
      for (const off of [-1.0, 1.0]) {
        const psi = phi + off;
        k.sphere(col, lb, [p[0] + Math.cos(psi) * lb * 0.42, p[1] + Math.sin(psi) * lb * 0.42, p[2]], [0.3, 1, 0.3], 5, [0, 0, psi - PI / 2]);
      }
    }
    k.sphere(tipC, 0.24 * scale, e, [1, 1.4, 1], 6, [0, 0, phi - PI / 2]);
  });
}

function bangs(k, c, d, n, { tipY = 0.5, spread = 1.5, sweep = 0.25, w = 0.55, z = 1.0 } = {}) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), x = -spread / 2 + t * spread;
    const yTop = 1.0 - Math.abs(x) * 0.25;
    spike(k, i % 2 ? d : c, [x * 0.85, yTop, 0.45], [x + sweep, tipY - Math.abs(x) * 0.12, z - Math.abs(x) * 0.25], w);
  }
}
/** Spikes radiating out of the crown and back of the head (messy anime hair). */
function crown(k, c, d, R, { n = 14, len = 0.55, w = 0.62, lift = 0.15, minY = -0.2 } = {}) {
  for (let i = 0; i < n; i++) {
    const az = R() * PI * 2, el = minY + R() * (1.35 - minY);
    const dir = new B.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    if (dir.z > 0.35 && dir.y < 0.75) dir.z = -dir.z;            // keep the face clear
    const b = dir.scale(0.85), tip = dir.scale(1.12 + len * (0.7 + R() * 0.6)).add(new B.Vector3(0, lift, 0));
    spike(k, i % 3 ? c : d, [b.x, b.y + 0.1, b.z - 0.08], [tip.x, tip.y + 0.1, tip.z - 0.08], w);
  }
}
function capOf(k, c, slice = 0.56, tilt = -0.55, size = 2.42) {
  const cap = B.MeshBuilder.CreateSphere('hcap', { diameter: size, segments: 12, slice }, k.scene);
  cap.position.set(0, 0.1, -0.1); cap.rotation.x = tilt; cap.scaling.set(0.94, 1, 1);
  k._place(cap, c);
  const fr = B.MeshBuilder.CreateSphere('hfr', { diameter: 2.36, segments: 12, slice: 0.24 }, k.scene);   // covers the forehead
  fr.position.set(0, 0, 0.02); fr.scaling.set(0.93, 1, 1);
  k._place(fr, c);
}
/** A smooth tapered strand of hair through the given points. */
function strand(k, pts, d0, d1, c0, c1 = c0) {
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = d0 + (d1 - d0) * (i / n), b = d0 + (d1 - d0) * ((i + 1) / n);
    limb(k, mix(c0, c1, i / n), pts[i], pts[i + 1], a, null, b);
    k.sphere(mix(c0, c1, (i + 1) / n), b, pts[i + 1], null, 8);
  }
}
function sideLocks(k, c, len = 0.95) {
  for (const s of [-1, 1]) spike(k, c, [s * 0.92, 0.55, 0.35], [s * 1.0, 0.55 - len, 0.55], 0.45);
}

export function hair(k, L, R) {
  const c = L.hair, d = L.hair2 || shade(c, -0.2);
  switch (L.style) {
    case 'shaggy':     // teal messy (Kai)
      capOf(k, c); crown(k, c, d, R, { n: 16, len: 0.55 });
      bangs(k, c, d, 5, { tipY: 0.42, sweep: 0.2 }); sideLocks(k, c);
      for (let i = 0; i < 4; i++) spike(k, d, [-0.45 + i * 0.3, -0.2, -0.85], [-0.55 + i * 0.36, -1.15, -0.95], 0.5);   // nape
      break;
    case 'messy':      // black messy (Dex)
      capOf(k, c); crown(k, c, d, R, { n: 20, len: 0.6, w: 0.66 });
      bangs(k, c, d, 6, { tipY: 0.32, sweep: -0.15, spread: 1.6 }); sideLocks(k, c, 1.05);
      break;
    case 'fluffy':     // soft white (Sage)
      capOf(k, c, 0.6); crown(k, c, d, R, { n: 18, len: 0.4, w: 0.75, lift: 0.05 });
      bangs(k, c, d, 7, { tipY: 0.3, sweep: 0.3, spread: 1.7, w: 0.6 }); sideLocks(k, c, 1.0);
      break;
    case 'crop':       // short textured crop with a quiff (Cole, Jax)
      capOf(k, d, 0.6, -0.4, 2.36);
      for (let i = 0; i < 7; i++) { const x = -0.6 + i * 0.2; spike(k, i % 2 ? c : d, [x, 0.95, 0.35], [x * 1.1 + 0.1, 1.42 - Math.abs(x) * 0.25, 0.75], 0.5); }
      for (let i = 0; i < 9; i++) { const az = R() * PI * 2, x = Math.sin(az) * 0.5, z = Math.cos(az) * 0.5 - 0.2; spike(k, c, [x, 1.0, z], [x * 1.3, 1.32, z * 1.3], 0.5); }
      break;
    case 'curly':      // tight dark curls (Rook)
      capOf(k, c, 0.6, -0.4);
      for (let i = 0; i < 34; i++) {
        const az = R() * PI * 2, el = 0.15 + R() * 1.35;
        let x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
        if (z > 0.45 && y < 0.7) z = -z;
        const r = 1.05 + R() * 0.15;
        k.sphere(i % 3 ? c : d, 0.5 + R() * 0.15, [x * r, y * r + 0.22, z * r - 0.05], null, 6);
      }
      for (let i = 0; i < 6; i++) k.sphere(d, 0.42, [-0.65 + i * 0.26, 0.92 + Math.sin(i) * 0.04, 0.58], null, 6);   // hairline
      break;
    case 'longwavy': { // long blond-to-pink waves (Nova)
      capOf(k, c);
      spike(k, c, [-0.7, 1.0, 0.4], [0.75, 0.45, 1.0], 0.85); spike(k, d, [-0.2, 1.05, 0.45], [0.95, 0.15, 0.8], 0.6);   // side-swept bangs
      spike(k, c, [0.6, 0.9, 0.4], [1.0, 0.0, 0.7], 0.5);
      for (let i = 0; i < 5; i++) {                                                    // back: smooth wavy sheet of strands
        const x = -0.9 + i * 0.45, w = Math.sin(i * 1.7) * 0.12;
        strand(k, [[x * 0.9, 0.6, -0.75], [x + w, -0.4, -0.95], [x * 1.08 - w, -1.5, -1.05], [x * 1.12 + w, -2.6, -1.0], [x * 1.1, -3.4, -0.9]], 0.75, 0.42, c, d);
      }
      for (const s of [-1, 1]) strand(k, [[s * 0.92, 0.35, 0.3], [s * 1.0, -0.6, 0.45], [s * 1.08 + 0.08, -1.6, 0.75], [s * 1.12 - 0.06, -2.6, 0.95], [s * 1.1, -3.2, 0.95]], 0.55, 0.3, c, d);
      break;
    }
    case 'bob':        // lilac bob (Juno)
    case 'bobbangs': { // pink bob with straight bangs (Mika)
      capOf(k, c, 0.6);
      k.sphere(c, 2.3, [0, -0.1, -0.45], [1.02, 0.92, 0.72], 12);                       // back of the bob
      for (const s of [-1, 1]) {
        k.sphere(c, 1.5, [s * 0.88, -0.25, 0.05], [0.42, 0.95, 0.85], 10);              // sides to the chin
        k.sphere(d, 0.55, [s * 0.82, -0.85, 0.42], [0.8, 0.6, 0.8], 7);                 // tips curling in
      }
      if (L.style === 'bobbangs') {
        for (let i = 0; i < 7; i++) { const x = -0.78 + i * 0.26; k.box(i % 2 ? d : c, 0.3, 0.55, 0.3, [x, 0.66, 0.92 - Math.abs(x) * 0.3], [0.25, 0, 0]); }
      } else bangs(k, c, d, 5, { tipY: 0.4, sweep: 0.1, spread: 1.4, w: 0.6 });
      break;
    }
    case 'braids': {   // long box braids (Zuri)
      capOf(k, c, 0.62, -0.45);
      k.box(shade(c, 0.25), 0.05, 0.02, 0.9, [0.2, 1.12, 0.1], [0.15, 0, 0]);           // part line
      for (let i = 0; i < 18; i++) {
        const az = PI * 0.25 + (i / 17) * PI * 1.5, sx = Math.sin(az), sz = Math.cos(az);
        const front = sz > 0.1;
        const a = [sx * 0.95, 0.45, sz * 0.85 - 0.1];
        const b = [sx * 1.15, -1.2, front ? 0.45 : sz * 1.0 - 0.45];
        const e = [sx * 1.2, front ? -3.0 : -3.6, front ? 0.85 : sz * 0.9 - 0.85];
        const col = i % 5 === 2 ? d : c;
        limb(k, col, a, b, 0.2); limb(k, col, b, e, 0.2, null, 0.16);
        k.sphere('#e8c25a', 0.22, e, [1, 1.4, 1], 5);                                    // gold cuffs
      }
      break;
    }
    case 'swoop':      // pink undercut with a big swoop (Atlas)
      capOf(k, shade(c, -0.25), 0.62, -0.35, 2.36);
      for (let i = 0; i < 8; i++) {
        const z = 0.7 - i * 0.24, x = -0.55 + Math.sin(i) * 0.15;
        spike(k, i % 2 ? c : d, [x, 0.95, z], [x + 1.1, 1.55 - i * 0.04, z + 0.25], 0.8);
      }
      spike(k, c, [-0.4, 1.0, 0.6], [0.85, 0.75, 1.05], 0.7);
      break;
    case 'highpony': { // orange high ponytail (Luna)
      capOf(k, c);
      spike(k, c, [-0.8, 1.0, 0.4], [0.5, 0.45, 1.0], 0.8); spike(k, d, [0.1, 1.05, 0.5], [0.9, 0.35, 0.85], 0.55);
      sideLocks(k, c, 1.2);
      k.torus('#1b1b22', 0.55, 0.16, [0, 1.12, -0.7], [0.9, 0, 0], 12);                 // scrunchie
      const pts = [[0, 1.2, -0.8], [0, 1.6, -1.2], [0.05, 1.2, -1.65], [0.1, 0.2, -1.85], [0.05, -1.0, -1.8], [-0.05, -2.2, -1.6], [0, -3.2, -1.35]];
      for (let i = 0; i < pts.length - 1; i++) limb(k, mix(c, d, i / 6), pts[i], pts[i + 1], 0.95 - i * 0.1, null, 0.85 - i * 0.1);
      for (let i = 1; i < pts.length; i++) k.sphere(mix(c, d, i / 6), 0.95 - i * 0.1, pts[i], null, 7);
      break;
    }
  }
}

/** Hats from the Splat Shop (head space; the head is about 1.1 units in radius). */
export function shopHat(k, hat, team) {
  const dome = (color, y, sx, sy, sz, tilt = -0.12, slice = 0.5) => {
    const m = B.MeshBuilder.CreateSphere('hat', { diameter: 2.5, segments: 12, slice }, k.scene);
    m.position.set(0, y, -0.05); m.scaling.set(sx, sy, sz); m.rotation.x = tilt;
    k._place(m, color);
  };
  switch (hat) {
    case 'cap':
      dome(team, 0.45, 0.98, 0.78, 1.0);
      k.box(shade(team, -0.2), 1.5, 0.1, 1.0, [0, 0.5, 1.12], [-0.12, 0, 0]);
      k.sphere(shade(team, -0.2), 0.2, [0, 1.42, -0.15], null, 6);
      break;
    case 'beanie':
      dome('#2b2b38', 0.42, 0.98, 0.95, 1.0, -0.08);
      k.torus(team, 2.42, 0.32, [0, 0.5, -0.05], [-0.08, 0, 0], 22);
      k.sphere(team, 0.6, [0, 1.75, -0.15], null, 8);
      break;
    case 'bucket':
      k.cyl('#e8dcc6', 1.7, 2.2, 0.9, [0, 1.15, -0.05], [-0.08, 0, 0], 20);
      k.cyl('#e8dcc6', 3.0, 3.0, 0.08, [0, 0.72, -0.05], [-0.08, 0, 0], 24);
      k.cyl(team, 2.22, 2.22, 0.2, [0, 0.85, -0.05], [-0.08, 0, 0], 20);
      break;
    case 'headphones':
      k.torus('#1b1b24', 2.5, 0.16, [0, 0.1, 0], [0, 0, PI / 2], 24);
      for (const s of [-1, 1]) { k.cyl('#1b1b24', 0.85, 0.85, 0.4, [s * 1.2, -0.05, 0], [0, 0, PI / 2], 16); k.cyl(team, 0.6, 0.6, 0.42, [s * 1.21, -0.05, 0], [0, 0, PI / 2], 16); }
      break;
    case 'goggles':
      k.torus('#1b1b20', 2.38, 0.12, [0, 0.62, -0.05], [-0.12, 0, 0], 22);
      for (const s of [-1, 1]) { k.cyl('#c0c8d0', 0.66, 0.66, 0.3, [s * 0.4, 0.9, 0.92], [PI / 2 - 0.35, 0, 0], 14); k.cyl(team, 0.5, 0.5, 0.32, [s * 0.4, 0.9, 0.93], [PI / 2 - 0.35, 0, 0], 14); }
      break;
    case 'visor':
      k.torus('#ffffff', 2.3, 0.16, [0, 0.62, -0.05], [-0.12, 0, 0], 22);
      k.box(team, 1.4, 0.08, 0.9, [0, 0.62, 1.05], [-0.1, 0, 0]);
      break;
    case 'horns':
      for (const s of [-1, 1]) k.cyl('#e0202f', 0, 0.6, 1.15, [s * 0.62, 1.25, 0.15], [0.15, 0, s * -0.45], 10);
      break;
    case 'crown':
      k.cyl('#f2c230', 1.9, 1.9, 0.5, [0, 1.25, -0.05], null, 20);
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.cyl('#f2c230', 0, 0.36, 0.5, [Math.sin(a) * 0.82, 1.7, Math.cos(a) * 0.82 - 0.05], null, 8); k.sphere(['#e0313f', '#2e6bff', '#2fe08a'][i % 3], 0.2, [Math.sin(a) * 0.95, 1.25, Math.cos(a) * 0.95 - 0.05], null, 6); }
      break;
  }
}

function headAccessory(k, L) {
  if (L.acc === 'capBack') {      // baseball cap worn backwards
    const cap = B.MeshBuilder.CreateSphere('cap', { diameter: 2.5, segments: 12, slice: 0.5 }, k.scene);
    cap.position.set(0, 0.42, -0.08); cap.scaling.set(0.98, 0.78, 1.0); cap.rotation.x = 0.1;
    k._place(cap, '#c0282e');
    k.box('#c0282e', 1.4, 0.1, 0.9, [0, 0.35, -1.25], [0.25, 0, 0]);
    k.box('#ffffff', 0.5, 0.12, 0.1, [0, 0.62, 1.18]);
    k.sphere('#ffffff', 0.2, [0, 1.42, -0.1], null, 6);
  }
  if (L.acc === 'capGoggles') {
    const cap = B.MeshBuilder.CreateSphere('cap', { diameter: 2.5, segments: 12, slice: 0.5 }, k.scene);
    cap.position.set(0, 0.42, -0.05); cap.scaling.set(0.98, 0.78, 1.0); cap.rotation.x = -0.12;
    k._place(cap, '#22252e');
    k.box('#22252e', 1.5, 0.1, 1.0, [0, 0.46, 1.12], [-0.12, 0, 0]);                        // brim
    k.torus('#1b1b20', 2.42, 0.12, [0, 0.62, -0.05], [-0.12, 0, 0], 20);                   // goggle strap
    for (const s of [-1, 1]) {
      k.cyl('#c0c8d0', 0.62, 0.62, 0.28, [s * 0.38, 0.95, 0.9], [PI / 2 - 0.35, 0, 0], 14);
      k.cyl('#ff5ca8', 0.48, 0.48, 0.3, [s * 0.38, 0.95, 0.91], [PI / 2 - 0.35, 0, 0], 14);  // tinted lenses
      k.sphere('#ffffff', 0.12, [s * 0.38 - 0.1, 1.05, 1.06], null, 5);
    }
  }
  if (L.acc === 'glasses') {
    for (const s of [-1, 1]) {
      const r = k.torus('#151518', 0.82, 0.07, [s * 0.43, -0.04, 1.02], [PI / 2, 0, 0], 16);
      r.scaling.set(1, 1, 0.82);
      k.box('#151518', 0.06, 0.06, 1.0, [s * 0.86, 0.05, 0.5]);                       // arms
    }
    k.box('#151518', 0.16, 0.05, 0.05, [0, 0.02, 1.05]);
  }
}


// ---------------------------------------------------------------- faces per art style (head space)
function face(kh, L, kind, axo) {
  const sk = L.skin, dk = shade(sk, -0.1);
  const brow = L.style === 'fluffy' ? '#b8b8c6' : shade(L.hair2 || L.hair, -0.35);
  const ears = (x, y, sz = 1) => { if (axo) return; for (const s of [-1, 1]) { kh.sphere(sk, 0.5 * sz, [s * x, y, -0.02], [0.42, 0.8, 0.6], 8); kh.sphere(dk, 0.26 * sz, [s * (x + 0.04), y, 0.02], [0.3, 0.6, 0.4], 6); } };
  const rec = (x, y, z) => (kh.eyes ||= []).push({ x, y, z, d: 0.5 });
  if (kind === 'anime') {
    kh.sphere(sk, 1.0, [0, -0.72, 0.42], [1.0, 0.75, 0.85], 12);
    eye(kh, -0.42, -0.04, 0.84, L, -1); eye(kh, 0.42, -0.04, 0.84, L, 1);
    for (const s of [-1, 1]) kh.disc('#ff9fb6', 0.17, [s * 0.68, -0.42, 0.86], [0, PI + s * 0.55, 0], 12);
    for (const s of [-1, 1]) kh.box(brow, 0.36, 0.07, 0.06, [s * 0.42, 0.58, 0.93], [0, 0, s * -0.1]);
    kh.sphere(shade(sk, -0.12), 0.11, [0, -0.25, 1.04], null, 6);
    return { y: -0.56, z: 0.95, w: 0.18 };
  }
  if (kind === 'kid') {             // animated-movie kid: soft cheeks, real nose & ears, smaller eyes
    kh.sphere(sk, 1.7, [0, -0.45, 0.22], [1.0, 0.78, 0.92], 12);              // cheeks / jaw
    for (const s of [-1, 1]) {
      const x = s * 0.36, y = 0.06, z = 0.88; rec(x, y, z);
      kh.sphere('#ffffff', 0.5, [x, y, z], [0.82, 1, 0.4], 12);
      kh.sphere(L.iris, 0.34, [x + s * 0.01, y - 0.02, z + 0.07], [0.85, 0.95, 0.35], 10);
      kh.sphere('#141018', 0.17, [x + s * 0.01, y - 0.02, z + 0.11], [0.9, 1, 0.35], 8);
      kh.sphere('#ffffff', 0.08, [x - 0.06, y + 0.07, z + 0.13], null, 5);
      const lid = B.MeshBuilder.CreateSphere('lid', { diameter: 0.54, segments: 10, slice: 0.4 }, kh.scene);   // upper eyelid
      lid.position.set(x, y + 0.02, z + 0.01); lid.scaling.set(0.84, 1.02, 0.44); lid.rotation.x = -0.35;
      kh._place(lid, dk);
      kh.box(brow, 0.36, 0.1, 0.07, [x, 0.46, 0.94], [0, 0, s * -0.08]);
    }
    kh.sphere(shade(sk, -0.05), 0.34, [0, -0.2, 1.02], [0.85, 0.8, 0.9], 10);   // nose
    for (const s of [-1, 1]) kh.disc('#f39a9a', 0.13, [s * 0.6, -0.36, 0.88], [0, PI + s * 0.6, 0], 12);
    ears(0.95, -0.05);
    return { y: -0.58, z: 0.98, w: 0.22 };
  }
  if (kind === 'toy') {             // vinyl collectible: bead eyes, tiny features, big blush
    for (const s of [-1, 1]) {
      const x = s * 0.4, y = -0.05, z = 0.95; rec(x, y, z);
      kh.sphere('#141018', 0.4, [x, y, z], [0.72, 1, 0.4], 10);
      kh.sphere('#ffffff', 0.12, [x - 0.06, y + 0.09, z + 0.07], null, 5);
      kh.box(brow, 0.24, 0.07, 0.06, [x, 0.36, 0.98], [0, 0, s * -0.1]);
      kh.disc('#ff8fa8', 0.2, [s * 0.66, -0.36, 0.86], [0, PI + s * 0.6, 0], 14);
    }
    kh.sphere(shade(sk, -0.08), 0.14, [0, -0.2, 1.06], null, 6);
    ears(1.0, -0.08, 0.8);
    return { y: -0.48, z: 1.0, w: 0.11 };
  }
  if (kind === 'noodle') {          // rubber-hose TV cartoon: big round eyes, dot pupils, long nose
    for (const s of [-1, 1]) {
      const x = s * 0.31, y = 0.12, z = 0.86; rec(x, y, z);
      kh.sphere('#ffffff', 0.72, [x, y, z], [1, 1.12, 0.42], 14);
      kh.sphere('#141018', 0.17, [x + 0.07, y - 0.04, z + 0.15], null, 8);
      kh.box('#141018', 0.4, 0.07, 0.06, [x, 0.6, 0.92], [0, 0, s * -0.18]);
    }
    kh.sphere(shade(sk, -0.06), 0.36, [0, -0.2, 1.05], [0.7, 0.7, 1.25], 10);
    ears(0.92, 0.0, 0.9);
    return { y: -0.6, z: 0.95, w: 0.3 };
  }
  if (kind === 'adventure') {      // classic adventure-game kid: big oval eyes, button nose, smile
    for (const s of [-1, 1]) kh.sphere(sk, 0.6, [s * 0.46, -0.5, 0.5], [1, 0.8, 0.7], 12);      // light cheeks
    kh.sphere(sk, 0.9, [0, -0.78, 0.4], [0.95, 0.7, 0.85], 12);                          // chin: older, less round
    for (const s of [-1, 1]) {
      const x = s * 0.34, y = 0.06, z = 0.88; rec(x, y, z);
      kh.sphere('#1a1420', 0.8, [x, y, z - 0.03], [0.66, 0.98, 0.4], 16);                // eye outline
      kh.sphere('#ffffff', 0.74, [x, y, z], [0.64, 0.94, 0.42], 16);                     // white
      kh.sphere(L.iris, 0.6, [x + s * 0.03, y - 0.04, z + 0.09], [0.6, 0.94, 0.36], 14);  // big colored iris
      kh.sphere(shade(L.iris, 0.4), 0.38, [x + s * 0.03, y - 0.19, z + 0.11], [0.66, 0.55, 0.3], 10);
      kh.sphere('#141018', 0.36, [x + s * 0.03, y - 0.02, z + 0.14], [0.6, 1, 0.3], 12);   // pupil
      kh.sphere('#ffffff', 0.17, [x - 0.05, y + 0.15, z + 0.18], [0.8, 1.15, 0.4], 8);   // shine
      kh.sphere('#ffffff', 0.07, [x + 0.07, y - 0.18, z + 0.18], null, 5);
      const lid = B.MeshBuilder.CreateSphere('lid', { diameter: 0.86, segments: 7, slice: 0.36 }, kh.scene);   // half-lidded: cool, confident
      lid.position.set(x, y + 0.04, z + 0.02); lid.scaling.set(0.64, 1.06, 0.46); lid.rotation.set(-0.2, 0, s * 0.32);
      kh._place(lid, shade(sk, -0.06));
      kh.box('#1a1420', 0.5, 0.07, 0.05, [x + s * 0.02, y + 0.26, z + 0.1], [0, 0, s * 0.32]);   // lid line
      kh.box(brow, 0.36, 0.12, 0.08, [x + s * 0.04, 0.52, 0.94], [0, 0, s * 0.3]);        // brows angled in: attitude
      if (L.female) kh.box('#1a1420', 0.14, 0.05, 0.04, [x + s * 0.25, y + 0.3, z + 0.02], [0, 0, s * 0.7]);   // lash
      if (L.female) kh.disc('#ff9a9a', 0.1, [s * 0.64, -0.38, 0.84], [0, PI + s * 0.64, 0], 12);   // light blush
    }
    kh.sphere(shade(sk, -0.04), 0.3, [0, -0.25, 1.03], [1, 0.82, 0.85], 12);             // button nose
    const mood = L.mood || 'smirk';
    if (mood === 'grin') {           // toothy grin with one fang
      const grin = B.MeshBuilder.CreateSphere('grin', { diameter: 0.6, segments: 7, slice: 0.5 }, kh.scene);
      grin.position.set(0.02, -0.5, 0.92); grin.scaling.set(1.05, 0.6, 0.4); grin.rotation.set(0, 0, PI + 0.08);
      kh._place(grin, '#3a1020');
      kh.box('#ffffff', 0.5, 0.08, 0.06, [0.02, -0.5, 1.0], [0, 0, 0.08]);
      kh.cyl('#ffffff', 0.08, 0, 0.12, [0.16, -0.57, 1.0], [0, 0, 0], 6);                  // fang
      kh.sphere('#ff6f86', 0.26, [0.02, -0.62, 0.98], [1.1, 0.45, 0.4], 8);
    } else if (mood === 'smirk') {   // lopsided smirk
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, xx = -0.16 + t * 0.36, yy = -0.54 + Math.pow(t, 2.2) * 0.12 - Math.sin(t * PI) * 0.03;
        kh.sphere('#3a1020', 0.085, [xx, yy, 1.0 - Math.abs(xx) * 0.25], null, 6);
      }
      kh.cyl('#ffffff', 0.07, 0, 0.1, [0.14, -0.53, 1.0], null, 6);                       // fang peeking out
    } else {                         // determined frown
      kh.box('#3a1020', 0.3, 0.06, 0.05, [0, -0.55, 1.0]);
      for (const s of [-1, 1]) kh.box('#3a1020', 0.08, 0.05, 0.05, [s * 0.17, -0.57, 0.99], [0, 0, s * 0.5]);
    }
    ears(0.96, -0.06, 0.95);
    return { y: -0.62, z: 0.7, w: 0.05 };
  }
  // sporty: stylized-realistic hero face
  kh.sphere(sk, 1.35, [0, -0.6, 0.3], [0.95, 0.8, 0.9], 12);                   // jaw
  for (const s of [-1, 1]) {
    const x = s * 0.35, y = 0.04, z = 0.9; rec(x, y, z);
    kh.sphere('#ffffff', 0.38, [x, y, z], [1.2, 0.66, 0.36], 12);
    kh.sphere(L.iris, 0.24, [x + s * 0.01, y, z + 0.05], [0.95, 0.95, 0.35], 10);
    kh.sphere('#141018', 0.11, [x + s * 0.01, y, z + 0.08], null, 6);
    kh.sphere('#ffffff', 0.05, [x - 0.04, y + 0.04, z + 0.09], null, 4);
    kh.box('#1a1420', 0.44, 0.05, 0.05, [x, y + 0.13, z + 0.05], [0, 0, s * 0.1]);   // lash line
    kh.box(brow, 0.42, 0.09, 0.07, [x, 0.34, 0.96], [0, 0, s * -0.18]);
  }
  kh.sphere(shade(sk, -0.05), 0.26, [0, -0.18, 1.0], [0.7, 1.25, 1], 10);       // nose
  kh.box(shade(sk, -0.15), 0.18, 0.04, 0.04, [0, -0.34, 1.04]);
  ears(0.88, -0.02, 0.85);
  return { y: -0.58, z: 0.98, w: 0.2 };
}

// ---------------------------------------------------------------- body

/** Small paint-tank backpack with a glowing window of team paint. */
function paintPack(k, team) {
  k.box('#2a2a30', 0.78, 1.0, 0.36, [0, 4.15, -0.56]);
  k.cyl(team, 0.46, 0.46, 0.74, [0, 4.16, -0.78], null, 16);              // tank of team paint
  k.sphere(shade(team, 0.5), 0.14, [-0.12, 4.32, -0.98], [0.6, 1.6, 0.4], 6);   // glossy shine
  for (const y of [3.8, 4.55]) k.cyl('#9aa0aa', 0.5, 0.5, 0.08, [0, y, -0.78], null, 16);   // metal rings
  k.cyl('#9aa0aa', 0.22, 0.28, 0.12, [0, 4.64, -0.78], null, 12);           // cap
  for (const s of [-1, 1]) k.box('#2a2a30', 0.08, 0.95, 0.06, [s * 0.3, 4.3, 0.41]);   // straps
}

/** Glossy splats of team paint on clothes and shoes: they've been in a battle. */
function paintSplats(k, rig, team, R) {
  const dk = shade(team, -0.15);
  for (let i = 0; i < 4; i++) {
    const th = -0.9 + R() * 1.8 + (i % 2 ? PI : 0), y = 3.4 + R() * 1.1;
    const r = 0.1 + R() * 0.08;
    k.sphere(i % 3 ? team : dk, r * 2, [Math.sin(th) * 0.64, y, Math.cos(th) * 0.45], [1, 1.3, 0.35], 6, [0, th, 0]);
    k.sphere(team, r * 0.9, [Math.sin(th) * 0.64, y - r * 1.6, Math.cos(th) * 0.45], [0.6, 1.6, 0.35], 5, [0, th, 0]);   // drip
  }
  for (const kk of [rig.shinL, rig.shinR]) {
    const x = kk === rig.shinL ? -HIP_X * 1.04 : HIP_X * 1.04;
    kk.sphere(team, 0.22, [x + (R() - 0.5) * 0.15, 0.95 + R() * 0.5, 0.2], [1, 1.2, 0.4], 6);
  }
}

/** Position on the torso surface (elliptical cylinder) at angle th (0 = front). */
function onTorso(th, y, rx = 0.62, rz = 0.42) { return [Math.sin(th) * rx, y, Math.cos(th) * rz]; }
function patch(k, color, th, y, w, h, out = 0.02, rx, rz) {
  const p = onTorso(th, y, (rx ?? 0.62) + out, (rz ?? 0.42) + out);
  return k.box(color, w, h, 0.04, p, [0, th, 0]);
}

function torso(k, L, team) {
  const fem = L.female, big = L.outer === 'longsleeve' || L.outer === 'hoodie';
  const shW = (fem ? 1.16 : 1.3) * (big ? 1.08 : 1), waist = (fem ? 0.9 : 1.02) * (big ? 1.12 : 1);
  const t = L.top, dk = shade(t, -0.25), lt = shade(t, 0.2);
  const base = L.outer === 'vest' ? L.inner : t;
  const sq = m => { m.scaling.z = 0.66; return m; };
  const offSh = L.outer === 'offshoulder';
  sq(k.cyl(base, shW, waist, offSh ? 1.32 : 1.62, [0, offSh ? 3.86 : 3.98, 0], null, 24));          // torso
  k.sphere(offSh ? L.skin : base, shW * 1.02, [0, SH_Y - 0.04, 0], [1, 0.42, 0.66], 14);             // shoulders
  k.cyl(L.skin, 0.34, 0.4, 0.55, [0, 5.0, 0.02], null, 10);                                          // neck
  const FZ = 0.43;
  switch (L.outer) {
    case 'hoodie':
      k.torus(dk, 1.0, 0.26, [0, 4.92, -0.12], [0.5, 0, 0], 16);                       // hood around the neck
      k.sphere(dk, 0.85, [0, 4.98, -0.45], [1.1, 0.75, 0.6], 10);
      k.box(dk, 0.72, 0.34, 0.06, [0, 3.58, FZ - 0.02]);                               // pocket
      for (const s of [-1, 1]) k.cyl(team, 0.045, 0.045, 0.45, [s * 0.12, 4.5, FZ + 0.02], null, 4);   // team drawstrings
      sq(k.torus(dk, waist * 1.02, 0.12, [0, 3.2, 0], null, 18));
      break;
    case 'flannel':
      k.box(L.inner, 0.46, 1.5, 0.06, [0, 3.96, FZ]);                                  // hoodie showing through the open shirt
      for (const s of [-1, 1]) k.cyl(team, 0.045, 0.045, 0.42, [s * 0.1, 4.5, FZ + 0.04], null, 4);
      k.torus(shade(L.inner, -0.15), 1.0, 0.26, [0, 4.92, -0.12], [0.5, 0, 0], 16);    // hood
      k.sphere(shade(L.inner, -0.15), 0.8, [0, 4.98, -0.45], [1.1, 0.75, 0.6], 10);
      for (const y of [3.45, 3.9, 4.35]) sq(k.torus(L.top2, (y > 4 ? shW : waist) * 1.01 + 0.03, 0.035, [0, y, 0], null, 18));   // plaid
      for (const th of [-1.9, -1.1, -0.45, 0.45, 1.1, 1.9, PI]) patch(k, L.top2, th, 3.95, 0.05, 1.55, 0.03);
      for (const s of [-1, 1]) k.box(dk, 0.3, 0.06, 0.4, [s * 0.22, 4.86, 0.28], [0.3, s * 0.5, s * 0.3]);   // collar
      break;
    case 'varsity':
      k.box(L.inner, 0.42, 1.5, 0.06, [0, 3.96, FZ]);
      for (const [y, col] of [[3.17, '#ff8fb0'], [3.27, '#ffffff'], [3.37, '#ff8fb0']]) sq(k.torus(col, waist * 1.02, 0.06, [0, y, 0], null, 18));
      sq(k.torus('#ff8fb0', 0.62, 0.08, [0, 4.88, 0.02], null, 14));
      patch(k, team, 0.5, 4.3, 0.24, 0.3, 0.04);                                         // letter patch
      patch(k, '#ffffff', 0.5, 4.3, 0.12, 0.2, 0.06);
      for (let i = 0; i < 4; i++) k.sphere('#e8e2d6', 0.07, [0.24, 3.55 + i * 0.3, FZ + 0.03], null, 4);   // snaps
      break;
    case 'vest': {
      sq(k.cyl(t, shW * 1.06, waist * 1.08, 1.25, [0, 4.1, 0], null, 18));             // tactical vest
      for (const s of [-1, 1]) for (const y of [3.75, 4.15]) { patch(k, L.top2, s * 0.35, y, 0.26, 0.24, 0.07, 0.68, 0.46); patch(k, dk, s * 0.35, y + 0.1, 0.28, 0.06, 0.09, 0.68, 0.46); }
      for (const s of [-1, 1]) k.box(L.top2, 0.14, 0.1, 0.95, [s * 0.4, SH_Y + 0.12, 0], [0, 0, 0]);   // shoulder straps
      patch(k, team, -0.35, 4.48, 0.18, 0.08, 0.09, 0.68, 0.46);                          // team tab
      sq(k.torus('#2a2a2e', waist * 1.03, 0.07, [0, 3.2, 0], null, 18));                  // belt
      break;
    }
    case 'sweater':
      for (const y of [3.17, 3.27]) sq(k.torus(dk, waist * 1.03, 0.07, [0, y, 0], null, 18));
      for (const s of [-1, 1]) k.box(L.inner, 0.26, 0.05, 0.2, [s * 0.14, 4.95, 0.27], [0.5, s * 0.4, s * 0.45]);   // white collar
      for (let i = 0; i < 9; i++) patch(k, lt, -1.2 + i * 0.3, 3.95, 0.03, 1.4, 0.02);   // knit ribs
      patch(k, team, 0, 4.35, 0.14, 0.14, 0.04);                                         // heart pin
      break;
    case 'denim':
      k.box(L.inner, 0.44, 1.5, 0.06, [0, 3.96, FZ]);
      k.box('#e8e8e8', 0.3, 0.22, 0.03, [0, 4.25, FZ + 0.04]);                          // band tee print
      for (const s of [-1, 1]) {
        k.box(dk, 0.3, 0.06, 0.42, [s * 0.22, 4.86, 0.28], [0.3, s * 0.5, s * 0.3]);    // collar
        patch(k, dk, s * 0.5, 4.3, 0.22, 0.2, 0.04);                                     // chest pockets
      }
      patch(k, team, -0.62, 3.85, 0.17, 0.17, 0.05); patch(k, '#ffd23f', 0.75, 3.75, 0.13, 0.13, 0.05); patch(k, '#e0313f', -0.5, 4.32, 0.1, 0.1, 0.07);
      sq(k.torus(dk, waist * 1.03, 0.08, [0, 3.2, 0], null, 18));
      break;
    case 'track':
      for (const s of [-1, 1]) patch(k, L.top2, s * 1.35, 3.95, 0.35, 1.5, 0.02);        // black side panels
      k.box('#e8e8e8', 0.04, 1.5, 0.04, [0, 3.95, FZ + 0.02]);                           // zipper
      k.cyl(t, 0.52, 0.58, 0.3, [0, 5.0, 0.02], null, 14);                               // high collar
      k.cyl(L.top2, 0.54, 0.54, 0.06, [0, 5.15, 0.02], null, 14);
      patch(k, team, 0.5, 4.35, 0.12, 0.12, 0.04);
      sq(k.torus(L.top2, waist * 1.03, 0.1, [0, 3.2, 0], null, 18));
      break;
    case 'longsleeve':
      patch(k, '#9fd8ff', 0, 4.1, 0.58, 0.58, 0.03, 0.66, 0.46);                          // graphic print
      k.disc(team, 0.17, [0, 4.12, 0.52], [0, PI, 0], 14);
      k.disc('#ff9ec7', 0.07, [0.15, 4.25, 0.53], [0, PI, 0], 10);
      sq(k.torus(dk, waist * 1.03, 0.1, [0, 3.2, 0], null, 18));
      break;
    case 'patchwork': {
      k.box(L.inner, 0.46, 1.5, 0.06, [0, 3.96, FZ]);
      k.box('#ffffff', 0.22, 0.22, 0.03, [0, 4.2, FZ + 0.04]);                          // tee graphic
      k.disc(team, 0.07, [0, 4.2, FZ + 0.06], [0, PI, 0], 10);
      const cols = ['#ff5c6c', '#ffd23f', '#4fd17a', '#3a9bff', '#b06bff', '#ff9a3c', '#3fd6d0'];
      let n = 0;
      for (let row = 0; row < 4; row++) for (let col = 0; col < 10; col++) {
        const th = -PI + 0.3 + col * 0.63;
        if (Math.abs(th) < 0.32) continue;                                               // open front
        patch(k, cols[(n++ * 3 + row) % cols.length], th, 3.38 + row * 0.38, 0.4, 0.37, 0.04, 0.6 + row * 0.035, 0.41 + row * 0.02);
      }
      for (const s of [-1, 1]) k.box('#2b5ab8', 0.28, 0.06, 0.42, [s * 0.22, 4.86, 0.28], [0.3, s * 0.5, s * 0.3]);
      break;
    }
    case 'offshoulder':
      sq(k.torus(shade(t, -0.12), shW * 0.97, 0.16, [0, 4.5, 0], null, 18));            // off-shoulder neckline
      for (let i = 0; i < 9; i++) patch(k, shade(t, 0.15), -1.2 + i * 0.3, 3.85, 0.03, 1.15, 0.02);
      k.torus('#e8c25a', 0.5, 0.03, [0, 4.82, 0.08], [0.35, 0, 0], 14);                  // necklace
      k.sphere(team, 0.08, [0, 4.62, 0.3], null, 5);
      sq(k.torus(shade(t, -0.12), waist * 1.03, 0.09, [0, 3.2, 0], null, 18));
      break;
  }
  // Waist / hips.
  if (L.legs === 'skirt') {
    const skirt = sq(k.cyl(L.pants, waist * 1.02, 1.6, 0.78, [0, 2.84, 0], null, 16));
    skirt.scaling.z = 0.74;
    for (let i = 0; i < 14; i++) { const th = (i / 14) * PI * 2; k.box(shade(L.pants, -0.2), 0.035, 0.74, 0.03, [Math.sin(th) * 0.66, 2.84, Math.cos(th) * 0.48], [Math.cos(th) * 0.2, th, -Math.sin(th) * 0.2]); }
    if (L.outer === 'varsity') for (const y of [2.55, 2.63]) { const r = k.torus('#ffffff', 1.5 - (y - 2.55) * 0.5, 0.04, [0, y, 0], null, 20); r.scaling.z = 0.74; }
  } else {
    sq(k.cyl(L.pants, waist * 1.02, waist + 0.06, 0.42, [0, 3.08, 0], null, 16));
    if (L.outer === 'denim') for (let i = 0; i < 5; i++) k.torus('#c8ccd4', 0.11, 0.025, [0.42 + i * 0.03, 2.95 - i * 0.12, 0.3 - i * 0.05], [0.3, 0, PI / 2], 6);   // wallet chain
  }
}

/** Long axolotl tail with a fin ridge and team-colored spots (easy to read from behind). */
function tail(k, L, team) {
  const pt = t => [0.32 * t * t * t, 3.0 - 4.1 * t + 1.55 * t * t, -0.3 - 1.25 * t - 0.95 * t * t];
  const fin = shade(L.axo, 0.25), spot = team;
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, p = pt(t), r = 0.36 * Math.pow(1 - t, 0.85) + 0.05;
    k.sphere(i % 6 === 3 ? shade(L.axo, -0.08) : L.axo, r * 2, p, [0.62, 1, 1], 8);
    if (i > 2) k.sphere(fin, r * 1.9, [p[0], p[1] + r * 0.85, p[2] + 0.05], [0.14, 1, 1.1], 6);   // fin ridge
    if (i > 12) k.sphere(fin, r * 1.4, [p[0], p[1] - r * 0.8, p[2]], [0.14, 1, 1], 6);
    if (i > 2 && i < 22 && i % 3 === 0) for (const s of [-1, 1]) k.sphere(spot, r * 0.55, [p[0] + s * r * 0.58, p[1] + r * 0.15, p[2]], [0.5, 1, 1], 5);
  }
}

// Legs bend at the hip (thigh mesh) and the knee (shin + shoe mesh, child of the thigh).
const KNEE_Y = 1.78;
function legsAndShoes(L, team) {
  for (const s of [-1, 1]) {
    const kT = s < 0 ? RIG.footL : RIG.footR, kS = s < 0 ? RIG.shinL : RIG.shinR, x = s * HIP_X;
    RIG[s < 0 ? 'hipL' : 'hipR'] = [x, HIP_Y, 0];
    RIG[s < 0 ? 'kneeL' : 'kneeR'] = [x * 1.04, KNEE_Y, 0.04];
    const hip = [x, HIP_Y, 0], knee = [x * 1.04, KNEE_Y, 0.04], ank = [x * 1.04, 0.45, 0];
    const p = L.pants;
    const w0 = { jeans: [0.42, 0.36], ripped: [0.42, 0.36], baggy: [0.56, 0.6], cargo: [0.5, 0.42], joggers: [0.46, 0.34], leggings: [0.36, 0.27], wide: [0.58, 0.64] }[L.legs];
    const w = w0 && [w0[0] * 0.82 * CUR.limb, w0[1] * 0.78 * CUR.limb];
    if (w) {
      const wk = (w[0] + w[1]) / 2;
      limb(kT, p, hip, knee, w[0], null, wk); kT.sphere(p, wk, knee, null, 8);
      limb(kS, p, knee, ank, wk, null, w[1]); kS.sphere(p, wk * 0.98, knee, null, 8);
      if (L.legs === 'ripped') {
        kS.disc(L.skin, 0.07, [x * 1.04, 1.7, 0.25], [0, PI, 0], 10); kS.box('#f2f2f2', 0.16, 0.02, 0.02, [x * 1.04, 1.76, 0.255]);
        kT.disc(L.skin, 0.07, [x * 1.04, 2.2, 0.24], [0, PI, 0], 10); kT.box('#f2f2f2', 0.16, 0.02, 0.02, [x * 1.04, 2.26, 0.245]);
      }
      if (L.legs === 'baggy') kS.torus(shade(p, 0.15), 0.6, 0.1, [ank[0], 0.55, 0], null, 14);   // rolled cuff
      if (L.legs === 'cargo') {
        kT.box(shade(p, -0.15), 0.08, 0.38, 0.32, [x + s * 0.27, 2.3, 0.02]);           // thigh pocket
        kS.cyl(shade(p, -0.2), 0.46, 0.46, 0.12, [ank[0], 0.55, 0], null, 12);          // ankle cinch
        if (L.outer === 'vest') kT.box('#111', 0.05, 0.05, 0.5, [x + s * 0.2, 2.6, 0], [0.5, 0, 0]);   // strap
      }
      if (L.legs === 'joggers') kS.cyl(shade(p, -0.2), 0.36, 0.36, 0.14, [ank[0], 0.55, 0], null, 12);
      if (L.legs === 'leggings') {
        limb(kT, L.top || team, [x + s * 0.17, HIP_Y, 0], [x * 1.04 + s * 0.16, KNEE_Y, 0.04], 0.045);
        limb(kS, L.top || team, [x * 1.04 + s * 0.16, KNEE_Y, 0.04], [ank[0] + s * 0.13, 0.5, 0], 0.045);
      }
    } else {                                                                            // skirt: legs, socks
      const leg = L.spots ? mix(L.skin, L.axo, 0.45) : L.skin;
      limb(kT, leg, [x, HIP_Y - 0.2, 0], knee, 0.32, null, 0.28); kT.sphere(leg, 0.29, knee, null, 8);
      limb(kS, leg, knee, ank, 0.28, null, 0.22); kS.sphere(leg, 0.285, knee, null, 8);
      if (L.spots) for (let i = 0; i < 6; i++) { const y = 0.8 + i * 0.32; (y > KNEE_Y ? kT : kS).sphere(shade(L.axo, -0.15), 0.08, [x + s * (i % 2 ? 0.12 : -0.05), y, 0.13], null, 4); }
      if (L.socks) {
        limb(kT, L.socks, [x * 1.04, 2.1, 0.03], knee, 0.31, null, 0.3); kT.sphere(L.socks, 0.3, knee, null, 8);
        limb(kS, L.socks, knee, ank, 0.3, null, 0.25); kS.sphere(L.socks, 0.3, knee, null, 8);
        for (const y of [1.9, 2.0]) kT.cyl(team, 0.32, 0.32, 0.05, [x * 1.04, y, 0.035], null, 10);   // team stripes
      }
    }
    // Shoes ride on the shin.
    const k = kS;
    const sh = L.shoe, sole = { boots: '#2a1a14', canvas: '#f4f2ea', runner: '#f8f8f8' }[L.shoes] || '#f4f4f4';
    const soleH = { chunky: 0.18, platform: 0.24, boots: 0.14 }[L.shoes] || 0.1;
    const fx = ank[0], Z = 1.3;                                                          // chunky sneakers
    k.box(sole, 0.48 * Z, soleH * 1.4, 0.86 * Z, [fx, soleH * 0.7, 0.18]);
    k.sphere(sh, 0.56 * Z, [fx, soleH * 1.4 + 0.15, 0.24], [0.86, 0.66, 1.5], 12);        // toe box
    k.cyl(sh, 0.46 * Z, 0.5 * Z, 0.36, [fx, soleH * 1.4 + 0.2, -0.04], null, 12);         // heel
    if (L.shoes === 'hitop' || L.shoes === 'boots') k.cyl(sh, 0.5 * Z, 0.52 * Z, L.shoes === 'boots' ? 0.7 : 0.4, [fx, soleH * 1.4 + (L.shoes === 'boots' ? 0.55 : 0.45), -0.02], null, 12);
    if (L.shoes === 'canvas' || L.shoes === 'hitop') k.sphere(sole, 0.34 * Z, [fx, soleH * 1.4 + 0.07, 0.56], [1.2, 0.6, 0.9], 8);
    for (let i = 0; i < 3; i++) k.box(L.shoes === 'boots' ? '#c9a46a' : '#f4f4f4', 0.26, 0.04, 0.05, [fx, soleH * 1.4 + 0.3 + i * 0.1, 0.36 - i * 0.09], [0.6, 0, 0]);   // laces
    k.box(team, 0.04, 0.14, 0.6, [fx + s * 0.3, soleH * 1.4 + 0.14, 0.14]);              // team stripe
    k.box(team, 0.5 * Z, 0.05, 0.8 * Z, [fx, soleH * 1.4 - 0.01, 0.18]);                // team midsole line
  }
}

// Arms bend at the shoulder (upper-arm mesh) and the elbow (forearm + hand mesh, child of the upper arm).
function armsAndHands(L, team) {
  const up = L.outer === 'varsity' ? L.top2 : L.outer === 'vest' ? L.inner : L.top;
  const fore = L.sleeve2 || up;
  const wide = (L.outer === 'longsleeve' || L.outer === 'hoodie' ? 1.15 : 1) * 0.8 * CUR.limb;
  const cuff = { varsity: '#ff8fb0', track: L.top2, sweater: shade(L.top, -0.25), hoodie: shade(L.top, -0.25) }[L.outer];
  const patchCols = ['#ffd23f', '#4fd17a'];
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const s of [-1, 1]) {
    const kU = s < 0 ? RIG.armL : RIG.armR, kF = s < 0 ? RIG.foreL : RIG.foreR;
    const sh = [s * SH_X, SH_Y - 0.06, 0];
    const el = s < 0 ? [-0.86, 3.92, 0.02] : [0.88, 4.0, 0.32];
    const wr = s < 0 ? [-0.9, 3.28, 0.1] : [0.8, 3.84, 0.78];
    const hand = s < 0 ? [-0.9, 3.12, 0.13] : HAND;
    RIG[s < 0 ? 'shoulderL' : 'shoulderR'] = sh;
    RIG[s < 0 ? 'elbowL' : 'elbowR'] = el;
    const upC = L.outer === 'patchwork' ? patchCols[(s + 1) / 2] : up, foreC = L.outer === 'patchwork' ? patchCols[(1 - s) / 2] : fore;
    kU.sphere(L.outer === 'offshoulder' ? L.skin : upC, 0.42 * wide, sh, null, 8);
    limb(kU, upC, sh, el, 0.38 * wide, null, 0.34 * wide);
    kU.sphere(upC, 0.34 * wide, el, null, 8);
    kF.sphere(foreC, 0.335 * wide, el, null, 8);                                       // elbow joint
    limb(kF, foreC, el, wr, 0.33 * wide, null, 0.3 * wide);
    if (L.outer === 'vest') limb(kU, L.inner, sh, lerp3(sh, el, 0.45), 0.42, null, 0.4);   // tee sleeve
    if (L.outer === 'track') {
      limb(kU, L.top2, [sh[0] + s * 0.17, sh[1], sh[2]], [el[0] + s * 0.16, el[1], el[2]], 0.05);
      limb(kF, L.top2, [el[0] + s * 0.16, el[1], el[2]], [wr[0] + s * 0.14, wr[1], wr[2]], 0.05);
    }
    if (cuff) limb(kF, cuff, lerp3(wr, el, 0.15), wr, 0.33 * wide);
    limb(kF, team, lerp3(wr, el, 0.06), lerp3(wr, el, -0.08), 0.36 * wide);             // team wristband
    const hs = CUR.hand || 1;
    kF.sphere(L.skin, 0.27 * hs, hand, [0.9, 1.05, 0.95], 10);                          // hand
    kF.sphere(L.skin, 0.12 * hs, [hand[0] - s * 0.12 * hs, hand[1] + 0.05 * hs, hand[2] + 0.06 * hs], null, 6);   // thumb
    if (L.outer === 'longsleeve') kU.disc('#9fd8ff', 0.08, [sh[0] + s * 0.2, 4.2, 0.08], [0, -s * PI / 2, 0], 8);
  }
}

function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

// Holiday outfits. Hats are built in head space; the scarf on the body.
function addOutfit(kh, k, outfit) {
  const hy = 1.0;
  if (outfit === 'santa') {
    const R = '#d7192b', W = '#ffffff';
    kh.cyl(R, 0.9, 1.95, 1.2, [0, hy + 0.5, -0.1], [-0.15, 0, 0], 14);
    kh.cyl(R, 0.12, 0.9, 1.0, [0, hy + 1.3, -0.5], [-1.0, 0, 0], 12);
    kh.torus(W, 2.0, 0.4, [0, hy, -0.1], [-0.15, 0, 0], 18);
    kh.sphere(W, 0.6, [0, hy + 1.45, -1.05], null, 8);
    k.torus(R, 0.72, 0.22, [0, 4.98, 0.04], [0.15, 0, 0], 18);                          // scarf
    k.box(R, 0.2, 0.6, 0.08, [0.18, 4.6, 0.42], [0.2, 0, 0.15]);
  } else if (outfit === 'party') {
    const G = '#ffd23f', P = '#7b5cff';
    for (let i = 0; i < 4; i++) {
      const d0 = 1.5 * (1 - i / 4), d1 = 1.5 * (1 - (i + 1) / 4);
      kh.cyl(i % 2 ? P : G, d1, d0, 0.5, [0.3, hy + 0.15 + i * 0.5, 0.1], [0, 0, -0.25], 14);
    }
    kh.sphere('#ff3fa4', 0.5, [0.8, hy + 2.05, 0.1], null, 8);
  }
}

function partyGlasses(k, eyes) {
  for (const e of eyes) {
    k.torus('#ffd23f', 0.8, 0.1, [e.x, e.y, e.z + 0.24], [PI / 2, 0, 0], 14);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.cyl('#ffd23f', 0, 0.14, 0.3, [e.x + Math.cos(a) * 0.5, e.y + Math.sin(a) * 0.5, e.z + 0.24], [0, 0, a - PI / 2], 4); }
  }
}

/** Swim form (a glowing paint critter in the team color) and the submerged "just eyes" form. */
export function buildSwimForm(scene, root, { teamColor, id, material, outfit, char }) {
  const L = LOOKS[char] || LOOKS.kai;
  // Swim form: a cuttlefish in the team color. Long mantle with a rippled fin skirt and zebra
  // bands, big side eyes with the wavy cuttlefish pupil, and a bunch of arms out front.
  const newtNode = new B.TransformNode('newt' + id, scene); newtNode.parent = root;
  const kn = new Kit(scene, newtNode);
  const light = shade(teamColor, 0.38), dark = shade(teamColor, -0.28);
  kn.sphere(teamColor, 2.3, [0, 0.62, -0.25], [0.82, 0.46, 1.42], 14);                    // mantle
  kn.sphere(light, 2.3, [0, 0.42, -0.25], [1.12, 0.1, 1.5], 14);                          // fin skirt all the way round
  for (let i = 0; i < 7; i++) { const z = -1.65 + i * 0.48; for (const sx of [-1, 1]) kn.sphere(light, 0.5, [sx * (1.18 - Math.abs(i - 3) * 0.1), 0.42 + (i % 2 ? 0.07 : -0.05), z], [1, 0.3, 0.9], 6); }   // ripples along the skirt
  for (let i = 0; i < 4; i++) { const dz = -0.85 + i * 0.48, k = Math.sqrt(1 - (dz / 1.63) ** 2); kn.sphere(dark, 2.42, [0, 0.62, -0.25 + dz], [0.83 * k, 0.47 * k, 0.07], 12); }   // zebra bands wrapped round the mantle
  kn.sphere(light, 1.3, [0, 0.36, -0.2], [0.7, 0.2, 1.3], 8);                             // pale belly
  kn.sphere(L.hair, 0.8, [0, 1.02, 0.35], [0.9, 0.3, 0.8], 8);                            // your character's hair color, as a crest
  kn.sphere(teamColor, 1.5, [0, 0.62, 1.15], [0.98, 0.62, 0.8], 12);                      // head
  for (const sx of [-1, 1]) {                                                             // big eyes on the sides
    kn.sphere('#fff7d6', 0.62, [sx * 0.66, 0.78, 1.3], [0.7, 1, 1], 10);
    kn.sphere('#14141d', 0.44, [sx * 0.78, 0.78, 1.34], [0.5, 0.42, 1], 8);               // wide, flat pupil
    for (const d of [-0.13, 0.13]) kn.sphere('#14141d', 0.2, [sx * 0.8, 0.9, 1.34 + d], [0.5, 0.8, 0.6], 6);   // ...with the cuttlefish "W" bumps
    kn.sphere('#fff', 0.1, [sx * 0.86, 0.86, 1.48], null, 4);
  }
  for (let i = 0; i < 8; i++) {                                                           // eight short arms, fanned out front
    const a = (i / 7 - 0.5) * 1.5, len = 0.95 + (i % 2) * 0.2;
    kn.cyl(i % 2 ? teamColor : light, 0.06, 0.3, len, [Math.sin(a) * 0.42, 0.5 - Math.abs(a) * 0.12, 1.85 + Math.cos(a) * 0.35], [PI / 2 + 0.25 + Math.abs(a) * 0.2, 0, -a * 0.55], 6);
  }
  for (const sx of [-1, 1]) { kn.cyl(light, 0.1, 0.14, 1.9, [sx * 0.2, 0.42, 2.5], [PI / 2 + 0.12, 0, sx * -0.12], 6); kn.sphere(light, 0.34, [sx * 0.3, 0.3, 3.4], [0.8, 0.5, 1.5], 6); }   // two long feeding tentacles with clubs
  if (outfit === 'santa') { kn.cyl('#d7192b', 0, 0.75, 0.85, [0, 1.45, 1.1], [-0.3, 0, 0], 10); kn.sphere('#fff', 0.28, [0, 1.85, 0.9], null, 6); }
  if (outfit === 'party') { kn.cyl('#ffd23f', 0, 0.75, 0.95, [0, 1.5, 1.1], [-0.3, 0, 0], 10); kn.sphere('#ff3fa4', 0.28, [0, 1.95, 0.95], null, 6); }
  const newtMesh = kn.merge('newtm' + id, material);
  newtNode.setEnabled(false);

  // Submerged: just the cuttlefish's eyes and the tips of two arms poking out of the paint.
  const subNode = new B.TransformNode('sub' + id, scene); subNode.parent = root;
  const ks = new Kit(scene, subNode);
  for (const sx of [-1, 1]) {
    ks.sphere('#fff7d6', 0.42, [sx * 0.42, 0.14, 0.3], [0.8, 1, 1], 8); ks.sphere('#14141d', 0.3, [sx * 0.5, 0.16, 0.34], [0.5, 0.42, 1], 6); ks.sphere('#fff', 0.08, [sx * 0.55, 0.22, 0.44], null, 4);
    ks.cyl(shade(teamColor, 0.38), 0.05, 0.2, 0.5, [sx * 0.22, 0.14, 1.0], [0.5, 0, sx * -0.3], 6);
  }
  const subMesh = ks.merge('subm' + id, material);
  subNode.setEnabled(false);

  return { newtNode, newtMesh, subNode, subMesh };
}

/** Holiday hats in head space (used by the model characters). */
export function holidayHat(kh, outfit) {
  const hy = 1.0;
  if (outfit === 'santa') {
    const R = '#d7192b', W = '#ffffff';
    kh.cyl(R, 0.9, 1.95, 1.2, [0, hy + 0.5, -0.1], [-0.15, 0, 0], 14);
    kh.cyl(R, 0.12, 0.9, 1.0, [0, hy + 1.3, -0.5], [-1.0, 0, 0], 12);
    kh.torus(W, 2.0, 0.4, [0, hy, -0.1], [-0.15, 0, 0], 18);
    kh.sphere(W, 0.6, [0, hy + 1.45, -1.05], null, 8);
  } else if (outfit === 'party') {
    const G = '#ffd23f', P = '#7b5cff';
    for (let i = 0; i < 4; i++) { const d0 = 1.5 * (1 - i / 4), d1 = 1.5 * (1 - (i + 1) / 4); kh.cyl(i % 2 ? P : G, d1, d0, 0.5, [0.3, hy + 0.15 + i * 0.5, 0.1], [0, 0, -0.25], 14); }
    kh.sphere('#ff3fa4', 0.5, [0.8, hy + 2.05, 0.1], null, 8);
  }
}

/** Build a character. Returns nodes to animate. */
export function buildPuppet(scene, { char, teamColor, gear, id, material, outfit, style, axo = false, hat, recolor }) {
  let L = LOOKS[char] || LOOKS.kai;
  // Characters are built with size-aware detail (see Kit.lod): smooth where it shows, cheap where it doesn't.
  const prevDetail = Kit.detail, prevLod = Kit.lod;
  Kit.lod = true; Kit.detail = Kit.charDetail || 1;
  if (recolor) L = { ...L, ...recolor, top2: shade(recolor.top, -0.3), sleeve2: null };   // shop outfit
  if (hat && (L.acc === 'capGoggles' || L.acc === 'capBack')) L = { ...L, acc: null };
  CUR = STYLES[style] || STYLES[DEFAULT_STYLE]; BODY_S = CUR.body; HEAD_S = CUR.headS;
  const HEAD_POS = headPos();
  const R = rnd(hashStr(char) + 11);
  const root = new B.TransformNode('pup' + id, scene);
  const tilt = new B.TransformNode('tilt' + id, scene); tilt.parent = root;
  const frame = new B.TransformNode('frame' + id, scene); frame.parent = tilt;
  const bw = L.build || 1;
  frame.scaling.set(bw, 1, bw);
  const bodyNode = new B.TransformNode('bodyn' + id, scene); bodyNode.parent = frame;
  bodyNode.scaling.set(...BODY_S);
  const k = new Kit(scene, bodyNode);
  const headNode = new B.TransformNode('head' + id, scene); headNode.parent = frame;
  headNode.position.set(...HEAD_POS); headNode.scaling.set(HEAD_S / bw, HEAD_S, HEAD_S / bw);
  const kh = new Kit(scene, headNode);
  const jawPivot = new B.TransformNode('jaw' + id, scene); jawPivot.parent = headNode;
  const kj = new Kit(scene, jawPivot);
  const kit = () => new Kit(scene, bodyNode);
  RIG = { armL: kit(), armR: kit(), foreL: kit(), foreR: kit(), footL: kit(), footR: kit(), shinL: kit(), shinR: kit(), tail: kit() };
  const rig = RIG;

  torso(k, L, teamColor);
  if (gear !== 'tank') paintPack(k, teamColor);
  paintSplats(k, rig, teamColor, R);
  if (axo) tail(rig.tail, L, teamColor);
  if (L.acc === 'headphones') {
    k.torus('#1b1b24', 0.78, 0.09, [0, 4.98, 0.06], [0.3, 0, 0], 18);
    for (const s of [-1, 1]) { k.cyl('#1b1b24', 0.34, 0.34, 0.14, [s * 0.36, 4.9, 0.22], [0, 0, PI / 2], 14); k.cyl(teamColor, 0.24, 0.24, 0.15, [s * 0.37, 4.9, 0.22], [0, 0, PI / 2], 14); }
  }

  // Head (chibi-size coordinates, scaled by headNode).
  kh.sphere(L.skin, 2.25, [0, 0, 0], CUR.shape, 16);
  const mouth = face(kh, L, CUR.face, axo);
  hair(kh, L, R);
  if (axo) gills(kh, L.axo, teamColor, 1, [0, 0.05, -0.15]);
  headAccessory(kh, L);

  kh.sphere(MOUTH, mouth.w * 2, [0, mouth.y, mouth.z - 0.05], [1, 0.4, 0.4], 10);
  jawPivot.position.set(0, mouth.y - 0.03, mouth.z - 0.3);
  kj.sphere(L.skin, mouth.w * 2.8, [0, -0.04, 0.3], [1, 0.35, 0.5], 8);
  kj.sphere(TONGUE, mouth.w * 1.2, [0, 0.03, 0.32], [1, 0.4, 0.6], 6);

  legsAndShoes(L, teamColor);
  armsAndHands(L, teamColor);
  buildGear(rig.foreR, gear, teamColor, HAND, k);
  RIG = null;
  if (outfit) addOutfit(kh, k, outfit);
  if (outfit === 'party' && kh.eyes?.length) partyGlasses(kh, kh.eyes.slice(0, 2));

  const body = k.merge('body' + id, material);
  const jawMesh = kj.merge('jawm' + id, material);
  const headMesh = kh.merge('headm' + id, material);
  if (headMesh) headMesh.setPivotPoint(new B.Vector3(0, -1.3, 0));
  const limbMesh = (kit, name, pivot, parent) => {
    const m = kit.merge(name + id, material);
    if (m && pivot) m.setPivotPoint(new B.Vector3(...pivot));
    if (m && parent) m.parent = parent;     // same local space, so the child just follows the parent's bend
    return m;
  };
  const armL = limbMesh(rig.armL, 'armL', rig.shoulderL), armR = limbMesh(rig.armR, 'armR', rig.shoulderR);
  const footL = limbMesh(rig.footL, 'footL', rig.hipL), footR = limbMesh(rig.footR, 'footR', rig.hipR);
  if (CUR.stance) { if (footL) footL.rotation.z = -CUR.stance; if (footR) footR.rotation.z = CUR.stance; }   // feet planted apart
  const limbs = {
    armL, armR, footL, footR,
    foreL: limbMesh(rig.foreL, 'foreL', rig.elbowL, armL), foreR: limbMesh(rig.foreR, 'foreR', rig.elbowR, armR),
    shinL: limbMesh(rig.shinL, 'shinL', rig.kneeL, footL), shinR: limbMesh(rig.shinR, 'shinR', rig.kneeR, footR),
    tail: limbMesh(rig.tail, 'tail', [0, 3.0, -0.3]), head: headMesh,
  };

  const { newtNode, newtMesh, subNode, subMesh } = buildSwimForm(scene, root, { teamColor, id, material, outfit, char });

  Kit.detail = prevDetail; Kit.lod = prevLod;
  return { root, tilt, body, jawPivot, jawMesh, newtNode, newtMesh, subNode, subMesh, limbs, char, seed: hashStr(id + char) };
}

/** The paint tools: squirt pistol, pump soaker, tank blaster, roller, brush, bucket. */
export function buildGear(k, gear, teamColor, at, kBody = k) {
  const [x, y, z] = at, H = PI / 2, dk = '#22232b', lt = shade(teamColor, 0.45);
  const tube = (c, d, len, zc, yo = 0, d2 = d) => k.cyl(c, d2, d, len, [x, y + yo, zc], [H, 0, 0], 14);   // along the aim direction
  if (gear === 'pistol') {
    tube('#ffd23f', 0.34, 0.7, z + 0.25, 0.06);                                       // body
    k.sphere('#ffd23f', 0.36, [x, y + 0.06, z - 0.1], null, 10);
    tube('#ff8a1c', 0.2, 0.3, z + 0.72, 0.06, 0.26);                                  // nozzle
    k.sphere('#ffffff', 0.12, [x, y + 0.06, z + 0.88], null, 6);
    k.box('#ff8a1c', 0.22, 0.46, 0.24, [x, y - 0.24, z - 0.04], [0.3, 0, 0]);          // grip
    k.sphere(teamColor, 0.44, [x, y + 0.4, z + 0.12], [1, 1.1, 1], 12);                // paint bulb
    k.sphere(lt, 0.12, [x - 0.1, y + 0.5, z + 0.2], null, 5);
    k.cyl(dk, 0.16, 0.16, 0.1, [x, y + 0.64, z + 0.12], null, 8);
  } else if (gear === 'soaker') {
    tube('#2e9cff', 0.4, 1.3, z + 0.4, 0.05);                                         // body
    k.sphere('#2e9cff', 0.42, [x, y + 0.05, z - 0.25], null, 10);
    tube('#ff9f1c', 0.5, 0.42, z + 0.7, 0.05);                                        // pump handle
    tube('#e8f4ff', 0.2, 0.5, z + 1.25, 0.05, 0.26);                                  // barrel
    k.sphere('#ffffff', 0.14, [x, y + 0.05, z + 1.5], null, 6);
    k.box('#1f6fc0', 0.24, 0.5, 0.26, [x, y - 0.3, z - 0.12], [0.3, 0, 0]);
    k.sphere(teamColor, 0.66, [x, y + 0.5, z + 0.05], [0.9, 0.9, 1.2], 12);            // big paint tank
    k.sphere(lt, 0.16, [x - 0.14, y + 0.64, z + 0.2], null, 5);
    k.cyl(dk, 0.2, 0.2, 0.1, [x, y + 0.8, z + 0.05], null, 8);
  } else if (gear === 'tank') {
    kBody.cyl(teamColor, 0.72, 0.72, 1.25, [0, 4.15, -0.62], null, 14);                // backpack tank
    kBody.sphere(teamColor, 0.72, [0, 4.78, -0.62], [1, 0.5, 1], 12);
    kBody.sphere(lt, 0.16, [-0.2, 4.4, -0.95], [0.6, 1.8, 0.4], 6);
    for (const yy of [3.6, 4.7]) kBody.cyl('#9aa0aa', 0.78, 0.78, 0.1, [0, yy, -0.62], null, 14);
    kBody.cyl('#9aa0aa', 0.24, 0.3, 0.14, [0, 4.98, -0.62], null, 10);
    for (const s of [-1, 1]) kBody.box('#2a2a30', 0.08, 0.9, 0.06, [s * 0.32, 4.3, 0.4]);
    limb(kBody, '#3a3a44', [0.3, 3.7, -0.5], [0.7, 3.5, 0.2], 0.1);                      // hose
    tube('#9b5de5', 0.34, 1.1, z + 0.3, 0.05);
    k.sphere('#9b5de5', 0.36, [x, y + 0.05, z - 0.25], null, 10);
    tube('#c9b6ff', 0.42, 0.16, z + 0.55, 0.05);
    tube('#e8f4ff', 0.18, 0.4, z + 1.0, 0.05, 0.24);
    k.box('#6f3fc0', 0.22, 0.46, 0.24, [x, y - 0.26, z - 0.08], [0.3, 0, 0]);
    k.sphere(teamColor, 0.2, [x, y + 0.26, z + 0.3], null, 8);
  } else if (gear === 'roller') {
    const end = [x - 0.15, 0.85, z + 1.7];
    limb(k, '#c4813d', [x, y + 0.1, z - 0.1], end, 0.13);
    k.sphere('#ff4d6d', 0.24, [x, y + 0.12, z - 0.14], null, 8);                        // grip end
    k.cyl(teamColor, 0.66, 0.66, 1.9, [end[0], 0.36, end[2] + 0.2], [0, 0, H], 16);    // roller
    for (const s of [-1, 1]) k.cyl(lt, 0.68, 0.68, 0.14, [end[0] + s * 0.6, 0.36, end[2] + 0.2], [0, 0, H], 16);
    for (const s of [-1, 1]) k.sphere('#bbbbbb', 0.16, [end[0] + s * 0.98, 0.36, end[2] + 0.2], null, 6);
    k.box('#bbbbbb', 0.08, 0.5, 0.08, [end[0], 0.62, end[2] + 0.1]);
    k.sphere(teamColor, 0.2, [end[0] + 0.5, 0.1, end[2] + 0.5], [1, 0.4, 1], 6);        // drip
  } else if (gear === 'brush') {
    k.cyl('#c4813d', 0.13, 0.17, 1.4, [x, y + 0.1, z + 0.4], [H - 0.3, 0, 0], 8);
    k.sphere('#ff4d6d', 0.22, [x, y - 0.1, z - 0.25], null, 8);
    k.box('#cfcfd6', 0.52, 0.28, 0.3, [x, y + 0.32, z + 1.1], [-0.3, 0, 0]);            // ferrule
    k.sphere(teamColor, 0.62, [x, y + 0.44, z + 1.45], [0.9, 0.55, 1.2], 10, [-0.3, 0, 0]);   // bristles full of paint
    k.sphere(teamColor, 0.16, [x + 0.12, y + 0.3, z + 1.75], [0.7, 1.8, 0.7], 6);       // drip
    k.sphere(lt, 0.12, [x - 0.12, y + 0.55, z + 1.5], null, 5);
  } else if (gear === 'bucket') {
    k.cyl('#c9ccd6', 0.9, 0.68, 0.8, [x, y - 0.15, z + 0.3], null, 16);
    k.torus('#9aa0aa', 0.9, 0.07, [x, y + 0.25, z + 0.3], null, 16);                    // rim
    k.cyl(teamColor, 0.82, 0.82, 0.06, [x, y + 0.24, z + 0.3], null, 16);              // paint surface
    k.sphere(teamColor, 0.3, [x + 0.2, y + 0.3, z + 0.4], [1, 0.5, 1], 8);              // slosh
    k.sphere(teamColor, 0.2, [x - 0.4, y + 0.05, z + 0.45], [0.6, 1.8, 0.5], 6);        // drip down the side
    k.torus('#555555', 0.9, 0.05, [x, y + 0.42, z + 0.3], [0, 0, H], 12);              // handle
  }
}

/** Rideable Stomper Mech special: a chunky toy walker in army green with a glass cockpit and dart pods. */
export function buildFrog(scene, teamColor, material) {
  const node = new B.TransformNode('frog', scene);
  const k = new Kit(scene, node);
  const ARMY = '#5f8a3c', ARMY2 = '#7fa04f', STEEL = '#c9cfe6', DARK = '#2a2440';
  k.box(ARMY, 4.0, 2.2, 3.6, [0, 2.3, 0]);                                   // hull
  k.box(ARMY2, 3.4, 0.5, 3.0, [0, 3.6, -0.1]);
  k.box(teamColor, 4.06, 0.4, 3.66, [0, 1.9, 0]);                            // team stripe
  k.sphere('#19e3d1', 2.6, [0, 2.9, 1.5], [1, 0.75, 0.8], 10);               // cockpit glass
  k.box(DARK, 2.6, 0.3, 0.3, [0, 1.6, 1.86]);
  for (const s of [-1, 1]) {
    k.box(ARMY2, 1.3, 1.4, 1.6, [s * 1.3, 1.0, -0.1]);                       // hips
    k.box(DARK, 1.7, 0.6, 2.6, [s * 1.3, 0.3, 0.3]);                         // feet
    k.box(ARMY2, 1.1, 1.3, 2.2, [s * 2.6, 2.9, 0.2]);                        // dart pods on the shoulders
    for (const [dx, dy] of [[-0.25, 0.3], [0.25, 0.3], [-0.25, -0.3], [0.25, -0.3]]) { k.cyl('#ff8a3d', 0.3, 0.3, 0.5, [s * 2.6 + dx, 2.9 + dy, 1.4], [Math.PI / 2, 0, 0], 6); k.sphere(teamColor, 0.34, [s * 2.6 + dx, 2.9 + dy, 1.7], null, 5); }
  }
  k.cyl(STEEL, 0.06, 0.1, 2.2, [-1.3, 4.9, -1.2], null, 4); k.sphere('#ffd23f', 0.36, [-1.3, 6.0, -1.2], null, 6);   // aerial
  for (const bx of [-1.4, -0.5, 0.5, 1.4]) k.sphere(STEEL, 0.24, [bx, 3.1, -1.84], null, 5);                         // rivets
  k.merge('frogm', material);
  return node;
}
