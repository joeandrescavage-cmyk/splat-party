// Review screenshots that normal play rarely catches (Round 16): the first-person view with a
// teammate and enemies ahead, the dashed "blocked" crosshair (an enemy in line behind a crate), and
// the tagged-out screen with the drop-in map. Desktop and phone sizes. Plus shot-kit-mid/far.png:
// both teams from a spectator camera, for judging the team kit at a distance.
//   node scripts/shots.cjs [outDir] [baseUrl]     (server must be running)
const { chromium } = require('playwright');
const OUT = process.argv[2] || '.', BASE = process.argv[3] || 'http://127.0.0.1:3000';
(async () => {
  const b = await chromium.launch();
  for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 720 } }], ['phone', { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]) {
    const ctx = await b.newContext(opts), pg = await ctx.newPage();
    pg.on('pageerror', e => console.log('page error:', e.message));
    await pg.addInitScript(() => { localStorage.setItem('sp_trained', 'true'); localStorage.setItem('sp_played', '5'); localStorage.setItem('sp_age_asked', '1'); localStorage.setItem('sp_coach', '1'); });
    await pg.goto(BASE + '/'); await pg.waitForTimeout(1500);
    await pg.evaluate(() => document.querySelector('.title-play')?.click()); await pg.waitForTimeout(600);
    await pg.evaluate(() => document.querySelector('#btn-practice').click()); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const f = document.querySelector('#pf'); f.querySelector('[name=mode]').value = 'soak'; f.querySelector('[name=stage]').value = 'warehouse'; f.requestSubmit(); });
    await pg.waitForFunction(() => window.__splatGame?.state === 'play' && window.__splatGame.havePos, null, { timeout: 80000 });
    if (opts.hasTouch) { await pg.touchscreen.tap(500, 120); await pg.waitForTimeout(200); }
    // Everyone stands where the shot needs them; bots do nothing.
    const ok = await pg.evaluate(async () => {
      const g = window.__splatGame, M = window.__splatPractice.match, { blankInput, sightBlocked } = await import('/shared/sim.js');
      const me = M.players[0], mates = M.players.filter(p => p.team === me.team && p !== me), foes = M.players.filter(p => p.team !== me.team), w = M.world, C = 8;
      for (const p of M.players) if (p.bot) p.brain.think = () => { p.input = blankInput(p.a); };
      const free = (x, y) => { for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const i = (y + j) * w.w + x + k; if (w.walls[i] || (w.upper && w.upper[i]) || w.nest[i]) return false; } return true; };
      // An open lane (for the plain view) and a spot with a crate between two people (for "blocked").
      let lane = null; for (let y = 5; y < w.h - 5 && !lane; y++) for (let x = 4; x < w.w - 30 && !lane; x++) { let good = true; for (let k = 0; k < 26 && good; k++) for (let j = -4; j <= 4; j++) { const i = (y + j) * w.w + x + k; if (w.walls[i] || (w.upper && w.upper[i]) || w.nest[i]) { good = false; break; } } if (good) lane = { x: (x + 0.5) * C, y: (y + 0.5) * C }; }
      let cover = null; for (let y = 4; y < w.h - 4 && !cover; y++) for (let x = 4; x < w.w - 16 && !cover; x++) { if (!free(x, y) || !free(x + 11, y)) continue; let crate = false, outer = false; for (let k = 2; k < 10; k++) { const i = y * w.w + x + k; if (w.walls[i]) { if (w.heights[i] >= 90) outer = true; else if (w.heights[i] >= 4.5) crate = true; } } if (crate && !outer && sightBlocked(w, (x + 0.5) * C, (y + 0.5) * C, 1.8, (x + 11.5) * C, (y + 0.5) * C, 1.8)) cover = { x: (x + 0.5) * C, y: (y + 0.5) * C }; }
      const T = window.__shot = { pins: new Map(), lane, cover, me, mates, foes, g, M };
      const step = M.step.bind(M); M.step = () => { for (const [p, q] of T.pins) { if (!p.alive && p !== me) continue; if (p === me && T.dead) continue; p.x = q.x; p.y = q.y; p.z = 0; if (p.bot) p.a = q.a; p.spawnShield = 0; } step(); };
      T.stage = (O, spots) => { T.pins.clear(); T.pins.set(me, { x: O.x, y: O.y }); spots.forEach(([p, dx, dy, a]) => p && T.pins.set(p, { x: O.x + dx * C, y: O.y + dy * C, a })); const far = M.players.filter(p => !T.pins.has(p)); far.forEach((p, i) => T.pins.set(p, { x: O.x + (i % 2 ? 1 : -1) * 60 * C, y: O.y + 30 * C, a: 0 })); g.me.x = O.x; g.me.y = O.y; g.pending.length = 0; g.yaw = 0; g.pitch = 0.02; };
      return { lane: !!lane, cover: !!cover };
    });
    if (ok.lane) {
      await pg.evaluate(() => { const T = window.__shot; T.stage(T.lane, [[T.mates[0], 9, -3.2, 0], [T.mates[1], 16, 4.6, 0.4], [T.foes[0], 13, 0.4, Math.PI], [T.foes[1], 20, -2.5, Math.PI]]); });
      await pg.waitForTimeout(3500); await pg.screenshot({ path: `${OUT}/shot-${name}-view.png` });
    }
    if (ok.cover) {
      await pg.evaluate(() => { const T = window.__shot; T.stage(T.cover, [[T.foes[0], 11, 0, Math.PI]]); });
      await pg.waitForTimeout(3500);
      console.log(name, 'crosshair classes behind a crate:', await pg.evaluate(() => document.querySelector('.xhair').className));
      await pg.screenshot({ path: `${OUT}/shot-${name}-blocked.png` });
    } else console.log(name, 'no crate spot found for the blocked crosshair');
    // Team kit from outside (Round 17): two teammates and two enemies seen by a spectator camera at
    // mid range (about 14 cells) and long range (22 to 26), to judge "whose side is that?" at a glance.
    if (ok.lane && name === 'desktop') {
      for (const [tag, dist] of [['mid', 14], ['far', 24]]) {
        await pg.evaluate(far => { const T = window.__shot; T.stage(T.lane, far
          ? [[T.mates[0], 22, -4, 0.5], [T.mates[1], 24, -1.5, Math.PI + 0.4], [T.foes[0], 24, 1.5, 0.3], [T.foes[1], 25, 4, Math.PI - 0.5]]      // seen down the lane from where you stand
          : [[T.mates[0], 8, -3, 0.5], [T.mates[1], 12, -1, Math.PI + 0.4], [T.foes[0], 16, 1, 0.3], [T.foes[1], 20, 3, Math.PI - 0.5]]); }, tag === 'far');
        await pg.waitForTimeout(3000);
        await pg.evaluate(dist => {
          const T = window.__shot, g = T.g, B = BABYLON, C = 8;
          const cx = T.lane.x / C + 14, cz = -T.lane.y / C;
          const far = dist > 20;
          const cam = T.spec = new B.FreeCamera('spec', far ? new B.Vector3(T.lane.x / C + 4.5, 3.4, cz) : new B.Vector3(cx, 3.2, cz - dist), g.scene);
          cam.setTarget(far ? new B.Vector3(T.lane.x / C + 23, 1.6, cz) : new B.Vector3(cx, 1.6, cz)); cam.fov = g.cam.fov; cam.minZ = 0.3; cam.maxZ = 600;
          T.mainCam = g.scene.activeCamera; g.scene.activeCamera = cam; document.querySelector('#hud').style.visibility = 'hidden';
        }, dist);
        await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/shot-kit-${tag}.png` });
        await pg.evaluate(() => { const T = window.__shot; T.g.scene.activeCamera = T.mainCam; T.spec.dispose(); document.querySelector('#hud').style.visibility = ''; });
      }
    }
    // Tagged out: the nearest enemy gets the tag, then wait for the drop-in map.
    await pg.evaluate(() => { const T = window.__shot; if (T.lane) T.stage(T.lane, [[T.mates[0], 9, -3.2, 0], [T.mates[1], 16, 4.6, 0.4], [T.foes[0], 13, 0.4, Math.PI]]); });
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => { const T = window.__shot; T.dead = true; T.M.damage(T.me, 999, T.foes[0], T.foes[0].x, T.foes[0].y); });
    await pg.waitForTimeout(1800); await pg.screenshot({ path: `${OUT}/shot-${name}-tagged-out.png` });
    await ctx.close();
  }
  await b.close();
})();
