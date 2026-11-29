// Animated title screen: a squad of characters charging at the camera, firing
// paint, with the logo and a big PLAY button. Shown once when the game opens.
/* global BABYLON */
import { buildPuppet } from './scene/puppet3d.js';
import { toonMaterial, Kit } from './scene/materials.js';

const SQUAD = [
  { char: 'kai', gear: 'pistol', team: 0, x: 0, z: 0, s: 1.15 },
  { char: 'nova', gear: 'soaker', team: 0, x: -5.2, z: 3.2, s: 1 },
  { char: 'cole', gear: 'roller', team: 0, x: 5.2, z: 3.2, s: 1 },
  { char: 'zuri', gear: 'brush', team: 1, x: -10.5, z: 7, s: 0.95 },
  { char: 'jax', gear: 'tank', team: 1, x: 10.5, z: 7, s: 0.95 },
];
const COLORS = ['#ff2fa0', '#c6ff00'];

export function showTitle({ onPlay, hat } = {}) {
  const el = document.createElement('div');
  el.id = 'title';
  el.innerHTML = `
    <canvas></canvas>
    <div class="title-splat a"></div><div class="title-splat b"></div><div class="title-splat c"></div>
    <div class="title-ui">
      <div class="title-logo"><span>SPLAT</span><span>PARTY</span></div>
      <div class="title-tag">THE PAINT WAR IS ON</div>
      <button class="title-play">▶ PLAY</button>
      <div class="title-sub">Free · Plays in your browser · 1v1, 2v2 and 4v4</div>
    </div>`;
  document.body.appendChild(el);
  const canvas = el.querySelector('canvas');
  let engine = null, raf = 0, closed = false;

  try {
    const B = BABYLON;
    engine = new B.Engine(canvas, true, { alpha: true, antialias: true });
    engine.setHardwareScalingLevel(Math.max(1, (window.devicePixelRatio || 1) > 1.5 ? 1 / 1.5 : 1));
    const scene = new B.Scene(engine);
    scene.clearColor = new B.Color4(0, 0, 0, 0);
    const cam = new B.FreeCamera('c', new B.Vector3(0, 5.2, -19), scene);
    cam.setTarget(new B.Vector3(0, 3.6, 0)); cam.fov = 0.75;
    new B.HemisphericLight('h', new B.Vector3(0.3, 1, -0.5), scene).intensity = 1;
    const prevDetail = Kit.detail; Kit.detail = 1.4;
    const mat = toonMaterial(scene, 'titleMat');

    // Ground: dark floor with big splats in both team colors.
    const ground = B.MeshBuilder.CreateGround('g', { width: 120, height: 80 }, scene);
    const gt = new B.DynamicTexture('gt', { width: 1024, height: 512 }, scene, true), g = gt.getContext();
    g.fillStyle = '#14141d'; g.fillRect(0, 0, 1024, 512);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const x = rnd() * 1024, y = rnd() * 512, r = 18 + rnd() * 46;
      g.fillStyle = COLORS[x < 512 ? 0 : 1]; g.globalAlpha = 0.9;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      for (let k = 0; k < 6; k++) { const a = rnd() * 7, d = r * (0.8 + rnd() * 0.7); g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.15 + rnd() * 0.25), 0, 7); g.fill(); }
    }
    g.globalAlpha = 1; gt.update();
    const gm = new B.StandardMaterial('gm', scene); gm.diffuseTexture = gt; gm.specularColor = new B.Color3(0.25, 0.25, 0.25); gm.emissiveColor = new B.Color3(0.25, 0.25, 0.25);
    ground.material = gm; ground.position.z = 14;

    const squad = SQUAD.map((q, i) => {
      const p = buildPuppet(scene, { char: q.char, teamColor: COLORS[q.team], gear: q.gear, id: 'T' + i, material: mat, hat: i === 0 ? hat : undefined });
      p.root.position.set(q.x, 0, q.z); p.root.scaling.setAll(q.s); p.root.rotation.y = Math.PI + (q.x ? -Math.sign(q.x) * 0.18 : 0);
      for (const m of [p.body, p.jawMesh, ...Object.values(p.limbs)]) if (m) { m.renderOutline = true; m.outlineWidth = 0.04; m.outlineColor = new B.Color3(0, 0, 0); }
      return { p, q, ph: i * 1.3 };
    });
    Kit.detail = prevDetail;

    // Paint shots flying toward (and past) the camera.
    const shots = [];
    const shotMats = COLORS.map((c, i) => { const m = new B.StandardMaterial('sm' + i, scene); m.emissiveColor = B.Color3.FromHexString(c); m.disableLighting = true; return m; });
    for (let i = 0; i < 26; i++) {
      const m = B.MeshBuilder.CreateSphere('s' + i, { diameter: 0.55, segments: 6 }, scene);
      m.setEnabled(false); shots.push({ m, life: 0, v: new B.Vector3() });
    }
    let next = 0, t = 0, shotT = 0;
    const fire = () => {
      const s = squad[Math.floor(Math.random() * squad.length)], sh = shots[next++ % shots.length];
      sh.m.material = shotMats[s.q.team];
      sh.m.position.set(s.q.x + 0.7 * s.q.s, 3.1 * s.q.s, s.q.z - 1.2);
      sh.v.set((Math.random() - 0.5) * 7 - s.q.x * 0.25, 2.5 + Math.random() * 3.5, -(13 + Math.random() * 8));
      sh.life = 1.4; sh.m.setEnabled(true); sh.m.scaling.setAll(0.7 + Math.random() * 0.9);
    };

    const frame = () => {
      if (closed) return;
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000); t += dt;
      for (const { p, ph } of squad) {
        const w = t * 9 + ph, s = Math.sin(w), c = Math.cos(w), L = p.limbs;
        p.tilt.position.y = Math.abs(s) * 0.3; p.tilt.rotation.x = 0.2; p.tilt.rotation.z = s * 0.06; p.tilt.rotation.y = c * 0.16;
        if (L.footL) { L.footL.rotation.x = s * 0.95; L.footL.position.y = Math.max(0, -s) * 0.3; }
        if (L.footR) { L.footR.rotation.x = -s * 0.95; L.footR.position.y = Math.max(0, s) * 0.3; }
        if (L.shinL) L.shinL.rotation.x = 0.22 + 1.3 * Math.max(0, -c);
        if (L.shinR) L.shinR.rotation.x = 0.22 + 1.3 * Math.max(0, c);
        if (L.armL) L.armL.rotation.x = -s * 0.9;
        if (L.foreL) L.foreL.rotation.x = -1.1 - 0.3 * s;
        if (L.armR) L.armR.rotation.x = -0.25 - 0.12 * Math.abs(Math.sin(t * 20 + ph));
        if (L.head) L.head.rotation.x = -0.1 + Math.sin(w * 2) * 0.03;
        p.jawPivot.rotation.x = 0.25 + 0.2 * Math.abs(Math.sin(t * 6 + ph));
      }
      shotT -= dt; if (shotT <= 0) { fire(); shotT = 0.09 + Math.random() * 0.12; }
      for (const sh of shots) {
        if (sh.life <= 0) continue;
        sh.life -= dt; sh.v.y -= 9 * dt;
        sh.m.position.addInPlace(sh.v.scale(dt));
        if (sh.life <= 0 || sh.m.position.y < 0.1) { sh.life = 0; sh.m.setEnabled(false); }
      }
      // The floor scrolls so the squad looks like it's charging forward; the camera sways.
      gt.vOffset = (t * 0.22) % 1;
      cam.position.x = Math.sin(t * 0.5) * 1.6; cam.position.y = 5.2 + Math.sin(t * 0.8) * 0.25;
      cam.setTarget(new B.Vector3(0, 3.6, 0));
      scene.render();
      raf = requestAnimationFrame(frame);
    };
    const resize = () => engine.resize();
    window.addEventListener('resize', resize);
    el._cleanup = () => { window.removeEventListener('resize', resize); cancelAnimationFrame(raf); scene.dispose(); engine.dispose(); };
    raf = requestAnimationFrame(frame);
  } catch (err) {
    console.warn('title scene unavailable', err);      // the logo and PLAY button still work without 3D
  }

  const close = () => {
    if (closed) return; closed = true;
    el.classList.add('out');
    setTimeout(() => { try { el._cleanup?.(); } catch { /* ignore */ } el.remove(); }, 450);
    onPlay?.();
  };
  el.querySelector('.title-play').addEventListener('click', close);
  const key = e => { if (e.key === 'Enter' || e.key === ' ') { window.removeEventListener('keydown', key); close(); } };
  window.addEventListener('keydown', key);
  return close;
}
