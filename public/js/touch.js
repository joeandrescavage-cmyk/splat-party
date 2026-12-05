// Mobile controls in the standard mobile-shooter layout:
//   Left thumb:  floating movement joystick (appears where you touch).
//   Right thumb: swipe anywhere to turn your aim.
//   FIRE:        big button bottom-right (hold to shoot; drag while holding to
//                keep aiming) plus a small FIRE on the left.
//   Around FIRE: JUMP, RUSH (Sugar Rush), SPRINT, SUB (grenade spot),
//                SPECIAL on top (glows when charged).
// Appears automatically on the first touch.
// Swipe aim scales with the screen: a full-width swipe turns about 180 degrees on any phone or
// tablet (a fixed radians-per-pixel was twice as twitchy on a big tablet as on a small phone).
// Round 16 (a 9-year-old on a phone couldn't turn fast enough to see everyone): a swipe across
// the screen is now most of a full turn, a quick flick turns further than a slow drag (so small
// careful moves still aim finely), and Settings has a look-speed slider.
export const loadTouchSens = () => { try { const v = Number(localStorage.getItem('sp_touchsens')); return v >= 0.4 && v <= 2.5 ? v : 1; } catch { return 1; } };
const aimSens = () => 1.6 * Math.PI / Math.max(320, window.innerWidth || 800);
const DEAD_ZONE = 6;      // px a new aiming touch must travel before it turns you (a tap on FIRE never nudges aim)
// Aim assist strength for touch, by the Settings choice (Off / Low / Medium).
export const ASSIST = { off: 0, low: 0.22, medium: 0.4 };
export function loadAssist() {
  // Touch screens start on Medium (thumbs need the help); controllers start on Low.
  const def = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'medium' : 'low';
  try { let v = localStorage.getItem('sp_assist'); try { v = JSON.parse(v); } catch {} return Object.hasOwn(ASSIST, v) ? v : def; } catch { return def; }
}

// Joystick setup (Settings): size 0.7-1.5, floating (appears under your thumb) or
// fixed at a spot you drag into place (x, y as fractions of the screen).
export const STICK_DEFAULT = { size: 1, mode: 'float', x: 0.16, y: 0.74 };
export function loadStick() {
  try { return { ...STICK_DEFAULT, ...JSON.parse(localStorage.getItem('sp_stick') || '{}') }; } catch { return { ...STICK_DEFAULT }; }
}
export function saveStick(c) { try { localStorage.setItem('sp_stick', JSON.stringify(c)); } catch { /* private mode */ } }

export class TouchControls {
  constructor(parent, { onPress } = {}) {
    this.onPress = onPress;
    this.el = document.createElement('div');
    this.el.className = 'touch hidden';
    this.el.innerHTML = `
      <div class="stick-ghost"></div>
      <div class="stick"><div class="knob"></div></div>
      <button class="tbtn fire" aria-label="Fire"><span>🔫</span><small>FIRE</small></button>
      <button class="tbtn fire2" aria-label="Fire"><span>🔫</span></button>
      <button class="tbtn jmp" aria-label="Jump"><span>⤴️</span><small>JUMP</small></button>
      <button class="tbtn dsh" aria-label="Sugar Rush"><span>🍭</span><small>RUSH</small></button>
      <button class="tbtn swim" aria-label="Sprint"><span>🏃</span><small>SPRINT</small></button>
      <button class="tbtn sub" aria-label="Sub"><span>💣</span><small>SUB</small></button>
      <button class="tbtn spc" aria-label="Special"><span>✨</span><small>SPECIAL</small></button>`;
    parent.appendChild(this.el);
    this.active = false;
    this.move = null;            // { id, ox, oy, x, y }
    this.look = null;            // { id, lx, ly } swipe-to-aim finger
    this.fireTouch = null;       // finger holding a FIRE button (can drag to aim)
    this.aimDelta = 0;           // accumulated aim turn since last read
    this.rangeDelta = 0;         // accumulated vertical drag (up = shoot farther)
    this.lastLook = 0;           // time of last aim swipe
    // Add soft aim-assist weight & pitch bias helper on TouchControls
    this.aimAssist = ASSIST[loadAssist()];   // gentle pull when dragging near a target in client space (Settings: Off / Low / Medium)
    this.pitchBias = 0.7;        // pitch follows at this share of the yaw pull
    this.btn = { swim: false, dash: false, jump: false, sub: false, special: false };
    const stickEl = this.el.querySelector('.stick');
    const ghostEl = this.el.querySelector('.stick-ghost');
    this.applyStick = (cfg = loadStick()) => {
      this.stick = cfg;
      this.el.style.setProperty('--stick-scale', cfg.size);
      this.el.classList.toggle('stick-fixed', cfg.mode === 'fixed');
      if (cfg.mode === 'fixed') {
        ghostEl.style.left = `${cfg.x * 100}%`; ghostEl.style.top = `${cfg.y * 100}%`;
        stickEl.style.left = `${cfg.x * 100}%`; stickEl.style.top = `${cfg.y * 100}%`;
      } else { ghostEl.style.left = ''; ghostEl.style.top = ''; }
    };
    this.applyStick();
    const fixedAt = () => ({ x: this.stick.x * window.innerWidth, y: this.stick.y * window.innerHeight });

    const start = e => {
      this.show();
      for (const t of e.changedTouches) {
        const target = document.elementFromPoint(t.clientX, t.clientY);
        if (target?.closest('.tbtn')) continue;   // buttons handle themselves
        // A fixed stick only claims touches near it; the rest of the left side stays a look zone.
        const nearFixed = this.stick.mode !== 'fixed' || (() => { const f = fixedAt(); return Math.hypot(t.clientX - f.x, t.clientY - f.y) < 62 * (this.stick.size || 1) * 2.2; })();
        if (t.clientX < window.innerWidth * 0.42 && nearFixed && !this.move) {
          if (this.stick.mode === 'fixed') {
            const f = fixedAt();
            this.move = { id: t.identifier, ox: f.x, oy: f.y, x: 0, y: 0, fixed: true };
            stickEl.style.left = `${f.x}px`; stickEl.style.top = `${f.y}px`;
          } else {
            this.move = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
            stickEl.style.left = `${t.clientX}px`; stickEl.style.top = `${t.clientY}px`;
          }
          stickEl.classList.add('on');
          moveH({ changedTouches: [t] });
        } else if (!this.look) {
          this.look = { id: t.identifier, lx: t.clientX, ly: t.clientY, ox: t.clientX, oy: t.clientY, live: false };
        }
      }
      if (e.cancelable) e.preventDefault();
    };
    const moveH = e => {
      for (const t of e.changedTouches) {
        if (this.move && this.move.id === t.identifier) {
          const R = 62 * (this.stick?.size || 1);
          let dx = t.clientX - this.move.ox, dy = t.clientY - this.move.oy;
          const d = Math.hypot(dx, dy);
          // Let the stick follow the thumb when it slides past the edge.
          if (d > R && this.move.fixed) { dx *= R / d; dy *= R / d; }
          else if (d > R) { this.move.ox += dx - dx * R / d; this.move.oy += dy - dy * R / d; dx *= R / d; dy *= R / d;
            stickEl.style.left = `${this.move.ox}px`; stickEl.style.top = `${this.move.oy}px`; }
          this.move.x = dx / R; this.move.y = dy / R;
          { const k = this.stick?.size || 1; stickEl.querySelector('.knob').style.transform = `translate(${dx / k}px, ${dy / k}px)`; }
        }
        for (const f of [this.look, this.fireTouch]) {
          if (!f || f.id !== t.identifier) continue;
          // Dead zone: the first few pixels of a new touch don't turn you (then it moves 1:1 from there).
          if (!f.live) { if (Math.hypot(t.clientX - f.ox, t.clientY - f.oy) < DEAD_ZONE) continue; f.live = true; f.lx = t.clientX; f.ly = t.clientY; continue; }
          const now = performance.now(), dxp = t.clientX - f.lx, dyp = f.ly - t.clientY;
          const speed = Math.hypot(dxp, dyp) / Math.max(4, now - (f.lt || now - 16));       // px per ms
          const accel = 1 + Math.min(1, Math.max(0, speed - 0.25) / 1.2) * 0.9;            // flicks turn up to 1.9x
          const k = aimSens() * (this.sens ?? (this.sens = loadTouchSens())) * accel * (f === this.fireTouch ? 0.85 : 1);   // steadier while shooting
          const dyaw = dxp * k, dpit = dyp * k * 0.8;
          // Turn the view right now, on the touch itself, when the game is listening; waiting for the
          // next input tick (30 a second) made looking around feel a beat late on phones.
          this.lookTotal = (this.lookTotal || 0) + Math.abs(dyaw) + Math.abs(dpit);
          if (this.onLook) this.onLook(dyaw, dpit); else { this.aimDelta += dyaw; this.rangeDelta += dpit; }
          f.lx = t.clientX; f.ly = t.clientY; f.lt = now;
          this.lastLook = now;
        }
      }
      if (e.cancelable) e.preventDefault();
    };
    const end = e => {
      for (const t of e.changedTouches) {
        if (this.move && this.move.id === t.identifier) {
          this.move = null; stickEl.classList.remove('on'); stickEl.querySelector('.knob').style.transform = '';
        }
        if (this.look && this.look.id === t.identifier) this.look = null;
        if (this.fireTouch && this.fireTouch.id === t.identifier) {
          this.fireTouch = null;
          for (const b of this.el.querySelectorAll('.fire, .fire2')) b.classList.remove('down');
        }
      }
    };
    const surface = parent.parentElement || document.body;
    surface.addEventListener('touchstart', start, { passive: false });
    surface.addEventListener('touchmove', moveH, { passive: false });
    surface.addEventListener('touchend', end);
    surface.addEventListener('touchcancel', end);

    // FIRE buttons: hold to shoot; the same finger can drag to keep aiming.
    for (const cls of ['fire', 'fire2']) {
      const b = this.el.querySelector(`.${cls}`);
      b.addEventListener('touchstart', e => {
        e.preventDefault(); e.stopPropagation(); this.show(); this.onPress?.();
        if (this.fireTouch) return;                                  // already firing with another finger: keep that one
        const t = e.changedTouches[0];
        this.fireTouch = { id: t.identifier, lx: t.clientX, ly: t.clientY, ox: t.clientX, oy: t.clientY, live: false };
        b.classList.add('down');
        try { navigator.vibrate?.(8); } catch {}
      }, { passive: false });
    }
    // Action buttons.
    const releaseBtn = (b, key, hold) => {
      b.classList.remove('down');
      if (hold && key) this.btn[key] = false;
    };
    const bind = (cls, key, hold) => {
      const b = this.el.querySelector(`.tbtn.${cls}`);
      b.addEventListener('touchstart', e => {
        e.preventDefault(); e.stopPropagation(); this.show();
        this.btn[key] = true; this.onPress?.(); b.classList.add('down');
        try { navigator.vibrate?.(6); } catch {}
      }, { passive: false });
      b.addEventListener('touchend', e => { e.preventDefault(); releaseBtn(b, key, hold); });
      b.addEventListener('touchcancel', () => releaseBtn(b, key, hold));   // a system gesture or call stole the touch: don't leave Sprint held
    };
    bind('swim', 'swim', true); bind('dsh', 'dash', true); bind('jmp', 'jump', true); bind('sub', 'sub', false); bind('spc', 'special', false);

    this.cleanup = () => {
      surface.removeEventListener('touchstart', start); surface.removeEventListener('touchmove', moveH);
      surface.removeEventListener('touchend', end); surface.removeEventListener('touchcancel', end);
    };
  }

  show() { if (!this.active) { this.active = true; this.el.classList.remove('hidden'); this.el.parentElement?.classList.add('touch-on'); } }

  /** Glow the Special button when it's charged. */
  setSpecialReady(ready) { this.el.querySelector('.spc').classList.toggle('ready', !!ready); }

  /** Sugar Rush shrinks while it cools down; the gadget button stays small until you've used it once. */
  setRushReady(ready) { if (this.rushReady !== ready) { this.rushReady = ready; this.el.querySelector('.dsh').classList.toggle('cool', !ready); } }
  setSubKnown(known) { this.el.querySelector('.sub').classList.toggle('new', !known); }

  /** Read without consuming one-shot presses. */
  peek() { return { active: this.active, firing: !!this.fireTouch, aiming: !!this.look || !!this.fireTouch }; }

  state() {
    const out = {
      active: this.active,
      move: this.move ? { x: this.move.x, y: this.move.y } : null,
      aimDelta: this.aimDelta, rangeDelta: this.rangeDelta,
      aiming: !!this.look || !!this.fireTouch,
      sinceLook: performance.now() - this.lastLook,
      firing: !!this.fireTouch,
      swim: this.btn.swim, dash: this.btn.dash, jump: this.btn.jump, sub: this.btn.sub, special: this.btn.special,
    };
    this.aimDelta = 0; this.rangeDelta = 0;
    this.btn.sub = false; this.btn.special = false;   // one-shot presses
    return out;
  }

  /**
   * Soft aim assist for touch. While a thumb is aiming, nudge yaw and pitch a little toward the
   * enemy nearest the crosshair on screen. The pull fades to nothing at the edge of a circle
   * (a share of the screen width), and each call is capped so it never snaps.
   *   cx, cy:  crosshair position in client pixels
   *   targets: [{ sx, sy, yaw, pitch }] enemy screen positions (client px) and the yaw/pitch that
   *            would put a dart on them
   * Returns { yaw, pitch } (unchanged when nothing is close, or the thumb isn't aiming).
   */
  assist(yaw, pitch, cx, cy, targets, { radius = 0.14, maxStep = 0.03, always = false } = {}) {
    if (!this.active || !(always || this.look || this.fireTouch) || !targets?.length || this.aimAssist <= 0) return { yaw, pitch };
    const R = (window.innerWidth || 800) * radius;
    let best = null, bd = R;
    for (const t of targets) { const d = Math.hypot(t.sx - cx, t.sy - cy); if (d < bd) { bd = d; best = t; } }
    if (!best) return { yaw, pitch };
    const fall = 1 - bd / R, w = this.aimAssist * fall * fall;               // strongest right on the crosshair
    const clampStep = v => Math.max(-maxStep, Math.min(maxStep, v));
    let dy = best.yaw - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    return {
      yaw: yaw + clampStep(dy * w),
      pitch: pitch + clampStep((best.pitch - pitch) * w * this.pitchBias),
    };
  }

  destroy() { this.cleanup(); this.el.remove(); }
}
