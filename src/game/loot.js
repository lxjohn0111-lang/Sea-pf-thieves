// Loot items: physics in the world, on ships, floating in the sea, carried by the player.
import * as THREE from '../../lib/three.module.min.js';
import { LOOT, makeLootMesh } from './items.js';
import { waterHeight } from '../gfx/waves.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
let LID = 1;

export class LootManager {
  constructor(game) {
    this.game = game;
    this.items = [];
  }
  spawn(key, pos, opts = {}) {
    const mesh = makeLootMesh(key);
    this.game.scene.add(mesh);
    const it = { id: LID++, key, mesh, state: 'world', pos: pos.clone(), vel: opts.vel ? opts.vel.clone() : new THREE.Vector3(), yaw: Math.random() * 6.28, ship: null, lpos: new THREE.Vector3(), quest: opts.quest || null, age: 0, bob: Math.random() * 6, hp: 1 };
    if (opts.ship) { it.state = 'ship'; it.ship = opts.ship; it.lpos.copy(opts.lpos || opts.ship.toLocal(pos)); }
    this.items.push(it);
    this._place(it);
    return it;
  }
  remove(it) {
    const i = this.items.indexOf(it);
    if (i >= 0) this.items.splice(i, 1);
    if (it.mesh.parent) it.mesh.parent.remove(it.mesh);
    it.removed = true;
  }
  attachToPlayer(it) {
    it.state = 'player';
    if (it.mesh.parent) it.mesh.parent.remove(it.mesh);
    this.game.scene.add(it.mesh);
  }
  release(it, wp, vel, ship) {
    it.state = 'world'; it.pos.copy(wp); it.vel.copy(vel || new THREE.Vector3());
    if (ship) { it.state = 'ship'; it.ship = ship; it.lpos.copy(ship.toLocal(wp)); it.vel.set(0, 0, 0); }
    it.yaw = this.game.player.worldYaw();
  }
  _place(it) {
    const m = it.mesh;
    if (it.state === 'ship') {
      const w = it.ship.toWorld(it.lpos, _v);
      m.position.copy(w);
      m.quaternion.copy(it.ship.group.quaternion);
      m.rotateY(it.yaw);
    } else {
      m.position.copy(it.pos);
      m.rotation.set(it.tiltX || 0, it.yaw, it.tiltZ || 0);
    }
  }
  update(dt) {
    const g = this.game, P = g.player;
    for (const it of [...this.items]) {
      it.age += dt;
      if (it.state === 'player') {
        // held in front of the player
        const fw = P._fwd();
        const wp = P.worldPos(_v);
        const small = LOOT[it.key].small;
        it.mesh.position.set(wp.x + fw.x * 0.55, wp.y + (P.mode === 'swim' ? 1.2 : small ? 1.0 : 0.55), wp.z + fw.z * 0.55);
        if (P.ship) { it.mesh.quaternion.copy(P.ship.group.quaternion); it.mesh.rotateY(P.yaw); }
        else it.mesh.rotation.set(0, P.worldYaw(), 0);
        it.mesh.visible = P.tps || P.mode === 'dead' ? true : true;
        continue;
      }
      if (it.state === 'ship') {
        const s = it.ship;
        if (s.sunk || s.sinkingStarted && s.sinking > 2) { // float away
          it.pos.copy(s.toWorld(it.lpos)); it.state = 'world'; it.ship = null; it.vel.set(0, 1, 0);
        } else {
          const fl = s.floorAt(it.lpos.x, it.lpos.z, it.lpos.y + 0.2);
          if (fl > -Infinity && it.lpos.y > fl) it.lpos.y = Math.max(fl, it.lpos.y - dt * 6);
          else if (fl === -Infinity) { it.pos.copy(s.toWorld(it.lpos)); it.state = 'world'; it.ship = null; }
          else it.lpos.y = fl;
          this._place(it);
          continue;
        }
      }
      // world physics
      const p = it.pos;
      const wh = waterHeight(p.x, p.z);
      const gr = g.world.groundAt(p.x, p.z, p.y + 0.5);
      if (p.y < wh - 0.1 && gr.h < wh - 0.6) {
        // floating
        it.vel.y += ((wh - 0.15 - p.y) * 6 - it.vel.y * 2) * dt;
        it.vel.x *= Math.exp(-dt * 0.6); it.vel.z *= Math.exp(-dt * 0.6);
        // gentle drift with wind
        it.vel.x += g.sky.wind.x * dt * 0.05; it.vel.z += g.sky.wind.y * dt * 0.05;
        it.bob += dt;
        it.tiltX = Math.sin(it.bob * 1.3) * 0.15; it.tiltZ = Math.cos(it.bob * 1.1) * 0.15;
        it.floating = true;
        if (LOOT[it.key].type === 'cargo' && LOOT[it.key].mat === 'silk') it.wet = (it.wet || 0) + dt;
      } else {
        it.vel.y -= 18 * dt;
        it.floating = false;
        it.tiltX = it.tiltZ = 0;
      }
      p.addScaledVector(it.vel, dt);
      if (p.y < gr.h) { p.y = gr.h; it.vel.set(0, 0, 0); }
      // landed on a ship?
      for (const s of g.ships) {
        if (s.sunk || s.pos.distanceToSquared(p) > 900) continue;
        const lp = s.toLocal(p, _v2);
        if (!s.onBoard(lp)) continue;
        const fl = s.floorAt(lp.x, lp.z, lp.y + 0.3);
        if (fl > -Infinity && lp.y - fl < 0.6) { it.state = 'ship'; it.ship = s; it.lpos.copy(lp); it.lpos.y = fl; break; }
      }
      this._place(it);
      // despawn very old floating loot nobody wants
      if (it.floating && it.age > 600 && !it.quest) this.remove(it);
    }
  }
  nearest(wp, maxD = 2.4, dir = null) {
    let best = null, bs = -1e9;
    for (const it of this.items) {
      if (it.state === 'player') continue;
      const p = it.mesh.position;
      const d = p.distanceTo(wp);
      if (d > maxD) continue;
      let s = -d;
      if (dir) { const to = _v.copy(p).sub(wp).normalize(); s += to.dot(dir) * 2; if (to.dot(dir) < 0.2) continue; }
      if (s > bs) { bs = s; best = it; }
    }
    return best;
  }
  explode(it) {
    const g = this.game;
    const p = it.mesh.position.clone();
    this.remove(it);
    g.combat.explosion(p, 6, 70, null);
  }
}
