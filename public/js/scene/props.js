// Detailed 3D props for every stage, built from primitives with vertex colors.
// Each prop is merged into ONE mesh (one draw call). Screens, signs and other
// picture surfaces are small extra planes with canvas textures.
//
// Builders get (k, w, d, x) where k is a Kit in the prop's local space,
// w = width (X) and d = depth (Z) in world units (1 unit = 1 paint cell), and
// x = helpers { screen(drawFn, w, h, pos, rot, live) }.
/* global BABYLON */
const B = BABYLON;
const PI = Math.PI;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

const WOOD = '#b07a45', WOOD_D = '#7d5230', METAL = '#9aa3ad', DARK = '#2b2b33', WHITE = '#f4f4f0';
const BRIGHTS = ['#ff3fa4', '#18c2ff', '#ffd23f', '#7bd33f', '#ff7a00', '#9b5de5', '#ff4d6d'];

// ---- Shared pieces for the structure props
const pickOf = a => a[Math.floor(Math.random() * a.length)];
// Neon toy town: toy-box colours on dark purple, with a bright "neon" edge on every deck.
const CONT = ['#ff2e88', '#19e3d1', '#ff8a3d', '#ffd23f', '#9b5cff', '#3a7bff'];
const CARS = ['#ff2e88', '#19e3d1', '#ff8a3d', '#ffd23f', '#9b5cff', '#3a7bff'];
// Per-level colors for decks, ramps and walls.
const SKIN = {
  warehouse: { deck: '#ffd23f', deckLine: '#efb92c', deckSide: '#3a2466', edge: '#ff2e88', post: '#19e3d1', wall: '#7b4fe0', wallCap: '#ffd23f' },
  docks:     { deck: '#ff8a3d', deckLine: '#e9742a', deckSide: '#2a1f5a', edge: '#19e3d1', post: '#1d0b38', wall: '#3a7bff', wallCap: '#ffd23f' },
  mall:      { deck: '#e6dcff', deckLine: '#cbbdf0', deckSide: '#4a3a80', edge: '#ff2e88', post: '#2a1150', wall: '#6c4bd8', wallCap: '#19e3d1' },
  waterpark: { deck: '#19e3d1', deckLine: '#13c4b5', deckSide: '#2a1f5a', edge: '#ff2e88', post: '#f4f0ff', wall: '#3a7bff', wallCap: '#ffd23f' },
  junkyard:  { deck: '#6a6f8a', deckLine: '#585c75', deckSide: '#3b2e3a', edge: '#ff8a3d', post: '#2b2b3a', wall: '#b8562f', wallCap: '#ffd23f' },
  pirate:    { deck: '#b0703c', deckLine: '#935a2e', deckSide: '#4a2c3a', edge: '#ffd23f', post: '#3a1f2a', wall: '#7a4630', wallCap: '#ff2e88' },
  subway:    { deck: '#cfc8f0', deckLine: '#b2aade', deckSide: '#2e2a58', edge: '#ffd23f', post: '#1d0b38', wall: '#e9e4ff', wallCap: '#ff2e88' },
  christmas: { deck: '#c8553d', deckLine: '#a63f2b', deckSide: '#7a4e2a', edge: '#ffd23f', post: '#1fa64a', wall: '#f4f7fb', wallCap: '#e3262f' },
  city:      { deck: '#aeb6c2', deckLine: '#949dab', deckSide: '#4a4a70', edge: '#ffd23f', post: '#2e2a58', wall: '#8a86b0', wallCap: '#ff2e88' },
};
function crateBox(k, w, d, h, x, y, z, c = '#c4914e') {
  k.box(c, w, h, d, [x, y + h / 2, z]);
  const f = '#8a5f2c', t = 0.22;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(f, t, h + 0.04, t, [x + sx * (w / 2 - t / 2 + 0.03), y + h / 2, z + sz * (d / 2 - t / 2 + 0.03)]);
  for (const yy of [t / 2, h - t / 2]) for (const s of [-1, 1]) { k.box(f, w + 0.06, t, t, [x, y + yy, z + s * (d / 2 - t / 2 + 0.03)]); k.box(f, t, t, d + 0.06, [x + s * (w / 2 - t / 2 + 0.03), y + yy, z]); }
  for (const s of [-1, 1]) k.box(f, Math.hypot(w, h) * 0.92, t * 0.8, 0.06, [x, y + h / 2, z + s * (d / 2 + 0.02)], [0, 0, s * Math.atan2(h, w)]);
  // Toy-store shipping labels: a bright sticker and a stripe of packing tape, different on every
  // crate, so a wall of boxes reads as stock for a toy shop and not just brown cubes.
  const col = pickOf(CONT), col2 = pickOf(CONT.filter(v => v !== col)), sx = Math.random() < 0.5 ? -1 : 1;
  const lw = Math.min(w * 0.34, 1.5), lh = Math.min(h * 0.3, 0.8);
  for (const s of [-1, 1]) {
    k.box('#f4f0ff', lw, lh, 0.05, [x + sx * s * w * 0.2, y + h * 0.66, z + s * (d / 2 + 0.07)]);
    k.box(col, lw * 0.9, lh * 0.42, 0.06, [x + sx * s * w * 0.2, y + h * 0.66 + lh * 0.2, z + s * (d / 2 + 0.08)]);
    k.box(col2, lw * 0.3, lh * 0.22, 0.06, [x + sx * s * (w * 0.2 - lw * 0.28), y + h * 0.66 - lh * 0.24, z + s * (d / 2 + 0.08)]);
  }
  if (Math.min(w, d) > 1.6) k.box(col2, w * 0.2, 0.05, d + 0.1, [x - sx * w * 0.18, y + h + 0.03, z]);          // tape over the lid
}
function containerBox(k, w, d, y, c) {
  const ax = w >= d, L = Math.max(w, d), W = Math.min(w, d), H = 5.0;
  k.box(c, w, H, d, [0, y + H / 2, 0]);
  const n = Math.max(4, Math.round(L / 1.1));
  for (let i = 0; i < n; i++) { const o = -L / 2 + (L * (i + 0.5)) / n; k.box(c, ax ? (L / n) * 0.45 : w + 0.16, H * 0.86, ax ? d + 0.16 : (L / n) * 0.45, ax ? [o, y + H / 2, 0] : [0, y + H / 2, o]); }
  const fr = '#1d2433';
  for (const e of [-1, 1]) for (const s of [-1, 1]) k.box(fr, 0.3, H, 0.3, ax ? [e * (L / 2 - 0.12), y + H / 2, s * (W / 2 - 0.12)] : [s * (W / 2 - 0.12), y + H / 2, e * (L / 2 - 0.12)]);
  k.box(fr, w + 0.1, 0.24, d + 0.1, [0, y + 0.12, 0]); k.box(c, w + 0.1, 0.2, d + 0.1, [0, y + H - 0.1, 0]);
  // Doors on one end.
  k.box('#f4f7fb', ax ? 0.08 : W * 0.5, H * 0.3, ax ? W * 0.5 : 0.08, ax ? [L / 2 + 0.05, y + H * 0.6, 0] : [0, y + H * 0.6, L / 2 + 0.05]);
}
function carBody(k, w, d, y, c, tilt = 0) {
  const ax = w >= d, L = Math.max(w, d), W = Math.min(w, d);
  const b = (col, l, h, t, o, yy, rot) => k.box(col, ax ? l : t, h, ax ? t : l, ax ? [o, y + yy, 0] : [0, y + yy, o], rot);
  const r = ax ? [0, 0, tilt] : [tilt, 0, 0];
  b(c, L, 1.1, W, 0, 0.95, r); b(c, L * 0.52, 0.95, W * 0.88, -L * 0.04, 1.95, r);
  b('#9fd8ff', L * 0.5, 0.6, W * 0.9, -L * 0.04, 1.95, r); b('#1d2433', L * 1.02, 0.3, W * 0.96, 0, 0.5, r);
  for (const e of [-1, 1]) { b('#ffe680', 0.12, 0.3, W * 0.7, e * (L / 2), 1.05, r); for (const s of [-1, 1]) k.cyl('#23262e', 0.95, 0.95, 0.35, ax ? [e * L * 0.32, y + 0.48, s * W * 0.5] : [s * W * 0.5, y + 0.48, e * L * 0.32], ax ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], 10); }
}

export const PROPS = {
  // =============================== SCHOOL ==================================
  desk(k, w, d) {
    const h = 2.6;
    k.box(WOOD, w, 0.25, d * 0.62, [0, h, -d * 0.12]);                        // desk top
    k.box('#5c6b7a', w * 0.92, 0.9, d * 0.5, [0, h - 0.6, -d * 0.12]);        // book cubby
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(METAL, 0.18, 0.18, h, [sx * w * 0.42, h / 2, -d * 0.12 + sz * d * 0.25], null, 6);
    // Chair.
    k.box('#e84855', w * 0.7, 0.18, d * 0.28, [0, 1.5, d * 0.32]);
    k.box('#e84855', w * 0.7, 1.2, 0.15, [0, 2.2, d * 0.46]);
    for (const sx of [-1, 1]) k.cyl(METAL, 0.14, 0.14, 1.5, [sx * w * 0.3, 0.75, d * 0.32], null, 5);
    // Stuff on the desk: every desk is a little different.
    const top = h + 0.12, dz = -d * 0.12;
    k.box(pick(BRIGHTS), w * 0.35, 0.12, d * 0.25, [-w * 0.18, top + 0.06, dz], [0, 0.2, 0]);          // open notebook
    k.box(WHITE, w * 0.16, 0.04, d * 0.22, [-w * 0.26, top + 0.14, dz], [0, 0.2, 0.06]);
    k.box(WHITE, w * 0.16, 0.04, d * 0.22, [-w * 0.1, top + 0.14, dz + 0.05], [0, 0.2, -0.06]);
    k.cyl('#ffd23f', 0.1, 0.1, w * 0.3, [w * 0.05, top + 0.08, dz + 0.3], [0, 0.5, PI / 2], 6);       // pencil
    const extra = Math.floor(Math.random() * 6);
    const ex = w * 0.28;
    if (extra === 0) { k.box('#e01e37', 1.0, 0.7, 0.6, [ex, top + 0.35, dz]); k.torus('#555', 0.5, 0.07, [ex, top + 0.8, dz], [0, 0, PI / 2], 8); }  // lunchbox
    else if (extra === 1) { k.box('#c0c0c0', 1.4, 0.08, 1.0, [ex, top + 0.05, dz]); k.box('#2b2b33', 1.4, 0.9, 0.06, [ex, top + 0.5, dz - 0.5], [-0.3, 0, 0]); k.box('#48e5ff', 1.25, 0.75, 0.02, [ex, top + 0.5, dz - 0.46], [-0.3, 0, 0]); } // laptop
    else if (extra === 2) { for (let i = 0; i < 3; i++) k.box(pick(BRIGHTS), 1.2, 0.25, 0.9, [ex, top + 0.13 + i * 0.26, dz], [0, i * 0.15, 0]); }   // book stack
    else if (extra === 3) { k.cyl('#18c2ff', 0.45, 0.45, 1.1, [ex, top + 0.55, dz], null, 10); k.cyl('#2b2b33', 0.47, 0.47, 0.2, [ex, top + 1.15, dz], null, 10); } // water bottle
    else if (extra === 4) { k.box('#2b2b33', 0.7, 0.1, 1.0, [ex, top + 0.05, dz], [0, 0.3, 0]); k.box('#9ad0a0', 0.55, 0.02, 0.3, [ex, top + 0.11, dz - 0.25], [0, 0.3, 0]); } // calculator
    else { k.box('#ffd23f', 1.0, 0.4, 0.6, [ex, top + 0.2, dz]); for (let i = 0; i < 5; i++) k.cyl(BRIGHTS[i], 0.12, 0.12, 0.4, [ex - 0.35 + i * 0.17, top + 0.55, dz], null, 5); } // crayon box
    k.sphere('#e01e37', 0.6, [-w * 0.4, top + 0.3, dz + 0.35], null, 8);                               // apple for the teacher?
  },
  teacherDesk(k, w, d, x) {
    const h = 3.0;
    k.box(WOOD_D, w, 0.3, d, [0, h, 0]);
    k.box(WOOD, w * 0.95, h - 0.2, d * 0.8, [0, (h - 0.2) / 2, 0]);
    for (let i = 0; i < 3; i++) k.box(WOOD_D, w * 0.3, 0.6, 0.1, [w * 0.28, h - 0.8 - i * 0.75, d * 0.41]);
    for (let i = 0; i < 3; i++) k.cyl('#ffd23f', 0.15, 0.15, 0.05, [w * 0.28, h - 0.8 - i * 0.75, d * 0.47], [PI / 2, 0, 0], 6);
    k.sphere('#e01e37', 0.9, [-w * 0.35, h + 0.5, 0], null, 10);                        // apple
    k.cyl('#5a3a1e', 0.08, 0.08, 0.4, [-w * 0.35, h + 1.0, 0], null, 4);
    k.sphere('#3fa34d', 0.4, [-w * 0.3, h + 1.05, 0], [1, 0.4, 0.6], 6);
    k.cyl(WOOD_D, 0.3, 0.6, 0.3, [w * 0.05, h + 0.3, 0], null, 8);                      // globe
    k.sphere('#2e86de', 1.5, [w * 0.05, h + 1.35, 0], null, 12);
    k.sphere('#48c774', 0.7, [w * 0.05 + 0.45, h + 1.6, 0.3], [1, 0.6, 0.7], 6);
    for (let i = 0; i < 4; i++) k.box(pick(BRIGHTS), 0.35, 1.1, 0.8, [w * 0.25 + i * 0.4, h + 0.7, 0]);  // book row
    k.box('#2b2b33', 2.4, 1.6, 0.15, [w * 0.15, h + 1.3, -d * 0.2]);                                  // computer monitor
    k.box('#2b2b33', 0.3, 0.6, 0.3, [w * 0.15, h + 0.35, -d * 0.2]);
    k.box('#2b2b33', 1.8, 0.08, 0.6, [w * 0.15, h + 0.2, d * 0.1]);                                    // keyboard
    for (let i = 0; i < 4; i++) k.box(WHITE, 1.2, 0.06, 1.5, [-w * 0.05, h + 0.2 + i * 0.07, d * 0.15], [0, i * 0.08, 0]); // paper stack
    k.box('#8b5a2b', 1.8, 0.45, 0.15, [0, h + 0.38, d * 0.42]);                                        // nameplate
    x.screen(c => { c.fillStyle = '#d4af37'; c.fillRect(0, 0, 128, 32); c.fillStyle = '#2b2b33'; c.font = 'bold 18px serif'; c.fillText('MS. FINN', 18, 23); },
      1.7, 0.38, [0, h + 0.38, d * 0.42 + 0.09], [0, PI, 0], false, 128, 32);
    x.screen(c => { c.fillStyle = '#1e90ff'; c.fillRect(0, 0, 128, 80); c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; c.fillText('GRADES 📊', 10, 20); c.fillStyle = '#7bd33f'; for (let i = 0; i < 5; i++) c.fillRect(14 + i * 22, 70 - i * 9, 14, 8 + i * 9); },
      2.2, 1.4, [w * 0.15, h + 1.3, -d * 0.2 + 0.09], [0, PI, 0], false, 128, 80);
    x.screen(c => {                                                                     // "A+" mug
      c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#e01e37'; c.font = 'bold 34px sans-serif'; c.fillText('A+', 8, 44);
    }, 0.7, 0.7, [-w * 0.1, h + 0.5, d * 0.3], [0, 0, 0]);
  },
  lockers(k, w, d) {
    const h = 6, n = Math.max(3, Math.round(w / 2.2)), lw = w / n;
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + lw * (i + 0.5);
      k.box(i % 2 ? '#3a7bd5' : '#2f6bc0', lw * 0.96, h, d, [lx, h / 2, 0]);
      for (let v = 0; v < 4; v++) k.box('#1f4f94', lw * 0.6, 0.08, 0.05, [lx, h * 0.82 - v * 0.25, d / 2 + 0.01]);   // vents
      k.box(METAL, 0.15, 0.6, 0.12, [lx + lw * 0.3, h * 0.5, d / 2 + 0.03]);                                    // handle
      if (Math.random() < 0.35) k.box(pick(BRIGHTS), lw * 0.4, 0.5, 0.05, [lx - lw * 0.1, h * 0.65, d / 2 + 0.02], [0, 0, rnd(-0.2, 0.2)]); // sticker
    }
    k.box('#24538f', w, 0.3, d * 1.05, [0, h + 0.15, 0]);
  },
  bookshelf(k, w, d) {
    // Open-front bookcase: thin back + sides, shelves, and books you can see.
    const h = 5, back = -d / 2 + 0.2;
    k.box(WOOD_D, w, h, 0.3, [0, h / 2, back]);
    for (const sx of [-1, 1]) k.box(WOOD_D, 0.3, h, d * 0.8, [sx * (w / 2 - 0.15), h / 2, back + d * 0.4]);
    k.box(WOOD_D, w, 0.3, d * 0.8, [0, h, back + d * 0.4]);
    for (let s2 = 0; s2 < 3; s2++) {
      const y = 0.15 + s2 * 1.6;
      k.box(WOOD, w - 0.4, 0.15, d * 0.78, [0, y, back + d * 0.4]);
      let bx = -w / 2 + 0.5;
      while (bx < w / 2 - 0.7) {
        const bw = 0.3 + Math.random() * 0.3, bh = 0.8 + Math.random() * 0.5;
        const lean = Math.random() < 0.08 ? 0.3 : 0;
        k.box(pick(BRIGHTS), bw, bh, d * 0.55, [bx + bw / 2, y + bh / 2 + 0.08, back + d * 0.35], [0, 0, lean]);
        k.box('#f4f4f0', bw * 0.6, 0.12, 0.02, [bx + bw / 2, y + bh * 0.7, back + d * 0.63], [0, 0, lean]);   // spine label
        bx += bw + 0.04;
      }
      if (s2 === 2) { k.sphere('#2e86de', 1.0, [w * 0.35, y + 0.9, back + d * 0.4], null, 10); }            // little globe on top shelf
    }
    k.sphere('#ffd23f', 0.7, [-w * 0.35, h + 0.5, back + d * 0.35], null, 8);                              // trophy on top
    k.cyl('#ffd23f', 0.3, 0.5, 0.6, [-w * 0.35, h + 0.15, back + d * 0.35], null, 8);
  },
  backpack(k, w) {
    // A dropped school backpack, standing upright: boxy navy body, rounded top,
    // front pocket, straps and a dangling keychain.
    const bw = w * 0.85, bh = w * 1.15, bd = w * 0.55, navy = '#2f3d7a', trim = '#18c2ff';
    k.box(navy, bw, bh * 0.75, bd, [0, bh * 0.375, 0]);
    k.cyl(navy, bd, bd, bw, [0, bh * 0.75, 0], [0, 0, PI / 2], 16);                     // rounded top
    k.box('#24306a', bw * 0.75, bh * 0.38, bd * 0.35, [0, bh * 0.25, bd * 0.6]);           // front pocket
    k.box(trim, bw * 0.76, 0.12, bd * 0.36, [0, bh * 0.44, bd * 0.6]);                     // pocket zipper
    k.box(trim, bw * 0.95, 0.1, 0.1, [0, bh * 0.68, bd * 0.52]);                           // main zipper
    for (const s of [-1, 1]) k.box('#1b2550', bw * 0.18, bh * 0.85, 0.15, [s * bw * 0.28, bh * 0.45, -bd * 0.55]); // straps
    k.torus('#1b2550', bw * 0.35, 0.12, [0, bh * 0.75 + bd * 0.55, 0], [0, 0, PI / 2], 12); // grab handle
    k.cyl('#c0c0c0', 0.05, 0.05, 0.6, [bw * 0.3, bh * 0.4, bd * 0.8], null, 4);           // keychain
    k.sphere('#ffd23f', 0.45, [bw * 0.3, bh * 0.12, bd * 0.8], null, 8);                   // charm
    k.box('#ff3fa4', 0.6, 0.6, 0.05, [-bw * 0.25, bh * 0.58, bd * 0.52], [0, 0, 0.3]);     // sticker
  },

  // =============================== BOWLING =================================
  laneDivider(k, w, d) {
    k.box('#2a2440', w, 1.0, d, [0, 0.5, 0]);
    k.box('#48e5ff', w, 0.15, d * 1.05, [0, 1.05, 0]);                                    // glow strip
    for (let i = 0; i < Math.floor(w / 3); i++) k.cyl('#ffd23f', 0.3, 0.3, 0.1, [-w / 2 + 1.5 + i * 3, 1.15, 0], null, 8);
  },
  pins(k, w, d) {
    // Classic 10-pin triangle, glowing white pins with red stripes.
    const rows = [[0], [-0.6, 0.6], [-1.2, 0, 1.2], [-1.8, -0.6, 0.6, 1.8]];
    const sc = Math.min(w, d) / 4.2;
    rows.forEach((row, ri) => row.forEach(px => {
      const x = px * sc, z = (ri - 1.5) * sc * 1.0;
      k.sphere(WHITE, 0.95 * sc, [x, 0.6 * sc, z], [1, 1.25, 1], 10);
      k.cyl(WHITE, 0.45 * sc, 0.7 * sc, 0.9 * sc, [x, 1.4 * sc, z], null, 10);
      k.cyl('#e01e37', 0.5 * sc, 0.5 * sc, 0.15 * sc, [x, 1.55 * sc, z], null, 10);
      k.sphere(WHITE, 0.55 * sc, [x, 2.0 * sc, z], null, 8);
    }));
    k.box('#1b1630', w, 0.15, d, [0, 0.07, 0]);
  },
  ballReturn(k, w, d) {
    k.box('#3b3366', w, 1.5, d, [0, 0.75, 0]);
    k.cyl('#5a4fa0', w * 1.1, w * 1.1, d * 0.4, [0, 2.0, -d * 0.2], [PI / 2, 0, 0], 16);   // hood
    for (let i = 0; i < 3; i++) k.sphere(pick(['#ff3fa4', '#18c2ff', '#9b5de5', '#ffd23f']), w * 0.7, [0, 1.8, d * 0.15 + i * w * 0.72], null, 12);
  },
  ballRack(k, w, d) {
    k.box(METAL, w, 0.2, d, [0, 1.4, 0]);
    k.box(METAL, w, 0.2, d, [0, 2.8, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(DARK, 0.25, 0.25, 3.2, [sx * w * 0.45, 1.6, sz * d * 0.45], null, 6);
    const cols = ['#ff3fa4', '#18c2ff', '#ffd23f', '#7bd33f', '#9b5de5', '#ff7a00', '#ffffff', '#111111'];
    let i = 0;
    for (const y of [2.05, 3.45]) for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz += 2) {
      k.sphere(cols[i++ % cols.length], 1.2, [gx * w * 0.3, y, gz * d * 0.2], null, 12);
    }
  },
  shoeCounter(k, w, d, x) {
    k.box('#2a2440', w, 3.0, d, [0, 1.5, 0]);
    k.box('#ff3fa4', w, 0.2, d * 1.1, [0, 3.1, 0]);
    for (let i = 0; i < 6; i++) {                                                          // rental shoes!
      const c = i % 2 ? '#e01e37' : '#18c2ff';
      k.box(c, 0.7, 0.45, 1.3, [-w / 2 + 1 + i * (w - 2) / 5, 3.45, 0]);
      k.box(WHITE, 0.72, 0.15, 1.32, [-w / 2 + 1 + i * (w - 2) / 5, 3.25, 0]);
    }
    x.screen(c => {
      c.fillStyle = '#120f22'; c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#48e5ff'; c.font = 'bold 34px sans-serif'; c.fillText('SHOES', 70, 44);
    }, w * 0.6, 1.0, [0, 1.8, d / 2 + 0.02], [0, PI, 0]);
  },

  // =============================== ROLLER RINK =============================
  rinkIsland(k, w) {
    const r = w / 2;
    k.cyl('#ff3fa4', w, w, 1.2, [0, 0.6, 0], null, 28);                                   // padded wall
    k.cyl('#ffffff', w * 1.02, w * 1.02, 0.2, [0, 1.2, 0], null, 28);
    k.cyl('#2a2440', w * 0.9, w * 0.9, 1.25, [0, 0.62, 0], null, 28);
    k.cyl(METAL, 0.25, 0.25, 7, [0, 4.5, 0], null, 6);                                    // disco ball pole
    k.sphere('#d8dde6', 3.2, [0, 8.2, 0], null, 14);                                      // disco ball
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4, yy = Math.sin(i * 1.7) * 1.2;
      k.box(pick(['#ffffff', '#48e5ff', '#ff3fa4', '#ffd23f']), 0.4, 0.4, 0.05, [Math.cos(a) * 1.55, 8.2 + yy, Math.sin(a) * 1.55], [0, -a + PI / 2, 0]);
    }
    for (let i = 0; i < 6; i++) k.sphere(pick(BRIGHTS), 0.6, [Math.cos(i) * r * 0.6, 1.4, Math.sin(i) * r * 0.6], null, 6); // lights
  },
  rail(k, w, d) {
    k.box('#ffd23f', w, 0.3, d * 0.8, [0, 2.4, 0]);
    for (let i = 0; i <= Math.floor(w / 2); i++) k.cyl(METAL, 0.2, 0.2, 2.4, [-w / 2 + i * (w / Math.floor(w / 2)), 1.2, 0], null, 6);
    k.box('#2a2440', w, 0.8, d * 0.6, [0, 0.4, 0]);
  },
  djBooth(k, w, d, x) {
    k.box('#1d1a33', w, 2.8, d, [0, 1.4, 0]);
    k.box('#9b5de5', w * 1.02, 0.2, d * 1.02, [0, 2.9, 0]);
    for (const sx of [-1, 1]) {
      k.cyl('#111', 1.3, 1.3, 0.15, [sx * w * 0.22, 3.05, 0], null, 18);                  // turntables
      k.cyl('#ff3fa4', 0.4, 0.4, 0.18, [sx * w * 0.22, 3.08, 0], null, 10);
    }
    k.box('#333', 1.2, 0.2, 0.9, [0, 3.05, 0]);                                           // mixer
    for (let i = 0; i < 4; i++) k.cyl(pick(BRIGHTS), 0.15, 0.15, 0.25, [-0.4 + i * 0.27, 3.25, 0], null, 6);
    for (const sx of [-1, 1]) {                                                           // speakers
      k.box('#111', 1.4, 3.5, 1.4, [sx * (w / 2 + 0.9), 1.75, 0]);
      k.cyl('#444', 1.0, 1.0, 0.1, [sx * (w / 2 + 0.9), 2.5, 0.72], [PI / 2, 0, 0], 14);
      k.cyl('#444', 0.6, 0.6, 0.1, [sx * (w / 2 + 0.9), 1.1, 0.72], [PI / 2, 0, 0], 12);
    }
    x.screen(c => {
      const g = c.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, '#ff3fa4'); g.addColorStop(1, '#48e5ff');
      c.fillStyle = '#120f22'; c.fillRect(0, 0, 256, 64); c.fillStyle = g; c.font = 'bold 40px sans-serif'; c.fillText('DJ', 105, 46);
    }, w * 0.7, 1.2, [0, 1.5, d / 2 + 0.02], [0, PI, 0]);
  },
  bench(k, w, d) {
    k.box(WOOD, w, 0.3, d, [0, 1.3, 0]);
    k.box(WOOD_D, w * 0.2, 1.2, d * 0.9, [0, 0.6, 0]);
    for (let i = 0; i < 3; i++) {                                                         // skates left on the bench
      const z = -d / 2 + 1.5 + i * (d - 3) / 2;
      k.box(pick(['#ffffff', '#ff9fb6', '#48e5ff']), 0.8, 0.9, 1.3, [0, 1.95, z]);
      for (const wz of [-0.4, 0.4]) k.cyl('#ffd23f', 0.4, 0.4, 0.3, [0, 1.45, z + wz], [0, 0, PI / 2], 8);
    }
  },
  skateRack(k, w) {
    k.cyl(METAL, 0.3, 0.3, 4.5, [0, 2.25, 0], null, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      k.box(pick(['#ffffff', '#ff3fa4', '#48e5ff', '#ffd23f']), 0.8, 1.0, 1.2, [Math.cos(a) * w * 0.32, 2 + (i % 2) * 1.4, Math.sin(a) * w * 0.32], [0, -a, 0]);
    }
  },

  // =============================== MALL ====================================
  fountain(k, w) {
    const r = w / 2;
    k.cyl('#d8d2c4', w, w * 1.05, 1.2, [0, 0.6, 0], null, 28);
    k.cyl('#3fb6ff', w * 0.9, w * 0.9, 1.25, [0, 0.65, 0], null, 28);                    // water
    k.cyl('#d8d2c4', w * 0.35, w * 0.4, 2.2, [0, 1.8, 0], null, 16);
    k.cyl('#d8d2c4', w * 0.55, w * 0.5, 0.4, [0, 3.0, 0], null, 18);
    k.cyl('#7fd6ff', w * 0.48, w * 0.48, 0.42, [0, 3.05, 0], null, 18);
    k.cyl('#bfeaff', 0.4, 0.8, 3.0, [0, 4.6, 0], null, 10);                               // spout
    for (let i = 0; i < 8; i++) k.sphere('#bfeaff', 0.5, [Math.cos(i) * r * 0.35, 4.0, Math.sin(i) * r * 0.35], null, 6);
    for (let i = 0; i < 10; i++) k.cyl('#ffd23f', 0.35, 0.35, 0.05, [rnd(-r, r) * 0.6, 1.3, rnd(-r, r) * 0.6], null, 8); // wishing coins
  },
  table(k, w) {
    k.cyl(WHITE, w * 0.6, w * 0.6, 0.2, [0, 2.6, 0], null, 18);
    k.cyl(METAL, 0.3, 0.3, 2.6, [0, 1.3, 0], null, 8);
    k.cyl(METAL, w * 0.3, w * 0.3, 0.1, [0, 0.05, 0], null, 12);
    for (let i = 0; i < 3; i++) {                                                         // chairs
      const a = (i / 3) * PI * 2 + 0.4, cx = Math.cos(a) * w * 0.42, cz = Math.sin(a) * w * 0.42;
      k.cyl('#ff7a00', 1.0, 1.0, 0.15, [cx, 1.5, cz], null, 12);
      k.cyl(METAL, 0.12, 0.12, 1.5, [cx, 0.75, cz], null, 5);
    }
    k.box('#e01e37', 0.9, 0.5, 0.6, [0.3, 2.95, 0.2]);                                    // fries
    for (let i = 0; i < 6; i++) k.box('#ffd23f', 0.1, 0.6, 0.1, [0.1 + i * 0.08, 3.3, 0.2]);
    k.cyl('#ffffff', 0.45, 0.4, 0.8, [-0.4, 3.1, -0.2], null, 8);                          // soda cup
    k.cyl('#e01e37', 0.06, 0.06, 0.6, [-0.35, 3.7, -0.2], [0.2, 0, 0], 4);
  },
  foodCounter(k, w, d, x) {
    k.box('#e8452c', w, 3.0, d * 0.6, [0, 1.5, d * 0.15]);
    k.box(WHITE, w * 1.02, 0.25, d * 0.62, [0, 3.1, d * 0.15]);
    k.box('#c33520', w, 2.5, 0.3, [0, 5.0, -d * 0.4]);                                     // menu board backing
    for (let i = 0; i < 4; i++) k.cyl(['#ffd23f', '#e01e37', '#7bd33f', '#ff7a00'][i], 0.8, 0.8, 0.8, [-w * 0.35 + i * w * 0.23, 3.6, d * 0.2], null, 10); // food
    k.box('#5a3a1e', 1.2, 0.2, 1.2, [w * 0.4, 3.3, d * 0.2]);                              // register
    k.box('#333', 0.9, 0.7, 0.3, [w * 0.4, 3.8, d * 0.1]);
    x.screen(c => {
      c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 256, 96);
      c.fillStyle = '#c33520'; c.font = 'bold 30px sans-serif'; c.fillText('BURGER', 14, 38); c.fillText('BLAST', 14, 78);
      c.font = '18px sans-serif'; c.fillStyle = '#111'; c.fillText('Fries  $2', 150, 30); c.fillText('Shake $3', 150, 56); c.fillText('Combo $6', 150, 82);
    }, w * 0.9, 2.2, [0, 5.0, -d * 0.4 + 0.16], [0, PI, 0]);
  },
  kiosk(k, w, d, x) {
    k.box('#ffffff', w, 2.6, d, [0, 1.3, 0]);
    k.box('#18c2ff', w * 1.05, 0.3, d * 1.05, [0, 2.75, 0]);
    k.box('#18c2ff', w * 1.1, 0.3, d * 1.1, [0, 5.5, 0]);                                  // canopy
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(METAL, 0.15, 0.15, 2.8, [sx * w * 0.45, 4.1, sz * d * 0.45], null, 5);
    for (let i = 0; i < 8; i++) k.box(pick(BRIGHTS), 0.35, 0.65, 0.08, [-w * 0.38 + (i % 4) * w * 0.25, 3.3 + Math.floor(i / 4) * 0.8, d * 0.45]); // phone cases
    x.screen(c => { c.fillStyle = '#18c2ff'; c.fillRect(0, 0, 256, 48); c.fillStyle = '#fff'; c.font = 'bold 26px sans-serif'; c.fillText('CASE CRAZE', 40, 34); },
      w * 0.9, 0.5, [0, 5.5, d * 0.56], [0, PI, 0]);
  },
  // =============================== STRUCTURES ==============================
  // Things to paint, climb and fight over. Colors follow the level's theme (x.theme).
  crateStack(k, w, d) {
    crateBox(k, w, d, 2.4, 0, 0, 0);
    const tw = Math.max(2, w * 0.62), td = Math.max(2, d * 0.62);
    crateBox(k, w, d, 2.4, 0, 2.4, 0, '#b98444');
    void tw; void td;
  },
  toyCrate(k, w, d) {
    const c = ['#e3262f', '#1fa64a', '#2f6fe0', '#ffd23f'][Math.floor(Math.random() * 4)];
    k.box(c, w, 2.4, d, [0, 1.2, 0]); k.box('#fff', w + 0.06, 2.42, d * 0.16, [0, 1.2, 0]); k.box('#fff', w * 0.16, 2.42, d + 0.06, [0, 1.2, 0]);
  },
  rack(k, w, d) {
    const long = Math.max(w, d), ax = w >= d;
    k.box('#2b3242', w * 0.94, 6.0, d * 0.94, [0, 3.0, 0]);          // solid back board: this is a wall of shelving, not a frame you can walk through
    for (const y of [0.2, 2.2, 4.2, 6.1]) k.box('#3d4658', w, 0.22, d, [0, y, 0]);
    const n = Math.max(2, Math.round(long / 5));
    for (let i = 0; i <= n; i++) { const o = -long / 2 + (long * i) / n; for (const s of [-1, 1]) k.box('#ff7a00', 0.3, 6.2, 0.3, ax ? [o * 0.985, 3.1, s * (d / 2 - 0.15)] : [s * (w / 2 - 0.15), 3.1, o * 0.985]); }
    const cols = ['#c4914e', '#b98444', '#8fa3b8', '#d9a35b'];
    for (let lv = 0; lv < 3; lv++) for (let i = 0; i < n; i++) {
      const o = -long / 2 + (long * (i + 0.5)) / n, bw = (long / n) * 0.78, bd = Math.min(w, d) * 0.8;
      k.box(cols[(i + lv) % 4], ax ? bw : bd, 1.5, ax ? bd : bw, ax ? [o, 0.31 + lv * 2 + 0.75, 0] : [0, 0.31 + lv * 2 + 0.75, o]);
    }
  },
  platform(k, w, d, x) {
    const T = SKIN[x?.theme] || SKIN.warehouse, H = x?.hgt || 4.8, up = H - 2.8;
    k.box(T.deckSide, w, H - 0.3, d, [0, (H - 0.3) / 2, 0]);
    k.box(T.deck, w + 0.3, 0.32, d + 0.3, [0, 2.64 + up, 0]);
    // Plank / panel lines and a bright safety edge.
    const n = Math.max(2, Math.round(w / 3));
    for (let i = 1; i < n; i++) k.box(T.deckLine, 0.1, 0.34, d + 0.3, [-w / 2 + (w * i) / n, 2.64 + up, 0]);
    for (const s of [-1, 1]) { k.box(T.edge, w + 0.34, 0.2, 0.3, [0, 2.72 + up, s * (d / 2 + 0.02)]); k.box(T.edge, 0.3, 0.2, d + 0.34, [s * (w / 2 + 0.02), 2.72 + up, 0]); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(T.post, 0.5, H - 0.2, 0.5, [sx * (w / 2 - 0.2), (H - 0.2) / 2, sz * (d / 2 - 0.2)]);
  },
  ramp(k, w, d, x) {
    const T = SKIN[x?.theme] || SKIN.warehouse, dir = x?.dir || 'e', h0 = x?.h0 || 0, h1 = x?.h1 || 4.8;
    const horiz = dir === 'e' || dir === 'w', n = Math.round(horiz ? w : d), len = horiz ? w : d;
    for (let i = 0; i < n; i++) {
      const hgt = h0 + ((h1 - h0) * (i + 1)) / n, o = -len / 2 + (i + 0.5) * (len / n);
      // Local axes are turned half a circle from the map: map +x is local -x, map +y is local +z.
      const g = dir === 'e' || dir === 's' ? o : -o;
      const pos = horiz ? [-g, hgt / 2, 0] : [0, hgt / 2, g];
      k.box(i % 2 ? T.deck : T.deckLine, horiz ? len / n + 0.02 : w, hgt, horiz ? d : len / n + 0.02, pos);
    }
    for (const s of [-1, 1]) k.box(T.edge, horiz ? w : 0.22, 0.16, horiz ? 0.22 : d, horiz ? [0, 0.08, s * (d / 2)] : [s * (w / 2), 0.08, 0]);
  },
  // A raised walkway on four pillars, with an arch underneath and low rails. You can walk under it.
  bridge(k, w, d, x) {
    const T = SKIN[x?.theme] || SKIN.warehouse, H = x?.hgt || 6, ax = w >= d, L = Math.max(w, d), W = Math.min(w, d);
    const at = (o, y, s2, sz) => (ax ? [o, y, s2] : [s2, y, o]);
    const n = Math.max(4, Math.round(L / 3));
    if (x?.grate) {
      // Grated deck: dark metal slats with gaps (swimmers slip through, you can see down).
      for (const s2 of [-1, 1]) k.box('#2b2f3a', ax ? L : 0.4, 0.5, ax ? 0.4 : L, at(0, H - 0.3, s2 * (W / 2 - 0.2)));
      for (let o = -L / 2 + 0.3; o < L / 2; o += 0.85) k.box(o % 3 < 0.85 ? '#4a5262' : '#3a4150', ax ? 0.42 : W, 0.22, ax ? W : 0.42, at(o, H - 0.12, 0));
    } else {
      k.box(T.deckSide, ax ? L : W, 0.5, ax ? W : L, [0, H - 0.5, 0]);
      k.box(T.deck, ax ? L + 0.2 : W + 0.2, 0.28, ax ? W + 0.2 : L + 0.2, [0, H - 0.12, 0]);
      for (let i = 1; i < n; i++) { const o = -L / 2 + (L * i) / n; k.box(T.deckLine, ax ? 0.1 : W + 0.2, 0.3, ax ? W + 0.2 : 0.1, at(o, H - 0.12, 0)); }
    }
    // Rails (just for looks: you can step off anywhere) and posts.
    for (const s2 of [-1, 1]) {
      k.box(T.edge, ax ? L : 0.18, 0.18, ax ? 0.18 : L, at(0, H + 1.0, s2 * (W / 2 - 0.1)));
      for (let i = 0; i <= n; i += 2) { const o = -L / 2 + (L * i) / n; k.box(T.post, 0.2, 1.0, 0.2, at(o * 0.98, H + 0.5, s2 * (W / 2 - 0.1))); }
      // The arch: a curved rib under each edge.
      const seg = 14;
      for (let i = 0; i < seg; i++) {
        const t0 = i / seg, t1 = (i + 1) / seg, o0 = -L / 2 + L * t0, o1 = -L / 2 + L * t1, y0 = (H - 1.1) * Math.sin(Math.PI * t0), y1 = (H - 1.1) * Math.sin(Math.PI * t1);
        const len = Math.hypot(o1 - o0, y1 - y0), ang = Math.atan2(y1 - y0, o1 - o0);
        k.box(T.post, ax ? len + 0.1 : 0.5, 0.5, ax ? 0.5 : len + 0.1, at((o0 + o1) / 2, (y0 + y1) / 2 + 0.3, s2 * (W / 2 - 0.3)), ax ? [0, 0, ang] : [-ang, 0, 0]);
      }
    }
    // Four pillars: paint one and swim up.
    for (const f of [0.3, 0.7]) for (const e of [-1, 1]) k.box(T.wall, 2, H - 0.5, 2, at(-L / 2 + L * f, (H - 0.5) / 2, e * (W / 2 - 1)));
  },
  // Stand under a paint barrel (the barrel itself is drawn by the game, so it can burst and come back).
  barrelStand(k, w) {
    k.cyl('#3d4658', w * 0.94, w * 1.02, 2.2, [0, 1.1, 0], null, 16);
    k.cyl('#1d2433', w * 1.06, w * 1.06, 0.22, [0, 0.11, 0], null, 16);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(i % 2 ? '#1d2433' : '#ffd23f', w * 0.34, 0.34, 0.08, [Math.cos(a) * w * 0.49, 1.7, Math.sin(a) * w * 0.49], [0, -a + Math.PI / 2, 0]); }
  },
  // Base of the plaza sprinkler totem.
  totemBase(k, w) {
    k.cyl('#5a6474', w * 0.92, w * 1.02, 2.6, [0, 1.3, 0], null, 18);
    k.cyl('#f4f7fb', w * 1.0, w * 1.0, 0.2, [0, 2.5, 0], null, 18);
    k.cyl('#2b3242', w * 1.08, w * 1.08, 0.25, [0, 0.12, 0], null, 18);
  },
  lowWall(k, w, d, x) {
    const T = SKIN[x?.theme] || SKIN.warehouse;
    k.box(T.wall, w, 2.4, d, [0, 1.2, 0]); k.box(T.wallCap, w + 0.25, 0.25, d + 0.25, [0, 2.5, 0]);
    const long = Math.max(w, d), ax = w >= d;
    for (let o = -long / 2 + 1.5; o < long / 2 - 0.5; o += 3) k.box(T.wallCap, ax ? 0.12 : w + 0.04, 2.4, ax ? d + 0.04 : 0.12, ax ? [o, 1.2, 0] : [0, 1.2, o]);
  },
  barrel(k, w) {
    const r = w * 1.04, c = ['#2f6fe0', '#e3262f', '#ffb703', '#2a9d8f'][Math.floor(Math.random() * 4)];   // as wide as what blocks you
    k.cyl(c, r, r, 2.4, [0, 1.2, 0], null, 14);
    for (const y of [0.5, 1.2, 1.9]) k.cyl('#1d2433', r * 1.05, r * 1.05, 0.14, [0, y, 0], null, 14);
    k.cyl('#1d2433', r * 0.9, r * 0.9, 0.06, [0, 2.42, 0], null, 14);
  },
  pillar(k, w, d, x) {
    const T = SKIN[x?.theme] || SKIN.subway;
    k.cyl(T.wall, w * 0.8, w * 0.8, 9, [0, 4.5, 0], null, 12);
    k.cyl(T.edge, w * 0.86, w * 0.86, 1.2, [0, 3.2, 0], null, 12);
    k.cyl(T.wallCap, w, w, 0.5, [0, 0.25, 0], null, 12); k.cyl(T.wallCap, w, w * 0.8, 0.6, [0, 8.7, 0], null, 12);
  },
  bollard(k, w) {
    k.cyl('#2b2f3a', w * 0.7, w * 0.9, 1.3, [0, 0.65, 0], null, 12); k.cyl('#ffd23f', w * 1.0, w * 0.7, 0.35, [0, 1.45, 0], null, 12);
  },
  // ---- Docks
  container(k, w, d) { containerBox(k, w, d, 0, pickOf(CONT)); },
  containerStack(k, w, d) { containerBox(k, w, d, 0, pickOf(CONT)); containerBox(k, w, d, 5.0, pickOf(CONT)); },
  // ---- Mall
  storefront(k, w, d) {
    const c = pickOf(['#ff2e88', '#19e3d1', '#ff8a3d', '#9b5cff', '#ffd23f']);
    k.box('#3a2f6a', w, 6.5, d, [0, 3.25, 0]); k.box(c, w + 0.2, 1.3, d + 0.2, [0, 5.6, 0]);
    k.box('#c8b8ff', w * 0.8, 3.2, 0.12, [0, 2.2, d / 2 + 0.03]); k.box('#2b2f3a', w * 0.84, 0.16, 0.16, [0, 3.85, d / 2 + 0.05]);
    k.box(c, w * 0.9, 0.5, 1.2, [0, 4.5, d / 2 + 0.5], [0.35, 0, 0]);
  },
  kioskBlock(k, w, d) {
    const c = pickOf(['#ff2e88', '#19e3d1', '#ff8a3d', '#9b5cff']);
    k.box('#3a2f6a', w, 3.2, d, [0, 1.6, 0]); k.box(c, w + 0.5, 0.5, d + 0.5, [0, 3.45, 0]);
    k.box('#f4f0ff', w * 0.9, 0.9, d * 0.9, [0, 4.15, 0]); k.box(c, w * 0.6, 0.5, d * 0.6, [0, 4.35, 0]);
    k.box('#2b2f3a', w * 0.7, 1.3, 0.1, [0, 2.2, d / 2 + 0.03]);
  },
  planterWall(k, w, d) {
    k.box('#3a2f6a', w, 1.9, d, [0, 0.95, 0]); k.box('#19e3d1', w + 0.2, 0.22, d + 0.2, [0, 1.9, 0]);
    const long = Math.max(w, d), ax = w >= d, n = Math.max(2, Math.round(long / 2.2));
    for (let i = 0; i < n; i++) { const o = -long / 2 + (long * (i + 0.5)) / n; k.sphere(i % 2 ? '#1f8a6a' : '#2aa37a', Math.min(w, d) * 1.05, ax ? [o, 2.1, 0] : [0, 2.1, o], [1, 0.75, 1], 8); }
  },
  // ---- Water park
  slideTower(k, w, d) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('#f4f0ff', 0.5, 8, 0.5, [sx * (w / 2 - 0.3), 4, sz * (d / 2 - 0.3)]);
    k.box('#3a2a7a', w * 0.9, 7.8, d * 0.9, [0, 3.9, 0]);              // solid core
    for (let y = 1.3; y < 7.8; y += 1.3) k.box('#4a3a90', w * 0.92, 0.12, d * 0.92, [0, y, 0]);
    for (const y of [2.6, 5.2, 7.8]) k.box('#19e3d1', w, 0.35, d, [0, y, 0]);
    k.box('#ffd23f', w + 0.3, 0.3, d + 0.3, [0, 8.05, 0]);
    k.box('#ff2e88', w * 0.9, 1.1, 0.25, [0, 6.6, d / 2 - 0.1]); k.box('#ff2e88', 0.25, 1.1, d * 0.9, [w / 2 - 0.1, 6.6, 0]);
    // The slide: a tube curling down one side.
    for (let i = 0; i < 9; i++) { const a = i * 0.7, y = 7.2 - i * 0.8; k.box(i % 2 ? '#ff2e88' : '#ff8a3d', w * 0.55, 0.7, d * 0.3, [Math.cos(a) * w * 0.28, y, Math.sin(a) * d * 0.28], [0, -a, 0.25]); }
  },
  poolRim(k, w, d) {
    k.box('#3a7bff', w, 1.1, d, [0, 0.55, 0]); k.box('#ffd23f', w + 0.2, 0.24, d + 0.2, [0, 1.2, 0]);
    const long = Math.max(w, d), ax = w >= d;
    for (let o = -long / 2 + 1; o < long / 2; o += 2) k.box('#ff2e88', ax ? 0.9 : w + 0.22, 0.26, ax ? d + 0.22 : 0.9, ax ? [o, 1.2, 0] : [0, 1.2, o]);
  },
  lifeguard(k, w, d) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('#ffd23f', 0.35, 4.6, 0.35, [sx * (w / 2 - 0.25), 2.3, sz * (d / 2 - 0.25)]);
    k.box('#7b4fe0', w * 0.9, 3.0, d * 0.9, [0, 1.5, 0]);              // boarded-in base
    for (let y = 0.6; y < 3; y += 0.6) k.box('#6a3fd0', w * 0.92, 0.08, d * 0.92, [0, y, 0]);
    k.box('#ff2e88', w, 0.3, d, [0, 3.0, 0]); k.box('#f4f0ff', w, 1.6, 0.25, [0, 3.9, -d / 2 + 0.15]);
    k.box('#ff2e88', w + 0.6, 0.25, d + 0.6, [0, 4.75, 0]); k.box('#19e3d1', w * 0.5, 0.26, d + 0.62, [0, 4.76, 0]);
    for (const y of [0.9, 1.8]) k.box('#ffd23f', w * 0.7, 0.2, 0.25, [0, y, d / 2 - 0.2]);
  },
  tubeStack(k, w) {
    const cs = ['#ff2e88', '#ffd23f', '#19e3d1', '#ff8a3d'];
    // Sized to exactly what blocks you, with a post through the middle so there's no empty-looking hole.
    for (let i = 0; i < 4; i++) k.torus(cs[i], w * 0.7, w * 0.34, [0, 0.3 + i * 0.6, 0], null, 16);
    k.cyl('#9b5cff', w * 0.5, w * 0.5, 2.4, [0, 1.2, 0], null, 10); k.sphere('#ff2e88', w * 0.55, [0, 2.45, 0], [1, 0.5, 1], 8);
  },
  // ---- Junkyard
  car(k, w, d) { carBody(k, w, d, 0, pickOf(CARS)); },
  carStack(k, w, d) { carBody(k, w, d, 0, pickOf(CARS)); carBody(k, w, d, 2.5, pickOf(CARS), 0.12); },
  tireWall(k, w, d) {
    const long = Math.max(w, d), ax = w >= d, r = Math.min(w, d) * 0.62, n = Math.max(2, Math.round(long / (r * 1.7)));
    for (let lv = 0; lv < 4; lv++) for (let i = 0; i < n; i++) {
      const o = -long / 2 + (long * (i + 0.5)) / n + (lv % 2 ? 0 : 0);
      k.torus(lv % 2 ? '#23262e' : '#2d313b', r * 1.5, r * 0.62, ax ? [o, 0.33 + lv * 0.64, 0] : [0, 0.33 + lv * 0.64, o], null, 12);
    }
    k.box('#1b1e25', w * 0.96, 2.5, d * 0.96, [0, 1.25, 0]);                     // solid core: no gaps between or through the tires
  },
  scrapPile(k, w) {
    const cs = ['#8a5a3a', '#6b7a8f', '#a34a2a', '#4d5565', '#c27c2c'];
    k.cyl('#5b4636', w * 0.86, w * 1.02, 1.6, [0, 0.8, 0], null, 12); k.sphere('#5b4636', w * 0.98, [0, 1.6, 0], [1, 0.9, 1], 10);   // as wide as what blocks you
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = w * (0.08 + (i % 3) * 0.1); k.box(cs[i % 5], w * 0.7, w * 0.35, w * 0.5, [Math.cos(a) * r, 1.2 + (i % 4) * 0.5, Math.sin(a) * r], [i * 0.7, a, i * 0.4]); }
    k.cyl('#6b7a8f', 0.2, 0.2, w * 1.6, [0, 2.4, 0], [0.9, 0.4, 0.3], 6);
  },
  // ---- Pirate cove
  mast(k, w) {
    k.cyl('#7a4e2a', w * 0.7, w * 0.9, 11, [0, 5.5, 0], null, 10);
    k.cyl('#5a3a1e', w * 1.15, w * 1.15, 0.4, [0, 0.2, 0], null, 10);
    k.box('#5a3a1e', w * 7, 0.35, 0.35, [0, 9.4, 0]); k.box('#5a3a1e', w * 5.4, 0.3, 0.3, [0, 5.6, 0]);
    k.box('#f6efe0', w * 6.4, 3.5, 0.12, [0, 7.5, 0.25]); k.box('#e3262f', w * 6.4, 0.5, 0.14, [0, 7.5, 0.27]);
    k.cyl('#5a3a1e', w * 1.5, w * 1.2, 0.9, [0, 10.4, 0], null, 10);
    k.box('#1d2433', w * 2.2, 1.2, 0.08, [w * 1.2, 11.4, 0]);
  },
  chest(k, w, d) {
    k.box('#7a4e2a', w, 1.4, d, [0, 0.7, 0]); k.cyl('#8b5a2b', d, d, w, [0, 1.4, 0], [0, 0, Math.PI / 2], 12);
    for (const sx of [-0.36, 0, 0.36]) k.box('#ffd23f', w * 0.09, 2.15, d + 0.08, [sx * w, 1.05, 0]);
    k.box('#ffd23f', w * 0.2, 0.5, 0.2, [0, 1.3, d / 2 + 0.05]);
  },
  dockWall(k, w, d) {
    const long = Math.max(w, d), ax = w >= d, n = Math.max(2, Math.round(long / 1.6));
    for (let i = 0; i < n; i++) { const o = -long / 2 + (long * (i + 0.5)) / n, h = 2.4 + (i % 3) * 0.12; k.cyl(i % 2 ? '#7a4e2a' : '#8b5a2b', Math.min(w, d) * 0.95, Math.min(w, d) * 0.95, h, ax ? [o, h / 2, 0] : [0, h / 2, o], null, 8); }
    k.box('#d9c9a3', ax ? long : 0.2, 0.2, ax ? 0.2 : long, [0, 1.6, 0]);
  },
  cannon(k, w, d) {
    k.box('#8b5a2b', w, 0.5, d, [0, 0.25, 0]); k.box('#6e4623', w * 0.96, 0.12, d * 0.96, [0, 0.56, 0]);   // gun deck: the whole space it blocks
    k.box('#7a4e2a', w * 0.8, 0.8, d * 0.7, [0, 0.9, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('#5a3a1e', 0.9, 0.9, 0.3, [sx * w * 0.42, 0.45, sz * d * 0.25], [0, 0, Math.PI / 2], 10);
    k.cyl('#23262e', 0.8, 1.1, w * 1.1, [0, 1.5, 0.3], [Math.PI / 2 - 0.25, 0, 0], 12); k.cyl('#3a3f4c', 1.0, 1.0, 0.3, [0, 1.75, w * 0.5], [Math.PI / 2 - 0.25, 0, 0], 12);
  },
  // ---- Subway
  trainCar(k, w, d) {
    const ax = w >= d, L = Math.max(w, d), W = Math.min(w, d);
    const b = (c, l, h, t, o, y, s) => k.box(c, ax ? l : t, h, ax ? t : l, ax ? [o, y, s] : [s, y, o]);
    b('#e9e4ff', L, 4.2, W, 0, 3.0, 0); b('#2a2050', L, 0.9, W * 0.92, 0, 0.55, 0);
    b('#e9eef5', L * 0.98, 0.5, W * 0.9, 0, 5.2, 0);
    b('#ff2e88', L + 0.04, 0.45, W + 0.06, 0, 2.0, 0); b('#19e3d1', L + 0.04, 0.3, W + 0.06, 0, 1.45, 0);
    const n = Math.max(3, Math.round(L / 4.5));
    for (let i = 0; i < n; i++) { const o = -L / 2 + (L * (i + 0.5)) / n; b(i % 3 === 1 ? '#4a4680' : '#ffe9a8', (L / n) * 0.62, i % 3 === 1 ? 3.0 : 1.5, W + 0.1, o, i % 3 === 1 ? 2.5 : 3.6, 0); }
    for (const e of [-1, 1]) for (const s of [-1, 1]) for (const q of [0.34, 0.44]) k.cyl('#23262e', 1.0, 1.0, 0.4, ax ? [e * L * q, 0.5, s * W * 0.42] : [s * W * 0.42, 0.5, e * L * q], ax ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], 10);
  },
  ticketBooth(k, w, d) {
    k.box('#9b5cff', w, 5, d, [0, 2.5, 0]); k.box('#f4f0ff', w + 0.3, 0.4, d + 0.3, [0, 5.1, 0]);
    k.box('#ffe9a8', w * 0.8, 1.8, d + 0.06, [0, 3.2, 0]); k.box('#ffe9a8', w + 0.06, 1.8, d * 0.8, [0, 3.2, 0]);
    k.box('#ffd23f', w + 0.1, 0.4, d + 0.1, [0, 1.9, 0]);
  },
  turnstile(k, w, d) {
    const long = Math.max(w, d), ax = w >= d, n = Math.max(2, Math.round(long / 2.6));
    for (let i = 0; i <= n; i++) { const o = -long / 2 + (long * i) / n; k.box('#b9c2cf', ax ? 0.6 : Math.max(1, w), 2.4, ax ? Math.max(1, d) : 0.6, ax ? [o * 0.97, 1.2, 0] : [0, 1.2, o * 0.97]); k.box('#e3262f', ax ? 0.62 : Math.max(1, w) + 0.02, 0.3, ax ? Math.max(1, d) + 0.02 : 0.62, ax ? [o * 0.97, 2.1, 0] : [0, 2.1, o * 0.97]); }
    k.box('#8792a3', ax ? long : 0.25, 0.25, ax ? 0.25 : long, [0, 1.3, 0]);
    k.box('#5a6474', ax ? long : Math.max(1, w) * 0.8, 2.2, ax ? Math.max(1, d) * 0.8 : long, [0, 1.1, 0]);   // solid barrier between the posts
  },
  // =============================== SPLAT CITY ==============================
  building(k, w, d) {
    k.box('#8d99ad', w, 8, d, [0, 4, 0]);
    k.box('#6f7b90', w + 0.3, 0.5, d + 0.3, [0, 8, 0]);
    for (let y = 1.6; y < 7.5; y += 2) for (let x = -w / 2 + 1.2; x < w / 2 - 0.6; x += 2) k.box('#bfe3ff', 1.1, 1.1, 0.1, [x, y, d / 2 + 0.03]);
  },
  crate(k, w, d) { crateBox(k, w, d, 2.4, 0, 0, 0); },
  planter(k, w) {
    k.cyl('#c97b4a', w, w * 0.8, 1.6, [0, 0.8, 0], null, 16);
    k.cyl('#5a3a1e', w * 0.92, w * 0.92, 0.1, [0, 1.6, 0], null, 16);
    for (let i = 0; i < 7; i++) k.sphere(i % 2 ? '#3fa34d' : '#2e8b3e', w * 0.5, [Math.cos(i) * w * 0.2, 2.3 + (i % 3) * 0.5, Math.sin(i) * w * 0.2], null, 8);
    k.sphere('#ff3fa4', 0.5, [0.4, 3.4, 0.3], null, 6);
  },

  // =============================== BEDROOM (you're tiny!) ==================
  bed(k, w, d) {
    const h = 5;
    k.box(WOOD_D, w, h * 0.5, d, [0, h * 0.25, 0]);                                       // frame
    k.box('#f4f4f0', w * 0.96, h * 0.25, d * 0.95, [0, h * 0.62, 0]);                     // mattress
    k.box('#4361ee', w * 0.98, h * 0.12, d * 0.65, [0, h * 0.8, d * 0.17]);               // comforter
    for (let i = 0; i < 6; i++) k.box('#f72585', w * 0.98, h * 0.13, 0.25, [0, h * 0.8, d * 0.17 - d * 0.3 + i * d * 0.12]); // stripes
    k.box('#ffffff', w * 0.4, h * 0.15, d * 0.2, [-w * 0.22, h * 0.83, -d * 0.33], [0, 0, 0.05]); // pillows
    k.box('#ffffff', w * 0.4, h * 0.15, d * 0.2, [w * 0.22, h * 0.83, -d * 0.33], [0, 0, -0.05]);
    k.box(WOOD_D, w, h * 0.9, 0.6, [0, h * 0.45, -d / 2]);                                 // headboard
    k.sphere('#a0522d', 2.2, [w * 0.25, h * 1.0, d * 0.05], [1, 0.8, 0.8], 10);           // teddy bear
    k.sphere('#a0522d', 1.4, [w * 0.25, h * 1.0 + 1.3, d * 0.05], null, 10);
    for (const s of [-1, 1]) k.sphere('#a0522d', 0.6, [w * 0.25 + s * 0.6, h * 1.0 + 1.9, d * 0.05], null, 6);
  },
  tvConsole(k, w, d, x) {
    k.box('#2b2d42', w, 2.4, d, [0, 1.2, 0]);                                              // stand
    k.box('#111', w * 0.95, 4.5, 0.35, [0, 4.9, -d * 0.2]);                                // TV
    k.box('#e8e8ee', w * 0.35, 0.5, d * 0.5, [-w * 0.2, 2.65, d * 0.05]);                  // game console
    k.box('#18c2ff', w * 0.35, 0.06, d * 0.5, [-w * 0.2, 2.92, d * 0.05]);
    k.box('#111', w * 0.25, 0.8, d * 0.4, [w * 0.25, 2.8, d * 0.05]);                       // second console
    k.cyl('#7bd33f', 0.15, 0.15, 0.05, [w * 0.25, 3.2, d * 0.26], [PI / 2, 0, 0], 6);
    x.screen(c => {
      // An original platformer on the TV.
      const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#5ec8ff'); g.addColorStop(1, '#c8f0ff');
      c.fillStyle = g; c.fillRect(0, 0, 256, 128);
      c.fillStyle = '#7bd33f'; c.fillRect(0, 100, 256, 28); c.fillStyle = '#5a3a1e'; c.fillRect(0, 110, 256, 18);
      c.fillStyle = '#ffd23f'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(60 + i * 30, 60, 6, 0, 7); c.fill(); }
      c.fillStyle = '#ff7a1a'; c.fillRect(30, 82, 16, 18); c.fillStyle = '#fff'; c.fillRect(38, 86, 5, 5);
      c.fillStyle = '#b07a45'; c.fillRect(180, 70, 40, 12);
      c.fillStyle = '#fff'; c.font = 'bold 14px monospace'; c.fillText('SCORE 004200', 8, 16);
    }, w * 0.88, 3.9, [0, 4.9, -d * 0.2 + 0.19], [0, PI, 0]);
  },
  controller(k, w, d) {
    // A GIANT game controller lying on the carpet.
    const h = 1.6;
    k.box('#2b2d42', w * 0.6, h, d * 0.55, [0, h / 2, 0]);
    for (const s of [-1, 1]) k.sphere('#2b2d42', w * 0.42, [s * w * 0.3, h * 0.5, d * 0.08], [1, 0.38, 1.2], 14);  // grips
    k.cyl('#555', 1.2, 1.2, 0.5, [-w * 0.18, h + 0.1, -d * 0.05], null, 14);                // left stick
    k.cyl('#777', 1.4, 1.4, 0.2, [-w * 0.18, h + 0.4, -d * 0.05], null, 14);
    const btn = [['#7bd33f', 0, -1], ['#e01e37', 1, 0], ['#18c2ff', -1, 0], ['#ffd23f', 0, 1]];
    for (const [c, bx, bz] of btn) k.cyl(c, 0.8, 0.8, 0.35, [w * 0.25 + bx * 0.85, h + 0.1, -d * 0.05 + bz * 0.85], null, 12);
    k.box('#555', 1.6, 0.3, 0.5, [-w * 0.3, h - 0.1, d * 0.28]);                             // d-pad
    k.box('#555', 0.5, 0.3, 1.6, [-w * 0.3, h - 0.1, d * 0.28]);
    k.box('#18c2ff', w * 0.15, 0.1, 0.4, [0, h + 0.05, -d * 0.2]);                          // light bar
    k.cyl('#111', 0.3, 0.3, d * 0.8, [0, 0.3, -d * 0.6], [PI / 2, 0, 0], 6);                 // cable
  },
  sneaker(k, w, d) {
    // A giant sneaker (left by the bed).
    k.box('#ffffff', w, 0.9, d * 0.9, [0, 0.45, 0]);                                        // sole
    k.box('#e01e37', w * 0.95, 0.3, d * 0.92, [0, 0.95, 0]);
    k.sphere('#f72585', w * 1.0, [w * 0.1, 2.0, 0], [1.1, 0.75, 0.85], 14);                 // upper
    k.box('#f72585', w * 0.45, 2.8, d * 0.8, [-w * 0.3, 2.3, 0]);                           // heel collar
    for (let i = 0; i < 4; i++) k.box('#ffffff', 0.15, 0.15, d * 0.55, [-w * 0.05 + i * w * 0.12, 2.9 - i * 0.18, 0], [0.3, 0, 0]); // laces
    k.sphere('#ffffff', w * 0.4, [w * 0.42, 1.4, 0], [1, 0.7, 1.1], 10);                     // toe cap
    k.box('#ffffff', w * 0.2, 0.5, 0.06, [0, 2.0, d * 0.42]);                                 // swoosh-free logo patch
  },
  pizzaBox(k, w, d) {
    k.box('#d9b48a', w, 0.7, d, [0, 0.35, 0]);
    // Lid propped open with a slice left inside.
    const lid = k.box('#d9b48a', w, 0.15, d, [0, 0.7 + d * 0.45, -d * 0.5], [-1.2, 0, 0]);
    k.cyl('#f0b43a', w * 0.85, w * 0.85, 0.2, [0, 0.8, 0], null, 18);                         // pizza
    for (let i = 0; i < 7; i++) k.cyl('#c0392b', 0.8, 0.8, 0.06, [rnd(-w, w) * 0.3, 0.93, rnd(-d, d) * 0.3], null, 8); // pepperoni
    k.box('#d9b48a', w * 0.4, 0.05, 0.9, [0, 0.72, d * 0.48]);
  },
  beanbag(k, w) {
    k.sphere('#9b5de5', w, [0, w * 0.3, 0], [1, 0.6, 1], 16);
    k.sphere('#9b5de5', w * 0.6, [0, w * 0.45, -w * 0.25], [1, 0.8, 0.6], 12);
    k.sphere('#7b3fc4', w * 0.2, [w * 0.1, w * 0.62, w * 0.1], [1, 0.3, 1], 8);
  },
  bricks(k, w, d) {
    // A pile of chunky toy bricks.
    const cols = ['#e01e37', '#18c2ff', '#ffd23f', '#7bd33f', '#ffffff', '#ff7a00'];
    let n = 0;
    for (let ly = 0; ly < 3; ly++) for (let i = 0; i < 4 - ly; i++) {
      const bx = -w / 2 + 1 + i * 1.6 + ly * 0.8, bz = rnd(-d, d) * 0.2, by = 0.6 + ly * 1.2;
      const c = cols[n++ % cols.length];
      k.box(c, 1.5, 1.2, 1.1, [bx, by, bz], [0, rnd(-0.3, 0.3), 0]);
      for (const sx of [-0.35, 0.35]) k.cyl(c, 0.45, 0.45, 0.3, [bx + sx, by + 0.75, bz], null, 8);
    }
  },

  // =============================== ARCADE ==================================
  cabinets(k, w, d, x) {
    const n = Math.max(2, Math.round(w / 3)), cw = w / n;
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + cw * (i + 0.5), col = BRIGHTS[(i * 3) % BRIGHTS.length];
      k.box('#1d1a33', cw * 0.92, 6.5, d * 0.9, [cx, 3.25, -d * 0.05]);
      k.box(col, cw * 0.95, 0.4, d * 0.95, [cx, 6.5, -d * 0.05]);                            // marquee trim
      k.box('#2b2840', cw * 0.8, 0.5, 1.2, [cx, 3.0, d * 0.45], [0.3, 0, 0]);                 // control deck
      k.cyl('#e01e37', 0.5, 0.5, 0.2, [cx - cw * 0.2, 3.35, d * 0.5], null, 8);                // joystick ball
      k.cyl(METAL, 0.12, 0.12, 0.5, [cx - cw * 0.2, 3.15, d * 0.5], null, 5);
      for (let b = 0; b < 3; b++) k.cyl(BRIGHTS[(b + i) % 7], 0.35, 0.35, 0.15, [cx + b * 0.4, 3.3, d * 0.5], null, 8);
      const hue = (i * 70) % 360;
      x.screen(c => {
        c.fillStyle = '#000'; c.fillRect(0, 0, 96, 96);
        c.fillStyle = `hsl(${hue},90%,60%)`;
        for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) c.fillRect(10 + q * 13, 12 + r * 10, 8, 6);   // invaders-ish blocks
        c.fillStyle = '#fff'; c.fillRect(42, 80, 12, 6);
        c.font = 'bold 10px monospace'; c.fillText('1UP', 4, 94);
      }, cw * 0.7, 1.9, [cx, 4.6, d * 0.42], [-0.15, PI, 0]);
    }
  },
  clawMachine(k, w, d) {
    k.box('#ff3fa4', w, 2.4, d, [0, 1.2, 0]);
    k.box('#ff3fa4', w, 0.6, d, [0, 6.8, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('#ffd23f', 0.25, 4.2, 0.25, [sx * w * 0.47, 4.5, sz * d * 0.47]);
    for (let i = 0; i < 9; i++) k.sphere(pick(BRIGHTS), 1.0, [rnd(-w, w) * 0.3, 2.9 + rnd(0, 0.6), rnd(-d, d) * 0.3], null, 8); // plushies
    k.cyl(METAL, 0.08, 0.08, 1.4, [0.3, 5.8, 0], null, 4);                                       // the claw
    for (let i = 0; i < 3; i++) k.cyl(METAL, 0.06, 0.1, 0.8, [0.3 + Math.cos(i * 2.1) * 0.3, 4.9, Math.sin(i * 2.1) * 0.3], [Math.sin(i * 2.1) * 0.5, 0, -Math.cos(i * 2.1) * 0.5], 4);
  },
  airHockey(k, w, d) {
    k.box('#18c2ff', w, 2.2, d, [0, 1.1, 0]);
    k.box('#ffffff', w * 0.94, 0.1, d * 0.96, [0, 2.25, 0]);
    k.box('#e01e37', w * 0.94, 0.12, 0.15, [0, 2.3, 0]);                                      // center line
    k.torus('#e01e37', w * 0.4, 0.06, [0, 2.32, 0], null, 18);
    for (const s of [-1, 1]) {
      k.cyl(s < 0 ? '#e01e37' : '#7bd33f', 0.9, 0.9, 0.5, [0, 2.55, s * d * 0.3], null, 12);   // mallets
      k.box('#111', w * 0.35, 0.3, 0.2, [0, 2.3, s * d * 0.48]);                                // goals
    }
    k.cyl('#111', 0.7, 0.7, 0.12, [w * 0.15, 2.36, d * 0.08], null, 12);                       // puck
  },
  prizeCounter(k, w, d, x) {
    k.box('#9b5de5', w, 3.0, d, [0, 1.5, 0]);
    k.box('#ffffff', w * 0.9, 1.6, d * 0.9, [0, 3.8, 0]);                                       // glass case
    for (let i = 0; i < 6; i++) k.sphere(pick(BRIGHTS), 0.8, [-w * 0.3 + (i % 3) * w * 0.3, 3.5, (Math.floor(i / 3) - 0.5) * d * 0.4], null, 8);
    k.sphere('#ffd23f', 2.2, [0, 6.0, 0], [1, 1.1, 1], 12);                                    // giant plush on top
    for (const s of [-1, 1]) k.sphere('#ffd23f', 0.8, [s * 0.8, 7.1, 0], null, 6);
    for (const s of [-1, 1]) k.sphere('#111', 0.3, [s * 0.4, 6.4, 1.0], null, 6);
    x.screen(c => { c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 256, 48); c.fillStyle = '#9b5de5'; c.font = 'bold 28px sans-serif'; c.fillText('PRIZES!', 70, 36); },
      w * 0.8, 0.7, [0, 2.2, d / 2 + 0.02], [0, PI, 0]);
  },
  ticketPile(k, w) {
    for (let i = 0; i < 14; i++) k.box(pick(['#ffd23f', '#ff7a00', '#ff3fa4']), 0.6, 0.08, 1.2, [rnd(-w, w) * 0.35, 0.1 + i * 0.12, rnd(-w, w) * 0.35], [0, rnd(0, PI), 0]);
  },

  // =============================== CHRISTMAS WORKSHOP ======================
  xmasTree(k, w) {
    k.cyl('#e3262f', w * 0.35, w * 0.4, 1.4, [0, 0.7, 0], null, 14);                            // tree skirt/pot
    k.cyl('#6b3f1f', 0.8, 0.8, 1.6, [0, 2.0, 0], null, 8);
    for (let t = 0; t < 4; t++) k.cyl(t % 2 ? '#1f8a3a' : '#1a7a33', 0, w * (0.95 - t * 0.2), 3.2, [0, 3.6 + t * 2.0, 0], null, 18);
    for (let i = 0; i < 26; i++) {                                                              // ornaments
      const tier = i % 4, a = i * 2.4, r = w * (0.4 - tier * 0.09);
      k.sphere(pick(['#e3262f', '#ffd23f', '#18c2ff', '#ffffff', '#ff3fa4']), 0.55, [Math.cos(a) * r, 3.0 + tier * 2.0, Math.sin(a) * r], null, 6);
    }
    for (let i = 0; i < 40; i++) {                                                              // twinkle lights spiral
      const t = i / 40, a = t * PI * 10, r = w * 0.46 * (1 - t * 0.85);
      k.sphere(i % 2 ? '#fff6a0' : '#ffd23f', 0.25, [Math.cos(a) * r, 2.4 + t * 8.2, Math.sin(a) * r], null, 4);
    }
    k.cyl('#ffd23f', 0, 1.2, 1.0, [0, 11.2, 0], null, 5);                                       // star
    k.cyl('#ffd23f', 1.2, 0, 1.0, [0, 11.9, 0], null, 5);
    for (let i = 0; i < 5; i++) {                                                               // presents underneath
      const a = (i / 5) * PI * 2, px = Math.cos(a) * w * 0.42, pz = Math.sin(a) * w * 0.42;
      const c = pick(['#e3262f', '#1fa64a', '#18c2ff', '#ffd23f', '#9b5de5']);
      k.box(c, 1.4, 1.2, 1.4, [px, 0.6, pz], [0, a, 0]);
      k.box('#ffffff', 1.42, 1.22, 0.25, [px, 0.6, pz], [0, a, 0]);
    }
  },
  fireplace(k, w, d, x) {
    k.box('#a8442e', w, 5.0, d, [0, 2.5, 0]);                                                    // brick
    for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) k.box(r % 2 ? '#b85238' : '#963b27', w / 6 - 0.1, 0.55, 0.06, [-w / 2 + (c + 0.5 + (r % 2) * 0.5) * w / 6, 0.4 + r * 0.6, d / 2 + 0.01]);
    k.box('#111', w * 0.5, 2.2, 0.2, [0, 1.3, d / 2 + 0.02]);                                     // hearth opening
    for (let i = 0; i < 5; i++) k.cyl(['#ff7a00', '#ffd23f', '#e3262f'][i % 3], 0, 0.6, 1.3, [-0.8 + i * 0.4, 1.0, d / 2 + 0.1], null, 6); // flames
    k.box(WOOD_D, w * 1.1, 0.4, d * 1.2, [0, 5.1, 0.2]);                                          // mantel
    for (let i = 0; i < 4; i++) {                                                               // stockings
      const sx = -w * 0.36 + i * w * 0.24, c = i % 2 ? '#1fa64a' : '#e3262f';
      k.box(c, 0.8, 1.6, 0.3, [sx, 4.1, d / 2 + 0.35]);
      k.box(c, 0.8, 0.6, 0.3, [sx + 0.35, 3.4, d / 2 + 0.35]);
      k.box('#ffffff', 0.9, 0.35, 0.32, [sx, 4.95, d / 2 + 0.36]);
    }
    k.cyl('#1f8a3a', 0.3, 0.3, w, [0, 5.5, d / 2], [0, 0, PI / 2], 8);                            // garland
    for (let i = 0; i < 8; i++) k.sphere(pick(['#e3262f', '#ffd23f']), 0.35, [-w / 2 + i * w / 7, 5.5, d / 2 + 0.2], null, 5);
  },
  sleigh(k, w, d) {
    k.box('#e3262f', w * 0.8, 2.2, d * 0.7, [0, 2.0, 0]);
    k.box('#e3262f', w * 0.3, 3.5, d * 0.7, [-w * 0.3, 2.7, 0]);                                  // high back
    k.box('#ffd23f', w * 0.82, 0.25, d * 0.72, [0, 3.1, 0]);
    for (const sz of [-1, 1]) {                                                                 // golden runners
      k.box('#ffd23f', w * 0.95, 0.25, 0.3, [0, 0.4, sz * d * 0.38]);
      k.torus('#ffd23f', 1.4, 0.15, [w * 0.47, 1.0, sz * d * 0.38], [PI / 2, 0, 0], 12);
    }
    k.sphere('#8b5a2b', 2.6, [w * 0.05, 3.6, 0], [1, 0.8, 0.8], 10);                               // toy sack
    k.sphere('#18c2ff', 1.0, [w * 0.1, 4.6, 0.4], null, 6);
    k.box('#7bd33f', 0.9, 0.9, 0.9, [-w * 0.05, 4.6, -0.3], [0.4, 0.3, 0]);
  },
  conveyor(k, w, d) {
    k.box('#555b66', w, 1.8, d, [0, 0.9, 0]);
    k.box('#2b2b33', w * 0.98, 0.2, d * 0.8, [0, 1.85, 0]);                                       // belt
    for (let i = 0; i < Math.floor(w / 1.4); i++) k.cyl(METAL, 0.4, 0.4, d * 0.85, [-w / 2 + 0.7 + i * 1.4, 1.75, 0], [PI / 2, 0, 0], 8);
    const toys = [
      kk => kk.box('#e3262f', 1.2, 1.2, 1.2, [0, 0, 0]),
      kk => kk.sphere('#18c2ff', 1.3, [0, 0, 0], null, 8),
      kk => kk.cyl('#ffd23f', 1.0, 1.0, 1.3, [0, 0, 0], null, 8),
    ];
    for (let i = 0; i < Math.floor(w / 3); i++) {                                                // toys riding along
      const tx = -w / 2 + 1.5 + i * 3;
      const t = i % 3;
      if (t === 0) k.box(pick(['#e3262f', '#1fa64a']), 1.2, 1.2, 1.2, [tx, 2.6, 0], [0, 0.3 * i, 0]);
      else if (t === 1) { k.sphere('#a0522d', 1.2, [tx, 2.6, 0], null, 8); k.sphere('#a0522d', 0.8, [tx, 3.4, 0], null, 8); }  // teddy
      else { k.cyl('#18c2ff', 0.9, 0.9, 1.0, [tx, 2.5, 0], null, 8); k.cyl('#ffd23f', 0.3, 0.3, 0.6, [tx, 3.2, 0], null, 6); } // toy rocket
    }
    void toys;
  },
  presents(k, w, d) {
    const cols = ['#e3262f', '#1fa64a', '#18c2ff', '#ffd23f', '#9b5de5', '#ffffff'];
    const stack = [[0, 0, 0, 2.2], [1.6, 0, 0.3, 1.6], [-1.3, 0, -0.5, 1.8], [0.2, 2.2, 0, 1.6], [0.1, 3.8, 0.1, 1.1]];
    for (const [sx, sy, sz, s] of stack) {
      const c = pick(cols), ribbon = c === '#ffd23f' ? '#e3262f' : '#ffd23f';
      k.box(c, s, s, s, [sx * w / 5, sy + s / 2, sz * d / 5], [0, rnd(-0.3, 0.3), 0]);
      k.box(ribbon, s * 1.02, s * 1.02, s * 0.18, [sx * w / 5, sy + s / 2, sz * d / 5]);
      k.box(ribbon, s * 0.18, s * 1.02, s * 1.02, [sx * w / 5, sy + s / 2, sz * d / 5]);
      for (const a of [0.6, -0.6]) k.torus(ribbon, s * 0.35, 0.1, [sx * w / 5, sy + s + 0.15, sz * d / 5], [0, a, PI / 2], 8);
    }
  },
  gingerbread(k, w, d) {
    const h = 3.2;
    k.box('#b5651d', w, h, d, [0, h / 2, 0]);
    for (const s of [-1, 1]) k.box('#8b4513', w * 1.05, 0.35, d * 0.62, [0, h + d * 0.2, s * d * 0.25], [s * 0.75, 0, 0]);   // roof
    for (const s of [-1, 1]) k.box('#ffffff', w * 1.08, 0.3, 0.3, [0, h + 0.05, s * d * 0.5]);                                // icing
    k.box('#ffffff', w * 1.08, 0.3, 0.3, [0, h + d * 0.45, 0]);
    k.box('#e3262f', w * 0.22, h * 0.55, 0.15, [0, h * 0.28, d / 2 + 0.02]);                                                   // door
    for (const s of [-1, 1]) {
      k.box('#ffd23f', w * 0.18, w * 0.18, 0.12, [s * w * 0.3, h * 0.6, d / 2 + 0.02]);                                       // windows
      k.box('#ffffff', w * 0.2, 0.08, 0.14, [s * w * 0.3, h * 0.6, d / 2 + 0.04]);
    }
    for (let i = 0; i < 10; i++) k.sphere(pick(['#e3262f', '#1fa64a', '#ff3fa4', '#18c2ff']), 0.4, [-w / 2 + i * w / 9, h + 0.25, d / 2 + 0.1], null, 5);  // gumdrops
    for (const s of [-1, 1]) {                                                                   // candy cane posts
      k.cyl('#ffffff', 0.3, 0.3, 2.4, [s * (w / 2 + 0.6), 1.2, d / 2], null, 6);
      for (let r = 0; r < 4; r++) k.torus('#e3262f', 0.32, 0.08, [s * (w / 2 + 0.6), 0.4 + r * 0.55, d / 2], [0.3, 0, 0], 8);
    }
  },
  snowman(k, w) {
    k.sphere('#ffffff', w, [0, w * 0.45, 0], null, 14);
    k.sphere('#ffffff', w * 0.72, [0, w * 1.15, 0], null, 12);
    k.sphere('#ffffff', w * 0.5, [0, w * 1.65, 0], null, 12);
    k.cyl('#ff7a00', 0, 0.35, 1.2, [0, w * 1.65, w * 0.3], [PI / 2, 0, 0], 8);                   // carrot nose
    for (const s of [-1, 1]) k.sphere('#111', 0.3, [s * w * 0.1, w * 1.75, w * 0.22], null, 5);
    for (let i = 0; i < 3; i++) k.sphere('#111', 0.3, [0, w * (1.0 + i * 0.15), w * 0.36], null, 5);
    k.torus('#e3262f', w * 0.5, 0.25, [0, w * 1.42, 0], null, 14);                               // scarf
    k.cyl('#111', w * 0.42, w * 0.42, 0.15, [0, w * 1.88, 0], null, 12);                         // top hat
    k.cyl('#111', w * 0.3, w * 0.3, w * 0.35, [0, w * 2.05, 0], null, 12);
    for (const s of [-1, 1]) k.cyl('#6b3f1f', 0.12, 0.12, w * 0.8, [s * w * 0.55, w * 1.25, 0], [0, 0, s * 1.0], 4); // stick arms
  },
  candyCane(k, w) {
    k.cyl('#ffffff', w * 0.8, w * 0.8, 6, [0, 3, 0], null, 10);
    for (let r = 0; r < 9; r++) k.torus('#e3262f', w * 0.82, 0.22, [0, 0.4 + r * 0.65, 0], [0.35, 0, 0], 10);
    k.torus('#ffffff', 2.0, w * 0.8, [0.9, 6, 0], [PI / 2, 0, 0], 16);                            // the hook
    k.torus('#e3262f', 2.0, w * 0.3, [0.9, 6.05, 0], [PI / 2, 0, 0], 16);
  },

  // =============================== NEW YEAR'S ROOFTOP ======================
  countdownSign(k, w, d, x) {
    k.box('#1b1430', w, 1.2, d, [0, 0.6, 0]);                                                    // stage platform
    for (const s of [-1, 1]) k.box(METAL, 0.5, 8, 0.5, [s * w * 0.45, 4.6, 0]);
    k.box('#111', w * 0.95, 4.2, 0.6, [0, 6.2, 0]);                                               // sign frame
    for (let i = 0; i < 16; i++) k.sphere(i % 2 ? '#ffd23f' : '#ffffff', 0.35, [-w * 0.46 + i * w * 0.0613, 8.45, 0.35], null, 5); // marquee bulbs
    k.sphere('#e8e8f5', 2.2, [0, 10.2, 0], null, 14);                                            // the ball (drop)
    for (let i = 0; i < 18; i++) k.box(pick(['#ffffff', '#7b5cff', '#ffd23f']), 0.35, 0.35, 0.05, [Math.cos(i) * 1.1, 10.2 + Math.sin(i * 2) * 0.8, Math.sin(i) * 1.1], [0, -i, 0]);
    // The live flashing year sign (both faces).
    const draw = (c, t) => drawCountdown(c, t);
    x.screen(draw, w * 0.88, 3.8, [0, 6.2, 0.32], [0, PI, 0], true, 512, 224);
    x.screen(draw, w * 0.88, 3.8, [0, 6.2, -0.32], [0, 0, 0], true, 512, 224);
  },
  balloonArch(k, w, d) {
    const n = 22;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = PI * t;
      const bx = -Math.cos(a) * w / 2, by = 0.8 + Math.sin(a) * 6;
      k.sphere(['#ffd23f', '#7b5cff', '#ffffff', '#c0c0c0'][i % 4], 1.4, [bx, by, 0], [1, 1.15, 1], 10);
      k.sphere(['#7b5cff', '#ffd23f', '#c0c0c0', '#ffffff'][i % 4], 1.2, [bx, by, d * 0.3], [1, 1.15, 1], 8);
    }
  },
  snackTable(k, w, d) {
    k.box('#ffffff', w, 0.25, d, [0, 2.6, 0]);
    k.box('#7b5cff', w * 1.02, 1.6, d * 1.02, [0, 1.8, 0]);                                      // tablecloth
    for (let i = 0; i < 4; i++) k.cyl(METAL, 0.2, 0.2, 2.6, [(i % 2 ? 1 : -1) * w * 0.45, 1.3, (i < 2 ? 1 : -1) * d * 0.35], null, 5);
    k.cyl('#ffd23f', 1.4, 1.0, 0.5, [-w * 0.3, 3.0, 0], null, 12);                                // chips bowl
    for (let i = 0; i < 6; i++) k.sphere('#f0c050', 0.35, [-w * 0.3 + rnd(-0.4, 0.4), 3.3, rnd(-0.4, 0.4)], [1, 0.3, 1], 5);
    k.cyl('#c0c0c0', 1.4, 1.4, 0.15, [0, 2.8, 0], null, 14);                                      // cupcakes tray
    for (let i = 0; i < 4; i++) { k.cyl('#ff3fa4', 0.4, 0.3, 0.4, [(i - 1.5) * 0.4, 3.05, 0], null, 6); k.sphere('#fff', 0.4, [(i - 1.5) * 0.4, 3.3, 0], null, 5); }
    for (let i = 0; i < 5; i++) k.cyl(pick(['#ff7a00', '#18c2ff', '#e01e37']), 0.35, 0.3, 0.9, [w * 0.25 + (i % 3) * 0.5, 3.1, (i < 3 ? -0.3 : 0.3)], null, 6); // cups
  },
  photoBooth(k, w, d, x) {
    k.box('#e01e37', w, 6, d, [0, 3, 0]);
    k.box('#111', w * 0.7, 4, 0.2, [0, 2.6, d / 2 + 0.01]);                                       // curtain gap
    k.box('#7b5cff', w * 0.35, 4, 0.25, [-w * 0.17, 2.6, d / 2 + 0.05]);                          // curtain
    k.box('#ffd23f', w * 1.05, 0.5, d * 1.05, [0, 6.2, 0]);
    x.screen(c => { c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#e01e37'; c.font = 'bold 30px sans-serif'; c.fillText('PHOTO 📸', 30, 44); },
      w * 0.9, 0.9, [0, 5.4, d / 2 + 0.03], [0, PI, 0]);
  },
  confettiCannon(k, w) {
    k.cyl('#333', w * 0.9, w, 1.0, [0, 0.5, 0], null, 12);
    k.cyl('#ffd23f', w * 0.6, w * 0.8, 3.5, [0, 2.6, 0.5], [0.4, 0, 0], 12);
    k.torus('#7b5cff', w * 0.65, 0.2, [0, 4.2, 1.2], [0.4, 0, 0], 12);
    for (let i = 0; i < 16; i++) k.box(pick(BRIGHTS), 0.3, 0.05, 0.3, [rnd(-1.5, 1.5), 4.8 + rnd(0, 2), 1.5 + rnd(0, 1.5)], [rnd(0, 3), rnd(0, 3), 0]);
  },
  speaker(k, w, d) {
    k.box('#111', w, 6, d, [0, 3, 0]);
    for (const [y, s] of [[4.5, 0.75], [2.0, 0.95]]) {
      k.cyl('#333', w * s, w * s, 0.15, [0, y, d / 2 + 0.05], [PI / 2, 0, 0], 16);
      k.cyl('#7b5cff', w * s * 0.3, w * s * 0.3, 0.2, [0, y, d / 2 + 0.1], [PI / 2, 0, 0], 10);
    }
  },
};

// Animated year sign for the New Year's stage: counts down to midnight, then
// flips to the new year and flashes "HAPPY NEW YEAR!".
export function drawCountdown(c, t) {
  const W = c.canvas.width, H = c.canvas.height;
  const now = new Date();
  // Midnight Jan 1 of the coming year (local to the viewer; the event window itself is server-timed).
  const target = new Date(now.getMonth() === 0 ? now.getFullYear() : now.getFullYear() + 1, 0, 1);
  const after = now.getMonth() === 0;               // already in the new year
  const year = after ? now.getFullYear() : now.getFullYear();
  const next = after ? year : year + 1;
  c.fillStyle = '#0b0618'; c.fillRect(0, 0, W, H);
  const flash = Math.floor(t * 3) % 2 === 0;
  c.textAlign = 'center';
  if (!after) {
    const ms = Math.max(0, target - now);
    const hh = Math.floor(ms / 3.6e6), mm = Math.floor(ms / 6e4) % 60, ss = Math.floor(ms / 1000) % 60;
    c.fillStyle = flash ? '#ffd23f' : '#fff3a0';
    c.font = `bold ${H * 0.45}px sans-serif`;
    c.fillText(String(year), W / 2, H * 0.5);
    c.fillStyle = '#b9a6ff'; c.font = `bold ${H * 0.18}px monospace`;
    const days = Math.floor(hh / 24);
    c.fillText(days > 0 ? `${days}d ${hh % 24}h ${mm}m to ${next}` : `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} → ${next}`, W / 2, H * 0.82);
  } else {
    const hue = (t * 120) % 360;
    c.fillStyle = flash ? `hsl(${hue},95%,65%)` : '#ffd23f';
    c.font = `bold ${H * 0.5}px sans-serif`;
    c.fillText(String(next), W / 2, H * 0.55);
    c.fillStyle = flash ? '#ffffff' : '#ff3fa4'; c.font = `bold ${H * 0.17}px sans-serif`;
    c.fillText('HAPPY NEW YEAR!', W / 2, H * 0.85);
  }
  // Marquee dots.
  for (let i = 0; i < 24; i++) {
    c.fillStyle = (i + Math.floor(t * 8)) % 3 === 0 ? '#ffd23f' : '#3a2a66';
    c.beginPath(); c.arc((i + 0.5) * W / 24, 8, 5, 0, 7); c.fill();
    c.beginPath(); c.arc((i + 0.5) * W / 24, H - 8, 5, 0, 7); c.fill();
  }
}
