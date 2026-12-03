// Animated title screen: a squad of characters charging at the camera, firing darts under a
// 80s pop confetti, with the logo and a big PLAY button. Shown once when the game opens.
/* global BABYLON */
import { loadCharModels, buildModelPuppet } from './scene/charmodel.js';
import { toonMaterial, Kit } from './scene/materials.js';

const SQUAD = [
  { char: 'kai', gear: 'pistol', team: 0, x: 0, z: 0, s: 1.15 },
  { char: 'nova', gear: 'soaker', team: 0, x: -5.2, z: 3.2, s: 1 },
  { char: 'cole', gear: 'roller', team: 0, x: 5.2, z: 3.2, s: 1 },
  { char: 'zuri', gear: 'brush', team: 1, x: -10.5, z: 7, s: 0.95 },
  { char: 'jax', gear: 'tank', team: 1, x: 10.5, z: 7, s: 0.95 },
];
const COLORS = ['#38c6ff', '#ffd23f'];

export function showTitle({ onPlay, hat } = {}) {
  const el = document.createElement('div');
  el.id = 'title';
  el.innerHTML = `
    <canvas></canvas>
    <svg class="title-pop" viewBox="0 0 860 260" aria-hidden="true">
      <defs><pattern id="tpChk" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#fff"/><rect width="12" height="12" fill="#14062b"/><rect x="12" y="12" width="12" height="12" fill="#14062b"/></pattern></defs>
      <circle cx="150" cy="120" r="88" fill="#19e3d1" stroke="#14062b" stroke-width="8"/>
      <rect x="650" y="30" width="140" height="140" rx="6" fill="url(#tpChk)" stroke="#14062b" stroke-width="8" transform="rotate(12 720 100)"/>
      <path d="M40 40l40-70 40 70z" fill="#ffe14d" stroke="#14062b" stroke-width="7" transform="translate(0 150) rotate(-14 80 5)"/>
      <path d="M560 20q22-30 44 0t44 0" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
      <circle cx="810" cy="200" r="20" fill="#ff8a3d" stroke="#14062b" stroke-width="6"/>
    </svg><div class="title-splat a"></div><div class="title-splat b"></div><div class="title-splat c"></div>
    <div class="title-ui">
      <div class="title-logo"><span>SPLAT</span><span>PARTY</span></div>
      <div class="title-tag">SUN DOWN. TOYS UP. DARTS OUT.</div>
      <button class="title-play">▶ PLAY</button>
      <div class="title-sub">Free · Plays in your browser · 6 modes · Crew Clash, Hill Yeah, Hand-Me-Downs and more</div>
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

    // Ground: a glossy teal-and-violet checkerboard dance floor that scrolls toward the camera.
    const ground = B.MeshBuilder.CreateGround('g', { width: 120, height: 80 }, scene);
    const gt = new B.DynamicTexture('gt', { width: 512, height: 512 }, scene, true), g = gt.getContext();
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#2b0f5a' : '#19c9bd'; g.fillRect(x * 64, y * 64, 64, 64); }
    g.strokeStyle = 'rgba(20,6,43,.55)'; g.lineWidth = 3; for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    gt.update(); gt.wrapU = gt.wrapV = B.Texture.WRAP_ADDRESSMODE; gt.uScale = 6; gt.vScale = 4;
    const gm = new B.StandardMaterial('gm', scene); gm.diffuseTexture = gt; gm.emissiveTexture = gt; gm.emissiveColor = new B.Color3(0.92, 0.92, 0.95); gm.disableLighting = true;
    ground.material = gm; ground.position.z = 14;

    new B.DirectionalLight('d', new B.Vector3(-0.4, -1, 0.6), scene).intensity = 0.8;
    let squad = [];
    loadCharModels(scene, SQUAD.map(q => q.char), SQUAD.map(q => q.gear)).then(() => {
      if (closed) return;
      squad = SQUAD.map((q, i) => {
        const p = buildModelPuppet(scene, { char: q.char, teamColor: COLORS[q.team], gear: q.gear, id: 'T' + i, material: mat, hat: i === 0 ? hat : undefined });
        p.root.position.set(q.x, 0, q.z); p.root.scaling.setAll(q.s); p.root.rotation.y = Math.PI + (q.x ? -Math.sign(q.x) * 0.18 : 0);
        p.ring.setEnabled(false); p.anim('sprint', 1.15);
        return { p, q, ph: i * 1.3 };
      });
    }).catch(err => console.warn('title models unavailable', err));
    Kit.detail = prevDetail;

    // Foam darts flying toward (and past) the camera.
    const shots = [];
    const shotMats = COLORS.map((c, i) => { const m = new B.StandardMaterial('sm' + i, scene); m.emissiveColor = B.Color3.FromHexString(c); m.disableLighting = true; return m; });
    const tipMat = new B.StandardMaterial('tip', scene); tipMat.emissiveColor = B.Color3.FromHexString('#ff2e88'); tipMat.disableLighting = true;
    for (let i = 0; i < 26; i++) {
      const body = B.MeshBuilder.CreateCylinder('s' + i, { diameter: 0.26, height: 1.3, tessellation: 8 }, scene);
      body.rotation.x = Math.PI / 2; body.bakeCurrentTransformIntoVertices();
      const tip = B.MeshBuilder.CreateSphere('t' + i, { diameter: 0.4, segments: 6 }, scene); tip.position.z = 0.65; tip.material = tipMat; tip.parent = body;
      body.setEnabled(false); shots.push({ m: body, life: 0, v: new B.Vector3() });
    }
    let next = 0, t = 0, shotT = 0;
    const fire = () => {
      if (!squad.length) return;
      const s = squad[Math.floor(Math.random() * squad.length)], sh = shots[next++ % shots.length];
      sh.m.material = shotMats[s.q.team];
      sh.m.position.set(s.q.x + 0.7 * s.q.s, 3.1 * s.q.s, s.q.z - 1.2);
      sh.v.set((Math.random() - 0.5) * 7 - s.q.x * 0.25, 2.5 + Math.random() * 3.5, -(13 + Math.random() * 8));
      sh.life = 1.4; sh.m.setEnabled(true); sh.m.scaling.setAll(0.8 + Math.random() * 0.5);
    };

    const frame = () => {
      if (closed) return;
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000); t += dt;
      for (const { p, ph } of squad) { p.tilt.rotation.x = 0.12; p.tilt.position.y = 0; void ph; }
      shotT -= dt; if (shotT <= 0) { fire(); shotT = 0.09 + Math.random() * 0.12; }
      for (const sh of shots) {
        if (sh.life <= 0) continue;
        sh.life -= dt; sh.v.y -= 4 * dt;
        sh.m.position.addInPlace(sh.v.scale(dt)); sh.m.lookAt(sh.m.position.add(sh.v));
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
