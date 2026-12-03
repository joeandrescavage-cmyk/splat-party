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
  await pg.waitForFunction(() => window.__splatGame?.state === 'play' && window.__splatGame.havePos, null, { timeout: 30000 });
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
        g.puppets.set(-1, tgt);
        g.state = 'play'; const inp = g.readInput(); g.state = 'probe';
        g.puppets.delete(-1);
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
    g.state = 'play';
    return rows;
  });
  console.table(out);
  const hips = out.filter(r => !r.ads), ads = out.filter(r => r.ads);
  console.log(`hip fire: ${hips.filter(r => r.hit).length}/${hips.length} distances hit · aiming: ${ads.filter(r => r.hit).length}/${ads.length}`);
  await b.close();
})();
