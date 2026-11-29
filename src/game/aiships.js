// Enemy ship captains: patrol, hunt, broadside, board, flee, sink -> loot.
import * as THREE from '../../lib/three.module.min.js';
import { Ship } from '../ship/ship.js';
import { Combat } from './combat.js';
import { TEX } from '../gfx/textures.js';
import { waterHeight } from '../gfx/waves.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();

export const FACTIONS_AI = {
  corsair: { name: 'Corsair Raiders', sail: 'red', hull: 'red', flag: 'flagRed', crew: 'pirate', loot: ['chest1', 'chest2', 'tea', 'rum', 'goblet'], gold: 400, rep: 'gilded' },
  bone: { name: 'Bone Fleet', sail: 'ghost', hull: 'ghost', flag: 'flag', crew: 'skeleton', loot: ['skull1', 'skull2', 'chest2', 'gem'], gold: 600, rep: 'bones' },
  merchant: { name: 'Smuggler Sloop', sail: 'plain', hull: 'white', flag: 'flagTrade', crew: 'pirate', loot: ['silk', 'spice', 'tea', 'rum', 'powder'], gold: 250, rep: 'traders', passive: true },
};

export class AIShip {
  constructor(game, cls, fac, x, z, heading, level = 1) {
    this.game = game;
    this.F = FACTIONS_AI[fac];
    this.fac = fac;
    this.level = level;
    this.ship = new Ship(game, cls, { x, z, heading, anchored: false, sail: this.F.sail, hull: this.F.hull, flagTex: TEX[this.F.flag] });
    this.ship.sail = this.ship.sailTarget = 0.9;
    this.ship.ai = this;
    this.ship.upgrades.hull = Math.min(3, Math.floor(level / 2));
    this.ship.maxHp = this.ship.hp = 100 * this.ship.C.hp * (0.8 + level * 0.15);
    this.state = this.F.passive ? 'patrol' : 'hunt';
    this.t = 0;
    this.fireCD = 3;
    this.waypoint = new THREE.Vector3(x + (Math.random() - 0.5) * 1200, 0, z + (Math.random() - 0.5) * 1200);
    this.boarded = false;
    this.crew = [];
    this.repairCD = 6;
    this.ship.onSinking = () => this._onSinking();
    this.ship.onSunk = () => { this.dead = true; };
    // decorative crew at stations
    const S = this.ship.S;
    const n = Math.min(4, 1 + this.ship.ud.cannons.length / 2);
    const spots = [this.ship.ud.wheelPos.clone()];
    for (const c of this.ship.ud.cannons.slice(0, n)) spots.push(new THREE.Vector3(c.x - c.side * 1.25, c.y, c.z));
    for (const sp of spots) {
      if (this.F.crew === 'skeleton') this.crew.push(game.npcs.spawnSkeleton('grunt', new THREE.Vector3(), { ship: this.ship, lpos: sp }));
      else this.crew.push(game.npcs.spawnPirate(new THREE.Vector3(), { ship: this.ship, lpos: sp, static: true, lod: 2 }));
    }
    for (const c of this.crew) { c.static = true; c.state = 'idle'; }
  }
  get pos() { return this.ship.pos; }
  _onSinking() {
    const g = this.game;
    for (const c of this.crew) if (c.alive) g.npcs.remove(c);
    // loot bursts to the surface
    const n = 2 + Math.floor(this.level / 2) + (this.ship.cls === 'galleon' ? 3 : this.ship.cls === 'brig' ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const key = this.F.loot[Math.floor(Math.random() * this.F.loot.length)];
      const p = this.ship.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, -2, (Math.random() - 0.5) * 10));
      g.later(1.5 + i * 0.6, () => g.lootMgr.spawn(key, p, { vel: new THREE.Vector3(0, 4, 0) }));
    }
    g.fx.explosion(this.ship.pos.clone().setY(1), 1.5);
    g.audio.play('crash', this.ship.pos);
    g.onShipSunk(this);
  }
  update(dt) {
    const g = this.game, s = this.ship;
    if (s.sinkingStarted || s.sunk) return;
    this.t += dt;
    const ps = g.playerShip;
    const target = ps && !ps.sinkingStarted ? ps : null;
    const me = s.pos;
    const toT = target ? _v.copy(target.pos).sub(me) : null;
    const dist = toT ? toT.length() : 1e9;
    // aggression
    if (this.F.passive) { if (s.hp < s.maxHp * 0.98 && dist < 300) this.state = 'flee'; }
    else if (s.hp < s.maxHp * 0.25 && this.state !== 'flee' && Math.random() < 0.3 * dt) this.state = 'flee';
    if (!this.F.passive && this.state === 'patrol' && dist < 420) this.state = 'hunt';
    let desired = s.heading;
    let sail = 0.9;
    if (this.state === 'patrol' || !target) {
      const tw = _v2.copy(this.waypoint).sub(me);
      if (tw.length() < 60) this.waypoint.set(me.x + (Math.random() - 0.5) * 1400, 0, me.z + (Math.random() - 0.5) * 1400).clampScalar(-2800, 2800);
      desired = Math.atan2(tw.x, tw.z);
      sail = 0.7;
    } else if (this.state === 'hunt') {
      // approach then circle into a broadside at ~65 m
      const ang = Math.atan2(toT.x, toT.z);
      if (dist > 140) desired = ang;
      else {
        const side = this.sideSign ?? (this.sideSign = Math.random() < 0.5 ? 1 : -1);
        const r = 62;
        // tangent course + radial correction
        desired = ang + side * (Math.PI / 2 - THREE.MathUtils.clamp((dist - r) / 60, -0.6, 0.6));
        sail = dist < 45 ? 0.45 : 0.75;
      }
      // boarding attempt when close & slow
      if (dist < 22 && !this.boarded && target.speed < 3 && this.F.crew && this.level >= 2 && Math.random() < dt * 0.25) this._board(target);
      this._shoot(dt, target, dist);
    } else if (this.state === 'flee') {
      desired = Math.atan2(-toT.x, -toT.z);
      sail = 1;
      if (dist > 700) { this.state = 'patrol'; }
    }
    // avoid land: probe ahead
    for (const look of [40, 80]) {
      const fx = me.x + Math.sin(s.heading) * look, fz = me.z + Math.cos(s.heading) * look;
      if (g.world.terrainAt(fx, fz) > -s.C.D * 1.5) { desired = s.heading + 1.2; sail = Math.min(sail, 0.5); break; }
    }
    let dh = desired - s.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    s.rudder = THREE.MathUtils.clamp(-dh * 2.2, -1, 1);
    s.setSail(sail);
    s.autoTrim = true;
    s.anchored = false;
    // crew repairs
    this.repairCD -= dt;
    if (this.repairCD < 0 && s.holes.length) { this.repairCD = 9 - Math.min(5, this.level); s.repairHole(s.holes[0], 1); }
    if (s.water > 0) s.bail(dt * 0.004 * (1 + this.level * 0.3));
  }
  _shoot(dt, target, dist) {
    const g = this.game, s = this.ship;
    this.fireCD -= dt;
    if (this.fireCD > 0 || dist > 190 || dist < 12) return;
    // which side faces target?
    const lp = s.toLocal(target.pos, _v2);
    const side = lp.x > 0 ? 1 : -1;
    const along = Math.abs(lp.z) / Math.max(1, Math.abs(lp.x));
    if (along > 0.8) return; // not broadside
    const cans = s.ud.cannons.map((c, i) => ({ c, i })).filter((o) => o.c.side === side);
    const diff = g.settings.difficulty;
    const acc = (diff === 'easy' ? 0.08 : diff === 'hard' ? 0.032 : 0.055) * (1.4 - Math.min(1, this.level / 8) * 0.5);
    cans.forEach((o, k) => {
      if (k > 0 && Math.random() < 0.3) return;
      g.later(k * 0.38 + Math.random() * 0.2, () => {
        if (s.sinkingStarted) return;
        const mp = new THREE.Vector3(), md = new THREE.Vector3();
        s.cannonMuzzle(o.i, mp, md);
        const tof = mp.distanceTo(target.pos) / 64;
        const tp = target.pos.clone().add(target.forward(new THREE.Vector3()).multiplyScalar(target.speed * tof * (0.6 + Math.random() * 0.6)));
        tp.y = 0.8 + Math.random() * 1.6;
        const d = Math.hypot(tp.x - mp.x, tp.z - mp.z);
        const pitch = Combat.ballisticPitch(d, tp.y - mp.y) + (Math.random() - 0.5) * acc * 2;
        const yaw = Math.atan2(tp.x - mp.x, tp.z - mp.z) + (Math.random() - 0.5) * acc * 2;
        const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
        g.combat.fireCannon(s, o.i, 'ball', dir);
      });
    });
    this.fireCD = (diff === 'easy' ? 13 : diff === 'hard' ? 7 : 10) - Math.min(3, this.level * 0.3) + Math.random() * 3;
  }
  _board(target) {
    const g = this.game;
    this.boarded = true;
    const n = 1 + Math.min(3, Math.floor(this.level / 2));
    const S = target.S;
    g.ui.banner('Boarders!', 'Enemy pirates are swinging aboard!');
    g.audio.play('hornet', target.pos);
    for (let i = 0; i < n; i++) {
      const lpos = new THREE.Vector3((Math.random() - 0.5) * 2, S.deckY(0.55), S.z(0.4 + Math.random() * 0.35));
      g.later(i * 0.7, () => {
        if (this.F.crew === 'skeleton') g.npcs.spawnSkeleton(Math.random() < 0.3 ? 'armored' : 'grunt', new THREE.Vector3(), { ship: target, lpos });
        else { const p = g.npcs.spawnPirate(new THREE.Vector3(), { ship: target, lpos }); p.state = 'chase'; }
        g.fx.splash(target.toWorld(lpos.clone()), 0.4);
      });
    }
  }
  dispose() { this.ship.dispose(); for (const c of this.crew) if (c.alive) this.game.npcs.remove(c); }
}
