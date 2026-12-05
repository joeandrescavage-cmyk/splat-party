// First match on a phone: the three coach lessons each finish by doing the thing, and never come back.
//   node scripts/coach-check.cjs [outDir] [baseUrl]     (server must be running)
const { chromium } = require('playwright');
const OUT = process.argv[2] || '', BASE = process.argv[3] || 'http://127.0.0.1:3000';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => { localStorage.setItem('sp_trained', 'true'); localStorage.setItem('sp_age_asked', '1'); });
  const start = async () => {
    await pg.goto(BASE + '/'); await pg.waitForTimeout(1500);
    await pg.evaluate(() => document.querySelector('.title-play')?.click()); await pg.waitForTimeout(600);
    await pg.evaluate(() => document.querySelector('#btn-practice').click()); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const f = document.querySelector('#pf'); f.querySelector('[name=mode]').value = 'soak'; f.querySelector('[name=stage]').value = 'warehouse'; f.requestSubmit(); });
    await pg.waitForFunction(() => window.__splatGame?.state === 'play' && window.__splatGame.havePos, null, { timeout: 120000 });
    await pg.evaluate(() => { const M = window.__splatPractice.match, me = M.players[0]; const dmg = M.damage.bind(M); M.damage = (t, ...a) => t === me ? false : dmg(t, ...a); });   // nobody tags the learner mid-test
  };
  const cdp = await ctx.newCDPSession(pg);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const drag = async (x0, y0, x1, y1, ms) => { await touch('touchStart', [[x0, y0]]); const n = Math.max(6, ms / 120 | 0); for (let i = 1; i <= n; i++) { await touch('touchMove', [[x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]]); await pg.waitForTimeout(ms / n); } };
  const step = () => pg.evaluate(() => document.querySelector('#hud').dataset.coach || null);
  const waitStep = id => pg.waitForFunction(v => (document.querySelector('#hud').dataset.coach || null) === v, id, { timeout: 60000 });
  const shot = async n => { if (OUT) await pg.screenshot({ path: `${OUT}/coach-${n}.png` }); };
  const fails = [];
  await start();
  await pg.touchscreen.tap(430, 60); await pg.waitForTimeout(400);
  await waitStep('look'); await pg.waitForTimeout(700); await shot('1-look');
  const vis = c => pg.evaluate(c => { const e = document.querySelector('.touch .' + c); return !!e && getComputedStyle(e).display !== 'none'; }, c);
  if (await vis('sub') || await vis('spc') || await vis('dsh')) fails.push('extra buttons showing during the first lesson');
  for (let i = 0; i < 6 && await step() === 'look'; i++) { await drag(380, 220, 600, 220, 900); await touch('touchEnd', []); await pg.waitForTimeout(300); }
  await waitStep('move').catch(() => fails.push('looking around did not finish the first lesson')); await pg.waitForTimeout(500); await shot('2-move');
  await drag(110, 270, 110, 200, 600); await pg.waitForTimeout(6000); await touch('touchEnd', []);
  await waitStep('fire').catch(() => fails.push('walking did not finish the second lesson')); await pg.waitForTimeout(500); await shot('3-fire');
  // Hold FIRE (works whether or not auto-fire has anyone to aim at).
  const fb = await pg.evaluate(() => { const r = document.querySelector('.touch .fire').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await touch('touchStart', [fb]); await pg.waitForTimeout(9000); await touch('touchEnd', []);
  await waitStep(null).catch(() => fails.push('shooting did not finish the third lesson'));
  await pg.waitForTimeout(600); await shot('4-after');
  if (await pg.evaluate(() => localStorage.getItem('sp_coach')) !== '1') fails.push('coach not remembered as done');
  if (await pg.evaluate(() => !!document.querySelector('.coach'))) fails.push('coach still on screen after finishing');
  if (!await vis('dsh')) fails.push('Rush button missing after the coach');
  // Second match: no coach.
  await start(); await pg.touchscreen.tap(430, 60); await pg.waitForTimeout(2500);
  if (await pg.evaluate(() => !!document.querySelector('.coach'))) fails.push('coach came back in the second match');
  if (errs.length) fails.push('page errors: ' + errs.join(' | '));
  console.log(fails.length ? 'COACH FAIL\n  ' + fails.join('\n  ') : 'coach ok: look, move, fire each finish by doing; gone in match two');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
