// Training Island: a hands-on tutorial that runs offline in the browser.
// One step at a time, with a big hint; each step goes green when you do it.
import { CELL } from '/shared/config.js';
import { isSubmerged } from '/shared/sim.js';

const STEPS = [
  { key: 'move', title: 'Move around', text: 'Click the game to lock your mouse. <kbd>W</kbd><kbd>S</kbd> walk forward and back, <kbd>A</kbd><kbd>D</kbd> sidestep, and moving the mouse turns you.', touch: 'Drag your LEFT thumb to move. Swipe on the right side to turn.' },
  { key: 'paint', title: 'Shoot paint', text: 'Turn toward the floor ahead and hold <kbd>Left-click</kbd> to paint it.', touch: 'Hold the big 🔫 FIRE button. Drag it to aim while you shoot.' },
  { key: 'dash', title: 'Dash!', text: 'Press <kbd>F</kbd> for a quick burst of speed. It recharges in a few seconds.', touch: 'Tap the 💨 DASH button.' },
  { key: 'swim', title: 'Slime form', text: 'Hold <kbd>Shift</kbd> to turn into your swim form. Swim through <b>your</b> paint: you\'re super fast and hidden!', touch: 'Hold the 🫧 SWIM button over your paint.' },
  { key: 'refill', title: 'Refill your tank', text: 'Out of paint? Swim in your own color to refill the tank (bar at the bottom).', touch: 'Hold 🫧 SWIM in your paint to refill.' },
  { key: 'jump', title: 'Jump', text: 'Press <kbd>Space</kbd> to jump. Hop up onto a desk!', touch: 'Tap ⤴️ JUMP. Hop up onto a desk!' },
  { key: 'climb', title: 'Climb walls', text: 'Paint a tall wall, then swim straight into it to climb to the top!', touch: 'Paint a tall wall, then hold 🫧 SWIM and move into it.' },
  { key: 'sub', title: 'Throw your Sub', text: 'Press <kbd>Q</kbd> or <kbd>Right-click</kbd> to throw your sub gear.', touch: 'Tap the 💣 SUB button.' },
  { key: 'special', title: 'Use your Special', text: 'Painting charges your Special. It\'s full, so press <kbd>E</kbd>!', touch: 'Tap the ✨ SPECIAL button.' },
  { key: 'splat', title: 'Splat the practice dummy', text: 'Hit the other player with paint to splat them. Careful: enemy paint makes you slow and sticky!', touch: 'Aim at the dummy and shoot!' },
  { key: 'item', title: 'Grab the level item', text: 'Each level has a special item that shows up mid-match. Run over it for a power-up!', touch: 'Run over the glowing item.' },
];

export class Training {
  constructor(local, { onDone }) {
    this.local = local; this.onDone = onDone;
    this.i = 0; this.t = 0; this.moved = 0; this.swimT = 0;
    this.last = null; this.el = null; this.done = false;
  }

  get m() { return this.local.match; }
  get me() { return this.local.me; }

  ensureUI(game) {
    if (this.el && this.el.isConnected) return;
    this.game = game;
    this.el = document.createElement('div');
    this.el.className = 'training';
    this.el.innerHTML = `<div class="tr-dots"></div><h2 class="tr-title"></h2><p class="tr-text"></p><button class="small ghost tr-skip">Skip step</button>`;
    Object.assign(this.el.style, { position: 'absolute', top: '70px', left: '50%', transform: 'translateX(-50%)', background: 'rgba(20,10,45,.88)', padding: '12px 20px', borderRadius: '18px', textAlign: 'center', maxWidth: '92vw', pointerEvents: 'auto', border: '3px solid #ffd23f' });
    game.hud.appendChild(this.el);
    game.hud.querySelector('.goal-tip')?.classList.add('hide');
    this.el.querySelector('.tr-skip').onclick = () => this.next();
    const style = document.createElement('style');
    style.textContent = `.training kbd{background:#fff;color:#1b1033;border-radius:6px;padding:0 6px;margin:0 2px;font-family:inherit;font-weight:800}
      .tr-dots{display:flex;gap:6px;justify-content:center}.tr-dots i{width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,.25)}
      .tr-dots i.on{background:#ffd23f}.tr-dots i.ok{background:#4ade80}.training.ok{border-color:#4ade80!important}`;
    this.el.appendChild(style);
    this.render();
  }

  render() {
    const s = STEPS[this.i];
    if (!s || !this.el) return;
    const touch = this.game?.touch?.active;
    this.el.querySelector('.tr-dots').innerHTML = STEPS.map((_, k) => `<i class="${k < this.i ? 'ok' : k === this.i ? 'on' : ''}"></i>`).join('');
    this.el.querySelector('.tr-title').textContent = `${this.i + 1}. ${s.title}`;
    this.el.querySelector('.tr-text').innerHTML = touch ? s.touch : s.text;
    this.el.classList.remove('ok');
    this.enter(s.key);
  }

  enter(key) {
    const me = this.me;
    if (key === 'refill') me.ink = 8;
    if (key === 'special') me.charge = 9999;
    if (key === 'sub') me.ink = me.inkMax;
    if (key === 'splat') {
      const bot = this.m.players.find(p => p.bot);
      // Put the dummy a short walk away.
      bot.x = me.x + 120; bot.y = me.y; bot.hp = 60;
      this.startDeaths = bot.deaths;
    }
    if (key === 'item') { this.m.item = { x: me.x + 90, y: me.y - 40 }; this.hadBuff = false; }
    this.startSpecials = me.specials;
    this.startPainted = me.painted;
    this.startProj = this.countMine();
  }

  countMine() {
    return this.m.projectiles.filter(p => p.owner === this.me && ['balloon', 'beetle'].includes(p.k)).length
      + this.m.gadgets.filter(g => g.owner === this.me && g.k === 'sprinkler').length;
  }

  check(key, inp) {
    const me = this.me;
    switch (key) {
      case 'move': {
        if (this.last) this.moved += Math.hypot(me.x - this.last.x, me.y - this.last.y);
        this.last = { x: me.x, y: me.y };
        return this.moved > 220;
      }
      case 'dash': return me.dashT > 0;
      case 'jump': return me.z > 2;
      case 'paint': return me.painted - this.startPainted > 70;
      case 'swim': this.swimT = isSubmerged(this.m.world, me) && Math.hypot(me.vx, me.vy) > 1 ? this.swimT + 1 : Math.max(0, this.swimT - 0.5); return this.swimT > 40;
      case 'refill': return me.ink > 90;
      case 'climb': { const w = this.m.world; const i = Math.floor(me.y / CELL) * w.w + Math.floor(me.x / CELL); return w.walls[i] === 1 && me.z > 4; }
      case 'sub': return this.countMine() > this.startProj || me.ink < me.inkMax - 40;
      case 'special': return me.specials > this.startSpecials;
      case 'splat': { const bot = this.m.players.find(p => p.bot); return bot.deaths > this.startDeaths; }
      case 'item': return !this.m.item;
    }
    return false;
  }

  onInput(inp, game) {
    if (this.done) return;
    this.ensureUI(game);
    const s = STEPS[this.i];
    // Keep training relaxed: plenty of paint unless the step is about refilling.
    if (s.key !== 'refill' && s.key !== 'sub' && this.me.ink < 30) this.me.ink = 60;
    if (this.check(s.key, inp)) {
      this.el.classList.add('ok');
      this.el.querySelector('.tr-title').textContent = '✓ Nice!';
      this.done = true;
      game.audio?.fanfare(true);
      setTimeout(() => { this.done = false; this.next(); }, 900);
    }
  }

  next() {
    this.i++;
    this.last = null; this.moved = 0; this.swimT = 0;
    if (this.i >= STEPS.length) {
      this.done = true;
      this.el.querySelector('.tr-dots').innerHTML = STEPS.map(() => '<i class="ok"></i>').join('');
      this.el.querySelector('.tr-title').textContent = '🎉 You\'re ready!';
      this.el.querySelector('.tr-text').innerHTML = 'Remember: <b>most paint wins</b>. Splatting helps, but painting wins matches!';
      this.el.querySelector('.tr-skip').remove();
      this.onDone?.();
      return;
    }
    this.render();
  }
}
