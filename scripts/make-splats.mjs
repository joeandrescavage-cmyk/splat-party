// Generates paint-splat SVG shapes used by the menu styling (public/img/splat-*.svg).
import { writeFileSync } from 'node:fs';
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function splat(seed, { lobes = 11, spike = 0.22, drops = 7, drips = 2, round = 0.55 } = {}) {
  const r = rng(seed);
  const cx = 100, cy = 92, R = 62;
  const pts = [];
  const n = lobes * 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = i % 2 ? 1 - spike * (0.4 + r() * 0.6) : 1 + spike * r() * 0.5;
    pts.push([cx + Math.cos(a) * R * k * (1 + (r() - 0.5) * 0.12), cy + Math.sin(a) * R * k * 0.86]);
  }
  // Smooth closed path through points (Catmull-Rom -> Bezier).
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const t = round / 3;
    d += ` C${(p1[0] + (p2[0] - p0[0]) * t).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) * t).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) * t).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) * t).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  d += 'Z';
  let extra = '';
  // Drips running down.
  for (let i = 0; i < drips; i++) {
    const x = cx - 30 + r() * 60, len = 18 + r() * 30, w = 6 + r() * 6, top = cy + R * 0.6;
    extra += `<path d="M${x - w},${top} L${x - w * 0.7},${top + len} A${w * 0.85},${w * 0.85} 0 0 0 ${x + w * 0.7},${top + len} L${x + w},${top} Z"/>`;
  }
  // Flying droplets.
  for (let i = 0; i < drops; i++) {
    const a = r() * Math.PI * 2, dist = R * (1.15 + r() * 0.35), s = 3 + r() * 7;
    extra += `<circle cx="${(cx + Math.cos(a) * dist).toFixed(1)}" cy="${(cy + Math.sin(a) * dist * 0.85).toFixed(1)}" r="${s.toFixed(1)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g fill="#000"><path d="${d}"/>${extra}</g></svg>`;
}
// Wide splat for buttons (stretched), round splats for decorations, a brush stroke for headings.
const shapes = {
  'splat-1': splat(11, { lobes: 12, spike: 0.2, drops: 6, drips: 2 }),
  'splat-2': splat(29, { lobes: 9, spike: 0.28, drops: 8, drips: 1 }),
  'splat-3': splat(57, { lobes: 14, spike: 0.16, drops: 5, drips: 3 }),
  'splat-btn': splat(73, { lobes: 16, spike: 0.1, drops: 0, drips: 0, round: 0.6 }),
};
for (const [k, v] of Object.entries(shapes)) writeFileSync(`public/img/${k}.svg`, v);
writeFileSync('public/img/brush.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 40" preserveAspectRatio="none"><path fill="#000" d="M4,22 C30,8 70,14 110,10 C160,5 210,12 296,8 C290,18 292,26 296,32 C230,36 160,30 110,34 C70,37 30,34 6,30 C10,27 2,25 4,22Z"/><circle cx="292" cy="20" r="3"/><circle cx="8" cy="14" r="2"/></svg>`);
console.log('ok');
