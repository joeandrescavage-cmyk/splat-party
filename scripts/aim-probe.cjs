// Aim probe (Round 9 game feel): does a dart go where the crosshair is?
// Starts a Practice match in a real browser, then for targets standing straight ahead at several
// distances it tilts the aim until the crosshair sits on the target's chest (what a player does),
// and checks where the dart actually goes (same flight maths as the server, shared/match.js).
//   node scripts/aim-probe.cjs [baseUrl]      (server must be running; default http://127.0.0.1:3000)
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:3000';
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pg.addInitScript(() => { localStorage.setItem('sp_trained', 'true'); localStorage.setItem('sp_played', '5'); localStorage.setItem('sp_age_asked', '1'); });
  await pg.goto(BASE + '/');
  await pg.waitForTimeout(2000);
  await pg.evaluate(() => document.querySelector('.title-play')?.click());
  await pg.waitForTimeout(800);
  await pg.evaluate(() => document.querySelector('#btn-practice').click());
  await pg.waitForTimeout(400);
  await pg.evaluate(() => { const f = document.querySelector('#pf'); f.querySelector('[name=mode]').value = '1v1'; f.requestSubmit(); });
  await pg.waitForFunction(() => window.__splatGame?.state === 'play' && window.__splatGame.havePos, null, { timeout: 120000 });
  await pg.waitForTimeout(500);
  const out = await pg.evaluate(() => {
    const g = window.__splatGame, B = BABYLON, CELL = 8;
    g.myRange ||= () => 170;   // older builds
    g.state = 'probe';                                   // stop the input clock moving us around
    const rows = [];
    for (const ads of [false, true]) {
      g.mouse.right = ads; g.aiming = ads; g.aimZoom = ads ? 1 : 0;
      for (const D of [3, 6, 10, 14, 18, Math.floor(g.myRange() / CELL) - 1]) {
        // Tilt until the crosshair ray passes through the target's chest (1.8 up) at distance D.
        const md = g.meDraw(), px = md.x / CELL, py = md.y / CELL, z0 = md.z || 0;
        const chestAt = pitch => {
          g.pitch = pitch; g.state = 'play'; g.aiming = ads; for (let i = 0; i < 4; i++) g.updateCamera(1); g.state = 'probe';
          const k = g.engine.getRenderWidth() / (g.canvas.clientWidth || 1), r = g.canvas.getBoundingClientRect();
          const sx = (g.xhairX - r.left) * k, sy = (g.xhairY - r.top) * k;
          const ray = g.scene.createPickingRay(sx, sy, B.Matrix.Identity(), g.cam);
          // walk the ray to the point D cells ahead of the player (along the aim)
          const a = g.aimYawFor ? g.yaw : g.yaw, fx = Math.cos(a), fy = Math.sin(a);
          let best = null;
          for (let t = 0; t < 120; t += 0.02) {
            const wx = ray.origin.x + ray.direction.x * t, wy = ray.origin.y + ray.direction.y * t, wz = ray.origin.z + ray.direction.z * t;
            const sxw = wx, syw = -wz;                                     // world -> server cells
            const along = (sxw - px) * fx + (syw - py) * fy;
            if (along >= D) { best = { h: wy - z0, side: -(sxw - px) * fy + (syw - py) * fx }; break; }
          }
          return best;
        };
        let lo = -0.75, hi = 0.8, P = null;
        for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; P = chestAt(m); if (!P) break; if (P.h > 1.8) hi = m; else lo = m; }
        const pitch = (lo + hi) / 2; P = chestAt(pitch);
        // Stand a target there (a stand-in body the aim ray can touch), then read what the game sends.
        const fx = Math.cos(g.yaw), fy = Math.sin(g.yaw), sd = P ? P.side : 0;
        const tgt = { p: { root: { isEnabled: () => true, position: { x: px + fx * D - fy * sd, y: z0, z: -(py + fy * D + fx * sd) } } } };
        g.puppets.set(-1, tgt); g.infos.set(-1, { team: 1 - g.myTeam });
        g.state = 'play'; const inp = g.readInput(); g.state = 'probe';
        g.puppets.delete(-1); g.infos.delete(-1);
        const pt = inp.pt, aYaw = inp.a, dYaw = aYaw - g.yaw;
        let h = null, floor = false;
        for (let u = 1.25; u <= D; u += 0.05) { h = 1.8 + Math.tan(pt) * u - 0.0016 * u * u; if (h < 0.2) { floor = true; break; } }
        const side = P ? P.side + Math.sin(dYaw) * D : null;           // the dart's lateral line vs the target
        const hit = !floor && P && Math.abs(h - 1.8) < 2.6 && Math.abs(P.side - Math.tan(dYaw) * D) < 1.5;
        const tx = px + fx * D - fy * sd, ty = py + fy * D + fx * sd, dd = Math.hypot(tx - px, ty - py);
        // where the sent dart is when it passes the target: same flight maths as the server
        let hh = null, fl = false;
        for (let u = 1.25; u <= dd; u += 0.05) { hh = 1.8 + Math.tan(pt) * u - 0.0016 * u * u; if (hh < 0.2) { fl = true; break; } }
        const miss = Math.abs(Math.sin(Math.atan2(ty - py, tx - px) - aYaw) * dd);
        const hit2 = !fl && Math.abs(hh - 1.8) < 2.6 && miss < 1.5;
        const lock = Math.abs(dYaw) < 0.22 && Math.abs(Math.atan2(0, D) - pt) <= 0.3;   // the server's soft lock-on would rescue it
        rows.push({ ads, D, lockWouldSave: !hit2 && lock, camPitch: +pitch.toFixed(3), sentPitch: pt, dartH: fl ? 'floor' : +hh.toFixed(2), sideMiss: +miss.toFixed(2), hit: hit2 });
      }
    }
    // A teammate standing in front of an enemy: the aim must go to the enemy behind (darts pass
    // through teammates), and with no enemy, to whatever is behind the teammate.
    const mate = [];
    {
      g.mouse.right = false; g.aiming = false; g.pitch = -0.02;   // crosshair on a chest partway out
      g.state = 'play'; for (let i = 0; i < 4; i++) g.updateCamera(1); g.state = 'probe';
      const md = g.meDraw(), px = md.x / CELL, py = md.y / CELL, z0 = md.z || 0, fx = Math.cos(g.yaw), fy = Math.sin(g.yaw);
      const k = g.engine.getRenderWidth() / (g.canvas.clientWidth || 1), r = g.canvas.getBoundingClientRect();
      const ray = g.scene.createPickingRay((g.xhairX - r.left) * k, (g.xhairY - r.top) * k, B.Matrix.Identity(), g.cam);
      const onRay = D => { for (let t = 0; t < 120; t += 0.02) { const x = ray.origin.x + ray.direction.x * t, y = -(ray.origin.z + ray.direction.z * t); if ((x - px) * fx + (y - py) * fy >= D) return { x, y, h: ray.origin.y + ray.direction.y * t - z0 }; } };
      let chestD = 14; for (let D = 3; D < 21; D += 0.25) { const q = onRay(D); if (q && q.h <= 1.8) { chestD = D; break; } }   // where the crosshair sits on a chest
      const put = (id, D, team) => { const q = onRay(D); g.puppets.set(id, { p: { root: { isEnabled: () => true, position: { x: q.x, y: z0, z: -q.y } } } }); g.infos.set(id, { team }); return q; };
      put(-1, chestD / 2, g.myTeam); const foe = put(-2, chestD, 1 - g.myTeam);
      g.state = 'play'; let sol = g.aimSolve(); g.state = 'probe';
      mate.push({ case: 'teammate in front of an enemy', aimAt: sol ? +Math.hypot(sol.x / CELL - px, sol.y / CELL - py).toFixed(1) : null, enemyAt: +Math.hypot(foe.x - px, foe.y - py).toFixed(1), ok: !!sol && Math.hypot(sol.x / CELL - foe.x, sol.y / CELL - foe.y) < 0.5 });
      g.puppets.delete(-2); g.infos.delete(-2);
      g.state = 'play'; sol = g.aimSolve(); g.state = 'probe';
      mate.push({ case: 'teammate in front, nothing behind', aimAt: sol ? +Math.hypot(sol.x / CELL - px, sol.y / CELL - py).toFixed(1) : null, enemyAt: null, ok: !sol || Math.hypot(sol.x / CELL - px, sol.y / CELL - py) > 7 });
      g.puppets.delete(-1); g.infos.delete(-1);
    }
    g.state = 'play';
    return { rows, mate };
  });
  console.table(out.rows); console.table(out.mate);
  const hips = out.rows.filter(r => !r.ads), ads = out.rows.filter(r => r.ads);
  console.log(`hip fire: ${hips.filter(r => r.hit).length}/${hips.length} distances hit · aiming: ${ads.filter(r => r.hit).length}/${ads.length} · teammate cases: ${out.mate.filter(m => m.ok).length}/${out.mate.length}`);
  const rayOk = out.rows.every(r => r.hit) && out.mate.every(m => m.ok);
  await b.close();
  // Then the live test: a real match, the real trigger, hits counted by the match itself.
  const live = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'aim-live.cjs'), BASE], { stdio: 'inherit' });
  process.exitCode = rayOk && live.status === 0 ? 0 : 1;
})();
