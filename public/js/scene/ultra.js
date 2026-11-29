// "Ultra" graphics for strong devices (dedicated GPUs, Apple M-series):
// real-time shadows, ambient occlusion, glow, and a toy-diorama tilt-shift.
// Everything here is optional polish layered on top of the normal scene, so
// weaker devices simply never turn it on. If frames drop, it's removed again.
/* global BABYLON */
const B = BABYLON;

/** Guess whether this device has a strong GPU. */
export function strongGPU() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    if (/SwiftShader|llvmpipe|Software|Mali|Adreno|PowerVR|Intel\(R\) (HD|UHD)/i.test(r)) return false;
    return /NVIDIA|GeForce|RTX|GTX|Radeon|AMD|Apple M\d|Apple GPU|Arc/i.test(r) && (navigator.hardwareConcurrency || 4) >= 6;
  } catch { return false; }
}

export class Ultra {
  constructor(scene, camera, arena, { sun }) {
    this.scene = scene;
    this.on = true;

    // ---- Real-time shadows from the sun onto props and characters.
    // Ultra uses a stronger key light and softer fill so shadows read clearly.
    sun.intensity = 1.05;
    const hemi = scene.getLightByName('hemi');
    if (hemi) hemi.intensity = 0.55;
    sun.position = new B.Vector3(-40, 90, 60);
    const sg = new B.ShadowGenerator(2048, sun);
    sg.usePercentageCloserFiltering = true;
    sg.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
    sg.bias = 0.0008;
    sg.normalBias = 0.02;
    sg.darkness = 0.2;
    sun.shadowMinZ = 1; sun.shadowMaxZ = 260;
    sun.autoUpdateExtends = false;
    sun.orthoLeft = -80; sun.orthoRight = 80; sun.orthoTop = 80; sun.orthoBottom = -80;
    this.sg = sg;
    this.sun = sun;
    for (const pm of arena.propMeshes) { sg.addShadowCaster(pm.mesh); pm.mesh.receiveShadows = true; }
    arena.ground.receiveShadows = true;

    // ---- Ambient occlusion: soft contact darkening where things meet.
    try {
      const ssao = new B.SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: 0.5, blurRatio: 1 }, [camera]);
      ssao.radius = 3.0;
      ssao.totalStrength = 1.6;
      ssao.base = 0.12;
      ssao.samples = 16;
      ssao.maxZ = 220;
      ssao.expensiveBlur = true;
      this.ssao = ssao;
    } catch { this.ssao = null; }

    // ---- Glow on emissive things: neon signs, screens, the item beam, bubbles.
    const glow = new B.GlowLayer('glow', scene, { mainTextureSamples: 2, blurKernelSize: 48 });
    glow.intensity = 0.55;
    this.glow = glow;
  }

  /** Characters and other moving things cast shadows too. */
  addCaster(mesh) { if (this.on && mesh) { this.sg.addShadowCaster(mesh, true); mesh.receiveShadows = true; } }

  /** Keep the shadow area centred on the action. */
  follow(target) {
    if (!this.on) return;
    const t = target;
    this.sun.position.set(t.x - 40, 90, t.z + 60);
    this.sun.setDirectionToTarget(t);
  }

  /** Miniature/diorama look: blur the top & bottom of the screen slightly. */
  tiltShift(fx, camera, focusDistance) {
    if (!fx) return;
    fx.depthOfFieldEnabled = true;
    fx.depthOfFieldBlurLevel = B.DepthOfFieldEffectBlurLevel.Medium;
    fx.depthOfField.focalLength = 60;
    fx.depthOfField.fStop = 2.4;
    fx.depthOfField.focusDistance = focusDistance * 1000;   // mm
    this.fx = fx;
  }

  setFocus(distance) { if (this.fx?.depthOfFieldEnabled) this.fx.depthOfField.focusDistance = distance * 1000; }

  /** Turn everything off (used when frames drop). */
  dispose() {
    if (!this.on) return;
    this.on = false;
    try { this.ssao?.dispose(); } catch {}
    try { this.glow?.dispose(); } catch {}
    try { this.sg?.dispose(); } catch {}
    if (this.fx) this.fx.depthOfFieldEnabled = false;
  }
}
