// Felt-puppet character art, drawn procedurally on canvas.
// Original "Chameleon-Imp" puppets in a classic hand-puppet style: fuzzy felt
// bodies, wide hinged mouths, ping-pong-ball eyes, felt brows and arm rods.

const TAU = Math.PI * 2;

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt < 0) { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  else { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

// Each puppet gets a stable "personality": fur pattern, brow tilt, eye size, ear shape.
const looks = new Map();
export function lookFor(id) {
  if (looks.has(id)) return looks.get(id);
  const r = rng(id * 7 + 3);
  const fur = Array.from({ length: 28 }, () => 0.85 + r() * 0.3);
  const look = {
    fur,
    brow: (r() - 0.5) * 0.7,
    eyeSize: 0.9 + r() * 0.35,
    eyeGap: 0.8 + r() * 0.3,
    ear: Math.floor(r() * 3),     // 0 droopy, 1 pointy, 2 round
    nose: Math.floor(r() * 3),    // 0 none, 1 ball, 2 long
    hair: r() < 0.5,
    spots: r() < 0.5,
    cross: r() < 0.25,            // slightly cross-eyed
  };
  looks.set(id, look);
  return look;
}

function fuzzyEllipse(ctx, x, y, rx, ry, fill, fur) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  const n = fur.length;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * TAU;
    const f = i % 2 === 0 ? fur[(i / 2) % n] : 1.0;
    const px = x + Math.cos(a) * rx * f, py = y + Math.sin(a) * ry * f;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function pingPongEye(ctx, x, y, r, lookAng, cross, blink) {
  ctx.fillStyle = '#fbfbf3';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 0.8; ctx.stroke();
  // Felt eyelid slice when blinking or squinting.
  if (blink > 0) {
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI + 0.2, -0.2); ctx.fill();
  }
  const pr = r * 0.42;
  const off = r - pr - 0.6;
  const ang = lookAng + cross;
  ctx.fillStyle = '#121212';
  ctx.beginPath(); ctx.arc(x + Math.cos(ang) * off, y + Math.sin(ang) * off * 0.8, pr, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.18, 0, TAU); ctx.fill();
}

/**
 * Imp form: an upright felt hand puppet seen in 3/4 top-down view.
 * o: { color, angle (aim), mouth 0..1, t (seconds), id, scale, flash, gearColor }
 */
export function drawImp(ctx, x, y, o) {
  const L = lookFor(o.id);
  const s = o.scale || 1;
  const c = o.color;
  const face = Math.cos(o.angle) >= 0 ? 1 : -1; // flip to face aim side
  const bob = Math.sin(o.t * 10 + o.id) * (o.moving ? 1.4 : 0.4);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(0, 9, 12, 4.5, 0, 0, TAU); ctx.fill();

  ctx.translate(0, bob - 6);

  // Coiled tail behind the body.
  ctx.strokeStyle = shade(c, -0.25); ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath();
  const tx = -face * 9;
  ctx.moveTo(tx * 0.5, 8);
  ctx.quadraticCurveTo(tx * 1.6, 10, tx * 1.5, 3);
  ctx.arc(tx * 1.5 - face * 2.6, 3, 2.6, face > 0 ? 0 : Math.PI, face > 0 ? Math.PI * 1.7 : -Math.PI * 0.7, face < 0);
  ctx.stroke();

  // Oversized ears.
  ctx.fillStyle = shade(c, -0.12);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 9, -10);
    ctx.rotate(side * (L.ear === 0 ? 1.1 : 0.5) + Math.sin(o.t * 6 + side) * 0.08);
    ctx.beginPath();
    if (L.ear === 2) ctx.ellipse(0, -5, 5, 6.5, 0, 0, TAU);
    else ctx.ellipse(0, -7, 4.2, L.ear === 1 ? 10 : 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = shade(c, 0.35);
    ctx.beginPath();
    if (L.ear === 2) ctx.ellipse(0, -5, 2.6, 3.8, 0, 0, TAU);
    else ctx.ellipse(0, -7, 2, L.ear === 1 ? 7 : 6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = shade(c, -0.12);
    ctx.restore();
  }

  // Fuzzy felt body (one piece head+body, like a hand puppet).
  fuzzyEllipse(ctx, 0, 0, 12.5, 13.5, c, L.fur);
  // Lower-body darker felt + scale spots that shimmer.
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, 12.5, 13.5, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = shade(c, -0.18);
  ctx.fillRect(-14, 5, 28, 12);
  if (L.spots) {
    for (let i = 0; i < 5; i++) {
      const hue = (o.t * 60 + i * 50 + o.id * 30) % 360;
      ctx.fillStyle = `hsla(${hue},80%,70%,.35)`;
      ctx.beginPath(); ctx.arc(-8 + i * 4, 8 + (i % 2) * 2, 1.6, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();

  // Hair tuft.
  if (L.hair) {
    ctx.strokeStyle = shade(c, -0.35); ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * 1.5, -12.5);
      ctx.quadraticCurveTo(i * 3, -18, i * 2.5 + Math.sin(o.t * 5 + i) * 1.5, -19);
      ctx.stroke();
    }
  }

  // The classic wide hinged puppet mouth.
  const mo = Math.max(0, Math.min(1, o.mouth || 0));
  const mw = 9, mh = 1.5 + mo * 6.5;
  ctx.fillStyle = '#4a0d14';
  ctx.beginPath();
  ctx.moveTo(-mw + face * 1, 1);
  ctx.quadraticCurveTo(face * 1, 1 + mh * 2, mw + face * 1, 1);
  ctx.quadraticCurveTo(face * 1, 1 + mo * 1.5, -mw + face * 1, 1);
  ctx.fill();
  if (mo > 0.3) {
    ctx.fillStyle = '#e8546a';
    ctx.beginPath(); ctx.ellipse(face * 1, 1 + mh * 0.95, 4, mh * 0.35, 0, 0, TAU); ctx.fill();
  }
  // Felt lip seam.
  ctx.strokeStyle = shade(c, -0.4); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-mw + face, 1); ctx.quadraticCurveTo(face, 1 + mo * 1.5, mw + face, 1); ctx.stroke();

  // Nose.
  if (L.nose === 1) {
    ctx.fillStyle = shade(c, -0.3);
    ctx.beginPath(); ctx.arc(face * 2, -2.5, 2.6, 0, TAU); ctx.fill();
  } else if (L.nose === 2) {
    ctx.fillStyle = shade(c, -0.2);
    ctx.beginPath(); ctx.ellipse(face * 5, -2, 4.5, 2, face * 0.2, 0, TAU); ctx.fill();
  }

  // Ping-pong eyes sitting on top of the head.
  const er = 4.3 * L.eyeSize;
  const gap = 4.4 * L.eyeGap;
  const blink = (Math.sin(o.t * 0.9 + o.id * 3) > 0.985) ? 1 : 0;
  const lookAng = o.angle;
  pingPongEye(ctx, -gap + face * 1.5, -9, er, lookAng, L.cross ? 0.5 : 0, blink);
  pingPongEye(ctx, gap + face * 1.5, -9, er, lookAng, L.cross ? -0.5 : 0, blink);

  // Felt eyebrows.
  ctx.strokeStyle = shade(c, -0.45); ctx.lineWidth = 2; ctx.lineCap = 'round';
  const angry = o.mouth > 0.5 ? 0.35 : 0;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const bx = side * gap + face * 1.5;
    const tilt = (L.brow + angry) * side;
    ctx.moveTo(bx - 3.2, -9 - er - 1.5 - tilt * 2);
    ctx.lineTo(bx + 3.2, -9 - er - 1.5 + tilt * 2);
    ctx.stroke();
  }

  // Arm rod + hand holding the gear toward the aim direction.
  const ax = Math.cos(o.angle), ay = Math.sin(o.angle);
  const hx = ax * 15, hy = ay * 9 + 4;
  ctx.strokeStyle = shade(c, -0.1); ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(ax * 6, 4); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,20,20,.55)'; ctx.lineWidth = 0.8; // the puppeteer's rod
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 2, hy + 14); ctx.stroke();
  drawGear(ctx, hx, hy, o.angle, o.gear, o.gearColor || c);

  if (o.flash) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,255,255,${o.flash})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 14, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawGear(ctx, x, y, ang, gear, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = '#3b3b46';
  if (gear === 'roller') {
    ctx.fillRect(0, -1, 9, 2);
    ctx.fillStyle = color; ctx.fillRect(8, -6, 4, 12);
  } else if (gear === 'bucket') {
    ctx.fillStyle = '#c9c9d4'; ctx.beginPath();
    ctx.moveTo(1, -4); ctx.lineTo(9, -5); ctx.lineTo(8, 5); ctx.lineTo(2, 4); ctx.fill();
    ctx.fillStyle = color; ctx.fillRect(7, -4, 2, 8);
  } else if (gear === 'geyser') {
    ctx.fillRect(0, -2.5, 12, 5);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(3, 0, 3.6, 0, TAU); ctx.fill();
  } else {
    ctx.fillRect(0, -1.5, 9, 3);
    ctx.fillStyle = color; ctx.fillRect(0, -3, 4, 6);
  }
  ctx.restore();
}

/** Slime-Newt form: a floppy felt axolotl-gecko lying flat. */
export function drawNewt(ctx, x, y, o) {
  const L = lookFor(o.id);
  const c = o.color;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.rotate(o.angle);
  const wig = Math.sin(o.t * 18 + o.id) * (o.moving ? 0.35 : 0.08);
  // Tail.
  ctx.fillStyle = shade(c, -0.15);
  ctx.beginPath();
  ctx.moveTo(-6, -3.5);
  ctx.quadraticCurveTo(-16, -4 + wig * 10, -21, wig * 14);
  ctx.quadraticCurveTo(-16, 4 + wig * 10, -6, 3.5);
  ctx.fill();
  // Feet.
  ctx.fillStyle = shade(c, -0.25);
  for (const [fx, fy] of [[4, -7], [4, 7], [-5, -6], [-5, 6]]) {
    ctx.beginPath(); ctx.arc(fx + wig * 2 * Math.sign(fy), fy, 2.1, 0, TAU); ctx.fill();
  }
  // Body.
  fuzzyEllipse(ctx, 0, 0, 11, 6.5, c, L.fur);
  // Glow belly stripe.
  ctx.fillStyle = shade(c, 0.45);
  ctx.beginPath(); ctx.ellipse(1, 0, 6, 2, 0, 0, TAU); ctx.fill();
  // Feathery gills, the axolotl frills.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = shade(c, 0.25 + k * 0.1);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(6, side * 4);
      const a = side * (0.7 + k * 0.45) + Math.sin(o.t * 8 + k) * 0.15;
      ctx.lineTo(6 - Math.cos(a) * 7 + 2, side * 4 + Math.sin(Math.abs(a)) * 6 * side);
      ctx.stroke();
    }
  }
  // Big smile.
  ctx.strokeStyle = '#4a0d14'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(8, 0, 3.5, -1.2, 1.2); ctx.stroke();
  // Ping-pong eyes on top.
  pingPongEye(ctx, 6, -3.2, 2.6 * L.eyeSize, 0, 0, 0);
  pingPongEye(ctx, 6, 3.2, 2.6 * L.eyeSize, 0, 0, 0);
  ctx.restore();
}

/** Submerged newt as seen by allies: just eyes poking out and a ripple. */
export function drawSubmerged(ctx, x, y, o) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = shade(o.color, 0.5);
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.2;
  const r = 7 + ((o.t * 12 + o.id) % 6);
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.6, 0, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.9;
  pingPongEye(ctx, -2.6, -1, 2.2, o.angle, 0, 0);
  pingPongEye(ctx, 2.6, -1, 2.2, o.angle, 0, 0);
  ctx.restore();
}

/** Rideable Mecha-Frog: a felt frog with brass bolts and goggle eyes. */
export function drawFrog(ctx, x, y, o) {
  const c = o.color;
  const hop = Math.abs(Math.sin(o.t * 7)) * 4;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(0, 12, 20, 7, 0, 0, TAU); ctx.fill();
  ctx.translate(0, -hop);
  // Legs.
  ctx.fillStyle = '#4f7d3a';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * 15, 7, 8, 5, s * 0.4, 0, TAU); ctx.fill();
  }
  // Body.
  fuzzyEllipse(ctx, 0, 0, 19, 14, '#6aa84f', lookFor(999).fur);
  ctx.fillStyle = c;
  ctx.fillRect(-14, -2, 28, 4);
  // Bolts.
  ctx.fillStyle = '#d8b04a';
  for (const bx of [-12, -4, 4, 12]) { ctx.beginPath(); ctx.arc(bx, 0, 1.4, 0, TAU); ctx.fill(); }
  // Mouth.
  ctx.strokeStyle = '#2b3d1f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 2, 12, 0.3, Math.PI - 0.3); ctx.stroke();
  // Goggle eyes.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#d8b04a';
    ctx.beginPath(); ctx.arc(s * 9, -12, 7, 0, TAU); ctx.fill();
    pingPongEye(ctx, s * 9, -12, 5.2, o.angle, 0, 0);
  }
  ctx.restore();
}

/** One of the two Owl Judges, wearing a felt judge's wig. */
export function drawOwl(ctx, x, y, o) {
  const flap = Math.sin(o.t * 14) * 0.6;
  const s = o.scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * (o.flip ? -1 : 1), s);
  // Wings.
  ctx.fillStyle = '#7a5532';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.4 + flap));
    ctx.beginPath(); ctx.ellipse(side * 26, 4, 22, 9, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // Body.
  fuzzyEllipse(ctx, 0, 0, 24, 28, '#9b6b3f', lookFor(o.seed || 77).fur);
  ctx.fillStyle = '#e9d3a8';
  ctx.beginPath(); ctx.ellipse(0, 10, 15, 15, 0, 0, TAU); ctx.fill();
  // Judge's wig curls.
  ctx.fillStyle = '#f2f0ea';
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(i * 8, -24, 6, 0, TAU); ctx.fill(); }
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    ctx.beginPath(); ctx.arc(side * 22, -16 + k * 8, 5, 0, TAU); ctx.fill();
  }
  // Eyes.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#e0a526';
    ctx.beginPath(); ctx.arc(side * 9, -8, 9.5, 0, TAU); ctx.fill();
    pingPongEye(ctx, side * 9, -8, 7.5, o.look ?? Math.PI / 2, 0, 0);
  }
  // Beak.
  ctx.fillStyle = '#f0b43a';
  ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(3, -2); ctx.lineTo(0, 5); ctx.fill();
  // Monocle on one judge.
  if (o.monocle) {
    ctx.strokeStyle = '#d8b04a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(9, -8, 10.5, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19, -6); ctx.quadraticCurveTo(24, 10, 18, 20); ctx.stroke();
  }
  ctx.restore();
}
