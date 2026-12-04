// After a match: the top three players on a podium (2nd, 1st, 3rd), using their own characters,
// hats and team colors. Drawn on a small see-through canvas on the results screen.
/* global BABYLON */
import { loadCharModels, buildModelPuppet } from './scene/charmodel.js';
import { toonMaterial } from './scene/materials.js';
import { ITEMS as SHOP_ITEMS } from '/shared/shop.js';

/**
 * places: up to 3 of { char, hat, outfit, main, color } in finishing order (1st first).
 * Returns a function that tears it down.
 */
export function mountPodium(canvas, places) {
  const B = BABYLON;
  let engine, scene, disposed = false;
  try {
    engine = new B.Engine(canvas, true, { alpha: true, antialias: true, premultipliedAlpha: false });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0, 0, 0, 0);
    const cam = new B.FreeCamera('pc', new B.Vector3(0, 6.2, -17), scene);
    cam.setTarget(new B.Vector3(0, 4.2, 0)); cam.fov = 0.62;
    new B.HemisphericLight('ph', new B.Vector3(0.2, 1, -0.5), scene).intensity = 1.15;
    const sun = new B.DirectionalLight('pd', new B.Vector3(-0.4, -1, 0.6), scene); sun.intensity = 0.8;
    const mat = toonMaterial(scene, 'podMat');
    // Steps: 2nd on the left, 1st in the middle (tallest), 3rd on the right.
    const slots = [{ x: 0, h: 2.6, n: 1 }, { x: -5.2, h: 1.8, n: 2 }, { x: 5.2, h: 1.1, n: 3 }];
    const stepMat = new B.StandardMaterial('stepMat', scene); stepMat.diffuseColor = new B.Color3(0.13, 0.15, 0.24); stepMat.specularColor = new B.Color3(0.25, 0.25, 0.3);
    const trims = ['#ffd23f', '#d6dbe6', '#e3965a'];
    slots.forEach((sl, i) => {
      const box = B.MeshBuilder.CreateBox('step' + i, { width: 4.6, height: sl.h, depth: 4 }, scene);
      box.position.set(sl.x, sl.h / 2, 0); box.material = stepMat;
      const trim = B.MeshBuilder.CreateBox('trim' + i, { width: 4.7, height: 0.22, depth: 4.1 }, scene);
      const tm = new B.StandardMaterial('trimm' + i, scene); tm.emissiveColor = B.Color3.FromHexString(trims[i]); tm.disableLighting = true; trim.material = tm;
      trim.position.set(sl.x, sl.h - 0.11, 0);
      // The place number on the front, drawn on a little texture.
      const t = new B.DynamicTexture('num' + i, { width: 128, height: 128 }, scene, true), c = t.getContext();
      c.clearRect(0, 0, 128, 128); c.fillStyle = trims[i]; c.font = '900 96px Outfit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(sl.n), 64, 70); t.update(); t.hasAlpha = true;
      const num = B.MeshBuilder.CreatePlane('numP' + i, { width: 1.5, height: 1.5 }, scene);
      const nm = new B.StandardMaterial('numm' + i, scene); nm.diffuseTexture = t; nm.emissiveTexture = t; nm.opacityTexture = t; nm.disableLighting = true; num.material = nm;
      num.position.set(sl.x, Math.max(0.8, sl.h / 2), -2.03);
    });
    const faces = [];
    const list = places.slice(0, 3);
    loadCharModels(scene, list.map(p => p.char), list.map(p => p.main)).then(() => {
      if (disposed) return;
      list.forEach((pl, i) => {
        const sl = slots[i];
        const p = buildModelPuppet(scene, { char: pl.char, teamColor: pl.color, gear: pl.main, id: 'POD' + i, material: mat, hat: pl.hat, wrap: pl.wrap, recolor: SHOP_ITEMS['outfit:' + pl.outfit]?.colors });
        p.ring.setEnabled(false);
        p.root.position.set(sl.x, sl.h, 0); p.root.rotation.y = Math.PI + (i === 1 ? 0.25 : i === 2 ? -0.25 : 0);
        p.root.scaling.setAll(i === 0 ? 0.95 : 0.85);
        p.anim(i === 0 ? 'emote-yes' : 'idle', i === 0 ? 1.1 : 1);
        p.face?.set(i === 0 ? 'cheer' : 'idle'); faces.push(p.face);
      });
    }).catch(err => console.warn('podium models unavailable', err));
    engine.runRenderLoop(() => { if (disposed) return; for (const f of faces) f?.tick(engine.getDeltaTime() / 1000); scene.render(); });
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return () => { disposed = true; window.removeEventListener('resize', onResize); try { scene.dispose(); engine.dispose(); } catch { /* ignore */ } };
  } catch (err) {
    console.warn('podium unavailable', err);
    return () => {};
  }
}
