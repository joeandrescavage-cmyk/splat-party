// Professional character models (Kenney "Mini Characters", CC0) with real
// skeletal animations, replacing the old shapes-built puppets. Each character
// carries a toy blaster (Kenney "Blaster Kit", CC0) or a paint tool, a
// team-colored paint tank on the back and a team ring under the feet.
/* global BABYLON */
import { Kit } from './materials.js';
import { buildGear, buildSwimForm, shopHat, holidayHat } from './puppet3d.js';
const B = BABYLON;

// Which model each character uses.
export const CHAR_MODELS = {
  kai: 'male-f', rook: 'male-g', nova: 'female-b', juno: 'female-e', zuri: 'female-a', dex: 'male-e',
  sage: 'male-d', atlas: 'male-b', luna: 'female-c', mika: 'female-f', finn: 'male-a', cole: 'male-c', jax: 'female-d',
};
// Which blaster model each gun uses (roller and brush are built in code).
const BLASTERS = { pistol: 'a', soaker: 'k', tank: 'o', bucket: 'q', bubbler: 'c' };
const SCALE = 8.2;                                   // model units -> game units (characters ~5.5 tall)
const BASE = new URL('../../models/', import.meta.url).href;

/** Load the models a scene needs (once per scene). Resolves when buildModelPuppet can be used. */
export async function loadCharModels(scene, chars = Object.keys(CHAR_MODELS), gears = Object.keys(BLASTERS)) {
  scene._models ||= { chars: {}, blasters: {} };
  const jobs = [];
  for (const c of new Set(chars)) {
    const f = CHAR_MODELS[c] || CHAR_MODELS.kai;
    if (!scene._models.chars[f]) jobs.push(B.SceneLoader.LoadAssetContainerAsync(BASE + 'chars/', `character-${f}.glb`, scene).then(ct => { for (const m of ct.materials) shine(m, scene); scene._models.chars[f] = ct; }));
  }
  for (const g of new Set(gears)) {
    const f = BLASTERS[g];
    if (f && !scene._models.blasters[f]) jobs.push(B.SceneLoader.LoadAssetContainerAsync(BASE + 'blasters/', `blaster-${f}.glb`, scene).then(ct => { for (const m of ct.materials) shine(m, scene); scene._models.blasters[f] = ct; }));
  }
  await Promise.all(jobs);
  return scene._models;
}
export const modelsReady = (scene, char, gear) =>
  !!scene._models?.chars[CHAR_MODELS[char] || CHAR_MODELS.kai] && (!BLASTERS[gear] || !!scene._models.blasters[BLASTERS[gear]]);

// ---- "Shiny and new": the Kenney models ship fully matte (roughness 1, nothing to reflect).
// Give them a glossy vinyl-toy finish: lower roughness, a clear coat, and a small studio
// environment built in code (soft sky, dark floor, two bright softboxes) so they catch
// crisp window-like highlights. One tiny 32px cube per scene; no downloads.
function toyEnv(scene) {
  if (scene._toyEnv) return scene._toyEnv;
  const S = 32, caps = scene.getEngine().getCaps();
  const hdr = !!(caps.textureFloat && caps.textureFloatLinearFiltering);     // bright softboxes need values above "white"
  const key = new B.Vector3(-0.45, 0.75, -0.5).normalize(), back = new B.Vector3(0.7, 0.35, 0.6).normalize(), fill = new B.Vector3(0.6, 0.55, -0.6).normalize();
  // Cube faces in Babylon's order: +X, -X, +Y, -Y, +Z, -Z.
  const dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
  const faces = [], ambient = [];
  for (const d of dirs) {
    const px = hdr ? new Float32Array(S * S * 4) : new Uint8Array(S * S * 4), amb = new Float32Array(S * S * 4);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const [x, y, z] = d((i + 0.5) / S * 2 - 1, (j + 0.5) / S * 2 - 1), len = Math.hypot(x, y, z), nx = x / len, ny = y / len, nz = z / len;
      let r, g, b;
      if (ny > 0) { const t = Math.pow(ny, 0.6); r = 0.55 + 0.2 * t; g = 0.6 + 0.2 * t; b = 0.72 + 0.18 * t; }   // soft sky
      else { const t = Math.min(1, -ny * 2.5); r = 0.42 - 0.32 * t; g = 0.4 - 0.3 * t; b = 0.44 - 0.32 * t; }       // floor
      const o = (j * S + i) * 4;
      amb[o] = r; amb[o + 1] = g; amb[o + 2] = b; amb[o + 3] = 1;
      const k = nx * key.x + ny * key.y + nz * key.z, bk = nx * back.x + ny * back.y + nz * back.z, fl = nx * fill.x + ny * fill.y + nz * fill.z;
      const boost = hdr ? 1 : 0;
      if (k > 0.93) r = g = b = 1 + 13 * boost;                                                  // key softbox
      else if (bk > 0.96) { r = 0.9 + 7 * boost; g = 0.95 + 7.5 * boost; b = 1 + 8 * boost; }   // cool rim softbox
      else if (fl > 0.97) r = g = b = 1 + 4 * boost;                                             // small fill card
      if (hdr) { px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 1; }
      else { px[o] = r * 255; px[o + 1] = g * 255; px[o + 2] = b * 255; px[o + 3] = 255; }
    }
    faces.push(px); ambient.push(amb);
  }
  const tex = new B.RawCubeTexture(scene, faces, S, B.Engine.TEXTUREFORMAT_RGBA, hdr ? B.Engine.TEXTURETYPE_FLOAT : B.Engine.TEXTURETYPE_UNSIGNED_BYTE, true);
  tex.gammaSpace = !hdr;
  try {
    // Ambient fill comes from the soft sky only (no softboxes), kept low so colors stay punchy.
    const sp = B.CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
      size: S, right: ambient[0], left: ambient[1], up: ambient[2], down: ambient[3], front: ambient[4], back: ambient[5],
      format: B.Engine.TEXTUREFORMAT_RGBA, type: B.Engine.TEXTURETYPE_FLOAT, gammaSpace: false,
    });
    sp.scaleInPlace(0.45);
    tex.sphericalPolynomial = sp;
  } catch (err) { console.warn('toy env irradiance', err); }
  scene._toyEnv = tex;
  return tex;
}
export function shine(mat, scene) {
  if (!mat || mat._shiny || !('roughness' in mat)) return;
  mat._shiny = true;
  mat.metallic = 0; mat.roughness = 0.36;
  mat.reflectionTexture = toyEnv(scene); mat.environmentIntensity = 1;
  if (Kit.detail > 1) { mat.clearCoat.isEnabled = true; mat.clearCoat.intensity = 0.8; mat.clearCoat.roughness = 0.05; }   // skipped on low quality
}

function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

/**
 * Build a character. Same return shape as the old buildPuppet (root, tilt, body,
 * newtNode, subNode, limbs, parts...) plus `anim(name, speed)` to switch animations.
 */
export function buildModelPuppet(scene, { char, teamColor, gear, id, material, outfit, hat, recolor, tune = {}, gauge: wantGauge = false }) {
  const M = scene._models;
  const root = new B.TransformNode('pup' + id, scene);
  const tilt = new B.TransformNode('tilt' + id, scene); tilt.parent = root;
  const holder = new B.TransformNode('holder' + id, scene); holder.parent = tilt; holder.scaling.setAll(SCALE);

  const inst = M.chars[CHAR_MODELS[char] || CHAR_MODELS.kai].instantiateModelsToScene(n => `${n}_${id}`, !!recolor);
  const model = inst.rootNodes[0]; model.parent = holder;
  const meshes = model.getChildMeshes(false);
  const find = name => model.getChildTransformNodes(false).find(n => n.name.startsWith(name + '_')) || null;
  if (recolor) for (const m of meshes) if (m.material) { m.material.albedoColor = B.Color3.FromHexString(recolor.top).scale(0.55).add(new B.Color3(0.45, 0.45, 0.45)); }

  // ---- Animations
  const groups = {}; for (const g of inst.animationGroups) { g.stop(); groups[g.name.replace(`_${id}`, '')] = g; g.enableBlending = true; g.blendingSpeed = 0.12; }
  let current = null;
  const anim = (name, speed = 1, loop = true) => {
    const g = groups[name] || groups.idle;
    if (!g) return;
    if (g !== current) { current?.stop(); g.start(loop, speed); current = g; }
    else g.speedRatio = speed;
  };
  anim('idle');
  // Aim while running: legs keep the run cycle, the gun arm holds the aiming pose.
  const armNode = find('arm-right');
  const aimPose = (() => {
    const g = groups['holding-right-shoot'] || groups['holding-right'];
    const ta = g?.targetedAnimations.find(x => x.target === armNode && x.animation.targetProperty === 'rotationQuaternion');
    const v = ta?.animation.getKeys()[0]?.value;
    return v ? v.clone() : null;
  })();
  let aimOn = false, aimW = 0;
  const aimObs = aimPose && armNode ? scene.onAfterAnimationsObservable.add(() => {
    aimW += ((aimOn ? 1 : 0) - aimW) * Math.min(1, scene.getEngine().getDeltaTime() / 90);
    if (aimW > 0.02 && armNode.rotationQuaternion) B.Quaternion.SlerpToRef(armNode.rotationQuaternion, aimPose, aimW, armNode.rotationQuaternion);
  }) : null;
  const aim = on => { aimOn = !!on; };

  // ---- Extras, all in "old puppet" units (the character is ~5.5 tall), parented to bones.
  const attach = (boneName, pos, rot) => {
    const n = new B.TransformNode('att' + id, scene); n.parent = find(boneName) || model;
    n.scaling.setAll(1 / SCALE); if (pos) n.position.set(...pos); if (rot) n.rotation.set(...rot);
    return n;
  };
  const extras = [];
  // Paint tank on the back (team color) so teams read instantly from behind.
  const backNode = attach('torso', tune.back || [0, 0.06, -0.09]);
  const kb = new Kit(scene, backNode);
  kb.cyl(teamColor, 0.9, 0.9, 1.3, [0, 0, 0], null, 12);
  kb.sphere(teamColor, 0.9, [0, 0.65, 0], [1, 0.5, 1], 10);
  for (const y of [-0.55, 0.5]) kb.cyl('#aab0bb', 0.98, 0.98, 0.12, [0, y, 0], null, 12);
  kb.cyl('#aab0bb', 0.3, 0.38, 0.18, [0, 0.95, 0], null, 8);
  extras.push(kb.merge('tank' + id, material));
  // Your own tank gets a glowing level strip on the back that drains as you fire.
  let gauge = null;
  if (wantGauge) {
    const H = 1.05;
    const slot = B.MeshBuilder.CreateBox('gslot' + id, { width: 0.36, height: H + 0.08, depth: 0.06 }, scene);
    const sm = new B.StandardMaterial('gslotm' + id, scene); sm.diffuseColor = new B.Color3(0.05, 0.05, 0.08); sm.specularColor = B.Color3.Black(); slot.material = sm;
    slot.parent = backNode; slot.position.set(0, 0, -0.47);
    gauge = B.MeshBuilder.CreateBox('gauge' + id, { width: 0.26, height: H, depth: 0.07 }, scene);
    const gm = new B.StandardMaterial('gaugem' + id, scene); gm.emissiveColor = B.Color3.FromHexString(teamColor); gm.disableLighting = true; gauge.material = gm;
    gauge.parent = backNode; gauge.position.set(0, 0, -0.5); gauge.metadata = { base: 0, h: H };
    extras.push(slot, gauge);
  }
  // Gear in the right hand.
  const handNode = attach('arm-right', tune.hand || [-0.2, 0.01, 0], tune.handRot || [0, -Math.PI / 2, 0]);
  if (BLASTERS[gear] && M.blasters[BLASTERS[gear]]) {
    const bi = M.blasters[BLASTERS[gear]].instantiateModelsToScene(n => `${n}_${id}g`, false);
    const bm = bi.rootNodes[0]; bm.parent = handNode; bm.scaling.scaleInPlace(tune.gunScale || 4.2);
    for (const m of bm.getChildMeshes(false)) extras.push(m);
    const kt = new Kit(scene, handNode);                 // little team-colored paint bulb on the blaster
    kt.sphere(teamColor, 0.5, tune.bulb || [0, 0.62, 0.1], null, 8);
    extras.push(kt.merge('bulb' + id, material));
  } else {
    const kg = new Kit(scene, handNode);
    buildGear(kg, gear, teamColor, [0, 0, 0], kg);
    extras.push(kg.merge('gear' + id, material));
  }
  // Hat (shop) or holiday hat on the head.
  if (hat || outfit) {
    const headNode = attach('head', tune.head || [0, 0.19, 0]); headNode.scaling.setAll((1 / SCALE) * 1.55);
    const kh = new Kit(scene, headNode);
    if (outfit) holidayHat(kh, outfit); else shopHat(kh, hat, teamColor);
    const hm = kh.merge('hat' + id, material); if (hm) extras.push(hm);
  }
  // Team ring on the floor.
  const ring = B.MeshBuilder.CreateTorus('ring' + id, { diameter: 3.4, thickness: 0.28, tessellation: 28 }, scene);
  ring.parent = root; ring.position.y = 0.08; ring.scaling.y = 0.25;
  const rm = new B.StandardMaterial('ringMat' + id, scene); rm.emissiveColor = B.Color3.FromHexString(teamColor); rm.disableLighting = true; rm.alpha = 0.85;
  ring.material = rm;

  // ---- Swim form and submerged eyes (unchanged look).
  const { newtNode, newtMesh, subNode, subMesh } = buildSwimForm(scene, root, { teamColor, id, material, outfit, char });

  const body = meshes[0] || null;
  const parts = [...meshes, ...extras.filter(Boolean), ring, newtMesh, subMesh].filter(Boolean);
  const jawPivot = new B.TransformNode('jaw' + id, scene); jawPivot.parent = tilt;
  return { root, tilt, body, jawPivot, jawMesh: null, newtNode, newtMesh, subNode, subMesh, limbs: {}, parts, ring, char, anim, aim, groups, gauge, model: true, seed: hashStr(id + char),
    dispose() { if (aimObs) scene.onAfterAnimationsObservable.remove(aimObs); for (const g of inst.animationGroups) g.dispose(); root.dispose(false, false); } };
}
