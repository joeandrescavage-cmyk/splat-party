// Shared materials & procedural textures for the 3D scene.
/* global BABYLON */
const B = BABYLON;

export function hexColor3(hex) { return B.Color3.FromHexString(hex); }

/** Felt fabric texture: fine fibers + mottling, generated once. */
export function feltTexture(scene, size = 256) {
  const t = new B.DynamicTexture('felt', { width: size, height: size }, scene, true);
  const c = t.getContext();
  c.fillStyle = '#d9d9d9'; c.fillRect(0, 0, size, size);
  const img = c.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = 200 + Math.random() * 55;
    d[i] = d[i + 1] = d[i + 2] = n;
  }
  c.putImageData(img, 0, 0);
  // Fibers.
  for (let k = 0; k < size * 6; k++) {
    const x = Math.random() * size, y = Math.random() * size, a = Math.random() * Math.PI, l = 2 + Math.random() * 6;
    c.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '120,120,120'},${0.15 + Math.random() * 0.2})`;
    c.lineWidth = 0.6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

/** Vertex-colored felt material (used by props and puppet bodies). */
export function feltMaterial(scene, felt, name = 'feltMat', opts = {}) {
  const m = new B.StandardMaterial(name, scene);
  m.diffuseTexture = felt;
  m.diffuseTexture.uScale = opts.scale || 3;
  m.diffuseTexture.vScale = opts.scale || 3;
  m.specularColor = new B.Color3(0.06, 0.06, 0.06);
  m.emissiveColor = new B.Color3(0.08, 0.08, 0.1);
  // Soft rim light gives puppets that fuzzy fabric halo.
  if (opts.rim !== false) {
    m.emissiveFresnelParameters = new B.FresnelParameters();
    m.emissiveFresnelParameters.bias = 0.55;
    m.emissiveFresnelParameters.power = 2.5;
    m.emissiveFresnelParameters.leftColor = new B.Color3(0.32, 0.32, 0.34);
    m.emissiveFresnelParameters.rightColor = new B.Color3(0, 0, 0);
  }
  return m;
}

/** Plastic / glossy material for toys, balls, screens' bezels. */
export function glossMaterial(scene, name = 'glossMat') {
  const m = new B.StandardMaterial(name, scene);
  m.specularColor = new B.Color3(0.5, 0.5, 0.5);
  m.specularPower = 48;
  m.emissiveColor = new B.Color3(0.06, 0.06, 0.08);
  return m;
}

/** Radial soft blob texture (shadows, particles). */
export function blobTexture(scene, name, inner = 'rgba(0,0,0,0.55)', outer = 'rgba(0,0,0,0)', size = 64) {
  const t = new B.DynamicTexture(name, { width: size, height: size }, scene, false);
  const c = t.getContext();
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  c.fillStyle = g; c.fillRect(0, 0, size, size);
  t.hasAlpha = true;
  t.update();
  return t;
}

// ---------------------------------------------------------------------------
// Goo paint shader. The paint grid is a tiny RGBA texture (1 texel per cell,
// R = team A, G = team B). Bilinear filtering + a smoothstep threshold turns
// the blocky grid into round, blobby puddles; a gradient-derived normal gives
// it a wet, glossy look. The same shader coats props ("inflate" pushes it
// slightly out of the surface) so painted, climbable walls are visible.
B.Effect.ShadersStore.gooVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float inflate;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec3 p = position + normal * inflate;
  vec4 wp = world * vec4(p, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize((world * vec4(normal, 0.0)).xyz);
  gl_Position = viewProjection * wp;
}`;

B.Effect.ShadersStore.gooFragmentShader = `
precision highp float;
varying vec3 vWorld;
varying vec3 vNormal;
uniform sampler2D paintTex;
uniform vec2 gridSize;
uniform vec3 colA;
uniform vec3 colB;
uniform vec3 cameraPos;
uniform float time;
uniform float sampleIn;
uniform float opacity;
uniform float sidesOnly;

// Soft sample: a small blur over neighbouring cells turns the blocky grid
// into round, blobby puddles.
// Four bilinear taps around the point (the texture's own filtering does the rest).
vec4 soft(vec2 uv) {
  vec2 t = 0.6 / gridSize;
  return 0.25 * (texture2D(paintTex, uv + vec2(-t.x, -t.y)) + texture2D(paintTex, uv + vec2(t.x, -t.y))
               + texture2D(paintTex, uv + vec2(-t.x, t.y)) + texture2D(paintTex, uv + vec2(t.x, t.y)));
}
float height(vec2 uv) { vec4 p = texture2D(paintTex, uv); return max(p.r, p.g); }

void main() {
  vec3 sp = vWorld - vNormal * sampleIn;
  vec2 uv = vec2(sp.x, -sp.z) / gridSize;
  vec4 p = soft(uv);
  float a = smoothstep(0.36, 0.5, p.r);
  float b = smoothstep(0.36, 0.5, p.g);
  float cover = max(a, b);
  // On props, paint only coats the sides (the climbable walls), not the tops.
  // On objects: paint shows on the sides and on top surfaces you can stand on, just not underneath.
  cover *= mix(1.0, max(smoothstep(0.35, 0.65, 1.0 - abs(vNormal.y)), step(0.5, vNormal.y)), sidesOnly);
  if (cover < 0.02) discard;
  vec3 base = p.r >= p.g ? colA : colB;

  // Normal from the paint "height" field -> glossy wet blobs.
  // Slope from two single reads ahead of the point (6 texture reads in all, was 25).
  vec2 e = vec2(0.6) / gridSize;
  float hc = max(p.r, p.g);
  float hx = (height(uv + vec2(e.x, 0.0)) - hc) * 2.0;
  float hy = (height(uv + vec2(0.0, e.y)) - hc) * 2.0;
  // On objects, the paint's surface also tilts up and down so stairs and crate sides catch the light.
  vec3 bump = mix(vec3(-hx, 0.0, hy) * 2.2, vec3(-hx * 2.2, hy * 1.4, hy * 2.2), sidesOnly);
  vec3 n = normalize(vNormal + bump);
  vec3 L = normalize(vec3(-0.35, 1.0, 0.45));
  vec3 V = normalize(cameraPos - vWorld);
  // Soft diffuse, a tighter Blinn highlight and a fresnel rim, plus a slow swell: wet, glossy paint.
  vec3 H = normalize(L + V);
  float diff = 0.54 + 0.52 * max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, H), 0.0), 42.0) * 0.65;
  float rim = pow(1.0 - max(dot(n, V), 0.0), 2.5) * 0.28;
  float swell = sin(vWorld.x * 1.7 + vWorld.z * 1.3 + time * 1.9) * 0.03 * cover;
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 col = base * (diff + swell) + vec3(spec + rim) + vec3(0.75, 0.88, 1.0) * fres * 0.35;
  // Darker rim at the puddle edge.
  col *= mix(0.7, 1.0, smoothstep(0.0, 0.6, cover));
  gl_FragColor = vec4(col, cover * min(1.0, opacity + spec * 0.8 + fres * 0.25));
}`;

export function gooMaterial(scene, paintTex, gridW, gridH, colors, { inflate = 0, sampleIn = 0, name = 'goo', opacity = 0.97 } = {}) {
  const m = new B.ShaderMaterial(name, scene, { vertex: 'goo', fragment: 'goo' }, {
    attributes: ['position', 'normal'],
    uniforms: ['world', 'viewProjection', 'inflate', 'gridSize', 'colA', 'colB', 'cameraPos', 'time', 'sampleIn', 'opacity', 'sidesOnly'],
    samplers: ['paintTex'],
    needAlphaBlending: true,
  });
  m.setTexture('paintTex', paintTex);
  m.setVector2('gridSize', new B.Vector2(gridW, gridH));
  m.setColor3('colA', hexColor3(colors[0]));
  m.setColor3('colB', hexColor3(colors[1]));
  m.setFloat('inflate', inflate);
  m.setFloat('sampleIn', sampleIn);
  m.setFloat('opacity', opacity);
  m.setFloat('sidesOnly', inflate > 0 ? 1 : 0);
  m.setFloat('time', 0);
  // One-sided on objects too: this halves the paint coat's pixel work. (The coat once looked missing on
  // objects, but the cause was depth fighting with their outline; the offset below fixes that.)
  m.backFaceCulling = true;
  if (inflate > 0) { m.zOffset = -6; m.zOffsetUnits = -6; }        // pulled toward the camera so it always wins against the object and its outline
  m.onBindObservable.add(() => {
    const cam = scene.activeCamera;
    if (cam) m.getEffect().setVector3('cameraPos', cam.globalPosition);
  });
  return m;
}

// ---------------------------------------------------------------------------
// Toon shading for characters: flat bright color with one soft shadow band,
// a light rim and a small glossy glint (pairs with thick outlines).
B.Effect.ShadersStore.toonVertexShader = `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vN; varying vec3 vW; varying vec4 vC;
void main() {
  vec4 w = world * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(world) * normal); vC = color;
  gl_Position = viewProjection * w;
}`;
B.Effect.ShadersStore.toonFragmentShader = `
precision highp float;
varying vec3 vN; varying vec3 vW; varying vec4 vC;
uniform vec3 lightDir; uniform vec3 cameraPos; uniform float alpha;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPos - vW), l = normalize(lightDir);
  float ndl = dot(n, l);
  float band = smoothstep(-0.35, 0.55, ndl);                 // soft, smooth shading
  vec3 base = vC.rgb;
  vec3 col = base * mix(0.66, 1.08, band);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 2.6);
  col += base * rim * 0.3 + vec3(0.55, 0.7, 1.0) * rim * 0.22;       // cool rim light
  // Fresh-out-of-the-box vinyl: a tight bright glint, a softer sheen around it,
  // and a clear-coat sky reflection along the upper edges.
  vec3 h = normalize(l + v);
  float nh = max(dot(n, h), 0.0);
  col += vec3(0.5) * pow(nh, 110.0) * band + vec3(0.08) * pow(nh, 16.0) * band;
  vec3 h2 = normalize(normalize(vec3(-0.7, 0.45, 0.55)) + v);      // second, dimmer "softbox" from behind
  col += vec3(0.75, 0.85, 1.0) * 0.22 * pow(max(dot(n, h2), 0.0), 70.0);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  col += vec3(0.9, 0.95, 1.0) * fres * 0.16 * smoothstep(-0.2, 0.7, n.y);
  col *= mix(0.88, 1.0, smoothstep(-1.0, 0.2, n.y));                // a little shade underneath
  gl_FragColor = vec4(col, alpha);
}`;
export function toonMaterial(scene, name = 'toon') {
  const m = new B.ShaderMaterial(name, scene, { vertex: 'toon', fragment: 'toon' }, {
    attributes: ['position', 'normal', 'color'],
    uniforms: ['world', 'viewProjection', 'lightDir', 'cameraPos', 'alpha'],
  });
  m.setVector3('lightDir', new B.Vector3(0.35, 1, -0.55));
  m.setFloat('alpha', 1);
  m.onBindObservable.add(mesh => {
    const e = m.getEffect(), cam = scene.activeCamera;
    if (cam) e.setVector3('cameraPos', cam.globalPosition);
    e.setFloat('alpha', mesh ? mesh.visibility : 1);           // fading hidden swimmers
  });
  return m;
}

// ---------------------------------------------------------------------------
// Colored primitive helpers. Every primitive gets per-vertex colors so many
// parts can be merged into one mesh (= one draw call) sharing one material.
export function paintVerts(mesh, hex, alpha = 1) {
  const c = typeof hex === 'string' ? B.Color3.FromHexString(hex) : hex;
  const n = mesh.getTotalVertices();
  const cols = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { cols[i * 4] = c.r; cols[i * 4 + 1] = c.g; cols[i * 4 + 2] = c.b; cols[i * 4 + 3] = alpha; }
  mesh.setVerticesData(B.VertexBuffer.ColorKind, cols);
  return mesh;
}

export class Kit {
  // Curve detail multiplier: 1 on weak devices, higher on capable ones (set by quality preset).
  static detail = 1.8;
  constructor(scene, parent) { this.scene = scene; this.parent = parent; this.parts = []; this.n = 0; }
  // Size-aware detail (characters): big shapes stay smooth, tiny ones (beads, drips, laces) get few polygons.
  static lod = false;
  _seg(n, size = 99, full = 1.0) {
    const f = Kit.lod ? Math.max(0.3, Math.min(1, size / full)) : 1;
    return Math.max(Kit.lod ? 3 : 4, Math.round(n * Kit.detail * f));
  }
  _place(m, color, pos, rot, scale) {
    paintVerts(m, color);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) m.scaling.set(scale[0], scale[1], scale[2]);
    this.parts.push(m);
    return m;
  }
  box(color, w, h, d, pos, rot) {
    return this._place(B.MeshBuilder.CreateBox('p' + this.n++, { width: w, height: h, depth: d }, this.scene), color, pos, rot);
  }
  cyl(color, dTop, dBot, h, pos, rot, tess = 14) {
    return this._place(B.MeshBuilder.CreateCylinder('p' + this.n++, { diameterTop: dTop, diameterBottom: dBot, height: h, tessellation: Math.max(5, this._seg(tess, Math.max(dTop, dBot), 0.42)) }, this.scene), color, pos, rot);
  }
  sphere(color, d, pos, scale, seg = 10, rot) {
    return this._place(B.MeshBuilder.CreateSphere('p' + this.n++, { diameter: d, segments: this._seg(seg, d) }, this.scene), color, pos, rot, scale);
  }
  torus(color, d, thick, pos, rot, tess = 16) {
    return this._place(B.MeshBuilder.CreateTorus('p' + this.n++, { diameter: d, thickness: thick, tessellation: Math.max(6, this._seg(tess, d, 1.6)) }, this.scene), color, pos, rot);
  }
  disc(color, r, pos, rot, tess = 20) {
    return this._place(B.MeshBuilder.CreateDisc('p' + this.n++, { radius: r, tessellation: Math.max(6, this._seg(tess, r * 2, 0.6)), sideOrientation: B.Mesh.DOUBLESIDE }, this.scene), color, pos, rot);
  }
  /** Merge everything added so far into a single mesh. */
  merge(name, material) {
    if (!this.parts.length) return null;
    for (const p of this.parts) p.computeWorldMatrix(true);
    const m = B.Mesh.MergeMeshes(this.parts, true, true, undefined, false, false);
    m.name = name;
    m.material = material;
    if (this.parent) m.parent = this.parent;   // parts were built in the parent's local space
    this.parts = [];
    return m;
  }
}

/**
 * Visual polish: anti-aliasing, soft bloom on bright paint & neon, filmic tone
 * mapping. 'high' = full, 'medium' = lighter, 'low' = off (weak Chromebooks).
 */
export function setupPostFX(scene, camera, quality) {
  if (quality === 'low') return null;
  const hi = quality === 'high' || quality === 'ultra';
  const p = new B.DefaultRenderingPipeline('fx', true, scene, [camera]);
  p.samples = hi ? 4 : 1;
  p.fxaaEnabled = !hi;
  p.bloomEnabled = true;
  p.bloomThreshold = 0.72;
  p.bloomWeight = hi ? 0.35 : 0.25;
  p.bloomKernel = hi ? 48 : 24;
  p.bloomScale = 0.5;
  p.imageProcessingEnabled = true;
  p.imageProcessing.toneMappingEnabled = true;
  p.imageProcessing.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  p.imageProcessing.exposure = 1.0;
  p.imageProcessing.contrast = 1.26;
  p.imageProcessing.vignetteEnabled = hi;
  p.imageProcessing.vignetteWeight = 1.2;
  p.sharpenEnabled = true;
  p.sharpen.edgeAmount = hi ? 0.32 : 0.22;
  return p;
}
