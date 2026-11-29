// The Janitor Judges: Gus and Dot mop their way in when time's up, then hold up
// gallon jugs showing how much paint each team spilled. Drawn on a 2D canvas
// over the arena view. drawJanitor() draws one janitor with feet at (x, y).

const JAN = [
  { name: 'Gus', suit: '#3f6fd8', suitDk: '#2b4fa3', hat: '#e2453c', skin: '#f0c39a', hair: '#9aa0a8', tall: 1.08, stache: true },
  { name: 'Dot', suit: '#3da86b', suitDk: '#2a7a4c', hat: '#ffd23f', skin: '#8d5a3b', hair: '#2a1a12', tall: 0.94, glasses: true, pony: true },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/**
 * o: { t, scale, flip, walking (0..1), mopSwish, sign: { color, value, label } }
 */
export function drawJanitor(ctx, x, y, who, o) {
  const J = JAN[who], s = (o.scale || 1) * J.tall, t = o.t;
  const walk = o.walking ?? 1, step = Math.sin(t * 9) * walk;
  ctx.save();
  ctx.translate(x, y - Math.abs(step) * 4 * s);
  ctx.scale(s * (o.flip ? -1 : 1), s);
  ctx.lineJoin = ctx.lineCap = 'round';
  const ink = '#1b1033';
  ctx.strokeStyle = ink; ctx.lineWidth = 3.5;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(0, 2 + Math.abs(step) * 4, 34, 7, 0, 0, Math.PI * 2); ctx.fill();

  // Mop (behind the body when held up front): handle + swishing mop head.
  const sign = o.sign;
  const swish = sign ? 0 : Math.sin(t * 6) * 0.35;
  ctx.save();
  ctx.translate(-22, -70);
  ctx.rotate(-0.55 + swish);
  ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, 78); ctx.stroke();
  ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
  ctx.fillStyle = '#d9d4c7';
  for (let i = -5; i <= 5; i++) {                         // mop strings
    ctx.beginPath();
    ctx.moveTo(i * 2.5, 76);
    ctx.quadraticCurveTo(i * 4 + Math.sin(t * 8 + i) * 3, 92, i * 5.5 + Math.sin(t * 7 + i) * 4, 104);
    ctx.lineWidth = 5; ctx.strokeStyle = i % 2 ? '#cfc8b8' : '#e8e3d6'; ctx.stroke();
  }
  ctx.fillStyle = '#9aa0aa'; ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
  roundRect(ctx, -10, 70, 20, 9, 3); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Legs + boots.
  ctx.lineWidth = 3.5;
  for (const [lx, ph] of [[-11, 1], [11, -1]]) {
    const sw = step * ph * 9;
    ctx.fillStyle = J.suitDk;
    roundRect(ctx, lx - 8 + sw * 0.4, -46, 16, 40, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a2a22';
    roundRect(ctx, lx - 10 + sw * 0.6, -9, 24, 11, 5); ctx.fill(); ctx.stroke();
  }

  // Body: coveralls with bib, straps, pocket and name patch.
  ctx.fillStyle = J.suit;
  roundRect(ctx, -26, -112, 52, 72, 18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = J.suitDk;
  roundRect(ctx, -15, -100, 30, 26, 6); ctx.fill(); ctx.stroke();            // bib
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -12, -96, 24, 10, 3); ctx.fill();
  ctx.fillStyle = ink; ctx.font = 'bold 8px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.save(); if (o.flip) ctx.scale(-1, 1); ctx.fillText(J.name.toUpperCase(), 0, -88.5); ctx.restore();
  ctx.fillStyle = '#ffd23f';
  for (const bx of [-13, 13]) { ctx.beginPath(); ctx.arc(bx, -100, 3, 0, Math.PI * 2); ctx.fill(); }      // strap buttons
  ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-26, -62); ctx.lineTo(26, -62); ctx.stroke();  // hi-vis stripe
  ctx.strokeStyle = ink; ctx.lineWidth = 3.5;

  // Arms: holding the mop, or holding up the gallon jug.
  ctx.fillStyle = J.suit;
  const armBack = sign ? [-30, -150] : [-34, -70];
  const armFront = sign ? [26, -150] : [-12, -64];
  for (const [ax, ay] of [armBack, armFront]) {
    ctx.beginPath(); ctx.moveTo(ax > 0 ? 18 : -18, -104); ctx.lineTo(ax, ay);
    ctx.lineWidth = 14; ctx.strokeStyle = ink; ctx.stroke();
    ctx.lineWidth = 9; ctx.strokeStyle = J.suit; ctx.stroke();
    ctx.lineWidth = 3.5; ctx.strokeStyle = ink;
    ctx.fillStyle = J.skin; ctx.beginPath(); ctx.arc(ax, ay, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Head.
  ctx.fillStyle = J.skin;
  ctx.beginPath(); ctx.ellipse(0, -132, 22, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-22, -130, 5, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();      // ear
  if (J.pony) { ctx.fillStyle = J.hair; ctx.beginPath(); ctx.ellipse(-24, -128, 8, 14, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // Face (looks toward the arena).
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.ellipse(8, -136, 2.8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(18, -136, 2.8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  if (J.glasses) {
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(8, -136, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(19, -136, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3.5;
  }
  ctx.fillStyle = J.skin; ctx.beginPath(); ctx.ellipse(16, -128, 5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();   // nose
  if (J.stache) {
    ctx.fillStyle = J.hair;
    ctx.beginPath(); ctx.ellipse(10, -121, 9, 4.5, -0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(22, -121, 7, 4, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(14, -122, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();                     // smile
  }
  // Cap (Gus) or bandana (Dot).
  ctx.fillStyle = J.hat;
  if (J.stache) {
    ctx.beginPath(); ctx.ellipse(0, -148, 22, 13, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    roundRect(ctx, 4, -151, 28, 6, 3); ctx.fill(); ctx.stroke();                                                    // brim
  } else {
    ctx.beginPath(); ctx.ellipse(0, -146, 23, 14, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-20, -142); ctx.lineTo(-32, -134); ctx.lineTo(-24, -146); ctx.fill(); ctx.stroke();   // knot
  }

  // Gallon jug sign held overhead.
  if (sign) {
    ctx.save();
    if (o.flip) ctx.scale(-1, 1);
    ctx.translate(0, -186);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
    roundRect(ctx, -46, -40, 92, 70, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(26, -40, 12, Math.PI, 0); ctx.stroke();                // jug handle
    ctx.fillStyle = sign.color;
    roundRect(ctx, -40, -4, 80, 28, 8); ctx.fill();                                // paint level
    ctx.fillStyle = ink; ctx.textAlign = 'center';
    ctx.font = '800 26px "Bungee", "Rubik", system-ui, sans-serif';
    ctx.fillText(String(sign.value), 0, -10);
    ctx.font = '800 13px "Bungee", "Rubik", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('GALLONS', 0, 15);
    ctx.restore();
  }
  ctx.restore();
}

/** Both janitors for a judging moment t (seconds), on a canvas W x H. */
export function drawJudges(ctx, W, H, t, { colors, gallons }) {
  const scale = Math.min(1.9, Math.max(0.9, Math.min(W, H * 1.6) / 560));
  const walkT = 2.2;                                   // seconds spent mopping in
  for (let i = 0; i < 2; i++) {
    const fromLeft = i === 0;
    const target = W * (fromLeft ? 0.3 : 0.7);
    const start = fromLeft ? -120 : W + 120;
    const k = Math.min(1, t / walkT), ease = 1 - Math.pow(1 - k, 2);
    const x = start + (target - start) * ease;
    const y = H * 0.78;
    let sign = null;
    if (t > walkT + 0.2 && gallons) {
      const c = Math.min(1, (t - walkT - 0.2) / 1.6);
      sign = { color: colors[i], value: Math.round(gallons[i] * (1 - Math.pow(1 - c, 3))) };
    }
    drawJanitor(ctx, x, y, i, { t, scale, flip: !fromLeft, walking: k < 1 ? 1 : 0, sign });
  }
}
