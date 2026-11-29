// World layout: islands, outposts, forts, vegetation, props, colliders, queries.
import * as THREE from '../../lib/three.module.min.js';
import { islandHeight, buildTerrainMesh, terrainMaterial, fbm2, SEABED } from './terrain.js';
import { prop } from './props.js';
import { WORLD_SIZE } from '../gfx/waves.js';
import { makeRng } from '../gfx/textures.js';

export const ISLANDS = [
  // name, x, z, r, type, peak, extra
  ['Driftwood Landing', -1350, 1250, 150, 'outpost', 9, { dock: -0.55, region: 'Shallows' }],
  ["Gull's Rest", -1065, 1035, 42, 'sandbar', 3, { region: 'Shallows' }],
  ['Palm Cove', -1760, 880, 95, 'tropical', 12, { region: 'Shallows' }],
  ['Crescent Key', -930, 1660, 85, 'sandbar', 5, { crescent: 0.8, region: 'Shallows' }],
  ['Barnacle Bluff', -1920, 1680, 110, 'rocky', 30, { region: 'Shallows' }],
  ['Seashell Shoals', -560, 1270, 55, 'sandbar', 3, { region: 'Shallows' }],
  ['Pelican Point', -2380, 1120, 120, 'tropical', 18, { region: 'Shallows' }],
  ['Rumbarrel Key', -1450, 2180, 92, 'tropical', 11, { region: 'Shallows' }],
  ['Gallows Keep', -180, 320, 130, 'fort', 8, { region: 'Heart' }],
  ['Tortoise Back', 320, 960, 100, 'tropical', 22, { region: 'Heart' }],
  ['Lantern Rock', -680, 520, 72, 'rocky', 18, { lighthouse: true, region: 'Heart' }],
  ['Whisperwind Isle', 640, 180, 140, 'jungle', 26, { region: 'Heart' }],
  ["Smuggler's Arch", -330, -520, 95, 'rocky', 20, { arch: true, region: 'Heart' }],
  ['Gullrest Harbor', 960, 1660, 150, 'outpost', 10, { dock: 2.4, region: 'Wilds' }],
  ['Coral Crown', 1520, 2120, 85, 'tropical', 9, { region: 'Wilds' }],
  ["Siren's Tooth", 1720, 1320, 78, 'rocky', 34, { region: 'Wilds' }],
  ["Hermit's Perch", 480, 2320, 70, 'tropical', 12, { region: 'Wilds' }],
  ['Thunderhead Bastion', 2320, 640, 140, 'fort', 10, { region: 'Wilds' }],
  ['Mangrove Hollow', 2140, 1920, 130, 'jungle', 20, { region: 'Wilds' }],
  ['Saltmarrow Port', 1460, -1060, 155, 'outpost', 10, { dock: 2.7, region: 'Wilds' }],
  ['Copperpot Isle', 880, -580, 100, 'tropical', 16, { region: 'Wilds' }],
  ['Bonewhistle Cay', 2020, -480, 90, 'rocky', 22, { region: 'Wilds' }],
  ['Sunken Lagoon', 1060, -1820, 135, 'jungle', 18, { region: 'Wilds' }],
  ["Old Kraken's Eye", 2320, -1500, 110, 'rocky', 28, { region: 'Wilds' }],
  ['Blackmarrow Fortress', -2120, -300, 150, 'fort', 12, { region: 'Shallows' }],
  ['Driftwood Spit', -1500, -80, 60, 'sandbar', 4, { region: 'Heart' }],
  ['Hollowpine Isle', -2520, 440, 82, 'jungle', 14, { region: 'Shallows' }],
  ['Emberreach Outpost', -900, -1760, 140, 'outpost', 10, { dock: 0.9, volcanicTint: true, region: 'Ember' }],
  ['Cinder Spire', -1620, -1420, 150, 'volcanic', 70, { region: 'Ember' }],
  ['Ashfall Isle', -300, -2220, 120, 'volcanic', 45, { region: 'Ember' }],
  ['Scorchrock Cay', 300, -1500, 75, 'volcanic', 22, { region: 'Ember' }],
  ['Smoldering Teeth', -2200, -2100, 95, 'volcanic', 30, { region: 'Ember' }],
  ['The Drowned Crown', 2380, -2460, 170, 'fort', 18, { legendary: true, region: 'Ember' }],
];

const LANDMARK_NAMES = {
  totem: ['Grinning Totem', 'Watcher Totem', 'Three-Faced Idol'], statue: ['Weeping Statue', 'Old Admiral Statue', 'Hooded Monk'], well: ['Old Well', 'Dry Well'],
  wreck: ['Wreck of the Merry Gull', 'Splintered Hull', 'Wreck of the Salt Maiden'], lighthouse: ['Lighthouse'], arch: ['Stone Arch'], campfire: ['Smouldering Campfire', 'Castaway Camp'], signpost: ['Crooked Signpost'], boneHeap: ['Pile of Bones'], anchorProp: ['Rusted Anchor'], pillar: ['Broken Pillar'],
};

const DEFAULT_COL = {
  barrel: { t: 'c', r: 0.36, h: 0.9 }, crate: { t: 'b', hx: 0.36, hz: 0.36, h: 0.7, walk: true }, palm: { t: 'c', r: 0.24, h: 6 }, tree: { t: 'c', r: 0.32, h: 6 },
  lanternPost: { t: 'c', r: 0.1, h: 2.5 }, torch: { t: 'c', r: 0.06, h: 1.6 }, signpost: { t: 'c', r: 0.1, h: 2.4 }, flagpole: { t: 'c', r: 0.14, h: 9 },
  statue: { t: 'b', hx: 1, hz: 1, h: 4 }, totem: { t: 'c', r: 0.6, h: 3.4 }, well: { t: 'c', r: 0.95, h: 1 }, lighthouse: { t: 'c', r: 2.1, h: 18 },
  fortTower: { t: 'c', r: 3.4, h: 11 }, fortCannon: { t: 'b', hx: 0.5, hz: 1.2, h: 1 }, cargo: { t: 'b', hx: 1.2, hz: 0.8, h: 1.2, walk: true }, pillar: { t: 'c', r: 0.62, h: 5 },
  stall: { t: 'b', hx: 1.5, hz: 0.35, h: 1.0, oz: 0.7 }, tent: { t: 'c', r: 1.4, h: 2.6 }, cart: { t: 'b', hx: 0.75, hz: 1.2, h: 1 }, anchorProp: { t: 'c', r: 0.4, h: 2.6 }, buoy: { t: 'c', r: 0.6, h: 2 },
  dummy: { t: 'c', r: 0.3, h: 2.1 }, rowboat: { t: 'b', hx: 0.75, hz: 1.9, h: 0.8, walk: true }, campfire: { t: 'c', r: 0.6, h: 0.3 }, ropeCoil: { t: 'c', r: 0.35, h: 0.35, walk: true },
};

export class World {
  constructor(scene, envUniforms, lowDetail = false) {
    this.scene = scene;
    this.lowDetail = lowDetail;
    this.env = envUniforms;
    this.islands = ISLANDS.map(([name, x, z, r, type, peak, extra], i) => Object.assign({ id: i, name, x, z, r, type, peak, seed: 1000 + i * 37, rough: type === 'rocky' ? 1.3 : 1, flats: [], placements: [], landmarks: [], loaded: 0, discovered: i === 0 }, extra));
    this.terrainMat = terrainMaterial(envUniforms);
    this.colliders = new Map(); // cell -> [collider]
    this.cell = 16;
    this.interactables = [];
    this.npcSpots = [];
    this.outposts = [];
    this.forts = [];
    this.root = new THREE.Group();
    scene.add(this.root);
    this._v = new THREE.Vector3();
  }

  // ---------------------------------------------------------------- build
  build(progress = () => {}) {
    for (const I of this.islands) {
      if (I.type === 'outpost') this._planOutpost(I);
      if (I.type === 'fort') this._planFort(I);
    }
    for (let i = 0; i < this.islands.length; i++) {
      this._populate(this.islands[i]);
      progress((i + 1) / this.islands.length * 0.5);
    }
    this._buildDepth();
    progress(0.75);
    for (const I of this.islands) {
      I.low = buildTerrainMesh(I, I.r > 120 ? 72 : 56, this.terrainMat);
      I.low.castShadow = false;
      this.root.add(I.low);
    }
    // global seabed
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE * 1.5, WORLD_SIZE * 1.5), new THREE.MeshBasicMaterial({ color: 0x05202a }));
    sb.rotation.x = -Math.PI / 2; sb.position.y = SEABED + 0.5;
    this.root.add(sb);
    progress(1);
  }

  _coastPoint(I, ang) {
    // march outward from centre to the waterline
    for (let d = I.r * 0.3; d < I.r * 1.8; d += 1) {
      const x = I.x + Math.cos(ang) * d, z = I.z + Math.sin(ang) * d;
      if (islandHeight(I, x, z) < 0.3) return { x, z, d };
    }
    return { x: I.x + Math.cos(ang) * I.r, z: I.z + Math.sin(ang) * I.r, d: I.r };
  }

  _planOutpost(I) {
    const a = I.dock;
    const fx = Math.cos(a), fz = Math.sin(a); // toward sea
    const rx = -fz, rz = fx;
    const cp = this._coastPoint(I, a);
    const town = { x: I.x + fx * cp.d * 0.5, z: I.z + fz * cp.d * 0.5 };
    I.flats.push({ x: town.x, z: town.z, r: 36, blend: 34, h: 2.6, dirt: 0.9 });
    I.flats.push({ x: (town.x + cp.x) / 2, z: (town.z + cp.z) / 2, r: 14, blend: 10, h: 2.2, dirt: 0.7 });
    I.town = { x: town.x, z: town.z, fx, fz, rx, rz, ang: a };
    // dock
    const dockStart = { x: cp.x - fx * 8, z: cp.z - fz * 8 };
    I.dock = { x0: dockStart.x, z0: dockStart.z, fx, fz, len: 52, y: 1.75 };
    I.moor = { x: dockStart.x + fx * 42 + rx * 11, z: dockStart.z + fz * 42 + rz * 11, ang: Math.atan2(fx, fz) };
    this.outposts.push(I);
  }
  _planFort(I) {
    I.flats.push({ x: I.x, z: I.z, r: 36, blend: 18, h: 5.5, dirt: 0.6 });
    this.forts.push(I);
  }

  _place(I, name, variant, x, z, rotY = 0, scale = 1, opts = {}) {
    const y = opts.y ?? islandHeight(I, x, z);
    const pl = { name, variant, x, y, z, rotY, scale, opts };
    I.placements.push(pl);
    // colliders
    const def = opts.col === false ? null : opts.col || DEFAULT_COL[name];
    if (def) this._addCollider(Object.assign({ name, x, y, z, rotY, scale }, def));
    if (name === 'rock' && !opts.noCol) this._addCollider({ t: 'c', x, z, y, r: 0.95 * scale, h: 0.8 * scale, walk: scale < 1.3 });
    if (LANDMARK_NAMES[name] && !opts.noLandmark) {
      const nm = LANDMARK_NAMES[name][(I.seed + I.landmarks.length) % LANDMARK_NAMES[name].length];
      if (!I.landmarks.find((l) => l.name === nm)) I.landmarks.push({ name: nm, x, z, y });
    }
    if (opts.supply) this.interactables.push({ type: 'supply', island: I, x, y: y + 0.9, z, used: false, contents: opts.supply, pl });
    return pl;
  }
  _addCollider(c) {
    const s = c.scale || 1;
    let col;
    if (c.t === 'c') col = { t: 'c', x: c.x, z: c.z, r: c.r * s, y0: c.y - 0.5, y1: c.y + c.h * s, walk: !!c.walk };
    else {
      const cs = Math.cos(c.rotY || 0), sn = Math.sin(c.rotY || 0);
      const ox = c.ox || 0, oz = c.oz || 0;
      col = { t: 'b', x: c.x + (ox * cs + oz * sn) * s, z: c.z + (-ox * sn + oz * cs) * s, hx: c.hx * s, hz: c.hz * s, cs, sn, y0: (c.y0 ?? (c.y - 0.5)), y1: c.y1 ?? (c.y + c.h * s), walk: !!c.walk };
    }
    const rad = col.t === 'c' ? col.r : Math.hypot(col.hx, col.hz);
    const C = this.cell;
    for (let i = Math.floor((col.x - rad) / C); i <= Math.floor((col.x + rad) / C); i++) for (let j = Math.floor((col.z - rad) / C); j <= Math.floor((col.z + rad) / C); j++) {
      const k = i * 100000 + j;
      if (!this.colliders.has(k)) this.colliders.set(k, []);
      this.colliders.get(k).push(col);
    }
    return col;
  }
  addBoxCollider(x, z, hx, hz, rotY, y0, y1, walk) { return this._addCollider({ t: 'b', x, z, hx, hz, rotY, y0, y1, walk, y: y0 }); }

  _landPoint(I, rng, minH = 1.2, maxSlope = 0.5, minD = 0, maxD = 0.85, tries = 40) {
    for (let t = 0; t < tries; t++) {
      const a = rng() * Math.PI * 2, d = I.r * (minD + Math.sqrt(rng()) * (maxD - minD));
      const x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d;
      const h = islandHeight(I, x, z);
      if (h < minH) continue;
      const s = Math.hypot(islandHeight(I, x + 1, z) - h, islandHeight(I, x, z + 1) - h);
      if (s > maxSlope) continue;
      if (I.town && Math.hypot(x - I.town.x, z - I.town.z) < 46) continue;
      if (I.type === 'fort' && Math.hypot(x - I.x, z - I.z) < 44) continue;
      return { x, z, h };
    }
    return null;
  }

  _populate(I) {
    const rng = makeRng(I.seed);
    const area = I.r * I.r;
    const veg = { tropical: 1, jungle: 1.6, sandbar: 0.5, rocky: 0.35, outpost: 0.7, fort: 0.3, volcanic: 0.08 }[I.type];
    // palms on beaches & lowland
    const nPalm = Math.round(area / 380 * veg * (I.type === 'jungle' ? 0.5 : 1));
    for (let i = 0; i < nPalm; i++) { const p = this._landPoint(I, rng, 0.9, 0.35); if (p) this._place(I, 'palm', Math.floor(rng() * 3), p.x, p.z, rng() * 6.28, 0.8 + rng() * 0.45); }
    if (I.type === 'jungle' || (I.type === 'tropical' && I.peak > 15)) {
      const nTree = Math.round(area / (I.type === 'jungle' ? 260 : 900));
      for (let i = 0; i < nTree; i++) { const p = this._landPoint(I, rng, 3, 0.45, 0, 0.75); if (p) this._place(I, 'tree', Math.floor(rng() * 2), p.x, p.z, rng() * 6.28, 0.8 + rng() * 0.5); }
    }
    const nBush = Math.round(area / 220 * veg);
    for (let i = 0; i < nBush; i++) { const p = this._landPoint(I, rng, 1.8, 0.5); if (p) this._place(I, 'bush', Math.floor(rng() * 2), p.x, p.z, rng() * 6.28, 0.7 + rng() * 0.7, { col: false }); }
    const nFern = Math.round(area / 300 * veg);
    for (let i = 0; i < nFern; i++) { const p = this._landPoint(I, rng, 2, 0.5); if (p) this._place(I, 'fern', 0, p.x, p.z, rng() * 6.28, 0.8 + rng() * 0.6, { col: false }); }
    if (I.type === 'jungle') for (let i = 0; i < area / 900; i++) { const p = this._landPoint(I, rng, 2.5, 0.4); if (p) this._place(I, 'mushroom', 0, p.x, p.z, rng() * 6.28, 0.7 + rng() * 1.2, { col: false }); }
    // grass tufts (instanced, near only)
    I.grass = [];
    if (I.type !== 'volcanic' && I.type !== 'sandbar') {
      const nG = Math.min(3500, Math.round(area / 18));
      for (let i = 0; i < nG; i++) { const p = this._landPoint(I, rng, 2.4, 0.45, 0, 0.8, 4); if (p) I.grass.push([p.x, p.h, p.z, rng() * 6.28, 0.7 + rng() * 0.8]); }
    }
    // rocks
    const nRock = Math.round(area / 900 * ({ rocky: 3, fort: 2, volcanic: 2.5 }[I.type] || 1));
    for (let i = 0; i < nRock; i++) {
      const p = this._landPoint(I, rng, -1.5, 2, 0.2, 1.05);
      if (!p) continue;
      const big = rng() < 0.25;
      this._place(I, I.type === 'volcanic' && rng() < 0.4 ? 'lavaRock' : 'rock', Math.floor(rng() * 4), p.x, p.z, rng() * 6.28, big ? 2.4 + rng() * 2.5 : 0.5 + rng() * 1.2, { y: p.h - 0.2 });
    }
    // beach rocks in the shallows
    for (let i = 0; i < I.r / 12; i++) {
      const a = rng() * 6.28; const cp = this._coastPoint(I, a); const d = cp.d + 3 + rng() * 14;
      const x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d;
      this._place(I, 'rock', Math.floor(rng() * 4), x, z, rng() * 6.28, 1 + rng() * 2.5);
    }
    // points of interest
    const pois = { tropical: ['campfire', 'wreck', 'totem', 'signpost', 'boneHeap', 'well'], jungle: ['statue', 'pillar', 'arch', 'totem', 'boneHeap'], rocky: ['wreck', 'anchorProp', 'boneHeap', 'signpost'], sandbar: ['campfire', 'anchorProp', 'rowboat'], volcanic: ['boneHeap', 'statue', 'pillar'], outpost: [], fort: ['boneHeap'] }[I.type];
    const nPoi = I.type === 'sandbar' ? 1 : Math.min(pois.length, 2 + Math.floor(rng() * 2));
    const used = new Set();
    for (let i = 0; i < nPoi; i++) {
      let name = pois[Math.floor(rng() * pois.length)];
      if (used.has(name)) continue; used.add(name);
      const p = name === 'wreck' ? (() => { const a = rng() * 6.28; const cp = this._coastPoint(I, a); return { x: I.x + Math.cos(a) * (cp.d - 4), z: I.z + Math.sin(a) * (cp.d - 4) }; })() : this._landPoint(I, rng, 1.6, 0.3, 0.1, 0.7);
      if (!p) continue;
      const rot = rng() * 6.28;
      if (name === 'wreck') { this._place(I, 'wreck', 0, p.x, p.z, rot, 1, { col: { t: 'b', hx: 2.4, hz: 7, h: 3 } }); }
      else if (name === 'arch') this._place(I, 'arch', 0, p.x, p.z, rot, 1.2, { col: false });
      else if (name === 'pillar') { for (let k = 0; k < 4; k++) this._place(I, 'pillar', k % 2, p.x + Math.cos(rot + k * 1.6) * 5, p.z + Math.sin(rot + k * 1.6) * 5, rot, 1); }
      else this._place(I, name, 0, p.x, p.z, rot, 1);
      if (name === 'campfire') { for (let k = 0; k < 3; k++) this._place(I, k ? 'barrel' : 'crate', 0, p.x + Math.cos(k * 2) * 2.5, p.z + Math.sin(k * 2) * 2.5, rng() * 6, 1, { supply: k ? 'random' : null }); }
    }
    if (I.lighthouse) { const p = this._landPoint(I, rng, 6, 0.6, 0, 0.5) || { x: I.x, z: I.z }; this._place(I, 'lighthouse', 0, p.x, p.z, 0, 1); }
    if (I.arch) { const a = rng() * 6.28; const cp = this._coastPoint(I, a); this._place(I, 'arch', 0, I.x + Math.cos(a) * (cp.d + 6), I.z + Math.sin(a) * (cp.d + 6), a + Math.PI / 2, 3.5, { col: false }); }
    // supply barrels sprinkled
    const nSup = I.type === 'sandbar' ? 1 : 2 + Math.floor(rng() * 3);
    for (let i = 0; i < nSup; i++) { const p = this._landPoint(I, rng, 1.2, 0.3, 0.2, 0.85); if (p) this._place(I, 'barrel', 0, p.x, p.z, rng() * 6, 1, { supply: ['cannonballs', 'planks', 'food', 'random'][Math.floor(rng() * 4)] }); }

    if (I.type === 'outpost') this._buildOutpost(I, rng);
    if (I.type === 'fort') this._buildFort(I, rng);
  }

  _buildOutpost(I, rng) {
    const T = I.town;
    const at = (f, r) => ({ x: T.x + T.fx * f + T.rx * r, z: T.z + T.fz * f + T.rz * r });
    const face = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
    const ctr = { x: T.x, z: T.z };
    const y = 2.6;
    // tavern at back of plaza facing the dock
    const tv = at(-22, 0);
    this._place(I, 'tavern', 0, tv.x, tv.z, face(tv, ctr), 1, { y, col: false });
    const trot = face(tv, ctr);
    // tavern colliders: base (walkable), walls with a door gap at front
    {
      const cs = Math.cos(trot), sn = Math.sin(trot);
      const L = (lx, lz) => ({ x: tv.x + lx * cs + lz * sn, z: tv.z - lx * sn + lz * cs });
      const b = L(0, 0); this.addBoxCollider(b.x, b.z, 4.5, 3.5, trot, y - 1, y + 0.8, true);
      const bw = L(0, -3.5); this.addBoxCollider(bw.x, bw.z, 4.6, 0.2, trot, y, y + 7, false);
      for (const sx of [1, -1]) { const s = L(sx * 4.5, 0); this.addBoxCollider(s.x, s.z, 0.2, 3.6, trot, y, y + 7, false); const f = L(sx * 2.85, 3.5); this.addBoxCollider(f.x, f.z, 1.65, 0.2, trot, y, y + 7, false); }
      for (let i = 0; i < 3; i++) { const st = L(0, 4.5 - i * 0.4); this.addBoxCollider(st.x, st.z, 1.2, 0.2, trot, y - 1, y + 0.27 * (i + 1), true); }
      I.tavernPos = L(0, 0); I.tavernPos.y = y + 0.8; I.tavernRot = trot;
    }
    // stalls in a semicircle
    const roles = ['shipwright', 'outfitter', 'gilded', 'bones', 'traders', 'armory'];
    roles.forEach((role, i) => {
      const a = -1.2 + (i / (roles.length - 1)) * 2.4;
      const p = { x: T.x + (T.rx * Math.sin(a) - T.fx * Math.cos(a) * 0.2) * 17 + T.fx * -2, z: T.z + (T.rz * Math.sin(a) - T.fz * Math.cos(a) * 0.2) * 17 + T.fz * -2 };
      const rot = face(p, ctr);
      this._place(I, 'stall', i, p.x, p.z, rot, 1, { y });
      const cs = Math.cos(rot), sn = Math.sin(rot);
      const npc = { x: p.x - sn * 0.1, z: p.z - cs * 0.1, y, rot, role, island: I };
      this.npcSpots.push(npc);
      this.interactables.push({ type: 'vendor', role, island: I, x: p.x + sn * 1.3, y: y + 1, z: p.z + cs * 1.3, npc, radius: 2.6 });
    });
    // tavern keeper inside
    const tk = { x: I.tavernPos.x, z: I.tavernPos.z, y: I.tavernPos.y, rot: trot, role: 'tavern', island: I };
    this.npcSpots.push(tk);
    this.interactables.push({ type: 'vendor', role: 'tavern', island: I, x: tk.x + Math.sin(trot) * 1.5, y: tk.y + 1, z: tk.z + Math.cos(trot) * 1.5, npc: tk, radius: 2.8 });
    // decor
    const decor = [['well', 0, 6], ['flagpole', 9, -9], ['signpost', 16, 4], ['cargo', -10, 18], ['cargo', 6, -20], ['cart', -6, -16], ['lanternPost', 10, 10], ['lanternPost', 10, -10], ['lanternPost', -12, 12], ['lanternPost', -12, -12], ['lanternPost', 24, 2], ['barrel', -16, 14], ['barrel', -15.2, 14.6], ['crate', -14, 20], ['ropeCoil', 20, 6], ['anchorProp', 22, -8], ['hut', -4, 30], ['hut', -4, -30], ['tent', 4, 28]];
    for (const [n, f, r] of decor) { const p = at(f, r); this._place(I, n, 0, p.x, p.z, face(p, ctr) + (n === 'hut' ? 0 : rng() * 0.3), 1, { y: islandHeight(I, p.x, p.z) }); if (n === 'hut') { const rr = face(p, ctr); this.addBoxCollider(p.x, p.z, 2, 1.8, rr, islandHeight(I, p.x, p.z) - 0.5, islandHeight(I, p.x, p.z) + 0.12, true); } }
    // supply crates at the docks
    for (let i = 0; i < 3; i++) { const p = at(30 + i * 1.2, -3 + i * 0.3); this._place(I, 'barrel', 0, p.x, p.z, i, 1, { supply: ['cannonballs', 'planks', 'food'][i] }); }
    // dock: segments of 4 m
    const D = I.dock;
    const drot = Math.atan2(D.fx, D.fz);
    for (let s = 0; s * 4 < D.len; s++) {
      const x = D.x0 + D.fx * (s * 4 + 2), z = D.z0 + D.fz * (s * 4 + 2);
      this._place(I, 'dock', 0, x, z, drot, 1, { y: D.y, col: false });
      this.addBoxCollider(x, z, 1.3, 2.05, drot, D.y - 1.5, D.y + 0.06, true);
    }
    // T end
    for (const side of [-1, 1]) {
      const x = D.x0 + D.fx * (D.len - 2) + D.fz * side * 3.9 * -1, z = D.z0 + D.fz * (D.len - 2) + D.fx * side * 3.9;
      this._place(I, 'dock', 0, x, z, drot + Math.PI / 2, 1, { y: D.y, col: false });
      this.addBoxCollider(x, z, 1.3, 2.05, drot + Math.PI / 2, D.y - 1.5, D.y + 0.06, true);
    }
    const lp = { x: D.x0 + D.fx * (D.len - 1), z: D.z0 + D.fz * (D.len - 1) };
    this._place(I, 'lanternPost', 0, lp.x + D.fz * 1.1, lp.z - D.fx * 1.1, drot, 1, { y: D.y });
    I.dockEnd = { x: D.x0 + D.fx * D.len, z: D.z0 + D.fz * D.len, y: D.y };
    // town palms
    for (let i = 0; i < 10; i++) { const a = rng() * 6.28, d = 36 + rng() * 10; const x = T.x + Math.cos(a) * d, z = T.z + Math.sin(a) * d; if (islandHeight(I, x, z) > 1.5) this._place(I, 'palm', Math.floor(rng() * 2), x, z, rng() * 6, 1); }
  }

  _buildFort(I, rng) {
    const y = 5.5;
    const R = 30;
    const gateAng = Math.atan2(-I.z, -I.x); // gate faces the world centre
    I.gate = { x: I.x + Math.cos(gateAng) * R, z: I.z + Math.sin(gateAng) * R, ang: gateAng };
    const N = 8;
    for (let i = 0; i < N; i++) {
      const a = gateAng + (i / N) * Math.PI * 2;
      const tx = I.x + Math.cos(a + Math.PI / N) * R, tz = I.z + Math.sin(a + Math.PI / N) * R;
      if (i % 2 === 0) this._place(I, 'fortTower', 0, tx, tz, 0, 0.9, { y: y - 0.5 });
      const wx = I.x + Math.cos(a) * R, wz = I.z + Math.sin(a) * R;
      const rot = -a + Math.PI / 2;
      if (i === 0) { this._place(I, 'gate', 0, wx, wz, rot, 1, { y: y - 0.3, col: false }); for (const sx of [-3, 3]) { const cs = Math.cos(rot), sn = Math.sin(rot); this.addBoxCollider(wx + sx * cs, wz - sx * sn, 1, 1.2, rot, y - 1, y + 8, false); } continue; }
      this._place(I, 'fortWall', 0, wx, wz, rot, 2.3, { y: y - 0.3, col: { t: 'b', hx: 5, hz: 1, h: 6.5 } });
      // cannons on walls (decor)
      this._place(I, 'fortCannon', 0, I.x + Math.cos(a) * (R - 3), I.z + Math.sin(a) * (R - 3), -a - Math.PI / 2 + Math.PI, 1, { y });
    }
    // inner keep / vault
    const kx = I.x - Math.cos(gateAng) * 12, kz = I.z - Math.sin(gateAng) * 12;
    this._place(I, 'fortTower', 0, kx, kz, 0, 1.4, { y: y - 0.5 });
    I.vault = { x: kx + Math.cos(gateAng) * 4.7, z: kz + Math.sin(gateAng) * 4.7, y: y + 0.1 };
    for (let i = 0; i < 6; i++) { const a = rng() * 6.28, d = 6 + rng() * 14; this._place(I, rng() < 0.5 ? 'crate' : 'barrel', 0, I.x + Math.cos(a) * d, I.z + Math.sin(a) * d, rng() * 6, 1, { y, supply: 'random' }); }
    for (let i = 0; i < 4; i++) { const a = gateAng + 0.7 + i * 1.3; this._place(I, 'torch', 0, I.x + Math.cos(a) * 18, I.z + Math.sin(a) * 18, 0, 1, { y }); }
    this._place(I, 'flagpole', 0, I.x + 5, I.z + 5, 0, 1.3, { y });
    this._place(I, 'boneHeap', 0, I.x - 6, I.z + 4, 0, 1.5, { y, noLandmark: true });
    I.spawns = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; I.spawns.push({ x: I.x + Math.cos(a) * 16, z: I.z + Math.sin(a) * 16, y }); }
  }

  // ---------------------------------------------------------------- depth map
  _buildDepth() {
    const N = 2048;
    this.depthN = N;
    const data = new Uint8Array(N * N).fill(255);
    const tex = WORLD_SIZE / N;
    for (const I of this.islands) {
      const ext = I.r * 1.9;
      const i0 = Math.max(0, Math.floor((I.x - ext + WORLD_SIZE / 2) / tex)), i1 = Math.min(N - 1, Math.ceil((I.x + ext + WORLD_SIZE / 2) / tex));
      const j0 = Math.max(0, Math.floor((I.z - ext + WORLD_SIZE / 2) / tex)), j1 = Math.min(N - 1, Math.ceil((I.z + ext + WORLD_SIZE / 2) / tex));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * tex - WORLD_SIZE / 2, z = (j + 0.5) * tex - WORLD_SIZE / 2;
        const h = islandHeight(I, x, z);
        const d = Math.max(0, Math.min(255, Math.round((-h / 60) * 255)));
        if (d < data[j * N + i]) data[j * N + i] = d;
      }
    }
    this.depthData = data;
    const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    this.depthTex = t;
  }
  depthAt(x, z) {
    const N = this.depthN, tex = WORLD_SIZE / N;
    const fx = (x + WORLD_SIZE / 2) / tex - 0.5, fz = (z + WORLD_SIZE / 2) / tex - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return 60;
    const u = fx - i, v = fz - j, d = this.depthData;
    const a = d[j * N + i], b = d[j * N + i + 1], c = d[(j + 1) * N + i], e = d[(j + 1) * N + i + 1];
    return ((a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v) / 255 * 60;
  }

  // ---------------------------------------------------------------- queries
  islandAt(x, z, margin = 1.9) {
    for (const I of this.islands) { const dx = x - I.x, dz = z - I.z; if (dx * dx + dz * dz < (I.r * margin) ** 2) return I; }
    return null;
  }
  nearestIsland(x, z) {
    let best = null, bd = 1e12;
    for (const I of this.islands) { const d = (x - I.x) ** 2 + (z - I.z) ** 2 - I.r * I.r; if (d < bd) { bd = d; best = I; } }
    return best;
  }
  terrainAt(x, z) { const I = this.islandAt(x, z); return I ? islandHeight(I, x, z) : SEABED; }
  // highest walkable surface under (x,z) not above yMax
  groundAt(x, z, yMax) {
    let h = this.terrainAt(x, z), surf = h < 1.8 ? 'sand' : 'grass';
    const list = this.colliders.get(Math.floor(x / this.cell) * 100000 + Math.floor(z / this.cell));
    if (list) for (const c of list) {
      if (!c.walk || c.y1 > yMax || c.y1 < h) continue;
      if (this._inside(c, x, z, 0)) { h = c.y1; surf = 'wood'; }
    }
    return { h, surf };
  }
  _inside(c, x, z, r) {
    if (c.t === 'c') return (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2;
    const dx = x - c.x, dz = z - c.z;
    const lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
    return Math.abs(lx) < c.hx + r && Math.abs(lz) < c.hz + r;
  }
  // push a vertical capsule (feet y, height) out of colliders. returns true if pushed
  collide(p, r, height) {
    const list = this.colliders.get(Math.floor(p.x / this.cell) * 100000 + Math.floor(p.z / this.cell));
    if (!list) return false;
    let hit = false;
    for (const c of list) {
      if (p.y + height < c.y0 || p.y > c.y1 - 0.35) continue;
      if (c.t === 'c') {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; hit = true; }
      } else {
        const dx = p.x - c.x, dz = p.z - c.z;
        let lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
        const ex = c.hx + r, ez = c.hz + r;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          if (px < pz) lx = Math.sign(lx || 1) * ex; else lz = Math.sign(lz || 1) * ez;
          p.x = c.x + lx * c.cs + lz * c.sn; p.z = c.z - lx * c.sn + lz * c.cs;
          hit = true;
        }
      }
    }
    return hit;
  }
  // segment vs terrain/colliders (for projectiles) -> hit point or null
  rayTerrain(a, b) {
    const steps = Math.ceil(a.distanceTo(b) / 1.5);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      if (y < this.terrainAt(x, z)) return new THREE.Vector3(x, y, z);
      const list = this.colliders.get(Math.floor(x / this.cell) * 100000 + Math.floor(z / this.cell));
      if (list) for (const c of list) if (y > c.y0 && y < c.y1 && this._inside(c, x, z, 0)) return new THREE.Vector3(x, y, z);
    }
    return null;
  }
  randomLandPoint(I, seed, minH = 1.5) {
    const rng = makeRng(seed);
    return this._landPoint(I, rng, minH, 0.35, 0.05, 0.75, 80) || { x: I.x, z: I.z, h: islandHeight(I, I.x, I.z) };
  }

  // ---------------------------------------------------------------- streaming
  _instantiate(I) {
    const g = new THREE.Group();
    const groups = new Map();
    for (const pl of I.placements) {
      const k = pl.name + ':' + pl.variant;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(pl);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const [k, list] of groups) {
      const [name, variant] = k.split(':');
      const parts = prop(name, +variant);
      for (const part of parts) {
        const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
        list.forEach((pl, i) => {
          q.setFromAxisAngle(up, pl.rotY);
          m4.compose(p.set(pl.x - I.x, pl.y, pl.z - I.z), q, s.setScalar(pl.scale));
          im.setMatrixAt(i, m4);
        });
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        const big = ['palm', 'tree', 'tavern', 'hut', 'fortWall', 'fortTower', 'gate', 'lighthouse', 'statue', 'rock', 'wreck', 'stall', 'arch', 'pillar', 'totem', 'dock', 'barrel', 'crate', 'cargo'].includes(name);
        im.castShadow = big && part.name !== 'fire' && part.name !== 'glow';
        im.receiveShadow = true;
        g.add(im);
      }
    }
    // grass
    if (I.grass.length) {
      const gp = prop('grassTuft', 0)[0];
      if (!this.grassMat) {
        this.grassMat = gp.material.clone();
        const env = this.env;
        this.grassMat.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = env.uTime;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              vec4 ip = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
              float sw = sin(uTime * 1.8 + ip.x * 0.3 + ip.z * 0.2) * 0.12 + sin(uTime * 3.1 + ip.x) * 0.04;
              transformed.x += sw * position.y; transformed.z += sw * 0.6 * position.y;`);
        };
      }
      const im = new THREE.InstancedMesh(gp.geometry, this.grassMat, I.grass.length);
      I.grass.forEach(([x, y, z, r, sc], i) => { q.setFromAxisAngle(up, r); m4.compose(p.set(x - I.x, y - 0.05, z - I.z), q, s.set(sc, sc * (0.8 + (i % 5) * 0.1), sc)); im.setMatrixAt(i, m4); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
      im.receiveShadow = true;
      I.grassMesh = im;
      g.add(im);
    }
    g.position.set(I.x, 0, I.z);
    return g;
  }

  update(cam) {
    const cx = cam.x, cz = cam.z;
    for (const I of this.islands) {
      const d = Math.hypot(cx - I.x, cz - I.z) - I.r;
      // high detail terrain + props
      const near = this.lowDetail ? 380 : 520;
      if (d < near && !I.hi) {
        I.hi = buildTerrainMesh(I, Math.min(this.lowDetail ? 140 : 260, Math.round(I.r * 2.9 / (this.lowDetail ? 2.6 : 1.5))), this.terrainMat);
        this.root.add(I.hi);
        I.low.visible = false;
        I.props = this._instantiate(I);
        this.root.add(I.props);
        return; // one heavy build per frame
      } else if (d > near + 120 && I.hi) {
        this.root.remove(I.hi); I.hi.geometry.dispose(); I.hi = null;
        this.root.remove(I.props);
        I.props.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
        I.props = null;
        I.low.visible = true;
      }
      if (I.grassMesh) I.grassMesh.visible = d < (this.lowDetail ? 50 : 140);
      if (I.props) I.props.visible = d < (this.lowDetail ? 460 : 600);
    }
  }

  // ---------------------------------------------------------------- map canvas
  makeMapCanvas(size = 1024) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size), d = img.data;
    const N = this.depthN, st = N / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wx = (x + 0.5) / size * WORLD_SIZE - WORLD_SIZE / 2, wz = (y + 0.5) / size * WORLD_SIZE - WORLD_SIZE / 2;
      const depth = this.depthData[Math.floor(y * st) * N + Math.floor(x * st)] / 255 * 60;
      let col;
      if (depth > 0.01) {
        const t = Math.min(1, depth / 30);
        col = [94 + (58 - 94) * t + 40 * (1 - Math.min(1, depth / 4)), 152 + (110 - 152) * t + 30 * (1 - Math.min(1, depth / 4)), 150 + (120 - 150) * t];
      } else {
        const h = this.terrainAt(wx, wz);
        col = h < 2 ? [220, 196, 140] : h < 12 ? [150, 160, 90] : [140, 128, 110];
        if (this.islandAt(wx, wz)?.type === 'volcanic' && h > 3) col = [110, 90, 80];
      }
      const n = 0.92 + fbm2(x * 0.05, y * 0.05, 3, 3) * 0.16;
      const i = (y * size + x) * 4;
      d[i] = col[0] * n; d[i + 1] = col[1] * n; d[i + 2] = col[2] * n; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // coastline ink
    ctx.globalCompositeOperation = 'multiply';
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
    grad.addColorStop(0, 'rgba(255,240,210,0)'); grad.addColorStop(1, 'rgba(120,90,50,0.55)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    // grid
    ctx.strokeStyle = 'rgba(80,60,30,0.18)'; ctx.lineWidth = 1;
    for (let i = 1; i < 16; i++) { const p = (i / 16) * size; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke(); }
    return c;
  }
}
