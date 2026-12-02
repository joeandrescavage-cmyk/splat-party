// The dog judges in 3D (Kenney "Cube Pets", CC0): a big white one and a smaller brown one, each
// with a team flag. Mounted on a small transparent canvas above the result bar, in the match and
// on the results screen. If 3D can't start, the drawn dogs underneath simply stay visible.
/* global BABYLON */
import { shine } from './scene/charmodel.js';
const BASE = new URL('../models/pets/', import.meta.url).href;

/** A cream-white copy of the pets' color sheet: browns and oranges become white-lab fur. */
function whiteSheet(scene) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i] / 255, gg = p[i + 1] / 255, b = p[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
        let h = 0; if (mx !== mn) { h = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4; h *= 60; if (h < 0) h += 360; }
        if (sat > 0.22 && h > 8 && h < 55 && l > 0.14) {              // fur
          const v = Math.min(1, 0.80 + (l - 0.45) * 0.45);
          p[i] = 250 * v; p[i + 1] = 244 * v; p[i + 2] = 230 * v;
        }
      }
      g.putImageData(d, 0, 0);
      const t = new BABYLON.DynamicTexture('labSheet', c, scene, false); t.update(false);
      t.wrapU = t.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
      resolve(t);
    };
    img.onerror = () => resolve(null);
    img.src = BASE + 'Textures/colormap.png';
  });
}

/**
 * Put the judges on a canvas. colors = [left team, right team].
 * Returns { set(state), ready, dispose } where state is 'suspense', 'l', 'r' or 'tie'.
 */
export function mountJudges(canvas, colors, { onReady } = {}) {
  const B = BABYLON;
  let engine, scene, state = 'suspense', since = (window.__splatNow ?? performance.now()), disposed = false;
  const dogs = [];
  const api = {
    set(s) { if (s !== state) { state = s; since = (window.__splatNow ?? performance.now()); for (const d of dogs) d.play(s); } },
    dispose() { disposed = true; try { scene?.dispose(); engine?.dispose(); } catch { /* ignore */ } },
  };
  try {
    engine = new B.Engine(canvas, true, { alpha: true, antialias: true, premultipliedAlpha: false });
    engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0, 0, 0, 0);
    const cam = new B.FreeCamera('jc', new B.Vector3(0, 2.0, -6.6), scene);
    cam.setTarget(new B.Vector3(0, 1.2, 0)); cam.fov = 0.5;
    new B.HemisphericLight('jh', new B.Vector3(0.2, 1, -0.4), scene).intensity = 1.25;
    const sun = new B.DirectionalLight('jd', new B.Vector3(-0.4, -1, 0.7), scene); sun.intensity = 0.9;

    const flagFor = (color, side) => {
      // A pole held at the dog's outer side, with a swallow-tailed flag.
      const pivot = new B.TransformNode('fp', scene);
      const pole = B.MeshBuilder.CreateCylinder('pole', { diameter: 0.09, height: 1.9, tessellation: 8 }, scene);
      const pm = new B.StandardMaterial('polem', scene); pm.diffuseColor = new B.Color3(0.54, 0.41, 0.24); pole.material = pm;
      pole.parent = pivot; pole.position.y = 0.95;
      const flag = B.MeshBuilder.CreatePlane('flag', { width: 1.25, height: 0.8, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      const fm = new B.StandardMaterial('flagm', scene); fm.emissiveColor = B.Color3.FromHexString(color).scale(0.75); fm.diffuseColor = B.Color3.FromHexString(color); fm.specularColor = B.Color3.Black(); fm.backFaceCulling = false;
      flag.material = fm; flag.parent = pivot; flag.position.set(side * 0.66, 1.5, 0);
      return { pivot, flag };
    };

    Promise.all([B.SceneLoader.LoadAssetContainerAsync(BASE, 'animal-dog.glb', scene), whiteSheet(scene)]).then(([ct, sheet]) => {
      if (disposed) return;
      for (const m of ct.materials) shine(m, scene);           // same glossy toy finish as the characters
      const make = (i, x, size, white) => {
        const inst = ct.instantiateModelsToScene(n => `${n}_j${i}`, true);
        const root = inst.rootNodes[0], holder = new B.TransformNode('dog' + i, scene);
        root.parent = holder; holder.position.x = x; holder.scaling.setAll(size);
        if (white && sheet) for (const m of root.getChildMeshes(false)) if (m.material) { m.material.albedoTexture = sheet; m.material.albedoColor = new B.Color3(0.86, 0.86, 0.88); m.material.environmentIntensity = 0.5; }   // white fur: softer shine so it keeps its shading
        const groups = {}; for (const g of inst.animationGroups) { g.stop(); groups[g.name.replace(`_j${i}`, '')] = g; g.enableBlending = true; g.blendingSpeed = 0.1; }
        let cur = null;
        const anim = (name, speed = 1) => { const g = groups[name] || groups.idle; if (!g || g === cur) return; cur?.stop(); g.start(true, speed); cur = g; };
        const side = i === 0 ? -1 : 1;
        const fl = flagFor(colors[i], side); fl.pivot.parent = holder; fl.pivot.position.set(side * 0.62, 0.1, -0.1);
        const d = { holder, fl, side, size, anim, i,
          play(s) { const win = s === 'tie' || (s === 'l' && i === 0) || (s === 'r' && i === 1); anim(s === 'suspense' ? 'idle' : win ? 'dance' : 'gesture-negative', win ? 1.25 : 1); } };
        d.play(state); dogs.push(d);
      };
      make(0, -2.1, 1.45, true);       // the big white lab
      make(1, 2.1, 1.0, false);        // the smaller pup
      onReady?.();
    }).catch(err => console.warn('3D judges unavailable', err));

    engine.runRenderLoop(() => {
      if (disposed) return;
      // The canvas starts hidden; once it has a real size, match the drawing buffer to it.
      if (canvas.clientWidth && Math.abs(canvas.clientWidth * (1 / engine.getHardwareScalingLevel()) - canvas.width) > 2) engine.resize();
      const t = (window.__splatNow ?? performance.now()) / 1000, since2 = ((window.__splatNow ?? performance.now()) - since) / 1000;
      for (const d of dogs) {
        const win = state === 'tie' || (state === 'l' && d.i === 0) || (state === 'r' && d.i === 1), decided = state !== 'suspense';
        // Where to look: back and forth while thinking, then both toward the winner.
        const want = !decided ? Math.sin(t * 2.6 + d.i * 1.3) * 0.45 : state === 'tie' ? d.side * -0.25 : (state === 'l' ? 0.75 : -0.75);
        d.yaw = (d.yaw || 0) + (want - (d.yaw || 0)) * 0.16;
        d.holder.rotation.y = Math.PI + d.yaw;                         // the models face away by default: turn them to the camera
        const hop = decided && win ? Math.abs(Math.sin(since2 * 7)) * 0.34 : !decided ? Math.abs(Math.sin(t * 5 + d.i * 2)) * 0.05 : 0;
        d.holder.position.y = hop * d.size;
        // The flag: twitching low while thinking; the winner's flies and waves, the other droops.
        const tilt = !decided ? d.side * (0.9 + Math.sin(t * 9 + d.i) * 0.08) : win ? d.side * 0.08 + Math.sin(since2 * 9) * 0.22 : d.side * 1.0;
        d.fl.pivot.rotation.z += (tilt - d.fl.pivot.rotation.z) * 0.2;      // lean outward when lowered
        d.fl.flag.rotation.y = Math.sin(t * 7 + d.i) * (win && decided ? 0.5 : 0.2);
      }
      scene.render();
    });
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    const disp = api.dispose; api.dispose = () => { window.removeEventListener('resize', onResize); disp(); };
  } catch (err) { console.warn('3D judges unavailable', err); }
  return api;
}
