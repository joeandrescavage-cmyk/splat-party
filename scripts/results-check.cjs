// Results screen check (Round 13, E4): ends a Practice match early at phone portrait/landscape, tablet
// and desktop sizes, and checks the countdown starts at 30, Stay here stops it, and the winner, the
// score and Play Again are all on screen without scrolling. Screenshots go to the folder given.
//   node scripts/results-check.cjs [outDir] [baseUrl]   (server must be running)
const { chromium } = require('playwright');
const S = process.argv[2] || '.', BASE = process.argv[3] || 'http://127.0.0.1:3000';
let bad = 0;
(async () => {
  const b = await chromium.launch();
  for (const [name, vp, touch] of [['phone-portrait', { width: 375, height: 667 }, true], ['phone-landscape', { width: 667, height: 375 }, true], ['tablet', { width: 768, height: 1024 }, true], ['desktop', { width: 1280, height: 720 }, false]]) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => console.log('ERR', e.message));
    await pg.addInitScript(() => { localStorage.setItem('sp_trained', 'true'); localStorage.setItem('sp_played', '5'); localStorage.setItem('sp_age_asked', '1'); localStorage.setItem('sp_quality', '"low"'); });
    await pg.goto(BASE + '/'); await pg.waitForTimeout(1800);
    await pg.evaluate(() => document.querySelector('.title-play')?.click()); await pg.waitForTimeout(700);
    await pg.evaluate(() => document.querySelector('#btn-practice').click()); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const f = document.querySelector('#pf'); f.requestSubmit(); });
    await pg.waitForFunction(() => window.__splatGame?.state === 'play', null, { timeout: 40000 });
    await pg.evaluate(() => { const m = window.__splatPractice.match; m.duration = m.tick + 3; });
    await pg.waitForFunction(() => !document.querySelector('#results').classList.contains('hidden'), null, { timeout: 30000 });
    await pg.waitForTimeout(1500);
    const r = await pg.evaluate(() => {
      const vis = id => { const e = document.querySelector(id); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight && r.height > 0 }; };
      return { again: vis('#res-again'), home: vis('#res-home'), cd: document.querySelector('#res-cd b')?.textContent, verdict: vis('.verdict h1'), score: vis('.final-score'), scrollY: scrollY };
    });
    const okv = r.again?.inView && r.verdict?.inView && r.score?.inView && r.scrollY === 0 && Number(r.cd) >= 28;
    if (!okv) bad++;
    console.log(okv ? '  ✓' : '  ✗', name, JSON.stringify(r));
    await pg.screenshot({ path: `${S}/results-${name}.png` });
    if (name === 'phone-portrait') {
      await pg.waitForTimeout(2100); const c2 = await pg.evaluate(() => document.querySelector('#res-cd b')?.textContent);
      await pg.evaluate(() => document.querySelector('#res-stay').click()); await pg.waitForTimeout(2200);
      const st = await pg.evaluate(() => ({ text: document.querySelector('#res-cd')?.innerText, still: !document.querySelector('#results').classList.contains('hidden') }));
      const okc = Number(c2) < 29 && /Staying/.test(st.text) && st.still; if (!okc) bad++;
      console.log(okc ? '  ✓' : '  ✗', 'countdown ticks down; Stay here stops it', c2, JSON.stringify(st));
    }
    await ctx.close();
  }
  await b.close();
  console.log(bad ? bad + ' check(s) failed' : 'Results screen checks passed');
  process.exitCode = bad ? 1 : 0;
})();
