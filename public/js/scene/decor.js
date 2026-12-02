// Set dressing: small walk-over clutter scattered on the floor and 3D details
// mounted on the room walls. All decor for a stage is merged into a couple of
// meshes (a couple of draw calls), so it's cheap even on Chromebooks.
/* global BABYLON */
import { Kit } from './materials.js';
import { SURROUND } from './surround.js';
const B = BABYLON;
const PI = Math.PI;

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// ---------------------------------------------------------------------------
// Floor clutter items: (k, x, z, r) place one item centered at (x, z); r = rng.
const CLUTTER = {
  school: [
    (k, x, z, r) => { k.box('#ffffff', 1.1, 0.04, 1.4, [x, 0.06, z], [0, r() * PI, 0]); k.box('#9ad0ff', 0.9, 0.045, 0.05, [x, 0.07, z - 0.3], [0, 0, 0]); },     // loose paper
    (k, x, z, r) => { const a = r() * PI; k.cyl('#ffd23f', 0.14, 0.14, 1.3, [x, 0.08, z], [0, a, PI / 2], 6); k.cyl('#ff9fb6', 0.15, 0.15, 0.18, [x + Math.cos(a) * 0.7, 0.08, z - Math.sin(a) * 0.7], [0, a, PI / 2], 6); }, // pencil
    (k, x, z, r) => { k.sphere('#f4f4f0', 0.7, [x, 0.3, z], [1, 0.85, 1], 6); },                                                                   // crumpled paper ball
    (k, x, z, r) => { const c = ['#e01e37', '#18c2ff', '#7bd33f', '#ffd23f', '#9b5de5']; for (let i = 0; i < 4; i++) k.cyl(c[i], 0.16, 0.16, 0.8, [x + i * 0.22, 0.09, z], [0, 0.3, PI / 2], 6); }, // crayons
    (k, x, z, r) => { k.box('#ff9fb6', 0.5, 0.22, 0.3, [x, 0.12, z], [0, r() * PI, 0]); },                                                          // eraser
    (k, x, z, r) => {                                                                                                                              // paper airplane
      const a = r() * PI * 2;
      k.box('#ffffff', 0.1, 0.25, 1.4, [x, 0.25, z], [0, a, 0]);
      k.box('#ffffff', 1.1, 0.03, 0.9, [x, 0.3, z], [0.15, a, 0]);
    },
    (k, x, z, r) => { k.box('#ff7a00', 0.6, 0.9, 0.4, [x, 0.45, z], [0, r() * PI, 0]); k.cyl('#ffffff', 0.06, 0.06, 0.5, [x + 0.15, 1.1, z], [0.3, 0, 0], 4); },   // juice box
    (k, x, z, r) => { k.box('#ffd23f', 0.7, 0.03, 0.7, [x, 0.05, z], [0, r() * PI, 0]); },                                                          // sticky note
    (k, x, z, r) => { k.box('#3a7bd5', 1.0, 0.18, 1.3, [x, 0.1, z], [0, r() * PI, 0]); k.box('#ffffff', 0.9, 0.2, 1.2, [x, 0.12, z], [0, r() * PI, 0]); }, // dropped notebook
    (k, x, z, r) => { k.cyl('#c9ccd6', 0.5, 0.5, 0.6, [x, 0.3, z], null, 10); k.cyl('#2b2b33', 0.52, 0.52, 0.15, [x, 0.55, z], null, 10); },          // pencil sharpener
  ],
};

// Summer clutter: scattered on every stage except the holiday ones.
const BRIGHT = ['#ff5fa2', '#ffd23f', '#18c2ff', '#7bdc3c', '#ff8a5c', '#9b5de5'];
const SUMMER = [
  (k, x, z, r) => { const c = BRIGHT[r() * 6 | 0]; k.sphere('#ffffff', 1.0, [x, 0.5, z], null, 10); k.sphere(c, 1.02, [x, 0.5, z], [0.42, 1, 1], 10); k.sphere(BRIGHT[(r() * 6 | 0)], 1.02, [x, 0.5, z], [1, 1, 0.42], 10); },   // beach ball
  (k, x, z, r) => { const a = r() * PI, c = BRIGHT[r() * 6 | 0]; for (let i = 0; i < 5; i++) k.box(i % 2 ? '#ffffff' : c, 1.5, 0.04, 0.46, [x + Math.sin(a) * (i - 2) * 0.46, 0.05, z + Math.cos(a) * (i - 2) * 0.46], [0, a, 0]); },             // beach towel
  (k, x, z, r) => { const a = r() * PI, c = BRIGHT[r() * 6 | 0]; for (const s of [-1, 1]) { k.sphere(c, 0.5, [x + s * 0.22, 0.05, z + s * 0.1], [0.75, 0.12, 1.6], 8, [0, a, 0]); k.box('#ffffff', 0.05, 0.12, 0.35, [x + s * 0.22, 0.12, z + s * 0.1], [0, a, 0]); } },   // flip-flops
  (k, x, z, r) => { const c = BRIGHT[r() * 6 | 0]; k.cyl(c, 0.7, 0.5, 0.6, [x, 0.3, z], null, 10); k.torus(c, 0.66, 0.05, [x, 0.65, z], [0, 0, PI / 2], 10); k.box('#ffd23f', 0.22, 0.05, 0.9, [x + 0.6, 0.06, z + 0.2], [0, r() * PI, 0]); },   // sand bucket + spade
  (k, x, z, r) => { const a = r() * PI * 2; k.sphere('#ffd23f', 0.7, [x, 0.3, z], [1.2, 0.85, 1], 8); k.sphere('#ffd23f', 0.45, [x + Math.cos(a) * 0.3, 0.7, z + Math.sin(a) * 0.3], null, 8); k.box('#ff8a1a', 0.18, 0.08, 0.2, [x + Math.cos(a) * 0.55, 0.68, z + Math.sin(a) * 0.55], [0, -a, 0]); },   // rubber duck
  (k, x, z, r) => { const a = r() * PI; k.cyl(BRIGHT[r() * 6 | 0], 0.32, 0.32, 3.2, [x, 0.17, z], [0, a, PI / 2], 8); },                                   // pool noodle
  (k, x, z, r) => { k.torus(BRIGHT[r() * 6 | 0], 1.2, 0.36, [x, 0.18, z], null, 14); },                                                                    // swim ring
  (k, x, z, r) => { const a = r() * PI; k.box(BRIGHT[r() * 6 | 0], 0.36, 0.1, 0.6, [x, 0.06, z], [0, a, 0]); k.box('#d9b07a', 0.07, 0.04, 0.4, [x + Math.sin(a) * 0.45, 0.05, z + Math.cos(a) * 0.45], [0, a, 0]); },   // dropped popsicle
  (k, x, z, r) => { const a = r() * PI; for (const s of [-1, 1]) k.cyl('#1b1b24', 0.3, 0.3, 0.05, [x + Math.cos(a) * s * 0.2, 0.05, z - Math.sin(a) * s * 0.2], null, 10); k.box(BRIGHT[r() * 6 | 0], 0.5, 0.04, 0.05, [x, 0.06, z], [0, a, 0]); },   // sunglasses
  (k, x, z, r) => { for (let i = 0; i < 3; i++) k.sphere(BRIGHT[r() * 6 | 0], 0.36, [x + (r() - 0.5) * 0.9, 0.17, z + (r() - 0.5) * 0.9], [1, 0.9, 1], 6); },     // spare water balloons
];
const HOLIDAY = new Set(['christmas', 'newyear']);

/** Party bunting: little triangle flags strung in swags (along the top of the back wall, or on poles). */
function bunting(k, x0, x1, y, z, sag = 1.4) {
  const n = Math.max(2, Math.round((x1 - x0) / 14));
  for (let s = 0; s < n; s++) {
    const a = x0 + (x1 - x0) * s / n, b = x0 + (x1 - x0) * (s + 1) / n;
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, px = a + (b - a) * t, py = y - Math.sin(t * PI) * sag;
      if (i < 9) k.box('#f4f7fb', (b - a) / 9 + 0.05, 0.06, 0.06, [px + (b - a) / 18, py - Math.cos(t * PI) * sag * PI / 18, z]);
      if (i > 0 && i < 9) k.cyl(BRIGHT[(s * 9 + i) % 6], 0, 0.9, 1.0, [px, py - 0.55, z], [PI, 0, 0], 3);
    }
  }
}

// Ceiling light pools painted onto the floor texture (cheap fake lighting).
export function floorLighting(c, theme, W, H, ppc) {
  if (theme === 'school') {
    for (let y = ppc * 10; y < H; y += ppc * 20) for (let x = ppc * 12; x < W; x += ppc * 24) {
      const g = c.createRadialGradient(x, y, 0, x, y, ppc * 11);
      g.addColorStop(0, 'rgba(255,255,240,.20)'); g.addColorStop(1, 'rgba(255,255,240,0)');
      c.fillStyle = g; c.fillRect(x - ppc * 12, y - ppc * 12, ppc * 24, ppc * 24);
    }
  }
}

// ---------------------------------------------------------------------------
// Wall decor mounted on the far (north) wall facing the camera, and side walls.
// Coordinates: x along the wall, wall face at z = zWall (toward camera = -z).
const WALL = {
  school(k, w, h, x) {
    const z = -1.05;                                       // front face of the back wall
    const at = fx => fx * w;
    // Big windows with a view outside (trees, sky, a school bus) on the open right side.
    for (const fx of [0.76, 0.9]) {
      k.box('#ffffff', 10.4, 6.4, 0.4, [at(fx), 6.6, z + 0.1]);
      x.picture(drawWindowView, 9.6, 5.6, [at(fx), 6.6, z - 0.12], 384, 224);
      k.box('#ffffff', 0.3, 5.8, 0.5, [at(fx), 6.6, z - 0.15]);
      k.box('#ffffff', 9.8, 0.3, 0.5, [at(fx), 6.6, z - 0.15]);
      k.box('#d9d4c7', 11, 0.4, 1.2, [at(fx), 3.3, z - 0.4]);        // window sill
      k.cyl('#c97b4a', 0.9, 0.7, 0.9, [at(fx) - 3, 3.95, z - 0.4], null, 10);   // plant on the sill
      for (let i = 0; i < 5; i++) k.sphere('#3fa34d', 0.8, [at(fx) - 3 + Math.cos(i) * 0.3, 4.6 + (i % 2) * 0.3, z - 0.4 + Math.sin(i) * 0.3], null, 6);
    }
    // Real chalkboard with chalk tray, above the end of the lockers.
    const cbx = at(0.48);
    k.box('#8b5a2b', 11, 5.4, 0.3, [cbx, 7.3, z]);
    x.picture(drawChalkboard, 10.3, 4.7, [cbx, 7.3, z - 0.17], 512, 232);
    k.box('#8b5a2b', 11, 0.25, 0.7, [cbx, 4.55, z - 0.35]);
    for (let i = 0; i < 4; i++) k.cyl(['#ffffff', '#ffd23f', '#ff9fb6', '#9ad0ff'][i], 0.12, 0.12, 0.6, [cbx - 3 + i * 0.8, 4.75, z - 0.4], [0, 0, PI / 2], 5);
    k.box('#5a6270', 0.9, 0.35, 0.4, [cbx + 3.5, 4.8, z - 0.4]);                       // eraser
    // Wall clock (hands animate) above the chalkboard.
    k.cyl('#ffffff', 2.4, 2.4, 0.3, [at(0.62), 9.2, z - 0.15], [PI / 2, 0, 0], 20);
    k.torus('#2b2b33', 2.4, 0.18, [at(0.62), 9.2, z - 0.2], [PI / 2, 0, 0], 20);
    x.clock([at(0.62), 9.2, z - 0.36], 1.0);
    // Bulletin board with pinned drawings, high above the lockers.
    k.box('#8b5a2b', 9.4, 3.6, 0.25, [at(0.27), 8.6, z + 0.05]);
    x.picture(drawBulletin, 9.0, 3.2, [at(0.27), 8.6, z - 0.1], 384, 136);
    // Cubbies with backpacks and lunchboxes in the open top-left corner.
    const cx = at(0.06);
    k.box('#e8c07a', 7, 3.2, 1.4, [cx, 1.6, z - 0.7]);
    for (let r = 0; r < 2; r++) for (let q = 0; q < 4; q++) {
      const bx = cx - 2.6 + q * 1.75, by = 0.85 + r * 1.5;
      k.box('#7a5a30', 1.5, 1.25, 0.1, [bx, by, z - 0.1]);
      const item = (r * 4 + q) % 3;
      if (item === 0) k.box(['#ff3fa4', '#18c2ff', '#7bd33f', '#ff7a00'][q], 1.1, 0.9, 0.8, [bx, by, z - 1.0]);
      else if (item === 1) { k.box('#e01e37', 1.0, 0.7, 0.6, [bx, by - 0.1, z - 1.1]); k.torus('#555', 0.5, 0.06, [bx, by + 0.35, z - 1.1], [0, 0, PI / 2], 8); }
      else k.cyl('#9ad0ff', 0.5, 0.5, 0.9, [bx, by, z - 1.0], null, 8);
    }
    // Pennant flag over the cubbies.
    k.cyl('#c0c0c0', 0.12, 0.12, 4, [at(0.06) - 2, 6.2, z - 1.0], [0.6, 0, 0], 6);
    x.picture(drawPennant, 2.6, 1.6, [at(0.06) - 0.8, 7.1, z - 1.4], 128, 80, [0.6, 0, 0]);
    // Alphabet banner along the top of the wall.
    x.picture(drawAlphabet, w * 0.95, 1.2, [w / 2, 11.0, z - 0.05], 1024, 48);
  },
};

function drawChalkboard(c) {
  const W = c.canvas.width, H = c.canvas.height;
  c.fillStyle = '#2f4f3f'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 300; i++) { c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(Math.random() * W, Math.random() * H, 20, 2); }
  c.fillStyle = '#f4f4f0'; c.font = '28px "Comic Sans MS", cursive'; c.fillText('LAST DAY! Happy summer!!', 20, 44);
  c.font = '24px "Comic Sans MS", cursive'; c.fillText('Water fight @ 3:00', 30, 100); c.fillText('Homework: none!!', 30, 150);
  c.strokeStyle = '#ffd23f'; c.lineWidth = 3;                  // doodle of Coral
  c.beginPath(); c.ellipse(400, 140, 50, 38, 0, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(350, 140); c.lineTo(320, 115); c.lineTo(320, 165); c.closePath(); c.stroke();
  c.beginPath(); c.arc(425, 130, 8, 0, 7); c.stroke();
  c.strokeStyle = '#ff9fb6'; c.beginPath(); c.arc(410, 155, 14, 0.2, 2.9); c.stroke();
}
function drawWindowView(c) {
  const W = c.canvas.width, H = c.canvas.height;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6ec6ff'); g.addColorStop(1, '#d6f0ff');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff'; for (const [x, y] of [[60, 40], [250, 30]]) { c.beginPath(); c.arc(x, y, 18, 0, 7); c.arc(x + 20, y - 8, 22, 0, 7); c.arc(x + 44, y, 18, 0, 7); c.fill(); }
  c.fillStyle = '#7bd33f'; c.fillRect(0, H * 0.72, W, H * 0.28);
  for (const tx of [40, 120, 330]) { c.fillStyle = '#6b3f1f'; c.fillRect(tx - 5, H * 0.5, 10, H * 0.25); c.fillStyle = '#2e8b3e'; c.beginPath(); c.arc(tx, H * 0.45, 30, 0, 7); c.fill(); }
  // School bus.
  c.fillStyle = '#ffc107'; c.fillRect(170, H * 0.58, 130, 46); c.fillRect(290, H * 0.64, 26, 32);
  c.fillStyle = '#9ad0ff'; for (let i = 0; i < 5; i++) c.fillRect(178 + i * 23, H * 0.61, 16, 14);
  c.fillStyle = '#222'; c.fillRect(170, H * 0.58 + 30, 146, 4);
  for (const wx of [195, 290]) { c.beginPath(); c.arc(wx, H * 0.58 + 48, 9, 0, 7); c.fill(); }
  c.fillStyle = '#222'; c.font = 'bold 12px sans-serif'; c.fillText('SCHOOL BUS', 200, H * 0.58 + 26);
}
function drawBulletin(c) {
  const W = c.canvas.width, H = c.canvas.height;
  c.fillStyle = '#c69c6d'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 600; i++) { c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  const cards = [
    ['#fff', 'MY SUMMER', d => { d.fillStyle = '#18c2ff'; d.fillRect(10, 40, 70, 20); d.fillStyle = '#ffd23f'; d.beginPath(); d.arc(65, 25, 10, 0, 7); d.fill(); }],
    ['#fff9c4', 'SPELLING TEST  A+', d => { d.fillStyle = '#e01e37'; d.font = 'bold 26px sans-serif'; d.fillText('A+', 30, 60); }],
    ['#fff', 'MY PET FISH', d => { d.fillStyle = '#ff7a1a'; d.beginPath(); d.ellipse(45, 45, 22, 13, 0, 0, 7); d.fill(); d.fillStyle = '#fff'; d.fillRect(40, 33, 6, 24); }],
    ['#e3f2fd', 'CLASS RULES', d => { d.fillStyle = '#333'; d.font = '9px sans-serif'; ['1. Be kind', '2. No paint fights', '3. Have fun'].forEach((t, i) => d.fillText(t, 8, 34 + i * 13)); }],
    ['#fce4ec', 'SCIENCE FAIR', d => { d.fillStyle = '#7bd33f'; d.fillRect(25, 30, 40, 30); d.fillStyle = '#9b5de5'; d.beginPath(); d.arc(45, 30, 12, 0, 7); d.fill(); }],
  ];
  cards.forEach(([bg, title, art], i) => {
    const x = 14 + (i % 3) * 124, y = 12 + Math.floor(i / 3) * 100;
    c.save(); c.translate(x + 50, y + 42); c.rotate((i % 2 ? 1 : -1) * 0.06); c.translate(-50, -42);
    c.fillStyle = bg; c.fillRect(0, 0, 100, 84);
    c.fillStyle = '#333'; c.font = 'bold 10px sans-serif'; c.fillText(title, 6, 14);
    art(c);
    c.fillStyle = ['#e01e37', '#18c2ff', '#7bd33f'][i % 3]; c.beginPath(); c.arc(50, 4, 5, 0, 7); c.fill();  // push pin
    c.restore();
  });
}
function drawPennant(c) {
  const W = c.canvas.width, H = c.canvas.height;
  c.fillStyle = '#3a7bd5'; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, H / 2); c.lineTo(0, H); c.fill();
  c.fillStyle = '#fff'; c.font = 'bold 18px sans-serif'; c.fillText('SUMMER!', 6, H / 2 + 6);
}
function drawAlphabet(c) {
  const W = c.canvas.width, H = c.canvas.height;
  const cols = ['#e01e37', '#ff7a00', '#ffd23f', '#7bd33f', '#18c2ff', '#9b5de5'];
  const letters = 'HAPPY SUMMER! SEE YA! ☀';
  const cw = W / letters.length;
  for (let i = 0; i < letters.length; i++) {
    c.fillStyle = cols[i % cols.length]; c.fillRect(i * cw + 2, 2, cw - 4, H - 4);
    c.fillStyle = '#fff'; c.font = `bold ${H * 0.7}px sans-serif`; c.textAlign = 'center'; c.fillText(letters[i], i * cw + cw / 2, H * 0.78);
  }
}

/**
 * Add decor for a stage. Returns { meshes, live } where live items animate.
 */
export function buildDecor(scene, info, theme, material, { density = 1, seed = 12345 } = {}) {
  const r = rng(seed);
  const root = new B.TransformNode('decor', scene);
  const meshes = [];
  const live = [];

  // ---- Floor clutter on free cells (not walls, nests, or the item spawn).
  const items = HOLIDAY.has(theme) ? CLUTTER[theme] : [...(CLUTTER[theme] || []), ...SUMMER, ...SUMMER];
  if (items && items.length) {
    const k = new Kit(scene, root);
    const { w, h, walls, nests } = info;
    const n = Math.round(w * h / 90 * density);
    for (let i = 0; i < n; i++) {
      const cx = 2 + Math.floor(r() * (w - 4)), cy = 2 + Math.floor(r() * (h - 4));
      if (walls[cy * w + cx] || walls[cy * w + cx + 1] || walls[(cy + 1) * w + cx]) continue;
      if (nests.some(nn => (nn.x - cx) ** 2 + (nn.y - cy) ** 2 < 64)) continue;
      if ((cx - w / 2) ** 2 + (cy - h / 2) ** 2 < 25) continue;
      items[Math.floor(r() * items.length)](k, cx + 0.5, -(cy + 0.5), r);
    }
    const m = k.merge('clutter', material);
    if (m) { m.isPickable = false; m.freezeWorldMatrix(); meshes.push(m); }
  }

  // ---- Party bunting over the back of the stage.
  if (!HOLIDAY.has(theme) && theme !== 'school') {   // the classroom has its own banner
    const k = new Kit(scene, root);
    const SUR = SURROUND[theme];
    if (SUR?.open) {
      for (const px of [0, info.w / 2, info.w]) k.cyl('#f4f7fb', 0.3, 0.3, 9, [px, 4.5, 1.5], null, 6);
      bunting(k, 0, info.w, 8.8, 1.5, 1.8);
    } else bunting(k, 0, info.w, 10.4, -1.15, 1.2);
    const m = k.merge('bunting', material);
    if (m) { m.isPickable = false; m.freezeWorldMatrix(); meshes.push(m); }
  }

  // ---- Wall decor.
  const wall = WALL[theme];
  if (wall) {
    const k = new Kit(scene, root);
    const helpers = {
      picture(draw, pw, ph, pos, tw = 256, th = 128, rot = [0, 0, 0]) {
        const tex = new B.DynamicTexture('pic', { width: tw, height: th }, scene, true);
        draw(tex.getContext()); tex.update();
        const mat = new B.StandardMaterial('picMat', scene);
        mat.diffuseTexture = tex; mat.emissiveColor = new B.Color3(0.35, 0.35, 0.35); mat.specularColor = B.Color3.Black();
        const pl = B.MeshBuilder.CreatePlane('picPlane', { width: pw, height: ph }, scene);
        pl.position.set(...pos); pl.rotation.set(rot[0], rot[1], rot[2]);   // planes face the camera (-z) by default
        pl.material = mat; pl.parent = root; pl.isPickable = false;
        meshes.push(pl);
      },
      clock(pos, size) {
        const mk = (len, thick, color) => {
          const hand = B.MeshBuilder.CreateBox('hand', { width: thick, height: len, depth: 0.05 }, scene);
          hand.setPivotPoint(new B.Vector3(0, -len / 2, 0));
          hand.position.set(pos[0], pos[1] + len / 2, pos[2]);
          const m = new B.StandardMaterial('handMat', scene); m.diffuseColor = B.Color3.FromHexString(color); m.specularColor = B.Color3.Black();
          hand.material = m; hand.parent = root; meshes.push(hand);
          return hand;
        };
        const hr = mk(size * 0.55, 0.14, '#2b2b33'), mn = mk(size * 0.85, 0.09, '#2b2b33'), sc = mk(size * 0.9, 0.04, '#e01e37');
        live.push(() => {
          const d = new Date();
          sc.rotation.z = -(d.getSeconds() + d.getMilliseconds() / 1000) / 60 * PI * 2;
          mn.rotation.z = -(d.getMinutes() + d.getSeconds() / 60) / 60 * PI * 2;
          hr.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * PI * 2;
        });
      },
    };
    wall(k, info.w, info.h, helpers);
    const m = k.merge('wallDecor', material);
    if (m) { m.isPickable = false; m.freezeWorldMatrix(); meshes.push(m); }
  }
  return { root, meshes, live };
}
