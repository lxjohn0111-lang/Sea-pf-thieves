// Interactive opening tutorial: one short goal at a time, a golden arrow on the target,
// and highlighted buttons/slots for what to press.
import * as THREE from '../../lib/three.module.min.js';
import { propMesh } from '../world/props.js';
import { waterHeight } from '../gfx/waves.js';

export class Tutorial {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.i = -1;
    this.objs = [];
    this.acc = 0;
  }
  start() {
    const g = this.game;
    this.active = true;
    const I = g.world.islands[0];
    this.I = I;
    const T = I.town;
    const at = (f, r) => new THREE.Vector3(T.x + T.fx * f + T.rx * r, 0, T.z + T.fz * f + T.rz * r);
    const mp = at(4, -3); mp.y = 2.6;
    this.mentor = g.npcs.spawnVendor({ x: mp.x, y: mp.y, z: mp.z, rot: Math.atan2(T.fx, T.fz) + Math.PI, role: 'mentor', island: I });
    this.mentor.tutorial = true;
    this.steps = this._steps(at);
    this.next();
  }
  say() {}
  target() { const s = this.steps?.[this.i]; return this.active && s && s.target ? s.target() : null; }
  next() {
    const g = this.game;
    if (this.cur && this.cur.exit) this.cur.exit();
    this.i++;
    this.acc = 0;
    this._lastProg = null;
    if (this.i >= this.steps.length) return this.finish();
    const s = this.cur = this.steps[this.i];
    if (s.enter) s.enter();
    this._show();
    g.audio.play('click');
  }
  _show() {
    const s = this.cur, g = this.game;
    const prog = s.prog ? ' · ' + s.prog() : '';
    const chips = g.touch ? s.t : (s.d || []).map((c) => (c === 'Mouse' && g.input.lockFailed ? 'Drag mouse' : c));
    g.ui.tutorial(`${this.i + 1}/${this.steps.length}`, s.goal + prog, chips, s.hl || {});
  }
  update(dt) {
    if (!this.active || !this.cur) return;
    this.acc += dt;
    if (this.cur.tick) this.cur.tick(dt);
    if (this.cur.prog) { const p = this.cur.prog(); if (p !== this._lastProg) { this._lastProg = p; this._show(); } }
    if (this.advanceAt !== undefined) { if (this.acc >= this.advanceAt) { this.advanceAt = undefined; this.next(); } return; }
    if (this.cur.check(dt)) { this.game.audio.play('quest', null, 0.5); this.game.ui.tutorialDone(); this.advanceAt = this.acc + 0.7; }
  }
  skip() {
    if (this.cur && this.cur.exit) this.cur.exit();
    this.finish(true);
  }
  finish(skipped = false) {
    const g = this.game;
    this.active = false;
    if (this.cur && this.cur.exit && !skipped) this.cur.exit();
    for (const o of this.objs) if (o.parent) o.parent.remove(o);
    g.ui.tutorial(null);
    g.save.tutorialDone = true;
    if (!skipped) {
      g.quests.addGold(500);
      g.ui.banner('Tutorial complete!', '+500 gold');
      g.sdkHappy();
    }
    if (this.mentor) g.later(0.5, () => this.mentor.ch && this.mentor.ch.anim.play('wave'));
    g.saveGame();
  }
  _add(o) { this.game.scene.add(o); this.objs.push(o); return o; }

  _steps(at) {
    const g = this.game, P = g.player;
    const ship = () => g.playerShip;
    const groundY = (p) => g.world.groundAt(p.x, p.z, 50).h;
    let dummies = [], bottles = [], targets = [];
    const left = (arr) => arr.filter((o) => o.parent).length;
    const S = [];
    // d = desktop key chips, t = touch chips, hl = what to highlight on screen
    S.push({ goal: 'Look around', d: ['Mouse'], t: ['Swipe right side'],
      enter: () => { this.look = 0; }, check: () => { this.look += Math.abs(g.input.mouse.dx) + Math.abs(g.input.mouse.dy); return this.look > 400 || this.acc > 12; } });
    const well = at(0, 6);
    S.push({ goal: 'Walk to the arrow', d: ['W A S D', 'Shift run'], t: ['Stick (left side)'],
      target: () => well, check: () => { const p = P.worldPos(new THREE.Vector3()); return Math.hypot(p.x - well.x, p.z - well.z) < 3.5; } });
    S.push({ goal: 'Jump', d: ['Space'], t: ['⤒'], hl: { btn: ['jump'] },
      enter: () => { this.jumped = false; this._j = () => (this.jumped = true); g.events.on('jump', this._j); }, exit: () => g.events.off('jump', this._j), check: () => this.jumped });
    S.push({ goal: 'Hit the dummies', d: ['1', 'Click'], t: ['🗡️', '⚔'], hl: { slot: 'sword', btn: ['atk'] }, prog: () => `${3 - left(dummies)}/3`,
      enter: () => {
        dummies = [];
        for (let k = 0; k < 3; k++) { const p = at(-6 - k * 2.4, 10 + k * 1.5); p.y = groundY(p); const d = this._add(propMesh('dummy')); d.position.copy(p); d.rotation.y = Math.random(); d.userData.hp = 2; dummies.push(d); }
        this._m = ({ pos, fwd, range }) => {
          for (const d of dummies) {
            if (!d.parent) continue;
            const to = d.position.clone().setY(pos.y).sub(pos); const dist = to.length();
            if (dist < range + 0.6 && to.normalize().dot(fwd) > 0.1) {
              d.userData.hp--; g.audio.play('hit', d.position); g.fx.dust(d.position.clone().setY(d.position.y + 1.3), 12, [0.8, 0.7, 0.4]);
              d.rotation.z = 0.25;
              if (d.userData.hp <= 0) { g.fx.splinters(d.position.clone().setY(d.position.y + 1), 12); g.audio.play('wood', d.position); d.parent.remove(d); }
            }
          }
        };
        g.events.on('melee', this._m);
      }, exit: () => g.events.off('melee', this._m), target: () => { const d = dummies.find((x) => x.parent); return d ? d.position.clone().setY(d.position.y + 2.2) : null; }, check: () => !left(dummies) });
    S.push({ goal: 'Shoot the bottles', d: ['2', 'Right-click aim', 'Click'], t: ['🔫', '◎', '⚔'], hl: { slot: 'pistol', btn: ['aim', 'atk'] }, prog: () => `${3 - left(bottles)}/3`,
      enter: () => {
        bottles = [];
        const base = at(-12, -8); base.y = groundY(base);
        const T = this.I.town;
        for (let k = 0; k < 3; k++) {
          const c = this._add(propMesh('crate')); c.position.copy(base).add(new THREE.Vector3(T.rx * k * 1.6, 0, T.rz * k * 1.6));
          const b = this._add(propMesh('bottle')); b.position.copy(c.position).setY(c.position.y + 0.7); b.scale.setScalar(1.8); bottles.push(b);
        }
        this._s = ({ origin, dir }) => {
          for (const b of bottles) {
            if (!b.parent) continue;
            const c = b.position.clone().setY(b.position.y + 0.25);
            const t = c.clone().sub(origin).dot(dir);
            if (t > 0 && origin.clone().addScaledVector(dir, t).distanceTo(c) < 0.45) { g.fx.sparks(c, 10); g.fx.smallSplash(c); g.audio.play('clang', c, 0.5); b.parent.remove(b); }
          }
        };
        g.events.on('shot', this._s);
      }, exit: () => g.events.off('shot', this._s), target: () => { const b = bottles.find((x) => x.parent); return b ? b.position.clone().setY(b.position.y + 0.9) : null; }, check: () => !left(bottles) });
    S.push({ goal: 'Board your ship', d: ['Walk aboard'], t: ['Walk aboard'],
      target: () => ship().toWorld(new THREE.Vector3(0, ship().S.deckY(0.6) + 1.5, ship().S.z(0.6))), check: () => P.ship === ship() });
    S.push({ goal: 'Raise the anchor', d: ['Hold E'], t: ['Hold ✋'], hl: { btn: ['use'] },
      target: () => ship().toWorld(ship().ud.capstanPos.clone().add(new THREE.Vector3(0, 1.6, 0))), check: () => !ship().anchored });
    S.push({ goal: 'Take the wheel', d: ['E'], t: ['✋'], hl: { btn: ['use'] },
      target: () => ship().toWorld(ship().ud.wheelPos.clone().add(new THREE.Vector3(0, 2.2, 0.8))), check: () => P.station?.type === 'helm' });
    S.push({ goal: 'Lower the sails', d: ['W'], t: ['Stick ↑'],
      check: () => P.station?.type === 'helm' && ship().sail > 0.5 });
    S.push({ goal: 'Sail to the buoy', d: ['A D steer'], t: ['Stick ← →'],
      enter: () => {
        const I1 = g.world.islands[1];
        const s = ship().pos;
        const dir = new THREE.Vector3(I1.x - s.x, 0, I1.z - s.z).normalize();
        const p = s.clone().addScaledVector(dir, 230);
        for (let k = 0; k < 40 && g.world.depthAt(p.x, p.z) < 12; k++) p.addScaledVector(dir, -10);
        this.buoy = this._add(propMesh('buoy')); this.buoy.position.copy(p);
        this.buoyPos = p;
      }, tick: () => { this.buoy.position.y = waterHeight(this.buoy.position.x, this.buoy.position.z) - 0.4; },
      target: () => this.buoyPos.clone().setY(4), check: () => ship().pos.distanceTo(this.buoyPos.clone().setY(0)) < 40 });
    S.push({ goal: 'Blast the barrels', d: ['E leave wheel', 'E at cannon', 'Click'], t: ['✋', '⚔ Fire'], hl: { btn: ['use', 'atk'] }, prog: () => `${3 - left(targets)}/3`,
      enter: () => {
        targets = [];
        const s = ship();
        for (let k = 0; k < 3; k++) {
          const wp = s.toWorld(new THREE.Vector3(50 + k * 8, 0, -8 + k * 9)); wp.y = 0;
          const b = this._add(propMesh('barrel')); b.scale.setScalar(1.8); b.position.copy(wp); targets.push(b);
        }
      }, tick: () => {
        for (const b of targets) {
          if (!b.parent) continue;
          b.position.y = waterHeight(b.position.x, b.position.z) - 0.5;
          const c = b.position.clone().setY(b.position.y + 0.6);
          for (const ball of g.combat.balls) {
            const a = ball.prev || ball.p, ab = ball.p.clone().sub(a), t = Math.max(0, Math.min(1, c.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)));
            if (a.clone().addScaledVector(ab, t).distanceTo(c) < 3.4) { g.fx.explosion(c.clone().setY(c.y + 0.2), 0.6); g.audio.play('wood', b.position); b.parent.remove(b); break; }
          }
        }
      }, target: () => {
        // first point at a cannon, then at the barrels
        if (P.station?.type !== 'cannon') { const s = ship(); const c = s.ud.cannons.find((x) => x.side > 0) || s.ud.cannons[0]; return s.toWorld(new THREE.Vector3(c.x, c.y + 1.6, c.z)); }
        const b = targets.find((x) => x.parent); return b ? b.position.clone().setY(2.5) : null;
      }, check: () => !left(targets) });
    S.push({ goal: 'Patch the hole', d: ['5', 'Hold click'], t: ['🪵', 'Hold ⚔'], hl: { slot: 'planks', btn: ['atk'] },
      enter: () => { const s = ship(); s.hit(new THREE.Vector3(s.S.B * 0.4, -0.6, s.S.z(0.5)), 1); g.audio.play('crash', s.pos); g.shake(0.5); s.water = Math.max(s.water, 0.05); },
      target: () => { const s = ship(); const h = s.holes[0]; return h ? s.toWorld(new THREE.Vector3(h.x, h.y + 0.5, h.z)) : null; }, check: () => ship().holes.length === 0 });
    S.push({ goal: 'Bail the water', d: ['4', 'Click scoop', 'Click throw'], t: ['🪣', '⚔', '⚔'], hl: { slot: 'bucket', btn: ['atk'] }, prog: () => `${Math.round(ship().water * 100)}%`,
      enter: () => { ship().water = Math.max(ship().water, 0.1); },
      target: () => (P.bucketFull ? null : ship().toWorld(new THREE.Vector3(0, ship().S.holdY() + 1.2, ship().S.hatch.z - 1))), check: () => ship().water < 0.02 });
    let spot = null;
    S.push({ goal: 'Dig up the treasure', d: ['3', 'Click at the X'], t: ['⛏️', '⚔'], hl: { slot: 'shovel', btn: ['atk'] },
      enter: () => {
        const I1 = g.world.islands[1];
        const p = g.world.randomLandPoint(I1, 4242, 1.2);
        spot = { x: p.x, z: p.z, loot: 'chest1', dug: false, onDug: () => (spot.dug = true) };
        g.digSpots.push(spot);
        const xm = this._add(new THREE.Group());
        for (const r of [0.7, -0.7]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a1010, roughness: 0.9 })); bar.rotation.y = r; xm.add(bar); }
        xm.position.set(p.x, p.h + 0.04, p.z);
        this.xMark = xm;
        this.spotPos = new THREE.Vector3(p.x, p.h + 1.2, p.z);
      }, exit: () => { if (this.xMark.parent) this.xMark.parent.remove(this.xMark); }, target: () => this.spotPos, check: () => spot.dug });
    S.push({ goal: 'Sell the chest', d: ['E carry', 'E at gold stall'], t: ['✋ carry', '✋ sell'], hl: { btn: ['use'] },
      enter: () => { this._sold = false; this._sh = () => (this._sold = true); g.events.on('sold', this._sh); }, exit: () => g.events.off('sold', this._sh),
      target: () => {
        const chest = g.lootMgr.items.find((it) => it.key === 'chest1');
        if (chest && !P.carrying && chest.state !== 'ship') return chest.mesh.position.clone().setY(chest.mesh.position.y + 1.2);
        const v = g.world.interactables.find((w) => w.type === 'vendor' && w.role === 'gilded' && w.island === this.I);
        return v ? new THREE.Vector3(v.x, v.y + 1.5, v.z) : null;
      }, check: () => this._sold });
    return S;
  }
}
