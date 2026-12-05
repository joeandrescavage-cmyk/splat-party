// First match on a touch screen: three tiny lessons, each shown with a moving finger and
// finished by actually doing the thing (look around, walk, tag someone). Nothing to read
// past a few words, nothing to dismiss, and it never comes back once it's done.
const KEY = 'sp_coach';
const STEPS = [
  { id: 'look', text: 'Drag here to look around' },
  { id: 'move', text: 'Drag here to walk' },
  { id: 'fire', text: 'Point at someone: it shoots by itself!', manual: 'Hold FIRE to shoot' },
];

export function coachDone() { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }
export function resetCoach() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } }

export class TouchCoach {
  constructor(hud, { autoFire = true } = {}) {
    this.hud = hud; this.autoFire = autoFire;
    this.step = -1; this.prog = 0; this.done = coachDone(); this.wait = 0;
    this.el = document.createElement('div');
    this.el.className = 'coach hidden';
    this.el.innerHTML = '<div class="coach-finger"><i></i></div><div class="coach-text"><b></b><span class="coach-dots"><u></u><u></u><u></u></span></div>';
    hud.appendChild(this.el);
  }

  get active() { return !this.done && this.step >= 0; }

  show(i) {
    this.step = i; this.prog = 0;
    const s = STEPS[i];
    this.el.className = `coach coach-${s.id}`;
    this.el.querySelector('b').textContent = s.id === 'fire' && !this.autoFire ? s.manual : s.text;
    this.el.querySelectorAll('u').forEach((u, k) => u.classList.toggle('on', k < i));
    this.hud.dataset.coach = s.id;
  }

  /** Call once per input tick while you're alive and playing. dt in seconds. */
  update({ dt, look, moving, fired, tagged }) {
    if (this.done) return;
    if (this.step < 0) { this.show(0); return; }
    if (this.wait > 0) {                       // a beat of "nice!" between lessons
      this.wait -= dt;
      if (this.wait <= 0) { if (this.step + 1 >= STEPS.length) this.finish(); else this.show(this.step + 1); }
      return;
    }
    const id = STEPS[this.step].id;
    if (id === 'look') this.prog += look / 2.2;                 // about a third of a turn in total
    else if (id === 'move') this.prog += moving ? dt / 1.2 : 0;   // a second or so of walking
    else if (id === 'fire') this.prog += tagged ? 1 : fired ? dt / 1.5 : 0;
    if (this.prog >= 1) {
      this.el.classList.add('ok');
      this.el.querySelector('b').textContent = this.step + 1 >= STEPS.length ? 'You got it. Go get them!' : 'Nice!';
      this.el.querySelectorAll('u').forEach((u, k) => u.classList.toggle('on', k <= this.step));
      this.wait = this.step + 1 >= STEPS.length ? 1.6 : 0.7;
    }
  }

  finish() {
    this.done = true;
    try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ }
    delete this.hud.dataset.coach;
    this.el.remove();
  }

  destroy() { delete this.hud.dataset.coach; this.el.remove(); }
}
