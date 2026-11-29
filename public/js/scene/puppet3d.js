// 3D felt-puppet animals, built from primitives.
// Body parts are merged into one mesh per puppet (1 draw call) and the hinged
// jaw is a second mesh so the mouth can flap open when firing.
/* global BABYLON */
import { Kit } from './materials.js';
const B = BABYLON;
const PI = Math.PI;

// Fur palettes per species: [main, light (muzzle/belly), dark (nose/accents)].
const FUR = {
  wolf:    ['#8d93a3', '#d9dbe2', '#3a3d47'],
  moose:   ['#7a5233', '#c9a27a', '#3b2516'],
  deer:    ['#c98a4b', '#f3dcc0', '#5a3a1e'],
  rabbit:  ['#e8e2d6', '#ffffff', '#ff9fb6'],
  bear:    ['#8a5a2b', '#e0b56a', '#3a2412'],
  raccoon: ['#8b8b92', '#e4e4e8', '#2b2b30'],
  pig:     ['#f4a7b9', '#ffd3dd', '#c96a82'],
  fox:     ['#e9772e', '#fff3e6', '#2b1a12'],
};
const ANTLER = '#e8d7b0';
const MOUTH = '#4a0d14';
const TONGUE = '#e8546a';
const EYE = '#fbfbf3';

export function furFor(char) { return FUR[char] || FUR.rabbit; }

function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

/** Build a puppet. Returns an object with nodes to animate. */
export function buildPuppet(scene, { char, team, teamColor, gear, id, material }) {
  const [fur, light, dark] = furFor(char);
  const root = new B.TransformNode('pup' + id, scene);
  const tilt = new B.TransformNode('tilt' + id, scene); tilt.parent = root;   // lean / waddle
  const seed = hashStr(id + char);
  const k = new Kit(scene, tilt);

  // --- Body & team jersey -------------------------------------------------
  k.sphere(fur, 2.5, [0, 1.55, 0], [1, 1.05, 0.92], 12);
  const jersey = B.MeshBuilder.CreateSphere('j', { diameter: 2.62, segments: 12, slice: 0.55 }, scene);
  jersey.rotation.x = PI; jersey.position.set(0, 1.5, 0); jersey.scaling.set(1, 1.0, 0.95);
  k._place(jersey, teamColor);
  k.torus(teamColor, 1.9, 0.38, [0, 2.55, 0], [0, 0, 0]);                       // scarf
  k.box(teamColor, 0.5, 0.9, 0.18, [0.55, 2.2, -0.85], [0.25, 0, 0.2]);          // scarf tail
  if (char === 'bear' || char === 'pig') k.sphere(light, 1.6, [0, 1.6, 0.55], [1, 1.1, 0.6], 10); // tubby belly
  if (char === 'fox') k.sphere(light, 1.3, [0, 2.2, 0.75], [1, 1, 0.5], 10);                    // white chest

  // Feet.
  for (const s of [-1, 1]) k.sphere(dark, 0.9, [s * 0.6, 0.25, 0.25], [1, 0.55, 1.4], 8);

  // --- Arms with puppet rods -------------------------------------------
  // Left arm hangs, right arm reaches forward holding the gear.
  k.cyl(fur, 0.42, 0.42, 1.5, [-1.25, 1.75, 0.1], [0.3, 0, -0.5], 8);
  k.sphere(light, 0.55, [-1.55, 1.2, 0.35], null, 8);
  k.cyl('#222222', 0.06, 0.06, 2.0, [-1.55, 0.25, 0.35], null, 5);               // the rod!
  k.cyl(fur, 0.42, 0.42, 1.6, [1.0, 1.9, 0.75], [1.2, 0, 0.35], 8);
  k.sphere(light, 0.55, [1.25, 1.65, 1.45], null, 8);
  k.cyl('#222222', 0.06, 0.06, 2.0, [1.25, 0.65, 1.45], null, 5);
  buildGear(k, gear, teamColor, [1.25, 1.75, 1.6]);

  // --- Head (upper half; the jaw is separate) -----------------------------
  const headY = 3.1;
  const upper = B.MeshBuilder.CreateSphere('h', { diameter: 2.4, segments: 12, slice: 0.5 }, scene);
  upper.position.set(0, headY, 0); upper.scaling.set(1.05, 0.95, 1);
  k._place(upper, fur);
  k.disc(MOUTH, 1.18, [0, headY - 0.01, 0.02], [PI / 2, 0, 0]);                  // roof of mouth

  // Snouts: upper half goes on the head, lower half on the jaw.
  const snout = { wolf: 1.1, fox: 1.0, moose: 0.9, deer: 0.6, bear: 0.55, pig: 0.35, raccoon: 0.5, rabbit: 0.2 }[char] ?? 0.3;
  if (snout > 0.3) {
    const sn = B.MeshBuilder.CreateSphere('sn', { diameter: 1.2, segments: 10, slice: 0.5 }, scene);
    sn.position.set(0, headY, 0.9 + snout * 0.5); sn.scaling.set(char === 'moose' ? 1.2 : 0.85, 0.75, 0.9 + snout);
    k._place(sn, char === 'bear' || char === 'raccoon' || char === 'fox' ? light : fur);
    k.disc(MOUTH, 0.55, [0, headY - 0.01, 0.9 + snout * 0.5], [PI / 2, 0, 0]);
  }
  const noseZ = 1.1 + snout * 1.05;
  // Noses.
  if (char === 'moose') k.sphere(dark, 1.0, [0, headY + 0.35, noseZ - 0.1], [1.3, 0.9, 0.9], 10);
  else if (char === 'pig') {
    k.cyl('#f08aa3', 0.95, 0.95, 0.5, [0, headY + 0.25, 1.25], [PI / 2, 0, 0], 14);
    for (const s of [-1, 1]) k.sphere('#7a2b3e', 0.22, [s * 0.18, headY + 0.25, 1.52], null, 6);
  } else if (char === 'rabbit') k.sphere(dark, 0.4, [0, headY + 0.45, 1.15], [1.2, 0.8, 1], 8);
  else k.sphere(dark, 0.5, [0, headY + 0.3, noseZ], [1.2, 0.9, 1], 8);

  // Raccoon bandit mask & wolf cheek fluff.
  if (char === 'raccoon') k.box(dark, 2.2, 0.45, 0.2, [0, headY + 0.85, 0.92], [-0.35, 0, 0]);
  if (char === 'wolf') for (const s of [-1, 1]) k.sphere(light, 0.7, [s * 1.05, headY + 0.1, 0.4], [0.7, 1, 1], 8);
  if (char === 'deer') for (let i = 0; i < 5; i++) k.sphere(light, 0.2, [-0.6 + i * 0.3, headY + 0.75 + (i % 2) * 0.15, 0.95], null, 5);

  // Ping-pong eyes up top (slightly different per puppet for personality).
  const eyeSize = 0.8 + (seed % 5) * 0.06;
  const gap = 0.42 + (seed % 3) * 0.06;
  const cross = (seed % 4 === 0) ? 0.08 : 0;
  for (const s of [-1, 1]) {
    const ex = s * gap, ey = headY + 1.0, ez = 0.55;
    k.sphere(EYE, eyeSize, [ex, ey, ez], null, 10);
    k.sphere('#121212', eyeSize * 0.4, [ex - s * cross, ey + 0.04, ez + eyeSize * 0.42], [1, 1, 0.5], 8);
    k.sphere('#ffffff', eyeSize * 0.13, [ex - s * cross - 0.08, ey + 0.16, ez + eyeSize * 0.5], null, 4);
    // Felt brows.
    const tiltB = ((seed >> 3) % 3 - 1) * 0.25;
    k.box(dark, 0.6, 0.12, 0.12, [ex, ey + eyeSize * 0.55 + 0.05, ez + 0.2], [0, 0, s * tiltB]);
  }

  // Ears / antlers.
  buildEars(k, char, fur, light, dark, headY, seed);
  // Tails.
  buildTail(k, char, fur, light, dark);

  const body = k.merge('body' + id, material);
  body.parent = tilt;

  // --- Jaw (separate mesh so it can flap) ---------------------------------
  const jawPivot = new B.TransformNode('jaw' + id, scene);
  jawPivot.parent = tilt;
  jawPivot.position.set(0, headY, -0.7);
  const kj = new Kit(scene, jawPivot);
  const jaw = B.MeshBuilder.CreateSphere('jw', { diameter: 2.25, segments: 12, slice: 0.5 }, scene);
  jaw.rotation.x = PI; jaw.position.set(0, 0, 0.7); jaw.scaling.set(1, 0.55, 0.98);
  kj._place(jaw, char === 'wolf' || char === 'bear' || char === 'fox' || char === 'raccoon' ? light : fur);
  kj.disc(MOUTH, 1.08, [0, 0.01, 0.7], [-PI / 2, 0, 0]);
  kj.sphere(TONGUE, 1.0, [0, 0.05, 0.95], [1, 0.25, 1.1], 8);
  if (snout > 0.3) {
    const js = B.MeshBuilder.CreateSphere('js', { diameter: 1.1, segments: 10, slice: 0.5 }, scene);
    js.rotation.x = PI; js.position.set(0, 0, 1.6 + snout * 0.5); js.scaling.set(char === 'moose' ? 1.1 : 0.8, 0.5, 0.9 + snout);
    kj._place(js, light);
  }
  if (char === 'rabbit') for (const s of [-1, 1]) kj.box('#ffffff', 0.28, 0.4, 0.1, [s * 0.15, 0.15, 1.75]);
  if (char === 'wolf' || char === 'fox') for (const s of [-1, 1]) kj.cyl('#ffffff', 0, 0.16, 0.3, [s * 0.35, 0.18, 1.5 + snout * 0.6], null, 5);
  if (char === 'moose') kj.sphere(fur, 0.6, [0, -0.75, 0.9], [0.8, 1.4, 0.8], 8); // dangly chin bell
  const jawMesh = kj.merge('jawm' + id, material);
  jawMesh.parent = jawPivot;

  // --- Slime-Newt form (with a hint of the animal) ------------------------
  const newtNode = new B.TransformNode('newt' + id, scene); newtNode.parent = root;
  const kn = new Kit(scene, newtNode);
  kn.sphere(fur, 2.2, [0, 0.5, 0], [0.9, 0.42, 1.5], 10);
  kn.sphere(teamColor, 1.6, [0, 0.62, 0.1], [0.6, 0.25, 1.3], 8);              // glowing back stripe
  kn.sphere(fur, 1.3, [0, 0.42, -1.7], [0.45, 0.25, 1.4], 8);                  // tail
  for (const [x, z] of [[-0.85, 0.8], [0.85, 0.8], [-0.8, -0.8], [0.8, -0.8]]) kn.sphere(dark, 0.45, [x, 0.2, z], [1, 0.5, 1.2], 6);
  for (const s of [-1, 1]) for (let g = 0; g < 3; g++)                           // axolotl gills
    kn.cyl(teamColor, 0.08, 0.2, 0.75, [s * (0.7 + g * 0.08), 0.75, 1.0 - g * 0.22], [0, 0, s * (1.0 + g * 0.35)], 5);
  for (const s of [-1, 1]) {
    kn.sphere(EYE, 0.5, [s * 0.32, 0.95, 1.25], null, 8);
    kn.sphere('#121212', 0.2, [s * 0.32, 1.0, 1.47], null, 6);
  }
  kn.torus(MOUTH, 0.7, 0.08, [0, 0.55, 1.75], [PI / 2 - 0.3, 0, 0], 10);
  if (char === 'moose' || char === 'deer') for (const s of [-1, 1]) kn.cyl(ANTLER, 0.08, 0.14, 0.6, [s * 0.35, 1.1, 0.9], [0, 0, s * 0.5], 5);
  if (char === 'rabbit' || char === 'fox' || char === 'wolf') for (const s of [-1, 1]) kn.sphere(fur, 0.45, [s * 0.4, 1.0, 0.8], [0.5, 1.2, 0.3], 6);
  const newtMesh = kn.merge('newtm' + id, material);
  newtMesh.parent = newtNode;
  newtNode.setEnabled(false);

  // Submerged: just eyes poking out of the paint.
  const subNode = new B.TransformNode('sub' + id, scene); subNode.parent = root;
  const ks = new Kit(scene, subNode);
  for (const s of [-1, 1]) {
    ks.sphere(EYE, 0.55, [s * 0.32, 0.15, 0.3], null, 8);
    ks.sphere('#121212', 0.22, [s * 0.32, 0.2, 0.55], null, 6);
  }
  const subMesh = ks.merge('subm' + id, material);
  subMesh.parent = subNode;
  subNode.setEnabled(false);

  return { root, tilt, body, jawPivot, jawMesh, newtNode, newtMesh, subNode, subMesh, impParts: [body, jawMesh] };
}

function buildEars(k, char, fur, light, dark, y, seed) {
  if (char === 'rabbit') {
    // One tall ear, one flopped over.
    k.sphere(fur, 0.7, [-0.45, y + 2.2, -0.1], [0.75, 3.2, 0.4], 8, [0, 0, 0.12]);
    k.sphere('#ffc2cf', 0.45, [-0.45, y + 2.2, 0.02], [0.6, 3.0, 0.3], 8, [0, 0, 0.12]);
    k.sphere(fur, 0.7, [0.95, y + 1.5, -0.1], [0.75, 2.6, 0.4], 8, [0, 0, -1.1]);
    k.sphere('#ffc2cf', 0.45, [0.95, y + 1.5, 0.02], [0.6, 2.4, 0.3], 8, [0, 0, -1.1]);
  } else if (char === 'wolf' || char === 'fox') {
    for (const s of [-1, 1]) {
      k.cyl(fur, 0, 0.9, 1.3, [s * 0.75, y + 1.55, -0.2], [0, 0, s * -0.3], 4);
      k.cyl(char === 'fox' ? dark : light, 0, 0.5, 0.8, [s * 0.75, y + 1.5, -0.05], [0, 0, s * -0.3], 4);
    }
  } else if (char === 'deer') {
    for (const s of [-1, 1]) {
      k.sphere(fur, 1.0, [s * 1.35, y + 0.9, -0.1], [1.6, 0.7, 0.3], 8, [0, 0, s * 0.3]);   // satellite-dish ears
      k.sphere(light, 0.7, [s * 1.4, y + 0.9, 0.0], [1.5, 0.6, 0.2], 8, [0, 0, s * 0.3]);
      k.cyl(ANTLER, 0.1, 0.16, 0.6, [s * 0.4, y + 1.45, -0.2], [0, 0, s * 0.25], 6);         // tiny nubs
    }
  } else if (char === 'moose') {
    for (const s of [-1, 1]) {
      k.sphere(fur, 0.6, [s * 1.05, y + 0.8, -0.3], [1.3, 0.6, 0.4], 8);
      k.cyl(ANTLER, 0.18, 0.24, 0.9, [s * 0.8, y + 1.35, -0.2], [0, 0, s * 0.9], 6);
      // Floppy palmate antlers.
      k.sphere(ANTLER, 1.4, [s * 1.5, y + 1.65, -0.2], [1.6, 0.35, 1.0], 10, [0, 0, s * -0.35]);
      for (let t = 0; t < 4; t++) k.cyl(ANTLER, 0.05, 0.2, 0.6, [s * (0.95 + t * 0.38), y + 2.05 + (t % 2) * 0.1, -0.2], [0, 0, s * -0.25], 5);
    }
  } else if (char === 'bear' || char === 'raccoon') {
    for (const s of [-1, 1]) {
      k.sphere(char === 'raccoon' ? dark : fur, 0.85, [s * 0.95, y + 1.05, -0.2], [1, 1, 0.45], 8);
      k.sphere(light, 0.5, [s * 0.95, y + 1.05, -0.05], [1, 1, 0.3], 8);
    }
  } else if (char === 'pig') {
    for (const s of [-1, 1]) k.cyl(fur, 0, 0.8, 0.8, [s * 0.85, y + 1.15, 0.2], [0.6, 0, s * -0.7], 3);
  }
}

function buildTail(k, char, fur, light, dark) {
  if (char === 'fox') {
    k.sphere(fur, 1.4, [0, 1.4, -1.6], [0.9, 0.9, 1.9], 10, [-0.6, 0, 0]);
    k.sphere(light, 0.8, [0, 2.0, -2.5], null, 8);
  } else if (char === 'raccoon') {
    for (let i = 0; i < 5; i++) k.sphere(i % 2 ? dark : fur, 0.8 - i * 0.04, [0, 1.0 + i * 0.32, -1.3 - i * 0.28], null, 8);
  } else if (char === 'pig') {
    k.torus('#f08aa3', 0.5, 0.14, [0, 1.3, -1.25], [0, 0, PI / 2], 10);
    k.torus('#f08aa3', 0.35, 0.12, [0.15, 1.45, -1.35], [0, 0, PI / 2], 10);
  } else if (char === 'rabbit' || char === 'deer') {
    k.sphere(light, 0.8, [0, 1.2, -1.25], null, 8);
  } else if (char === 'wolf') {
    k.sphere(fur, 0.9, [0, 1.2, -1.6], [0.7, 0.7, 2.0], 8, [-0.5, 0, 0]);
    k.sphere(light, 0.5, [0, 1.75, -2.35], null, 6);
  } else {
    k.sphere(fur, 0.6, [0, 1.1, -1.2], null, 6);
  }
}

/** The paint tools: squirt pistol, pump soaker, tank blaster, roller, brush, bucket. */
export function buildGear(k, gear, teamColor, at) {
  const [x, y, z] = at;
  if (gear === 'pistol') {
    k.box('#ffd23f', 0.35, 0.4, 0.9, [x, y, z + 0.2]);
    k.box('#ffd23f', 0.3, 0.55, 0.3, [x, y - 0.35, z - 0.1], [0.3, 0, 0]);
    k.cyl(teamColor, 0.18, 0.22, 0.4, [x, y + 0.3, z + 0.1]);                      // little reservoir
    k.cyl('#ff4d6d', 0.12, 0.12, 0.3, [x, y + 0.05, z + 0.75], [PI / 2, 0, 0], 6);
  } else if (gear === 'soaker') {
    k.box('#2e9cff', 0.4, 0.45, 1.8, [x, y, z + 0.5]);
    k.cyl('#ff9f1c', 0.32, 0.32, 0.7, [x, y - 0.15, z + 0.8], [PI / 2, 0, 0], 10);   // pump handle
    k.cyl(teamColor, 0.6, 0.6, 0.8, [x, y + 0.45, z + 0.1], [PI / 2, 0, 0], 12);      // tank
    k.cyl('#ffffff', 0.15, 0.15, 0.4, [x, y + 0.05, z + 1.5], [PI / 2, 0, 0], 6);
  } else if (gear === 'tank') {
    k.cyl(teamColor, 0.9, 0.9, 1.6, [0, 2.0, -1.2], null, 12);                         // backpack tank
    k.cyl('#9aa0aa', 0.95, 0.95, 0.15, [0, 2.75, -1.2], null, 12);
    k.torus('#333333', 1.4, 0.08, [x * 0.5, y + 0.4, -0.3], [PI / 2, 0, 0.6], 10);      // hose
    k.box('#9b5de5', 0.35, 0.35, 1.4, [x, y, z + 0.3]);
    k.cyl('#ffffff', 0.18, 0.18, 0.4, [x, y, z + 1.1], [PI / 2, 0, 0], 6);
  } else if (gear === 'roller') {
    k.cyl('#8b5a2b', 0.12, 0.12, 2.0, [x, y - 0.3, z + 0.7], [1.0, 0, 0], 6);
    k.cyl(teamColor, 0.7, 0.7, 2.2, [x - 0.2, 0.4, z + 1.6], [0, 0, PI / 2], 12);    // fuzzy roller
    k.box('#bbbbbb', 0.08, 0.08, 1.1, [x - 0.2, 0.75, z + 1.2], [0.4, 0, 0]);
  } else if (gear === 'brush') {
    k.cyl('#c4813d', 0.14, 0.18, 1.6, [x, y, z + 0.4], [PI / 2 - 0.3, 0, 0], 6);
    k.box('#cfcfd6', 0.55, 0.3, 0.35, [x, y + 0.25, z + 1.2], [-0.3, 0, 0]);
    k.box(teamColor, 0.6, 0.35, 0.5, [x, y + 0.35, z + 1.55], [-0.3, 0, 0]);           // paint-soaked bristles
  } else if (gear === 'bucket') {
    k.cyl('#c9ccd6', 1.0, 0.8, 0.9, [x, y - 0.1, z + 0.3], null, 12);
    k.cyl(teamColor, 0.92, 0.92, 0.05, [x, y + 0.33, z + 0.3], null, 12);              // paint inside
    k.torus('#555555', 0.9, 0.05, [x, y + 0.5, z + 0.3], [0, 0, PI / 2], 10);
  }
}

/** Rideable Mecha-Frog (built once per player on first use). */
export function buildFrog(scene, teamColor, material) {
  const node = new B.TransformNode('frog', scene);
  const k = new Kit(scene, node);
  k.sphere('#6aa84f', 4.2, [0, 1.6, 0], [1, 0.7, 1.1], 12);
  k.sphere('#a8d08d', 3.0, [0, 1.3, 0.8], [1, 0.6, 0.8], 10);
  for (const s of [-1, 1]) {
    k.sphere('#4f7d3a', 1.8, [s * 2.0, 0.7, -0.6], [0.8, 0.6, 1.4], 8);
    k.sphere('#d8b04a', 1.7, [s * 1.0, 3.0, 1.0], null, 10);                        // brass goggles
    k.sphere('#fbfbf3', 1.3, [s * 1.0, 3.05, 1.35], null, 10);
    k.sphere('#121212', 0.5, [s * 1.0, 3.1, 1.95], null, 6);
  }
  k.box(teamColor, 3.6, 0.3, 0.3, [0, 1.9, 2.0]);
  for (const bx of [-1.2, -0.4, 0.4, 1.2]) k.sphere('#d8b04a', 0.25, [bx, 1.9, 2.18], null, 5);
  k.torus('#2b3d1f', 2.4, 0.12, [0, 1.35, 1.7], [0, 0, 0], 16);
  const m = k.merge('frogm', material);
  m.parent = node;
  return node;
}
