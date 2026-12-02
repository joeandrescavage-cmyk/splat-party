// Reward reveal: a full-screen "you got it!" moment for Shop purchases and Splat Pass
// tiers. Spinning rays in the rarity color, the card pops and flips in, confetti
// bursts, then tap (or wait) to continue. Several rewards queue up one after another.
const queue = [];
let open = false;

export const revealOpen = () => open;

/**
 * reward: { icon, name, rarity: { name, color }, kicker, sub, cash }
 * Returns a promise that resolves when this reward is dismissed.
 */
export function revealReward(reward, { sound } = {}) {
  return new Promise(res => { queue.push({ reward, sound, res }); if (!open) next(); });
}

function next() {
  const job = queue.shift();
  if (!job) { open = false; return; }
  open = true;
  const { reward: r, sound, res } = job;
  const color = r.rarity?.color || '#c8ff1a';
  const el = document.createElement('div');
  el.className = 'reveal';
  el.style.setProperty('--rv', color);
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `${r.kicker || 'Unlocked'}: ${r.name}`);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  el.innerHTML = `<div class="rv-rays"></div><div class="rv-glow"></div>
    <div class="rv-card">
      <div class="rv-kicker">${esc(r.kicker || 'Unlocked!')}</div>
      <div class="rv-icon">${r.icon || '🎁'}</div>
      ${r.rarity ? `<div class="rv-rar">${esc(r.rarity.name)}</div>` : ''}
      <div class="rv-name">${esc(r.name)}</div>
      ${r.sub ? `<div class="rv-sub">${esc(r.sub)}</div>` : ''}
    </div>
    <div class="rv-tap">Tap to continue</div>
    <div class="rv-confetti"></div>`;
  document.body.appendChild(el);
  // Confetti: DOM bits flung outward from the card.
  const cf = el.querySelector('.rv-confetti');
  const palette = [color, '#ffffff', '#ff2e88', '#c8ff1a', '#2fd4ff'];
  for (let i = 0; i < 46; i++) {
    const b = document.createElement('i');
    const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 320;
    b.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    b.style.setProperty('--dy', `${Math.sin(a) * d * 0.8 - 80}px`);
    b.style.setProperty('--rot', `${Math.random() * 900 - 450}deg`);
    b.style.background = palette[i % palette.length];
    b.style.animationDelay = `${0.32 + Math.random() * 0.12}s`;
    if (i % 3 === 0) b.style.borderRadius = '50%';
    cf.appendChild(b);
  }
  try { sound?.(); } catch { /* audio is optional */ }
  try { navigator.vibrate?.([12, 40, 20]); } catch { /* ignore */ }
  let done = false;
  const close = () => {
    if (done) return; done = true;
    el.classList.add('out');
    document.removeEventListener('keydown', key, true);
    setTimeout(() => { el.remove(); res(); next(); }, 260);
  };
  const key = e => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); close(); } };
  // Ignore taps in the first moment so a double-click on "Buy" doesn't skip the reveal.
  setTimeout(() => { el.addEventListener('pointerup', close); document.addEventListener('keydown', key, true); }, 550);
  setTimeout(close, 6500);
}
