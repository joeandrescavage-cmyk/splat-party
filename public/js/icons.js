// Gear icons: every blaster, gadget and special drawn as a chunky toy in one style (thick dark
// outline, flat neon colours, one highlight) so the Locker, the Shop and the HUD match.
const O = '#1b1036', OR = '#ff8a3d', TL = '#19e3d1', PK = '#ff2e88', YL = '#ffd23f', PU = '#7b4dff', WH = '#fff6e8', GR = '#5fe36a';
const r = (x, y, w, h, f, rx = 3, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${extra}/>`;
const c = (x, y, rad, f, extra = '') => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${f}" ${extra}/>`;
const p = (d, f, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
const shine = d => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.2"/>`;
const NS = 'stroke="none"';
/** A foam dart: orange shaft, soft teal tip. `a` is the angle in degrees (0 points right). */
const dart = (x, y, a = 0, s = 1) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${r(-6, -2, 9, 4, OR, 1.5)}${c(5, 0, 3, TL)}</g>`;
const grip = (x, y, f = PU) => p(`M${x} ${y}l-3 12h8l3-12z`, f);

const ART = {
  // Spitfire: a stubby pistol.
  'main:pistol': grip(15, 26, PK) + r(9, 15, 24, 12, OR, 5) + r(31, 17.5, 10, 7, TL, 2.5) + r(13, 11, 9, 5, YL, 2) + shine('M14 19h12') + dart(44, 21, 0, 0.01),
  // Longshot: long barrel and a scope.
  'main:soaker': grip(13, 27, PK) + p('M3 20h8v9l-8 4z', PU) + r(9, 19, 17, 9, PU, 3) + r(25, 21, 20, 5, YL, 2) + r(13, 11, 14, 6, TL, 3) + c(27, 14, 2, WH) + r(42, 19.5, 4, 8, OR, 1.5) + shine('M12 22.5h10'),
  // Hailstorm: a drum magazine underneath.
  'main:tank': grip(9, 25, PK) + r(7, 13, 27, 11, OR, 4) + r(33, 15, 11, 7, PU, 2.5) + c(24, 31, 9.5, YL) + c(24, 31, 3, O, NS) + [0, 72, 144, 216, 288].map(a => c(24 + Math.cos(a * Math.PI / 180) * 6, 31 + Math.sin(a * Math.PI / 180) * 6, 1.5, O, NS)).join('') + shine('M11 17h14'),
  // Bulldozer: a wide flared muzzle.
  'main:roller': grip(13, 27, PU) + r(6, 17, 20, 11, PK, 4) + p('M25 16l17-6v25l-17-6z', TL) + p('M42 10v25', 'none') + r(10, 12, 10, 6, YL, 2) + shine('M10 21h10') + shine('M30 17l8-3'),
  // Fan Hammer: a revolver with a big cylinder.
  'main:brush': grip(11, 26, PK) + r(7, 15, 12, 11, PU, 3) + r(27, 17, 16, 6, TL, 2.5) + c(23, 21, 9, YL) + [0, 60, 120, 180, 240, 300].map(a => c(23 + Math.cos(a * Math.PI / 180) * 5, 21 + Math.sin(a * Math.PI / 180) * 5, 1.6, O, NS)).join('') + p('M8 15l-3-7 7 3z', OR),
  // Mega Puff: a fat launcher with a foam ball leaving it.
  'main:bubbler': grip(13, 28, PK) + r(5, 13, 25, 17, TL, 8) + r(27, 15, 6, 13, PU, 2) + c(38, 21, 7.5, WH) + shine('M10 18c3-2 8-2 12-1') + shine('M35 18c1.5-1.5 3.5-1.5 5-.5'),
  // Lobster: a tube tipped up, lobbing a ball over.
  'main:bucket': `<g transform="rotate(-32 20 30)">${r(6, 24, 28, 12, OR, 4)}${r(30, 22, 6, 16, PK, 2)}${shine('M10 28h14')}</g>` + grip(13, 33, PU) + `<path d="M34 17c4-7 9-7 11-1" fill="none" stroke="${O}" stroke-width="2.4" stroke-dasharray="1 4.5"/>` + c(42, 23, 4.5, YL),
  // Foam Grenade: a bouncy ball with a pull-cap.
  'sub:balloon': c(23, 28, 14, PK) + r(18, 8, 10, 8, YL, 2.5) + `<path d="M28 11c6-2 10 1 11 6" fill="none"/>` + c(39.5, 19.5, 3, 'none') + p('M23 21l2.2 4.6 5 .6-3.7 3.5 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.5 5-.6z', WH, 'stroke-width="2"') + shine('M12 24c1-4 4-7 7-8'),
  // Crab Drone: a wind-up crab.
  'sub:beetle': p('M10 27c-6-2-8-8-4-13 1 4 3 6 7 7z', OR) + p('M38 27c6-2 8-8 4-13-1 4-3 6-7 7z', OR) + `<ellipse cx="24" cy="29" rx="14" ry="9.5" fill="${PK}"/>` + `<path d="M13 37l-4 5M19 39l-2 5M29 39l2 5M35 37l4 5" fill="none"/>` + `<path d="M19 20v-6M29 20v-6" fill="none"/>` + c(19, 12, 3, WH) + c(29, 12, 3, WH) + c(19, 12, 1, O, NS) + c(29, 12, 1, O, NS) + `<path d="M18 30c3 3 9 3 12 0" fill="none" stroke-width="2.4"/>`,
  // Dart Trap: a little turret on three legs, darts pointing out.
  'sub:sprinkler': `<path d="M24 30l-12 13M24 30l12 13M24 30v13" fill="none" stroke-width="3.4"/>` + p('M12 30a12 11 0 0 1 24 0z', TL) + r(9, 28, 30, 6, PU, 3) + dart(9, 17, -150) + dart(39, 17, -30) + dart(24, 9, -90) + shine('M17 24c2-3 5-4 8-4'),
  // Dart Storm: a cloud raining darts.
  'special:storm': p('M12 25a7 7 0 0 1 1-14 10 10 0 0 1 19-2 8 8 0 0 1 4 16z', WH) + dart(15, 35, 100) + dart(25, 38, 100) + dart(35, 35, 100) + shine('M15 15c2-3 5-4 8-4'),
  // Foam Wall: a dome.
  'special:bubble': p('M5 38a19 19 0 0 1 38 0z', TL, 'fill-opacity=".85"') + r(3, 36, 42, 6, PU, 3) + `<path d="M24 19v17M14 24l4 12M34 24l-4 12" fill="none" stroke-width="2" stroke-opacity=".45"/>` + shine('M12 30c1-6 5-10 10-11'),
  // Mecha-Frog: a robot frog's head.
  'special:frog': `<path d="M24 12v-7" fill="none"/>` + c(24, 5, 2.5, YL) + c(13, 15, 7, GR) + c(35, 15, 7, GR) + r(5, 15, 38, 26, GR, 12) + c(13, 15, 3.4, WH) + c(35, 15, 3.4, WH) + c(13, 15, 1.4, O, NS) + c(35, 15, 1.4, O, NS) + `<path d="M12 30c7 6 17 6 24 0" fill="none"/>` + c(9, 33, 1.6, YL, 'stroke-width="1.5"') + c(39, 33, 1.6, YL, 'stroke-width="1.5"'),
};

/** Inline SVG for a gear key such as "main:pistol", or '' when there is no drawn icon for it. */
export function gearIcon(key, cls = 'gi') {
  const a = ART[key];
  return a ? `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" stroke="${O}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${a}</svg>` : '';
}
