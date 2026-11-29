// Detailed prop library. Each prop = list of {geometry, material} parts (merged per material)
// so they can be instanced cheaply across the world.
import * as THREE from '../../lib/three.module.min.js';
import { mergeGeometries } from '../../lib/addons/utils/BufferGeometryUtils.js';
import { TEX, makeRng } from '../gfx/textures.js';

export const M = {};
export function initMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  M.wood = std({ map: TEX.wood, normalMap: TEX.woodN, roughness: 0.85 });
  M.darkWood = std({ map: TEX.darkWood, normalMap: TEX.woodN, roughness: 0.8 });
  M.plank = std({ map: TEX.deck, normalMap: TEX.deckN, roughness: 0.85 });
  M.hull = std({ map: TEX.hull, normalMap: TEX.hullN, roughness: 0.8 });
  M.iron = std({ map: TEX.metal, color: 0x7a7a7a, roughness: 0.55, metalness: 0.85 });
  M.gold = std({ color: 0xd8aa48, roughness: 0.3, metalness: 1 });
  M.brass = std({ color: 0xb08840, roughness: 0.35, metalness: 1 });
  M.rope = std({ map: TEX.rope, roughness: 0.95 });
  M.cloth = std({ map: TEX.sail, roughness: 0.95, side: THREE.DoubleSide });
  M.redCloth = std({ map: TEX.sailRed, roughness: 0.95, side: THREE.DoubleSide });
  M.stone = std({ map: TEX.bricks, normalMap: TEX.bricksN, roughness: 0.9 });
  M.rock = std({ map: TEX.rock, normalMap: TEX.rockN, roughness: 0.92, vertexColors: true });
  M.thatch = std({ map: TEX.thatch, roughness: 1 });
  M.bark = std({ map: TEX.darkWood, normalMap: TEX.woodN, roughness: 0.95, color: 0xb8a088 });
  M.palmBark = std({ map: TEX.wood, normalMap: TEX.woodN, roughness: 0.95, color: 0xc8b090 });
  M.leaf = std({ map: TEX.leaf, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.75 });
  M.leafDry = std({ map: TEX.leafDry, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
  M.bush = std({ map: TEX.bush, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  M.bushDark = std({ map: TEX.bushDark, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  M.glow = std({ color: 0xffc070, emissive: 0xffa040, emissiveIntensity: 2.2, roughness: 0.4 });
  M.fire = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  M.bone = std({ color: 0xd8ccaa, roughness: 0.7 });
  M.coconut = std({ color: 0x5a3a1e, roughness: 0.8 });
  M.paint = std({ color: 0xe8e0cc, roughness: 0.8 });
  M.redPaint = std({ color: 0x9a2a22, roughness: 0.75 });
  M.bluePaint = std({ color: 0x2a4a7a, roughness: 0.75 });
  M.lava = new THREE.MeshBasicMaterial({ color: 0xff5a10 });
  M.ghost = std({ color: 0x40ffb0, emissive: 0x30ff90, emissiveIntensity: 2, transparent: true, opacity: 0.8 });
  M.straw = std({ color: 0xc9a860, roughness: 1 });
  M.glass = std({ color: 0x3a6a4a, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.75 });
  M.clothStripe = std({ map: stripeTex('#b8322a', '#efe2c4'), roughness: 0.95, side: THREE.DoubleSide });
  M.clothStripeB = std({ map: stripeTex('#2a5a8a', '#efe2c4'), roughness: 0.95, side: THREE.DoubleSide });
  M.clothStripeG = std({ map: stripeTex('#2f6a3a', '#efe2c4'), roughness: 0.95, side: THREE.DoubleSide });
  M.parchment = std({ color: 0xe0cfa0, roughness: 0.9 });
  M.cursed = std({ color: 0x2a3a3a, emissive: 0x20a080, emissiveIntensity: 0.6, roughness: 0.6, metalness: 0.4 });
  return M;
}
function stripeTex(a, b) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 8, 0, 8, 8); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------- geometry helpers ----------------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
function xf(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  tmpM.compose(tmpP.set(...p), tmpQ.setFromEuler(tmpE.set(...r)), tmpS.set(...s));
  g.applyMatrix4(tmpM);
  return g;
}
function uvScale(g, su, sv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; }
const box = (w, h, d, p, r, uv = 1) => uvScale(xf(new THREE.BoxGeometry(w, h, d), p, r), uv * Math.max(w, d), uv * h);
const cyl = (rt, rb, h, seg, p, r, uvs = 1) => uvScale(xf(new THREE.CylinderGeometry(rt, rb, h, seg, 1), p, r), uvs, uvs * h);
const sph = (rad, p, s = [1, 1, 1], ws = 12, hs = 8) => xf(new THREE.SphereGeometry(rad, ws, hs), p, [0, 0, 0], s);
const tor = (R, r, p, rot, arc = Math.PI * 2, seg = 24) => xf(new THREE.TorusGeometry(R, r, 6, seg, arc), p, rot);
function lathe(profile, seg, p = [0, 0, 0], r = [0, 0, 0]) { return xf(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg), p, r); }
// strip all attributes except position/normal/uv so merge works
function clean(g) {
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
  return ng;
}
function build(parts) {
  // parts: {matName: [geos]}
  const out = [];
  for (const k in parts) {
    if (!parts[k].length) continue;
    const g = mergeGeometries(parts[k].map(clean), false);
    g.computeBoundingSphere();
    out.push({ geometry: g, material: M[k], name: k });
  }
  return out;
}
function addColorAttr(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// ---------------- prop builders ----------------
const B = {};
B.barrel = () => {
  const prof = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push([0.3 + Math.sin(t * Math.PI) * 0.055, t * 0.9]); }
  const body = lathe([[0, 0.02], ...prof, [0, 0.88]], 18);
  uvScale(body, 3, 1);
  const hoops = [0.1, 0.3, 0.6, 0.8].map((y) => tor(0.3 + Math.sin((y / 0.9) * Math.PI) * 0.055 + 0.008, 0.012, [0, y, 0], [Math.PI / 2, 0, 0]));
  const lid = cyl(0.29, 0.29, 0.02, 18, [0, 0.875, 0]);
  return build({ wood: [body, lid], iron: hoops });
};
B.crate = () => {
  const s = 0.7;
  const core = box(s * 0.96, s * 0.96, s * 0.96, [0, s / 2, 0]);
  const frame = [];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) frame.push(box(0.07, s, 0.07, [x * s * 0.47, s / 2, z * s * 0.47]));
  for (const y of [0.04, s - 0.04]) for (const r of [0, Math.PI / 2]) for (const sg of [1, -1]) frame.push(xf(new THREE.BoxGeometry(s, 0.07, 0.07), [0, y, 0], [0, r, 0]).translate(0, 0, 0) && box(s, 0.07, 0.07, [r ? sg * s * 0.47 : 0, y, r ? 0 : sg * s * 0.47], [0, r, 0]));
  for (const sg of [1, -1]) frame.push(box(0.06, s * 1.3, 0.04, [0, s / 2, sg * s * 0.48], [0, 0, Math.PI / 4]));
  return build({ wood: [core], darkWood: frame });
};
B.chest = (tier = 0) => {
  const woods = ['wood', 'darkWood', 'darkWood', 'darkWood', 'cursed'];
  const metals = ['iron', 'iron', 'brass', 'gold', 'gold'];
  const w = 0.75, d = 0.45, h = 0.34;
  const body = box(w, h, d, [0, h / 2, 0]);
  const lid = xf(new THREE.CylinderGeometry(d / 2, d / 2, w, 16, 1, false, 0, Math.PI), [0, h, 0], [0, 0, Math.PI / 2]);
  uvScale(lid, 1, 1);
  const bands = [];
  for (const x of [-w * 0.36, 0, w * 0.36]) {
    bands.push(box(0.05, h + 0.01, d + 0.02, [x, h / 2, 0]));
    bands.push(xf(new THREE.CylinderGeometry(d / 2 + 0.012, d / 2 + 0.012, 0.05, 16, 1, true, 0, Math.PI), [x, h, 0], [0, 0, Math.PI / 2]));
  }
  bands.push(box(0.11, 0.13, 0.03, [0, h - 0.02, d / 2 + 0.01]));
  for (const sx of [1, -1]) bands.push(tor(0.05, 0.01, [sx * (w / 2 + 0.01), h * 0.6, 0], [0, Math.PI / 2, 0], Math.PI));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) bands.push(box(0.06, 0.06, 0.06, [x * (w / 2 - 0.02), 0.03, z * (d / 2 - 0.02)]));
  const parts = { [woods[tier]]: [body, lid], [metals[tier]]: bands };
  if (tier >= 3) parts.glow = [box(0.04, 0.05, 0.02, [0, h - 0.035, d / 2 + 0.03])];
  return build(parts);
};
B.skull = () => {
  const s = sph(0.11, [0, 0.1, 0], [1, 0.95, 1.1], 14, 10);
  const jaw = box(0.12, 0.05, 0.1, [0, 0.03, 0.04]);
  return build({ bone: [s, jaw] });
};
B.lantern = () => {
  const glass = cyl(0.09, 0.09, 0.2, 8, [0, 0.16, 0]);
  const frame = [cyl(0.11, 0.11, 0.03, 8, [0, 0.05, 0]), cyl(0.05, 0.12, 0.08, 8, [0, 0.3, 0]), tor(0.04, 0.008, [0, 0.38, 0], [0, 0, 0])];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; frame.push(box(0.012, 0.22, 0.012, [Math.cos(a) * 0.1, 0.16, Math.sin(a) * 0.1])); }
  return build({ glow: [glass], iron: frame });
};
B.lanternPost = () => {
  const post = cyl(0.06, 0.08, 2.4, 8, [0, 1.2, 0]);
  const arm = box(0.05, 0.05, 0.5, [0, 2.3, 0.22]);
  const hook = tor(0.04, 0.006, [0, 2.25, 0.44], [0, Math.PI / 2, 0]);
  const L = B.lantern();
  const lg = L.find((p) => p.name === 'glow').geometry.clone().translate(0, 1.82, 0.44);
  const li = L.find((p) => p.name === 'iron').geometry.clone().translate(0, 1.82, 0.44);
  return build({ darkWood: [post, arm], iron: [hook, li], glow: [lg] });
};
B.torch = () => build({ darkWood: [cyl(0.03, 0.04, 1.5, 6, [0, 0.75, 0])], iron: [cyl(0.07, 0.04, 0.15, 8, [0, 1.5, 0])], fire: [xf(new THREE.ConeGeometry(0.09, 0.32, 8), [0, 1.72, 0])] });
B.campfire = () => {
  const logs = [];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; logs.push(cyl(0.06, 0.06, 0.8, 7, [Math.cos(a) * 0.2, 0.15, Math.sin(a) * 0.2], [0.9, a, 0])); }
  const stones = [];
  const rng = makeRng(5);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; stones.push(xf(new THREE.DodecahedronGeometry(0.12 + rng() * 0.05, 0), [Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55], [rng(), rng(), rng()], [1, 0.7, 1])); }
  return build({ darkWood: logs, stone: stones, fire: [xf(new THREE.ConeGeometry(0.28, 0.8, 8), [0, 0.5, 0]), xf(new THREE.ConeGeometry(0.16, 0.55, 8), [0.12, 0.4, 0.08])] });
};
B.palm = (variant = 0) => {
  const rng = makeRng(100 + variant * 17);
  const H = 7 + variant * 1.6 + rng() * 2;
  const bend = 0.12 + rng() * 0.18;
  const segs = 14;
  const trunk = [];
  let p = new THREE.Vector3(0, 0, 0);
  let dir = new THREE.Vector3(0, 1, 0);
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    pts.push(p.clone());
    const t = i / segs;
    dir.set(Math.sin(t * bend * 2.2) * 0.9, 1, 0).normalize();
    p = p.clone().addScaledVector(dir, H / segs);
  }
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[i + 1];
    const r0 = 0.24 - (i / segs) * 0.1, r1 = 0.24 - ((i + 1) / segs) * 0.1;
    const g = new THREE.CylinderGeometry(r1, r0 * 1.06, a.distanceTo(b), 10, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.applyQuaternion(q); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    uvScale(g, 1, 0.5);
    trunk.push(g);
    // ring ridge
    trunk.push(xf(new THREE.TorusGeometry(r0 * 1.02, 0.022, 4, 10), [a.x, a.y, a.z], [Math.PI / 2 - (b.x - a.x) * 0.5, 0, 0]));
  }
  const top = pts[segs];
  // fronds
  const fronds = [];
  const nF = 9;
  for (let f = 0; f < nF; f++) {
    const ang = (f / nF) * Math.PI * 2 + rng() * 0.3;
    const len = 3.2 + rng() * 1.2;
    const droop = 0.6 + rng() * 0.5;
    const n = 8;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = t * len, y = Math.sin(t * Math.PI * 0.45) * 0.9 - t * t * len * droop * 0.55;
      const w = 0.62 * Math.sin(Math.min(1, t * 1.25) * Math.PI) + 0.05;
      const twist = t * 0.5;
      pos.push(x, y + Math.sin(twist) * w * 0.3, -w * Math.cos(twist) * 0.5, x, y - Math.sin(twist) * w * 0.3, w * Math.cos(twist) * 0.5);
      uv.push(0, t, 1, t);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    g.rotateY(ang); g.translate(top.x, top.y, top.z);
    fronds.push(g);
  }
  const coco = [];
  for (let i = 0; i < 4; i++) { const a = rng() * Math.PI * 2; coco.push(sph(0.13, [top.x + Math.cos(a) * 0.22, top.y - 0.25, top.z + Math.sin(a) * 0.22], [1, 1.1, 1], 8, 6)); }
  return build({ palmBark: trunk, [variant === 2 ? 'leafDry' : 'leaf']: fronds, coconut: coco });
};
B.tree = (variant = 0) => {
  const rng = makeRng(300 + variant * 13);
  const H = 5 + rng() * 3;
  const trunk = [cyl(0.18, 0.32, H, 9, [0, H / 2, 0])];
  for (let i = 0; i < 3; i++) { const a = rng() * 6.28; trunk.push(cyl(0.06, 0.12, 2, 6, [Math.cos(a) * 0.6, H * 0.75, Math.sin(a) * 0.6], [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8])); }
  const leaves = [];
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, r = rng() * 1.8, y = H - 0.4 + rng() * 2.4;
    const s = 1.6 + rng() * 1.4;
    for (let k = 0; k < 2; k++) leaves.push(xf(new THREE.PlaneGeometry(s, s), [Math.cos(a) * r, y, Math.sin(a) * r], [rng() * 0.6 - 0.3, a + k * Math.PI / 2, rng() * 0.6]));
  }
  return build({ bark: trunk, [variant % 2 ? 'bushDark' : 'bush']: leaves });
};
B.bush = (variant = 0) => {
  const rng = makeRng(500 + variant);
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2, r = rng() * 0.5, s = 0.9 + rng() * 0.8;
    leaves.push(xf(new THREE.PlaneGeometry(s, s * 0.8), [Math.cos(a) * r, s * 0.35, Math.sin(a) * r], [rng() * 0.5 - 0.25, a, 0]));
  }
  return build({ [variant % 2 ? 'bushDark' : 'bush']: leaves });
};
B.fern = () => {
  const rng = makeRng(77);
  const g = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.push(xf(new THREE.PlaneGeometry(0.4, 1.1), [Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3], [-0.9, a, 0])); }
  return build({ leaf: g });
};
B.rock = (variant = 0) => {
  const rng = makeRng(900 + variant * 7);
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const sx = 0.8 + rng() * 0.6, sy = 0.5 + rng() * 0.5, sz = 0.8 + rng() * 0.5;
  const k = [rng() * 10, rng() * 10, rng() * 10];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3 + k[0]) * 0.12 + Math.sin(v.y * 4 + k[1]) * 0.1 + Math.sin(v.z * 5 + k[2]) * 0.08 + Math.sin((v.x + v.z) * 9) * 0.035;
    const flat = v.y < -0.3 ? 0.3 : 1;
    v.multiplyScalar(1 + n);
    v.set(v.x * sx, Math.max(v.y * sy, -0.25 * flat), v.z * sz);
    // facet
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  addColorAttr(g, (x, y, z) => { const t = 0.75 + 0.25 * Math.sin(x * 3 + z * 2) + (y > 0.3 * sy ? 0.12 : 0); const moss = y > 0.35 * sy && Math.sin(x * 5 + z * 4) > 0.2; return moss ? [0.55 * t, 0.68 * t, 0.42 * t] : [t, t * 0.97, t * 0.93]; });
  const ng = g.toNonIndexed();
  // planar uv
  const pp = ng.attributes.position, uv = new Float32Array(pp.count * 2);
  for (let i = 0; i < pp.count; i++) { uv[i * 2] = (pp.getX(i) + pp.getZ(i)) * 0.5; uv[i * 2 + 1] = pp.getY(i) * 0.5; }
  ng.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  ng.computeBoundingSphere();
  return [{ geometry: ng, material: M.rock, name: 'rock' }];
};
B.dock = () => {
  // 4m x 2.6m segment
  const deck = box(2.6, 0.12, 4, [0, 0, 0], [0, 0, 0], 0.5);
  const posts = [], rails = [];
  for (const x of [-1.25, 1.25]) for (const z of [-1.9, 1.9]) posts.push(cyl(0.13, 0.15, 5, 8, [x, -1.9, z]));
  for (const x of [-1.25, 1.25]) { rails.push(cyl(0.05, 0.05, 1.1, 6, [x, 0.55, 0])); }
  const beams = [box(2.7, 0.18, 0.18, [0, -0.15, 1.9]), box(2.7, 0.18, 0.18, [0, -0.15, -1.9]), box(0.18, 0.18, 4, [1.25, -0.15, 0]), box(0.18, 0.18, 4, [-1.25, -0.15, 0])];
  const rope = [cyl(0.025, 0.025, 4, 5, [1.25, 0.95, 0], [Math.PI / 2, 0, 0]), cyl(0.025, 0.025, 4, 5, [-1.25, 0.95, 0], [Math.PI / 2, 0, 0])];
  for (const x of [-1.25, 1.25]) for (const z of [-1.9, 1.9]) rails.push(cyl(0.07, 0.07, 1.1, 6, [x, 0.55, z]));
  return build({ plank: [deck], darkWood: [...posts, ...beams, ...rails], rope });
};
B.hut = () => {
  const W = 4, D = 3.6, H = 2.6;
  const walls = [box(W, H, 0.15, [0, H / 2, -D / 2]), box(0.15, H, D, [W / 2, H / 2, 0]), box(0.15, H, D, [-W / 2, H / 2, 0]),
    box(1.4, H, 0.15, [-W / 2 + 0.7, H / 2, D / 2]), box(1.4, H, 0.15, [W / 2 - 0.7, H / 2, D / 2]), box(1.2, 0.6, 0.15, [0, H - 0.3, D / 2])];
  const frame = [];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) frame.push(cyl(0.12, 0.14, H + 0.3, 7, [x * W / 2, (H + 0.3) / 2, z * D / 2]));
  frame.push(box(W + 0.3, 0.15, 0.15, [0, H, D / 2 + 0.05]), box(W + 0.3, 0.15, 0.15, [0, H, -D / 2 - 0.05]));
  const roof = xf(new THREE.ConeGeometry(3.7, 2.3, 4, 1, true), [0, H + 1.1, 0], [0, Math.PI / 4, 0], [1, 1, 0.92]);
  uvScale(roof, 4, 2);
  const floor = box(W, 0.1, D, [0, 0.05, 0]);
  return build({ plank: walls.concat([floor]), darkWood: frame, thatch: [roof] });
};
B.tavern = () => {
  const W = 9, D = 7, H1 = 3.2, H2 = 2.8;
  const st = [box(W, 0.8, D, [0, 0.4, 0])];
  const walls = [];
  for (const [w, d, x, z] of [[W, 0.2, 0, -D / 2], [0.2, D, W / 2, 0], [0.2, D, -W / 2, 0], [3.3, 0.2, -W / 2 + 1.65, D / 2], [3.3, 0.2, W / 2 - 1.65, D / 2]]) walls.push(box(w, H1, d, [x, 0.8 + H1 / 2, z]));
  walls.push(box(2.4, 1, 0.2, [0, 0.8 + H1 - 0.5, D / 2]));
  const up = [box(W + 0.6, H2, D + 0.6, [0, 0.8 + H1 + H2 / 2, 0])];
  const beams = [];
  for (let i = -2; i <= 2; i++) beams.push(box(0.22, H2, 0.1, [i * (W + 0.6) / 4.5, 0.8 + H1 + H2 / 2, D / 2 + 0.33]));
  beams.push(box(W + 0.7, 0.22, 0.12, [0, 0.8 + H1 + 0.1, D / 2 + 0.34]), box(W + 0.7, 0.22, 0.12, [0, 0.8 + H1 + H2 - 0.1, D / 2 + 0.34]));
  for (const sx of [1, -1]) for (let i = 0; i < 2; i++) beams.push(box(0.12, H2 * 1.1, 0.22, [sx * (W / 2 + 0.33), 0.8 + H1 + H2 / 2, (i ? 1 : -1) * D * 0.3], [0, 0, 0]));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) beams.push(box(0.3, H1, 0.3, [x * W / 2, 0.8 + H1 / 2, z * D / 2]));
  const roofG = new THREE.CylinderGeometry(0.01, 6.2, 3.6, 4, 1, true);
  const roof = xf(roofG, [0, 0.8 + H1 + H2 + 1.75, 0], [0, Math.PI / 4, 0], [1.15, 1, 0.92]);
  uvScale(roof, 5, 2);
  const chimney = [box(0.8, 3, 0.8, [W / 2 - 1.2, 0.8 + H1 + H2 + 1.6, -1.5])];
  const win = [];
  for (let i = -1; i <= 1; i += 2) win.push(box(1.1, 0.8, 0.05, [i * 2.6, 0.8 + H1 + H2 / 2, D / 2 + 0.32]));
  for (let i = -1; i <= 1; i += 2) win.push(box(1.1, 1, 0.05, [i * 3.2, 0.8 + H1 / 2 + 0.3, D / 2 + 0.11]));
  const sign = [box(1.4, 0.8, 0.08, [W / 2 + 0.3, 0.8 + H1 - 0.6, D / 2 + 0.9])];
  const signArm = [box(0.08, 0.08, 1.2, [W / 2 + 0.3, 0.8 + H1 + 0.1, D / 2 + 0.6])];
  const stairs = [];
  for (let i = 0; i < 3; i++) stairs.push(box(2.4, 0.27, 0.4, [0, 0.135 + i * 0.27, D / 2 + 1.0 - i * 0.4]));
  return build({ stone: st, plank: walls.concat(stairs), paint: up, darkWood: beams.concat(signArm, sign), thatch: [roof], glow: win, redPaint: chimney });
};
B.stall = (variant = 0) => {
  const posts = [];
  for (const [x, z] of [[1.4, 0.9], [1.4, -0.9], [-1.4, 0.9], [-1.4, -0.9]]) posts.push(cyl(0.06, 0.07, 2.6, 6, [x, 1.3, z]));
  const counter = [box(3, 1, 0.6, [0, 0.5, 0.7])];
  const shelves = [box(3, 0.08, 0.5, [0, 1.3, -0.7]), box(3, 0.08, 0.5, [0, 1.9, -0.7])];
  const awn = xf(new THREE.PlaneGeometry(3.4, 2.3, 1, 1), [0, 2.7, 0.1], [-Math.PI / 2 + 0.25, 0, 0]);
  uvScale(awn, 4, 1);
  const wares = [box(0.3, 0.3, 0.3, [-0.9, 1.15, 0.7]), box(0.25, 0.2, 0.25, [0.6, 1.1, 0.6]), cyl(0.12, 0.12, 0.3, 8, [1, 1.15, 0.7])];
  return build({ darkWood: posts.concat(shelves), plank: counter, [['clothStripe', 'clothStripeB', 'clothStripeG'][variant % 3]]: [awn], wood: wares });
};
B.fortWall = () => {
  const L = 10, H = 6, T = 2;
  const wall = [box(L, H, T, [0, H / 2, 0], [0, 0, 0], 0.3)];
  for (let i = 0; i < 5; i++) wall.push(box(1.2, 1, T + 0.2, [-L / 2 + 1 + i * 2, H + 0.5, 0], [0, 0, 0], 0.3));
  wall.push(box(L, 0.3, T + 0.5, [0, H, 0], [0, 0, 0], 0.3));
  return build({ stone: wall });
};
B.fortTower = () => {
  const R = 3.2, H = 10;
  const t = [cyl(R, R * 1.12, H, 18, [0, H / 2, 0], [0, 0, 0], 0.3), cyl(R + 0.5, R + 0.5, 0.5, 18, [0, H, 0], [0, 0, 0], 0.3)];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; t.push(box(1.1, 1.1, 0.8, [Math.cos(a) * (R + 0.2), H + 0.8, Math.sin(a) * (R + 0.2)], [0, -a, 0], 0.3)); }
  const door = [box(1.6, 2.6, 0.3, [0, 1.3, R * 1.06])];
  return build({ stone: t, darkWood: door });
};
B.gate = () => {
  const pillars = [box(2, 8, 2.4, [-3, 4, 0], [0, 0, 0], 0.3), box(2, 8, 2.4, [3, 4, 0], [0, 0, 0], 0.3), box(8, 2, 2.4, [0, 7.5, 0], [0, 0, 0], 0.3)];
  const door = [box(4, 6, 0.3, [0, 3, 0.4])];
  const iron = [];
  for (let i = -1; i <= 1; i++) iron.push(box(4.1, 0.15, 0.06, [0, 1 + (i + 1) * 2, 0.6]));
  return build({ stone: pillars, darkWood: door, iron });
};
B.fortCannon = () => {
  const barrel = lathe([[0, 0], [0.24, 0], [0.26, 0.15], [0.22, 0.3], [0.2, 1.6], [0.17, 2.3], [0.21, 2.35], [0.2, 2.45], [0.1, 2.45], [0.1, 2.4]], 14, [0, 0.75, -0.9], [Math.PI / 2, 0, 0]);
  const car = [box(0.9, 0.35, 1.6, [0, 0.45, -0.3]), box(0.12, 0.5, 1.4, [0.42, 0.65, -0.3]), box(0.12, 0.5, 1.4, [-0.42, 0.65, -0.3])];
  const wheels = [];
  for (const x of [-0.5, 0.5]) for (const z of [-0.8, 0.3]) wheels.push(cyl(0.25, 0.25, 0.1, 12, [x, 0.25, z], [0, 0, Math.PI / 2]));
  return build({ iron: [barrel], darkWood: car.concat(wheels) });
};
B.totem = () => {
  const g = [];
  for (let i = 0; i < 3; i++) {
    g.push(cyl(0.45, 0.5, 1.1, 10, [0, 0.55 + i * 1.1, 0]));
    g.push(box(0.2, 0.2, 0.3, [0, 0.6 + i * 1.1, 0.48])); // nose
    g.push(box(0.6, 0.12, 0.12, [0, 0.85 + i * 1.1, 0.42])); // brow
    for (const sx of [1, -1]) g.push(box(0.3, 0.12, 0.3, [sx * 0.55, 0.7 + i * 1.1, 0]));
  }
  g.push(box(1.8, 0.2, 0.3, [0, 3.4, 0]));
  return build({ darkWood: g, glow: [box(0.12, 0.08, 0.05, [0.15, 0.95, 0.47]), box(0.12, 0.08, 0.05, [-0.15, 0.95, 0.47])] });
};
B.statue = () => {
  const base = [box(2, 1, 2, [0, 0.5, 0], [0, 0, 0], 0.3), box(1.6, 0.4, 1.6, [0, 1.2, 0], [0, 0, 0], 0.3)];
  const fig = [cyl(0.35, 0.5, 2.2, 10, [0, 2.5, 0]), sph(0.38, [0, 3.95, 0], [1, 1.1, 1]), cyl(0.12, 0.12, 1.4, 6, [0.55, 3.0, 0.2], [0.3, 0, 0.4]), xf(new THREE.ConeGeometry(0.5, 0.6, 3), [0, 4.45, 0], [0, 0, 0])];
  return build({ stone: base.concat(fig) });
};
B.well = () => build({ stone: [lathe([[0.9, 0], [0.9, 0.9], [0.7, 0.9], [0.7, 0]], 16)], darkWood: [box(0.12, 2, 0.12, [0.8, 1, 0]), box(0.12, 2, 0.12, [-0.8, 1, 0]), cyl(0.1, 0.1, 1.8, 8, [0, 1.8, 0], [0, 0, Math.PI / 2])], thatch: [xf(new THREE.ConeGeometry(1.3, 0.8, 4, 1, true), [0, 2.4, 0], [0, Math.PI / 4, 0])], rope: [cyl(0.02, 0.02, 1, 4, [0, 1.3, 0])] });
B.signpost = () => {
  const p = [cyl(0.07, 0.08, 2.4, 6, [0, 1.2, 0])];
  p.push(box(1.1, 0.25, 0.05, [0.4, 2.1, 0], [0, 0, 0.05]), box(1.0, 0.25, 0.05, [-0.35, 1.75, 0], [0, 0.5, -0.06]), box(0.9, 0.25, 0.05, [0.3, 1.4, 0.05], [0, -0.6, 0.04]));
  return build({ darkWood: p });
};
B.fence = () => {
  const g = [];
  for (const x of [-1.5, 0, 1.5]) g.push(cyl(0.06, 0.07, 1.2, 6, [x, 0.6, 0]));
  g.push(box(3.1, 0.1, 0.05, [0, 0.85, 0.05]), box(3.1, 0.1, 0.05, [0, 0.45, 0.05]));
  return build({ darkWood: g });
};
B.flagpole = () => build({ darkWood: [cyl(0.08, 0.12, 9, 8, [0, 4.5, 0])], gold: [sph(0.14, [0, 9.05, 0])], redCloth: [xf(new THREE.PlaneGeometry(2.2, 1.4, 6, 3), [1.15, 8.2, 0])] });
B.lighthouse = () => {
  const g = [];
  for (let i = 0; i < 4; i++) g.push(cyl(2.1 - (i + 1) * 0.25, 2.1 - i * 0.25, 3.5, 16, [0, 1.75 + i * 3.5, 0]));
  const red = [];
  for (let i = 0; i < 4; i++) red.push(cyl(2.1 - i * 0.25 - 0.12 + 0.03, 2.1 - i * 0.25 - 0.06 + 0.03, 0.8, 16, [0, 1.75 + i * 3.5 + 1.0, 0]));
  return build({ paint: g, redPaint: red.concat([xf(new THREE.ConeGeometry(1.6, 1.6, 12), [0, 17.2, 0])]), iron: [cyl(1.7, 1.7, 0.2, 16, [0, 14.1, 0]), cyl(0.9, 0.9, 0.15, 12, [0, 16.3, 0])], glow: [cyl(0.85, 0.85, 2, 12, [0, 15.2, 0])] });
};
B.rowboat = () => {
  const g = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  xf(g, [0, 0.5, 0], [0, 0, 0], [0.75, 0.5, 1.9]);
  uvScale(g, 4, 1);
  const seats = [box(1.3, 0.06, 0.3, [0, 0.42, 0.4]), box(1.1, 0.06, 0.3, [0, 0.42, -0.6])];
  const oars = [cyl(0.03, 0.03, 2.4, 5, [0.5, 0.5, 0], [0.2, 0, 1.4])];
  const gm = new THREE.MeshStandardMaterial({ map: TEX.hull, side: THREE.DoubleSide, roughness: 0.8 });
  const parts = build({ wood: seats.concat(oars) });
  parts.push({ geometry: clean(g), material: gm, name: 'boat' });
  return parts;
};
B.tent = () => {
  const t = xf(new THREE.ConeGeometry(2, 2.6, 6, 1, true), [0, 1.3, 0]);
  uvScale(t, 2, 1);
  return build({ cloth: [t], darkWood: [cyl(0.05, 0.05, 3, 5, [0, 1.5, 0])] });
};
B.cargo = () => {
  const c = B.crate(), b = B.barrel();
  const parts = { wood: [], darkWood: [], iron: [], rope: [] };
  const add = (pp, x, y, z, ry = 0) => { for (const p of pp) { const g = p.geometry.clone(); g.rotateY(ry); g.translate(x, y, z); (parts[p.name] || (parts[p.name] = [])).push(g); } };
  add(c, 0, 0, 0); add(c, 0.75, 0, 0.1, 0.3); add(c, 0.3, 0.7, 0.05, 0.6); add(b, -0.8, 0, 0.2); add(b, -0.7, 0, -0.6);
  parts.rope.push(tor(0.3, 0.05, [0.9, 0.05, -0.8], [Math.PI / 2, 0, 0]), tor(0.26, 0.05, [0.9, 0.13, -0.8], [Math.PI / 2, 0, 0]));
  return build(parts);
};
B.ropeCoil = () => build({ rope: [0, 1, 2, 3].map((i) => tor(0.32 - i * 0.02, 0.045, [0, 0.05 + i * 0.08, 0], [Math.PI / 2, 0, 0])) });
B.anchorProp = () => build({ iron: [cyl(0.08, 0.08, 2.4, 8, [0, 1.3, 0]), box(1.2, 0.14, 0.14, [0, 2.2, 0]), tor(0.9, 0.08, [0, 1.0, 0], [0, 0, Math.PI], Math.PI), tor(0.18, 0.05, [0, 2.6, 0], [0, 0, 0])] });
B.boneHeap = () => {
  const rng = makeRng(31);
  const g = [];
  for (let i = 0; i < 9; i++) g.push(cyl(0.035, 0.035, 0.5, 5, [rng() - 0.5, 0.06, rng() - 0.5], [Math.PI / 2, rng() * 6, 0.2]));
  const sk = B.skull()[0].geometry.clone().translate(0.1, 0.05, 0.1);
  const sk2 = B.skull()[0].geometry.clone().rotateY(1).translate(-0.25, 0.02, -0.2);
  return build({ bone: g.concat([sk, sk2]) });
};
B.pillar = (broken = 0) => build({ stone: [cyl(0.55, 0.6, broken ? 2.5 : 5, 12, [0, broken ? 1.25 : 2.5, 0], [0, 0, 0], 0.4), box(1.5, 0.4, 1.5, [0, 0.2, 0], [0, 0, 0], 0.4)].concat(broken ? [] : [box(1.4, 0.4, 1.4, [0, 5.2, 0], [0, 0, 0], 0.4)]) });
B.arch = () => {
  const g = [cyl(0.6, 0.7, 6, 10, [-3, 3, 0], [0, 0, 0], 0.4), cyl(0.6, 0.7, 6, 10, [3, 3, 0], [0, 0, 0], 0.4)];
  g.push(xf(new THREE.TorusGeometry(3, 0.6, 8, 16, Math.PI), [0, 6, 0], [0, 0, 0]));
  return build({ stone: g });
};
B.buoy = () => build({ redPaint: [lathe([[0, 0], [0.6, 0.0], [0.7, 0.4], [0.3, 1.2], [0, 1.25]], 12)], iron: [cyl(0.04, 0.04, 1.6, 5, [0, 1.8, 0])], glow: [sph(0.15, [0, 2.6, 0])] });
B.dummy = () => build({ darkWood: [cyl(0.06, 0.06, 2.2, 6, [0, 1.1, 0]), box(1.3, 0.08, 0.08, [0, 1.5, 0])], straw: [cyl(0.25, 0.28, 0.8, 8, [0, 1.3, 0]), sph(0.2, [0, 1.95, 0])], cloth: [cyl(0.3, 0.3, 0.12, 8, [0, 1.05, 0])] });
B.bottle = () => build({ glass: [lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.05, 0.16], [0.02, 0.2], [0.016, 0.28], [0, 0.28]], 8)] });
B.cart = () => build({ wood: [box(1.4, 0.1, 2.2, [0, 0.6, 0]), box(1.4, 0.5, 0.06, [0, 0.85, 1.07]), box(1.4, 0.5, 0.06, [0, 0.85, -1.07]), box(0.06, 0.5, 2.2, [0.7, 0.85, 0]), box(0.06, 0.5, 2.2, [-0.7, 0.85, 0])], darkWood: [cyl(0.45, 0.45, 0.1, 12, [0.8, 0.45, 0], [0, 0, Math.PI / 2]), cyl(0.45, 0.45, 0.1, 12, [-0.8, 0.45, 0], [0, 0, Math.PI / 2]), box(0.08, 0.08, 1.6, [0.25, 0.6, 1.8]), box(0.08, 0.08, 1.6, [-0.25, 0.6, 1.8])] });
B.lavaRock = () => { const r = B.rock(3); return r.concat(build({ lava: [sph(0.4, [0.2, 0.3, 0.2], [1, 0.4, 1], 8, 6)] })); };
B.mushroom = () => build({ paint: [cyl(0.06, 0.08, 0.4, 6, [0, 0.2, 0])], redPaint: [sph(0.22, [0, 0.42, 0], [1, 0.5, 1], 10, 6)] });
B.grassTuft = () => {
  const g = [];
  for (let i = 0; i < 3; i++) g.push(xf(new THREE.PlaneGeometry(0.9, 0.7), [0, 0.35, 0], [0, (i / 3) * Math.PI, 0]));
  const mat = new THREE.MeshStandardMaterial({ map: TEX.grassBlade, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  return [{ geometry: mergeGeometries(g.map(clean)), material: mat, name: 'grass' }];
};
B.wreck = () => {
  // broken hull halves + ribs
  const hull = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 1.2, Math.PI / 2, Math.PI / 2);
  xf(hull, [0, 0.6, 0], [0.2, 0.5, 0.35], [2.6, 2.0, 7.5]);
  uvScale(hull, 6, 2);
  const ribs = [];
  for (let i = 0; i < 7; i++) ribs.push(tor(2.3, 0.12, [0.3, 1.2, -4 + i * 1.2], [0.2, 0.2, Math.PI + 0.3], Math.PI * 0.7));
  const mast = [cyl(0.2, 0.25, 9, 8, [1.5, 1.5, 1], [1.3, 0.4, 0.2])];
  const gm = new THREE.MeshStandardMaterial({ map: TEX.hull, side: THREE.DoubleSide, roughness: 0.85, color: 0xa09080 });
  const parts = build({ darkWood: ribs.concat(mast) });
  parts.push({ geometry: clean(hull), material: gm, name: 'wreckHull' });
  return parts;
};

const LIB = new Map();
export function prop(name, variant = 0) {
  const k = name + ':' + variant;
  if (!LIB.has(k)) {
    const parts = B[name](variant);
    for (const p of parts) { p.geometry.computeBoundingSphere(); }
    LIB.set(k, parts);
  }
  return LIB.get(k);
}
// convenience: make a standalone Object3D (non-instanced)
export function propMesh(name, variant = 0, shadows = true) {
  const g = new THREE.Group();
  for (const p of prop(name, variant)) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.castShadow = shadows && p.name !== 'fire' && p.name !== 'glow';
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}
export const PROP_NAMES = Object.keys(B);
