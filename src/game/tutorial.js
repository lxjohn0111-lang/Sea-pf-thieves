// Interactive opening tutorial with Old Barnacle.
import * as THREE from 'three';
import { propMesh } from '../world/props.js';
import { waterHeight } from '../gfx/waves.js';

const K = (k) => `<span class="key">${k}</span>`;
const B = (k) => `<span class="key">${k}</span>`;
// step texts for touch screens
const TOUCH = {
  'Ahoy, Sailor!': 'Swipe on the right side of the screen to look around.',
  'Find Your Legs': `Use the <b>stick</b> (touch the left side) to walk to the <b>old well</b>. Push it all the way to run. Follow the golden compass marker.`,
  'Hop to It': `Tap ${B('⤒ Jump')}.`,
  'Steel Yourself': `Tap the cutlass in the hotbar, then ${B('⚔ Attack')} to swing. Hold ${B('◎ Block')} to block.<br>Destroy the <b>3 training dummies</b>.`,
  'Powder & Shot': `Tap the flintlock in the hotbar. Hold ${B('◎ Aim')}, tap ${B('⚔ Shoot')}.<br>Shoot the <b>3 bottles</b> on the crates.`,
  'All Aboard!': `Walk down the <b>dock</b> and onto your sloop's deck.`,
  'Weigh Anchor': `Go to the <b>capstan</b> at the front of the ship and hold ${B('✋ Raise')}.`,
  'Take the Helm': `Walk to the <b>wheel</b> and tap ${B('✋')}.<br>Push the stick <b>up</b> to lower the sails, left/right to steer.`,
  'Make Way': `Sail to the <b>red buoy</b> (compass marker). ${B('⟲')} ${B('⟳')} trim the sails, ${B('A')} auto-trims, ${B('⚓')} drops anchor.`,
  'Fire in the Hole!': `Tap ${B('✋ Leave')}, walk to a <b>cannon</b>, tap ${B('✋')}.<br>Swipe to aim, ${B('⚔ Fire')}. Sink the <b>3 barrels</b>.`,
  'Springing a Leak': `Go down the hatch into the <b>hold</b>. Pick the planks in the hotbar and hold ${B('⚔ Repair')} while looking at the hole.`,
  'Bail Out': `Pick the bucket. Stand in the water and tap ${B('⚔ Bail')} to scoop, then tap again to throw it out.`,
  'X Marks the Spot': `Sail to <b>Gull's Rest</b>, drop anchor ${B('⚓')}, swim ashore, pick the shovel and dig ${B('⚔')} at the <b>X</b> (${B('🗺')} map).`,
  'Cash In': `Carry the chest back (${B('✋')} pick up), sail home to <b>Driftwood Landing</b> and sell it to the <b>Gilded Compact</b>.`,
};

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
    this.town = I.town;
    this.I = I;
    const T = I.town;
    const at = (f, r) => new THREE.Vector3(T.x + T.fx * f + T.rx * r, 0, T.z + T.fz * f + T.rz * r);
    // mentor
    const mp = at(4, -3); mp.y = 2.6;
    this.mentor = g.npcs.spawnVendor({ x: mp.x, y: mp.y, z: mp.z, rot: Math.atan2(T.fx, T.fz) + Math.PI, role: 'mentor', island: I });
    this.mentor.tutorial = true;
    this.steps = this._steps(at);
    this.next();
  }
  say(t, ms = 6500) { if (this.game.touch) t = t.replace(/Hold Shift if ye fancy runnin'\./, 'Push the stick all the way if ye fancy runnin\'.').replace(/Shift/g, 'the stick'); this.game.ui.say('Old Barnacle', t, ms); }
  target() { const s = this.steps?.[this.i]; return this.active && s && s.target ? s.target() : null; }
  next() {
    const g = this.game;
    if (this.cur && this.cur.exit) this.cur.exit();
    this.i++;
    this.acc = 0;
    if (this.i >= this.steps.length) return this.finish();
    const s = this.cur = this.steps[this.i];
    const html = g.touch && TOUCH[s.title] ? TOUCH[s.title] : s.html;
    g.ui.tutorial(`${s.title}  (${this.i + 1}/${this.steps.length})`, html);
    if (s.say) this.say(s.say);
    if (s.enter) s.enter();
    g.audio.play('click');
  }
  update(dt) {
    if (!this.active || !this.cur) return;
    this.acc += dt;
    if (this.cur.tick) this.cur.tick(dt);
    if (this.advanceAt !== undefined) { if (this.acc >= this.advanceAt) { this.advanceAt = undefined; this.next(); } return; }
    if (this.cur.check(dt)) { this.game.audio.play('quest', null, 0.5); this.advanceAt = this.acc + 0.6; }
  }
  skip() {
    const g = this.game;
    if (this.cur && this.cur.exit) this.cur.exit();
    this.finish(true);
  }
  finish(skipped = false) {
    const g = this.game;
    this.active = false;
    for (const o of this.objs) if (o.parent) o.parent.remove(o);
    g.ui.tutorial(null);
    g.save.tutorialDone = true;
    if (!skipped) {
      g.quests.addGold(500);
      g.ui.banner('Tutorial Complete!', 'The seas are yours, captain. +500 gold');
      this.say('Ye\'ve got salt in yer veins after all! Visit the trading companies here for proper voyages. Fair winds!', 8000);
      g.sdkHappy();
    }
    if (this.mentor) g.later(0.5, () => this.mentor.ch && this.mentor.ch.anim.play('wave'));
    g.saveGame();
  }
  _add(o) { this.game.scene.add(o); this.objs.push(o); return o; }

  _steps(at) {
    const g = this.game, P = g.player, I = this.I;
    const ship = () => g.playerShip;
    const groundY = (p) => g.world.groundAt(p.x, p.z, 50).h;
    let dummies = [], bottles = [], targets = [], buoy = null;
    const S = [];
    S.push({ title: 'Ahoy, Sailor!', html: `Move the mouse to look around.<br><i>Click the game window if your mouse isn't captured.</i>`, say: 'Ahoy there, ye barnacle-brained landlubber! Name\'s Old Barnacle. Let\'s see if ye can tell yer port from yer starboard. Have a look around!',
      enter: () => { this.look = 0; }, check: () => { this.look += Math.abs(g.input.mouse.dx) + Math.abs(g.input.mouse.dy); return this.look > 700 || this.acc > 14; } });
    const well = at(0, 6);
    S.push({ title: 'Find Your Legs', html: `Walk to the <b>old well</b> with ${K('W')}${K('A')}${K('S')}${K('D')}.<br>Hold ${K('Shift')} to sprint. Follow the golden marker on the compass.`, say: 'Now waddle over to the old well yonder. Hold Shift if ye fancy runnin\'.',
      target: () => ({ x: well.x, z: well.z }), check: () => P.worldPos(new THREE.Vector3()).distanceTo(well.clone().setY(P.worldPos(new THREE.Vector3()).y)) < 3.5 });
    S.push({ title: 'Hop to It', html: `Press ${K('Space')} to jump.`, say: 'Can ye jump? A pirate who can\'t jump is a pirate who drowns.',
      enter: () => { this.jumped = false; this._j = () => (this.jumped = true); g.events.on('jump', this._j); }, exit: () => g.events.off('jump', this._j), check: () => this.jumped });
    S.push({ title: 'Steel Yourself', html: `Press ${K('1')} for your cutlass.<br>${K('LMB')} to swing (3-hit combo), hold ${K('RMB')} to block, hold & release ${K('LMB')} to lunge.<br>Destroy the <b>3 training dummies</b>.`, say: 'Skeletons don\'t ask nicely. Grab yer cutlass and teach them dummies some manners!',
      enter: () => {
        dummies = [];
        for (let k = 0; k < 3; k++) { const p = at(-6 - k * 2.4, 10 + k * 1.5); p.y = groundY(p); const d = this._add(propMesh('dummy')); d.position.copy(p); d.rotation.y = Math.random(); d.userData.hp = 2; dummies.push(d); }
        this._m = ({ pos, fwd, range }) => {
          for (const d of dummies) {
            if (!d.parent) continue;
            const to = d.position.clone().setY(pos.y).sub(pos); const dist = to.length();
            if (dist < range + 0.5 && to.normalize().dot(fwd) > 0.2) {
              d.userData.hp--; g.audio.play('hit', d.position); g.fx.dust(d.position.clone().setY(d.position.y + 1.3), 12, [0.8, 0.7, 0.4]);
              d.rotation.z = 0.25;
              if (d.userData.hp <= 0) { g.fx.splinters(d.position.clone().setY(d.position.y + 1), 12); g.audio.play('wood', d.position); d.parent.remove(d); }
            }
          }
        };
        g.events.on('melee', this._m);
      }, exit: () => g.events.off('melee', this._m), target: () => dummies.find((d) => d.parent)?.position, check: () => dummies.every((d) => !d.parent) });
    S.push({ title: 'Powder & Shot', html: `Press ${K('2')} for your flintlock.<br>Hold ${K('RMB')} to aim, ${K('LMB')} to fire, ${K('R')} to reload.<br>Shoot the <b>3 bottles</b> on the crates.`, say: 'Now the flintlock! Five shots, then reload. Pop them bottles for old Barnacle.',
      enter: () => {
        bottles = [];
        const base = at(-12, -8); base.y = groundY(base);
        for (let k = 0; k < 3; k++) {
          const c = this._add(propMesh('crate')); c.position.copy(base).add(new THREE.Vector3(g.world.islands[0].town.rx * k * 1.6, 0, g.world.islands[0].town.rz * k * 1.6));
          const b = this._add(propMesh('bottle')); b.position.copy(c.position).setY(c.position.y + 0.7); b.scale.setScalar(1.6); bottles.push(b);
        }
        this._s = ({ origin, dir }) => {
          for (const b of bottles) {
            if (!b.parent) continue;
            const c = b.position.clone().setY(b.position.y + 0.25);
            const t = c.clone().sub(origin).dot(dir);
            if (t > 0 && origin.clone().addScaledVector(dir, t).distanceTo(c) < 0.35) { g.fx.sparks(c, 10); g.fx.smallSplash(c); g.audio.play('clang', c, 0.5); b.parent.remove(b); }
          }
        };
        g.events.on('shot', this._s);
      }, exit: () => g.events.off('shot', this._s), target: () => bottles.find((b) => b.parent)?.position, check: () => bottles.every((b) => !b.parent) });
    S.push({ title: 'All Aboard!', html: `Head down the <b>dock</b> and board your sloop.<br>Walk up onto the deck — or swim to the side and press ${K('E')} at the ladder.`, say: 'Enough playin\'! Yer sloop be waitin\' at the end o\' the dock. Off ye go!',
      target: () => ship().pos, check: () => P.ship === ship() });
    S.push({ title: 'Weigh Anchor', html: `Find the <b>capstan</b> at the front of the ship and hold ${K('E')} to raise the anchor.`, say: 'Ye can\'t sail with the anchor down, ye daft mackerel. To the capstan with ye!',
      target: () => ship().toWorld(ship().ud.capstanPos.clone()), check: () => !ship().anchored });
    S.push({ title: 'Take the Helm', html: `Walk up to the <b>wheel</b> on the raised quarterdeck and press ${K('E')}.<br>${K('W')}/${K('S')} raise & lower sails, ${K('A')}/${K('D')} steer.<br>Lower your sails to get moving!`, say: 'Now take the wheel and drop them sails. Watch the wind arrow — sails catch it best when it blows from behind!',
      target: () => ship().toWorld(ship().ud.wheelPos.clone()), check: () => P.station?.type === 'helm' && ship().sail > 0.5 && ship().speed > 2 });
    S.push({ title: 'Make Way', html: `Sail to the <b>red buoy</b> (follow the compass marker).<br>Tip: ${K('Q')}/${K('R')} trim the sails toward the wind, or ${K('T')} for auto-trim. ${K('X')} drops the anchor.`, say: 'Steer for the red buoy out yonder. Keep an eye on yer sail trim!',
      enter: () => {
        const I1 = g.world.islands[1];
        const s = ship().pos;
        const dir = new THREE.Vector3(I1.x - s.x, 0, I1.z - s.z).normalize();
        const p = s.clone().addScaledVector(dir, 230);
        for (let k = 0; k < 40 && g.world.depthAt(p.x, p.z) < 12; k++) p.addScaledVector(dir, -10);
        buoy = this._add(propMesh('buoy')); buoy.position.copy(p);
        this.buoyPos = p;
      }, target: () => this.buoyPos, check: () => { if (buoy) buoy.position.y = waterHeight(buoy.position.x, buoy.position.z) - 0.4; return ship().pos.distanceTo(this.buoyPos.clone().setY(0)) < 40; } });
    S.push({ title: 'Fire in the Hole!', html: `Leave the wheel (${K('E')}), walk to a <b>cannon</b> and press ${K('E')}.<br>Aim with the mouse, ${K('LMB')} to fire. Sink the <b>3 floating barrels</b>.<br>Tip: drop the anchor with ${K('X')} at the wheel first!`, say: 'Target practice! Them barrels be floatin\' off yer port side. Man a cannon and blast \'em to splinters!',
      enter: () => {
        targets = [];
        const s = ship();
        for (let k = 0; k < 3; k++) {
          const lp = new THREE.Vector3(55 + k * 8, 0, -8 + k * 9);
          const wp = s.toWorld(lp); wp.y = 0;
          const b = this._add(propMesh('barrel')); b.scale.setScalar(1.6); b.position.copy(wp); targets.push(b);
        }
      }, tick: () => {
        for (const b of targets) {
          if (!b.parent) continue;
          b.position.y = waterHeight(b.position.x, b.position.z) - 0.5;
          const c = b.position.clone().setY(b.position.y + 0.6);
          for (const ball of g.combat.balls) {
            const a = ball.prev || ball.p, ab = ball.p.clone().sub(a), t = Math.max(0, Math.min(1, c.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)));
            if (a.clone().addScaledVector(ab, t).distanceTo(c) < 3.2) { g.fx.explosion(c.clone().setY(c.y + 0.2), 0.6); g.audio.play('wood', b.position); b.parent.remove(b); break; }
          }
        }
      }, target: () => targets.find((b) => b.parent)?.position, check: () => targets.every((b) => !b.parent) });
    S.push({ title: 'Springing a Leak', html: `Something struck the hull! Head down the hatch into the <b>hold</b>.<br>Press ${K('5')} for planks and hold ${K('LMB')} while looking at the hole.`, say: 'Blast! We\'ve sprung a leak! Get below with some planks before the sea gets in!',
      enter: () => { const s = ship(); s.hit(new THREE.Vector3(s.S.B * 0.4, -0.6, s.S.z(0.5)), 1); g.audio.play('crash', s.pos); g.shake(0.5); s.water = Math.max(s.water, 0.05); }, target: () => { const s = ship(); const h = s.holes[0]; return h ? s.toWorld(new THREE.Vector3(h.x, h.y, h.z)) : null; }, check: () => ship().holes.length === 0 });
    S.push({ title: 'Bail Out', html: `Press ${K('4')} for the bucket. Stand in the water in the hold and ${K('LMB')} to scoop,<br>then ${K('LMB')} again to throw it overboard. Get the hold dry!`, say: 'Good patchin\'! Now bail that water out — a full hold means a ship on the seabed!',
      enter: () => { ship().water = Math.max(ship().water, 0.1); }, check: () => ship().water < 0.02 });
    let spot = null;
    S.push({ title: 'X Marks the Spot', html: `Sail to <b>Gull's Rest</b>. Drop anchor nearby (${K('X')} at the wheel), jump off and swim ashore.<br>Press ${K('3')} for your shovel and dig (${K('LMB')}) at the <b>X</b> (press ${K('M')} for the map).`, say: 'Now for the good part — treasure! There\'s a chest buried on Gull\'s Rest, the little isle nearby. Dig it up!',
      enter: () => {
        const I1 = g.world.islands[1];
        const p = g.world.randomLandPoint(I1, 4242, 1.2);
        spot = { x: p.x, z: p.z, loot: 'chest1', dug: false, onDug: () => (spot.dug = true) };
        g.digSpots.push(spot);
        const xm = this._add(new THREE.Group());
        for (const r of [0.7, -0.7]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a1010, roughness: 0.9 })); bar.rotation.y = r; xm.add(bar); }
        xm.position.set(p.x, p.h + 0.04, p.z);
        this.xMark = xm;
        this.spotPos = new THREE.Vector3(p.x, p.h, p.z);
      }, exit: () => { if (this.xMark.parent) this.xMark.parent.remove(this.xMark); }, target: () => this.spotPos, check: () => spot.dug });
    S.push({ title: 'Cash In', html: `Carry the chest (${K('E')} to pick up) back to your ship, sail home to <b>Driftwood Landing</b>,<br>and sell it to the <b>Gilded Compact</b> (gold stall) for gold & reputation.`, say: 'Haul that chest back to yer ship and bring it home. The Gilded Compact pays handsomely for treasure!',
      enter: () => { this._sold = false; this._sh = () => (this._sold = true); g.events.on('sold', this._sh); }, exit: () => g.events.off('sold', this._sh),
      target: () => { const T = this.I.town; return P.carrying || g.lootMgr.items.some((it) => it.ship === ship()) ? new THREE.Vector3(T.x, 0, T.z) : g.lootMgr.items.find((it) => it.key === 'chest1')?.mesh.position; }, check: () => this._sold });
    return S;
  }
}
