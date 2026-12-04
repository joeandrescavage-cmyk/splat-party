// Renders a head-and-shoulders portrait of every kid for the locker cards.
// Needs the game server running locally:  PORT=8123 node server/index.js
// then:  node tools/kids/portraits.cjs   (writes public/img/portraits/<char>.png)
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, '../../public/img/portraits/');
const CHARS = ['kai', 'finn', 'jax', 'nova', 'zuri', 'luna', 'rook'];   // the playable cast (ROSTER in shared/config.js)
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('err', e.message));
  await p.goto(`http://localhost:${process.env.PORT || 8123}/`); await p.waitForTimeout(1500);
  for (const c of CHARS) {
    await p.evaluate(async (c) => {
      document.querySelectorAll('link[rel=stylesheet],style').forEach(x => x.remove());
      document.body.innerHTML = '<canvas id="tc" width="256" height="256" style="position:fixed;inset:0;width:256px;height:256px;z-index:99999;background:transparent"></canvas>';
      document.documentElement.style.background = document.body.style.background = 'transparent';
      const B = BABYLON, cm = await import('/js/scene/charmodel.js'), mats = await import('/js/scene/materials.js');
      const e = new B.Engine(document.getElementById('tc'), true, { alpha: true, preserveDrawingBuffer: true }), s = new B.Scene(e);
      s.clearColor = new B.Color4(0, 0, 0, 0);
      mats.Kit.charDetail = 1;                                   // full kit and face in the portrait
      const cam = new B.ArcRotateCamera('c', -Math.PI / 2 - 0.35, 1.42, 8.6, new B.Vector3(0, 4.35, 0), s); cam.fov = 0.6;
      new B.HemisphericLight('h', new B.Vector3(0.2, 1, -0.6), s).intensity = 1.0;
      new B.DirectionalLight('d', new B.Vector3(-0.5, -0.6, 0.8), s).intensity = 1.1;
      await cm.loadCharModels(s, [c], ['pistol']);
      const pp = cm.buildModelPuppet(s, { char: c, teamColor: '#ff2e88', gear: 'pistol', id: 'P', material: mats.toonMaterial(s, 'tm') });
      pp.root.rotation.y = Math.PI; pp.anim('idle');
      for (const m of s.meshes) if (/^tri|^ring|ring/i.test(m.name)) m.setEnabled(false);
      pp.ring?.setEnabled(false);
      e.runRenderLoop(() => s.render());
      await new Promise(r => setTimeout(r, 1800));
      window.__e = e;
    }, c);
    await p.locator('#tc').screenshot({ path: OUT + c + '.png', omitBackground: true });
    await p.evaluate(() => window.__e.dispose());
    console.log('wrote', c);
  }
  await b.close();
})();
