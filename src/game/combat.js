// Cannonballs, explosions, melee and pistol hit resolution.
import * as THREE from '../../lib/three.module.min.js';
import { waterHeight } from '../gfx/waves.js';
import { M } from '../world/props.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3();
const BALL_SPEED = 64;
const GRAV = 9.81;

export class Combat {
  constructor(game) {
    this.game = game;
    this.balls = [];
    this.ballGeo = new THREE.SphereGeometry(0.14, 10, 8);
    this.ballMat = M.iron;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
    this.arc = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xfff2c0, size: 0.35, transparent: true, opacity: 0.8, depthWrite: false }));
    this.arc.frustumCulled = false; this.arc.visible = false;
    game.scene.add(this.arc);
    this.arcMarker = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 24), new THREE.MeshBasicMaterial({ color: 0xffe080, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    this.arcMarker.rotation.x = -Math.PI / 2; this.arcMarker.visible = false;
    game.scene.add(this.arcMarker);
    this.tracers = [];
  }

  // ---------------------------------------------------------------- cannons
  fireCannon(ship, idx, type = 'ball', aimOverride = null) {
    const g = this.game;
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    const c = ship.cannonMuzzle(idx, p, d);
    if (aimOverride) d.copy(aimOverride);
    if (type === 'ball' && ship.isPlayer) {
      if (ship.supplies.cannonballs <= 0) { g.ui.toast('No cannonballs left! Restock from supply barrels.'); return false; }
      ship.supplies.cannonballs--;
    }
    const vel = d.clone().multiplyScalar(BALL_SPEED).add(ship.forward(_v).multiplyScalar(ship.speed));
    g.fx.muzzle(p, d, 1.3);
    g.audio.play('cannon', p);
    // recoil anim
    c.obj.userData.recoil = 1;
    if (ship.isPlayer && g.player.ship === ship) g.shake(0.25);
    if (type === 'player') {
      g.player.launch(p.clone().addScaledVector(d, 1.5), vel.clone().multiplyScalar(0.62));
      return true;
    }
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
    mesh.position.copy(p);
    g.scene.add(mesh);
    this.balls.push({ p: p.clone(), v: vel, owner: ship, mesh, age: 0, dmg: 1 + (ship.upgrades?.cannons || 0) * 0.2 });
    g.events.emit('cannonFired', ship);
    return true;
  }
  // aim solution for AI: returns pitch angle to hit target at horizontal distance dist and height diff dh
  static ballisticPitch(dist, dh, v = BALL_SPEED) {
    const v2 = v * v, gx = GRAV * dist;
    const disc = v2 * v2 - GRAV * (GRAV * dist * dist + 2 * dh * v2);
    if (disc < 0) return 0.6;
    return Math.atan((v2 - Math.sqrt(disc)) / gx);
  }
  previewArc(ship, idx, show) {
    if (!show) { this.arc.visible = false; this.arcMarker.visible = false; return; }
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    ship.cannonMuzzle(idx, p, d);
    const v = d.multiplyScalar(BALL_SPEED).add(ship.forward(_v).multiplyScalar(ship.speed));
    const pos = this.arc.geometry.attributes.position;
    let hit = null;
    for (let i = 0; i < 60; i++) {
      const t = i * 0.06;
      const x = p.x + v.x * t, y = p.y + v.y * t - 0.5 * GRAV * t * t, z = p.z + v.z * t;
      pos.setXYZ(i, x, y, z);
      if (!hit && y < waterHeight(x, z)) hit = new THREE.Vector3(x, waterHeight(x, z) + 0.1, z);
    }
    pos.needsUpdate = true;
    this.arc.visible = true;
    this.arcMarker.visible = !!hit;
    if (hit) this.arcMarker.position.copy(hit);
  }
  explosion(p, radius, dmg, ownerShip) {
    const g = this.game;
    g.fx.explosion(p, radius / 5);
    g.audio.play('explode', p);
    const pp = g.player.worldPos(_v);
    const d = pp.distanceTo(p);
    if (d < radius) { g.player.damage(dmg * (1 - d / radius), 'explosion', p); g.shake(0.8); }
    g.npcs.damageArea(p, radius, dmg);
    for (const s of g.ships) {
      if (s.sunk) continue;
      const lp = s.hullContains(p);
      if (lp) s.hit(lp, 1.5);
    }
    // chain reactions on powder kegs
    for (const it of [...g.lootMgr.items]) if (it.key === 'powder' && it.state !== 'player' && it.mesh.position.distanceTo(p) < radius * 0.8 && !it.removed) g.later(0.15, () => !it.removed && g.lootMgr.explode(it));
  }
  update(dt) {
    const g = this.game;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.age += dt;
      b.prev = b.prev || b.p.clone();
      b.prev.copy(b.p);
      b.v.y -= GRAV * dt;
      b.p.addScaledVector(b.v, dt);
      b.mesh.position.copy(b.p);
      if (Math.random() < 0.5) g.fx.smoke.emit(b.p.x, b.p.y, b.p.z, 0, 0.3, 0, 0.6, 0.25, 0.7, 0.7, 0.7, 0.3, 0.6, 1, 0);
      let done = false;
      // ships
      for (const s of g.ships) {
        if (s.sunk || (s === b.owner && b.age < 0.4)) continue;
        if (s.pos.distanceToSquared(b.p) > (s.C.L * 0.7) ** 2) continue;
        const lp = s.hullContains(b.p);
        if (lp) {
          s.hit(lp, b.dmg, b.owner);
          g.fx.splinters(b.p, 18);
          g.fx.smokePuff(b.p, new THREE.Vector3(0, 0.3, 0), 0.6, 0.5);
          g.audio.play('wood', b.p);
          // splash damage to people on deck
          const pp = g.player.worldPos(_v2);
          if (pp.distanceTo(b.p) < 3) g.player.damage(45 * (1 - pp.distanceTo(b.p) / 3), 'cannonball', b.p);
          g.npcs.damageArea(b.p, 3, 60);
          g.events.emit('shipHit', { ship: s, by: b.owner });
          done = true; break;
        }
      }
      // player direct hit
      if (!done) {
        const pp = g.player.worldPos(_v2); pp.y += 1;
        if (b.owner !== g.playerShip || b.age > 0.5) if (pp.distanceTo(b.p) < 1.1) { g.player.damage(75, 'cannonball', b.p); done = true; g.fx.splinters(b.p, 4); }
      }
      // npcs
      if (!done && g.npcs.hitSphere(b.p, 1.0, 90, b.owner)) done = true;
      // loot (kegs)
      if (!done) for (const it of g.lootMgr.items) if (it.key === 'powder' && it.state !== 'player' && it.mesh.position.distanceTo(b.p) < 1) { g.lootMgr.explode(it); done = true; break; }
      // terrain
      if (!done) {
        const th = g.world.terrainAt(b.p.x, b.p.z);
        if (b.p.y < th + 0.1) { g.fx.dust(b.p, 20, [0.6, 0.55, 0.45]); g.fx.smokePuff(b.p, new THREE.Vector3(0, 0.4, 0), 0.8, 0.5); g.audio.play('explode', b.p, 0.6); g.npcs.damageArea(b.p, 3, 60); done = true; }
      }
      // water
      if (!done) {
        const wh = waterHeight(b.p.x, b.p.z);
        if (b.p.y < wh) { g.fx.splash(new THREE.Vector3(b.p.x, wh, b.p.z), 1); g.audio.play('splash', b.p); done = true; }
      }
      if (done || b.age > 8) { g.scene.remove(b.mesh); this.balls.splice(i, 1); }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) { const t = this.tracers[i]; t.life -= dt; t.line.material.opacity = Math.max(0, t.life * 6); if (t.life <= 0) { g.scene.remove(t.line); t.line.geometry.dispose(); this.tracers.splice(i, 1); } }
    // cannon recoil animation
    for (const s of g.ships) for (const c of s.ud.cannons) { const r = c.obj.userData.recoil || 0; if (r > 0) { c.obj.userData.recoil = Math.max(0, r - dt * 2.5); c.pivot.position.z = -Math.sin(r * Math.PI) * 0.25; } }
  }

  // ---------------------------------------------------------------- player weapons
  playerMelee(kind) {
    const g = this.game, P = g.player;
    const wp = P.worldPos(new THREE.Vector3()); wp.y += 1.2;
    const fwd = P._fwd();
    const range = kind === 'lunge' ? 3.4 : 2.6;
    const dmg = (kind === 'swing3' ? 55 : kind === 'lunge' ? 65 : 36) * (1 + (g.save.weaponLvl || 0) * 0.15);
    g.audio.play('swing', wp);
    g.later(kind === 'swing3' ? 0.22 : 0.15, () => {
      const hits = g.npcs.meleeHit(wp, fwd, range, kind === 'lunge' ? 0.5 : 0.25, dmg);
      if (hits) { g.shake(0.15); }
      // tutorial dummies / breakables
      g.events.emit('melee', { pos: wp, fwd, range });
    });
  }
  playerShoot() {
    const g = this.game, P = g.player, cam = g.camera;
    const origin = cam.position.clone();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const spread = P.aiming ? 0.004 : 0.025;
    dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread; dir.normalize();
    const muzzle = origin.clone().addScaledVector(dir, 0.6).add(new THREE.Vector3(0, -0.1, 0));
    g.fx.muzzle(muzzle, dir, 0.35);
    g.audio.play('pistol', origin);
    let end = origin.clone().addScaledVector(dir, 120);
    // npc hit
    const hit = g.npcs.rayHit(origin, dir, 120, 55 * (1 + (g.save.weaponLvl || 0) * 0.15));
    if (hit) end = hit.point;
    else {
      // kegs
      for (const it of g.lootMgr.items) {
        if (it.key !== 'powder' || it.state === 'player') continue;
        const c = it.mesh.position.clone(); c.y += 0.4;
        const t = c.clone().sub(origin).dot(dir);
        if (t > 0 && t < 120 && origin.clone().addScaledVector(dir, t).distanceTo(c) < 0.5) { g.lootMgr.explode(it); end = c; break; }
      }
      const tp = g.world.rayTerrain(origin, end);
      if (tp) { end = tp; g.fx.dust(tp, 6); }
      else {
        // water
        for (let t = 2; t < 120; t += 2) { const q = origin.clone().addScaledVector(dir, t); if (q.y < waterHeight(q.x, q.z)) { g.fx.smallSplash(q); end = q; break; } }
      }
    }
    g.events.emit('shot', { origin, dir, end });
    const geo = new THREE.BufferGeometry().setFromPoints([muzzle, end]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.8 }));
    g.scene.add(line);
    this.tracers.push({ line, life: 0.12 });
  }
  enemyShot(from, target, dmg = 20, acc = 0.85) {
    const g = this.game;
    const dir = target.clone().sub(from).normalize();
    const miss = Math.random() > acc;
    const end = miss ? target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3)) : target.clone();
    g.fx.muzzle(from, dir, 0.3);
    g.audio.play('pistol', from);
    if (!miss) g.player.damage(dmg, 'shot', from);
    const geo = new THREE.BufferGeometry().setFromPoints([from, end]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.8 }));
    g.scene.add(line);
    this.tracers.push({ line, life: 0.12 });
  }
}
