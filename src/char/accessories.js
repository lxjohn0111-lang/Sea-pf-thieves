// Rigid accessories (hats, patches, peg legs, hooks...) attached to bones.
import * as THREE from '../../lib/three.module.min.js';

const matCache = new Map();
function mat(col, rough = 0.85, metal = 0) {
  const k = col + rough + metal;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal }));
  return matCache.get(k);
}
const gold = () => mat('#d6ac4a', 0.32, 1);

function feltCap(r, h, col) {
  const pts = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 0.5; pts.push(new THREE.Vector2(Math.cos(a) * r * (1 - i * 0.012), Math.sin(a) * h)); }
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat(col, 0.92));
}

function tricorn(col, trim, feather) {
  const g = new THREE.Group();
  const brim = new THREE.CylinderGeometry(0.175, 0.175, 0.012, 48, 1, false);
  const p = brim.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    const fold = Math.pow(Math.max(0, Math.cos(3 * (a + Math.PI / 2))), 0.6);
    const lift = Math.max(0, (r - 0.09) / 0.085);
    p.setY(i, y + lift * lift * 0.11 * (0.35 + 0.65 * fold));
    const pinch = 1 - lift * 0.18 * fold;
    p.setX(i, x * pinch); p.setZ(i, z * pinch);
  }
  brim.computeVertexNormals();
  const bm = new THREE.Mesh(brim, mat(col, 0.9)); bm.material = bm.material.clone(); bm.material.side = THREE.DoubleSide;
  g.add(bm);
  const crown = feltCap(0.1, 0.105, col); crown.position.y = 0.0; g.add(crown);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 8, 32), mat(trim || '#2a1a12', 0.6)); band.rotation.x = Math.PI / 2; band.position.y = 0.018; g.add(band);
  if (feather) addFeather(g, feather, [0.07, 0.06, -0.05]);
  return g;
}
function captainHat(col, feather) {
  const g = new THREE.Group();
  const brim = new THREE.SphereGeometry(0.2, 40, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.12);
  const p = brim.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    p.setY(i, p.getY(i) - 0.06 + Math.abs(Math.sin(a)) * 0.1);
    p.setZ(i, z * 0.75);
  }
  brim.computeVertexNormals();
  const bm = new THREE.Mesh(brim, mat(col, 0.88).clone()); bm.material.side = THREE.DoubleSide; g.add(bm);
  const crown = feltCap(0.102, 0.13, col); g.add(crown);
  const trimG = new THREE.TorusGeometry(0.19, 0.006, 6, 48);
  const tp = trimG.attributes.position;
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i); const a = Math.atan2(y, x); tp.setZ(i, tp.getZ(i) - 0.06 + Math.abs(Math.sin(a)) * 0.1 + 0.005); tp.setY(i, y * 0.75); }
  const trim = new THREE.Mesh(trimG, gold()); trim.rotation.x = -Math.PI / 2; g.add(trim);
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16), gold()); badge.position.set(0, 0.07, 0.105); g.add(badge);
  if (feather) addFeather(g, feather, [-0.06, 0.08, -0.02], 1.4);
  return g;
}
function addFeather(g, col, pos, s = 1) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.quadraticCurveTo(0.03 * s, 0.12 * s, 0.0, 0.26 * s); shape.quadraticCurveTo(-0.025 * s, 0.12 * s, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 8);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -y * y * 2.2); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(col, 0.8).clone()); m.material.side = THREE.DoubleSide;
  m.position.set(...pos); m.rotation.set(-0.3, 0.4, -0.5);
  g.add(m);
}
function bandana(col) {
  const g = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.104, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(col, 0.9));
  cap.scale.set(0.98, 1.0, 1.07); g.add(cap);
  // polka dots via second material is overkill; add knot + tails
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), mat(col, 0.9)); knot.position.set(0, -0.01, -0.105); knot.scale.set(1, 0.8, 0.7); g.add(knot);
  for (const sx of [1, -1]) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6, 1), mat(col, 0.9));
    tail.position.set(sx * 0.025, -0.07, -0.115); tail.rotation.set(Math.PI + 0.25, 0, sx * 0.35); tail.scale.z = 0.35; g.add(tail);
  }
  return g;
}
function knitCap(col) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(0.106 * Math.cos(t * Math.PI * 0.5) + (t < 0.15 ? 0.01 : 0), t * 0.12 - 0.01)); }
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat(col, 0.95)); m.scale.z = 1.08; g.add(m);
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.016, 8, 32), mat(col, 0.95)); roll.rotation.x = Math.PI / 2; roll.scale.y = 1.08; g.add(roll);
  return g;
}

// attach accessories described by spec.extras to a created character
export function attachAccessories(ch, spec) {
  const ex = spec.extras || {};
  const head = ch.bones.head;
  const meta = ch.meta;
  const hp = ch.bindPos.head;
  const hc = new THREE.Vector3(...meta.headC).sub(hp); // head centre relative to head bone
  const hs = meta.hs;
  const items = [];
  if (ex.hat) {
    let h;
    if (ex.hat === 'tricorn') h = tricorn(ex.hatCol || '#2a2420', '#3a2a18', ex.feather);
    else if (ex.hat === 'captain') h = captainHat(ex.hatCol || '#16182a', ex.feather);
    else if (ex.hat === 'bandana') h = bandana(ex.hatCol || '#a52a22');
    else if (ex.hat === 'cap') h = knitCap(ex.hatCol || '#3a5a7a');
    if (h) {
      h.scale.setScalar(hs);
      const yOff = ex.hat === 'bandana' || ex.hat === 'cap' ? 0.018 : 0.06;
      h.position.copy(hc).add(new THREE.Vector3(0, yOff * hs, -0.008 * hs));
      if (ex.hat !== 'bandana' && ex.hat !== 'cap') h.rotation.x = -0.12;
      head.add(h); items.push(h);
    }
  }
  if (ex.eyepatch) {
    const sx = ex.eyepatch === 'L' ? 1 : -1;
    const g = new THREE.Group();
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.35), mat('#0d0b0a', 0.6));
    patch.rotation.x = Math.PI / 2; patch.scale.set(1, 1, 0.55);
    patch.position.set(sx * 0.034 * hs, 0.006 * hs, 0.074 * hs);
    g.add(patch);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.0035, 6, 40), mat('#0d0b0a', 0.6));
    strap.rotation.set(Math.PI / 2, sx * -0.25, 0); strap.scale.set(1.0, 1.08, 1); strap.position.set(0, 0.022 * hs, 0.0);
    g.add(strap);
    g.position.copy(hc);
    head.add(g); items.push(g);
  }
  if (ex.earring) {
    for (const sx of ex.earring === 'both' ? [1, -1] : [ex.earring === 'L' ? 1 : -1]) {
      const e = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0022, 8, 20), gold());
      e.position.copy(hc).add(new THREE.Vector3(sx * 0.09 * hs, -0.043 * hs, -0.004 * hs));
      e.rotation.y = Math.PI / 2;
      head.add(e); items.push(e);
    }
  }
  if (ex.pegLeg) {
    const S = ex.pegLeg;
    const shin = ch.bones['shin' + S];
    const kp = ch.bindPos['shin' + S];
    const len = kp.y - 0.0;
    const pts = [new THREE.Vector2(0.0, 0), new THREE.Vector2(0.022, 0.0), new THREE.Vector2(0.026, 0.04), new THREE.Vector2(0.03, len * 0.55), new THREE.Vector2(0.045, len * 0.85), new THREE.Vector2(0.06, len * 0.95), new THREE.Vector2(0.062, len + 0.02), new THREE.Vector2(0, len + 0.03)];
    const peg = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), mat('#6a4a2c', 0.75));
    peg.position.set(0, -len, 0);
    peg.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.006, 6, 20), mat('#3a3a3a', 0.4, 1)); ring.rotation.x = Math.PI / 2; ring.position.y = len * 0.82; peg.add(ring);
    shin.add(peg); items.push(peg);
  }
  if (ex.hook) {
    const S = ex.hook;
    const hand = ch.bones['hand' + S];
    const d = new THREE.Vector3(...meta.handD[S]);
    const g = new THREE.Group();
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.07, 16), mat('#4a3020', 0.7)); cuff.position.y = -0.01; g.add(cuff);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8), mat('#9a9a9a', 0.3, 1)); shaft.position.y = -0.075; g.add(shaft);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 20, Math.PI * 1.3), mat('#a8a8a8', 0.25, 1)); hook.position.set(0.03, -0.11, 0); hook.rotation.z = Math.PI * 0.7; g.add(hook);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
    hand.add(g); items.push(g);
  }
  for (const it of items) it.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return items;
}
