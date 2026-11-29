// Player controller: walking (land & moving decks), swimming, stations, tools, combat, loot.
import * as THREE from '../../lib/three.module.min.js';
import { waterHeight } from '../gfx/waves.js';
import { LOOT } from './items.js';

const ITEMS = ['sword', 'pistol', 'shovel', 'bucket', 'planks', 'banana', 'spyglass'];
const ITEM_NAMES = { sword: 'Cutlass', pistol: 'Flintlock', shovel: 'Shovel', bucket: 'Bucket', planks: 'Planks & Hammer', banana: 'Banana', spyglass: 'Spyglass' };
export { ITEMS, ITEM_NAMES };

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(); // world (feet) when not on ship
    this.lpos = new THREE.Vector3(); // ship-local when on ship
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; // yaw relative to ship when aboard
    this.ship = null;
    this.mode = 'foot'; // foot | swim | station | dead | ladder
    this.station = null; // {type, ship, index}
    this.grounded = false;
    this.hp = 100; this.maxHp = 100;
    this.item = 'sword';
    this.carrying = null;
    this.stock = { planks: 6, food: 4, ammo: 18 };
    this.clip = 5;
    this.lantern = false;
    this.bucketFull = false;
    this.blocking = false; this.aiming = false;
    this.combo = 0; this.attackCD = 0; this.lungeCharge = 0;
    this.lastDamage = -99;
    this.eyeH = 1.62;
    this.tps = false;
    this.camDist = 3.2;
    this.stepAcc = 0;
    this.drunk = 0;
    this.airTime = 0;
    this.underwaterTime = 0;
    this.cam = new THREE.Object3D();
    this.cam.rotation.order = 'YXZ';
    this.repairT = 0; this.capT = 0;
    this.respawnT = 0;
  }

  // ---------------------------------------------------------------- frames
  worldPos(out = new THREE.Vector3()) { return this.ship ? this.ship.toWorld(this.lpos, out) : out.copy(this.pos); }
  worldYaw() { return this.ship ? this.yaw + this.ship.heading : this.yaw; }
  boardShip(ship, lp) { this.ship = ship; this.lpos.copy(lp); this.yaw = this.worldYawCache - ship.heading; this.vel.set(0, 0, 0); }
  leaveShip() {
    if (!this.ship) return;
    const ship = this.ship;
    this.pos.copy(ship.toWorld(this.lpos));
    // carry ship momentum
    const f = ship.forward(_v).multiplyScalar(ship.speed);
    this.vel.set(f.x * 0.6, this.vel.y, f.z * 0.6);
    this.yaw = this.yaw + ship.heading;
    this.ship = null;
  }
  teleport(x, y, z, yaw = this.yaw) { this.leaveShip(); this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.mode = 'foot'; }
  placeOnShip(ship, where = 'deck') {
    const S = ship.S;
    this.ship = ship; this.mode = 'foot'; this.station = null;
    if (where === 'helm') this.lpos.copy(ship.ud.wheelPos);
    else this.lpos.set(0, S.deckY(0.6) + 0.05, S.z(0.6));
    this.yaw = 0; this.vel.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game, inp = g.input;
    this.worldYawCache = this.worldYaw();
    if (this.mode === 'dead') { this._updateDead(dt); this._updateCamera(dt); return; }
    // look
    const sens = 0.0022 * inp.sensitivity * (this.aiming ? (this.item === 'spyglass' ? 0.25 : 0.6) : 1);
    if (!g.ui.menuOpen) {
      this.yaw -= inp.mouse.dx * sens;
      this.pitch -= inp.mouse.dy * sens * (inp.invertY ? -1 : 1);
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
    }
    if (inp.hit('KeyV')) this.tps = !this.tps;
    if (inp.hit('KeyL')) { this.lantern = !this.lantern; g.audio.play('click'); }
    // item selection
    if (!this.carrying && this.mode !== 'station') {
      for (let i = 0; i < ITEMS.length; i++) if (inp.hit('Digit' + (i + 1))) this.selectItem(ITEMS[i]);
      if (inp.mouse.wheel) { const i = ITEMS.indexOf(this.item); this.selectItem(ITEMS[(i + inp.mouse.wheel + ITEMS.length) % ITEMS.length]); }
    }
    this.drunk = Math.max(0, this.drunk - dt * 0.012);
    if (this.mode === 'flying') { this._updateFlying(dt); this._updateCamera(dt); return; }
    if (this.mode === 'station') this._updateStation(dt);
    else if (this.mode === 'swim') this._updateSwim(dt);
    else if (this.mode === 'ladder') this._updateLadder(dt);
    else this._updateFoot(dt);
    this._updateItems(dt);
    // regen
    if (g.time - this.lastDamage > 7 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 5);
    this._updateCamera(dt);
    this._interact(dt);
  }

  selectItem(it) {
    if (this.item === it) return;
    this.item = it; this.aiming = false; this.blocking = false; this.combo = 0;
    this.game.vm.action = null;
    this.game.audio.play('click');
    this.game.events.emit('item', it);
  }

  _moveInput() {
    const inp = this.game.input;
    let x = 0, z = 0;
    if (inp.axis) { x = inp.axis.x; z = inp.axis.z; const m = Math.hypot(x, z) || 1; const k = inp.axis.mag / m; x *= k; z *= k; }
    else {
      if (inp.down('KeyW')) z += 1; if (inp.down('KeyS')) z -= 1;
      if (inp.down('KeyA')) x += 1; if (inp.down('KeyD')) x -= 1;
      const l0 = Math.hypot(x, z);
      if (l0 > 0) { x /= l0; z /= l0; }
    }
    const l = Math.hypot(x, z);
    if (this.drunk > 0.2) { const w = Math.sin(this.game.time * 1.3) * this.drunk * 0.6; const cx = x * Math.cos(w) - z * Math.sin(w); z = x * Math.sin(w) + z * Math.cos(w); x = cx; }
    return { x, z, any: l > 0 };
  }

  _updateFoot(dt) {
    const g = this.game, inp = g.input;
    const mi = this._moveInput();
    const heavy = this.carrying && !LOOT[this.carrying.key].small;
    const sprint = inp.down('ShiftLeft') && !heavy && mi.z > 0.3;
    const speed = (sprint ? 6.6 : 4.3) * (heavy ? 0.78 : 1) * (this.aiming ? 0.55 : 1) * (this.blocking ? 0.6 : 1);
    const yaw = this.yaw;
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const wx = (mi.z * sx + mi.x * cz) * speed, wz = (mi.z * cz - mi.x * sx) * speed;
    const acc = this.grounded ? 14 : 3;
    this.vel.x += (wx - this.vel.x) * Math.min(1, dt * acc);
    this.vel.z += (wz - this.vel.z) * Math.min(1, dt * acc);
    this.vel.y -= 22 * dt;
    if (this.grounded && inp.hit('Space')) { this.vel.y = heavy ? 5.5 : 7.2; this.grounded = false; g.audio.play('jump', this.worldPos(_v3)); g.events.emit('jump'); }
    this.moveSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.sprinting = sprint;
    if (this.ship) this._stepShip(dt); else this._stepWorld(dt);
    // footsteps
    if (this.grounded && this.moveSpeed > 0.5) {
      this.stepAcc += this.moveSpeed * dt;
      if (this.stepAcc > 1.7) { this.stepAcc = 0; g.audio.play(this.ship || this.surface === 'wood' ? 'stepwood' : 'step', this.worldPos(_v3), 1); }
    }
  }
  _stepWorld(dt) {
    const g = this.game, W = g.world;
    const p = this.pos;
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    p.y += this.vel.y * dt;
    W.collide(p, 0.32, 1.7);
    const gr = W.groundAt(p.x, p.z, p.y + 0.55);
    this.surface = gr.surf;
    if (p.y <= gr.h + 0.02) {
      if (!this.grounded && this.vel.y < -12) g.audio.play('step', p, 2);
      p.y = gr.h; this.vel.y = Math.max(0, this.vel.y); this.grounded = true;
    } else if (p.y - gr.h > 0.3) this.grounded = false;
    else if (this.grounded && this.vel.y <= 0) p.y = gr.h; // stick to slopes
    // board ships by stepping/jumping onto them
    for (const s of g.ships) {
      if (s.sunk || s.pos.distanceToSquared(p) > 900) continue;
      const lp = s.toLocal(_v.set(p.x, p.y + 0.3, p.z), _v2);
      if (!s.onBoard(lp)) continue;
      const fl = s.floorAt(lp.x, lp.z, lp.y + 0.3);
      if (fl > -Infinity && lp.y - fl < 1.2 && lp.y - fl > -0.6) {
        this.worldYawCache = this.yaw;
        this.boardShip(s, new THREE.Vector3(lp.x, fl, lp.z));
        g.events.emit('boarded', s);
        return;
      }
    }
    // water?
    const wh = waterHeight(p.x, p.z);
    if (p.y < wh - 1.15 && gr.h < wh - 1.3) this._enterWater();
  }
  _stepShip(dt) {
    const g = this.game, s = this.ship;
    const lp = this.lpos;
    // velocity is in ship-local yaw frame (we used yaw relative to ship)
    lp.x += this.vel.x * dt; lp.z += this.vel.z * dt; lp.y += this.vel.y * dt;
    s.collideLocal(lp, 0.3, 1.7);
    const fl = s.floorAt(lp.x, lp.z, lp.y + 0.5);
    if (fl > -Infinity && lp.y <= fl + 0.02) {
      if (!this.grounded && this.vel.y < -12) g.audio.play('stepwood', this.worldPos(_v3), 2);
      lp.y = fl; this.vel.y = Math.max(0, this.vel.y); this.grounded = true;
    } else if (fl === -Infinity || lp.y - fl > 0.3) this.grounded = false;
    else if (this.grounded && this.vel.y <= 0) lp.y = fl;
    // left the ship?
    if (!s.onBoard(lp) || (fl === -Infinity && lp.y < s.S.holdY() - 0.5) || s.sinkingStarted && lp.y < s.holdWaterLevel()) {
      this.leaveShip();
      const wp = this.pos;
      const gr = g.world.groundAt(wp.x, wp.z, wp.y + 0.5);
      if (wp.y < waterHeight(wp.x, wp.z) - 0.5 && gr.h < wp.y - 0.5) this._enterWater();
    }
    // flooded hold -> wading
    if (s.water > 0 && lp.y < s.holdWaterLevel() - 1.2) this.vel.y += 30 * dt;
  }
  _enterWater() {
    if (this.mode === 'swim') return;
    this.mode = 'swim';
    this.game.fx.splash(this.pos.clone().setY(waterHeight(this.pos.x, this.pos.z)), 0.5);
    this.game.audio.play('splash', this.pos, 0.8);
    if (this.carrying) this.dropCarried(true);
    this.game.events.emit('swim');
  }
  _updateSwim(dt) {
    const g = this.game, inp = g.input, p = this.pos;
    const mi = this._moveInput();
    const sp = inp.down('ShiftLeft') ? 4.8 : 3.2;
    const yaw = this.yaw;
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const diving = inp.down('KeyC') || inp.down('ControlLeft');
    const wh = waterHeight(p.x, p.z);
    let tx = (mi.z * sx + mi.x * cz) * sp, tz = (mi.z * cz - mi.x * sx) * sp;
    this.vel.x += (tx - this.vel.x) * Math.min(1, dt * 3);
    this.vel.z += (tz - this.vel.z) * Math.min(1, dt * 3);
    const targetY = diving ? p.y - 3 : wh - 1.25;
    this.vel.y += ((targetY - p.y) * 2.5 - this.vel.y) * Math.min(1, dt * 3);
    if (!diving && inp.hit('Space') && p.y > wh - 1.6) this.vel.y = 5;
    p.addScaledVector(this.vel, dt);
    g.world.collide(p, 0.32, 1.7);
    this.moveSpeed = Math.hypot(this.vel.x, this.vel.z);
    // underwater breath
    const headUnder = p.y + this.eyeH < wh - 0.1;
    if (headUnder) { this.underwaterTime += dt; if (this.underwaterTime > 25) this.damage(dt * 8, 'drown'); } else this.underwaterTime = Math.max(0, this.underwaterTime - dt * 4);
    // shore
    const gr = g.world.groundAt(p.x, p.z, p.y + 1.2);
    if (gr.h > wh - 1.35 && gr.h > p.y - 0.2) { this.mode = 'foot'; p.y = Math.max(p.y, gr.h); this.vel.y = 0; return; }
    if (p.y < gr.h) p.y = gr.h;
    // swim strokes sound
    this.stepAcc += this.moveSpeed * dt;
    if (this.stepAcc > 2.4) { this.stepAcc = 0; g.audio.play('smallsplash', p, 0.5); }
    // ladders: auto-climb when touching a ship's ladder and pushing forward
    for (const s of g.ships) {
      if (s.sunk || s.pos.distanceToSquared(p) > 900) continue;
      for (const L of s.ud.ladders) {
        const lw = s.toWorld(_v.set(L.x, 0, L.z), _v2);
        const d = Math.hypot(lw.x - p.x, lw.z - p.z);
        if (d < 1.4) { this.nearLadder = { ship: s, L }; }
      }
    }
  }
  _updateLadder(dt) {
    const L = this.ladder;
    L.t += dt / 1.1;
    const s = L.ship;
    const top = L.L.top;
    const y = THREE.MathUtils.lerp(L.y0, top + 0.1, Math.min(1, L.t));
    this.lpos.set(L.L.x + L.L.side * 0.4, y, L.L.z);
    if (L.t >= 1) {
      this.lpos.set(L.L.side * (s.S.innerHalf(s.S.u(L.L.z), L.L.deck) - 0.6), L.L.deck + 0.05, L.L.z);
      this.mode = 'foot';
      this.game.events.emit('climbed', s);
    }
    this.moveSpeed = 0;
  }
  _updateDead(dt) {
    this.respawnT -= dt;
    if (this.respawnT <= 0) this.game.respawnPlayer();
  }

  // ---------------------------------------------------------------- human cannonball
  launch(p, v) {
    if (this.station) { this.station = null; }
    this.leaveShip();
    this.pos.copy(p); this.pos.y -= this.eyeH * 0.5;
    this.vel.copy(v);
    this.mode = 'flying';
    this.flyT = 0;
    this.yaw = Math.atan2(v.x, v.z);
    this.game.stats.launched = (this.game.stats.launched || 0) + 1;
    this.game.quests.checkCommendations();
    this.game.audio.play('whoosh', p);
  }
  _updateFlying(dt) {
    const g = this.game, p = this.pos;
    this.flyT += dt;
    this.vel.y -= 9.81 * dt;
    p.addScaledVector(this.vel, dt);
    this.moveSpeed = 0;
    if (Math.random() < 0.6) g.fx.smoke.emit(p.x, p.y + 1, p.z, 0, 0.3, 0, 0.8, 0.4, 0.7, 0.7, 0.7, 0.35, 0.6, 1, 0);
    // land on ships
    for (const s of g.ships) {
      if (s.sunk || s.pos.distanceToSquared(p) > 1600) continue;
      const lp = s.toLocal(p, _v2);
      if (!s.onBoard(lp)) continue;
      const fl = s.floorAt(lp.x, lp.z, lp.y + 0.5);
      if (fl > -Infinity && lp.y <= fl + 0.3 && this.vel.y < 0) { this.mode = 'foot'; this.worldYawCache = this.yaw; this.boardShip(s, new THREE.Vector3(lp.x, fl, lp.z)); g.audio.play('stepwood', p, 2); g.shake(0.4); return; }
    }
    const gr = g.world.groundAt(p.x, p.z, p.y + 0.5);
    if (p.y <= gr.h) { p.y = gr.h; this.vel.set(0, 0, 0); this.mode = 'foot'; g.fx.dust(p, 16); g.shake(0.4); g.audio.play('step', p, 2); return; }
    const wh = waterHeight(p.x, p.z);
    if (p.y < wh - 0.6) { this.mode = 'foot'; this._enterWater(); this.vel.multiplyScalar(0.2); }
  }

  // ---------------------------------------------------------------- stations
  enterStation(type, ship, index = 0) {
    this.mode = 'station';
    this.station = { type, ship, index };
    this.aiming = false; this.blocking = false;
    if (type === 'helm') { this.lpos.copy(ship.ud.wheelPos); this.yaw = 0; this.pitch = -0.05; }
    if (type === 'cannon') { const c = ship.ud.cannons[index]; this.cannonYaw = 0; this.cannonPitch = 0.08; this.lpos.set(c.x - c.side * 1.3, c.y, c.z); }
    if (type === 'capstan') { const cp = ship.ud.capstanPos; this.lpos.set(cp.x, cp.y, cp.z - 1.2); this.yaw = 0; }
    this.game.events.emit('station', type);
  }
  exitStation() {
    if (!this.station) return;
    const st = this.station;
    if (st.type === 'cannon') { const c = st.ship.ud.cannons[st.index]; this.lpos.set(c.x - c.side * 1.4, c.y, c.z); this.yaw = c.side > 0 ? Math.PI / 2 : -Math.PI / 2; c.pivot.rotation.set(0, 0, 0); }
    if (st.type === 'helm') { this.lpos.z -= 0.6; }
    this.mode = 'foot'; this.station = null; this.ship = st.ship; this.vel.set(0, 0, 0);
  }
  _updateStation(dt) {
    const g = this.game, inp = g.input, st = this.station, s = st.ship;
    this.moveSpeed = 0;
    const moving = inp.axis || inp.down('KeyW') || inp.down('KeyS') || inp.down('KeyA') || inp.down('KeyD');
    if (s.sunk || (inp.hit('KeyE') && !this._justEntered && st.type !== 'capstan') || (inp.hit('KeyF') && st.type !== 'cannon') || (st.type === 'capstan' && moving)) { this.exitStation(); return; }
    this._justEntered = false;
    if (st.type === 'helm') {
      this.lpos.copy(s.ud.wheelPos);
      this.yaw = THREE.MathUtils.clamp(this.yaw, -2.6, 2.6);
      let steer = 0;
      if (inp.down('KeyA')) steer += 1; if (inp.down('KeyD')) steer -= 1;
      if (steer) s.steer(steer, dt); else if (g.settings.autoCenter) s.centerRudder(dt * 0.5);
      if (inp.down('KeyW')) s.setSail(s.sailTarget + dt * 0.6);
      if (inp.down('KeyS')) s.setSail(s.sailTarget - dt * 0.6);
      if (inp.down('KeyQ')) s.trim = Math.min(1, s.trim + dt * 0.8);
      if (inp.down('KeyR')) s.trim = Math.max(-1, s.trim - dt * 0.8);
      if (inp.hit('KeyX')) { s.toggleAnchor(); g.events.emit('anchor', s.anchored && !s.raisingAnchor); }
      if (inp.hit('KeyT')) { s.autoTrim = !s.autoTrim; g.ui.toast(s.autoTrim ? 'Auto-trim ON' : 'Auto-trim OFF'); }
      if (steer || inp.down('KeyW') || inp.down('KeyS')) g.events.emit('steering', { steer, sail: s.sailTarget });
    } else if (st.type === 'cannon') {
      const c = s.ud.cannons[st.index];
      this.lpos.set(c.x - c.side * 1.3, c.y, c.z);
      this.cannonYaw = THREE.MathUtils.clamp(this.cannonYaw - inp.mouse.dx * 0.0016, -0.7, 0.7);
      this.cannonPitch = THREE.MathUtils.clamp(this.cannonPitch - inp.mouse.dy * 0.0016, -0.18, 0.5);
      c.pivot.rotation.set(-this.cannonPitch, this.cannonYaw, 0);
      this.yaw = (c.side > 0 ? Math.PI / 2 : -Math.PI / 2) + this.cannonYaw;
      this.pitch = this.cannonPitch * 0.9 - 0.04;
      this.aiming = inp.mouse.right;
      if (s.cannonReload[st.index] > 0) { s.cannonReload[st.index] -= dt; if (s.cannonReload[st.index] <= 0) { s.cannonLoaded[st.index] = true; g.audio.play('reload', this.worldPos(_v3)); } }
      if (inp.mouse.leftPressed) {
        if (s.cannonLoaded[st.index]) { g.combat.fireCannon(s, st.index, this.launchSelf ? 'player' : 'ball'); s.cannonLoaded[st.index] = false; s.cannonReload[st.index] = 2.6 * (1 - s.upgrades.cannons * 0.1); if (this.launchSelf) { this.launchSelf = false; return; } }
        else g.audio.play('error');
      }
      if (inp.hit('KeyF') && s.cannonLoaded[st.index]) { this.launchSelf = !this.launchSelf; g.ui.toast(this.launchSelf ? 'You climb into the cannon! Fire to launch yourself.' : 'You climb back out.'); }
      g.combat.previewArc(s, st.index, this.aiming || g.settings.aimAssist);
    } else if (st.type === 'capstan') {
      if (inp.down('KeyE') || inp.down('Space') || inp.mouse.left) {
        if (s.anchored && !s.raisingAnchor) s.raisingAnchor = true;
        if (s.raisingAnchor) { s.anchorDepth -= dt * 0.35; s.capstanSpin += dt * 3; this.capT += dt; if (this.capT > 0.35) { this.capT = 0; g.audio.play('creak'); } }
      }
      if (!s.anchored) { g.events.emit('anchorUp', s); this.exitStation(); }
    }
  }

  // ---------------------------------------------------------------- items & combat
  _updateItems(dt) {
    const g = this.game, inp = g.input, vm = g.vm;
    if (this.mode === 'station' || this.mode === 'dead' || g.ui.menuOpen) { this.aiming = this.station?.type === 'cannon' && inp.mouse.right; return; }
    this.attackCD -= dt;
    if (this.carrying) {
      if (inp.mouse.leftPressed) this.throwCarried();
      return;
    }
    const it = this.item;
    this.blocking = it === 'sword' && inp.mouse.right;
    this.aiming = (it === 'pistol' || it === 'spyglass') && inp.mouse.right;
    if (it === 'spyglass' && inp.mouse.left) this.aiming = true;
    if (it === 'sword') {
      if (inp.mouse.left && !this.blocking) this.lungeCharge += dt;
      if (inp.mouse.leftReleased && !this.blocking) {
        if (this.lungeCharge > 0.55 && this.attackCD <= 0) { vm.play('lunge'); g.combat.playerMelee('lunge'); this.attackCD = 0.8; const f = this._fwd(); this.vel.x += f.x * 14; this.vel.z += f.z * 14; }
        else if (this.attackCD <= 0) {
          this.combo = (this.combo % 3) + 1;
          vm.play('swing' + this.combo);
          g.combat.playerMelee('swing' + this.combo);
          this.attackCD = this.combo === 3 ? 0.62 : 0.42;
          this.comboReset = g.time + 1.1;
        }
        this.lungeCharge = 0;
      }
      if (this.comboReset && g.time > this.comboReset) { this.combo = 0; this.comboReset = 0; }
    } else if (it === 'pistol') {
      if (inp.mouse.leftPressed && this.attackCD <= 0 && vm.action !== 'reload') {
        if (this.clip > 0) { this.clip--; vm.play('fire'); g.combat.playerShoot(); this.attackCD = 0.55; }
        else this._reload();
      }
      if (inp.hit('KeyR') && this.clip < 5) this._reload();
    } else if (it === 'shovel') {
      if (inp.mouse.left && this.attackCD <= 0) { vm.play('dig'); this.attackCD = 0.75; g.later(0.38, () => g.quests.dig(this)); }
    } else if (it === 'bucket') {
      if (inp.mouse.leftPressed && this.attackCD <= 0) {
        this.attackCD = 0.65;
        if (this.bucketFull) { vm.play('throw'); this.bucketFull = false; g.audio.play('bucket', this.worldPos(_v3)); const wp = this.worldPos(new THREE.Vector3()).add(this._fwd().multiplyScalar(1.2)); wp.y += 1.2; g.fx.smallSplash(wp); if (this._bucketShip) { this._bucketShip.bail(0.07 / this._bucketShip.C.hp); g.events.emit('bailed'); } }
        else {
          const s = this.ship;
          if (s && s.water > 0.005 && this.lpos.y < s.holdWaterLevel() + 0.3) { vm.play('scoop'); this.bucketFull = true; this._bucketShip = s; g.audio.play('bucket', this.worldPos(_v3)); }
          else if (this.mode === 'swim') { g.ui.toast('The whole sea won\'t fit in your bucket...'); }
          else g.ui.toast('Nothing to bail here.');
        }
      }
    } else if (it === 'planks') {
      const hole = this._lookHole();
      this.targetHole = hole;
      if (inp.mouse.left && hole) {
        if (this.stock.planks <= 0) { if (inp.mouse.leftPressed) g.ui.toast('Out of planks! Restock from a supply barrel.'); return; }
        if (vm.action !== 'hammer') vm.play('hammer');
        this.repairT += dt;
        if (this.repairT > 0.35) { this.repairT = 0; g.audio.play('hammer', this.worldPos(_v3)); }
        if (this.ship.repairHole(hole, dt / 1.3)) { this.stock.planks--; g.events.emit('repaired'); g.audio.play('wood', this.worldPos(_v3), 0.5); }
      }
    } else if (it === 'banana') {
      if (inp.mouse.leftPressed && this.attackCD <= 0) {
        if (this.stock.food <= 0) { g.ui.toast('No food left!'); return; }
        if (this.hp >= this.maxHp) { g.ui.toast('You\'re not hungry.'); return; }
        this.stock.food--; vm.play('eat'); this.attackCD = 1.1; g.audio.play('eat');
        g.later(0.6, () => { this.hp = Math.min(this.maxHp, this.hp + 50); g.events.emit('ate'); });
      }
    }
  }
  _reload() {
    if (this.stock.ammo <= 0) { this.game.ui.toast('Out of shot! Grab ammo from a supply barrel.'); return; }
    const n = Math.min(5 - this.clip, this.stock.ammo);
    if (n <= 0) return;
    this.game.vm.play('reload'); this.game.audio.play('reload', this.worldPos(_v3));
    this.game.later(1.1, () => { this.clip += n; this.stock.ammo -= n; });
  }
  _fwd() { const y = this.worldYaw(); return new THREE.Vector3(Math.sin(y), 0, Math.cos(y)); }
  _lookHole() {
    if (!this.ship) return null;
    const s = this.ship;
    const eye = _v.copy(this.lpos); eye.y += this.eyeH;
    const dir = _v2.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    let best = null, bd = 2.6;
    for (const h of s.holes) {
      const to = _v3.set(h.x - eye.x, h.y - eye.y, h.z - eye.z);
      const d = to.length();
      if (d > 2.6) continue;
      if (to.normalize().dot(dir) < 0.6) continue;
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  damage(amount, src = 'hit', fromPos = null) {
    if (this.mode === 'dead') return;
    const g = this.game;
    if (this.blocking && fromPos) {
      const wp = this.worldPos(_v3);
      const to = _v.copy(fromPos).sub(wp).setY(0).normalize();
      if (to.dot(this._fwd()) > 0.3) { amount *= 0.15; g.audio.play('clang', wp); g.fx.sparks(wp.clone().add(to).setY(wp.y + 1.3), 12); }
    }
    amount *= g.settings.difficulty === 'easy' ? 0.6 : g.settings.difficulty === 'hard' ? 1.3 : 1;
    this.hp -= amount;
    this.lastDamage = g.time;
    if (amount > 2) { g.audio.play('hurt'); g.ui.damageFlash(Math.min(1, amount / 40)); g.shake(Math.min(0.5, amount / 60)); }
    if (this.hp <= 0) this.die(src);
  }
  die(src) {
    const g = this.game;
    this.hp = 0;
    if (this.carrying) this.dropCarried(true);
    if (this.station) this.exitStation();
    this.mode = 'dead';
    this.respawnT = 6;
    g.events.emit('died', src);
    g.ui.showDeath(src);
  }

  // ---------------------------------------------------------------- carrying
  pickUp(loot) {
    if (this.carrying) return false;
    this.carrying = loot;
    this.game.lootMgr.attachToPlayer(loot);
    this.game.audio.play('pickup', this.worldPos(_v3));
    this.game.events.emit('pickup', loot);
    this.game.ui.toast('Carrying: ' + LOOT[loot.key].name + ' — E to drop, LMB to throw');
    return true;
  }
  dropCarried(silent = false, vel = null) {
    if (!this.carrying) return;
    const l = this.carrying;
    this.carrying = null;
    const wp = this.worldPos(new THREE.Vector3()).add(this._fwd().multiplyScalar(0.9));
    wp.y += 0.9;
    this.game.lootMgr.release(l, wp, vel || (this.ship ? null : new THREE.Vector3(this.vel.x, 1, this.vel.z)), this.ship);
    if (!silent) this.game.audio.play('pickup', wp);
  }
  throwCarried() {
    const f = this._fwd();
    const v = f.multiplyScalar(6).add(new THREE.Vector3(0, 4 + Math.sin(this.pitch) * 4, 0));
    this.dropCarried(false, v);
  }

  // ---------------------------------------------------------------- interaction
  _interact(dt) {
    const g = this.game, inp = g.input;
    this.prompt = null;
    if (this.mode === 'dead' || g.ui.menuOpen) return;
    if (this.mode === 'station') {
      const t = this.station.type;
      this.prompt = t === 'helm' ? null : t === 'cannon' ? null : '[Hold E] Raise anchor';
      return;
    }
    const cands = g.findInteractions(this);
    let best = null;
    for (const c of cands) if (!best || c.score > best.score) best = c;
    if (this.carrying) {
      // allow selling while carrying
      if (best && best.type === 'vendor') { this.prompt = best.label; if (inp.hit('KeyE')) best.act(); return; }
      this.prompt = '[E] Drop  ·  [LMB] Throw';
      if (inp.hit('KeyE') || inp.hit('KeyG')) this.dropCarried();
      return;
    }
    if (best) {
      this.prompt = best.label;
      if (best.hold) {
        if (inp.down('KeyE')) { best.progress = (best.progress || 0) + dt; best.act(dt); }
      } else if (inp.hit('KeyE')) { this._justEntered = true; best.act(); }
    } else if (this.mode === 'swim' && this.nearLadder) {
      this.prompt = '[E] Climb ladder';
      if (inp.hit('KeyE') || inp.down('KeyW')) this.climbLadder(this.nearLadder);
    }
    this.nearLadder = null;
  }
  climbLadder({ ship, L }) {
    this.ship = ship; this.mode = 'ladder';
    const lp = ship.toLocal(this.pos, new THREE.Vector3());
    this.ladder = { ship, L, t: 0, y0: Math.max(-1.2, lp.y) };
    this.yaw = L.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.vel.set(0, 0, 0);
    this.game.audio.play('stepwood', this.pos);
  }

  // ---------------------------------------------------------------- camera
  _updateCamera(dt) {
    const g = this.game;
    const cam = g.camera;
    const eye = this.mode === 'swim' ? 1.45 : this.eyeH;
    let base;
    if (this.ship && this.mode !== 'swim') {
      base = this.ship.toWorld(_v.set(this.lpos.x, this.lpos.y + eye, this.lpos.z), _v2);
    } else base = _v2.copy(this.pos).setY(this.pos.y + eye);
    if (this.mode === 'dead') base.y += 0.5;
    // head bob
    const bob = this.grounded && this.mode === 'foot' ? Math.sin(g.time * 10) * Math.min(1, this.moveSpeed / 6) * 0.03 : 0;
    base.y += bob;
    // orientation: yaw/pitch relative to ship frame if aboard
    _e.set(-this.pitch, this.yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    const camQ = new THREE.Quaternion();
    if (this.ship && this.mode !== 'swim') camQ.copy(this.ship.group.quaternion).multiply(_q);
    else camQ.copy(_q);
    // look rotation: camera looks down -Z by default, our forward is +Z, so rotate by PI
    camQ.multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI));
    if (this.drunk > 0) camQ.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(g.time * 0.9) * 0.05 * this.drunk, 0, Math.sin(g.time * 0.7) * 0.1 * this.drunk)));
    // shake
    if (g.shakeAmt > 0) { camQ.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * g.shakeAmt * 0.05, (Math.random() - 0.5) * g.shakeAmt * 0.05, 0))); }
    cam.quaternion.copy(camQ);
    if (this.tps || this.mode === 'dead') {
      const back = new THREE.Vector3(0, 0, 1).applyQuaternion(camQ);
      const dist = this.mode === 'dead' ? 4.5 : this.camDist;
      const target = base.clone().add(new THREE.Vector3(0, 0.15, 0));
      // shoulder offset
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camQ);
      target.addScaledVector(right, 0.45);
      let d = dist;
      // keep camera above terrain/water
      for (let s = 0.5; s <= dist; s += 0.5) {
        const p = target.clone().addScaledVector(back, s);
        if (p.y < g.world.terrainAt(p.x, p.z) + 0.3) { d = s - 0.5; break; }
      }
      cam.position.copy(target).addScaledVector(back, Math.max(0.6, d));
    } else cam.position.copy(base);
    // fov
    const tf = this.aiming ? (this.item === 'spyglass' && !this.station ? 14 : this.station?.type === 'cannon' ? 45 : 52) : g.settings.fov + (this.sprinting ? 6 : 0);
    cam.fov += (tf - cam.fov) * Math.min(1, dt * 10);
    cam.updateProjectionMatrix();
  }
}
