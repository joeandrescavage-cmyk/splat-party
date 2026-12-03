// Neon look for the menu podiums: a dark turntable disc seen from above, with glowing
// pink and teal rings, a toy-box yellow label in the middle and a grid etched across it.
export const SUN = '#ffd23f', CORAL = '#ff2e88', POOL = '#19e3d1', AQUA = '#ff2e88';

/** Paint a square canvas context as the top of a neon turntable podium. */
export function drawBeachPad(g, S = 512) {
  const c = S / 2;
  const bg = g.createRadialGradient(c, c, 0, c, c, S * 0.5);
  bg.addColorStop(0, '#3a1866'); bg.addColorStop(1, '#1a0833');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  // Etched grid.
  g.strokeStyle = 'rgba(25,227,209,.18)'; g.lineWidth = S * 0.004;
  for (let x = 0; x <= S; x += S / 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(S, x); g.stroke(); }
  // Glowing rings.
  g.shadowBlur = S * 0.03;
  [[0.47, '#ff2e88', 0.022], [0.38, '#19e3d1', 0.012], [0.3, '#ff8a3d', 0.01], [0.22, '#19e3d1', 0.008]].forEach(([r, col, w]) => {
    g.shadowColor = g.strokeStyle = col; g.lineWidth = S * w; g.beginPath(); g.arc(c, c, S * r, 0, 7); g.stroke();
  });
  g.shadowBlur = 0;
  // Centre label.
  const lab = g.createLinearGradient(0, c - S * 0.12, 0, c + S * 0.12);
  lab.addColorStop(0, '#ffe66d'); lab.addColorStop(1, '#ff8a3d');
  g.fillStyle = lab; g.beginPath(); g.arc(c, c, S * 0.12, 0, 7); g.fill();
  g.fillStyle = '#1a0833'; g.beginPath(); g.arc(c, c, S * 0.018, 0, 7); g.fill();
}
