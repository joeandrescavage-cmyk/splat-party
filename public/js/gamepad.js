// Controller support (Xbox, PlayStation, Switch Pro and most Bluetooth pads, on PC, phone or console).
// - In a match: game3d.js reads the pad every tick through `pad.read()`.
// - In menus: `startMenuNav()` moves a highlight between buttons with the d-pad or left stick;
//   A presses, B goes back.
// Uses the browser's standard button layout:
//   0 A · 1 B · 2 X · 3 Y · 4 LB · 5 RB · 6 LT · 7 RT · 8 View · 9 Menu · 11 R3 · 12-15 d-pad up/down/left/right
// In a match: LT/LB swim · B/X dash · Y/R3 special · RB sub · A jump · RT shoot (see game3d.js readInput).

const DEAD = 0.18;
const dz = v => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

export const pad = {
  active: false,          // true once a controller has been used (drives on-screen prompts)
  prev: [],
  get() { try { return [...(navigator.getGamepads?.() || [])].find(g => g && g.connected && g.buttons.length >= 10) || null; } catch { return null; } },
  /** One reading: sticks (dead zone removed), buttons held, and buttons pressed since the last read. */
  read() {
    const g = this.get();
    if (!g) { this.prev = []; return null; }
    const held = g.buttons.map(b => b.pressed || b.value > 0.5);
    const hit = held.map((h, i) => h && !this.prev[i]);
    this.prev = held;
    const s = { lx: dz(g.axes[0] || 0), ly: dz(g.axes[1] || 0), rx: dz(g.axes[2] || 0), ry: dz(g.axes[3] || 0), held, hit, name: g.id };
    if (!this.active && (held.some(Boolean) || s.lx || s.ly || s.rx || s.ry)) { this.active = true; document.body.classList.add('pad-on'); window.dispatchEvent(new CustomEvent('sp-pad')); }
    return s;
  },
  /** Rumble, where the controller and browser support it. */
  rumble(ms = 120, strong = 0.6, weak = 0.4) {
    try { this.get()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch { /* not supported */ }
  },
};
// Using the mouse or touch again switches the prompts back.
for (const ev of ['mousemove', 'touchstart']) window.addEventListener(ev, () => { if (pad.active) { pad.active = false; document.body.classList.remove('pad-on'); } }, { passive: true });

/**
 * Menu navigation. inMenu() should be true whenever menus (not a match) are showing.
 * D-pad or left stick moves the highlight to the nearest button in that direction,
 * A presses it, B goes back (closes a pop-up, or presses the screen's Back button).
 */
export function startMenuNav({ inMenu, onBack } = {}) {
  let cur = null, repeat = 0, lastDir = null;
  // (offsetParent is no use here: it is null for fixed-position things like the title screen and pop-ups.)
  const shown = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && shown(el) && !el.disabled; };
  const scope = () => {
    for (const sel of ['#title', '#modal:not(.hidden)', '#friends-panel:not(.hidden)', '#queue:not(.hidden)']) { const el = document.querySelector(sel); if (el && shown(el) && !el.classList.contains('out')) return el; }
    return document.querySelector('#app');
  };
  const items = () => [...scope().querySelectorAll('button, a[href], input, select, [role=button]')].filter(visible);
  const focus = el => {
    if (cur) cur.classList.remove('pad-focus');
    cur = el; if (!el) return;
    el.classList.add('pad-focus'); el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') el.focus(); else document.activeElement?.blur?.();
  };
  const move = (dx, dy) => {
    const list = items(); if (!list.length) return;
    if (!cur || !list.includes(cur)) return focus(list.find(e => e.classList.contains('lb-mode') || e.classList.contains('title-play')) || list[0]);
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, ox = x - ax, oy = y - ay;
      const edge = dx > 0 ? r.left - a.right : dx < 0 ? a.left - r.right : dy > 0 ? r.top - a.bottom : a.top - r.bottom;
      const along = Math.max(edge, 0) + (ox * dx + oy * dy) * 0.15; if (ox * dx + oy * dy < 6 || edge < -8) continue;   // must be in the direction pressed
      // Sideways distance counts only if the two don't line up at all (so a wide button below still wins).
      const gapX = Math.max(0, Math.max(r.left, a.left) - Math.min(r.right, a.right)), gapY = Math.max(0, Math.max(r.top, a.top) - Math.min(r.bottom, a.bottom));
      const across = dy ? gapX : gapY;
      const score = along + across * 2.2;                                      // prefer things straight ahead
      if (score < bs) { bs = score; best = el; }
    }
    if (best) focus(best);
  };
  const tick = () => {
    requestAnimationFrame(tick);
    if (!inMenu()) { if (cur) { cur.classList.remove('pad-focus'); cur = null; } return; }
    const s = pad.read(); if (!s) return;
    const dir = s.held[12] || s.ly < -0.5 ? 'u' : s.held[13] || s.ly > 0.5 ? 'd' : s.held[14] || s.lx < -0.5 ? 'l' : s.held[15] || s.lx > 0.5 ? 'r' : null;
    const now = performance.now();
    if (dir && (dir !== lastDir || now > repeat)) {
      repeat = now + (dir === lastDir ? 140 : 380); lastDir = dir;
      move(dir === 'l' ? -1 : dir === 'r' ? 1 : 0, dir === 'u' ? -1 : dir === 'd' ? 1 : 0);
    } else if (!dir) lastDir = null;
    if (s.hit[0] || s.hit[9]) {                                                // A (or Menu on the title screen)
      const list = items();
      if (!cur || !list.includes(cur)) { move(0, 1); if (scope().id === 'title') cur?.click(); }
      else if (cur.tagName === 'SELECT') { cur.selectedIndex = (cur.selectedIndex + 1) % cur.options.length; cur.dispatchEvent(new Event('change', { bubbles: true })); }
      else cur.click();
    }
    if (s.hit[1]) {                                                            // B: back
      const sc = scope(), back = sc.querySelector('.close') || [...document.querySelectorAll('.screen:not(.hidden) .back, #party-leave, #queue-cancel')].find(visible);
      if (back && visible(back)) back.click(); else onBack?.();
    }
  };
  requestAnimationFrame(tick);
}
