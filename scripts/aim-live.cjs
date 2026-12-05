// End-to-end first-person aim test (Round 15): camera -> crosshair -> trigger -> server hit.
// Plays a real Practice match in a real browser. For each case it stands you and one bot somewhere
// on the stage, turns the view until the crosshair sits on the bot's chest (as drawn on screen),
// holds the trigger through the game's own input path, and counts what the match (the same code
// the server runs) registers: darts spawned, hits, tags.
//   node scripts/aim-live.cjs [baseUrl] [stageId]     (server must be running)
// Run by scripts/aim-probe.cjs after its ray checks. Exit code 1 if any case fails.
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:3000';
const STAGE = process.argv[3] || 'warehouse';

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('pageerror', e => console.log('page error:', e.message));
  await pg.addInitScript(() => { localStorage.setItem('sp_trained', 'true'); localStorage.setItem('sp_played', '5'); localStorage.setItem('sp_age_asked', '1'); });
  await pg.goto(BASE + '/');
  await pg.waitForTimeout(2000);
  await pg.evaluate(() => document.querySelector('.title-play')?.click());
  await pg.waitForTimeout(800);
  await pg.evaluate(() => document.querySelector('#btn-practice').click());
  await pg.waitForTimeout(400);
  await pg.evaluate(stage => { const f = document.querySelector('#pf'); f.querySelector('[name=mode]').value = '1v1'; const s = f.querySelector('[name=stage]'); if ([...s.options].some(o => o.value === stage)) s.value = stage; f.requestSubmit(); }, STAGE);
  await pg.waitForFunction(() => window.__splatGame?.state === 'play' && window.__splatGame.havePos, null, { timeout: 120000 });
  await pg.waitForTimeout(500);

  // One-time setup inside the page: a quiet bot, counters on the match, and places to stand.
  const setup = await pg.evaluate(async () => {
    const g = window.__splatGame, P = window.__splatPractice, M = P.match, CELL = 8;
    const { sightBlocked, blankInput } = await import('/shared/sim.js');
    const me = M.players[0], bot = M.players[1], w = M.world;
    const T = window.__aim = { g, M, me, bot, w, CELL, c: null, pin: null, strafe: null, sightBlocked };
    bot.brain.think = () => {
      const inp = blankInput(bot.a);
      if (T.strafe && bot.alive) { const s = T.strafe, side = (bot.x - s.x) * s.px + (bot.y - s.y) * s.py; if (side > s.half) s.dir = -1; else if (side < -s.half) s.dir = 1; inp.mx = s.px * s.dir; inp.my = s.py * s.dir; }
      bot.input = inp;
    };
    // Counters: what the match itself did with my trigger.
    const send = P.send.bind(P); P.send = o => { if (T.c && o.t === 'in' && o.f) T.c.triggers++; return send(o); };
    const spawn = M.spawnShot.bind(M); M.spawnShot = (p, ...a) => { const pr = spawn(p, ...a); if (T.c && !T.c.done && p === me && pr) T.c.darts++; return pr; };
    const dmg = M.damage.bind(M); M.damage = (t, amt, att, ...a) => { const hp = t.hp; dmg(t, amt, att, ...a); if (T.c && att === me && t === bot && t.hp < hp) { T.c.hits++; T.c.dmg += hp - Math.max(0, t.hp); } };
    const step = M.step.bind(M); M.step = () => {
      // Nobody gets to wander or hide: both stay where the case put them, the bot stays hittable.
      if (T.pin) {
        const q = T.pin; me.x = q.me.x; me.y = q.me.y; if (!me.alive) { me.alive = true; me.hp = me.maxHp; }
        if (bot.alive && !T.strafe) { bot.x = q.bot.x; bot.y = q.bot.y; }
        if (T.c && !T.c.done && bot.alive && T.c.darts < T.c.sample) bot.hp = bot.maxHp;      // measuring accuracy: don't let the target drop yet
        if (!bot.alive && T.c && !T.c.done) { T.c.tags++; T.c.done = true; T.c.darts -= M.projectiles.filter(pr => pr.owner === me && pr.mine).length; }   // darts still in the air had nobody left to hit
        bot.spawnShield = 0; me.spawnShield = 0; me.streak = 0;
      }
      step();
    };
    // Places to stand: cell centres with a clear cell all round.
    const W = w.w, H = w.h, at = (x, y) => y * W + x;
    const gh = i => (w.walls[i] ? w.heights[i] : 0), up = i => (w.upper ? w.upper[i] : 0);
    const flat = (x, y) => { if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) return null; const i = at(x, y); if (w.nest[i]) return null; const z = up(i) > gh(i) ? up(i) : gh(i); if (z > 30) return null;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = at(x + dx, y + dy); if ((up(j) > gh(j) ? up(j) : gh(j)) !== z) return null; } return z; };
    const spots = []; for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const z = flat(x, y); if (z !== null) spots.push({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL, z, floorUnder: gh(at(x, y)) === 0 && up(at(x, y)) === 0 }); }
    const clear = (a, b2) => !sightBlocked(w, a.x, a.y, a.z + 1.8, b2.x, b2.y, b2.z + 1.8) && !sightBlocked(w, a.x, a.y, a.z + 3.9, b2.x, b2.y, b2.z + 1.8);
    // A dart's whole path must be over open floor for the flat cases (no bridge overhead, nothing to clip).
    const openLane = (a, b2) => { const d = Math.hypot(b2.x - a.x, b2.y - a.y); for (let u = 0; u <= d; u += 3) { const cx = Math.floor((a.x + (b2.x - a.x) * u / d) / CELL), cy = Math.floor((a.y + (b2.y - a.y) * u / d) / CELL); for (let k = -1; k <= 1; k++) { const i = at(cx + k, cy), j = at(cx, cy + k); if (gh(i) || up(i) || gh(j) || up(j)) return false; } } return true; };
    const pick = (ok, tries = 60000) => { let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; for (let t = 0; t < tries; t++) { const a = spots[Math.floor(rnd() * spots.length)], b2 = spots[Math.floor(rnd() * spots.length)]; if (a !== b2 && ok(a, b2, Math.hypot(a.x - b2.x, a.y - b2.y) / CELL)) return { me: a, bot: b2 }; } return null; };
    const range = g.myRange() / CELL, ground = s => s.z === 0 && s.floorUnder;
    const lane = (lo, hi) => pick((a, b2, d) => ground(a) && ground(b2) && d >= lo && d <= hi && openLane(a, b2));
    const places = {
      near: lane(3.5, 5), mid: lane(range * 0.5 - 1, range * 0.5 + 1), max: lane(range - 2.5, range - 1.2),
      above: pick((a, b2, d) => ground(a) && b2.z >= 2 && b2.z <= 9 && d >= 7 && d <= range * 0.7 && clear(a, b2)),
      below: pick((a, b2, d) => a.z >= 2 && a.z <= 9 && ground(b2) && d >= 7 && d <= range * 0.7 && clear(a, b2)),
      strafe: lane(range * 0.45, range * 0.55),
      // A crate (not the outer wall) between two spots on the floor: taller than a chest, so it must stop the dart.
      crate: pick((a, b2, d) => { if (!ground(a) || !ground(b2) || d < 6 || d > range * 0.7) return false; let crate = false; for (let u = 0.2; u < 0.8; u += 0.02) { const i = at(Math.floor((a.x + (b2.x - a.x) * u) / CELL), Math.floor((a.y + (b2.y - a.y) * u) / CELL)); if (w.walls[i] && w.heights[i] >= 90) return false; if (w.walls[i] && w.heights[i] >= 4.5) crate = true; } return crate; }),
    };
    const { MAINS, PLAYER } = await import('/shared/config.js');
    return { spread: MAINS[me.main].spread, hitR: (PLAYER.radius + 3) / CELL, main: me.main, range: +range.toFixed(1), stage: M.stageId || M.stage?.id, spots: spots.length, places };
  });
  console.log(`First-person aim test · ${setup.stage} · blaster ${setup.main} (range ${setup.range} cells)`);

  // Run one case: stand, aim like a player (crosshair onto the drawn chest), hold the trigger.
  // touch: { assist, offDeg, downDeg, expectNone } plays the case as a phone would: nobody presses FIRE,
  // auto-fire and aim assist do the work, starting with the crosshair that far off the chest.
  const run = async (name, key, { expectBlocked = false, moving = false, secs = 12, sample = 20, touch = null } = {}) => {
    const pl = setup.places[key];
    if (!pl) return { case: name, note: 'no such spot on this stage', pass: false };
    await pg.evaluate(({ pl, moving }) => {
      const T = window.__aim, { g, me, bot, M } = T;
      T.pin = pl; T.c = null;
      me.x = pl.me.x; me.y = pl.me.y; me.z = pl.me.z; me.vz = 0; me.vx = me.vy = 0; me.alive = true; me.hp = me.maxHp; me.ink = me.inkMax; me.reload = 0;
      bot.x = pl.bot.x; bot.y = pl.bot.y; bot.z = pl.bot.z; bot.vz = 0; bot.vx = bot.vy = 0; bot.alive = true; bot.hp = bot.maxHp; bot.respawn = 0;
      M.projectiles.length = 0; me.streak = 0;                  // no leftovers, and no streak reward doing the tagging for me
      const dx = pl.bot.x - pl.me.x, dy = pl.bot.y - pl.me.y, d = Math.hypot(dx, dy);
      T.strafe = null; T.strafeNext = moving ? { x: pl.bot.x, y: pl.bot.y, px: -dy / d, py: dx / d, half: 20, dir: 1 } : null;
      g.me.x = pl.me.x; g.me.y = pl.me.y; g.me.z = pl.me.z; g.pending.length = 0; g.renderOffset.x = g.renderOffset.y = 0;
      g.yaw = Math.atan2(dy, dx); g.pitch = 0; g.mouse.down = false;
    }, { pl, moving });
    await pg.waitForTimeout(1500);                       // let the snapshots and the camera settle
    await pg.waitForFunction(() => { const T = window.__aim, pup = T.g.puppets.get(T.bot.id)?.p?.root; return pup && Math.hypot(pup.position.x * 8 - T.pin.bot.x, -pup.position.z * 8 - T.pin.bot.y) < 6; }, null, { timeout: 15000 }).catch(() => {});   // the bot is drawn where the case put it
    // Aim: nudge yaw and pitch until the crosshair is on the chest the screen shows. Keeps tracking
    // (with no lead) while firing, like a player following a target.
    const aimStep = () => pg.evaluate(() => {
      const T = window.__aim, { g, bot } = T, B = BABYLON;
      const pup = g.puppets.get(bot.id)?.p?.root; if (!pup || g.xhairX === undefined) return null;
      const w = g.engine.getRenderWidth(), h = g.engine.getRenderHeight(), k = (g.canvas.clientWidth || w) / w, r = g.canvas.getBoundingClientRect();
      const sp = B.Vector3.Project(new B.Vector3(pup.position.x, pup.position.y + 1.8, pup.position.z), B.Matrix.Identity(), g.scene.getTransformMatrix(), g.cam.viewport.toGlobal(w, h));
      const ex = r.left + sp.x * k - g.xhairX, ey = r.top + sp.y * k - g.xhairY;
      const perPx = g.cam.fov / (g.canvas.clientHeight || h);      // radians per screen pixel, near the centre
      if (sp.z < 0 || sp.z > 1) return null;                       // behind the camera: nothing to steer by yet
      g.yaw -= ex * perPx * 0.7; g.pitch = Math.max(-0.75, Math.min(0.8, g.pitch - ey * perPx * 0.7));
      return Math.hypot(ex, ey);
    });
    let off = null;
    // Each nudge waits for the game to draw a few frames (not a fixed time): on a slow machine a
    // timed wait corrected the same error twice and the aim ran away.
    const frames = n => pg.evaluate(n => new Promise(res => { const sc = window.__aim.g.scene; let k = 0; const o = sc.onAfterRenderObservable.add(() => { if (++k >= n) { sc.onAfterRenderObservable.remove(o); res(); } }); }), n);
    for (let i = 0; i < 24; i++) { await frames(3); off = await aimStep(); if (off !== null && off < 4) break; }
    await frames(3);
    // A moving target: keep the view turned to where the screen shows it (no lead), every frame.
    await pg.evaluate(({ sample, touch }) => {
      const T = window.__aim, { g, bot } = T;
      T.c = { triggers: 0, darts: 0, hits: 0, dmg: 0, tags: 0, done: false, sample }; bot.hp = bot.maxHp; T.strafe = T.strafeNext;
      if (T.strafe && !T.track) T.track = g.scene.onBeforeRenderObservable.add(() => { const pup = g.puppets.get(bot.id)?.p?.root, md = g.meDraw(); if (T.strafe && pup) g.yaw = Math.atan2(-pup.position.z * 8 - md.y, pup.position.x * 8 - md.x); });
      if (touch) {
        g.touch.show(); g.autoFire = true; g.touch.aimAssist = touch.assist; g.touch.lastLook = performance.now() - 5000;
        g.yaw += (touch.offDeg || 0) * Math.PI / 180; g.pitch -= (touch.downDeg || 0) * Math.PI / 180; g.xhOnTarget = false;
      } else g.mouse.down = true;
    }, { sample: moving ? 0 : sample, touch });
    // The firing window is counted in match ticks (30 a second of game time), not wall-clock time,
    // so a slow machine that runs the match at half speed gets the same number of shots.
    const tick0 = await pg.evaluate(() => window.__aim.M.tick), t0 = Date.now();
    while (Date.now() - t0 < 120000) { await pg.waitForTimeout(200); const st = await pg.evaluate(() => ({ done: window.__aim.c.done, tick: window.__aim.M.tick })); if (st.done || st.tick - tick0 >= secs * 30) break; }
    const hot = await pg.evaluate(() => !!window.__aim.g.xhHot);
    await pg.evaluate(() => { const g = window.__aim.g; g.mouse.down = false; g.autoFire = false; g.touch.active = false; });
    { const tk = await pg.evaluate(() => window.__aim.M.tick); await pg.waitForFunction(t => window.__aim.M.tick >= t + 30, tk, { timeout: 30000 }).catch(() => {}); }   // darts still in the air land
    const c = await pg.evaluate(() => { const T = window.__aim, c = T.c; T.c = null; T.strafe = null; return c; });
    const acc = c.darts ? Math.round(c.hits / c.darts * 100) : 0;
    const dist = +(Math.hypot(pl.me.x - pl.bot.x, pl.me.y - pl.bot.y) / 8).toFixed(1);
    // What the blaster's own spread allows at this distance (a dart lands if it is within the body's width).
    const expect = Math.round(Math.min(1, setup.hitR / (setup.spread * dist)) * 100);
    const pass = touch?.expectNone ? c.darts === 0 && hot : expectBlocked ? c.darts > 0 && c.hits === 0 : moving ? c.hits >= 2 : c.tags >= 1 && acc >= expect * 0.7;
    return { case: name, cells: dist, 'my z': +pl.me.z.toFixed(1), 'bot z': +pl.bot.z.toFixed(1), 'aim off px': off === null ? null : Math.round(off), 'trigger ticks': c.triggers, darts: c.darts, hits: c.hits, 'acc %': acc, 'spread allows %': expectBlocked ? 0 : moving ? '(no lead)' : expect, tags: c.tags, pass };
  };

  const rows = [];
  rows.push(await run('still, near', 'near'));
  rows.push(await run('still, mid', 'mid'));
  rows.push(await run('still, max range', 'max', { secs: 14 }));
  rows.push(await run('target on a deck above', 'above'));
  rows.push(await run('target below (me on a deck)', 'below'));
  rows.push(await run('moving sideways', 'strafe', { moving: true, secs: 6 }));
  rows.push(await run('crate in between', 'crate', { expectBlocked: true, secs: 2.5 }));
  // Phone play (Round 17): auto-fire shoots only when the dart would land, and aim assist finds the
  // right height for someone on a deck.
  const far = setup.places.max, farD = far ? Math.hypot(far.me.x - far.bot.x, far.me.y - far.bot.y) / 8 : 18;
  const justOff = Math.atan(setup.hitR / farD) * 180 / Math.PI + 2.5;      // off the body, still inside the "someone's near" zone
  rows.push(await run('touch: auto-fire, crosshair on them', 'mid', { touch: { assist: 0 } }));
  rows.push(await run(`touch: auto-fire, ${justOff.toFixed(1)} deg off (must not fire)`, 'max', { touch: { assist: 0, offDeg: justOff, expectNone: true }, secs: 3 }));
  rows.push(await run('touch: assist onto a deck target', 'above', { touch: { assist: 0.4, offDeg: 3, downDeg: 2.5 } }));
  rows.push(await run('touch: assist onto a target below', 'below', { touch: { assist: 0.4, offDeg: -3, downDeg: -2.5 } }));
  console.table(rows);
  const bad = rows.filter(r => !r.pass);
  console.log(bad.length ? `FAIL: ${bad.map(r => r.case).join(', ')}` : `PASS: ${rows.length}/${rows.length} cases. Still targets need a tag and at least 70% of the hits the blaster's spread allows; the crate must stop every dart; auto-fire must stay quiet when the crosshair is only near someone.`);
  process.exitCode = bad.length ? 1 : 0;
  await b.close();
})();
