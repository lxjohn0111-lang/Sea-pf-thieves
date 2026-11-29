// NPCs: vendors, skeleton enemies (several kinds), pirate boarders, hired crew.
import * as THREE from '../../lib/three.module.min.js';
import { charFactory, createCharacter } from '../char/rig.js';
import { Animator } from '../char/anim.js';
import { attachAccessories } from '../char/accessories.js';
import { SKINS, SKELETONS, NPCS, skinById } from '../char/skins.js';
import { makeItem, attachToHand } from './items.js';
import { waterHeight } from '../gfx/waves.js';
import { M, propMesh } from '../world/props.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const SKEL_KINDS = {
  grunt: { hp: 100, speed: 3.3, dmg: 18, spec: 0, scale: 1 },
  lanky: { hp: 90, speed: 3.9, dmg: 16, spec: 1, scale: 1 },
  armored: { hp: 230, speed: 2.5, dmg: 26, spec: 2, scale: 1.05, armor: true },
  powder: { hp: 60, speed: 4.4, dmg: 55, spec: 0, scale: 1, powder: true },
  gunner: { hp: 90, speed: 3.0, dmg: 14, spec: 1, scale: 1, gun: true },
  captain: { hp: 520, speed: 3.1, dmg: 30, spec: 2, scale: 1.22, captain: true },
  king: { hp: 2200, speed: 3.4, dmg: 40, spec: 2, scale: 1.55, captain: true, king: true },
};

export class NPCManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pending = 0;
  }
  async _make(spec, lod = 1) {
    const data = await charFactory().get(spec, lod, 2);
    const ch = createCharacter(data);
    attachAccessories(ch, spec);
    ch.anim = new Animator(ch);
    return ch;
  }
  prewarm() {
    for (const kind of ['grunt', 'lanky', 'armored', 'powder', 'captain']) {
      const K = SKEL_KINDS[kind];
      const spec = Object.assign({}, SKELETONS[K.spec]);
      spec.id = spec.id + (K.powder ? '_p' : K.captain ? '_c' : '');
      if (K.powder || K.captain) spec.eyeGlow = '#ff6a2a';
      if (K.captain) spec.extras = { hat: 'tricorn', hatCol: '#1a1410', feather: null };
      charFactory().get(spec, 1, 0);
    }
  }
  // ---------------------------------------------------------------- spawning
  spawnVendor(spot) {
    const opts = NPCS[spot.role] || ['castaway'];
    const skinId = opts[(spot.island ? spot.island.id : 0) % opts.length];
    const spec = skinById(skinId);
    const n = { type: 'vendor', role: spot.role, pos: new THREE.Vector3(spot.x, spot.y, spot.z), yaw: spot.rot, hp: 999, alive: true, ready: false, island: spot.island };
    this.list.push(n);
    this._make(spec, this.game.settings.quality === 'low' ? 2 : 1).then((ch) => {
      n.ch = ch; n.ready = true; this.game.scene.add(ch.root);
      ch.anim.play(Math.random() < 0.5 ? 'crossed' : 'lean');
      this._place(n);
    });
    return n;
  }
  spawnSkeleton(kind, pos, opts = {}) {
    const K = SKEL_KINDS[kind];
    const spec = Object.assign({}, SKELETONS[K.spec]);
    spec.id = spec.id + (K.powder ? '_p' : K.captain ? '_c' : '');
    if (K.powder || K.captain) spec.eyeGlow = K.king ? '#ffd040' : '#ff6a2a';
    if (K.captain) spec.extras = { hat: 'tricorn', hatCol: K.king ? '#3a2a10' : '#1a1410', feather: K.king ? '#ffd040' : null };
    const n = {
      type: 'skeleton', kind, K, pos: pos.clone(), yaw: Math.random() * 6.28, hp: K.hp * (opts.hpScale || 1), maxHp: K.hp * (opts.hpScale || 1), alive: true, ready: false,
      state: 'rise', t: 0, atkCD: 1 + Math.random(), vel: new THREE.Vector3(), quest: opts.quest || null, wave: opts.wave, drop: opts.drop || null, island: opts.island || null,
      ship: opts.ship || null, lpos: opts.lpos ? opts.lpos.clone() : null,
    };
    this.list.push(n);
    this._make(spec, K.king ? 0 : 1).then((ch) => {
      if (!n.alive) return;
      n.ch = ch; n.ready = true;
      ch.root.scale.setScalar(K.scale);
      const sword = makeItem(K.gun ? 'pistol' : 'sword'); attachToHand(ch, sword, 'R');
      if (K.armor) this._armor(ch);
      if (K.powder) { const keg = propMesh('barrel'); keg.scale.setScalar(0.55); keg.position.set(0, -0.05, -0.2); keg.rotation.x = 0.3; ch.bones.chest.add(keg); n.keg = keg; }
      if (K.captain) { const L = new THREE.PointLight(K.king ? 0xffd040 : 0xff6030, 1.5, 6); L.position.y = 0.15; ch.bones.head.add(L); }
      this.game.scene.add(ch.root);
      ch.anim.play('ready');
      this._place(n);
    });
    return n;
  }
  _armor(ch) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.45, metalness: 0.9 });
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
    helm.position.set(0, 0.11, 0.02); ch.bones.head.add(helm);
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.5), mat);
    plate.scale.set(1, 1.1, 0.85); plate.position.set(0, -0.02, 0.02); ch.bones.chest.add(plate);
  }
  spawnPirate(pos, opts = {}) {
    const skin = SKINS[Math.floor(Math.random() * (SKINS.length - 1))];
    const n = { type: 'pirate', kind: 'pirate', K: { hp: 120, speed: 3.6, dmg: 20, scale: 1 }, pos: pos.clone(), yaw: 0, hp: 120, maxHp: 120, alive: true, ready: false, state: 'idle', t: 0, atkCD: 1.5, vel: new THREE.Vector3(), ship: opts.ship || null, lpos: opts.lpos ? opts.lpos.clone() : null, static: !!opts.static, hostile: opts.hostile !== false, station: opts.station };
    this.list.push(n);
    this._make(skin, opts.lod ?? 1).then((ch) => {
      if (!n.alive) return;
      n.ch = ch; n.ready = true;
      const sword = makeItem('sword'); attachToHand(ch, sword, 'R');
      this.game.scene.add(ch.root);
      ch.anim.play(n.static ? (opts.anim || 'cannon') : 'ready');
      this._place(n);
    });
    return n;
  }
  spawnCrew(ship, skinId) {
    const spec = skinById(skinId);
    const S = ship.S;
    const n = { type: 'crew', pos: new THREE.Vector3(), yaw: 0, hp: 200, maxHp: 200, alive: true, ready: false, state: 'idle', t: 0, ship, lpos: new THREE.Vector3((Math.random() - 0.5) * 1.5, S.deckY(0.55), S.z(0.55) + (Math.random() - 0.5) * 2), task: null, skinId };
    this.list.push(n);
    this._make(spec).then((ch) => {
      n.ch = ch; n.ready = true; this.game.scene.add(ch.root);
      n.hammer = makeItem('hammer'); attachToHand(ch, n.hammer, 'R'); n.hammer.visible = false;
      n.bucket = makeItem('bucket'); attachToHand(ch, n.bucket, 'R', 'handle'); n.bucket.visible = false;
      this._place(n);
    });
    return n;
  }
  remove(n) {
    n.alive = false;
    if (n.ch) this.game.scene.remove(n.ch.root);
    const i = this.list.indexOf(n); if (i >= 0) this.list.splice(i, 1);
  }
  clearHostiles(filter = () => true) { for (const n of [...this.list]) if ((n.type === 'skeleton' || (n.type === 'pirate' && n.hostile)) && filter(n)) this.remove(n); }
  hostiles() { return this.list.filter((n) => n.alive && (n.type === 'skeleton' || (n.type === 'pirate' && n.hostile))); }

  // ---------------------------------------------------------------- placement
  _world(n, out) { return n.ship && n.lpos ? n.ship.toWorld(n.lpos, out) : out.copy(n.pos); }
  _place(n) {
    if (!n.ch) return;
    const r = n.ch.root;
    if (n.ship && n.lpos) {
      r.position.copy(n.ship.toWorld(n.lpos, _v));
      r.quaternion.copy(n.ship.group.quaternion);
      r.rotateY(n.yaw);
    } else {
      r.position.copy(n.pos);
      r.rotation.set(0, n.yaw, 0);
      if (n.state === 'rise') r.position.y -= Math.max(0, 1 - n.t / 1.2) * 1.8;
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game, P = g.player;
    const pw = P.worldPos(_v3);
    const cam = g.camera.position;
    for (const n of [...this.list]) {
      if (!n.alive) continue;
      const wp = this._world(n, _v2);
      const dCam = wp.distanceTo(cam);
      if (n.ch) n.ch.root.visible = dCam < 160;
      if (n.type === 'vendor') this._vendor(n, dt, pw);
      else if (n.type === 'skeleton' || n.type === 'pirate') this._hostile(n, dt, pw);
      else if (n.type === 'crew') this._crew(n, dt);
      if (n.ch && dCam < 90) n.ch.anim.update(dt);
      this._place(n);
    }
  }
  _vendor(n, dt, pw) {
    if (!n.ch) return;
    const d = n.pos.distanceTo(pw);
    const a = n.ch.anim;
    if (d < 8) {
      const ang = Math.atan2(pw.x - n.pos.x, pw.z - n.pos.z) - n.yaw;
      const w = Math.atan2(Math.sin(ang), Math.cos(ang));
      a.look.yaw += (THREE.MathUtils.clamp(w, -1.2, 1.2) - a.look.yaw) * Math.min(1, dt * 4);
      a.look.pitch += (-0.05 - a.look.pitch) * dt * 4;
      if (!n.greeted && d < 4.5) { n.greeted = true; a.play('wave'); this.game.later(1.7, () => n.ch && a.play('crossed')); }
    } else { a.look.yaw *= 1 - dt * 2; n.greeted = d < 12 ? n.greeted : false; }
  }
  _hostile(n, dt, pw) {
    const g = this.game, P = g.player;
    n.t += dt;
    if (!n.ready) return;
    const a = n.ch.anim;
    if (n.state === 'rise') { if (n.t > 1.2) { n.state = 'chase'; g.audio.play('rattle', n.pos); } else { if (Math.random() < 0.3) g.fx.dust(n.pos, 2); return; } }
    if (n.static) { // decorative crew on enemy ships
      a.setLoco(0, false);
      if (n.ship && n.ship.sinkingStarted) { this.remove(n); }
      return;
    }
    if (n.state === 'stagger') { n.stg -= dt; if (n.stg <= 0) n.state = 'chase'; a.setLoco(0, false); return; }
    // where am I & where's the player
    const me = this._world(n, _v);
    const toP = _v2.copy(pw).sub(me); const dy = toP.y; toP.y = 0;
    const dist = toP.length();
    const playerReachable = P.mode !== 'dead' && Math.abs(dy) < 3.5 && ((n.ship && P.ship === n.ship) || (!n.ship && !P.ship && P.mode !== 'swim') || (!n.ship && P.mode === 'swim' && dist < 6));
    const K = n.K;
    let moveDir = null, speed = 0;
    // face target
    if (dist > 0.1) {
      const targetYaw = n.ship ? Math.atan2(toP.x, toP.z) - n.ship.heading : Math.atan2(toP.x, toP.z);
      let dyaw = targetYaw - n.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      n.yaw += dyaw * Math.min(1, dt * 6);
    }
    n.atkCD -= dt;
    if (n.state === 'windup') {
      n.wt -= dt;
      if (n.wt <= 0) {
        n.state = 'chase';
        const fwd = new THREE.Vector3(Math.sin(n.yaw + (n.ship ? n.ship.heading : 0)), 0, Math.cos(n.yaw + (n.ship ? n.ship.heading : 0)));
        if (dist < 2.5 && toP.normalize().dot(fwd) > 0.3) { P.damage(K.dmg * g.diffMul(), n.type, me); g.audio.play('hit', pw); }
        else g.audio.play('swing', me);
      }
      a.setLoco(0, false);
      return;
    }
    if (n.fuse !== undefined) {
      n.fuse -= dt; g.fx.sparks(me.clone().setY(me.y + 1.5), 2);
      if (n.fuse <= 0) { const p = me.clone(); this.remove(n); g.combat.explosion(p.setY(p.y + 0.8), 5, K.dmg, null); return; }
    }
    if (playerReachable) {
      if (K.gun) {
        if (dist > 12) { moveDir = toP.normalize(); speed = K.speed; }
        else if (dist < 6) { moveDir = toP.normalize().negate(); speed = K.speed * 0.7; }
        if (n.atkCD <= 0 && dist < 26) { n.atkCD = 2.6 + Math.random() * 1.5; a.play('fire', { restart: true }); const from = me.clone(); from.y += 1.4; const tgt = pw.clone(); tgt.y += 1.2; g.combat.enemyShot(from, tgt, K.dmg * g.diffMul(), g.settings.difficulty === 'easy' ? 0.45 : 0.65); }
      } else if (K.powder) {
        if (dist > 1.8 && n.fuse === undefined) { moveDir = toP.normalize(); speed = K.speed; }
        if (dist < 2.6 && n.fuse === undefined) { n.fuse = 0.9; g.audio.play('reload', me); }
      } else if (dist > 1.7) { moveDir = toP.normalize(); speed = K.speed * (dist > 10 ? 1.15 : 1); }
      else if (n.atkCD <= 0) {
        n.state = 'windup'; n.wt = 0.5; n.atkCD = 1.3 + Math.random() * 0.8;
        a.play(n.type === 'skeleton' && Math.random() < 0.5 ? 'skelAttack' : ['swing1', 'swing2', 'swing3'][Math.floor(Math.random() * 3)], { restart: true });
        if (n.type === 'skeleton' && Math.random() < 0.3) g.audio.play('rattle', me);
      }
    } else {
      // wander near home
      if (!n.wander || n.t > n.wanderT) { n.wanderT = n.t + 3 + Math.random() * 4; const a2 = Math.random() * 6.28; n.wander = new THREE.Vector3(Math.cos(a2), 0, Math.sin(a2)); }
      if (Math.random() < 0.5) { moveDir = n.wander; speed = 1.2; }
    }
    // separation
    if (moveDir) for (const o of this.list) { if (o === n || !o.alive || o.type === 'vendor') continue; const op = this._world(o, _v3.set(0, 0, 0)); const d = op.distanceTo(me); if (d < 0.9 && d > 0.01) moveDir.add(me.clone().sub(op).setY(0).normalize().multiplyScalar(0.6)).normalize(); }
    // move
    if (moveDir && speed > 0) {
      if (n.ship) {
        const ly = -n.ship.heading;
        const lx = moveDir.x * Math.cos(ly) + moveDir.z * Math.sin(ly), lz = -moveDir.x * Math.sin(ly) + moveDir.z * Math.cos(ly);
        n.lpos.x += lx * speed * dt; n.lpos.z += lz * speed * dt;
        n.ship.collideLocal(n.lpos, 0.3, 1.7);
        const fl = n.ship.floorAt(n.lpos.x, n.lpos.z, n.lpos.y + 0.6);
        if (fl > -Infinity) n.lpos.y = fl;
      } else {
        n.pos.x += moveDir.x * speed * dt; n.pos.z += moveDir.z * speed * dt;
        this.game.world.collide(n.pos, 0.32, 1.7);
        const gr = this.game.world.groundAt(n.pos.x, n.pos.z, n.pos.y + 0.6);
        const wh = waterHeight(n.pos.x, n.pos.z);
        if (gr.h < wh - 1.2) { n.pos.x -= moveDir.x * speed * dt; n.pos.z -= moveDir.z * speed * dt; } // don't walk into deep water
        else n.pos.y = Math.max(gr.h, Math.min(n.pos.y, gr.h + 0.5));
        if (n.pos.y < gr.h) n.pos.y = gr.h;
      }
      a.setLoco(speed, true);
    } else a.setLoco(0, false);
    if (n.ship && n.ship.sunk) this.remove(n);
  }
  _crew(n, dt) {
    const g = this.game, s = n.ship;
    if (!n.ready || !s || s.sunk) return;
    const a = n.ch.anim;
    n.t += dt;
    // pick task
    const crewIdx = this.list.filter((o) => o.type === 'crew').indexOf(n);
    const enemyNear = g.aiShips.some((e) => !e.ship.sinkingStarted && !e.F.passive && e.ship.pos.distanceTo(s.pos) < 170) && s.supplies.cannonballs > 0;
    if (n.task && n.task.type !== 'gun' && crewIdx >= 1 && enemyNear && s.water < 0.5 && s.holes.length < 4) n.task.done = true;
    if (!n.task || n.task.done) {
      const gunner = crewIdx >= 1 && enemyNear && s.water < 0.5 && s.holes.length < 4;
      const hole = gunner ? null : s.holes.find((h) => !this.list.some((o) => o !== n && o.task && o.task.hole === h));
      if (hole) n.task = { type: 'repair', hole, pos: new THREE.Vector3(hole.x - Math.sign(hole.x) * 0.7, g.playerShip.S.holdY(), hole.z) };
      else if (s.water > 0.03 && !gunner) n.task = { type: 'bail', pos: new THREE.Vector3(0.4, s.S.holdY(), s.S.hatch.z - 1) };
      else if (g.aiShips.some((e) => !e.ship.sinkingStarted && e.ship.pos.distanceTo(s.pos) < 170) && s.supplies.cannonballs > 0) {
        const idx = this.list.filter((o) => o.type === 'crew').indexOf(n) % s.ud.cannons.length;
        n.task = { type: 'gun', idx, pos: null };
      } else n.task = { type: 'idle', pos: new THREE.Vector3((Math.random() - 0.5) * 1.6, s.S.deckY(0.6), s.S.z(0.45 + Math.random() * 0.3)), until: n.t + 6 };
    }
    const T = n.task;
    n.hammer.visible = T.type === 'repair'; n.bucket.visible = T.type === 'bail';
    if (T.type === 'gun') {
      // pick cannon on the side facing the nearest enemy
      const enemy = g.aiShips.filter((e) => !e.ship.sinkingStarted).sort((x, y) => x.ship.pos.distanceTo(s.pos) - y.ship.pos.distanceTo(s.pos))[0];
      if (!enemy || enemy.ship.pos.distanceTo(s.pos) > 180) { T.done = true; return; }
      const lp = s.toLocal(enemy.ship.pos, _v);
      const side = lp.x > 0 ? 1 : -1;
      const cans = s.ud.cannons.map((c, i) => ({ c, i })).filter((o) => o.c.side === side);
      const pick = cans[T.idx % cans.length];
      if (!pick) { T.done = true; return; }
      if (g.player.station?.type === 'cannon' && g.player.station.index === pick.i) { T.done = true; return; }
      T.pos = new THREE.Vector3(pick.c.x - side * 1.25, pick.c.y, pick.c.z);
      if (this._walkTo(n, T.pos, dt, 3)) {
        a.play('cannon');
        n.yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        n.gunT = (n.gunT || 0) + dt;
        // aim: AI ballistic solution with some spread
        if (s.cannonLoaded[pick.i] && n.gunT > 1.2 && Math.abs(lp.z) < Math.abs(lp.x) * 1.4) {
          n.gunT = 0;
          const wp = s.toWorld(new THREE.Vector3(pick.c.x, pick.c.y + 0.7, pick.c.z));
          const tgt = enemy.ship.pos.clone().add(enemy.ship.forward(_v2).multiplyScalar(enemy.ship.speed * (wp.distanceTo(enemy.ship.pos) / 64)));
          const dist = Math.hypot(tgt.x - wp.x, tgt.z - wp.z);
          const pitch = THREE.MathUtils.clamp(this.game.combat.constructor.ballisticPitch(dist, 0.5 - wp.y) + (Math.random() - 0.5) * 0.03, -0.1, 0.45);
          const yaw = Math.atan2(tgt.x - wp.x, tgt.z - wp.z) + (Math.random() - 0.5) * 0.04;
          const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
          if (g.combat.fireCannon(s, pick.i, 'ball', dir)) { s.cannonLoaded[pick.i] = false; s.cannonReload[pick.i] = 3.2; }
        }
        if (!s.cannonLoaded[pick.i]) { s.cannonReload[pick.i] -= dt; if (s.cannonReload[pick.i] <= 0) s.cannonLoaded[pick.i] = true; }
      }
      return;
    }
    a.stop('cannon');
    if (T.type === 'repair') {
      if (!s.holes.includes(T.hole)) { T.done = true; a.stop('hammer'); return; }
      if (this._walkTo(n, T.pos, dt, 3.2)) {
        a.play('hammer', { loop: true });
        n.yaw = T.hole.x > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (Math.random() < dt * 3) g.audio.play('hammer', this._world(n, _v), 0.6);
        if (s.repairHole(T.hole, dt / 2.8)) { T.done = true; a.stop('hammer'); }
      }
    } else if (T.type === 'bail') {
      if (s.water < 0.01) { T.done = true; return; }
      if (this._walkTo(n, T.pos, dt, 3)) {
        n.bailT = (n.bailT || 0) + dt;
        if (n.bailT > 1.4) { n.bailT = 0; a.play('bucket', { restart: true }); s.bail(0.035 / s.C.hp); g.audio.play('bucket', this._world(n, _v), 0.6); }
      }
    } else if (T.type === 'idle') {
      this._walkTo(n, T.pos, dt, 1.6);
      if (n.t > T.until) T.done = true;
    }
  }
  _walkTo(n, target, dt, speed) {
    const lp = n.lpos;
    const dx = target.x - lp.x, dz = target.z - lp.z;
    const d = Math.hypot(dx, dz);
    // vertical: use hatch ramp when changing decks
    const S = n.ship.S;
    const needDown = target.y < S.deckY(0.5) - 0.8 && lp.y > S.deckY(0.5) - 0.8;
    const needUp = target.y > S.deckY(0.5) - 0.8 && lp.y < S.deckY(0.5) - 0.8;
    let tx = target.x, tz = target.z;
    if ((needDown || needUp) && Math.hypot(lp.x, lp.z - S.hatch.z) > 0.4) { tx = 0; tz = needDown ? S.hatch.z + S.hatch.hz - 0.2 : S.hatch.z - S.hatch.hz + 0.2; }
    else if (needDown || needUp) { lp.y = needDown ? S.holdY() : S.deckY(S.u(lp.z)); lp.z += needDown ? -2.5 : 2.5; }
    const ddx = tx - lp.x, ddz = tz - lp.z, dd = Math.hypot(ddx, ddz);
    if (d < 0.25 && !needDown && !needUp) { n.ch.anim.setLoco(0, false); return true; }
    const st = Math.min(dd, speed * dt);
    lp.x += ddx / (dd || 1) * st; lp.z += ddz / (dd || 1) * st;
    n.yaw = Math.atan2(ddx, ddz);
    const fl = n.ship.floorAt(lp.x, lp.z, lp.y + 0.6);
    if (fl > -Infinity) lp.y = fl;
    n.ch.anim.setLoco(speed, true);
    return false;
  }

  // ---------------------------------------------------------------- damage
  _damage(n, dmg, from) {
    const g = this.game;
    if (!n.alive || n.type === 'vendor' || n.type === 'crew' || (n.type === 'pirate' && !n.hostile && !n.static)) return false;
    if (n.state === 'rise') return false;
    n.hp -= dmg;
    const wp = this._world(n, _v).clone(); wp.y += 1.2;
    if (n.type === 'skeleton') { g.audio.play('bonehit', wp); g.fx.bones(wp, 6); } else { g.audio.play('hit', wp); }
    if (n.ch) { n.ch.anim.play('hit', { restart: true }); }
    if (dmg > 30 && !n.K.captain) { n.state = 'stagger'; n.stg = 0.35; }
    if (n.hp <= 0) this._kill(n);
    g.ui.hitMarker(n.hp <= 0);
    return true;
  }
  _kill(n) {
    const g = this.game;
    const wp = this._world(n, _v).clone();
    n.alive = false;
    if (n.type === 'skeleton') { g.fx.bones(wp.clone().setY(wp.y + 1), 30); g.fx.dust(wp, 10); g.audio.play('rattle', wp); }
    if (n.K.powder) { this.remove(n); g.combat.explosion(wp.setY(wp.y + 0.8), 4.5, 30, null); g.events.emit('npcKilled', n); return; }
    // collapse anim then remove
    if (n.ch) {
      n.ch.anim.play('death');
      g.later(n.type === 'skeleton' ? 0.6 : 2.5, () => this.remove(n));
    } else this.remove(n);
    // drops
    if (n.drop) g.lootMgr.spawn(n.drop, wp.clone().setY(wp.y + 1), { vel: new THREE.Vector3(0, 3, 0), quest: n.quest });
    else if (Math.random() < 0.18) { const r = Math.random(); if (r < 0.5) { g.player.stock.ammo += 3; g.ui.toast('+3 Shot'); } else { g.player.stock.food += 1; g.ui.toast('+1 Banana'); } }
    g.stats.kills = (g.stats.kills || 0) + 1;
    g.events.emit('npcKilled', n);
  }
  meleeHit(origin, fwd, range, cosArc, dmg) {
    let n0 = 0;
    for (const n of this.hostiles()) {
      const p = this._world(n, _v); p.y += 1;
      const to = _v2.copy(p).sub(origin);
      const d = to.length();
      if (d > range) continue;
      to.y = 0; to.normalize();
      if (to.dot(fwd) < cosArc) continue;
      if (this._damage(n, dmg, origin)) n0++;
      if (n.ready && n.alive && !n.K.captain) { const push = fwd.clone().multiplyScalar(0.6); if (n.ship && n.lpos) { n.lpos.x += push.x; n.lpos.z += push.z; } else n.pos.add(push); }
    }
    if (n0) this.game.audio.play(n0 ? 'clang' : 'swing', origin, 0.4);
    return n0;
  }
  rayHit(origin, dir, maxD, dmg) {
    let best = null, bt = maxD;
    for (const n of this.hostiles()) {
      if (!n.ready) continue;
      const base = this._world(n, _v);
      const s = n.K.scale || 1;
      // capsule axis from feet+0.3 to head
      const a = base.clone().setY(base.y + 0.3 * s), b = base.clone().setY(base.y + 1.75 * s);
      const t = closestOnRay(origin, dir, a, b);
      if (t.t < 0 || t.t > bt) continue;
      if (t.dist < 0.42 * s) { bt = t.t; best = { n, point: origin.clone().addScaledVector(dir, t.t), head: t.seg > 0.82 }; }
    }
    if (best) {
      this._damage(best.n, dmg * (best.head ? 1.7 : 1), origin);
      return best;
    }
    return null;
  }
  hitSphere(p, r, dmg) {
    for (const n of this.hostiles()) { const wp = this._world(n, _v); wp.y += 1; if (wp.distanceTo(p) < r + 0.4) { this._damage(n, dmg, p); return true; } }
    return false;
  }
  damageArea(p, r, dmg) {
    for (const n of this.hostiles()) { const wp = this._world(n, _v); wp.y += 1; const d = wp.distanceTo(p); if (d < r) this._damage(n, dmg * (1 - d / r), p); }
  }
}

function closestOnRay(o, d, a, b) {
  // closest points between ray (o + t d) and segment (a..b)
  const ab = b.clone().sub(a), ao = o.clone().sub(a);
  const d1 = d, d2 = ab;
  const a11 = d1.dot(d1), a12 = -d1.dot(d2), a22 = d2.dot(d2);
  const b1 = -d1.dot(ao), b2 = d2.dot(ao);
  const det = a11 * a22 - a12 * a12;
  let t = 0, s = 0;
  if (Math.abs(det) > 1e-6) { t = (b1 * a22 - a12 * b2) / det; s = (a11 * b2 - a12 * b1) / det; }
  s = Math.max(0, Math.min(1, s));
  t = Math.max(0, d1.dot(a.clone().addScaledVector(ab, s).sub(o)));
  const p1 = o.clone().addScaledVector(d, t), p2 = a.clone().addScaledVector(ab, s);
  return { t, seg: s, dist: p1.distanceTo(p2) };
}
