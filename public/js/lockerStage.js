// The Locker's 3D stage: your character, big, on a glossy paint-splashed podium.
// Drag to spin (it turns slowly by itself when left alone). `show(look)` swaps in a
// new look (character, gear, hat, outfit) for equipping or trying things on.
/* global BABYLON */
import { loadCharModels, buildModelPuppet } from './scene/charmodel.js';
import { toonMaterial } from './scene/materials.js';
import { ITEMS } from '/shared/shop.js';

export function mountLockerStage(canvas, { team = '#ff2fa0', accent = '#c6ff00' } = {}) {
  const B = BABYLON;
  let engine, scene, disposed = false;
  try {
    engine = new B.Engine(canvas, true, { alpha: true, antialias: true, premultipliedAlpha: false });
    engine.setHardwareScalingLevel(1 / Math.min(1.5, window.devicePixelRatio || 1));
    scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0, 0, 0, 0);
    const cam = new B.ArcRotateCamera('lc', -Math.PI / 2, 1.36, 17.5, new B.Vector3(0, 2.6, 0), scene);
    cam.fov = 0.62;
    new B.HemisphericLight('lh', new B.Vector3(0.3, 1, -0.5), scene).intensity = 1.05;
    new B.DirectionalLight('ld', new B.Vector3(-0.4, -1, 0.6), scene).intensity = 0.85;
    const mat = toonMaterial(scene, 'lockMat');

    // Podium: glossy disc with paint splats, plus a glowing ring in the rarity color.
    const pod = B.MeshBuilder.CreateCylinder('lpod', { diameter: 8, height: 0.6, tessellation: 48 }, scene);
    pod.position.y = -0.3;
    const pt = new B.DynamicTexture('lpt', { width: 512, height: 512 }, scene, true), g = pt.getContext();
    g.fillStyle = '#17172a'; g.fillRect(0, 0, 512, 512);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 14; i++) {
      const x = 256 + (rnd() - 0.5) * 360, y = 256 + (rnd() - 0.5) * 360, r = 24 + rnd() * 56;
      g.fillStyle = i % 3 ? team : accent; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      for (let k = 0; k < 5; k++) { const a = rnd() * 7; g.beginPath(); g.arc(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, r * 0.28, 0, 7); g.fill(); }
    }
    pt.update();
    const pm = new B.StandardMaterial('lpm', scene); pm.diffuseTexture = pt; pm.emissiveColor = new B.Color3(0.35, 0.35, 0.35); pm.specularPower = 64;
    pod.material = pm;
    const ring = B.MeshBuilder.CreateTorus('lring', { diameter: 8.6, thickness: 0.2, tessellation: 64 }, scene);
    const rm = new B.StandardMaterial('lrm', scene); rm.emissiveColor = B.Color3.FromHexString(accent); rm.disableLighting = true; ring.material = rm;
    ring.position.y = 0.02;

    // Confetti burst when something is equipped.
    const confetti = [];
    const burst = hex => {
      for (let i = 0; i < 26; i++) {
        const m = B.MeshBuilder.CreateBox('cf', { size: 0.22 }, scene);
        const cm = new B.StandardMaterial('cfm', scene); cm.emissiveColor = B.Color3.FromHexString(i % 3 ? hex : '#ffffff'); cm.disableLighting = true; m.material = cm;
        const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 4;
        m.position.set(0, 4, 0);
        confetti.push({ m, v: new B.Vector3(Math.cos(a) * s, 6 + Math.random() * 6, Math.sin(a) * s * 0.6), life: 1.4 });
      }
    };

    // Drag to spin.
    let spin = 0, vel = 0, dragging = false, lastX = 0, idle = 0;
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture?.(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; vel = dx * 0.012; spin += vel; idle = 0; });
    const up = () => { dragging = false; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

    let pup = null, token = 0, t = 0, bounce = 0, pose = 'idle';
    const show = (look, { celebrate = false, rarity = null } = {}) => {
      const my = ++token;
      if (rarity) rm.emissiveColor = B.Color3.FromHexString(rarity);
      loadCharModels(scene, [look.char], [look.main]).then(() => {
        if (disposed || my !== token) return;
        const old = pup;
        pup = buildModelPuppet(scene, { char: look.char, teamColor: team, gear: look.main, id: 'L' + my, material: mat,
          hat: look.hat || null, recolor: look.outfit ? ITEMS['outfit:' + look.outfit]?.colors : undefined, pet: look.pet || null, petSide: -1 });
        pup.ring.setEnabled(false);
        old?.dispose();
        pose = celebrate ? 'emote-yes' : 'idle';
        pup.anim(pose);
        if (celebrate) { bounce = 1; burst(rarity || accent); setTimeout(() => { if (pup && my === token) { pose = 'idle'; pup.anim('idle'); } }, 1600); }
      }).catch(err => console.warn('locker stage', err));
    };

    engine.runRenderLoop(() => {
      if (disposed) return;
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000); t += dt; idle += dt;
      if (!dragging) { vel *= 0.92; spin += vel; if (idle > 2.5) spin += dt * 0.35; }
      if (pup) {
        pup.root.rotation.y = Math.PI + spin;
        bounce = Math.max(0, bounce - dt * 2.2);
        const s = 1 + Math.sin(bounce * Math.PI * 3) * bounce * 0.08;
        pup.root.scaling.set(s, 2 - s, s);
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i]; c.life -= dt; c.v.y -= 18 * dt;
        c.m.position.addInPlace(c.v.scale(dt)); c.m.rotation.x += dt * 6; c.m.rotation.z += dt * 4;
        if (c.life <= 0) { c.m.material.dispose(); c.m.dispose(); confetti.splice(i, 1); }
      }
      ring.scaling.setAll(1 + Math.sin(t * 2.2) * 0.015);
      scene.render();
    });
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return {
      show,
      dispose() { disposed = true; window.removeEventListener('resize', onResize); try { scene.dispose(); engine.dispose(); } catch { /* ignore */ } },
    };
  } catch (err) {
    console.warn('locker stage unavailable', err);
    return { show() {}, dispose() {} };
  }
}
