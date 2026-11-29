// Tools, weapons and loot: meshes + catalog.
import * as THREE from '../../lib/three.module.min.js';
import { M, propMesh } from '../world/props.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
const mats = {};
function mat(k) {
  if (mats[k]) return mats[k];
  const d = {
    steel: { color: 0xc8ccd0, roughness: 0.22, metalness: 1 }, leather: { color: 0x4a2c18, roughness: 0.75 }, brass: { color: 0xc8963a, roughness: 0.3, metalness: 1 },
    banana: { color: 0xf2d040, roughness: 0.55 }, bananaTip: { color: 0x3a2a10, roughness: 0.8 }, water: { color: 0x2a7a8a, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 },
    lens: { color: 0x88aacc, roughness: 0.05, metalness: 0.5 }, tea: { color: 0x3a6a3a, roughness: 0.8 }, silk: { color: 0x8a2a6a, roughness: 0.6 }, spice: { color: 0xc8682a, roughness: 0.8 }, rum: { color: 0x6a3a1a, roughness: 0.6 },
    powder: { color: 0x2a2a2a, roughness: 0.8 }, gemR: { color: 0xff3050, roughness: 0.1, metalness: 0.3, emissive: 0x500010 }, gemB: { color: 0x3080ff, roughness: 0.1, metalness: 0.3, emissive: 0x001050 },
    skullGlowG: { color: 0x40ff90, emissive: 0x40ff90, emissiveIntensity: 2 }, skullGlowR: { color: 0xff5020, emissive: 0xff5020, emissiveIntensity: 2 }, skullGlowP: { color: 0xc060ff, emissive: 0xc060ff, emissiveIntensity: 2 }, skullGlowY: { color: 0xffd040, emissive: 0xffd040, emissiveIntensity: 2 },
    ale: { color: 0xc88a2a, roughness: 0.3 }, foam: { color: 0xf8f0e0, roughness: 0.9 }, label: { color: 0xe8d8b0, roughness: 0.9 },
  }[k];
  mats[k] = std(d);
  return mats[k];
}
const mesh = (g, m) => { const x = new THREE.Mesh(g, m); x.castShadow = true; return x; };

export function makeItem(kind) {
  const g = new THREE.Group();
  switch (kind) {
    case 'sword': {
      const sh = new THREE.Shape();
      sh.moveTo(-0.018, 0); sh.lineTo(0.022, 0); sh.quadraticCurveTo(0.03, 0.4, 0.012, 0.74); sh.lineTo(-0.012, 0.8); sh.quadraticCurveTo(-0.03, 0.45, -0.018, 0);
      const blade = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 1 }), mat('steel'));
      blade.position.set(0, 0.1, -0.003); blade.rotation.y = Math.PI / 2; g.add(blade);
      const guard = mesh(new THREE.TorusGeometry(0.06, 0.007, 6, 16, Math.PI * 1.2), mat('brass')); guard.position.set(0, 0.06, 0.02); guard.rotation.set(0, Math.PI / 2, -0.3); g.add(guard);
      const cross = mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), mat('brass')); cross.position.y = 0.1; g.add(cross);
      const grip = mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.13, 8), mat('leather')); grip.position.y = 0.03; g.add(grip);
      const pommel = mesh(new THREE.SphereGeometry(0.022, 8, 6), mat('brass')); pommel.position.y = -0.04; g.add(pommel);
      break;
    }
    case 'pistol': {
      const barrel = mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.3, 10), mat('steel')); barrel.position.set(0, 0.22, 0.02); g.add(barrel);
      const ring = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), mat('brass')); ring.position.set(0, 0.36, 0.02); g.add(ring);
      const stock = mesh(new THREE.BoxGeometry(0.035, 0.3, 0.045), M.darkWood); stock.position.set(0, 0.15, 0.0); g.add(stock);
      const grip = mesh(new THREE.BoxGeometry(0.035, 0.16, 0.055), M.darkWood); grip.position.set(0, -0.01, -0.04); grip.rotation.x = 0.55; g.add(grip);
      const butt = mesh(new THREE.SphereGeometry(0.035, 8, 6), mat('brass')); butt.position.set(0, -0.07, -0.08); butt.scale.set(0.7, 1, 1); g.add(butt);
      const lock = mesh(new THREE.BoxGeometry(0.04, 0.06, 0.03), mat('steel')); lock.position.set(0.015, 0.08, -0.02); g.add(lock);
      const hammer = mesh(new THREE.BoxGeometry(0.012, 0.04, 0.012), mat('steel')); hammer.position.set(0.015, 0.06, -0.045); hammer.rotation.x = -0.6; g.add(hammer);
      const tg = mesh(new THREE.TorusGeometry(0.025, 0.004, 5, 10, Math.PI), mat('brass')); tg.position.set(0, 0.04, 0.02); tg.rotation.set(0, Math.PI / 2, Math.PI); g.add(tg);
      g.userData.muzzle = new THREE.Vector3(0, 0.38, 0.02);
      break;
    }
    case 'shovel': {
      const shaft = mesh(new THREE.CylinderGeometry(0.016, 0.018, 1.05, 8), M.wood); shaft.position.y = 0.35; g.add(shaft);
      const th = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), M.wood); th.position.y = -0.18; th.rotation.z = Math.PI / 2; g.add(th);
      const blade = new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI, 0, Math.PI * 0.6);
      const b = mesh(blade, mat('steel')); b.material = mat('steel'); b.scale.set(1, 1.6, 0.35); b.rotation.x = Math.PI; b.position.y = 0.92; g.add(b);
      break;
    }
    case 'bucket': {
      const prof = [new THREE.Vector2(0, 0), new THREE.Vector2(0.11, 0), new THREE.Vector2(0.14, 0.22), new THREE.Vector2(0.135, 0.22)];
      const b = mesh(new THREE.LatheGeometry(prof, 14), M.wood); b.material = M.wood.clone(); b.material.side = THREE.DoubleSide; g.add(b);
      for (const y of [0.04, 0.17]) { const h = mesh(new THREE.TorusGeometry(0.115 + y * 0.12, 0.006, 4, 16), M.iron); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); }
      const handle = mesh(new THREE.TorusGeometry(0.13, 0.006, 4, 12, Math.PI), M.iron); handle.position.y = 0.22; g.add(handle);
      const water = mesh(new THREE.CircleGeometry(0.13, 14), mat('water')); water.rotation.x = -Math.PI / 2; water.position.y = 0.18; water.visible = false; g.add(water);
      g.userData.water = water;
      g.rotation.x = Math.PI; // carried by handle
      break;
    }
    case 'planks': {
      const p = mesh(new THREE.BoxGeometry(0.06, 0.12, 0.7), M.plank); p.position.set(0, 0, 0.2); g.add(p);
      const p2 = mesh(new THREE.BoxGeometry(0.06, 0.12, 0.6), M.plank); p2.position.set(0.02, 0.13, 0.15); g.add(p2);
      break;
    }
    case 'hammer': {
      const h = mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.32, 8), M.wood); h.position.y = 0.1; g.add(h);
      const head = mesh(new THREE.BoxGeometry(0.05, 0.05, 0.14), mat('steel')); head.position.set(0, 0.27, 0.01); g.add(head);
      break;
    }
    case 'spyglass': {
      const segs = [[0.032, 0.18], [0.027, 0.16], [0.022, 0.14]];
      let y = 0;
      for (const [r, l] of segs) { const c = mesh(new THREE.CylinderGeometry(r, r, l, 12), mat('brass')); c.position.y = y + l / 2; g.add(c); const band = mesh(new THREE.CylinderGeometry(r + 0.003, r + 0.003, 0.02, 12), M.darkWood); band.position.y = y + l - 0.01; g.add(band); y += l - 0.02; }
      const lens = mesh(new THREE.CircleGeometry(0.03, 12), mat('lens')); lens.position.y = 0; lens.rotation.x = Math.PI / 2; g.add(lens);
      break;
    }
    case 'banana': {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.08, 0), new THREE.Vector3(0, 0.02, 0.06), new THREE.Vector3(0, 0.12, 0.0));
      const b = mesh(new THREE.TubeGeometry(curve, 10, 0.022, 7), mat('banana')); g.add(b);
      const tip = mesh(new THREE.SphereGeometry(0.01, 5, 4), mat('bananaTip')); tip.position.set(0, 0.12, 0); g.add(tip);
      break;
    }
    case 'lantern': {
      const L = propMesh('lantern'); L.scale.setScalar(0.9); L.position.y = -0.42; g.add(L);
      const handle = mesh(new THREE.TorusGeometry(0.05, 0.005, 4, 10), M.iron); handle.position.y = -0.04; g.add(handle);
      break;
    }
    case 'tankard': {
      const t = mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.15, 12, 1, true), M.wood); t.material = M.wood.clone(); t.material.side = THREE.DoubleSide; t.position.y = 0.07; g.add(t);
      const ale = mesh(new THREE.CircleGeometry(0.052, 12), mat('foam')); ale.rotation.x = -Math.PI / 2; ale.position.y = 0.13; g.add(ale);
      const h = mesh(new THREE.TorusGeometry(0.035, 0.008, 4, 10, Math.PI), M.wood); h.position.set(0.06, 0.07, 0); h.rotation.z = -Math.PI / 2; g.add(h);
      break;
    }
    case 'compass': {
      const c = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), mat('brass')); c.rotation.x = Math.PI / 2; g.add(c);
      break;
    }
  }
  g.userData.kind = kind;
  return g;
}

// attach a hand-held item to a character's hand bone
export function attachToHand(ch, item, S = 'R', grip = 'fist') {
  const meta = ch.meta;
  const d = new THREE.Vector3(...meta.handD[S]), n = new THREE.Vector3(...meta.handN[S]), t = new THREE.Vector3(...meta.handT[S]);
  const hand = ch.bones['hand' + S];
  // item +Y along thumb direction (out of the fist), item +Z along fingers
  const y = t.clone().normalize(), z = d.clone().normalize(), x = new THREE.Vector3().crossVectors(y, z).normalize();
  z.crossVectors(x, y).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  item.quaternion.setFromRotationMatrix(m);
  const hs = meta.hs || 1;
  item.position.copy(d).multiplyScalar(0.088 * (meta.handScale || 1.2)).addScaledVector(n, 0.018);
  if (grip === 'handle') item.position.addScaledVector(d, 0.02);
  hand.add(item);
  return item;
}

// ---------------- loot catalog ----------------
export const LOOT = {
  // chests -> Gilded Compact
  chest0: { name: 'Driftwood Chest', faction: 'gilded', gold: 140, rep: 120, type: 'chest', tier: 0, weight: 0.85 },
  chest1: { name: "Sailor's Chest", faction: 'gilded', gold: 320, rep: 260, type: 'chest', tier: 1, weight: 0.8 },
  chest2: { name: "Corsair's Chest", faction: 'gilded', gold: 720, rep: 520, type: 'chest', tier: 2, weight: 0.75 },
  chest3: { name: "Captain's Chest", faction: 'gilded', gold: 1500, rep: 950, type: 'chest', tier: 3, weight: 0.7 },
  chest4: { name: 'Royal Coffer', faction: 'gilded', gold: 3600, rep: 1900, type: 'chest', tier: 4, weight: 0.6 },
  // skulls -> Bonewardens
  skull0: { name: 'Cracked Skull', faction: 'bones', gold: 160, rep: 140, type: 'skull', tier: 0, glow: 'G' },
  skull1: { name: 'Grim Skull', faction: 'bones', gold: 420, rep: 360, type: 'skull', tier: 1, glow: 'G' },
  skull2: { name: "Villain's Skull", faction: 'bones', gold: 950, rep: 720, type: 'skull', tier: 2, glow: 'R' },
  skull3: { name: "Warlord's Skull", faction: 'bones', gold: 2100, rep: 1450, type: 'skull', tier: 3, glow: 'P' },
  skull4: { name: "Drowned King's Skull", faction: 'bones', gold: 7000, rep: 4000, type: 'skull', tier: 4, glow: 'Y' },
  // cargo -> Tidewright Traders
  tea: { name: 'Crate of Tea', faction: 'traders', gold: 220, rep: 200, type: 'cargo', mat: 'tea', weight: 0.85 },
  silk: { name: 'Crate of Silk', faction: 'traders', gold: 380, rep: 300, type: 'cargo', mat: 'silk', weight: 0.85 },
  spice: { name: 'Crate of Spices', faction: 'traders', gold: 320, rep: 280, type: 'cargo', mat: 'spice', weight: 0.85 },
  rum: { name: 'Crate of Fine Rum', faction: 'traders', gold: 450, rep: 340, type: 'cargo', mat: 'rum', weight: 0.8 },
  powder: { name: 'Gunpowder Keg', faction: 'traders', gold: 300, rep: 260, type: 'keg', mat: 'powder', weight: 0.8, explosive: true },
  // trinkets -> Gilded
  goblet: { name: 'Golden Goblet', faction: 'gilded', gold: 260, rep: 180, type: 'trinket', small: true },
  idol: { name: 'Jade Idol', faction: 'gilded', gold: 600, rep: 420, type: 'trinket', small: true },
  gem: { name: 'Ruby Heart', faction: 'gilded', gold: 900, rep: 600, type: 'trinket', small: true },
  bottle: { name: 'Message in a Bottle', faction: null, gold: 0, rep: 0, type: 'bottle', small: true },
  // fortress vault
  vault: { name: 'Fortress Hoard', faction: 'gilded', gold: 5000, rep: 2600, type: 'chest', tier: 4, weight: 0.55 },
};

export function makeLootMesh(key) {
  const L = LOOT[key];
  const g = new THREE.Group();
  if (L.type === 'chest') {
    const c = propMesh('chest', L.tier);
    c.position.set(0, 0, 0); g.add(c);
  } else if (L.type === 'skull') {
    const sk = new THREE.Group();
    const cranium = mesh(new THREE.SphereGeometry(0.17, 16, 12), M.bone); cranium.scale.set(0.95, 0.95, 1.1); cranium.position.y = 0.2; sk.add(cranium);
    const jaw = mesh(new THREE.BoxGeometry(0.17, 0.08, 0.14), M.bone); jaw.position.set(0, 0.06, 0.06); sk.add(jaw);
    const gm = mat('skullGlow' + L.glow);
    for (const sx of [1, -1]) { const e = mesh(new THREE.SphereGeometry(0.035, 8, 6), gm); e.position.set(sx * 0.06, 0.18, 0.15); sk.add(e); }
    if (L.tier >= 2) { const crown = mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 8, 1, true), M.gold); crown.position.y = 0.36; sk.add(crown); }
    if (L.tier >= 3) for (let i = 0; i < 6; i++) { const sp = mesh(new THREE.ConeGeometry(0.02, 0.08, 4), M.gold); sp.position.set(Math.cos(i) * 0.13, 0.42, Math.sin(i) * 0.13); sk.add(sp); }
    g.add(sk);
    const light = new THREE.PointLight(gm.color, 1.2, 4); light.position.y = 0.2; g.add(light);
  } else if (L.type === 'cargo' || L.type === 'keg') {
    if (L.type === 'keg') { const b = propMesh('barrel'); b.scale.setScalar(0.85); g.add(b); const band = mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.12, 14, 1, true), mat('powder')); band.position.y = 0.42; g.add(band); }
    else {
      const c = propMesh('crate'); c.scale.setScalar(0.85); g.add(c);
      const lab = mesh(new THREE.BoxGeometry(0.3, 0.2, 0.01), mat(L.mat)); lab.position.set(0, 0.32, 0.31); g.add(lab);
      const r1 = mesh(new THREE.BoxGeometry(0.62, 0.03, 0.62), M.rope); r1.position.y = 0.6; g.add(r1);
    }
  } else if (L.type === 'trinket') {
    if (key === 'goblet') { const p = [new THREE.Vector2(0, 0), new THREE.Vector2(0.08, 0), new THREE.Vector2(0.02, 0.03), new THREE.Vector2(0.015, 0.12), new THREE.Vector2(0.09, 0.2), new THREE.Vector2(0.08, 0.2)]; g.add(mesh(new THREE.LatheGeometry(p, 12), M.gold)); }
    else if (key === 'idol') { const b = mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8), mat('tea')); b.position.y = 0.11; g.add(b); const h = mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('tea')); h.position.y = 0.27; g.add(h); }
    else { const gm = mesh(new THREE.OctahedronGeometry(0.1, 0), mat('gemR')); gm.position.y = 0.1; gm.scale.y = 1.3; g.add(gm); }
  } else if (L.type === 'bottle') {
    const b = propMesh('bottle'); b.scale.setScalar(1.3); b.rotation.z = Math.PI / 2; g.add(b);
    const paper = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.15, 6), M.parchment); paper.rotation.z = Math.PI / 2; paper.position.y = 0.07; g.add(paper);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
