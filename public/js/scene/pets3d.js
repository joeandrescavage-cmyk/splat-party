// Cube Pets (Kenney "Cube Pets", CC0): a little animal that trots after its kid.
// Just for looks. Each pet runs its own follow logic every frame, so any scene that
// builds a puppet with a pet gets a following pet for free (Locker, menu, podium, match).
/* global BABYLON */
const B = BABYLON;
const BASE = new URL('../../models/pets/', import.meta.url).href;

export const PETS = ['dog', 'cat', 'bunny', 'fox', 'panda', 'penguin', 'chick', 'pig', 'koala', 'monkey', 'lion', 'tiger',
  'elephant', 'giraffe', 'deer', 'cow', 'hog', 'beaver', 'bee', 'parrot', 'crab', 'fish', 'caterpillar', 'polar'];
const SIZE = 1.3;                    // model units -> game units (a pet comes up to the kid's knee or so)
const SIDE = 2.3, BACK = 1.6;        // where it likes to be: beside and a step behind its kid

/** Load pet models into a scene (once each). */
export function loadPets(scene, names = []) {
  scene._pets ||= {};
  return Promise.all([...new Set(names)].filter(n => PETS.includes(n)).map(n =>
    scene._pets[n] ||= B.SceneLoader.LoadAssetContainerAsync(BASE, `animal-${n}.glb`, scene).then(ct => {
      for (const g of ct.animationGroups) g.stop();
      for (const m of ct.materials) { if ('metallic' in m) { m.metallic = 0; m.roughness = 0.38; } }
      return ct;
    })));
}

/**
 * A pet that follows `owner` (a TransformNode). Returns { node, dispose } or null when the
 * model isn't loaded yet. `side` is 1 (kid's right) or -1 (left).
 */
export async function makePet(scene, name, owner, { id = '', side = 1 } = {}) {
  if (!PETS.includes(name)) return null;
  await loadPets(scene, [name]);
  const ct = await scene._pets[name];
  if (owner.isDisposed()) return null;
  const node = new B.TransformNode('pet' + id, scene);
  const inst = ct.instantiateModelsToScene(n => `${n}_pet${id}`, false);
  const model = inst.rootNodes[0];
  model.parent = node; model.rotationQuaternion = null; model.rotation.set(0, 0, 0); model.scaling.setAll(SIZE);
  const groups = {}; for (const g of inst.animationGroups) { g.stop(); groups[g.name.replace(`_pet${id}`, '')] = g; g.enableBlending = true; g.blendingSpeed = 0.1; }
  let cur = null;
  const play = (n, speed = 1) => { const g = groups[n] || groups.idle; if (!g) return; if (g !== cur) { cur?.stop(); g.start(true, speed); cur = g; } else g.speedRatio = speed; };
  play('idle');

  // Start where it wants to be, then chase that spot.
  const tmp = new B.Vector3(), fwd = new B.Vector3(), want = new B.Vector3();
  const target = () => {
    owner.computeWorldMatrix(true);
    const p = owner.getAbsolutePosition();
    owner.getDirectionToRef(B.Axis.Z, fwd); fwd.y = 0; if (fwd.lengthSquared() < 1e-4) fwd.set(0, 0, 1); fwd.normalize();
    // right = up x forward (left-handed)
    want.set(p.x + fwd.z * SIDE * side - fwd.x * BACK, p.y, p.z - fwd.x * SIDE * side - fwd.z * BACK);
    return want;
  };
  node.position.copyFrom(target());
  let yaw = Math.atan2(fwd.x, fwd.z), hop = 0, idleT = 0, gesture = 0;
  const last = want.clone(); let chasing = false;
  node.rotation.y = yaw;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (owner.isDisposed() || !owner.isEnabled()) { node.setEnabled(false); if (owner.isDisposed()) dispose(); return; }
    node.setEnabled(true);
    const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
    const w = target();
    tmp.copyFrom(w).subtractInPlace(node.position); tmp.y = 0;
    const d = tmp.length();
    // Teleports (respawn, menu swaps): just appear there.
    if (d > 40) { node.position.copyFrom(w); return; }
    // Turning on the spot doesn't send the pet running: it moves when its kid moves
    // (or ends up too far off), and keeps going until it's back beside them.
    const ownerMoved = Math.hypot(w.x - last.x, w.z - last.z) > 0.02; last.copyFrom(w);
    if (ownerMoved || d > 5) chasing = true; else if (d < 1.6) chasing = false;
    const speed = !chasing || d < 0.4 ? 0 : Math.min(34, d * 4.2);
    if (speed > 0) {
      tmp.scaleInPlace(Math.min(d, speed * dt) / d);
      node.position.addInPlace(tmp);
      const face = speed > 4 ? Math.atan2(tmp.x, tmp.z) : Math.atan2(fwd.x, fwd.z);
      let dy = face - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * Math.min(1, dt * 10);
      idleT = 0;
    } else {
      // Settled: turn to face the way its kid faces, and every so often do a little dance.
      const face = Math.atan2(fwd.x, fwd.z);
      let dy = face - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * Math.min(1, dt * 4);
      idleT += dt;
    }
    node.rotation.y = yaw;
    // Follow the kid's height (stairs, decks), with a little lag.
    node.position.y += (w.y - node.position.y) * Math.min(1, dt * 8);
    if (speed > 14) play('run', 1.1); else if (speed > 0.5) play('walk', 1.2);
    else if (gesture > 0) { gesture -= dt; play('dance'); }
    else { play('idle'); if (idleT > 6 + (id.length % 3)) { idleT = 0; gesture = 2.2; } }
    hop = speed > 0.5 ? hop + dt * speed * 0.9 : 0;
    model.position.y = speed > 0.5 ? Math.abs(Math.sin(hop)) * 0.25 : 0;
  });
  let gone = false;
  function dispose() {
    if (gone) return; gone = true;
    scene.onBeforeRenderObservable.remove(obs);
    for (const g of inst.animationGroups) g.dispose();
    node.dispose(false, false);
  }
  /** Happy wiggle (e.g. when its kid scores). */
  const cheer = () => { gesture = 1.6; };
  return { node, dispose, cheer, meshes: model.getChildMeshes(false) };
}
