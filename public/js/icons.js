// Gear icons: every blaster, gadget and special drawn as a chunky toy in one style (thick dark
// outline, flat neon colours, one highlight) so the Locker, the Shop and the HUD match.
const O = '#1b1036', OR = '#ff8a3d', TL = '#19e3d1', PK = '#ff2e88', YL = '#ffd23f', PU = '#7b4dff', WH = '#fff6e8', GR = '#5fe36a', AG = '#5f8a3c';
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
  // Dart Frag: a toy grenade with a lever and pull ring.
  'sub:balloon': `<ellipse cx="23" cy="30" rx="12.5" ry="14" fill="${AG}"/>` + `<path d="M11.5 26h23M11 33h24M17 17.5v25M29 17.5v25" fill="none" stroke-width="1.8" stroke-opacity=".5"/>` + r(17, 9, 12, 8, '#c9cfe6', 2.5) + p('M27 10l9 3-1 12-3-1 1-8-6-2z', '#c9cfe6') + c(11, 12, 4, 'none', `stroke="${YL}" stroke-width="2.6"`) + r(11, 28, 24, 4, PK, 1.5) + shine('M14 23c1-3 3-5 6-6'),
  // RC Buggy: a radio-control car carrying a dart charge.
  'sub:beetle': `<path d="M35 20V7" fill="none"/>` + p('M35 7l7 2.5-7 2.5z', PK) + r(6, 20, 36, 12, AG, 4) + p('M12 20l4-7h12l5 7z', TL) + r(22, 14, 12, 6, YL, 2) + c(13, 34, 6.5, '#2a2440') + c(35, 34, 6.5, '#2a2440') + c(13, 34, 2.2, '#c9cfe6', NS) + c(35, 34, 2.2, '#c9cfe6', NS) + shine('M10 24h14'),
  // Trip Mine: a flat disc with a warning light and feelers.
  'sub:sprinkler': `<path d="M12 28L5 17M36 28l7-11" fill="none" stroke-width="2.6"/>` + c(5, 16, 2, YL) + c(43, 16, 2, YL) + `<ellipse cx="24" cy="34" rx="19" ry="8" fill="${AG}"/>` + `<ellipse cx="24" cy="30" rx="14" ry="6" fill="#7fa04f"/>` + p('M17 29a7 7 0 0 1 14 0z', PK) + shine('M20 26c1-2 3-3 5-3') + dart(24, 12, -90, 0.9),
  // Air Raid: a toy bomber dropping darts.
  'special:storm': p('M4 17c8-5 30-5 39 1 2 2 0 5-4 5H10c-4 0-8-3-6-6z', AG) + p('M18 20l-9 9h9l8-9z', '#7fa04f') + p('M6 17l-2-9h6l5 8z', '#7fa04f') + p('M30 13a5 5 0 0 1 9 2z', TL) + c(45, 19, 1.6, YL) + `<path d="M45 12v14" fill="none" stroke-width="2"/>` + r(21, 14.5, 6, 3, PK, 1, NS) + dart(15, 38, 100) + dart(26, 40, 100) + dart(37, 37, 100),
  // Bunker Dome: a pop-up bunker.
  'special:bubble': p('M5 38a19 19 0 0 1 38 0z', AG) + r(3, 36, 42, 6, '#7fa04f', 3) + r(15, 26, 18, 5, '#2a2440', 2) + `<path d="M14 21l4 5M34 21l-4 5M24 19v7" fill="none" stroke-width="2" stroke-opacity=".45"/>` + r(21, 14, 6, 4, PK, 1.5) + shine('M11 30c1-6 5-10 10-11'),
  // Stomper Mech: a chunky walker with a glass cockpit and dart pods.
  'special:frog': `<path d="M24 11V5" fill="none"/>` + c(24, 4.5, 2.2, YL) + r(3, 15, 9, 12, '#7fa04f', 3) + r(36, 15, 9, 12, '#7fa04f', 3) + c(7.5, 21, 2, TL) + c(40.5, 21, 2, TL) + r(10, 11, 28, 20, AG, 7) + p('M15 22a9 8 0 0 1 18 0z', TL) + r(14, 24, 20, 3.5, PK, 1.5) + r(12, 31, 8, 9, '#7fa04f', 2.5) + r(28, 31, 8, 9, '#7fa04f', 2.5) + r(9, 39, 13, 5.5, '#2a2440', 2.5) + r(26, 39, 13, 5.5, '#2a2440', 2.5) + shine('M18 18c2-2 5-3 8-3'),
};

/** Inline SVG for a gear key such as "main:pistol", or '' when there is no drawn icon for it. */
export function gearIcon(key, cls = 'gi') {
  const a = ART[key];
  return a ? `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" stroke="${O}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${a}</svg>` : '';
}
