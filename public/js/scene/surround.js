// What lies around each level. Every structure level gets its own border and
// its own world beyond it: sea and cargo ships at the docks, a beach and a
// pirate ship at the cove, a dark tunnel at the subway, and so on.
// Everything here is vertex-colored boxes merged into one mesh, so it is cheap.

const PI = Math.PI;

// ---- Reusable scenery pieces. k = Kit, (x, z) = position on the ground, s = size.
export const P = {
  palm(k, x, z, s = 1) {
    const lean = 0.18;
    for (let i = 0; i < 5; i++) k.cyl(i % 2 ? '#8b5a2b' : '#7a4e2a', 0.8 * s, 0.95 * s, 1.7 * s, [x + i * lean * s, (0.85 + i * 1.6) * s, z], [0, 0, -0.1], 8);
    const tx = x + 5 * lean * s, ty = 8.4 * s;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; k.box(i % 2 ? '#2ea44f' : '#3fbf63', 4.6 * s, 0.22 * s, 1.3 * s, [tx + Math.cos(a) * 2 * s, ty - 0.5 * s, z + Math.sin(a) * 2 * s], [0, -a, -0.45]); }
    k.sphere('#6b4423', 0.9 * s, [tx, ty - 0.3 * s, z], null, 6);
  },
  pine(k, x, z, s = 1) {
    k.cyl('#6b4423', 0.9 * s, 1.1 * s, 2 * s, [x, s, z], null, 8);
    for (let i = 0; i < 4; i++) { k.cyl('#1f7a3d', 0, (6 - i * 1.2) * s, 3.2 * s, [x, (3 + i * 2.1) * s, z], null, 10); k.cyl('#f4f7fb', 0, (3.4 - i * 0.7) * s, 1.3 * s, [x, (4.2 + i * 2.1) * s, z], null, 10); }
  },
  rock(k, x, z, s = 1, c = '#8a8f99') { k.sphere(c, 5 * s, [x, 0.6 * s, z], [1.2, 0.7, 1], 6, [0.3, x, 0.2]); k.sphere(c, 3 * s, [x + 2.4 * s, 0.4 * s, z + 1.2 * s], [1, 0.8, 1.1], 6, [0.2, z, 0.5]); },
  dune(k, x, z, s = 1, c = '#ecd9a4') { k.sphere(c, 16 * s, [x, -1.2 * s, z], [1.5, 0.35, 1], 10); },
  pirateShip(k, x, z, s = 1, yaw = 0) {
    const r = [0, yaw, 0], c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c];
    k.box('#6e4623', 30 * s, 5 * s, 9 * s, at(0, 2.5 * s, 0), r); k.box('#8b5a2b', 31 * s, 0.8 * s, 9.6 * s, at(0, 5.2 * s, 0), r);
    k.box('#6e4623', 8 * s, 4 * s, 9 * s, at(-11 * s, 7 * s, 0), r); k.box('#5a3a1e', 6 * s, 2.4 * s, 9 * s, at(12.5 * s, 6.3 * s, 0), r);
    k.box('#ffd23f', 31.4 * s, 0.4 * s, 9.9 * s, at(0, 4.2 * s, 0), r);
    for (const mx of [-6, 3, 10]) { k.cyl('#5a3a1e', 0.7 * s, 0.9 * s, 22 * s, at(mx * s, 16 * s, 0), null, 8); k.box('#f6efe0', 0.3 * s, 8 * s, 11 * s, at(mx * s + 0.5 * s, 17 * s, 0), r); k.box('#e3262f', 0.34 * s, 1.2 * s, 11 * s, at(mx * s + 0.5 * s, 17 * s, 0), r); k.box('#f6efe0', 0.3 * s, 4.5 * s, 8 * s, at(mx * s + 0.5 * s, 24 * s, 0), r); }
    k.box('#14141d', 0.2 * s, 2.4 * s, 3.6 * s, at(3 * s, 28.4 * s, 0), r);
  },
  cargoShip(k, x, z, s = 1, yaw = 0) {
    const r = [0, yaw, 0], c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c];
    k.box('#b2343f', 54 * s, 6 * s, 13 * s, at(0, 2 * s, 0), r); k.box('#1d2433', 54.4 * s, 1.6 * s, 13.4 * s, at(0, 5.6 * s, 0), r);
    k.box('#f4f7fb', 8 * s, 10 * s, 11 * s, at(-21 * s, 11 * s, 0), r); k.box('#9fd8ff', 8.2 * s, 1.6 * s, 11.2 * s, at(-21 * s, 14 * s, 0), r); k.cyl('#e3262f', 2.4 * s, 2.4 * s, 5 * s, at(-22 * s, 18.5 * s, 0), null, 10);
    const cols = ['#d1495b', '#2f6fe0', '#2a9d8f', '#f4a261', '#7b5cff', '#e9c46a'];
    let n = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) for (let lv = 0; lv < 1 + ((i + j) % 3); lv++) k.box(cols[n++ % 6], 6.4 * s, 3 * s, 5.4 * s, at((-12 + i * 6.8) * s, (8 + lv * 3.1) * s, (j ? 3 : -3) * s), r);
  },
  crane(k, x, z, s = 1, yaw = 0) {
    const r = [0, yaw, 0], c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c];
    for (const lx of [-5, 5]) for (const lz of [-4, 4]) k.box('#f2b632', 1.2 * s, 26 * s, 1.2 * s, at(lx * s, 13 * s, lz * s), r);
    k.box('#f2b632', 12 * s, 1.4 * s, 10 * s, at(0, 26 * s, 0), r); k.box('#f2b632', 1.6 * s, 1.6 * s, 44 * s, at(0, 28 * s, 8 * s), r);
    k.box('#1d2433', 4 * s, 3 * s, 4 * s, at(0, 25 * s, 10 * s), r); k.box('#1d2433', 0.3 * s, 10 * s, 0.3 * s, at(0, 22 * s, 22 * s), r); k.box('#d1495b', 6 * s, 3 * s, 3 * s, at(0, 16 * s, 22 * s), r);
    for (let y = 5; y < 26; y += 7) k.box('#d99a1c', 11 * s, 0.6 * s, 0.6 * s, at(0, y * s, 4 * s), r);
  },
  containerPile(k, x, z, s = 1) {
    const cols = ['#d1495b', '#2f6fe0', '#2a9d8f', '#f4a261', '#7b5cff', '#e9c46a'];
    for (let lv = 0; lv < 3; lv++) for (let i = 0; i < 3 - lv; i++) k.box(cols[(lv * 3 + i + Math.round(x)) % 6 < 0 ? 0 : (lv * 3 + i + Math.abs(Math.round(x))) % 6], 11 * s, 4.6 * s, 4.8 * s, [x + (i - (2 - lv) / 2) * 5.2 * s * 0 + (lv % 2 ? 1 : 0), 2.3 * s + lv * 4.7 * s, z + (i - (2 - lv) / 2) * 5 * s]);
  },
  cabin(k, x, z, s = 1, yaw = 0) {
    k.box('#7a4e2a', 11 * s, 6 * s, 9 * s, [x, 3 * s, z], [0, yaw, 0]);
    for (const sg of [-1, 1]) k.box('#f4f7fb', 12 * s, 0.7 * s, 6.6 * s, [x, 7.6 * s, z + sg * 2.4 * s * Math.cos(yaw)], [sg * 0.6, yaw, 0]);
    k.box('#ffd23f', 2.2 * s, 2.2 * s, 9.2 * s, [x - 2.6 * s, 3.2 * s, z], [0, yaw, 0]); k.box('#ffd23f', 2.2 * s, 2.2 * s, 9.2 * s, [x + 2.6 * s, 3.2 * s, z], [0, yaw, 0]);
    k.box('#b2343f', 1.6 * s, 4 * s, 1.6 * s, [x + 3.4 * s, 9 * s, z], [0, yaw, 0]);
  },
  snowBank(k, x, z, s = 1) { k.sphere('#f4f7fb', 14 * s, [x, -1 * s, z], [1.4, 0.4, 1], 8); },
  carPile(k, x, z, s = 1) {
    const cols = ['#d1495b', '#2f6fe0', '#f4a261', '#7bdc3c', '#b9c2cf', '#ffd23f', '#8a5a3a'];
    for (let lv = 0; lv < 4; lv++) { const c = cols[(lv + Math.abs(Math.round(x + z))) % 7], o = (lv % 2 ? 0.6 : -0.4) * s; k.box(c, 9 * s, 1.6 * s, 4.4 * s, [x + o, (1 + lv * 2.5) * s, z], [0, lv * 0.25, 0]); k.box(c, 4.6 * s, 1.1 * s, 4 * s, [x + o, (2.2 + lv * 2.5) * s, z], [0, lv * 0.25, 0]); k.box('#9fd8ff', 4.7 * s, 0.7 * s, 4.1 * s, [x + o, (2.2 + lv * 2.5) * s, z], [0, lv * 0.25, 0]); }
  },
  junkCrane(k, x, z, s = 1) {
    k.box('#f2b632', 6 * s, 5 * s, 6 * s, [x, 2.5 * s, z]); k.box('#1d2433', 7 * s, 1.4 * s, 7 * s, [x, 0.7 * s, z]);
    k.box('#f2b632', 1.4 * s, 26 * s, 1.4 * s, [x, 14 * s, z], [0, 0, 0.5]); k.box('#1d2433', 0.3 * s, 9 * s, 0.3 * s, [x - 12 * s, 20 * s, z]); k.cyl('#5a6474', 5 * s, 5 * s, 1 * s, [x - 12 * s, 15 * s, z], null, 10);
    k.box('#d1495b', 6 * s, 1.4 * s, 3.4 * s, [x - 12 * s, 13.6 * s, z], [0.2, 0.4, 0.15]);
  },
  rackRow(k, x, z, s = 1, len = 30, alongX = true) {
    const cols = ['#c4914e', '#b98444', '#8fa3b8', '#d9a35b', '#2f6fe0'];
    for (let lv = 0; lv < 5; lv++) k.box('#3d4658', alongX ? len : 5 * s, 0.3 * s, alongX ? 5 * s : len, [x, (0.3 + lv * 3.4) * s, z]);
    for (let o = -len / 2; o <= len / 2 + 0.1; o += 6) k.box('#ff7a00', 0.5 * s, 14.2 * s, 0.5 * s, alongX ? [x + o, 7.1 * s, z] : [x, 7.1 * s, z + o]);
    let n = Math.abs(Math.round(x + z));
    for (let lv = 0; lv < 4; lv++) for (let o = -len / 2 + 3; o < len / 2; o += 6) { if (n++ % 4 === 0) continue; k.box(cols[n % 5], alongX ? 4.6 : 4 * s, 2.6 * s, alongX ? 4 * s : 4.6, alongX ? [x + o, (1.8 + lv * 3.4) * s, z] : [x, (1.8 + lv * 3.4) * s, z + o]); }
  },
  rollDoorWall(k, x, z, len, alongX, T) {
    k.box('#6b7384', alongX ? len : 2, 20, alongX ? 2 : len, [x, 10, z]);
    for (let y = 2; y < 20; y += 1.6) k.box('#5d6575', alongX ? len + 0.1 : 2.1, 0.25, alongX ? 2.1 : len + 0.1, [x, y, z]);
    for (let o = -len / 2 + 14; o < len / 2 - 8; o += 26) {
      const pos = alongX ? [x + o, 6, z - 1.1] : [x + (x < 0 ? 1.1 : -1.1), 6, z + o];
      k.box('#c9d1dc', alongX ? 14 : 0.3, 12, alongX ? 0.3 : 14, pos);
      for (let y = 1; y < 12; y += 1.2) k.box('#aab3c0', alongX ? 14.1 : 0.34, 0.2, alongX ? 0.34 : 14.1, [pos[0], y, pos[2]]);
      k.box(T.trim, alongX ? 15 : 0.4, 1, alongX ? 0.4 : 15, [pos[0], 12.6, pos[2]]);
    }
  },
  tunnelWall(k, x, z, len, alongX) {
    k.box('#e9eef5', alongX ? len : 3, 9, alongX ? 3 : len, [x, 4.5, z]); k.box('#2f6fe0', alongX ? len + 0.1 : 3.1, 1.2, alongX ? 3.1 : len + 0.1, [x, 6.4, z]);
    k.box('#20242e', alongX ? len : 3, 9, alongX ? 3 : len, [x, 13.5, z]);
    for (let o = -len / 2 + 8; o < len / 2; o += 16) { const pos = alongX ? [x + o, 4.6, z - 1.6] : [x + (x < 0 ? 1.6 : -1.6), 4.6, z + o]; k.box('#14141d', alongX ? 7 : 0.2, 3.4, alongX ? 0.2 : 7, pos); k.box('#ffd23f', alongX ? 6.4 : 0.24, 0.9, alongX ? 0.24 : 6.4, [pos[0], pos[1] + 0.8, pos[2]]); k.box('#fff3a0', alongX ? 4 : 0.6, 0.4, alongX ? 0.6 : 4, [pos[0], 9.6, pos[2]]); }
  },
  subwayTrain(k, x, z, len, alongX) {
    const n = Math.max(1, Math.round(len / 26));
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 26, cx = alongX ? x + o : x, cz = alongX ? z : z + o;
      k.box('#c9d1dc', alongX ? 24 : 6, 6, alongX ? 6 : 24, [cx, 4.4, cz]); k.box('#ff7a00', alongX ? 24.1 : 6.1, 0.7, alongX ? 6.1 : 24.1, [cx, 3, cz]); k.box('#3a4252', alongX ? 24 : 5.6, 1.2, alongX ? 5.6 : 24, [cx, 0.8, cz]);
      for (let q = -9; q <= 9; q += 4.5) k.box('#fff3a0', alongX ? 3 : 6.14, 2, alongX ? 6.14 : 3, alongX ? [cx + q, 5.2, cz] : [cx, 5.2, cz + q]);
    }
  },
  shop(k, x, z, s, yaw, i) {
    const c = ['#ff5fa2', '#18c2ff', '#ffb703', '#7b5cff', '#2ec4b6', '#ff7a00'][i % 6];
    k.box('#f3efe6', 16 * s, 16 * s, 8 * s, [x, 8 * s, z], [0, yaw, 0]); k.box(c, 16.3 * s, 2.6 * s, 8.3 * s, [x, 7.4 * s, z], [0, yaw, 0]);
    k.box('#9fd8ff', 13 * s, 4.6 * s, 8.4 * s, [x, 3 * s, z], [0, yaw, 0]); k.box('#9fd8ff', 13 * s, 4.2 * s, 8.4 * s, [x, 11.6 * s, z], [0, yaw, 0]);
    k.box(c, 16.3 * s, 0.6 * s, 8.3 * s, [x, 15.8 * s, z], [0, yaw, 0]);
  },
  slideTower(k, x, z, s = 1) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('#f4f7fb', 0.8 * s, 22 * s, 0.8 * s, [x + sx * 3 * s, 11 * s, z + sz * 3 * s]);
    for (let y = 5; y <= 22; y += 5.6) k.box('#18c2ff', 7 * s, 0.5 * s, 7 * s, [x, y * s, z]);
    k.cyl('#ffd23f', 0, 10 * s, 4 * s, [x, 25 * s, z], null, 8);
    for (let i = 0; i < 16; i++) { const a = i * 0.55; k.box(i % 2 ? '#ff5fa2' : '#ffb703', 6 * s, 1.8 * s, 2.6 * s, [x + Math.cos(a) * 6.5 * s, (21 - i * 1.25) * s, z + Math.sin(a) * 6.5 * s], [0, -a + PI / 2, 0.2]); }
  },
  /** A little beach hut / cabana with a striped awning (summer backdrop filler). */
  hut(k, x, z, s, c, yaw = 0) {
    const r = [0, yaw, 0];
    k.box('#fff6e0', 7 * s, 5 * s, 6 * s, [x, 2.5 * s, z], r);
    k.box(c, 7.6 * s, 0.6 * s, 6.6 * s, [x, 5.2 * s, z], r);
    k.cyl(c, 0, 5.6 * s, 2.6 * s, [x, 6.8 * s, z], [0, yaw + PI / 4, 0], 4);
    k.box('#7ad3ff', 2.2 * s, 2.6 * s, 6.1 * s, [x, 2.4 * s, z], r);
    for (let i = 0; i < 4; i++) k.box(i % 2 ? '#ffffff' : c, 1.9 * s, 0.25 * s, 1.6 * s, [x + (i - 1.5) * 1.9 * s * Math.cos(yaw), 4.5 * s, z - 3.6 * s * Math.cos(yaw) + (i - 1.5) * 1.9 * s * Math.sin(yaw)], [0.45, yaw, 0]);
  },
  pool(k, x, z, s) {
    k.box('#f4f7fb', 16 * s, 0.6 * s, 10 * s, [x, 0.25 * s, z]);
    k.box('#35b4ea', 14.6 * s, 0.65 * s, 8.6 * s, [x, 0.3 * s, z]);
    k.torus('#ff5fa2', 2.4 * s, 0.6 * s, [x - 3 * s, 0.75 * s, z + 1 * s], null, 14);
    k.torus('#ffd23f', 2 * s, 0.5 * s, [x + 4 * s, 0.7 * s, z - 2 * s], null, 14);
  },
  summerYard(k, { w, h, rand }, { back = true } = {}) {
    const cs = ['#ff5fa2', '#ffd23f', '#18c2ff', '#7bdc3c', '#ff8a5c'];
    let i = 0;
    if (back) for (let x = 2; x <= w; x += 13 + rand() * 4) P.hut(k, x, 14 + rand() * 5, 1.1 + rand() * 0.3, cs[i++ % 5]);
    for (let n = 0; n < 10; n++) P.palm(k, rand() * w, 24 + rand() * 10, 1 + rand() * 0.5);
    for (let n = 0; n < 7; n++) { P.palm(k, -26 - rand() * 12, -rand() * h, 0.9 + rand() * 0.5); P.palm(k, w + 26 + rand() * 12, -rand() * h, 0.9 + rand() * 0.5); }
    for (let n = 0; n < 6; n++) P.umbrella(k, rand() < 0.5 ? -32 - rand() * 10 : w + 32 + rand() * 10, -rand() * h, 0.9, cs[n % 4]);
    for (let x = 4; x < w; x += 18 + rand() * 6) P.umbrella(k, x, -h - 9 - rand() * 4, 0.7, cs[i++ % 4]);
  },
  umbrella(k, x, z, s, c) { k.cyl('#f4f7fb', 0.3 * s, 0.3 * s, 6 * s, [x, 3 * s, z], null, 6); k.cyl(c, 0, 8 * s, 2 * s, [x, 6.6 * s, z], null, 8); k.box(c === '#ff5fa2' ? '#18c2ff' : '#ff5fa2', 5 * s, 0.5 * s, 2 * s, [x + 1 * s, 0.8 * s, z + 3 * s], [0, 0.4, 0]); },
};

/**
 * Per-theme surroundings.
 *   ground: color of the floor beyond the border ('water' = animated sea)
 *   open:   no tall back wall (outdoor levels)
 *   ledge:  how the border blocks look: { side, top, trim, h, cap(k, e, top) }
 *   build(k, ctx): scenery beyond the border. ctx = { w, h, rand, T }
 */
export const SURROUND = {
  docks: {
    ground: 'water', open: true,
    ledge: { side: '#6e4623', top: '#b98444', trim: '#ffd23f', h: 1.6, post: '#3a3f4c', cut: '#1f8fd0' },
    build(k, { w, h, rand }) {
      P.cargoShip(k, w / 2 - 20, 34, 1, 0); P.cargoShip(k, w + 44, -h * 0.45, 0.8, PI / 2);
      P.crane(k, w * 0.2, 13, 1, 0); P.crane(k, w * 0.78, 13, 1, 0); P.crane(k, -15, -h * 0.3, 0.9, PI / 2);
      for (let i = 0; i < 5; i++) P.containerPile(k, -14 - rand() * 10, -h * (0.5 + i * 0.12) - 4, 0.9);
      for (let i = 0; i < 4; i++) P.containerPile(k, w + 13 + rand() * 6, -h * (0.12 + i * 0.08) + 6, 0.9);
      for (let x = 6; x < w; x += 16) { k.cyl('#5a3a1e', 1.4, 1.6, 5, [x, 0.5, -h - 5], null, 8); k.cyl('#5a3a1e', 1.4, 1.6, 5, [x + 3, 0.2, -h - 14], null, 8); }
    },
  },
  pirate: {
    ground: 'water', open: true,
    ledge: { side: '#d9c48a', top: '#ecd9a4', trim: '#f6e7b8', h: 1.5, round: true, cut: '#1f8fd0' },
    build(k, { w, h, rand }) {
      P.pirateShip(k, w / 2 + 10, 30, 1.15, 0.12); P.pirateShip(k, -34, -h * 0.55, 0.7, PI / 2 - 0.3);
      for (let x = -10; x <= w + 10; x += 22) { P.dune(k, x, 8 + rand() * 4, 1); P.dune(k, x + 8, -h - 8 - rand() * 4, 1); }
      for (let z = -h; z <= 0; z += 22) { P.dune(k, -8 - rand() * 4, z, 1); P.dune(k, w + 8 + rand() * 4, z, 1); }
      for (let i = 0; i < 9; i++) P.palm(k, -6 - rand() * 12, -rand() * h, 0.9 + rand() * 0.5);
      for (let i = 0; i < 9; i++) P.palm(k, w + 6 + rand() * 12, -rand() * h, 0.9 + rand() * 0.5);
      for (let i = 0; i < 8; i++) P.palm(k, rand() * w, 6 + rand() * 8, 0.9 + rand() * 0.6);
      for (let i = 0; i < 7; i++) P.rock(k, rand() < 0.5 ? -22 - rand() * 14 : w + 22 + rand() * 14, -rand() * h, 1 + rand(), '#6f7884');
      for (let i = 0; i < 5; i++) P.rock(k, rand() * w, -h - 14 - rand() * 10, 0.8 + rand() * 0.6, '#6f7884');
    },
  },
  waterpark: {
    ground: 'water', open: true,
    ledge: { side: '#f4f7fb', top: '#7fd6f2', trim: '#18c2ff', h: 1.5, tiles: '#0b84c6', cut: '#35b4ea' },
    build(k, { w, h, rand }) {
      P.slideTower(k, w * 0.22, 20, 1.1); P.slideTower(k, w * 0.74, 22, 1.3); P.slideTower(k, -22, -h * 0.35, 1); P.slideTower(k, w + 22, -h * 0.6, 1);
      const cs = ['#ff5fa2', '#ffd23f', '#18c2ff', '#7bdc3c'];
      for (let i = 0; i < 16; i++) { const left = i % 2, x = left ? -9 - rand() * 8 : w + 9 + rand() * 8, z = -rand() * h; k.box('#ffe9b8', 7, 0.6, 7, [x, 0.1, z]); P.umbrella(k, x, z, 0.8, cs[i % 4]); }
      for (let i = 0; i < 10; i++) P.palm(k, rand() * w, 7 + rand() * 6, 0.9 + rand() * 0.4);
      for (let i = 0; i < 6; i++) P.palm(k, rand() < 0.5 ? -20 - rand() * 8 : w + 20 + rand() * 8, -rand() * h, 1 + rand() * 0.4);
      for (let i = 0; i < 12; i++) { const a = rand() * 7; k.sphere(cs[i % 4], 3.4, [rand() < 0.5 ? -16 - rand() * 14 : w + 16 + rand() * 14, 0.3, -rand() * h], [1, 0.35, 1], 10, [0, a, 0]); }
    },
  },
  junkyard: {
    ground: '#8a6f4d', open: true,
    ledge: { side: '#7a5a3c', top: '#a36a3c', trim: '#ffb703', h: 2.2, cutH: 5, fence: ['#a34a2a', '#8a8f99', '#6b7a8f', '#c27c2c', '#7a4a26'] },
    build(k, { w, h, rand }) {
      for (let x = -4; x <= w + 4; x += 13) P.carPile(k, x, 8 + rand() * 4, 1 + rand() * 0.3);
      for (let z = -h; z <= 0; z += 13) { P.carPile(k, -9 - rand() * 4, z, 1 + rand() * 0.3); P.carPile(k, w + 9 + rand() * 4, z, 1 + rand() * 0.3); }
      for (let x = 0; x <= w; x += 26) P.carPile(k, x, -h - 12 - rand() * 4, 0.7);
      P.junkCrane(k, w * 0.7, 26, 1.2); P.junkCrane(k, -26, -h * 0.4, 1);
      for (let i = 0; i < 14; i++) { const x = rand() < 0.5 ? -24 - rand() * 16 : w + 24 + rand() * 16, z = -rand() * h; k.sphere('#5b4636', 12 + rand() * 8, [x, -1, z], [1.3, 0.5, 1], 8); for (let j = 0; j < 4; j++) k.cyl('#23262e', 3, 3, 1, [x + (rand() - 0.5) * 8, 2.5 + j * 0.9, z + (rand() - 0.5) * 6], [rand(), rand(), rand()], 10); }
    },
  },
  warehouse: {
    ground: '#86d06a', open: true,
    ledge: { side: '#4fb3d9', top: '#9fe0f5', trim: '#ffd23f', h: 2.4, cutH: 6, hazard: true },
    build(k, ctx) {
      const { w, h, rand } = ctx, cs = ['#ff5fa2', '#ffd23f', '#18c2ff', '#7bdc3c', '#ff8a5c'];
      for (let z = -h + 6; z < 0; z += 22) { P.rackRow(k, -16, z, 1, 16, false); P.rackRow(k, w + 16, z, 1, 16, false); }
      for (let n = 0; n < 16; n++) {                                     // giant inflatables waiting to ship
        const x = rand() < 0.5 ? -30 - rand() * 12 : w + 30 + rand() * 12, z = -rand() * h;
        k.torus(cs[n % 5], 7 + rand() * 3, 2.4, [x, 1.2, z], null, 16);
      }
      for (let x = 10; x < w; x += 22) { const n = 1 + Math.floor(rand() * 3); for (let i = 0; i < n; i++) k.box(cs[(x + i) % 5], 6, 4, 6, [x + rand() * 6, 2 + i * 4, 12 + rand() * 4]); }
      P.summerYard(k, ctx, { back: false });
    },
  },
  subway: {
    ground: '#ecd9a4', open: true,
    ledge: { side: '#f4f7fb', top: '#d7dbe2', trim: '#ff8a5c', h: 2.4, cutH: 6, tilesV: '#18c2ff' },
    build(k, ctx) {
      const { w, h, rand } = ctx;
      for (let x = -10; x <= w + 10; x += 22) P.dune(k, x, 34 + rand() * 6, 1);
      for (let n = 0; n < 9; n++) P.palm(k, -26 - rand() * 14, -rand() * h, 0.9 + rand() * 0.5);
      for (let n = 0; n < 9; n++) P.palm(k, w + 26 + rand() * 14, -rand() * h, 0.9 + rand() * 0.5);
      for (let n = 0; n < 8; n++) P.palm(k, rand() * w, 26 + rand() * 8, 1 + rand() * 0.5);
      for (const x of [-14, w + 14]) { for (const dx of [-2.2, 2.2]) k.box('#8792a3', 0.5, 0.4, h + 80, [x + dx, 0.2, -h / 2]); for (let z = -h - 36; z < 36; z += 3) k.box('#4a3b2a', 7, 0.3, 1, [x, 0.1, z]); }
      P.subwayTrain(k, -14, -h * 0.45, 78, false); P.subwayTrain(k, w + 14, -h * 0.6, 52, false);
      for (const z of [10]) { for (const dz of [-2.2, 2.2]) k.box('#8792a3', w + 80, 0.4, 0.5, [w / 2, 0.2, z + dz]); P.subwayTrain(k, w * 0.35, z, 52, true); }
      for (let x = 6; x < w; x += 22) P.umbrella(k, x, -h - 9, 0.7, ['#ff5fa2', '#ffd23f', '#18c2ff', '#7bdc3c'][(x / 22 | 0) % 4]);
    },
  },
  mall: {
    ground: '#d6d0c6',
    ledge: { side: '#cfe9f7', top: '#f3efe6', trim: '#18c2ff', h: 2.6, cutH: 8, glass: true },
    build(k, { w, h, rand }) {
      let i = 0;
      for (let z = -h + 6; z < 6; z += 17) { P.shop(k, -17, z, 1, PI / 2, i++); P.shop(k, w + 17, z, 1, PI / 2, i++); }
      for (let x = 8; x < w; x += 17) P.shop(k, x, -h - 22, 0.7, 0, i++);
      for (let n = 0; n < 12; n++) { const x = rand() < 0.5 ? -6 - rand() * 3 : w + 6 + rand() * 3, z = -rand() * h; k.cyl('#d8d2c6', 2.4, 2, 1.6, [x, 0.8, z], null, 10); k.sphere('#2ea44f', 3.4, [x, 3, z], [1, 1.2, 1], 8); }
      for (let x = 0; x <= w; x += 30) { k.box('#18c2ff', 0.6, 26, 0.6, [x, 13, 18]); k.box('#bfeaff', 30, 0.5, 0.5, [x + 15, 26, 18]); }
    },
  },
  christmas: {
    ground: '#eef3f8',
    ledge: { side: '#dfe7ef', top: '#f4f7fb', trim: '#e3262f', h: 2.2, round: true, cut: '#eef3f8' },
    build(k, { w, h, rand }) {
      for (let x = -10; x <= w + 10; x += 18) { P.snowBank(k, x, 10 + rand() * 4, 1); P.snowBank(k, x + 6, -h - 9 - rand() * 4, 0.9); }
      for (let z = -h; z <= 0; z += 18) { P.snowBank(k, -9 - rand() * 4, z, 1); P.snowBank(k, w + 9 + rand() * 4, z, 1); }
      for (let i = 0; i < 12; i++) P.pine(k, -10 - rand() * 26, -rand() * h, 0.9 + rand() * 0.8);
      for (let i = 0; i < 12; i++) P.pine(k, w + 10 + rand() * 26, -rand() * h, 0.9 + rand() * 0.8);
      for (let i = 0; i < 10; i++) P.pine(k, rand() * w, 28 + rand() * 14, 1.2 + rand() * 0.8);
      P.cabin(k, w * 0.2, 22, 1.3, 0); P.cabin(k, w * 0.62, 24, 1.5, 0); P.cabin(k, -24, -h * 0.3, 1.2, 0); P.cabin(k, w + 24, -h * 0.65, 1.2, 0);
      for (let i = 0; i < 8; i++) { const x = rand() * w, z = -h - 12 - rand() * 6, c = ['#e3262f', '#1fa64a', '#2f6fe0', '#ffd23f'][i % 4]; k.box(c, 4, 3.4, 4, [x, 1.7, z]); k.box('#fff', 4.1, 3.5, 0.7, [x, 1.7, z]); k.box('#fff', 0.7, 3.5, 4.1, [x, 1.7, z]); }
    },
  },
};

/** Draw one border block in the level's style. */
export function drawLedge(k, e, L, T) {
  const cx = e.x + e.w / 2, cz = -(e.y + e.h / 2);
  // Behind the rim: open water / sand / snow on outdoor levels, a solid tall wall indoors.
  if (e.open) {
    if (L.cut) k.box(L.cut, e.w, 0.5, e.h, [cx, 0.02, cz]);
    else { const H = L.cutH || 6; k.box(L.side, e.w, H, e.h, [cx, H / 2, cz]); k.box(L.top, e.w, 0.3, e.h, [cx, H + 0.15, cz]); }
    return;
  }
  const tall = L.h;
  k.box(L.side, e.w, tall, e.h, [cx, tall / 2, cz]);
  k.box(L.top, e.w, 0.35, e.h, [cx, tall + 0.17, cz]);
  k.box(L.trim, e.w, 0.16, e.h, [cx, tall - 0.3, cz]);
  const long = Math.max(e.w, e.h), ax = e.w >= e.h;
  const along = (step, fn) => { for (let o = -long / 2 + step / 2; o < long / 2; o += step) fn(ax ? cx + o : cx, ax ? cz : cz + o, o); };
  if (L.post) along(6, (x, z) => { k.cyl(L.post, 0.9, 1.1, 1.6, [x, tall + 0.9, z], null, 8); k.cyl('#ffd23f', 1.2, 0.9, 0.3, [x, tall + 1.8, z], null, 8); });
  if (L.hazard) along(2.4, (x, z, o) => { if (Math.round(o / 2.4) % 2) k.box('#1d2433', ax ? 1.2 : e.w + 0.36, 0.5, ax ? e.h + 0.36 : 1.2, [x, tall - 0.3, z]); });
  if (L.tiles) along(2, (x, z, o) => { if (Math.round(o / 2) % 2) k.box(L.tiles, ax ? 1 : e.w + 0.32, 0.37, ax ? e.h + 0.32 : 1, [x, tall + 0.17, z]); });
  if (L.tilesV) { k.box(L.tilesV, e.w + 0.36, 0.5, e.h + 0.36, [cx, tall * 0.5, cz]); along(1.6, (x, z) => k.box('#b9c0ca', ax ? 0.08 : e.w + 0.3, tall, ax ? e.h + 0.3 : 0.08, [x, tall / 2, z])); }
  if (L.fence) along(1.5, (x, z, o) => { const hgt = 2.6 + ((Math.abs(Math.round(o * 7 + cx)) % 5) * 0.35); k.box(L.fence[Math.abs(Math.round(o + cx + cz)) % L.fence.length], ax ? 1.4 : Math.min(e.w, 0.5), hgt, ax ? Math.min(e.h, 0.5) : 1.4, [x, tall + hgt / 2, z]); });
  if (L.glass) { along(4, (x, z) => k.box('#b9b2a4', 0.3, 1.7, 0.3, [x, tall + 0.85, z])); k.box('#9fd8ff', ax ? e.w : 0.12, 1.3, ax ? 0.12 : e.h, [cx, tall + 0.85, cz]); k.box('#b9b2a4', ax ? e.w : 0.3, 0.2, ax ? 0.3 : e.h, [cx, tall + 1.7, cz]); }
  // Soft mounds along the rim, kept inside the rim itself so they never spill onto floor you can walk on.
  if (L.round) { const rw = Math.min(e.w, e.h); along(Math.max(1.6, rw), (x, z, o) => k.sphere(L.top, Math.min(rw + 0.5, 2.4) + (Math.abs(Math.round(o * 3)) % 3) * 0.12, [x, tall, z], [1, 0.6, 1], 6)); }
  void T;
}
