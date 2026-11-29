// 3D cartoon characters: an original undersea cast with solid, glossy,
// rubbery bodies. Each character = one merged body mesh (1 draw call) plus a
// hinged jaw mesh that flaps open when firing.
/* global BABYLON */
import { Kit } from './materials.js';
const B = BABYLON;
const PI = Math.PI;

const MOUTH = '#3b0a12';
const TONGUE = '#ff6b81';
const EYE = '#ffffff';

// Main color per character (used for the swim-form blob tint & UI).
export const CHAR_COLORS = {
  clownfish: '#ff7a1a', hermit: '#e8452c', octopus: '#9b5de5', blobfish: '#f7a1b5', narwhal: '#7d9fc4',
  puffer: '#ffd23f', cucumber: '#7a8f3a', turtle: '#4caf6a', jelly: '#ff8fd8', manatee: '#9a8f86',
};

function eye(k, x, y, z, d, opts = {}) {
  (k.eyes ||= []).push({ x, y, z, d });
  k.sphere(EYE, d, [x, y, z], null, 12);
  const pz = z + d * 0.42;
  k.sphere('#111111', d * (opts.pupil || 0.45), [x + (opts.px || 0), y + (opts.py || 0), pz], [1, 1, 0.45], 10);
  k.sphere('#ffffff', d * 0.14, [x - d * 0.1 + (opts.px || 0), y + d * 0.14 + (opts.py || 0), pz + d * 0.06], null, 4);
  if (opts.lid) { // droopy half-lid
    const lid = B.MeshBuilder.CreateSphere('lid', { diameter: d * 1.06, segments: 10, slice: 0.5 }, k.scene);
    lid.position.set(x, y, z); lid.rotation.x = -opts.lid;
    k._place(lid, opts.lidColor);
  }
}

// While a character is being built, arms and feet go into their own meshes
// (RIG) so they can swing and step independently of the body.
let RIG = null;

function sneakers(k, team, sole = '#ffffff', spread = 0.55, legColor = null) {
  for (const s of [-1, 1]) {
    const kk = RIG ? (s < 0 ? RIG.footL : RIG.footR) : k;
    if (RIG) RIG[s < 0 ? 'hipL' : 'hipR'] = [s * spread, legColor ? 0.95 : 0.6, 0.1];
    if (legColor) kk.cyl(legColor, 0.32, 0.32, 0.7, [s * spread, 0.55, 0], null, 8);
    kk.sphere(team, 0.95, [s * spread, 0.28, 0.2], [0.9, 0.55, 1.45], 10);
    kk.box(sole, 0.75, 0.12, 1.25, [s * spread, 0.06, 0.2]);
    kk.box('#ffffff', 0.5, 0.06, 0.06, [s * spread, 0.5, 0.6]); // laces
  }
}

/** A stubby arm from shoulder to hand, ending in a mitt/fin. */
function arm(k, color, from, to, thick = 0.38, hand = null) {
  if (RIG) { const left = from[0] < 0; k = left ? RIG.armL : RIG.armR; RIG[left ? 'shoulderL' : 'shoulderR'] = from; }
  const a = new B.Vector3(...from), b = new B.Vector3(...to);
  const mid = a.add(b).scale(0.5);
  const len = B.Vector3.Distance(a, b);
  const m = k.cyl(color, thick, thick, len, [mid.x, mid.y, mid.z], null, 8);
  const dir = b.subtract(a).normalize();
  const up = new B.Vector3(0, 1, 0);
  const axis = B.Vector3.Cross(up, dir);
  const ang = Math.acos(Math.max(-1, Math.min(1, B.Vector3.Dot(up, dir))));
  if (axis.length() > 1e-4) m.rotationQuaternion = B.Quaternion.RotationAxis(axis.normalize(), ang);
  k.sphere(hand || color, thick * 1.5, to, null, 8);
}

const HAND = [1.25, 1.75, 1.6]; // where the gear is held (same for everyone)

// Where holiday outfits sit on each character: hat [x, y, z, scale, tilt], scarf [y, diameter, z].
const OUTFIT_ANCHORS = {
  clownfish: { hat: [0, 3.65, 0.25, 1.0, -0.15], scarf: [1.75, 2.2, 0.05] },
  hermit:    { hat: [0.15, 4.2, -0.3, 1.0, 0.35], scarf: [2.55, 1.9, 0.75] },
  octopus:   { hat: [0, 4.5, -0.2, 1.15, -0.1], scarf: [1.85, 2.3, 0] },
  blobfish:  { hat: [0, 3.25, 0, 1.15, -0.1], scarf: [1.0, 2.6, 0.25] },
  narwhal:   { hat: [-0.55, 3.7, 0.0, 0.95, 0.4], scarf: [1.6, 2.4, 0.05] },
  puffer:    { hat: [0, 3.75, 0, 1.05, -0.12], scarf: [1.25, 2.3, 0.1] },
  cucumber:  { hat: [0, 4.35, 0, 0.95, -0.1], scarf: [2.85, 2.35, 0] },
  turtle:    { hat: [0, 4.2, 0.55, 0.9, -0.15], scarf: [2.9, 1.6, 0.45] },
  jelly:     { hat: [0, 4.0, 0, 1.1, -0.1], scarf: [2.2, 3.2, 0] },
  manatee:   { hat: [0, 4.4, 0.3, 1.0, -0.15], scarf: [2.85, 2.4, 0.3] },
};

/** Holiday outfits (see shared/events.js). */
function addOutfit(k, char, outfit) {
  const a = OUTFIT_ANCHORS[char] || OUTFIT_ANCHORS.clownfish;
  if (outfit === 'santa') {
    const [x, y, z, sc, tilt] = a.hat;
    const R = '#d7192b', W = '#ffffff';
    // Floppy Santa hat: two cones + fur brim + pom-pom.
    k.cyl(R, 0.9 * sc, 1.75 * sc, 1.1 * sc, [x, y + 0.5 * sc, z], [tilt, 0, 0], 14);
    k.cyl(R, 0.12 * sc, 0.9 * sc, 0.9 * sc, [x, y + 1.25 * sc, z - 0.35 * sc], [tilt - 0.9, 0, 0], 12);
    k.torus(W, 1.75 * sc, 0.38 * sc, [x, y, z], [tilt, 0, 0], 18);
    k.sphere(W, 0.55 * sc, [x, y + 1.45 * sc, z - 0.85 * sc], null, 8);
    // Red & white striped scarf.
    const [ny, nd, nz] = a.scarf;
    k.torus(R, nd, 0.34, [0, ny, nz], null, 20);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      k.sphere(W, 0.36, [Math.cos(ang) * nd / 2, ny, nz + Math.sin(ang) * nd / 2], [1, 0.9, 1], 6);
    }
    k.box(R, 0.45, 1.0, 0.16, [nd * 0.25, ny - 0.5, nz + nd * 0.45], [0.2, 0, 0.15]);
    k.box(W, 0.46, 0.14, 0.17, [nd * 0.25, ny - 0.75, nz + nd * 0.47], [0.2, 0, 0.15]);
  } else if (outfit === 'party') {
    const [x, y, z, sc, tilt] = a.hat;
    const G = '#ffd23f', P = '#7b5cff';
    // Striped cone party hat with a tinsel pom.
    for (let i = 0; i < 4; i++) {
      const d0 = 1.5 * sc * (1 - i / 4), d1 = 1.5 * sc * (1 - (i + 1) / 4);
      k.cyl(i % 2 ? P : G, d1, d0, 0.5 * sc, [x, y + (0.25 + i * 0.5) * sc, z], [tilt, 0, 0], 14);
    }
    k.sphere('#ff3fa4', 0.5 * sc, [x, y + 2.1 * sc, z - 0.25 * sc * Math.sign(-tilt || 1)], null, 8);
    for (let i = 0; i < 6; i++) k.cyl('#c0c0c0', 0.02, 0.06, 0.5 * sc, [x, y + 2.25 * sc, z], [Math.cos(i) * 0.9, 0, Math.sin(i) * 0.9], 4);
    k.cyl('#ffffff', 0.04, 0.04, 1.6 * sc, [x - 0.6 * sc, y - 0.4, z + 0.4], [0.2, 0, 0.5], 4); // elastic strap
  }
}

/** Novelty New Year glasses, placed over the eyes. */
function partyGlasses(k, eyes) {
  for (const e of eyes) {
    k.torus('#ffd23f', e.d * 1.25, 0.12, [e.x, e.y, e.z + e.d * 0.5], [Math.PI / 2, 0, 0], 14);
    k.cyl('#7b5cff', e.d * 1.15, e.d * 1.15, 0.05, [e.x, e.y, e.z + e.d * 0.5], [Math.PI / 2, 0, 0], 14);
    for (let i = 0; i < 5; i++) {                      // star points sparkle around each lens
      const a = (i / 5) * Math.PI * 2;
      k.cyl('#ffd23f', 0, 0.16, 0.35, [e.x + Math.cos(a) * e.d * 0.75, e.y + Math.sin(a) * e.d * 0.75, e.z + e.d * 0.5], [0, 0, a - Math.PI / 2], 4);
    }
  }
  if (eyes.length === 2) k.box('#ffd23f', Math.abs(eyes[1].x - eyes[0].x) - eyes[0].d, 0.1, 0.1, [(eyes[0].x + eyes[1].x) / 2, eyes[0].y, eyes[0].z + eyes[0].d * 0.5]);
}

// Each builder adds body parts to k and jaw parts to kj (jaw pivot sits at the
// back of the mouth). Returns the mouth { y, z, w }.
const CHARS = {
  clownfish(k, kj, t) {
    const o = '#ff7a1a', w = '#ffffff', blk = '#1a1a1a';
    k.sphere(o, 3.0, [0, 2.3, 0], [0.85, 1.05, 1.0], 14);
    for (const [y, sc] of [[3.05, 0.78], [2.15, 0.99], [1.3, 0.8]]) {   // white stripes, black edges
      k.cyl(blk, 3.08 * sc, 3.08 * sc, 0.34, [0, y, 0], null, 18).scaling.x = 0.86;
      k.cyl(w, 3.14 * sc, 3.14 * sc, 0.24, [0, y, 0], null, 18).scaling.x = 0.86;
    }
    k.sphere(o, 1.6, [0, 4.0, -0.4], [0.25, 0.8, 1.2], 8);                 // dorsal fin
    k.sphere(o, 1.8, [0, 2.0, -1.65], [0.25, 1.0, 0.7], 8, [0.4, 0, 0]);    // tail fin
    k.box('#5ec8ff', 1.1, 1.0, 0.5, [0, 2.4, -1.35]);                       // tiny backpack
    k.box('#ffe14d', 0.2, 0.9, 0.12, [-0.4, 2.6, -1.1]);
    eye(k, -0.5, 3.0, 1.05, 0.9); eye(k, 0.5, 3.0, 1.05, 0.9);
    arm(k, o, [-1.15, 2.2, 0.2], [-1.6, 1.5, 0.6], 0.3, blk);
    arm(k, o, [1.1, 2.2, 0.3], HAND, 0.3, blk);
    sneakers(k, t, '#fff', 0.5, o);
    kj.sphere(o, 1.1, [0, 0, 0.55], [1, 0.45, 0.9], 10);
    return { y: 2.3, z: 1.05, w: 0.55 };
  },
  hermit(k, kj, t) {
    const red = '#e8452c';
    k.cyl('#d81e3c', 2.3, 2.3, 3.0, [0, 2.6, -0.7], [0.35, 0, 0.15], 18);       // dented soda can
    k.cyl('#c9ccd6', 2.32, 2.32, 0.18, [0, 4.05, -0.18], [0.35, 0, 0.15], 18);
    k.cyl('#ffffff', 2.34, 2.34, 0.5, [0, 2.7, -0.7], [0.35, 0, 0.15], 18);      // label band
    k.sphere('#a8152c', 0.9, [0.95, 2.3, -0.3], [0.4, 1, 1], 6);                  // dent
    k.torus('#c9ccd6', 0.5, 0.08, [0.2, 4.25, 0.1], [0.35, 0, 0.15], 10);         // pull tab
    k.sphere(red, 2.0, [0, 1.9, 0.75], [1.1, 0.85, 0.9], 12);                     // crab peeking out
    for (const s of [-1, 1]) {
      k.cyl(red, 0.18, 0.18, 1.2, [s * 0.45, 3.0, 1.0], [0, 0, s * -0.2], 6);    // eye stalks
      eye(k, s * 0.55, 3.65, 1.0, 0.75);
      for (let l = 0; l < 3; l++) k.cyl(red, 0.18, 0.12, 1.0, [s * (1.05 + l * 0.05), 0.6, 0.9 - l * 0.4], [0, 0, s * 0.8], 5);
    }
    arm(k, red, [-1.0, 1.9, 0.9], [-1.7, 1.6, 1.4], 0.32);
    k.sphere(red, 1.0, [-1.8, 1.65, 1.6], [0.8, 0.6, 1.2], 8);                     // small claw
    arm(k, red, [1.0, 1.9, 0.9], HAND, 0.36);
    k.sphere(red, 1.5, [1.4, 1.8, 2.1], [0.9, 0.7, 1.2], 10);                      // big claw
    kj.sphere(red, 1.0, [0, 0, 0.5], [1.1, 0.4, 0.8], 8);
    return { y: 1.85, z: 1.55, w: 0.5 };
  },
  octopus(k, kj, t) {
    const p = '#9b5de5', pl = '#c9a7ff';
    k.sphere(p, 3.2, [0, 3.0, -0.2], [1, 1.1, 1], 14);                             // big head
    for (let i = 0; i < 6; i++) k.sphere(pl, 0.35, [-0.9 + (i % 3) * 0.9, 3.6 + Math.floor(i / 3) * 0.6, 1.1], null, 6);
    k.torus('#222222', 3.3, 0.18, [0, 3.2, -0.2], [0, 0, PI / 2], 20);           // headphones
    for (const s of [-1, 1]) { k.cyl(t, 0.9, 0.9, 0.45, [s * 1.65, 3.0, -0.2], [0, 0, PI / 2], 14); k.cyl('#111', 0.95, 0.95, 0.1, [s * 1.9, 3.0, -0.2], [0, 0, PI / 2], 14); }
    for (let i = 0; i < 6; i++) {                                                   // tentacles (+2 arms)
      const a = (i / 6) * PI * 2 + 0.5;
      const x = Math.cos(a) * 0.9, z = Math.sin(a) * 0.7;
      k.cyl(p, 0.55, 0.25, 1.6, [x * 1.2, 0.8, z * 1.2 - 0.2], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], 8);
      k.sphere(p, 0.4, [x * 1.7, 0.15, z * 1.7 - 0.2], null, 6);
    }
    eye(k, -0.55, 3.15, 1.15, 1.0); eye(k, 0.55, 3.15, 1.15, 1.0);
    arm(k, p, [-1.1, 1.9, 0.3], [-1.8, 1.3, 0.8], 0.4, p);
    arm(k, p, [1.0, 1.9, 0.5], HAND, 0.4, p);
    kj.sphere(pl, 0.8, [0, 0, 0.4], [1, 0.5, 0.8], 8);
    return { y: 2.3, z: 1.35, w: 0.45 };
  },
  blobfish(k, kj, t) {
    const pk = '#f7a1b5';
    k.sphere(pk, 3.3, [0, 2.0, 0], [1, 0.85, 0.95], 14);                           // saggy blob
    k.sphere(pk, 2.0, [0, 1.15, 0.3], [1.3, 0.6, 1.0], 10);                        // jowls
    k.sphere('#f28aa3', 1.3, [0, 2.2, 1.45], [1, 1.1, 0.8], 10);                    // droopy nose
    eye(k, -0.75, 2.75, 1.05, 0.85, { lid: 0.5, lidColor: pk, py: -0.08 });
    eye(k, 0.75, 2.75, 1.05, 0.85, { lid: 0.5, lidColor: pk, py: -0.08 });
    k.box('#7a4a5a', 0.45, 0.08, 0.08, [-0.75, 3.3, 1.2], [0, 0, -0.3]);           // sad brows
    k.box('#7a4a5a', 0.45, 0.08, 0.08, [0.75, 3.3, 1.2], [0, 0, 0.3]);
    arm(k, pk, [-1.3, 1.8, 0.3], [-1.75, 1.2, 0.7], 0.34);
    arm(k, pk, [1.3, 1.8, 0.5], HAND, 0.34);
    sneakers(k, t, '#fff', 0.6);
    kj.sphere(pk, 1.3, [0, -0.05, 0.45], [1, 0.4, 0.7], 10);
    return { y: 1.55, z: 1.45, w: 0.65 };
  },
  narwhal(k, kj, t) {
    const b = '#7d9fc4', w = '#e8f0fa';
    k.sphere(b, 3.0, [0, 2.3, 0], [0.95, 1.1, 1.0], 14);
    k.sphere(w, 2.2, [0, 1.9, 0.55], [0.9, 1.0, 0.7], 12);                          // belly
    for (let i = 0; i < 5; i++) k.sphere('#5c7da3', 0.3, [-0.9 + i * 0.45, 3.4 - (i % 2) * 0.3, 0.9], null, 5);
    k.cyl('#fff4d6', 0.05, 0.38, 2.4, [0, 4.4, 1.2], [0.75, 0, 0], 10);             // spiral horn
    for (let i = 0; i < 5; i++) k.torus('#e8d7aa', 0.33 - i * 0.05, 0.05, [0, 3.85 + i * 0.33, 0.75 + i * 0.3], [0.75, 0, 0], 10);
    k.sphere(b, 1.6, [0, 1.6, -1.6], [1.4, 0.25, 0.7], 8);                          // tail flukes
    eye(k, -0.55, 2.95, 1.1, 0.8); eye(k, 0.55, 2.95, 1.1, 0.8);
    arm(k, b, [-1.25, 2.1, 0.2], [-1.75, 1.5, 0.6], 0.32);
    arm(k, b, [1.2, 2.1, 0.4], HAND, 0.32);
    sneakers(k, t, '#fff', 0.5, b);
    kj.sphere(w, 1.0, [0, 0, 0.5], [1, 0.4, 0.8], 8);
    return { y: 2.3, z: 1.35, w: 0.5 };
  },
  puffer(k, kj, t) {
    const y = '#ffd23f';
    k.sphere(y, 3.0, [0, 2.4, 0], null, 14);
    for (let i = 0; i < 26; i++) {                                                  // spikes
      const phi = Math.acos(1 - 2 * (i + 0.5) / 26), th = PI * (1 + Math.sqrt(5)) * i;
      const dx = Math.sin(phi) * Math.cos(th), dy = Math.cos(phi), dz = Math.sin(phi) * Math.sin(th);
      if (dz > 0.6) continue; // keep the face clear
      const c = k.cyl('#e0a800', 0, 0.22, 0.55, [dx * 1.6, 2.4 + dy * 1.6, dz * 1.6], null, 5);
      const dir = new B.Vector3(dx, dy, dz), up = new B.Vector3(0, 1, 0), ax = B.Vector3.Cross(up, dir);
      if (ax.length() > 1e-4) c.rotationQuaternion = B.Quaternion.RotationAxis(ax.normalize(), Math.acos(Math.max(-1, Math.min(1, dy))));
    }
    k.sphere('#fff3b0', 2.0, [0, 1.9, 0.75], [1, 0.8, 0.6], 10);                   // belly
    k.torus('#ff6b81', 1.0, 0.32, [0, 2.15, 1.45], [PI / 2, 0, 0], 14);              // big lips
    eye(k, -0.6, 3.05, 1.15, 0.95); eye(k, 0.6, 3.05, 1.15, 0.95);
    k.sphere(y, 1.0, [0, 2.4, -1.65], [0.25, 0.9, 0.7], 8);
    arm(k, y, [-1.4, 2.2, 0.2], [-1.85, 1.6, 0.6], 0.3);
    arm(k, y, [1.4, 2.2, 0.4], HAND, 0.3);
    sneakers(k, t, '#fff', 0.55, y);
    kj.torus('#ff6b81', 0.85, 0.28, [0, -0.05, 0.35], [PI / 2, 0, 0], 12);
    return { y: 2.15, z: 1.25, w: 0.4 };
  },
  cucumber(k, kj, t) {
    const g = '#7a8f3a', gl = '#9bb04f';
    k.cyl(g, 2.0, 2.3, 3.4, [0, 2.2, 0], null, 14);
    k.sphere(g, 2.0, [0, 3.9, 0], [1, 0.6, 1], 12);
    k.sphere(g, 2.3, [0, 0.5, 0], [1, 0.4, 1], 12);
    for (let i = 0; i < 18; i++) {                                                  // lumps
      const a = i * 2.4, yy = 0.9 + (i % 6) * 0.55;
      k.sphere(gl, 0.45, [Math.cos(a) * 1.08, yy, Math.sin(a) * 1.08], null, 5);
    }
    k.box('#111111', 0.8, 0.45, 0.12, [-0.45, 3.4, 1.1]);                          // sunglasses
    k.box('#111111', 0.8, 0.45, 0.12, [0.45, 3.4, 1.1]);
    k.box('#111111', 2.1, 0.1, 0.1, [0, 3.55, 1.1]);
    k.box('#55c1ff', 0.6, 0.12, 0.05, [-0.5, 3.5, 1.17], [0, 0, 0.3]);             // lens glint
    arm(k, g, [-1.0, 2.2, 0.2], [-1.5, 1.6, 0.6], 0.3);
    arm(k, g, [1.0, 2.2, 0.4], HAND, 0.3);
    sneakers(k, t, '#fff', 0.55);
    kj.sphere(gl, 0.9, [0, 0, 0.45], [1, 0.4, 0.8], 8);
    return { y: 2.7, z: 1.12, w: 0.45 };
  },
  turtle(k, kj, t) {
    const sh = '#2f7a46', skin = '#8fd18b';
    k.sphere(skin, 2.4, [0, 1.9, 0.2], [1, 1.1, 0.9], 12);
    k.sphere(sh, 3.3, [0, 2.3, -0.75], [1.0, 1.05, 0.7], 14);                       // shell
    const stickers = ['#ff3fa4', '#ffd23f', '#18c2ff', '#ffffff', '#ff7a00'];
    for (let i = 0; i < 6; i++) k.cyl(stickers[i % 5], 0.6, 0.6, 0.05, [-0.9 + (i % 3) * 0.9, 1.6 + Math.floor(i / 3) * 1.2, -1.85], [PI / 2, 0, 0], 10);
    for (let i = 0; i < 5; i++) k.cyl('#d9d2c0', 0.3, 0.4, 0.3, [1.0 - i * 0.5, 3.4 - (i % 2) * 0.4, -1.5], [PI / 2 - 0.5, 0, 0], 6); // barnacles
    k.sphere(skin, 1.9, [0, 3.45, 0.55], null, 12);                                 // head
    for (let i = 0; i < 3; i++) k.torus('#79bd76', 1.25 - i * 0.05, 0.09, [0, 2.75 + i * 0.12, 0.45], null, 12); // wrinkly neck
    eye(k, -0.45, 3.75, 1.3, 0.7, { lid: 0.35, lidColor: skin });
    eye(k, 0.45, 3.75, 1.3, 0.7, { lid: 0.35, lidColor: skin });
    for (const s of [-1, 1]) k.sphere('#ffffff', 0.55, [s * 0.5, 4.2, 1.15], [1.2, 0.45, 0.6], 6); // bushy brows
    arm(k, skin, [-1.05, 2.0, 0.4], [-1.55, 1.4, 0.8], 0.36);
    arm(k, skin, [1.0, 2.0, 0.5], HAND, 0.36);
    sneakers(k, t, '#fff', 0.55, skin);
    kj.sphere(skin, 0.9, [0, 0, 0.4], [1, 0.4, 0.8], 8);
    return { y: 3.3, z: 1.3, w: 0.42 };
  },
  jelly(k, kj, t) {
    const pk = '#ff8fd8', in_ = '#ffd1f1';
    const bell = B.MeshBuilder.CreateSphere('bell', { diameter: 3.2, segments: 14, slice: 0.55 }, k.scene);
    bell.position.set(0, 2.4, 0); bell.scaling.set(1, 1.1, 1);
    k._place(bell, pk);
    k.sphere(in_, 2.0, [0, 2.9, 0], [1, 0.7, 1], 10);                                // glowy core
    k.torus(pk, 3.0, 0.3, [0, 2.4, 0], null, 22);                                    // frilly rim
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2;
      k.cyl(i % 2 ? pk : in_, 0.18, 0.08, 1.9, [Math.cos(a) * 1.15, 1.35, Math.sin(a) * 1.15], [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2], 5);
    }
    eye(k, -0.5, 3.0, 1.35, 0.8); eye(k, 0.5, 3.0, 1.35, 0.8);
    arm(k, pk, [-1.1, 2.2, 0.4], [-1.6, 1.6, 0.8], 0.22);
    arm(k, pk, [1.1, 2.2, 0.5], HAND, 0.22);
    kj.sphere(in_, 0.8, [0, 0, 0.4], [1, 0.4, 0.8], 8);
    return { y: 2.5, z: 1.5, w: 0.4 };
  },
  manatee(k, kj, t) {
    const gr = '#9a8f86', lt = '#c2b8ae';
    k.sphere(gr, 3.4, [0, 2.0, 0], [1, 1.05, 0.95], 14);
    k.sphere(lt, 2.5, [0, 1.7, 0.6], [0.9, 0.9, 0.6], 12);                           // belly
    k.sphere(gr, 2.2, [0, 3.6, 0.3], [1, 0.9, 0.95], 12);                            // head
    k.sphere(lt, 1.4, [0, 3.35, 1.15], [1.1, 0.75, 0.7], 10);                        // whiskery snout
    for (let i = 0; i < 6; i++) k.sphere('#5d544c', 0.1, [-0.35 + (i % 3) * 0.35, 3.35 + Math.floor(i / 3) * 0.2, 1.6], null, 4);
    k.sphere('#5d544c', 0.25, [-0.2, 3.65, 1.45], null, 5); k.sphere('#5d544c', 0.25, [0.2, 3.65, 1.45], null, 5);
    eye(k, -0.6, 4.05, 1.0, 0.55); eye(k, 0.6, 4.05, 1.0, 0.55);
    k.torus('#ff5c8a', 3.6, 0.55, [0, 1.6, 0], null, 22);                            // floaty ring
    for (let i = 0; i < 4; i++) k.box('#ffffff', 0.5, 0.58, 0.58, [Math.cos(i * PI / 2) * 1.8, 1.6, Math.sin(i * PI / 2) * 1.8]);
    k.sphere(gr, 1.8, [0, 1.2, -1.8], [1, 0.25, 0.8], 8);                            // paddle tail
    arm(k, gr, [-1.45, 2.3, 0.3], [-1.9, 2.0, 0.8], 0.42);
    arm(k, gr, [1.4, 2.3, 0.5], HAND, 0.42);
    kj.sphere(lt, 1.0, [0, 0, 0.45], [1, 0.4, 0.8], 8);
    return { y: 3.0, z: 1.55, w: 0.5 };
  },
};

function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

/** Build a character. Returns nodes to animate. */
export function buildPuppet(scene, { char, teamColor, gear, id, material, outfit }) {
  const builder = CHARS[char] || CHARS.clownfish;
  const root = new B.TransformNode('pup' + id, scene);
  const tilt = new B.TransformNode('tilt' + id, scene); tilt.parent = root;
  const k = new Kit(scene, tilt);
  const jawPivot = new B.TransformNode('jaw' + id, scene); jawPivot.parent = tilt;
  const kj = new Kit(scene, jawPivot);
  RIG = { armL: new Kit(scene, tilt), armR: new Kit(scene, tilt), footL: new Kit(scene, tilt), footR: new Kit(scene, tilt) };
  const rig = RIG;

  const mouth = builder(k, kj, teamColor);
  k.sphere(MOUTH, mouth.w * 2, [0, mouth.y, mouth.z - 0.12], [1, 0.35, 0.5], 10);  // mouth opening
  jawPivot.position.set(0, mouth.y - 0.05, mouth.z - 0.5);
  kj.sphere(TONGUE, mouth.w * 1.2, [0, 0.08, 0.5], [1, 0.3, 0.8], 8);
  buildGear(rig.armR, gear, teamColor, HAND, k);
  RIG = null;
  if (outfit) addOutfit(k, char, outfit);
  if (outfit === 'party' && k.eyes?.length) partyGlasses(k, k.eyes.slice(0, 2));

  const body = k.merge('body' + id, material);
  const jawMesh = kj.merge('jawm' + id, material);
  // Limbs pivot at the shoulder / hip so they swing naturally.
  const limb = (kit, name, pivot) => {
    const m = kit.merge(name + id, material);
    if (m && pivot) m.setPivotPoint(new B.Vector3(...pivot));
    return m;
  };
  const limbs = {
    armL: limb(rig.armL, 'armL', rig.shoulderL), armR: limb(rig.armR, 'armR', rig.shoulderR || [1.0, 2.0, 0.4]),
    footL: limb(rig.footL, 'footL', rig.hipL), footR: limb(rig.footR, 'footR', rig.hipR),
  };

  // Slime form: a glossy goo blob in team color with the character's eyes & signature item.
  const newtNode = new B.TransformNode('newt' + id, scene); newtNode.parent = root;
  const kn = new Kit(scene, newtNode);
  kn.sphere(teamColor, 2.6, [0, 0.55, 0], [1, 0.4, 1.35], 12);
  kn.sphere(CHAR_COLORS[char] || '#ffffff', 1.6, [0, 0.8, 0.2], [0.9, 0.35, 1.1], 10);
  kn.sphere(teamColor, 1.2, [0, 0.4, -1.5], [0.6, 0.25, 1.2], 8);
  eye(kn, -0.35, 1.05, 1.0, 0.55); eye(kn, 0.35, 1.05, 1.0, 0.55);
  signature(kn, char);
  if (outfit === 'party') {
    kn.cyl('#ffd23f', 0, 0.8, 1.0, [0, 1.6, 0.3], [-0.3, 0, 0], 10);
    kn.sphere('#ff3fa4', 0.3, [0, 2.1, 0.15], null, 6);
  } else if (outfit === 'santa') {
    kn.cyl('#d7192b', 0, 0.8, 0.9, [0, 1.55, 0.3], [-0.3, 0, 0], 10);
    kn.torus('#ffffff', 0.8, 0.18, [0, 1.15, 0.42], [-0.3, 0, 0], 12);
    kn.sphere('#ffffff', 0.3, [0, 2.0, 0.1], null, 6);
  }
  const newtMesh = kn.merge('newtm' + id, material);
  newtNode.setEnabled(false);

  // Submerged: just eyes poking out of the paint.
  const subNode = new B.TransformNode('sub' + id, scene); subNode.parent = root;
  const ks = new Kit(scene, subNode);
  eye(ks, -0.32, 0.15, 0.3, 0.55); eye(ks, 0.32, 0.15, 0.3, 0.55);
  const subMesh = ks.merge('subm' + id, material);
  subNode.setEnabled(false);

  return { root, tilt, body, jawPivot, jawMesh, newtNode, newtMesh, subNode, subMesh, limbs, char, seed: hashStr(id + char) };
}

/** Tiny version of each character's signature item, worn in slime form. */
function signature(k, char) {
  switch (char) {
    case 'clownfish': k.box('#5ec8ff', 0.5, 0.4, 0.3, [0, 1.0, -0.6]); break;
    case 'hermit': k.cyl('#d81e3c', 0.7, 0.7, 0.8, [0, 1.0, -0.7], [0.5, 0, 0], 12); break;
    case 'octopus': k.torus('#222', 1.0, 0.08, [0, 1.15, 0.6], [0, 0, PI / 2], 14); break;
    case 'blobfish': k.sphere('#f28aa3', 0.5, [0, 0.95, 1.3], null, 8); break;
    case 'narwhal': k.cyl('#fff4d6', 0.03, 0.2, 1.2, [0, 1.3, 1.4], [0.9, 0, 0], 8); break;
    case 'puffer': for (let i = 0; i < 6; i++) k.cyl('#e0a800', 0, 0.15, 0.35, [Math.cos(i) * 0.8, 0.9, Math.sin(i) * 0.6 - 0.2], null, 4); break;
    case 'cucumber': k.box('#111', 0.9, 0.18, 0.06, [0, 1.15, 1.25]); break;
    case 'turtle': k.sphere('#2f7a46', 1.3, [0, 0.95, -0.3], [1, 0.4, 1], 10); break;
    case 'jelly': for (let i = 0; i < 4; i++) k.cyl('#ff8fd8', 0.08, 0.04, 0.8, [-0.45 + i * 0.3, 0.4, -1.4], [PI / 2, 0, 0], 4); break;
    case 'manatee': k.torus('#ff5c8a', 1.6, 0.18, [0, 0.6, 0], null, 14); break;
  }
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
    kBody.cyl(teamColor, 0.9, 0.9, 1.6, [0, 2.2, -1.5], null, 12);          // backpack tank stays on the body
    kBody.cyl('#9aa0aa', 0.95, 0.95, 0.15, [0, 2.95, -1.5], null, 12);
    k.torus('#333333', 1.4, 0.08, [x * 0.5, y + 0.4, -0.3], [PI / 2, 0, 0.6], 10);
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
