// Professional level art (Kenney kits, CC0): swaps the code-built props for
// modelled ones where a good match exists, and rings each arena with building
// models. Runs after buildArena(): the level is playable immediately and the
// models pop in a moment later when they finish loading.
/* global BABYLON */
const B = BABYLON;
const BASE = new URL('../../models/props/', import.meta.url).href;

// prop type -> [pack, file, options]. tile: repeat along the long side. keepY: don't squash to the collision height.
const MAP = {
  // Homeroom
  desk: ['furniture', 'desk'], teacherDesk: ['furniture', 'deskCorner'], bookshelf: ['furniture', 'bookcaseOpen', { tile: true }], lockers: ['furniture', 'bookcaseClosedDoors', { tile: true }],
  // Roller rink
  bench: ['skate', 'bench'], rail: ['skate', 'rail-high', { tile: true }], rinkIsland: ['skate', 'obstacle-box'], djBooth: ['arcade', 'dance-machine'], skateRack: ['skate', 'structure-wood-platform'],
  // Food court
  table: ['furniture', 'tableRound'], foodCounter: ['market', 'display-bread', { tile: true }], kiosk: ['market', 'gacha-machine'], planter: ['furniture', 'pottedPlant'],
  // Bedroom
  bed: ['furniture', 'bedDouble'], tvConsole: ['furniture', 'cabinetTelevision'], beanbag: ['furniture', 'loungeChairRelax'],
  // Arcade
  cabinets: ['arcade', 'arcade-machine', { tile: true }], clawMachine: ['arcade', 'claw-machine'], airHockey: ['arcade', 'air-hockey'], prizeCounter: ['arcade', 'prizes'], ticketPile: ['arcade', 'ticket-machine'],
  // Holiday
  xmasTree: ['holiday', 'tree-decorated'], snowman: ['holiday', 'snowman-hat'], candyCane: ['holiday', 'candy-cane-red'], gingerbread: ['holiday', 'gingerbread-man'],
  presents: ['holiday', 'present-a-cube'], sleigh: ['holiday', 'sled'],
  // New Year's
  speaker: ['furniture', 'speaker'], snackTable: ['furniture', 'tableCloth'],
  // Splat City
  building: ['city', 'building-a', { stretch: true, variants: ['building-a', 'building-c', 'building-e', 'building-g', 'building-i', 'building-k', 'building-m'] }],
  // Bowling keeps its code-built lanes and pins, with a couple of machines.
  ballReturn: ['arcade', 'pinball'], shoeCounter: ['market', 'cash-register'],
};
const BUILDINGS = ['building-a', 'building-c', 'building-e', 'building-g', 'building-i', 'building-k', 'building-m', 'building-skyscraper-a', 'building-skyscraper-c', 'low-detail-building-a', 'low-detail-building-d', 'low-detail-building-g'];

// Shiny toy plastic: the modelled props get crisp highlights (albedo unchanged), once per material.
function glossy(mat, tintKey = null) {
  if (!mat || mat._toyGloss) return;
  mat._toyGloss = true;
  if (mat instanceof B.PBRMaterial) {
    mat.roughness = 0.3; mat.metallic = Math.min(mat.metallic ?? 0, 0.05);
    // Furniture and city blocks come in beige and grey. Wash each kind of prop in one toy colour
    // (picked by its model name, so every desk matches) so it belongs in the neon toy town.
    if (tintKey) {
      let h = 0; for (const ch of tintKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const toy = B.Color3.FromHexString(TOY_TINT[h % TOY_TINT.length]).toLinearSpace();
      mat.albedoColor = B.Color3.Lerp(mat.albedoColor || new B.Color3(1, 1, 1), toy, 0.8);
    }
    mat.clearCoat.isEnabled = true; mat.clearCoat.intensity = 0.35; mat.clearCoat.roughness = 0.15;
    if (!mat.reflectionTexture && mat.getScene()._stageEnv) mat.reflectionTexture = mat.getScene()._stageEnv;
    mat.environmentIntensity = Math.min(mat.environmentIntensity ?? 1, 0.6);
  } else if (mat instanceof B.StandardMaterial) {
    mat.specularColor = new B.Color3(0.6, 0.6, 0.6); mat.specularPower = 96;
  } else if (mat.subMaterials) for (const sm of mat.subMaterials) glossy(sm, tintKey);
}
const TINT_PACKS = new Set(['furniture', 'city', 'skate']);
const TOY_TINT = ['#ff2e88', '#19e3d1', '#ff8a3d', '#ffd23f', '#9b5cff', '#3a7bff'];
const cache = new WeakMap();   // scene -> { 'pack/file': Promise<AssetContainer> }
function load(scene, pack, file) {
  let c = cache.get(scene); if (!c) cache.set(scene, c = {});
  return c[`${pack}/${file}`] ||= B.SceneLoader.LoadAssetContainerAsync(`${BASE}${pack}/`, `${file}.glb`, scene);
}
function place(container, parent, name) {
  const inst = container.instantiateModelsToScene(n => `${name}_${n}`, false, { doNotInstantiate: false });
  const root = inst.rootNodes[0]; root.parent = parent;
  return root;
}
const boundsOf = root => { root.computeWorldMatrix(true); for (const m of root.getChildMeshes(false)) m.computeWorldMatrix(true); return root.getHierarchyBoundingVectors(true); };

/**
 * Upgrade a built arena in place. arena = result of buildArena, info = { w, h, props, theme }.
 * heights: prop type -> collision height (so models match what players can stand on).
 */
export async function upgradeArena(scene, arena, info, { heights = {}, quality = 'high', scenery = true } = {}) {
  const jobs = [];
  for (const pm of arena.propMeshes) {
    const type = pm.type, map = MAP[type];
    if (!map || pm.upgraded) continue;
    const vs = map[2]?.variants, np = pm.node.position;
    const file = vs ? vs[Math.abs(Math.round(np.x * 3 + np.z * 7)) % vs.length] : map[1];
    jobs.push(load(scene, map[0], file).then(ct => {
      if (scene.isDisposed || !pm.node || pm.node.isDisposed()) return;
      const opt = map[2] || {}, node = pm.node, w = pm.w, d = pm.d, H = heights[type] || 3;
      const holder = new B.TransformNode('pmh', scene); holder.parent = node;
      // Measure the model once at unit scale.
      const probe = place(ct, holder, 'probe');
      const bb = boundsOf(probe), wm = node.getWorldMatrix().clone().invert();
      const mn = B.Vector3.TransformCoordinates(bb.min, wm), mx = B.Vector3.TransformCoordinates(bb.max, wm);
      const sx = Math.abs(mx.x - mn.x) || 1, sy = Math.abs(mx.y - mn.y) || 1, sz = Math.abs(mx.z - mn.z) || 1;
      probe.dispose(false, false);
      const long = Math.max(w, d), short = Math.min(w, d), alongX = w >= d;
      let s, n = 1;
      if (opt.tile) { s = Math.min(short / sz, (H * 1.05) / sy); n = Math.max(1, Math.round(long / (sx * s))); }
      else s = Math.min(w / sx, d / sz, (H * 1.6) / sy);
      const made = [];
      for (let i = 0; i < n; i++) {
        const r = place(ct, holder, `${type}${i}`);
        const wrap = new B.TransformNode('pmw', scene); wrap.parent = holder; r.parent = wrap;
        const step = long / n, off = (i - (n - 1) / 2) * step;
        // Stretch a little so tiles meet and the model reaches the collision height.
        const fx = opt.tile ? step / (sx * s) : 1, fy = Math.max(0.8, Math.min(1.5, H / (sy * s)));
        if (opt.tile && !alongX) { wrap.rotation.y = Math.PI / 2; wrap.position.z = off; } else wrap.position.x = opt.tile ? off : 0;
        if (opt.tile) wrap.scaling.set(s * fx, s * fy, s);                        // rows of shelves/lockers keep their own depth
        else wrap.scaling.set(w / sx, Math.max(0.8, Math.min(1.6, H / (sy * s))) * s, d / sz);   // everything else: full footprint
        // Sit on the floor, centered on the footprint.
        wrap.position.y = -mn.y * wrap.scaling.y;
        if (!opt.tile) { wrap.position.x = -((mn.x + mx.x) / 2) * wrap.scaling.x; wrap.position.z = -((mn.z + mx.z) / 2) * wrap.scaling.z; }
        made.push(...r.getChildMeshes(false));
      }
      if (!made.length) { holder.dispose(); return; }
      // Models with open shapes (L-shaped buildings, a sleigh with runners, a pile of presents) get a
      // solid plinth underneath, so nothing that blocks you is ever empty-looking at ground level.
      {
        const base = pm.round ? B.MeshBuilder.CreateCylinder('plinth_' + type, { diameter: w * 0.98, height: Math.min(H * 0.34, 2.6), tessellation: 16 }, scene)
          : B.MeshBuilder.CreateBox('plinth_' + type, { width: w * 0.98, height: Math.min(H * 0.34, 2.6), depth: d * 0.98 }, scene);
        base.parent = holder; base.position.y = Math.min(H * 0.34, 2.6) / 2;
        const bm = scene.getMaterialByName('plinthMat') || (() => { const m = new B.StandardMaterial('plinthMat', scene); m.diffuseColor = new B.Color3(0.2, 0.14, 0.34); m.specularColor = new B.Color3(0.6, 0.6, 0.6); m.specularPower = 96; return m; })();
        base.material = bm; made.push(base);
      }
      // Paint coat: same shapes, drawn with the paint material so painted sides show.
      const skins = [];
      if (arena.gooMats?.[1]) for (const m of made) {
        const src = m.sourceMesh || m;
        const sk = src.clone('skin_' + type, m.parent, true); if (!sk) continue;
        sk.position.copyFrom(m.position); sk.rotationQuaternion = m.rotationQuaternion?.clone() || null; if (!sk.rotationQuaternion) sk.rotation.copyFrom(m.rotation); sk.scaling.copyFrom(m.scaling);
        sk.material = arena.gooMats[1]; sk.isPickable = false; skins.push(sk);
      }
      for (const m of made) { m.isPickable = false; m.freezeWorldMatrix?.(); glossy(m.material, TINT_PACKS.has(map[0]) && m.name.indexOf('plinth_') !== 0 ? file : null); }
      // Swap out the code-built version.
      pm.mesh.dispose(); pm.skin?.dispose(); for (const e of pm.extras || []) e.dispose();
      pm.mesh = made[0]; pm.skin = skins[0] || made[0]; pm.extras = [...made.slice(1), ...skins.slice(1)];
      const nb = holder.getHierarchyBoundingVectors(true); pm.min = nb.min; pm.max = nb.max; pm.upgraded = true;
    }).catch(err => console.warn('prop model failed', type, err)));
  }

  // ---- Buildings around the arena (replaces the plain scenery blocks).
  if (scenery && quality !== 'low' && !arena.ownSurround) {
    jobs.push(Promise.all(BUILDINGS.map(f => load(scene, 'city', f))).then(cts => {
      if (scene.isDisposed) return;
      const { w, h } = info;
      let seed = (w * 7919 + h * 104729) >>> 0 || 1;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const holder = new B.TransformNode('city', scene); holder.parent = arena.root;
      const sizes = cts.map(ct => { const p = place(ct, holder, 'probe'); const b = boundsOf(p); const sz = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; p.dispose(false, false); return sz; });
      const put = (x, z, target, face, low) => {
        const i = Math.floor(rand() * cts.length), [bx, by, bz] = sizes[i];
        let s = target / Math.max(bx, bz); if (low) s = Math.min(s, 3.2 / by);
        const r = place(cts[i], holder, 'b'); const wrap = new B.TransformNode('bw', scene); wrap.parent = holder; r.parent = wrap;
        wrap.position.set(x, 0, z); wrap.rotation.y = face; wrap.scaling.setAll(s);
        for (const m of r.getChildMeshes(false)) { m.isPickable = false; m.freezeWorldMatrix?.(); }
      };
      for (let ring = 0; ring < 2; ring++) {
        const dOut = 9 + ring * 15, size = 11 + ring * 5;
        for (let x = -dOut; x <= w + dOut; x += size * (0.95 + rand() * 0.3)) { put(x, -h - dOut - rand() * 3, size, 0, ring === 0); put(x, 8 + dOut + rand() * 3, size + 3, Math.PI, false); }
        for (let z = -h - dOut + size; z <= dOut - size * 0.3; z += size * (0.95 + rand() * 0.3)) { put(-dOut - rand() * 3, z, size, Math.PI / 2, false); put(w + dOut + rand() * 3, z, size, -Math.PI / 2, false); }
      }
      arena.sceneryMesh?.dispose(); arena.sceneryMesh = null;
    }).catch(err => console.warn('city models failed', err)));
  }
  await Promise.all(jobs);
}
