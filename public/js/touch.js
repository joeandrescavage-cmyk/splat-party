// Twin-stick touch controls: left thumb moves, right thumb aims & fires.
// Buttons: SWIM (hold), SUB, SPECIAL. Appears automatically on first touch.
export class TouchControls {
  constructor(parent, { onPress } = {}) {
    this.onPress = onPress;
    this.el = document.createElement('div');
    this.el.className = 'touch hidden';
    this.el.innerHTML = `
      <div class="stick left"><div class="knob"></div></div>
      <div class="stick right"><div class="knob"></div></div>
      <button class="tbtn swim" aria-label="Swim">🫧<small>SWIM</small></button>
      <button class="tbtn sub" aria-label="Sub">💣<small>SUB</small></button>
      <button class="tbtn spc" aria-label="Special">✨<small>SPECIAL</small></button>
      <button class="tbtn dsh" aria-label="Dash">💨<small>DASH</small></button>`;
    parent.appendChild(this.el);
    this.sticks = { left: null, right: null };
    this.btn = { swim: false, sub: false, special: false, dash: false };
    this.active = false;

    const zoneOf = x => (x < window.innerWidth / 2 ? 'left' : 'right');
    const start = e => {
      if (e.target.closest('.tbtn')) return;
      this.show();
      for (const t of e.changedTouches) {
        const z = zoneOf(t.clientX);
        if (this.sticks[z]) continue;
        this.sticks[z] = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
        const el = this.el.querySelector(`.stick.${z}`);
        el.style.left = `${t.clientX}px`; el.style.top = `${t.clientY}px`; el.classList.add('on');
      }
      e.preventDefault();
    };
    const move = e => {
      for (const t of e.changedTouches) for (const z of ['left', 'right']) {
        const s = this.sticks[z];
        if (!s || s.id !== t.identifier) continue;
        const R = 60;
        let dx = t.clientX - s.ox, dy = t.clientY - s.oy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        s.x = dx / R; s.y = dy / R;
        this.el.querySelector(`.stick.${z} .knob`).style.transform = `translate(${dx}px, ${dy}px)`;
      }
      e.preventDefault();
    };
    const end = e => {
      for (const t of e.changedTouches) for (const z of ['left', 'right']) {
        const s = this.sticks[z];
        if (!s || s.id !== t.identifier) continue;
        this.sticks[z] = null;
        const el = this.el.querySelector(`.stick.${z}`);
        el.classList.remove('on'); el.querySelector('.knob').style.transform = '';
      }
    };
    const surface = parent.parentElement || document.body;
    surface.addEventListener('touchstart', start, { passive: false });
    surface.addEventListener('touchmove', move, { passive: false });
    surface.addEventListener('touchend', end);
    surface.addEventListener('touchcancel', end);
    const bind = (cls, key, hold) => {
      const b = this.el.querySelector(`.tbtn.${cls}`);
      b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); this.show(); this.btn[key] = true; this.onPress?.(); b.classList.add('down'); }, { passive: false });
      b.addEventListener('touchend', e => { e.preventDefault(); if (hold) this.btn[key] = false; b.classList.remove('down'); });
    };
    bind('swim', 'swim', true); bind('sub', 'sub', false); bind("spc", "special", false); bind('dsh', 'dash', true);
    this.cleanup = () => {
      surface.removeEventListener('touchstart', start); surface.removeEventListener('touchmove', move);
      surface.removeEventListener('touchend', end); surface.removeEventListener('touchcancel', end);
    };
  }
  show() { if (!this.active) { this.active = true; this.el.classList.remove('hidden'); } }
  /** Read without consuming the one-shot button presses. */
  peek() {
    const r = this.sticks.right;
    return { active: this.active, aim: r ? { x: r.x, y: r.y, mag: Math.hypot(r.x, r.y) } : null };
  }
  state() {
    const l = this.sticks.left, r = this.sticks.right;
    const out = {
      active: this.active,
      move: l ? { x: l.x, y: l.y } : null,
      aim: r ? { x: r.x, y: r.y, mag: Math.hypot(r.x, r.y) } : null,
      swim: this.btn.swim, dash: this.btn.dash, sub: this.btn.sub, special: this.btn.special,
    };
    this.btn.sub = false; this.btn.special = false; // one-shot presses
    return out;
  }
  destroy() { this.cleanup(); this.el.remove(); }
}
