// 3D characters: anime-style axolotl teens. Glowing axolotl gill-frills in the
// team color, big anime eyes, their own hair and outfit. In ink they morph into
// a glowing axolotl. Body = one merged mesh; jaw, arms and legs are separate
// meshes so the mouth can flap and the limbs can walk and swing.
/* global BABYLON */
import { Kit } from './materials.js';
const B = BABYLON;
const PI = Math.PI;

const MOUTH = '#5a1a28';
const TONGUE = '#ff7a8f';

// Each teen's look. topType: hoodie | jacket | tee | vest | jersey.
const LOOKS = {
  kai:   { skin: '#f2c9a8', hair: '#ff6fa8', style: 'spiky', iris: '#2ad4ff', top: '#22252e', topType: 'hoodie', pants: '#3b3f4a', acc: 'goggles' },
  rook:  { skin: '#8d5a3b', hair: '#241812', style: 'buzz', iris: '#e0a030', top: '#55613a', topType: 'jacket', pants: '#2d2a26', acc: 'cap', build: 1.12 },
  nova:  { skin: '#ffd9c2', hair: '#9b6bff', style: 'buns', iris: '#ff5ca8', top: '#f4f1ff', topType: 'tee', pants: '#2b2b48', acc: 'headphones' },
  juno:  { skin: '#c98f6a', hair: '#ff9d3a', style: 'bob', iris: '#4fd17a', top: '#ffd23f', topType: 'hoodie', pants: '#41505e', acc: 'none', sleepy: true },
  zuri:  { skin: '#5a3a2a', hair: '#f4f4f4', style: 'ponytail', iris: '#2fe0c8', top: '#2e6bff', topType: 'jacket', pants: '#1f2a44', acc: 'none' },
  dex:   { skin: '#ffe0c7', hair: '#ffd23f', style: 'spikyTall', iris: '#ff3b3b', top: '#e0313f', topType: 'jacket', pants: '#2a2a2a', acc: 'none' },
  sage:  { skin: '#b97d55', hair: '#3fbf7f', style: 'locs', iris: '#7a5230', top: '#6c7a5a', topType: 'tee', pants: '#d9c9a3', acc: 'sunglasses' },
  atlas: { skin: '#f0c09a', hair: '#3a2a1e', style: 'undercut', iris: '#7a5230', top: '#ff7a00', topType: 'jersey', pants: '#2b3a55', acc: 'none', build: 1.18 },
  luna:  { skin: '#f1ddff', hair: '#6fd8ff', style: 'long', iris: '#a678ff', top: '#2b2b48', topType: 'jacket', pants: '#3a3a5a', acc: 'none' },
  mika:  { skin: '#ffcfb8', hair: '#ff5c8a', style: 'wavy', iris: '#ffc23d', top: '#7b5cff', topType: 'vest', pants: '#3b2f5e', acc: 'beanie' },
};

// Main color per character (Locker swatches & swim-form accent).
export const CHAR_COLORS = Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v.hair]));

const HEAD_Y = 3.85, HEAD_D = 2.25;            // big anime head
const HAND = [1.25, 1.75, 1.6];                 // where the gear is held

function shade(hex, amt) {
  const c = B.Color3.FromHexString(hex);
  const f = v => Math.max(0, Math.min(1, amt < 0 ? v * (1 + amt) : v + (1 - v) * amt));
  return new B.Color3(f(c.r), f(c.g), f(c.b)).toHexString();
}

// While a character is being built, arms and legs go into their own meshes.
let RIG = null;

/** A cylinder from point a to point b (optionally capped with a ball). */
function limb(k, color, from, to, thick, cap) {
  const a = new B.Vector3(...from), b = new B.Vector3(...to);
  const mid = a.add(b).scale(0.5);
  const m = k.cyl(color, thick, thick, B.Vector3.Distance(a, b), [mid.x, mid.y, mid.z], null, 10);
  const dir = b.subtract(a).normalize(), up = new B.Vector3(0, 1, 0), axis = B.Vector3.Cross(up, dir);
  if (axis.length() > 1e-4) m.rotationQuaternion = B.Quaternion.RotationAxis(axis.normalize(), Math.acos(Math.max(-1, Math.min(1, B.Vector3.Dot(up, dir)))));
  if (cap) k.sphere(cap, thick * 1.35, to, null, 8);
}

function eye(k, x, y, z, L, side) {
  (k.eyes ||= []).push({ x, y, z, d: 0.62 });
  k.sphere('#ffffff', 0.82, [x, y, z], [0.8, 1.15, 0.35], 14);                          // white
  k.sphere(L.iris, 0.68, [x + side * 0.02, y - 0.04, z + 0.08], [0.78, 1.08, 0.3], 14);  // big iris
  k.sphere(shade(L.iris, 0.35), 0.4, [x + side * 0.02, y - 0.16, z + 0.1], [0.8, 0.7, 0.3], 10);   // lighter lower iris
  k.sphere(shade(L.iris, -0.6), 0.32, [x + side * 0.02, y - 0.02, z + 0.13], [0.85, 1.05, 0.3], 10);
  k.sphere('#ffffff', 0.22, [x - 0.1, y + 0.16, z + 0.17], null, 6);                     // anime highlights
  k.sphere('#ffffff', 0.09, [x + 0.1, y - 0.18, z + 0.17], null, 4);
  k.box('#1a1420', 0.66, 0.08, 0.07, [x + side * 0.03, y + 0.47, z + 0.04], [0, 0, side * 0.15]);   // lash line
  k.box('#1a1420', 0.14, 0.06, 0.05, [x + side * 0.36, y + 0.42, z + 0.02], [0, 0, side * 0.6]);    // lash flick
  if (L.sleepy) {
    const lid = B.MeshBuilder.CreateSphere('lid', { diameter: 0.86, segments: 10, slice: 0.5 }, k.scene);
    lid.position.set(x, y + 0.02, z + 0.02); lid.scaling.set(0.82, 1.17, 0.42); lid.rotation.x = -0.25;
    k._place(lid, L.skin);
  }
}

function hair(k, L) {
  const hy = HEAD_Y, c = L.hair, d = shade(c, -0.18);
  if (L.style !== 'buzz') {
    const cap = B.MeshBuilder.CreateSphere('hcap', { diameter: HEAD_D * 1.08, segments: 16, slice: 0.55 }, k.scene);
    cap.position.set(0, hy + 0.08, -0.18); cap.rotation.x = -0.5;
    k._place(cap, c);
    // Bangs: three soft swoops sweeping to one side.
    k.sphere(c, 1.0, [-0.45, hy + 0.88, 0.62], [1.05, 0.45, 0.55], 10, [0.4, 0, 0.35]);
    k.sphere(d, 0.95, [0.1, hy + 0.95, 0.66], [1.0, 0.42, 0.5], 10, [0.4, 0, 0.15]);
    k.sphere(c, 0.85, [0.6, hy + 0.85, 0.55], [0.9, 0.42, 0.5], 10, [0.4, 0, -0.25]);
    for (const sd of [-1, 1]) k.sphere(c, 0.7, [sd * 1.0, hy + 0.2, 0.25], [0.45, 1.2, 0.6], 8);   // side locks by the cheeks
  } else {
    const cap = B.MeshBuilder.CreateSphere('hcap', { diameter: HEAD_D * 1.03, segments: 14, slice: 0.5 }, k.scene);
    cap.position.set(0, hy, -0.02); cap.rotation.x = -0.3;
    k._place(cap, c);
  }
  switch (L.style) {
    case 'spiky':
      for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; k.cyl(i % 2 ? c : d, 0, 0.45, 0.9, [Math.sin(a) * 0.7, hy + 1.1, -0.2 + Math.cos(a) * 0.1], [-0.5, 0, -a * 0.7], 6); }
      break;
    case 'spikyTall':
      for (let i = 0; i < 6; i++) { const a = -1 + i * 0.4; k.cyl(i % 2 ? c : d, 0, 0.5, 1.4, [Math.sin(a) * 0.55, hy + 1.35, -0.1], [-0.25, 0, -a * 0.5], 6); }
      break;
    case 'buns':
      for (const s of [-1, 1]) { k.sphere(c, 0.8, [s * 0.75, hy + 1.05, -0.2], null, 10); k.torus('#ff5ca8', 0.6, 0.08, [s * 0.75, hy + 0.85, -0.2], [0.3, 0, s * 0.4], 10); }
      break;
    case 'bob':
      for (const s of [-1, 1]) k.sphere(c, 1.1, [s * 0.95, hy - 0.25, -0.15], [0.55, 1.15, 0.9], 10);
      k.sphere(d, 0.4, [0.5, hy + 1.1, 0.1], [1, 0.6, 1], 6);
      break;
    case 'ponytail':
      for (let i = 0; i < 5; i++) k.sphere(i % 2 ? c : d, 0.7 - i * 0.07, [0, hy + 0.55 - i * 0.42, -1.15 - i * 0.12], null, 8);
      k.torus('#2e6bff', 0.45, 0.09, [0, hy + 0.6, -1.0], [PI / 2, 0, 0], 10);
      break;
    case 'locs':
      for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; if (Math.sin(a) > 0.55) continue; limb(k, i % 2 ? c : d, [Math.cos(a) * 0.85, hy + 0.3, Math.sin(a) * 0.85 - 0.1], [Math.cos(a) * 1.0, hy - 1.15, Math.sin(a) * 1.0 - 0.15], 0.2); }
      break;
    case 'undercut':
      k.sphere(c, 1.5, [0, hy + 0.85, 0.15], [0.9, 0.4, 1], 10);
      break;
    case 'long':
      k.sphere(c, 1.9, [0, hy - 0.7, -0.75], [1.05, 1.5, 0.4], 12);
      for (const s of [-1, 1]) k.sphere(c, 0.75, [s * 0.95, hy - 0.6, 0.15], [0.5, 1.8, 0.6], 8);
      break;
    case 'wavy':
      k.sphere(c, 1.9, [0, hy - 0.6, -0.7], [1.08, 1.35, 0.45], 12);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.sphere(i % 2 ? c : d, 0.6, [s * (1.0 + (i % 2) * 0.12), hy - 0.1 - i * 0.5, 0.05], null, 8);
      break;
  }
}

function accessory(k, L) {
  const hy = HEAD_Y;
  switch (L.acc) {
    case 'goggles':
      k.torus('#222', 2.2, 0.12, [0, hy + 0.55, -0.05], [-0.25, 0, 0], 20);
      for (const s of [-1, 1]) { k.cyl('#c0c8d0', 0.55, 0.55, 0.3, [s * 0.38, hy + 0.85, 0.82], [PI / 2 - 0.5, 0, 0], 12); k.cyl('#7fe6ff', 0.42, 0.42, 0.32, [s * 0.38, hy + 0.85, 0.83], [PI / 2 - 0.5, 0, 0], 12); }
      break;
    case 'cap':
      k.sphere('#e0313f', HEAD_D * 1.06, [0, hy + 0.2, -0.05], [1, 0.62, 1], 12);
      k.box('#e0313f', 1.2, 0.1, 0.9, [0, hy + 0.4, -1.3], [-0.2, 0, 0]);               // brim, worn backwards
      k.sphere('#ffffff', 0.25, [0, hy + 0.9, 0], null, 6);
      break;
    case 'headphones':
      k.torus('#1b1b24', 2.35, 0.14, [0, hy + 0.15, -0.05], [0, 0, PI / 2], 20);
      for (const s of [-1, 1]) { k.cyl('#1b1b24', 0.75, 0.75, 0.35, [s * 1.15, hy, 0], [0, 0, PI / 2], 14); k.cyl('#ff5ca8', 0.55, 0.55, 0.37, [s * 1.15, hy, 0], [0, 0, PI / 2], 14); }
      break;
    case 'sunglasses':
      for (const s of [-1, 1]) k.box('#111', 0.6, 0.32, 0.08, [s * 0.38, hy + 0.05, 1.02]);
      k.box('#111', 0.3, 0.06, 0.06, [0, hy + 0.12, 1.04]);
      k.box('#55c1ff', 0.4, 0.06, 0.02, [-0.42, hy + 0.12, 1.07], [0, 0, 0.3]);
      break;
    case 'beanie': {
      const b = B.MeshBuilder.CreateSphere('bean', { diameter: HEAD_D * 1.1, segments: 14, slice: 0.5 }, k.scene);
      b.position.set(0, hy + 0.2, -0.05); b.rotation.x = -0.15;
      k._place(b, '#ffffff');
      k.torus('#e8e8ee', 2.2, 0.28, [0, hy + 0.22, -0.05], [-0.15, 0, 0], 20);
      k.sphere('#ff5c8a', 0.55, [0, hy + 1.45, -0.2], null, 8);
      break;
    }
  }
}

function top(k, L, team) {
  const t = L.top, dk = shade(t, -0.2);
  k.cyl(t, 1.55, 1.75, 1.45, [0, 2.3, 0], null, 16);                                   // torso
  k.sphere(t, 1.8, [0, 2.95, 0], [1, 0.45, 0.85], 12);                                 // shoulders
  k.cyl(L.pants, 1.7, 1.6, 0.5, [0, 1.45, 0], null, 16);                               // waist / hips
  k.cyl(L.skin, 0.55, 0.6, 0.4, [0, 3.15, 0.05], null, 10);                            // neck
  switch (L.topType) {
    case 'hoodie':
      k.torus(dk, 1.3, 0.35, [0, 3.05, -0.25], [0.5, 0, 0], 16);                         // hood around the neck
      k.box(dk, 1.0, 0.45, 0.12, [0, 1.95, 0.83]);                                       // front pocket
      for (const s of [-1, 1]) k.cyl(team, 0.07, 0.07, 0.6, [s * 0.2, 2.6, 0.85], null, 4);   // team drawstrings
      break;
    case 'jacket':
      k.box(dk, 0.08, 1.4, 0.05, [0, 2.3, 0.86]);                                        // zipper
      for (const s of [-1, 1]) k.box(team, 0.08, 1.35, 0.06, [s * 0.75, 2.3, 0.6], [0, s * 0.6, 0]);   // team stripes
      k.torus(dk, 1.15, 0.2, [0, 3.05, 0], null, 14);                                   // collar
      break;
    case 'tee':
      k.disc(team, 0.38, [0, 2.45, 0.87], [0, PI, 0], 16);                              // team logo
      break;
    case 'vest':
      for (let i = 0; i < 4; i++) k.torus(dk, 1.72 - i * 0.03, 0.09, [0, 1.85 + i * 0.32, 0], null, 18);   // puffer quilting
      k.box(team, 0.08, 1.3, 0.05, [0, 2.3, 0.88]);
      break;
    case 'jersey':
      k.box('#ffffff', 0.7, 0.55, 0.05, [0, 2.4, 0.88]);
      k.box(team, 0.5, 0.38, 0.06, [0, 2.4, 0.9]);
      for (const s of [-1, 1]) k.box('#ffffff', 0.1, 1.2, 0.05, [s * 0.72, 2.3, 0.62], [0, s * 0.6, 0]);
      break;
  }
  // Little axolotl tail peeking out the back.
  k.sphere(L.skin, 1.0, [0, 1.45, -1.05], [0.45, 0.4, 1.3], 10, [0.35, 0, 0]);
  k.sphere(shade(team, 0.3), 0.7, [0, 1.65, -1.25], [0.12, 0.6, 1.1], 8, [0.35, 0, 0]);
}

/** Glowing axolotl gill-frills in the team color, three on each side of the head. */
function gills(k, team, hy, scale = 1, z = -0.1) {
  const g = shade(team, 0.15), tip = shade(team, 0.45);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = 0.55 - i * 0.55;
    const base = [s * 1.0 * scale, hy + 0.25 * scale - i * 0.3 * scale, z - i * 0.15 * scale];
    const end = [s * (1.75 - i * 0.1) * scale, hy + (0.75 - i * 0.55) * scale + Math.sin(a) * 0.2, z - (0.3 + i * 0.35) * scale];
    limb(k, g, base, end, 0.16 * scale);
    for (let f = 1; f <= 3; f++) {                                                   // feathery fronds
      const t = f / 3.4, px = base[0] + (end[0] - base[0]) * t, py = base[1] + (end[1] - base[1]) * t, pz = base[2] + (end[2] - base[2]) * t;
      k.sphere(tip, 0.22 * scale, [px, py + 0.12 * scale, pz], [0.6, 1.3, 0.6], 6);
    }
    k.sphere(tip, 0.24 * scale, end, null, 6);
  }
}

function legsAndShoes(L, team) {
  for (const s of [-1, 1]) {
    const k = s < 0 ? RIG.footL : RIG.footR;
    RIG[s < 0 ? 'hipL' : 'hipR'] = [s * 0.45, 1.45, 0];
    k.cyl(L.pants, 0.55, 0.48, 1.15, [s * 0.45, 0.95, 0], null, 10);
    k.sphere(team, 0.85, [s * 0.45, 0.26, 0.15], [0.95, 0.6, 1.5], 10);            // team sneakers
    k.box('#ffffff', 0.72, 0.13, 1.2, [s * 0.45, 0.06, 0.15]);
    k.box('#ffffff', 0.42, 0.06, 0.06, [s * 0.45, 0.48, 0.55]);
  }
}

function armsAndHands(L) {
  const sleeve = L.topType === 'tee' || L.topType === 'jersey' ? L.skin : L.top;
  RIG.shoulderL = [-0.92, 2.9, 0]; RIG.shoulderR = [0.92, 2.9, 0];
  limb(RIG.armL, L.top, [-0.92, 2.9, 0], [-1.1, 2.35, 0.15], 0.5);
  limb(RIG.armL, sleeve, [-1.1, 2.35, 0.15], [-1.15, 1.75, 0.35], 0.42, L.skin);
  limb(RIG.armR, L.top, [0.92, 2.9, 0], [1.1, 2.4, 0.5], 0.5);
  limb(RIG.armR, sleeve, [1.1, 2.4, 0.5], HAND, 0.42, L.skin);
}

function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

// Holiday outfits (every teen shares proportions, so one placement fits all).
function addOutfit(k, L, outfit) {
  const hy = HEAD_Y + 1.0;
  if (outfit === 'santa') {
    const R = '#d7192b', W = '#ffffff';
    k.cyl(R, 0.9, 1.9, 1.2, [0, hy + 0.5, -0.1], [-0.15, 0, 0], 14);
    k.cyl(R, 0.12, 0.9, 1.0, [0, hy + 1.3, -0.5], [-1.0, 0, 0], 12);
    k.torus(W, 1.95, 0.4, [0, hy, -0.1], [-0.15, 0, 0], 18);
    k.sphere(W, 0.6, [0, hy + 1.45, -1.05], null, 8);
    k.torus(R, 1.4, 0.32, [0, 3.1, 0.05], null, 20);                                  // scarf
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.sphere(W, 0.32, [Math.cos(a) * 0.7, 3.1, 0.05 + Math.sin(a) * 0.7], null, 6); }
    k.box(R, 0.4, 0.9, 0.15, [0.35, 2.65, 0.75], [0.2, 0, 0.15]);
  } else if (outfit === 'party') {
    const G = '#ffd23f', P = '#7b5cff';
    for (let i = 0; i < 4; i++) {
      const d0 = 1.5 * (1 - i / 4), d1 = 1.5 * (1 - (i + 1) / 4);
      k.cyl(i % 2 ? P : G, d1, d0, 0.5, [0.3, hy + 0.15 + i * 0.5, 0.1], [0, 0, -0.25], 14);
    }
    k.sphere('#ff3fa4', 0.5, [0.8, hy + 2.05, 0.1], null, 8);
  }
}

function partyGlasses(k, eyes) {
  for (const e of eyes) {
    k.torus('#ffd23f', 0.8, 0.1, [e.x, e.y, e.z + 0.24], [PI / 2, 0, 0], 14);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.cyl('#ffd23f', 0, 0.14, 0.3, [e.x + Math.cos(a) * 0.5, e.y + Math.sin(a) * 0.5, e.z + 0.24], [0, 0, a - PI / 2], 4); }
  }
}

/** Build a character. Returns nodes to animate. */
export function buildPuppet(scene, { char, teamColor, gear, id, material, outfit }) {
  const L = LOOKS[char] || LOOKS.kai;
  const root = new B.TransformNode('pup' + id, scene);
  const tilt = new B.TransformNode('tilt' + id, scene); tilt.parent = root;
  if (L.build) tilt.scaling.set(L.build, 1, L.build);
  const k = new Kit(scene, tilt);
  const jawPivot = new B.TransformNode('jaw' + id, scene); jawPivot.parent = tilt;
  const kj = new Kit(scene, jawPivot);
  RIG = { armL: new Kit(scene, tilt), armR: new Kit(scene, tilt), footL: new Kit(scene, tilt), footR: new Kit(scene, tilt) };
  const rig = RIG;

  top(k, L, teamColor);
  k.sphere(L.skin, HEAD_D, [0, HEAD_Y, 0], [1, 0.97, 0.95], 16);                      // head
  k.sphere(L.skin, 1.2, [0, HEAD_Y - 0.55, 0.45], [1.05, 0.7, 0.9], 12);               // soft anime chin
  eye(k, -0.43, HEAD_Y - 0.02, 0.85, L, -1);
  eye(k, 0.43, HEAD_Y - 0.02, 0.85, L, 1);
  for (const s of [-1, 1]) k.disc('#ff9fb6', 0.19, [s * 0.72, HEAD_Y - 0.4, 0.9], [0, PI + s * 0.55, 0], 12);   // blush
  for (const s of [-1, 1]) k.box(shade(L.hair, -0.35), 0.38, 0.07, 0.06, [s * 0.43, HEAD_Y + 0.62, 0.95], [0, 0, s * -0.12]);   // brows
  k.sphere(shade(L.skin, -0.12), 0.12, [0, HEAD_Y - 0.15, 1.08], null, 6);              // tiny nose
  hair(k, L);
  gills(k, teamColor, HEAD_Y);
  accessory(k, L);
  // Small anime mouth with a hinged lower lip that opens when firing.
  const mouth = { y: HEAD_Y - 0.48, z: 0.98, w: 0.2 };
  k.sphere(MOUTH, mouth.w * 2, [0, mouth.y, mouth.z - 0.05], [1, 0.4, 0.4], 10);
  jawPivot.position.set(0, mouth.y - 0.03, mouth.z - 0.3);
  kj.sphere(L.skin, 0.55, [0, -0.04, 0.32], [1, 0.35, 0.5], 8);
  kj.sphere(TONGUE, 0.25, [0, 0.03, 0.34], [1, 0.4, 0.6], 6);

  legsAndShoes(L, teamColor);
  armsAndHands(L);
  buildGear(rig.armR, gear, teamColor, HAND, k);
  RIG = null;
  if (outfit) addOutfit(k, L, outfit);
  if (outfit === 'party' && k.eyes?.length) partyGlasses(k, k.eyes.slice(0, 2));

  const body = k.merge('body' + id, material);
  const jawMesh = kj.merge('jawm' + id, material);
  const limbMesh = (kit, name, pivot) => { const m = kit.merge(name + id, material); if (m && pivot) m.setPivotPoint(new B.Vector3(...pivot)); return m; };
  const limbs = {
    armL: limbMesh(rig.armL, 'armL', rig.shoulderL), armR: limbMesh(rig.armR, 'armR', rig.shoulderR),
    footL: limbMesh(rig.footL, 'footL', rig.hipL), footR: limbMesh(rig.footR, 'footR', rig.hipR),
  };

  // Swim form: a glowing axolotl in the team color with the teen's hair color on its head.
  const newtNode = new B.TransformNode('newt' + id, scene); newtNode.parent = root;
  const kn = new Kit(scene, newtNode);
  kn.sphere(teamColor, 2.2, [0, 0.55, 0.1], [0.85, 0.42, 1.25], 12);                     // body
  kn.sphere(teamColor, 1.7, [0, 0.7, 1.25], [1.05, 0.6, 0.85], 12);                      // wide axolotl head
  kn.sphere(shade(teamColor, 0.4), 1.2, [0, 0.4, 0.4], [0.7, 0.25, 1.2], 8);             // glowing belly
  kn.sphere(L.hair, 0.8, [0, 1.05, 1.1], [1, 0.35, 0.8], 8);                              // hair-color spot
  kn.sphere(teamColor, 1.4, [0, 0.55, -1.35], [0.25, 0.55, 1.4], 8);                      // tail fin
  for (const [x, zz] of [[-0.75, 0.75], [0.75, 0.75], [-0.7, -0.6], [0.7, -0.6]]) kn.sphere(shade(teamColor, -0.15), 0.42, [x, 0.22, zz], [1, 0.5, 1.2], 6);
  gills(kn, teamColor, 0.85, 0.55, 1.15);
  for (const s of [-1, 1]) { kn.sphere('#111', 0.24, [s * 0.5, 0.95, 1.8], null, 6); kn.sphere('#fff', 0.08, [s * 0.47, 1.0, 1.9], null, 4); }
  kn.torus(MOUTH, 0.55, 0.06, [0, 0.6, 2.0], [PI / 2 - 0.4, 0, 0], 10);                // happy smile
  if (outfit === 'santa') { kn.cyl('#d7192b', 0, 0.75, 0.85, [0, 1.45, 1.2], [-0.3, 0, 0], 10); kn.sphere('#fff', 0.28, [0, 1.85, 1.0], null, 6); }
  if (outfit === 'party') { kn.cyl('#ffd23f', 0, 0.75, 0.95, [0, 1.5, 1.2], [-0.3, 0, 0], 10); kn.sphere('#ff3fa4', 0.28, [0, 1.95, 1.05], null, 6); }
  const newtMesh = kn.merge('newtm' + id, material);
  newtNode.setEnabled(false);

  // Submerged: just the eyes and gill tips poking out of the ink.
  const subNode = new B.TransformNode('sub' + id, scene); subNode.parent = root;
  const ks = new Kit(scene, subNode);
  for (const s of [-1, 1]) { ks.sphere('#111', 0.3, [s * 0.35, 0.15, 0.3], null, 6); ks.sphere('#fff', 0.1, [s * 0.32, 0.22, 0.42], null, 4); ks.sphere(shade(teamColor, 0.45), 0.25, [s * 0.75, 0.12, -0.1], null, 6); }
  const subMesh = ks.merge('subm' + id, material);
  subNode.setEnabled(false);

  return { root, tilt, body, jawPivot, jawMesh, newtNode, newtMesh, subNode, subMesh, limbs, char, seed: hashStr(id + char) };
}

/** The paint tools: squirt pistol, pump soaker, tank blaster, roller, brush, bucket. */
export function buildGear(k, gear, teamColor, at, kBody = k) {
  const [x, y, z] = at;
  if (gear === 'pistol') {
    k.box('#ffd23f', 0.35, 0.4, 0.9, [x, y, z + 0.2]);
    k.box('#ffd23f', 0.3, 0.55, 0.3, [x, y - 0.35, z - 0.1], [0.3, 0, 0]);
    k.cyl(teamColor, 0.18, 0.22, 0.4, [x, y + 0.3, z + 0.1]);
    k.cyl('#ff4d6d', 0.12, 0.12, 0.3, [x, y + 0.05, z + 0.75], [PI / 2, 0, 0], 6);
  } else if (gear === 'soaker') {
    k.box('#2e9cff', 0.4, 0.45, 1.8, [x, y, z + 0.5]);
    k.cyl('#ff9f1c', 0.32, 0.32, 0.7, [x, y - 0.15, z + 0.8], [PI / 2, 0, 0], 10);
    k.cyl(teamColor, 0.6, 0.6, 0.8, [x, y + 0.45, z + 0.1], [PI / 2, 0, 0], 12);
    k.cyl('#ffffff', 0.15, 0.15, 0.4, [x, y + 0.05, z + 1.5], [PI / 2, 0, 0], 6);
  } else if (gear === 'tank') {
    kBody.cyl(teamColor, 0.9, 0.9, 1.6, [0, 2.4, -1.0], null, 12);                    // backpack tank on the body
    kBody.cyl('#9aa0aa', 0.95, 0.95, 0.15, [0, 3.15, -1.0], null, 12);
    k.box('#9b5de5', 0.35, 0.35, 1.4, [x, y, z + 0.3]);
    k.cyl('#ffffff', 0.18, 0.18, 0.4, [x, y, z + 1.1], [PI / 2, 0, 0], 6);
  } else if (gear === 'roller') {
    k.cyl('#8b5a2b', 0.12, 0.12, 2.0, [x, y - 0.3, z + 0.7], [1.0, 0, 0], 6);
    k.cyl(teamColor, 0.7, 0.7, 2.2, [x - 0.2, 0.4, z + 1.6], [0, 0, PI / 2], 12);
    k.box('#bbbbbb', 0.08, 0.08, 1.1, [x - 0.2, 0.75, z + 1.2], [0.4, 0, 0]);
  } else if (gear === 'brush') {
    k.cyl('#c4813d', 0.14, 0.18, 1.6, [x, y, z + 0.4], [PI / 2 - 0.3, 0, 0], 6);
    k.box('#cfcfd6', 0.55, 0.3, 0.35, [x, y + 0.25, z + 1.2], [-0.3, 0, 0]);
    k.box(teamColor, 0.6, 0.35, 0.5, [x, y + 0.35, z + 1.55], [-0.3, 0, 0]);
  } else if (gear === 'bucket') {
    k.cyl('#c9ccd6', 1.0, 0.8, 0.9, [x, y - 0.1, z + 0.3], null, 12);
    k.cyl(teamColor, 0.92, 0.92, 0.05, [x, y + 0.33, z + 0.3], null, 12);
    k.torus('#555555', 0.9, 0.05, [x, y + 0.5, z + 0.3], [0, 0, PI / 2], 10);
  }
}

/** Rideable Mecha-Frog special. */
export function buildFrog(scene, teamColor, material) {
  const node = new B.TransformNode('frog', scene);
  const k = new Kit(scene, node);
  k.sphere('#6aa84f', 4.2, [0, 1.6, 0], [1, 0.7, 1.1], 12);
  k.sphere('#a8d08d', 3.0, [0, 1.3, 0.8], [1, 0.6, 0.8], 10);
  for (const s of [-1, 1]) {
    k.sphere('#4f7d3a', 1.8, [s * 2.0, 0.7, -0.6], [0.8, 0.6, 1.4], 8);
    k.sphere('#d8b04a', 1.7, [s * 1.0, 3.0, 1.0], null, 10);
    k.sphere('#fbfbf3', 1.3, [s * 1.0, 3.05, 1.35], null, 10);
    k.sphere('#121212', 0.5, [s * 1.0, 3.1, 1.95], null, 6);
  }
  k.box(teamColor, 3.6, 0.3, 0.3, [0, 1.9, 2.0]);
  for (const bx of [-1.2, -0.4, 0.4, 1.2]) k.sphere('#d8b04a', 0.25, [bx, 1.9, 2.18], null, 5);
  k.torus('#2b3d1f', 2.4, 0.12, [0, 1.35, 1.7], [0, 0, 0], 16);
  k.merge('frogm', material);
  return node;
}
