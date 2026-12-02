// Summer look for the menu podiums: a pool float seen from above (beach-ball wedges
// around a white hub, a little water ripple at the rim) and a few splash puddles.
export const SUN = '#ffd23f', CORAL = '#ff6f61', POOL = '#38c6ff', AQUA = '#7fe3ff';

/** Paint a square canvas context as the top of a beach-ball pool float. */
export function drawBeachPad(g, S = 512) {
  const c = S / 2;
  g.fillStyle = '#0f6fa8'; g.fillRect(0, 0, S, S);
  const wedges = [CORAL, '#ffffff', SUN, '#ffffff', POOL, '#ffffff', '#7bdc3c', '#ffffff'];
  for (let i = 0; i < wedges.length; i++) {
    g.fillStyle = wedges[i]; g.beginPath(); g.moveTo(c, c);
    g.arc(c, c, S * 0.5, (i / wedges.length) * Math.PI * 2, ((i + 1) / wedges.length) * Math.PI * 2); g.closePath(); g.fill();
  }
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(c, c, S * 0.12, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = S * 0.01; g.beginPath(); g.arc(c, c, S * 0.12, 0, 7); g.stroke();
  // A few water splashes on top.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = 'rgba(127,227,255,.55)';
  for (let i = 0; i < 7; i++) {
    const a = rnd() * 7, d = S * (0.18 + rnd() * 0.24), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, r = S * (0.03 + rnd() * 0.05);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    for (let k = 0; k < 4; k++) { const b = rnd() * 7; g.beginPath(); g.arc(x + Math.cos(b) * r * 1.4, y + Math.sin(b) * r * 1.4, r * 0.3, 0, 7); g.fill(); }
  }
  // Glossy highlight.
  const hl = g.createRadialGradient(c * 0.7, c * 0.6, 0, c * 0.7, c * 0.6, S * 0.45);
  hl.addColorStop(0, 'rgba(255,255,255,.35)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.fillRect(0, 0, S, S);
}
