// What lies around each level. Every structure level gets its own border and
// its own world beyond it: sea and cargo ships at the docks, a beach and a
// pirate ship at the cove, a dark tunnel at the subway, and so on.
// Everything here is vertex-colored boxes merged into one mesh, so it is cheap.
// Neon toy town: you are toy-sized, so the world out there is giant toys after
// dark. Glowing parts go into a second kit (ctx.neon) drawn unlit, so they glow.

const PI = Math.PI;
// Toy-box colours of the neon toy town look.
export const TOY = ['#ff2e88', '#19e3d1', '#ff8a3d', '#ffd23f', '#9b5cff', '#3a7bff'];
const INK = '#1d0b38', PLUM = '#2a1150';
// Local-to-world placement for a piece turned by yaw (local -z is the piece's front).
const rot = (x, z, yaw) => { const c = Math.cos(yaw), sn = Math.sin(yaw); return (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c]; };
const lighten = (hex, a) => { const n = parseInt(hex.slice(1), 16), f = v => Math.round(v + (255 - v) * a); return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); };
const darken = (hex, a) => { const n = parseInt(hex.slice(1), 16), f = v => Math.round(v * (1 - a)); return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); };

// ---- Reusable scenery pieces. k = Kit, (x, z) = position on the ground, s = size.
export const P = {
  pine(k, x, z, s = 1) {
    k.cyl('#6b4423', 0.9 * s, 1.1 * s, 2 * s, [x, s, z], null, 8);
    for (let i = 0; i < 4; i++) { k.cyl('#1f7a3d', 0, (6 - i * 1.2) * s, 3.2 * s, [x, (3 + i * 2.1) * s, z], null, 10); k.cyl('#f4f7fb', 0, (3.4 - i * 0.7) * s, 1.3 * s, [x, (4.2 + i * 2.1) * s, z], null, 10); }
  },
  rock(k, x, z, s = 1, c = '#8a8f99') { k.sphere(c, 5 * s, [x, 0.6 * s, z], [1.2, 0.7, 1], 6, [0.3, x, 0.2]); k.sphere(c, 3 * s, [x + 2.4 * s, 0.4 * s, z + 1.2 * s], [1, 0.8, 1.1], 6, [0.2, z, 0.5]); },
  dune(k, x, z, s = 1, c = '#ecd9a4') { k.sphere(c, 16 * s, [x, -1.2 * s, z], [1.5, 0.35, 1], 10); k.sphere(lighten(c, 0.12), 9 * s, [x + 2 * s, 0.6 * s, z - 1 * s], [1.6, 0.42, 1], 8); },
  pirateShip(k, x, z, s = 1, yaw = 0, n = k) {
    const r = [0, yaw, 0], c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c];
    k.box('#7a3a5a', 30 * s, 5 * s, 9 * s, at(0, 2.5 * s, 0), r); k.box('#9b5cff', 31 * s, 0.8 * s, 9.6 * s, at(0, 5.2 * s, 0), r);
    k.box('#7a3a5a', 8 * s, 4 * s, 9 * s, at(-11 * s, 7 * s, 0), r); k.box('#5a2a4a', 6 * s, 2.4 * s, 9 * s, at(12.5 * s, 6.3 * s, 0), r);
    n.box('#ffd23f', 31.4 * s, 0.4 * s, 9.9 * s, at(0, 4.2 * s, 0), r);
    for (const lx of [-8, -3, 2, 7]) n.box('#ff8a3d', 1.2 * s, 1.2 * s, 9.95 * s, at(lx * s, 2.6 * s, 0), r);     // lit portholes
    for (const mx of [-6, 3, 10]) { k.cyl('#3a1f3a', 0.7 * s, 0.9 * s, 22 * s, at(mx * s, 16 * s, 0), null, 8); k.box('#f4f0ff', 0.3 * s, 8 * s, 11 * s, at(mx * s + 0.5 * s, 17 * s, 0), r); k.box('#ff2e88', 0.34 * s, 1.2 * s, 11 * s, at(mx * s + 0.5 * s, 17 * s, 0), r); k.box('#f4f0ff', 0.3 * s, 4.5 * s, 8 * s, at(mx * s + 0.5 * s, 24 * s, 0), r); }
    k.box('#14141d', 0.2 * s, 2.4 * s, 3.6 * s, at(3 * s, 28.4 * s, 0), r);
  },
  cargoShip(k, x, z, s = 1, yaw = 0, n = k) {
    const r = [0, yaw, 0], c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c];
    k.box('#3a7bff', 54 * s, 6 * s, 13 * s, at(0, 2 * s, 0), r); k.box('#1d0b38', 54.4 * s, 1.6 * s, 13.4 * s, at(0, 5.6 * s, 0), r);
    n.box('#19e3d1', 54.6 * s, 0.35 * s, 13.6 * s, at(0, 4.6 * s, 0), r);
    k.box('#f4f0ff', 8 * s, 10 * s, 11 * s, at(-21 * s, 11 * s, 0), r); n.box('#ffd23f', 8.2 * s, 1.4 * s, 11.2 * s, at(-21 * s, 14 * s, 0), r); k.cyl('#ff2e88', 2.4 * s, 2.4 * s, 5 * s, at(-22 * s, 18.5 * s, 0), null, 10);
    let m = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) for (let lv = 0; lv < 1 + ((i + j) % 3); lv++) P.toyBox(k, at((-12 + i * 6.8) * s, (8 + lv * 3.1) * s, (j ? 3 : -3) * s), 6.4 * s, 3 * s, 5.4 * s, TOY[m++ % 6], yaw);
  },
  /** A toy package: coloured box with a lighter band and a dark window (cargo, shelves). */
  toyBox(k, pos, w, h, d, c, yaw = 0) {
    const r = [0, yaw, 0];
    k.box(c, w, h, d, pos, r); k.box(lighten(c, 0.45), w + 0.04, h * 0.28, d + 0.04, [pos[0], pos[1] + h * 0.3, pos[2]], r);
  },
  crane(k, x, z, s = 1, yaw = 0, n = k) {
    const r = [0, yaw, 0], c = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, y, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c];
    for (const lx of [-5, 5]) for (const lz of [-4, 4]) k.box('#ffd23f', 1.2 * s, 26 * s, 1.2 * s, at(lx * s, 13 * s, lz * s), r);
    k.box('#ffd23f', 12 * s, 1.4 * s, 10 * s, at(0, 26 * s, 0), r); k.box('#ff8a3d', 1.6 * s, 1.6 * s, 44 * s, at(0, 28 * s, 8 * s), r);
    k.box('#1d0b38', 4 * s, 3 * s, 4 * s, at(0, 25 * s, 10 * s), r); k.box('#1d0b38', 0.3 * s, 10 * s, 0.3 * s, at(0, 22 * s, 22 * s), r); k.box('#ff2e88', 6 * s, 3 * s, 3 * s, at(0, 16 * s, 22 * s), r);
    for (let y = 5; y < 26; y += 7) k.box('#e9a91c', 11 * s, 0.6 * s, 0.6 * s, at(0, y * s, 4 * s), r);
    n.sphere('#ff2e88', 1.4 * s, at(0, 29.4 * s, 30 * s), null, 8); n.box('#19e3d1', 4.2 * s, 0.4 * s, 4.2 * s, at(0, 23.4 * s, 10 * s), r);   // warning beacon, cab light
  },
  containerPile(k, x, z, s = 1) {
    const cols = TOY;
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
    const cols = [...TOY, '#c9c4e8'];
    for (let lv = 0; lv < 4; lv++) { const c = cols[(lv + Math.abs(Math.round(x + z))) % 7], o = (lv % 2 ? 0.6 : -0.4) * s; k.box(c, 9 * s, 1.6 * s, 4.4 * s, [x + o, (1 + lv * 2.5) * s, z], [0, lv * 0.25, 0]); k.box(c, 4.6 * s, 1.1 * s, 4 * s, [x + o, (2.2 + lv * 2.5) * s, z], [0, lv * 0.25, 0]); k.box('#1d0b38', 4.7 * s, 0.7 * s, 4.1 * s, [x + o, (2.2 + lv * 2.5) * s, z], [0, lv * 0.25, 0]); }
  },
  junkCrane(k, x, z, s = 1, n = k) {
    k.box('#ffd23f', 6 * s, 5 * s, 6 * s, [x, 2.5 * s, z]); k.box('#1d0b38', 7 * s, 1.4 * s, 7 * s, [x, 0.7 * s, z]);
    k.box('#ffd23f', 1.4 * s, 26 * s, 1.4 * s, [x, 14 * s, z], [0, 0, 0.5]); k.box('#1d0b38', 0.3 * s, 9 * s, 0.3 * s, [x - 12 * s, 20 * s, z]); k.cyl('#4a4680', 5 * s, 5 * s, 1 * s, [x - 12 * s, 15 * s, z], null, 10);
    k.box('#ff2e88', 6 * s, 1.4 * s, 3.4 * s, [x - 12 * s, 13.6 * s, z], [0.2, 0.4, 0.15]);
    (n || k).box('#ff8a3d', 6.2 * s, 0.4 * s, 6.2 * s, [x, 4.2 * s, z]);
  },
  rackRow(k, x, z, s = 1, len = 30, alongX = true, n = k) {
    for (let lv = 0; lv < 5; lv++) k.box('#2a2050', alongX ? len : 5 * s, 0.3 * s, alongX ? 5 * s : len, [x, (0.3 + lv * 3.4) * s, z]);
    for (let lv = 1; lv < 5; lv++) n.box(lv % 2 ? '#19e3d1' : '#ff2e88', alongX ? len : 0.2, 0.18 * s, alongX ? 0.2 : len, alongX ? [x, (0.3 + lv * 3.4) * s, z - 2.55 * s] : [x + (x < 0 ? 2.55 : -2.55) * s, (0.3 + lv * 3.4) * s, z]);   // glowing shelf edges
    for (let o = -len / 2; o <= len / 2 + 0.1; o += 6) k.box('#ff8a3d', 0.5 * s, 14.2 * s, 0.5 * s, alongX ? [x + o, 7.1 * s, z] : [x, 7.1 * s, z + o]);
    let m = Math.abs(Math.round(x + z));
    for (let lv = 0; lv < 4; lv++) for (let o = -len / 2 + 3; o < len / 2; o += 6) { if (m++ % 4 === 0) continue; P.toyBox(k, alongX ? [x + o, (1.8 + lv * 3.4) * s, z] : [x, (1.8 + lv * 3.4) * s, z + o], alongX ? 4.6 : 4 * s, 2.6 * s, alongX ? 4 * s : 4.6, TOY[m % 6]); }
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
  subwayTrain(k, x, z, len, alongX, n = k) {
    const m = Math.max(1, Math.round(len / 26));
    for (let i = 0; i < m; i++) {
      const o = (i - (m - 1) / 2) * 26, cx = alongX ? x + o : x, cz = alongX ? z : z + o, c = TOY[(i * 2 + Math.abs(Math.round(x))) % 6];
      k.box(c, alongX ? 24 : 6, 6, alongX ? 6 : 24, [cx, 4.4, cz]); n.box('#f4f0ff', alongX ? 24.1 : 6.1, 0.4, alongX ? 6.1 : 24.1, [cx, 3, cz]); k.box('#2a2050', alongX ? 24 : 5.6, 1.2, alongX ? 5.6 : 24, [cx, 0.8, cz]);
      k.box(darken(c, 0.3), alongX ? 24.2 : 6.2, 0.5, alongX ? 6.2 : 24.2, [cx, 7.6, cz]);
      for (let q = -9; q <= 9; q += 4.5) n.box('#fff0b8', alongX ? 3 : 6.14, 2, alongX ? 6.14 : 3, alongX ? [cx + q, 5.2, cz] : [cx, 5.2, cz + q]);
      for (const q of [-8, 8]) k.cyl('#1a1426', 2.6, 2.6, alongX ? 6.3 : 6.3, alongX ? [cx + q, 1, cz] : [cx, 1, cz + q], alongX ? [PI / 2, 0, 0] : [0, 0, PI / 2], 12);
    }
  },
  shop(k, x, z, s, yaw, i, n = k) {
    const c = TOY[i % 6];
    k.box('#2e2a58', 16 * s, 16 * s, 8 * s, [x, 8 * s, z], [0, yaw, 0]); n.box(c, 16.3 * s, 1.2 * s, 8.3 * s, [x, 7.4 * s, z], [0, yaw, 0]);
    n.box(lighten(c, 0.55), 13 * s, 4.6 * s, 8.4 * s, [x, 3 * s, z], [0, yaw, 0]); k.box('#4a3a80', 13 * s, 4.2 * s, 8.4 * s, [x, 11.6 * s, z], [0, yaw, 0]);
    n.box(c, 16.3 * s, 0.5 * s, 8.3 * s, [x, 15.8 * s, z], [0, yaw, 0]);
  },
  slideTower(k, x, z, s = 1, n = k) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('#f4f0ff', 0.8 * s, 22 * s, 0.8 * s, [x + sx * 3 * s, 11 * s, z + sz * 3 * s]);
    for (let y = 5; y <= 22; y += 5.6) { k.box('#3a2a7a', 7 * s, 0.5 * s, 7 * s, [x, y * s, z]); n.box('#19e3d1', 7.2 * s, 0.18 * s, 7.2 * s, [x, (y + 0.3) * s, z]); }
    k.cyl('#ffd23f', 0, 10 * s, 4 * s, [x, 25 * s, z], null, 8);
    for (let i = 0; i < 16; i++) { const a = i * 0.55; k.box(i % 2 ? '#ff2e88' : '#ff8a3d', 6 * s, 1.8 * s, 2.6 * s, [x + Math.cos(a) * 6.5 * s, (21 - i * 1.25) * s, z + Math.sin(a) * 6.5 * s], [0, -a + PI / 2, 0.2]); }
  },
  /** Wooden-style toy block: a cube with a raised contrasting panel and a plain shape on each visible face. */
  block(k, x, z, s, c, yaw = 0, y0 = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0], S = 7 * s, p = lighten(c, 0.25), shp = darken(c, 0.35);
    k.box(c, S, S, S, a(0, y0 + S / 2, 0), r);
    k.box(p, S * 0.8, S * 0.8, S + 0.16 * s, a(0, y0 + S / 2, 0), r);
    k.box(p, S + 0.16 * s, S * 0.8, S * 0.8, a(0, y0 + S / 2, 0), r);
    k.box(p, S * 0.8, S + 0.16 * s, S * 0.8, a(0, y0 + S / 2, 0), r);
    const f = Math.abs(Math.round(x * 3 + z * 5)) % 3;             // a circle, a diamond or a bar on the front
    if (f === 0) k.cyl(shp, 3.6 * s, 3.6 * s, 0.5 * s, a(0, y0 + S / 2, -S / 2 - 0.2 * s), [PI / 2, yaw, 0], 16);
    else if (f === 1) k.box(shp, 3 * s, 3 * s, 0.5 * s, a(0, y0 + S / 2, -S / 2 - 0.2 * s), [0, yaw, PI / 4]);
    else k.box(shp, 1.4 * s, 4.2 * s, 0.5 * s, a(0, y0 + S / 2, -S / 2 - 0.2 * s), r);
    k.cyl(shp, 3.2 * s, 3.2 * s, 0.4 * s, a(0, y0 + S + 0.15 * s, 0), r, 14);   // and a plain shape on top
  },
  /** Long building brick with two big smooth bumps on top (no studs, no logo). */
  brick(k, x, z, s, c, yaw = 0, y0 = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0];
    k.box(c, 13 * s, 5 * s, 6.4 * s, a(0, y0 + 2.5 * s, 0), r);
    k.box(darken(c, 0.25), 13.1 * s, 0.6 * s, 6.5 * s, a(0, y0 + 0.3 * s, 0), r);
    for (const lx of [-3.2, 3.2]) k.cyl(lighten(c, 0.12), 4.4 * s, 4.8 * s, 1.1 * s, a(lx * s, y0 + 5.5 * s, 0), r, 18);
  },
  /** A die: rounded-looking cube with dark pips on the three faces you can see. */
  die(k, x, z, s, c = '#f4f0ff', yaw = 0, pip = INK) {
    const a = rot(x, z, yaw), r = [0, yaw, 0], S = 6 * s, h = S / 2, q = S * 0.26, d = 1.2 * s;
    k.box(c, S, S, S, a(0, h, 0), r);
    for (const [ex, ey, ez] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) k.box(c, S + (ex ? -0.6 : 0.5) * s, S + (ey ? -0.6 : 0.5) * s, S + (ez ? -0.6 : 0.5) * s, a(0, h, 0), r);   // soft bevels
    const pipAt = (lx, ly, lz, rx) => k.sphere(pip, d, a(lx, ly, lz), rx, 6, r);
    for (const [u, v] of [[-q, -q], [q, q], [0, 0], [-q, q], [q, -q]]) pipAt(u, S + 0.05 * s, v, [1, 0.35, 1]);   // five on top
    for (const [u, v] of [[-q, -q], [0, 0], [q, q]]) pipAt(u, h + v, -h - 0.05 * s, [1, 1, 0.35]);   // three on the front
    for (const [u, v] of [[-q, -q], [q, q]]) pipAt(h + 0.05 * s, h + v, u, [0.35, 1, 1]);            // two on the side
  },
  /** A crayon, standing on end or lying on its side (lie = true). */
  crayon(k, x, z, s, c, lie = false, yaw = 0) {
    const L = 18 * s, D = 2.8 * s, dk = darken(c, 0.35);
    if (lie) {
      const a = rot(x, z, yaw), r = [0, yaw, PI / 2], y = D / 2;
      k.cyl(c, D, D, L, a(0, y, 0), r, 12);
      for (const o of [-0.32, 0.18]) k.cyl(dk, D * 1.05, D * 1.05, L * 0.08, a(o * L, y, 0), r, 12);
      k.cyl(c, D * 0.2, D, 3 * s, a(-L / 2 - 1.5 * s, y, 0), [0, yaw, PI / 2], 12);
      return;
    }
    k.cyl(c, D, D, L, [x, L / 2, z], null, 12);
    for (const o of [0.22, 0.78]) k.cyl(dk, D * 1.05, D * 1.05, L * 0.08, [x, L * o, z], null, 12);
    k.cyl(c, D * 0.2, D, 3 * s, [x, L + 1.5 * s, z], null, 12);
  },
  /** Board-game pawn. */
  pawn(k, x, z, s, c) {
    const dk = darken(c, 0.2);
    k.cyl(dk, 7.6 * s, 8 * s, 1.4 * s, [x, 0.7 * s, z], null, 20);
    k.cyl(c, 2.6 * s, 6.2 * s, 7.2 * s, [x, 5 * s, z], null, 20);
    k.cyl(dk, 4.6 * s, 4.6 * s, 0.9 * s, [x, 8.8 * s, z], null, 20);
    k.sphere(c, 5 * s, [x, 11.4 * s, z], null, 14);
  },
  /** Chunky toy car with neon headlights. */
  toyCar(k, n, x, z, s, c, yaw = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0], N = n || k;
    k.box(c, 16 * s, 4 * s, 8 * s, a(0, 4 * s, 0), r);
    k.box(c, 8.4 * s, 3.6 * s, 7.2 * s, a(-1 * s, 7.6 * s, 0), r);
    k.box(INK, 8.6 * s, 2.4 * s, 6.6 * s, a(-1 * s, 7.8 * s, 0), r);                     // windows
    k.box('#f4f0ff', 16.1 * s, 0.5 * s, 1.4 * s, a(0, 6.05 * s, 0), r);                  // racing stripe
    k.box(darken(c, 0.4), 16.4 * s, 1 * s, 8.2 * s, a(0, 2.2 * s, 0), r);                // bumper line
    for (const lx of [-5, 5]) for (const lz of [-1, 1]) {
      k.cyl('#1a1426', 5 * s, 5 * s, 1.8 * s, a(lx * s, 2.5 * s, lz * 4 * s), [PI / 2, yaw, 0], 14);
      k.cyl('#ffd23f', 2.4 * s, 2.4 * s, 1.9 * s, a(lx * s, 2.5 * s, lz * 4 * s), [PI / 2, yaw, 0], 10);
    }
    for (const lz of [-2.6, 2.6]) { N.box('#fff4c2', 0.4 * s, 1.1 * s, 1.8 * s, a(8.1 * s, 4.6 * s, lz * s), r); N.box('#ff2e88', 0.4 * s, 0.9 * s, 1.6 * s, a(-8.1 * s, 4.6 * s, lz * s), r); }
  },
  /** Rubber duck. */
  duck(k, x, z, s, yaw = 0, y0 = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0];
    k.sphere('#ffd23f', 10 * s, a(0, y0 + 4 * s, 0), [1.3, 0.78, 1], 14, r);
    k.sphere('#ffd23f', 3.4 * s, a(-6 * s, y0 + 5.6 * s, 0), [1, 0.8, 0.8], 8, r);       // tail
    k.sphere('#ffd23f', 6.4 * s, a(3.6 * s, y0 + 9.2 * s, 0), null, 14, r);
    k.sphere('#ff8a3d', 2.6 * s, a(6.8 * s, y0 + 8.7 * s, 0), [1.4, 0.45, 1.1], 8, r);   // beak
    for (const lz of [-1.7, 1.7]) k.sphere(INK, 1 * s, a(5.4 * s, y0 + 10.2 * s, lz * s), null, 6, r);
    k.sphere('#ffbf1f', 4.8 * s, a(-0.6 * s, y0 + 5.2 * s, 0), [1.2, 0.5, 1.15], 10, r);  // wing
  },
  /** Giant boombox with neon speaker rings. Front faces local -z. */
  boombox(k, n, x, z, s, yaw = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0], N = n || k, rz = [PI / 2, yaw, 0];
    k.box('#2b2340', 32 * s, 16 * s, 9 * s, a(0, 8 * s, 0), r);
    k.box('#3a3058', 31 * s, 14 * s, 0.4 * s, a(0, 8 * s, -4.6 * s), r);
    for (const lx of [-9.6, 9.6]) {
      k.cyl('#14101f', 11 * s, 11 * s, 0.8 * s, a(lx * s, 7.4 * s, -4.8 * s), rz, 22);
      k.cyl('#251c38', 6 * s, 6 * s, 1 * s, a(lx * s, 7.4 * s, -5 * s), rz, 18);
      k.sphere('#3a3058', 2.4 * s, a(lx * s, 7.4 * s, -5.4 * s), [1, 1, 0.5], 8, r);
      N.torus(lx < 0 ? '#ff2e88' : '#19e3d1', 11.4 * s, 0.5 * s, a(lx * s, 7.4 * s, -5.1 * s), rz, 28);
    }
    k.box('#14101f', 7 * s, 4.2 * s, 0.6 * s, a(0, 9 * s, -4.9 * s), r);                // tape door
    N.box('#ff8a3d', 7.4 * s, 0.25 * s, 0.4 * s, a(0, 11.25 * s, -5 * s), r);
    N.box('#ffd23f', 3.4 * s, 0.6 * s, 0.4 * s, a(0, 13.2 * s, -4.9 * s), r);            // little display
    for (let i = 0; i < 5; i++) k.box(TOY[i], 1.6 * s, 0.8 * s, 1.2 * s, a((-4 + i * 2) * s, 16.3 * s, -2.6 * s), r);   // buttons on top
    for (const lx of [-12, 12]) k.box('#3a3058', 1.4 * s, 4 * s, 1.4 * s, a(lx * s, 18 * s, 1 * s), r);
    k.box('#3a3058', 25.4 * s, 1.4 * s, 1.6 * s, a(0, 20 * s, 1 * s), r);                 // handle
    k.cyl('#c9c4e8', 0.4 * s, 0.4 * s, 14 * s, a(13 * s, 22 * s, 2.5 * s), [0, yaw, -0.45], 6);   // antenna
  },
  /** A giant cassette tape standing on its edge. */
  cassette(k, n, x, z, s, c, yaw = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0], N = n || k, rz = [PI / 2, yaw, 0];
    k.box(c, 26 * s, 16.5 * s, 3.4 * s, a(0, 8.25 * s, 0), r);
    k.box('#f4f0ff', 21 * s, 8.4 * s, 0.4 * s, a(0, 10.6 * s, -1.8 * s), r);           // label
    N.box('#ff2e88', 21.1 * s, 0.7 * s, 0.4 * s, a(0, 13.2 * s, -1.9 * s), r);
    N.box('#19e3d1', 21.1 * s, 0.7 * s, 0.4 * s, a(0, 7.4 * s, -1.9 * s), r);
    k.box('#14101f', 11 * s, 3.4 * s, 0.6 * s, a(0, 10.3 * s, -2 * s), r);              // window
    for (const lx of [-5.5, 5.5]) { k.cyl('#f4f0ff', 3.4 * s, 3.4 * s, 0.8 * s, a(lx * s, 10.3 * s, -2.1 * s), rz, 14); k.cyl('#14101f', 1.4 * s, 1.4 * s, 0.9 * s, a(lx * s, 10.3 * s, -2.2 * s), rz, 8); }
    k.box(darken(c, 0.3), 17 * s, 3.4 * s, 0.6 * s, a(0, 2.2 * s, -1.8 * s), r);         // bottom bridge
    for (const lx of [-11.6, 11.6]) for (const y of [1.6, 15]) k.cyl('#c9c4e8', 0.9 * s, 0.9 * s, 0.4 * s, a(lx * s, y * s, -1.8 * s), rz, 6);   // screws
  },
  /** A roller skate with glowing wheels. Length along local x. */
  skate(k, n, x, z, s, c, yaw = 0) {
    const a = rot(x, z, yaw), r = [0, yaw, 0], N = n || k, rz = [PI / 2, yaw, 0];
    k.box('#f4f0ff', 17 * s, 1.6 * s, 6.4 * s, a(0, 4.2 * s, 0), r);                     // sole plate
    N.box('#19e3d1', 17.2 * s, 0.35 * s, 6.6 * s, a(0, 3.5 * s, 0), r);
    k.box(c, 13 * s, 4.4 * s, 6 * s, a(-1 * s, 7.2 * s, 0), r);
    k.sphere(c, 6.2 * s, a(5.4 * s, 6.6 * s, 0), [1.1, 0.75, 0.98], 12, r);              // toe
    k.box(c, 7 * s, 8 * s, 6.1 * s, a(-3.6 * s, 12.6 * s, 0), r);                        // ankle
    k.box('#f4f0ff', 7.2 * s, 1.4 * s, 6.3 * s, a(-3.6 * s, 16.4 * s, 0), r);            // cuff
    k.box(lighten(c, 0.3), 3.4 * s, 7 * s, 4 * s, a(0.4 * s, 11.6 * s, 0), [0, yaw, -0.25]);   // tongue
    for (let i = 0; i < 5; i++) k.box('#f4f0ff', 0.5 * s, 0.4 * s, 4.6 * s, a((-1 + i * 1.3) * s, (8.6 + i * 1.3) * s, 0), r);   // laces
    for (const lx of [-5.6, 5.6]) for (const lz of [-2.7, 2.7]) N.cyl(lx < 0 ? '#ff2e88' : '#ffd23f', 4.2 * s, 4.2 * s, 1.8 * s, a(lx * s, 2.1 * s, lz * s), rz, 16);
    k.cyl('#ff2e88', 2.4 * s, 2.8 * s, 2.2 * s, a(9.2 * s, 2.6 * s, 0), null, 10);         // toe stop
  },
  /** Stacking rings on a post. */
  rings(k, x, z, s) {
    k.cyl('#9b5cff', 10 * s, 10.4 * s, 1.6 * s, [x, 0.8 * s, z], null, 20);
    k.cyl('#f4f0ff', 1.8 * s, 1.8 * s, 15 * s, [x, 8 * s, z], null, 10);
    for (let i = 0; i < 5; i++) k.torus(TOY[i], (9 - i * 1.1) * s, (2.8 - i * 0.25) * s, [x, (2.9 + i * 2.5) * s, z], null, 20);
    k.sphere('#ff2e88', 3.6 * s, [x, 15.6 * s, z], null, 12);
  },
  /** Spinning top, tipped a little. */
  spinTop(k, x, z, s, c) {
    k.cyl(c, 10 * s, 0.6 * s, 6 * s, [x, 3 * s, z], [0.12, 0, 0.08], 20);
    k.cyl('#f4f0ff', 10.6 * s, 10.6 * s, 0.9 * s, [x + 0.3 * s, 6.3 * s, z - 0.4 * s], [0.12, 0, 0.08], 22);
    k.sphere(darken(c, 0.2), 8 * s, [x + 0.35 * s, 6.8 * s, z - 0.45 * s], [1, 0.45, 1], 14);
    k.cyl('#ffd23f', 1.2 * s, 1.2 * s, 3.4 * s, [x + 0.6 * s, 9 * s, z - 0.75 * s], [0.12, 0, 0.08], 8);
  },
  marble(k, x, z, s, c) { k.sphere(c, 5 * s, [x, 2.5 * s, z], null, 14); k.sphere(lighten(c, 0.6), 1.6 * s, [x - 1.1 * s, 3.9 * s, z - 1.4 * s], null, 6); },
  /** A big neon star outline on a thin pole (lives in the neon kit). */
  neonStar(k, n, x, z, y, R, c, yaw = 0) {
    const a = rot(x, z, yaw), N = n || k, pts = [];
    k.cyl('#2b2340', 0.5, 0.5, y - R, [x, (y - R) / 2, z], null, 6);
    for (let i = 0; i < 10; i++) { const t = -PI / 2 + i * PI / 5, rr = i % 2 ? R * 0.45 : R; pts.push([Math.cos(t) * rr, -Math.sin(t) * rr]); }
    for (let i = 0; i < 10; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 10], len = Math.hypot(x1 - x0, y1 - y0);
      N.box(c, len + 0.45, 0.45, 0.45, a((x0 + x1) / 2, y + (y0 + y1) / 2, 0), [0, yaw, Math.atan2(y1 - y0, x1 - x0)]);
    }
  },
  /** A spilled heap of blocks and bricks. */
  blockPile(k, x, z, s, rand) {
    P.block(k, x, z, s, TOY[Math.floor(rand() * 6)], rand() * 0.6);
    P.block(k, x + 7.6 * s, z + 1.2 * s, s, TOY[Math.floor(rand() * 6)], rand() * 0.6 - 0.3);
    P.block(k, x + 3.6 * s, z + 0.6 * s, s * 0.9, TOY[Math.floor(rand() * 6)], rand() * 0.8, 7 * s);
    P.brick(k, x - 2 * s, z - 9 * s, s * 0.8, TOY[Math.floor(rand() * 6)], rand() * 0.8 - 0.4);
  },
  /**
   * The neon toy town around a level: tall hero toys behind the far side, mid-size toys at the sides,
   * and only low toys on the near side so the camera always sees in.
   */
  toyTown(k, { w, h, rand, neon }, { back = true, sides = true, near = true, sideGap = 12, backGap = 14 } = {}) {
    const n = neon || k, pick = () => TOY[Math.floor(rand() * TOY.length)];
    if (back) {
      const z0 = backGap;
      P.boombox(k, n, w * 0.28, z0 + 12, 1.25, 0.08);
      P.cassette(k, n, w * 0.7, z0 + 8, 1.1, '#9b5cff', -0.12);
      P.rings(k, w * 0.5, z0 + 6, 1.1);
      P.pawn(k, w * 0.08, z0 + 4, 1.2, '#ff2e88'); P.pawn(k, w * 0.92, z0 + 6, 1.1, '#19e3d1');
      for (let i = 0; i < 7; i++) P.crayon(k, w * (0.12 + i * 0.13) + rand() * 3, z0 + 22 + rand() * 6, 1.1 + rand() * 0.4, TOY[i % 6]);
      P.neonStar(k, n, w * 0.5, z0 + 26, 30, 5, '#ffd23f', 0); P.neonStar(k, n, w * 0.12, z0 + 30, 24, 3.6, '#19e3d1', 0.2); P.neonStar(k, n, w * 0.86, z0 + 28, 27, 4, '#ff2e88', -0.2);
      for (let x = -6; x <= w + 6; x += 16 + rand() * 6) P.block(k, x, z0 + rand() * 3 - 4, 0.9 + rand() * 0.3, pick(), rand() * 0.5);
    }
    if (sides) {
      const side = (sx, x0, dir) => {
        const yawIn = dir > 0 ? -PI / 2 : PI / 2;                                 // fronts turned toward the arena
        let z = -4;
        const pieces = [
          zz => P.blockPile(k, x0 + dir * 4, zz, 1, rand),
          zz => P.die(k, x0 + dir * 2, zz, 1.1, '#f4f0ff', rand() * 0.8),
          zz => P.toyCar(k, n, x0 + dir * 6, zz, 0.9, pick(), PI / 2 + (rand() - 0.5) * 0.5),
          zz => P.skate(k, n, x0 + dir * 6, zz, 0.85, pick(), PI / 2 + (rand() - 0.5) * 0.4),
          zz => P.duck(k, x0 + dir * 5, zz, 1.1, yawIn + PI / 2),
          zz => P.rings(k, x0 + dir * 6, zz, 0.9),
          zz => P.spinTop(k, x0 + dir * 5, zz, 0.9, pick()),
          zz => { P.crayon(k, x0 + dir * 2, zz, 0.9, pick(), true, 0.3 + rand() * 0.4); P.marble(k, x0 + dir * 8, zz + 5, 0.8, pick()); },
          zz => P.pawn(k, x0 + dir * 5, zz, 0.9, pick()),
          zz => P.die(k, x0 + dir * 3, zz, 0.9, pick(), rand() * 0.8, '#f4f0ff'),
        ];
        let i = Math.floor(rand() * pieces.length);
        while (z > -h - 2) { pieces[i++ % pieces.length](z); z -= 14 + rand() * 5; }
        for (let zz = -rand() * 10; zz > -h - 10; zz -= 22 + rand() * 8) {                       // a second, bigger row further out
          const x2 = x0 + dir * (22 + rand() * 8);
          (rand() < 0.5 ? () => P.blockPile(k, x2, zz, 1.3, rand) : rand() < 0.5 ? () => P.crayon(k, x2, zz, 1.3, pick()) : () => P.pawn(k, x2, zz, 1.3, pick()))();
        }
        void sx; void yawIn;
      };
      side(-1, -sideGap, -1); side(1, w + sideGap, 1);
    }
    if (near) {
      for (let x = 2; x < w; x += 15 + rand() * 6) {
        const zz = -h - 9 - rand() * 4, f = Math.floor(rand() * 4);
        if (f === 0) P.crayon(k, x, zz, 0.8, pick(), true, rand() * 0.6 - 0.3);
        else if (f === 1) P.marble(k, x, zz, 0.6, pick());
        else if (f === 2) P.die(k, x, zz, 0.5, pick(), rand(), '#f4f0ff');
        else P.brick(k, x, zz, 0.55, pick(), rand());
      }
    }
  },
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
    ledge: { side: '#2a1f5a', top: '#3a7bff', trim: '#19e3d1', h: 1.6, post: '#1d0b38', cut: '#16113f' },
    build(k, { w, h, rand, neon }) {
      const n = neon || k;
      P.cargoShip(k, w / 2 - 20, 34, 1, 0, n); P.cargoShip(k, w + 44, -h * 0.45, 0.8, PI / 2, n);
      P.crane(k, w * 0.2, 13, 1, 0, n); P.crane(k, w * 0.78, 13, 1, 0, n); P.crane(k, -15, -h * 0.3, 0.9, PI / 2, n);
      for (let i = 0; i < 5; i++) P.containerPile(k, -14 - rand() * 10, -h * (0.5 + i * 0.12) - 4, 0.9);
      for (let i = 0; i < 4; i++) P.containerPile(k, w + 13 + rand() * 6, -h * (0.12 + i * 0.08) + 6, 0.9);
      for (let x = 6; x < w; x += 16) { k.cyl('#2b2340', 1.4, 1.6, 5, [x, 0.5, -h - 5], null, 8); n.cyl('#ffd23f', 1.5, 1.5, 0.3, [x, 3.05, -h - 5], null, 8); k.cyl('#2b2340', 1.4, 1.6, 5, [x + 3, 0.2, -h - 14], null, 8); }
      // Giant bath toys bobbing out on the night water.
      P.duck(k, -30, -h * 0.15, 1.6, 0.6, -2); P.duck(k, w + 30, -h * 0.85, 1.4, -2.4, -2); P.duck(k, w * 0.45, -h - 26, 0.9, 2.8, -1.5);
      for (let i = 0; i < 4; i++) k.torus(TOY[i], 9, 2.6, [rand() < 0.5 ? -40 - rand() * 14 : w + 40 + rand() * 14, 0.3, -rand() * h], null, 18);
    },
  },
  pirate: {
    ground: 'water', open: true,
    ledge: { side: '#3a2050', top: '#5a3474', trim: '#ffd23f', h: 1.5, round: true, cut: '#16113f' },
    build(k, { w, h, rand, neon }) {
      const n = neon || k, pick = () => TOY[Math.floor(rand() * 6)];
      P.pirateShip(k, w / 2 + 10, 30, 1.15, 0.12, n); P.pirateShip(k, -34, -h * 0.55, 0.7, PI / 2 - 0.3, n);
      // Islands of giant pillows and blankets, with toys washed up on them.
      for (let x = -10; x <= w + 10; x += 22) { P.dune(k, x, 8 + rand() * 4, 1, '#3b2363'); P.dune(k, x + 8, -h - 8 - rand() * 4, 1, '#3b2363'); }
      for (let z = -h; z <= 0; z += 22) { P.dune(k, -8 - rand() * 4, z, 1, '#3b2363'); P.dune(k, w + 8 + rand() * 4, z, 1, '#3b2363'); }
      for (let i = 0; i < 6; i++) P.crayon(k, -8 - rand() * 12, -rand() * h, 1 + rand() * 0.4, pick());
      for (let i = 0; i < 6; i++) P.crayon(k, w + 8 + rand() * 12, -rand() * h, 1 + rand() * 0.4, pick());
      for (let i = 0; i < 5; i++) P.block(k, rand() * w, 8 + rand() * 6, 0.9 + rand() * 0.3, pick(), rand());
      for (let i = 0; i < 6; i++) P.die(k, rand() < 0.5 ? -22 - rand() * 14 : w + 22 + rand() * 14, -rand() * h, 1 + rand() * 0.5, '#f4f0ff', rand());
      for (let i = 0; i < 5; i++) P.marble(k, rand() * w, -h - 14 - rand() * 10, 0.7 + rand() * 0.4, pick());
      P.duck(k, -40, -h * 0.15, 1.5, 0.5, -2); P.duck(k, w + 36, -h * 0.4, 1.3, -2.2, -2);
      P.neonStar(k, n, w * 0.15, 36, 26, 4, '#19e3d1', 0.2); P.neonStar(k, n, w * 0.9, 34, 28, 4.5, '#ff2e88', -0.15);
    },
  },
  waterpark: {
    ground: 'water', open: true,
    ledge: { side: '#2a1f5a', top: '#19e3d1', trim: '#ff2e88', h: 1.5, tiles: '#ffd23f', cut: '#16113f' },
    build(k, { w, h, rand, neon }) {
      const n = neon || k, pick = () => TOY[Math.floor(rand() * 6)];
      P.slideTower(k, w * 0.22, 20, 1.1, n); P.slideTower(k, w * 0.74, 22, 1.3, n); P.slideTower(k, -22, -h * 0.35, 1, n); P.slideTower(k, w + 22, -h * 0.6, 1, n);
      // Floating toys: ducks, stacking rings and swim rings drifting on the dark water.
      for (let i = 0; i < 10; i++) { const left = i % 2, x = left ? -10 - rand() * 10 : w + 10 + rand() * 10, z = -rand() * h; if (i % 3 === 0) P.duck(k, x, z, 0.8 + rand() * 0.3, rand() * 6, -1.4); else k.torus(pick(), 6, 1.9, [x, 0.3, z], null, 16); }
      for (let i = 0; i < 6; i++) P.crayon(k, rand() * w, 9 + rand() * 6, 0.9 + rand() * 0.4, pick());
      for (let i = 0; i < 4; i++) P.pawn(k, rand() < 0.5 ? -24 - rand() * 8 : w + 24 + rand() * 8, -rand() * h, 1 + rand() * 0.3, pick());
      for (let i = 0; i < 10; i++) P.marble(k, rand() < 0.5 ? -16 - rand() * 14 : w + 16 + rand() * 14, -rand() * h, 0.7, pick());
      P.neonStar(k, n, w * 0.48, 30, 28, 4.5, '#ffd23f', 0);
    },
  },
  junkyard: {
    ground: '#200f30', open: true,
    ledge: { side: '#3b2e3a', top: '#5a3a4a', trim: '#ff8a3d', h: 2.2, cutH: 5, fence: ['#7a3a5a', '#4a4a6a', '#3a5a7a', '#8a5a3a', '#5a2a4a'] },
    build(k, { w, h, rand, neon }) {
      // A toy-box junk heap: stacks of toy cars, piles of blocks and a toy crane.
      for (let x = -4; x <= w + 4; x += 13) P.carPile(k, x, 8 + rand() * 4, 1 + rand() * 0.3);
      for (let z = -h; z <= 0; z += 13) { P.carPile(k, -9 - rand() * 4, z, 1 + rand() * 0.3); P.carPile(k, w + 9 + rand() * 4, z, 1 + rand() * 0.3); }
      for (let x = 0; x <= w; x += 26) P.carPile(k, x, -h - 12 - rand() * 4, 0.7);
      P.junkCrane(k, w * 0.7, 26, 1.2, neon); P.junkCrane(k, -26, -h * 0.4, 1, neon);
      for (let i = 0; i < 10; i++) { const x = rand() < 0.5 ? -24 - rand() * 16 : w + 24 + rand() * 16, z = -rand() * h; k.sphere('#2e1f3a', 12 + rand() * 8, [x, -1, z], [1.3, 0.5, 1], 8); for (let j = 0; j < 4; j++) k.cyl('#1a1426', 3, 3, 1, [x + (rand() - 0.5) * 8, 2.5 + j * 0.9, z + (rand() - 0.5) * 6], [rand(), rand(), rand()], 10); }
      for (let i = 0; i < 4; i++) P.blockPile(k, rand() < 0.5 ? -40 - rand() * 10 : w + 40 + rand() * 10, -rand() * h, 1, rand);
      P.neonStar(k, neon, w * 0.3, 30, 26, 4, '#ff8a3d', 0.1);
    },
  },
  warehouse: {
    ground: '#1b0c36', open: true,
    ledge: { side: '#2a1150', top: '#4a2a80', trim: '#ffd23f', h: 2.4, cutH: 6, hazard: true },
    build(k, ctx) {
      // A toy store after closing time: tall shelving aisles stocked with toy boxes, giant toys out on the floor.
      const { w, h, rand } = ctx, n = ctx.neon || k;
      for (let z = -h + 6; z < 0; z += 22) { P.rackRow(k, -16, z, 1, 16, false, n); P.rackRow(k, w + 16, z, 1, 16, false, n); }
      for (let i = 0; i < 8; i++) {                                    // giant stacking rings waiting to be shelved
        const x = rand() < 0.5 ? -30 - rand() * 12 : w + 30 + rand() * 12, z = -rand() * h;
        k.torus(TOY[i % 6], 7 + rand() * 3, 2.4, [x, 1.2, z], null, 16);
      }
      for (let x = 10; x < w; x += 22) { const c = Math.floor(rand() * 3) + 1; for (let i = 0; i < c; i++) P.block(k, x + rand() * 6, 12 + rand() * 4, 0.85, TOY[(x + i) % 6], rand() * 0.4, i * 6); }
      P.toyTown(k, ctx, { back: true, sides: false, near: true, backGap: 24 });
      for (let i = 0; i < 6; i++) { const left = i % 2, x = left ? -32 - rand() * 10 : w + 32 + rand() * 10, z = -rand() * h; [P.toyCar, P.skate][i % 2](k, n, x, z, 0.9, TOY[i % 6], PI / 2 + rand() * 0.4); }
    },
  },
  subway: {
    ground: '#1d1036', open: true,
    ledge: { side: '#2e2a58', top: '#4a4680', trim: '#ff8a3d', h: 2.4, cutH: 6, tilesV: '#19e3d1' },
    build(k, ctx) {
      // A toy train set: tracks, glowing trains and giant toys on the play mat around them.
      const { w, h, rand } = ctx, n = ctx.neon || k;
      for (const x of [-14, w + 14]) { for (const dx of [-2.2, 2.2]) k.box('#8792a3', 0.5, 0.4, h + 80, [x + dx, 0.2, -h / 2]); for (let z = -h - 36; z < 36; z += 3) k.box('#3a2a4a', 7, 0.3, 1, [x, 0.1, z]); }
      P.subwayTrain(k, -14, -h * 0.45, 78, false, n); P.subwayTrain(k, w + 14, -h * 0.6, 52, false, n);
      for (const z of [10]) { for (const dx of [-2.2, 2.2]) k.box('#8792a3', w + 80, 0.4, 0.5, [w / 2, 0.2, z + dx]); P.subwayTrain(k, w * 0.35, z, 52, true, n); }
      P.toyTown(k, ctx, { back: true, sides: true, near: true, sideGap: 26, backGap: 22 });
    },
  },
  city: {
    ground: '#1b0c36', open: true,
    ledge: { side: '#2a1150', top: '#4a2a80', trim: '#ffd23f', h: 2.4, cutH: 6, hazard: true },
    build(k, ctx) {
      // Toy-town downtown: skyscrapers built from giant stacked toy blocks with neon antennas, toy cars
      // parked along the edges, and the usual giant toys in a ring.
      const { w, h, rand } = ctx, n = ctx.neon || k;
      const tower = (x, z, s, floors) => {
        for (let j = 0; j < floors; j++) P.block(k, x + (rand() - 0.5) * 1.2 * s, z + (rand() - 0.5) * 1.2 * s, s, TOY[(((Math.floor(x + z) + j) % 6) + 6) % 6], (rand() - 0.5) * 0.25, j * 7 * s);
        n.box(TOY[Math.floor(rand() * 6)], 0.5, 6 * s, 0.5, [x, floors * 7 * s + 3 * s, z]);
        n.sphere('#fff3a0', 1.4 * s, [x, floors * 7 * s + 6.2 * s, z], null, 8);
      };
      for (let x = -10; x <= w + 10; x += 24 + rand() * 8) tower(x, 44 + rand() * 18, 1.6 + rand() * 0.5, 3 + Math.floor(rand() * 4));
      for (let z = -12; z > -h; z -= 30 + rand() * 10) { tower(-44 - rand() * 10, z, 1.5, 2 + Math.floor(rand() * 3)); tower(w + 44 + rand() * 10, z, 1.5, 2 + Math.floor(rand() * 3)); }
      P.toyTown(k, ctx, { back: true, sides: true, near: true, sideGap: 18, backGap: 16 });
    },
  },
  mall: {
    ground: '#1d0f3a',
    ledge: { side: '#2e2a58', top: '#4a3a80', trim: '#ff2e88', h: 2.6, cutH: 8, glass: true },
    build(k, { w, h, rand, neon }) {
      const n = neon || k;
      let i = 0;
      for (let z = -h + 6; z < 6; z += 17) { P.shop(k, -17, z, 1, PI / 2, i++, n); P.shop(k, w + 17, z, 1, PI / 2, i++, n); }
      for (let x = 8; x < w; x += 17) P.shop(k, x, -h - 22, 0.7, 0, i++, n);
      for (let m = 0; m < 12; m++) { const x = rand() < 0.5 ? -6 - rand() * 3 : w + 6 + rand() * 3, z = -rand() * h; k.cyl('#3a2a6a', 2.4, 2, 1.6, [x, 0.8, z], null, 10); n.cyl(TOY[m % 6], 2.5, 2.5, 0.2, [x, 1.5, z], null, 10); k.sphere('#2a7a5a', 3.4, [x, 3, z], [1, 1.2, 1], 8); }
      for (let x = 0; x <= w; x += 30) { n.box('#19e3d1', 0.6, 26, 0.6, [x, 13, 18]); n.box('#ff2e88', 30, 0.5, 0.5, [x + 15, 26, 18]); }
      P.boombox(k, n, w * 0.5, 30, 1.3, 0);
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
export function drawLedge(k, e, L, T, n = k) {
  const cx = e.x + e.w / 2, cz = -(e.y + e.h / 2);
  // Behind the rim: open water / sand / snow on outdoor levels, a solid tall wall indoors.
  if (e.open) {
    if (L.cut) k.box(L.cut, e.w, 0.5, e.h, [cx, 0.02, cz]);
    else { const H = L.cutH || 6; k.box(L.side, e.w, H, e.h, [cx, H / 2, cz]); k.box(L.top, e.w, 0.3, e.h, [cx, H + 0.15, cz]); if (L.trim && n !== k) n.box(L.trim, e.w + 0.06, 0.16, e.h + 0.06, [cx, H - 0.35, cz]); }
    return;
  }
  const tall = L.h;
  k.box(L.side, e.w, tall, e.h, [cx, tall / 2, cz]);
  k.box(L.top, e.w, 0.35, e.h, [cx, tall + 0.17, cz]);
  n.box(L.trim, e.w + 0.04, 0.18, e.h + 0.04, [cx, tall - 0.3, cz]);
  const long = Math.max(e.w, e.h), ax = e.w >= e.h;
  const along = (step, fn) => { for (let o = -long / 2 + step / 2; o < long / 2; o += step) fn(ax ? cx + o : cx, ax ? cz : cz + o, o); };
  if (L.post) along(6, (x, z) => { k.cyl(L.post, 0.9, 1.1, 1.6, [x, tall + 0.9, z], null, 8); n.cyl('#ffd23f', 1.2, 0.9, 0.3, [x, tall + 1.8, z], null, 8); });
  if (L.hazard) along(2.4, (x, z, o) => { if (Math.round(o / 2.4) % 2) k.box('#120826', ax ? 1.2 : e.w + 0.36, 0.5, ax ? e.h + 0.36 : 1.2, [x, tall - 0.3, z]); });
  if (L.tiles) along(2, (x, z, o) => { if (Math.round(o / 2) % 2) k.box(L.tiles, ax ? 1 : e.w + 0.32, 0.37, ax ? e.h + 0.32 : 1, [x, tall + 0.17, z]); });
  if (L.tilesV) { k.box(L.tilesV, e.w + 0.36, 0.5, e.h + 0.36, [cx, tall * 0.5, cz]); along(1.6, (x, z) => k.box('#4a4680', ax ? 0.08 : e.w + 0.3, tall, ax ? e.h + 0.3 : 0.08, [x, tall / 2, z])); }
  if (L.fence) along(1.5, (x, z, o) => { const hgt = 2.6 + ((Math.abs(Math.round(o * 7 + cx)) % 5) * 0.35); k.box(L.fence[Math.abs(Math.round(o + cx + cz)) % L.fence.length], ax ? 1.4 : Math.min(e.w, 0.5), hgt, ax ? Math.min(e.h, 0.5) : 1.4, [x, tall + hgt / 2, z]); });
  if (L.glass) { along(4, (x, z) => k.box('#4a3a80', 0.3, 1.7, 0.3, [x, tall + 0.85, z])); k.box('#5a4a9a', ax ? e.w : 0.12, 1.3, ax ? 0.12 : e.h, [cx, tall + 0.85, cz]); n.box('#19e3d1', ax ? e.w : 0.3, 0.16, ax ? 0.3 : e.h, [cx, tall + 1.7, cz]); }
  // Soft mounds along the rim, kept inside the rim itself so they never spill onto floor you can walk on.
  if (L.round) { const rw = Math.min(e.w, e.h); along(Math.max(1.6, rw), (x, z, o) => k.sphere(L.top, Math.min(rw + 0.5, 2.4) + (Math.abs(Math.round(o * 3)) % 3) * 0.12, [x, tall, z], [1, 0.6, 1], 6)); }
  void T;
}
