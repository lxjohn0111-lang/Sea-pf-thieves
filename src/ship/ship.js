// Ship simulation: buoyancy on the shared waves, wind sailing, rudder, anchor,
// hull damage (holes), hold flooding, sinking, deck collision for walkers.
import * as THREE from '../../lib/three.module.min.js';
import { buildShipModel, CLASSES, ShipShape } from './shipmodel.js';
import { waterHeight } from '../gfx/waves.js';
import { M } from '../world/props.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
let SHIP_ID = 1;

export class Ship {
  constructor(game, cls = 'sloop', opts = {}) {
    this.id = SHIP_ID++;
    this.game = game;
    this.cls = cls;
    this.opts = opts;
    this.C = CLASSES[cls];
    this.obj = buildShipModel(cls, opts);
    this.ud = this.obj.userData;
    this.S = this.ud.S;
    this.group = new THREE.Group(); // world transform holder
    this.group.add(this.obj);
    this.group.rotation.order = 'YXZ';
    game.scene.add(this.group);
    this.pos = new THREE.Vector3(opts.x || 0, 0, opts.z || 0);
    this.heading = opts.heading || 0; // radians, 0 = +Z
    this.speed = 0; this.side = 0; this.yawRate = 0;
    this.heave = 0; this.pitch = 0; this.roll = 0; this.vHeave = 0; this.vPitch = 0; this.vRoll = 0;
    this.sail = 0; this.sailTarget = 0; // 0 raised .. 1 fully down
    this.trim = 0; // -1..1 yard angle
    this.rudder = 0; this.wheelAngle = 0;
    this.anchored = opts.anchored ?? true;
    this.anchorDepth = this.anchored ? 1 : 0; // visual chain progress
    this.capstanSpin = 0;
    this.holes = [];
    this.water = 0; // 0..1 hold fill
    this.sinking = 0; this.sunk = false;
    this.hp = 100 * this.C.hp; this.maxHp = this.hp;
    this.isPlayer = !!opts.player;
    this.upgrades = Object.assign({ hull: 0, sails: 0, cannons: 0 }, opts.upgrades || {});
    this.loot = []; // carried loot items (stored on board)
    this.supplies = { cannonballs: 30, planks: 15, food: 8 };
    this.cannonLoaded = this.ud.cannons.map(() => true);
    this.cannonReload = this.ud.cannons.map(() => 0);
    this.lastHit = 0;
    this.collideCooldown = 0;
    this.world = new THREE.Matrix4();
    this.inv = new THREE.Matrix4();
    // hold water mesh
    this.waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x1a5a68, transparent: true, opacity: 0.82, roughness: 0.1, metalness: 0.1 }));
    this.waterMesh.visible = false;
    this.obj.add(this.waterMesh);
    this._lastWaterBuild = -1;
    // lights (lanterns) - one point light per ship for night
    this.light = new THREE.PointLight(0xffa850, 0, 14, 1.6);
    this.light.position.set(0, this.S.deckY(0.5) + 2.6, this.S.z(this.C.masts[0]) + 0.3);
    this.obj.add(this.light);
    this.holeGroup = new THREE.Group();
    this.obj.add(this.holeGroup);
    this.updateTransform();
  }

  // ---------------------------------------------------------------- transforms
  updateTransform() {
    this.group.position.set(this.pos.x, this.heave - this.sinking, this.pos.z);
    this.group.rotation.set(this.pitch, this.heading, this.roll);
    this.group.updateMatrixWorld(true);
    this.world.copy(this.group.matrixWorld);
    this.inv.copy(this.world).invert();
  }
  toWorld(v, out = new THREE.Vector3()) { return out.copy(v).applyMatrix4(this.world); }
  toLocal(v, out = new THREE.Vector3()) { return out.copy(v).applyMatrix4(this.inv); }
  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.heading), 0, Math.cos(this.heading)); }
  get length() { return this.C.L; }

  // ---------------------------------------------------------------- controls
  steer(dir, dt) { this.rudder = THREE.MathUtils.clamp(this.rudder + dir * dt * 1.1, -1, 1); }
  centerRudder(dt) { this.rudder *= Math.max(0, 1 - dt * 1.6); }
  setSail(t) { this.sailTarget = THREE.MathUtils.clamp(t, 0, 1); }
  toggleAnchor() { if (this.anchored) this.raisingAnchor = true; else { this.anchored = true; this.anchorDrop = true; this.game.audio?.play('anchor', this.pos); } }

  // ---------------------------------------------------------------- damage
  hit(localPoint, dmg = 1, from = null) {
    if (this.sunk) return;
    this.lastHit = this.game.time;
    const S = this.S;
    const z = THREE.MathUtils.clamp(localPoint.z, S.z(S.holdU0 + 0.03), S.z(S.holdU1 - 0.03));
    const u = S.u(z);
    const side = localPoint.x >= 0 ? 1 : -1;
    const y = THREE.MathUtils.clamp(localPoint.y, S.holdY() + 0.3, S.deckY(u) - 0.5);
    const below = y < 0.15;
    const sz = (below ? 1 : 0.6) * dmg;
    const resist = 1 - this.upgrades.hull * 0.12;
    // merge with nearby hole
    const near = this.holes.find((h) => Math.abs(h.z - z) < 0.9 && h.side === side && Math.abs(h.y - y) < 0.8);
    if (near) near.size = Math.min(2, near.size + sz * 0.6 * resist);
    else this.holes.push(this._makeHole(side, y, z, sz * resist));
    if (!this.isPlayer) this.hp -= 18 * dmg * (1 - this.upgrades.hull * 0.1);
  }
  _makeHole(side, y, z, size) {
    const S = this.S;
    const u = S.u(z);
    const x = side * (S.halfWidthAt(u, y) - 0.03);
    const h = { side, x, y, z, size, repair: 0, mesh: null };
    // visual: splintered hole decal (inside + outside) + water spout
    const g = new THREE.Group();
    const r = 0.25 + size * 0.2;
    const shape = new THREE.Shape();
    const n = 14;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; const rr = r * (0.7 + Math.random() * 0.5); i ? shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x050302, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    hole.rotation.y = Math.PI / 2;
    g.add(hole);
    // splinters
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.3 + Math.random() * 0.3), M.wood);
      const a = Math.random() * Math.PI * 2;
      sp.position.set(-side * 0.08, Math.sin(a) * r, Math.cos(a) * r);
      sp.rotation.set(Math.random(), Math.random(), Math.random());
      g.add(sp);
    }
    g.position.set(x, y, z);
    this.holeGroup.add(g);
    h.mesh = g;
    return h;
  }
  repairHole(h, amount) {
    h.repair += amount;
    if (h.repair >= 1) {
      this.holes.splice(this.holes.indexOf(h), 1);
      this.holeGroup.remove(h.mesh);
      // patch plank
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.9), M.plank);
      p.position.copy(h.mesh.position); p.rotation.x = (Math.random() - 0.5) * 0.4;
      this.holeGroup.add(p);
      if (!this.isPlayer) this.hp = Math.min(this.maxHp, this.hp + 10);
      return true;
    }
    return false;
  }
  bail(amount) { this.water = Math.max(0, this.water - amount); }

  // ---------------------------------------------------------------- deck geometry for walkers
  // returns walkable floor height at local (x,z) not above yMax, or -Infinity
  floorAt(x, z, yMax) {
    const S = this.S;
    const u = S.u(z);
    let best = -Infinity;
    const consider = (h) => { if (h <= yMax + 0.001 && h > best) best = h; };
    if (u > 0.01 && u < 0.99) {
      const dY = S.deckY(u);
      const inHull = Math.abs(x) < S.innerHalf(u, dY) + 0.05;
      if (inHull) {
        const inHatch = Math.abs(z - S.hatch.z) < S.hatch.hz && Math.abs(x) < S.hatch.hx;
        if (!inHatch) consider(dY);
        // quarterdeck
        if (u < S.uQ) consider(S.qDeckY());
        // hold
        if (u > S.holdU0 && u < S.holdU1 && Math.abs(x) < S.halfWidthAt(u, S.holdY() + 0.2) - 0.1) consider(S.holdY());
        // hatch stairs ramp
        if (Math.abs(x) < 0.62 && Math.abs(z - S.hatch.z) < S.hatch.hz) {
          const t = (z - (S.hatch.z - S.hatch.hz)) / (S.hatch.hz * 2);
          consider(S.holdY() + (dY - S.holdY()) * t);
        }
        // quarterdeck stairs
        for (const sx of [S.stairXP, S.stairXS]) {
          if (Math.abs(x - sx) < 0.46 && z > S.zQ && z < S.zQ + 2.25) {
            const t = 1 - (z - S.zQ) / 2.2;
            consider(S.deckY(S.uQ) + (S.qDeckY() - S.deckY(S.uQ)) * Math.max(0, Math.min(1, t)));
          }
        }
      }
      // crow's nest
      if (S.nest && Math.hypot(x, z - S.nest.z) < S.nest.r) consider(S.nest.y);
    }
    return best;
  }
  // walls: push local position p (feet) out of bulwarks/masts/furniture. r radius, height h
  collideLocal(p, r, h) {
    const S = this.S;
    const u = S.u(p.z);
    // bow/stern limits
    const zMin = S.z(0.01) + r, zMax = S.z(0.985) - r;
    const gun = S.gunY(Math.max(0, Math.min(1, u)));
    const overRail = p.y > gun - 0.25;
    if (!overRail) {
      if (p.z < zMin) p.z = zMin;
      if (p.z > zMax) p.z = zMax;
      const uu = S.u(p.z);
      const lim = (p.y < S.deckY(uu) - 0.3 ? S.halfWidthAt(uu, Math.max(p.y + 0.3, S.holdY() + 0.3)) - 0.1 : S.innerHalf(uu, S.deckY(uu))) - r;
      if (Math.abs(p.x) > lim) p.x = Math.sign(p.x) * Math.max(0, lim);
    }
    // quarterdeck front wall (cabin) except door / stairs
    const dY = S.deckY(S.uQ);
    if (p.y < S.qDeckY() - 0.3 && p.y > dY - 1) {
      const zq = S.zQ;
      const inDoor = Math.abs(p.x) < 0.5;
      if (!inDoor && Math.abs(p.z - zq) < r) {
        const onStair = Math.abs(p.x - S.stairXP) < 0.5 || Math.abs(p.x - S.stairXS) < 0.5;
        if (!onStair || p.y < dY + 0.2) p.z = p.z > zq ? zq + r : zq - r;
      }
    }
    // hold bulkheads
    if (p.y < S.deckY(S.u(p.z)) - 0.5) {
      const z0 = S.z(S.holdU0) + r, z1 = S.z(S.holdU1) - r;
      if (p.z < z0) p.z = z0; if (p.z > z1) p.z = z1;
    }
    // masts
    for (const m of this.ud.mastObjs) {
      const dx = p.x, dz = p.z - m.z, d = Math.hypot(dx, dz), mr = 0.32 + r;
      if (d < mr && d > 1e-4) { p.x = dx / d * mr; p.z = m.z + dz / d * mr; }
    }
    // capstan, wheel, cannons
    const cp = this.ud.capstanPos;
    if (Math.abs(p.y - cp.y) < 1) { const dx = p.x - cp.x, dz = p.z - cp.z, d = Math.hypot(dx, dz), mr = 0.5 + r; if (d < mr && d > 1e-4) { p.x = cp.x + dx / d * mr; p.z = cp.z + dz / d * mr; } }
    for (const c of this.ud.cannons) {
      if (Math.abs(p.y - c.y) > 1) continue;
      const dx = p.x - c.x, dz = p.z - c.z;
      if (Math.abs(dx) < 0.75 + r && Math.abs(dz) < 0.45 + r) {
        const px = 0.75 + r - Math.abs(dx), pz = 0.45 + r - Math.abs(dz);
        if (px < pz) p.x = c.x + Math.sign(dx) * (0.75 + r); else p.z = c.z + Math.sign(dz) * (0.45 + r);
      }
    }
  }
  // is local point within the deck footprint (for boarding / falling off)
  onBoard(lp) {
    const S = this.S, u = S.u(lp.z);
    if (u < 0 || u > 1) return false;
    return Math.abs(lp.x) < S.halfWidthAt(u, Math.max(lp.y, S.holdY())) + 0.2 && lp.y > S.holdY() - 1 && lp.y < S.gunY(u) + 30;
  }
  // hull hit test for projectiles in world space
  hullContains(worldP) {
    const lp = this.toLocal(worldP, _v);
    const S = this.S, u = S.u(lp.z);
    if (u < 0 || u > 1.02) return null;
    const gy = S.gunY(Math.min(1, u));
    if (lp.y < S.keelY(Math.min(1, u)) - 0.2 || lp.y > gy + 0.3) return null;
    const hw = S.halfWidthAt(Math.min(1, u), Math.min(lp.y, S.deckY(Math.min(1, u)))) + 0.15;
    if (Math.abs(lp.x) > hw) return null;
    return lp.clone();
  }

  // ---------------------------------------------------------------- simulation
  update(dt, env) {
    const C = this.C;
    if (this.sunk) return;
    // ---- sails & anchor ----
    this.sail += (this.sailTarget - this.sail) * Math.min(1, dt * 1.2);
    if (this.raisingAnchor) {
      this.anchorDepth = Math.max(0, this.anchorDepth - dt * 0.28);
      this.capstanSpin += dt * 4;
      if (this.anchorDepth <= 0) { this.anchored = false; this.raisingAnchor = false; }
    } else if (this.anchored) this.anchorDepth = Math.min(1, this.anchorDepth + dt * 1.4);
    // ---- wind ----
    const wind = env.wind; // Vector2 (direction wind blows TO)
    const fwd = this.forward(_v);
    const rel = Math.atan2(wind.x * fwd.z - wind.y * fwd.x, wind.x * fwd.x + wind.y * fwd.z); // angle from heading to wind
    const ca = Math.cos(rel);
    let eff = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * ca, 0.7);
    // trim: best yard angle ~ rel/2
    const optimal = THREE.MathUtils.clamp(rel * 0.5, -0.9, 0.9);
    const trimErr = Math.abs(this.trim * 0.9 - optimal);
    const trimF = this.autoTrim ? 1 : Math.max(0.55, 1 - trimErr * 0.55);
    if (this.autoTrim) this.trim += (optimal / 0.9 - this.trim) * Math.min(1, dt * 0.6);
    this.windEff = eff * trimF;
    this.luff = (1 - this.windEff) * this.sail;
    const maxV = C.speed * (1 + this.upgrades.sails * 0.07) * env.windStrength;
    let target = maxV * this.sail * this.windEff * (1 - this.water * 0.55);
    if (this.anchored && this.anchorDepth > 0.6) target = 0;
    const accel = target > this.speed ? 0.55 : 0.4;
    this.speed += (target - this.speed) * Math.min(1, dt * accel);
    if (this.anchored && this.anchorDepth > 0.4) {
      // anchor drag + sharp turn if moving fast
      const before = this.speed;
      this.speed *= Math.exp(-dt * 1.6);
      if (this.anchorDrop && before > 3) this.yawRate += this.rudder * before * 0.04;
    }
    this.anchorDrop = false;
    // ---- steering ----
    const steerF = THREE.MathUtils.clamp(Math.abs(this.speed) / 4, 0.18, 1);
    const yawTarget = -this.rudder * C.turn * steerF;
    this.yawRate += (yawTarget - this.yawRate) * Math.min(1, dt * 1.4);
    this.heading += this.yawRate * dt;
    this.wheelAngle += (this.rudder * 2.5 - this.wheelAngle) * Math.min(1, dt * 6);
    // ---- motion ----
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    // ---- collisions with land ----
    this.collideCooldown -= dt;
    const S = this.S;
    const probes = [[0, S.z(0.99)], [0, S.z(0.02)], [S.B * 0.45, S.z(0.5)], [-S.B * 0.45, S.z(0.5)], [S.B * 0.3, S.z(0.85)], [-S.B * 0.3, S.z(0.85)], [S.B * 0.35, S.z(0.15)], [-S.B * 0.35, S.z(0.15)]];
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    for (const [lx, lz] of probes) {
      const wx = this.pos.x + lx * ch + lz * sh, wz = this.pos.z - lx * sh + lz * ch;
      const th = this.game.world.terrainAt(wx, wz);
      if (th > -C.D * 0.8) {
        // push back along terrain gradient
        const gx = this.game.world.terrainAt(wx + 1, wz) - th, gz = this.game.world.terrainAt(wx, wz + 1) - th;
        const gl = Math.hypot(gx, gz) || 1;
        const pen = Math.min(1.5, th + C.D * 0.8);
        this.pos.x -= gx / gl * pen * 0.5; this.pos.z -= gz / gl * pen * 0.5;
        if (this.collideCooldown < 0 && Math.abs(this.speed) > 2.2) {
          this.collideCooldown = 1.2;
          const lp = new THREE.Vector3(lx, -0.4, lz);
          this.hit(lp, Math.min(2, Math.abs(this.speed) / 4));
          this.game.fx?.splinters(this.toWorld(new THREE.Vector3(lx, 0.5, lz)), 14);
          this.game.audio?.play('crash', this.pos);
          if (this.isPlayer) this.game.shake(0.6);
        }
        this.speed *= 0.6;
      }
    }
    // ---- buoyancy ----
    const L = C.L, Bm = C.B;
    const p = (lx, lz) => waterHeight(this.pos.x + lx * ch + lz * sh, this.pos.z - lx * sh + lz * ch);
    const hb = p(0, L * 0.38), hs = p(0, -L * 0.38), hp = p(Bm * 0.45, 0), hst = p(-Bm * 0.45, 0), hc = p(0, 0);
    const avg = (hb + hs + hp + hst + hc * 2) / 6;
    const tPitch = -Math.atan2(hb - hs, L * 0.76) * 0.85;
    let tRoll = Math.atan2(hp - hst, Bm * 0.9) * 0.75;
    tRoll += this.yawRate * this.speed * 0.022; // lean in turns
    tRoll += Math.sin(rel) * this.sail * 0.05 * env.windStrength; // wind heel
    const sinkOff = -this.water * C.fb * 0.75;
    const tHeave = avg - 0.05 + sinkOff;
    const k = 7, d = 2.6;
    this.vHeave += ((tHeave - this.heave) * k - this.vHeave * d) * dt;
    this.heave += this.vHeave * dt;
    this.vPitch += ((tPitch - this.pitch) * 6 - this.vPitch * 2.4) * dt;
    this.pitch += this.vPitch * dt;
    this.vRoll += ((tRoll - this.roll) * 4.5 - this.vRoll * 1.6) * dt;
    this.roll += this.vRoll * dt;
    // ---- flooding ----
    let leak = 0;
    for (const h of this.holes) leak += h.size * (h.y < 0.15 ? 1 : 0.15);
    const rate = 0.0095 / C.hp;
    this.water = Math.min(1, this.water + leak * rate * dt);
    if (this.water >= 1 && !this.sinkingStarted) this.startSinking();
    if (!this.isPlayer && this.hp <= 0 && !this.sinkingStarted) this.startSinking();
    if (this.sinkingStarted) {
      this.sinking += dt * 0.9;
      this.pitch += dt * 0.05;
      if (this.sinking > C.fb + C.D + 25) { this.sunk = true; this.group.visible = false; if (this.onSunk) this.onSunk(); }
    }
    this.updateTransform();
    this.updateVisuals(dt, env);
  }
  startSinking() {
    this.sinkingStarted = true;
    if (this.onSinking) this.onSinking();
  }

  updateVisuals(dt, env) {
    const ud = this.ud;
    const t = this.game.time;
    // sails
    for (const m of ud.mastObjs) {
      m.group.rotation.y = this.trim * 0.6;
      for (const s of m.sails) {
        const u = s.material.userData.uniforms;
        u.uFurl.value = 1 - this.sail;
        u.uFill.value = 0.35 + this.windEff * 0.85;
        u.uTime.value = t;
        u.uLuff.value = this.luff;
      }
    }
    if (this.S.jib) { const u = this.S.jib.material.userData.uniforms; u.uFurl.value = 1 - Math.max(0.15, this.sail); u.uFill.value = 0.6; u.uTime.value = t; }
    ud.wheel.rotation.z = this.wheelAngle;
    ud.capstan.rotation.y = this.capstanSpin;
    // anchor
    const an = ud.anchor;
    const depth = this.anchorDepth;
    an.position.y = this.S.deckY(0.9) - 0.6 - depth * 9;
    an.userData.chain.visible = depth > 0.02;
    an.userData.chain.scale.y = depth * 9 + 0.6;
    // flag flutter
    const fp = ud.flag.geometry.attributes.position;
    if (!ud.flag.userData.base) ud.flag.userData.base = fp.array.slice();
    const b = ud.flag.userData.base;
    for (let i = 0; i < fp.count; i++) { const x = b[i * 3]; fp.setZ(i, Math.sin(x * 2.2 - t * 7) * 0.12 * x); }
    fp.needsUpdate = true;
    ud.flag.rotation.y = Math.atan2(env.wind.x, env.wind.y) - this.heading + Math.PI / 2 * 0;
    // hold water
    if (Math.abs(this.water - this._lastWaterBuild) > 0.01) this._buildHoldWater();
    // lantern light at night
    this.light.intensity = env.night * 2.2;
  }
  _buildHoldWater() {
    this._lastWaterBuild = this.water;
    const S = this.S;
    if (this.water < 0.01) { this.waterMesh.visible = false; return; }
    this.waterMesh.visible = true;
    const y = S.holdY() + this.water * (S.deckY(0.5) - S.holdY() + 0.2);
    const pos = [], idx = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = S.holdU0 + (S.holdU1 - S.holdU0) * (i / n);
      const w = S.halfWidthAt(u, Math.min(y, S.deckY(u))) - 0.08;
      pos.push(-w, y, S.z(u), w, y, S.z(u));
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    this.waterMesh.geometry.dispose();
    this.waterMesh.geometry = g;
    this.holdWaterY = y;
  }
  holdWaterLevel() { const S = this.S; return S.holdY() + this.water * (S.deckY(0.5) - S.holdY() + 0.2); }

  // cannon world muzzle position & direction
  cannonMuzzle(i, outP, outD) {
    const c = this.ud.cannons[i];
    c.pivot.updateMatrixWorld(true);
    outP.set(0, 0, 1.1).applyMatrix4(c.pivot.matrixWorld);
    outD.set(0, 0, 1).transformDirection(c.pivot.matrixWorld);
    return c;
  }
  dispose() { this.game.scene.remove(this.group); }
}
