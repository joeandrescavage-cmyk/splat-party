// Training Island: a hands-on tutorial that runs offline in the browser.
// One step at a time, with a big hint; each step goes green when you do it.
import { CELL } from '/shared/config.js';

const STEPS = [
  { key: 'move', title: 'Move around', text: 'Click the game to lock your mouse. <kbd>W</kbd><kbd>S</kbd> walk forward and back, <kbd>A</kbd><kbd>D</kbd> sidestep. The mouse aims: left and right turn you, up and down tilt your aim.', touch: 'Drag your LEFT thumb to move. Swipe on the right side to aim, up and down too.' },
  { key: 'paint', title: 'Fire darts', text: 'Hold <kbd>Left-click</kbd> to fire. Darts fly to the crosshair, and it goes pink when someone\'s in line.', touch: 'Hold the big 🔫 FIRE button. Drag it to aim while you shoot.' },
  { key: 'aim', title: 'Aim over your shoulder', text: 'Hold <kbd>Right-click</kbd> to zoom in over your shoulder for careful shots.', touch: 'Drag on the right side while you shoot to aim. (On a controller, hold LT.)' },
  { key: 'swim', title: 'Sprint', text: 'Hold <kbd>Shift</kbd> to sprint. You can\'t shoot while sprinting, so let go when the fight starts.', touch: 'Hold the 🏃 SPRINT button while you move.' },
  { key: 'dash', title: 'Sugar Rush!', text: 'Press <kbd>F</kbd> while moving for a Sugar Rush: a quick burst of top speed for a few steps. Great for ducking behind cover.', touch: 'Tap the 🍭 RUSH button while you move.' },
  { key: 'refill', title: 'Reload your darts', text: 'Your dart mag is almost empty (counter at the bottom). Press <b>R</b> to reload. You can\'t shoot while you reload, and it\'s twice as fast in the ring by an <b>ammo crate</b>.', touch: 'Tap the dart counter at the bottom to reload. An empty mag reloads by itself.' },
  { key: 'jump', title: 'Jump', text: 'Press <kbd>Space</kbd> to jump. Hop up onto a desk!', touch: 'Tap ⤴️ JUMP. Hop up onto a desk!' },
  { key: 'climb', title: 'Climb', text: 'Walk into a tall box or low wall and <b>hold</b> <kbd>Space</kbd> to climb up on top.', touch: 'Walk into a tall box and hold ⤴️ JUMP to climb it.' },
  { key: 'sub', title: 'Throw your secondary', text: 'Press <kbd>Q</kbd> or <kbd>Middle-click</kbd> to throw your secondary (a foam grenade to start).', touch: 'Tap the 💣 SUB button.' },
  { key: 'special', title: 'Use your Special', text: 'Tagging people charges your Special. It\'s full, so press <kbd>E</kbd>!', touch: 'Tap the ✨ SPECIAL button.' },
  { key: 'splat', title: 'Tag the practice dummy', text: 'Blast this guy until their hit meter fills. Tagged-out players sit out for a few seconds. Embarrassing.', touch: 'Aim at the dummy and shoot!' },
  { key: 'item', title: 'Grab the level item', text: 'Each level has a special item that shows up mid-match. Run over it for a power-up!', touch: 'Run over the glowing item.' },
];

// Quick start: the five things you need for a first match. Full training keeps all of them.
export const QUICK_STEPS = ['move', 'aim', 'paint', 'swim', 'splat'];

export class Training {
  constructor(local, { onDone, quick = false }) {
    this.local = local; this.onDone = onDone; this.quick = quick;
    this.steps = quick ? QUICK_STEPS.map(k => STEPS.find(s => s.key === k)) : STEPS;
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
    const s = this.steps[this.i];
    if (!s || !this.el) return;
    const touch = this.game?.touch?.active;
    this.el.querySelector('.tr-dots').innerHTML = this.steps.map((_, k) => `<i class="${k < this.i ? 'ok' : k === this.i ? 'on' : ''}"></i>`).join('');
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
    this.climbed = false;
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
      case 'paint': return me.painted - this.startPainted > 50;
      case 'aim': this.swimT = this.game?.aiming ? this.swimT + 1 : Math.max(0, this.swimT - 0.5); return this.swimT > 25;
      case 'swim': this.swimT = me.form === 1 && Math.hypot(me.vx, me.vy) > 1 ? this.swimT + 1 : Math.max(0, this.swimT - 0.5); return this.swimT > 40;
      case 'refill': return me.ink > 90;
      case 'climb': { if (me.climb) this.climbed = true; const w = this.m.world; const i = Math.floor(me.y / CELL) * w.w + Math.floor(me.x / CELL); return this.climbed && w.walls[i] === 1 && me.z > 3 && !me.climb; }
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
    const s = this.steps[this.i];
    // Keep training relaxed: plenty of darts unless the step is about refilling.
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
    if (this.i >= this.steps.length) {
      this.done = true;
      this.el.querySelector('.tr-dots').innerHTML = this.steps.map(() => '<i class="ok"></i>').join('');
      this.el.querySelector('.tr-title').textContent = '🎉 You\'re ready!';
      this.el.querySelector('.tr-text').innerHTML = this.quick
        ? 'That\'s all you need. <b>Your first match starts now!</b>'
        : 'Remember: <b>tag everyone, stay untagged, talk a little trash</b>. Reload at ammo crates, and Sugar Rush to get out of trouble fast!';
      this.el.querySelector('.tr-skip').remove();
      this.onDone?.();
      return;
    }
    this.render();
  }
}
