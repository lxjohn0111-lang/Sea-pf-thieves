// Factions, reputation, voyages (treasure maps, riddles, bounties, deliveries),
// world events (fort raids), commendations and the legendary voyage.
import * as THREE from '../../lib/three.module.min.js';
import { LOOT } from './items.js';
import { islandHeight } from '../world/terrain.js';

export const FACTIONS = {
  gilded: { name: 'Gilded Compact', short: 'Treasure', color: '#e8c060', icon: '⚜', desc: 'Map-hunters and riddle-solvers. They buy chests and trinkets.' },
  bones: { name: 'Bonewardens', short: 'Bounties', color: '#7fe0b0', icon: '☠', desc: 'Hunters of the restless dead. They buy skulls of cursed captains.' },
  traders: { name: 'Tidewright Traders', short: 'Cargo', color: '#7ab8f0', icon: '⚓', desc: 'Merchant guild running cargo between outposts.' },
};
export const MAX_LEVEL = 50;
export const LEGEND_REQ = 20;
export function xpFor(level) { return 300 + level * 75; }
export function levelInfo(xp) {
  let lvl = 1, rem = xp;
  while (lvl < MAX_LEVEL && rem >= xpFor(lvl)) { rem -= xpFor(lvl); lvl++; }
  return { level: lvl, cur: rem, need: xpFor(lvl) };
}
const DIRS = [['north', 0, -1], ['north-east', 0.707, -0.707], ['east', 1, 0], ['south-east', 0.707, 0.707], ['south', 0, 1], ['south-west', -0.707, 0.707], ['west', -1, 0], ['north-west', -0.707, -0.707]];

export const COMMENDATIONS = [
  { id: 'dig5', name: 'Shovel Novice', desc: 'Dig up 5 treasures', stat: 'dug', n: 5, gold: 300 },
  { id: 'dig25', name: 'Gold Digger', desc: 'Dig up 25 treasures', stat: 'dug', n: 25, gold: 1500 },
  { id: 'dig75', name: 'Earth Mover', desc: 'Dig up 75 treasures', stat: 'dug', n: 75, gold: 5000 },
  { id: 'kill25', name: 'Bone Breaker', desc: 'Defeat 25 foes', stat: 'kills', n: 25, gold: 400 },
  { id: 'kill150', name: 'Grave Robber', desc: 'Defeat 150 foes', stat: 'kills', n: 150, gold: 2500 },
  { id: 'kill500', name: 'Reaper of the Tides', desc: 'Defeat 500 foes', stat: 'kills', n: 500, gold: 8000 },
  { id: 'sink3', name: 'First Blood at Sea', desc: 'Sink 3 ships', stat: 'sunk', n: 3, gold: 800 },
  { id: 'sink20', name: 'Scourge of the Sea', desc: 'Sink 20 ships', stat: 'sunk', n: 20, gold: 4000 },
  { id: 'sink60', name: 'Admiral of Ruin', desc: 'Sink 60 ships', stat: 'sunk', n: 60, gold: 12000 },
  { id: 'deliver10', name: 'Reliable Hauler', desc: 'Deliver 10 cargo crates', stat: 'delivered', n: 10, gold: 600 },
  { id: 'deliver50', name: 'Merchant Prince', desc: 'Deliver 50 cargo crates', stat: 'delivered', n: 50, gold: 4000 },
  { id: 'discover10', name: 'Explorer', desc: 'Discover 10 islands', stat: 'discovered', n: 10, gold: 500 },
  { id: 'discoverAll', name: 'Cartographer', desc: 'Discover every island', stat: 'discovered', n: 33, gold: 6000 },
  { id: 'forts1', name: 'Fort Breaker', desc: 'Conquer a skeleton fortress', stat: 'forts', n: 1, gold: 1500 },
  { id: 'forts5', name: 'Siegemaster', desc: 'Conquer 5 fortresses', stat: 'forts', n: 5, gold: 6000 },
  { id: 'voyages10', name: 'Seasoned Sailor', desc: 'Complete 10 voyages', stat: 'voyages', n: 10, gold: 1000 },
  { id: 'voyages50', name: 'Voyager', desc: 'Complete 50 voyages', stat: 'voyages', n: 50, gold: 7000 },
  { id: 'gold50k', name: 'Moneybags', desc: 'Earn 50,000 gold in total', stat: 'goldEarned', n: 50000, gold: 5000 },
  { id: 'grog', name: 'Three Sheets', desc: 'Drink 10 tankards of grog', stat: 'grog', n: 10, gold: 200 },
  { id: 'cannonball', name: 'Human Cannonball', desc: 'Fire yourself from a cannon', stat: 'launched', n: 1, gold: 250 },
  { id: 'legend', name: 'Legend of the Tides', desc: 'Defeat the Drowned King', stat: 'legend', n: 1, gold: 20000 },
];

export class QuestManager {
  constructor(game) {
    this.game = game;
    this.active = null; // current voyage
    this.offers = new Map(); // key outpostId+faction -> voyages
    this.event = null; // fort raid world event
    this.eventTimer = 420;
    this.markers = [];
  }
  get save() { return this.game.save; }
  level(f) { return levelInfo(this.save.rep[f] || 0).level; }
  grade(f) { const l = this.level(f); return l < 5 ? 1 : l < 12 ? 2 : l < 22 ? 3 : l < 35 ? 4 : 5; }
  legendReady() { return ['gilded', 'bones', 'traders'].every((f) => this.level(f) >= LEGEND_REQ); }

  addRep(f, amount) {
    if (!f) return;
    const before = this.level(f);
    this.save.rep[f] = (this.save.rep[f] || 0) + Math.round(amount);
    const after = this.level(f);
    if (after > before) {
      this.game.ui.banner(`${FACTIONS[f].name} Rank ${after}!`, after % 5 === 0 ? 'New outfits and voyages unlocked!' : 'Your reputation grows.');
      this.game.audio.play('levelup');
      this.game.sdkHappy();
      if (this.legendReady() && !this.save.legendOffered) { this.save.legendOffered = true; setTimeout(() => this.game.ui.banner('A Legendary Voyage Awaits', 'Speak to the Gilded Compact at any outpost.'), 4000); }
    }
  }
  addGold(n) { this.save.gold += n; this.game.stats.goldEarned = (this.game.stats.goldEarned || 0) + Math.max(0, n); this.checkCommendations(); }
  checkCommendations() {
    const st = this.game.stats;
    st.discovered = this.save.discovered.length;
    for (const c of COMMENDATIONS) {
      if (this.save.commendations.includes(c.id)) continue;
      if ((st[c.stat] || 0) >= c.n) {
        this.save.commendations.push(c.id);
        this.save.gold += c.gold;
        this.game.ui.banner('Commendation: ' + c.name, `${c.desc} — +${c.gold} gold`);
        this.game.audio.play('quest');
      }
    }
  }

  // ---------------------------------------------------------------- voyage generation
  offersFor(outpost, f) {
    const key = outpost.id + ':' + f;
    if (!this.offers.has(key)) this.offers.set(key, [0, 1, 2].map((i) => this._gen(outpost, f, i)));
    return this.offers.get(key);
  }
  refreshOffers() { this.offers.clear(); }
  _pickIslands(from, n, filter, minD = 250, maxD = 1700) {
    const W = this.game.world;
    const c = W.islands.filter((I) => !I.legendary && I.type !== 'outpost' && filter(I)).map((I) => ({ I, d: Math.hypot(I.x - from.x, I.z - from.z) })).filter((o) => o.d > minD && o.d < maxD);
    c.sort(() => Math.random() - 0.5);
    return c.slice(0, n).map((o) => o.I);
  }
  _gen(outpost, f, i) {
    const gr = Math.max(1, Math.min(5, this.grade(f) + (i === 2 ? 1 : 0) - (i === 0 ? 1 : 0)));
    const W = this.game.world;
    const seed = Math.floor(Math.random() * 1e9);
    if (f === 'gilded') {
      const riddle = gr >= 2 && i === 1;
      const n = Math.min(3, 1 + Math.floor((gr + i) / 2));
      const isl = this._pickIslands(outpost, n, (I) => I.type !== 'fort');
      const steps = isl.map((I, k) => {
        let spot = W.randomLandPoint(I, seed + k * 101, 1.6);
        let text = `Dig up the treasure marked on the map at ${I.name}.`;
        if (riddle && I.landmarks.length) {
          const L = I.landmarks[(seed + k) % I.landmarks.length];
          for (let tries = 0; tries < 16; tries++) {
            const D = DIRS[(seed + k + tries) % 8], paces = 5 + ((seed >> (k + tries)) % 9);
            const x = L.x + D[1] * paces, z = L.z + D[2] * paces;
            const h = islandHeight(I, x, z);
            if (h > 1.0) { spot = { x, z, h }; text = `On ${I.name}, find the ${L.name}. From there, walk ${paces} paces ${D[0]} and dig.`; break; }
          }
        }
        const tier = Math.min(4, Math.max(0, gr - 1 + (Math.random() < 0.3 ? 1 : 0) - (Math.random() < 0.3 ? 1 : 0)));
        return { kind: 'dig', island: I.id, x: spot.x, z: spot.z, loot: 'chest' + tier, text, riddle, done: false };
      });
      return { faction: f, grade: gr, title: riddle ? 'Riddle of the Lost Hoard' : ['Small Treasure Map', 'Treasure Hunt', 'Grand Treasure Hunt'][i] + ` (${steps.length} isles)`, steps, desc: riddle ? 'Follow the riddle to a buried hoard.' : 'Follow maps to buried chests.', price: gr * 40 };
    }
    if (f === 'bones') {
      const n = Math.min(3, 1 + Math.floor((gr + i - 1) / 2));
      const isl = this._pickIslands(outpost, n, (I) => I.type !== 'sandbar' && I.type !== 'fort');
      const steps = isl.map((I) => ({ kind: 'bounty', island: I.id, grade: gr, loot: 'skull' + Math.min(3, Math.max(0, gr - 1 + (Math.random() < 0.25 ? 1 : 0))), text: `Defeat the skeleton captain haunting ${I.name}.`, done: false, spawned: false }));
      return { faction: f, grade: gr, title: ['Bounty: Restless Bones', 'Bounty Hunt', 'Wanted: Cursed Captains'][i] + ` (${steps.length})`, steps, desc: 'Hunt cursed captains and bring their skulls back.', price: gr * 40 };
    }
    // traders: delivery to another outpost
    const others = W.outposts.filter((o) => o !== outpost);
    const dest = others[Math.floor(Math.random() * others.length)];
    const n = Math.min(5, 1 + gr + (i === 2 ? 1 : 0));
    const kinds = ['tea', 'silk', 'spice', 'rum', 'powder'];
    const cargo = Array.from({ length: n }, (_, k) => kinds[(seed + k) % Math.min(kinds.length, 2 + gr)]);
    const dist = Math.hypot(dest.x - outpost.x, dest.z - outpost.z);
    const time = Math.round(dist / 6 + 240 + n * 40);
    return { faction: f, grade: gr, title: `Delivery to ${dest.name}`, steps: [{ kind: 'deliver', from: outpost.id, to: dest.id, cargo, time, text: `Collect ${n} crates from the ${outpost.name} dock and deliver them to the Tidewright trader at ${dest.name}.`, done: false, spawned: false }], desc: `Haul ${n} crates. Bonus for speed! (${Math.round(time / 60)} min)`, price: 0 };
  }

  accept(v) {
    if (this.active) { this.game.ui.toast('You already have a voyage. Abandon it from the voyage log (Tab).'); return false; }
    if (v.price && this.save.gold < v.price) { this.game.ui.toast('Not enough gold for this voyage.'); return false; }
    this.save.gold -= v.price || 0;
    this.active = v;
    v.stepIdx = 0;
    v.started = this.game.time;
    for (const k of this.offers.keys()) if (this.offers.get(k).includes(v)) this.offers.set(k, this.offers.get(k).map((o) => (o === v ? this._gen(this.game.world.islands[+k.split(':')[0]], v.faction, 1) : o)));
    this.game.ui.banner('Voyage Started', v.title);
    this.game.audio.play('quest');
    this._beginStep();
    this.game.events.emit('voyageStarted', v);
    return true;
  }
  abandon() { if (!this.active) return; this.game.npcs.clearHostiles((n) => n.quest === this.active); this.active = null; this.game.ui.toast('Voyage abandoned.'); }
  step() { return this.active ? this.active.steps[this.active.stepIdx] : null; }
  _beginStep() {
    const s = this.step();
    if (!s) return;
    if (s.kind === 'deliver' && !s.spawned) {
      s.spawned = true;
      const O = this.game.world.islands[s.from];
      const D = O.dock;
      s.crates = s.cargo.map((k, i) => this.game.lootMgr.spawn(k, new THREE.Vector3(D.x0 + D.fx * (D.len - 6 - i * 1.0) + D.fz * 0.6, D.y + 0.3, D.z0 + D.fz * (D.len - 6 - i * 1.0) - D.fx * 0.6), { quest: this.active }));
      s.deadline = this.game.time + s.time;
      s.deliveredN = 0;
    }
  }
  completeStep() {
    const v = this.active;
    const s = this.step();
    s.done = true;
    v.stepIdx++;
    this.game.audio.play('quest');
    if (v.stepIdx >= v.steps.length) {
      this.game.ui.banner('Voyage Complete!', 'Sell your loot at the ' + FACTIONS[v.faction].name + '.');
      const bonus = 150 * v.grade;
      this.addGold(bonus);
      this.addRep(v.faction, 100 * v.grade);
      this.game.stats.voyages = (this.game.stats.voyages || 0) + 1;
      this.checkCommendations();
      this.active = null;
      this.game.sdkHappy();
      this.game.saveGame();
      this.game.events.emit('voyageComplete', v);
    } else {
      this.game.ui.toast('Next: ' + this.step().text);
      this._beginStep();
    }
  }

  // ---------------------------------------------------------------- per-frame
  update(dt) {
    const g = this.game, P = g.player;
    const pw = P.worldPos(new THREE.Vector3());
    // island discovery
    for (const I of g.world.islands) {
      if (this.save.discovered.includes(I.id)) continue;
      if (Math.hypot(pw.x - I.x, pw.z - I.z) < I.r * 1.25) {
        this.save.discovered.push(I.id);
        g.ui.banner('Discovered: ' + I.name, I.type === 'outpost' ? 'An outpost — trade, voyages and grog!' : I.type === 'fort' ? 'A skeleton fortress looms here...' : 'A new island for your charts.');
        g.audio.play('discover');
        this.addGold(50);
        this.checkCommendations();
      }
    }
    const s = this.step();
    if (s && s.kind === 'bounty' && !s.spawned) {
      const I = g.world.islands[s.island];
      if (Math.hypot(pw.x - I.x, pw.z - I.z) < I.r * 1.05 && !P.ship) this._spawnBounty(s, I);
    }
    if (s && s.kind === 'bounty' && s.spawned && !s.captainSpawned) {
      const alive = g.npcs.hostiles().filter((n) => n.quest === this.active);
      if (alive.length === 0) {
        s.wave++;
        const I = g.world.islands[s.island];
        if (s.wave < s.waves) this._spawnWave(s, I, s.wave);
        else { s.captainSpawned = true; this._spawnCaptain(s, I); }
      }
    }
    if (s && s.kind === 'deliver' && s.deadline && g.time > s.deadline && !s.late) { s.late = true; g.ui.toast('The delivery is late — the bonus is lost, but the trader will still pay.'); }
    // world event: fort raids
    this.eventTimer -= dt;
    if (!this.event && this.eventTimer < 0 && g.save.tutorialDone) this._startFortEvent();
    if (this.event) this._updateFort(dt);
  }

  // ---------------------------------------------------------------- bounties
  _spawnBounty(s, I) {
    s.spawned = true; s.wave = 0; s.waves = 1 + Math.min(3, Math.floor(s.grade / 2) + 1);
    this.game.ui.banner('The dead stir...', `Skeletons rise on ${I.name}!`);
    this.game.audio.play('groan', new THREE.Vector3(I.x, 2, I.z));
    this.game.audio.setMood('combat');
    this._spawnWave(s, I, 0);
  }
  _spawnWave(s, I, w) {
    const g = this.game;
    const n = 3 + s.grade + w;
    const P = g.player.worldPos(new THREE.Vector3());
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = 8 + Math.random() * 10;
      let x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
      let h = islandHeight(I, x, z);
      if (h < 0.5) { const sp = g.world.randomLandPoint(I, Math.random() * 1e6, 1); x = sp.x; z = sp.z; h = sp.h; }
      const kinds = ['grunt', 'grunt', 'lanky'];
      if (s.grade >= 2) kinds.push('gunner');
      if (s.grade >= 3) kinds.push('armored', 'powder');
      if (s.grade >= 4) kinds.push('armored', 'gunner');
      g.npcs.spawnSkeleton(kinds[Math.floor(Math.random() * kinds.length)], new THREE.Vector3(x, h, z), { quest: this.active, hpScale: 0.85 + s.grade * 0.12, island: I });
    }
  }
  _spawnCaptain(s, I) {
    const g = this.game;
    const P = g.player.worldPos(new THREE.Vector3());
    const a = Math.random() * 6.28;
    let x = P.x + Math.cos(a) * 12, z = P.z + Math.sin(a) * 12;
    if (islandHeight(I, x, z) < 0.5) { const sp = g.world.randomLandPoint(I, 77, 1); x = sp.x; z = sp.z; }
    g.npcs.spawnSkeleton('captain', new THREE.Vector3(x, islandHeight(I, x, z), z), { quest: this.active, drop: s.loot, hpScale: 0.8 + s.grade * 0.2, island: I });
    for (let i = 0; i < Math.min(3, s.grade); i++) g.npcs.spawnSkeleton('grunt', new THREE.Vector3(x + i, islandHeight(I, x + i, z + 1), z + 1), { quest: this.active, island: I });
    g.ui.banner('Skeleton Captain!', 'Defeat the captain and claim the skull.');
    g.audio.play('groan', new THREE.Vector3(x, 2, z));
  }
  onNpcKilled(n) {
    const s = this.step();
    if (s && s.kind === 'bounty' && n.quest === this.active && n.K && n.K.captain) {
      this.completeStep();
      this.game.audio.setMood('explore');
    }
    if (this.event && n.fort) this.event.killed++;
  }

  // ---------------------------------------------------------------- digging
  dig(P) {
    const g = this.game;
    if (P.mode !== 'foot' || P.ship) { g.ui.toast('You can only dig on land.'); return; }
    const p = P.worldPos(new THREE.Vector3());
    const fwd = P._fwd();
    const at = p.clone().add(fwd.multiplyScalar(0.9));
    g.audio.play('dig', at);
    const surf = g.world.terrainAt(at.x, at.z);
    g.fx.dust(new THREE.Vector3(at.x, surf + 0.1, at.z), 10, surf < 2.5 ? [0.85, 0.75, 0.55] : [0.45, 0.35, 0.25]);
    const s = this.step();
    // tutorial / generic dig spots
    for (const spot of g.digSpots) {
      if (Math.hypot(spot.x - at.x, spot.z - at.z) < 3.2) {
        spot.progress = (spot.progress || 0) + 1;
        if (spot.progress >= 3) { g.digSpots.splice(g.digSpots.indexOf(spot), 1); this._unearth(spot.loot, at, null); spot.onDug && spot.onDug(); }
        else g.ui.toast('Keep digging...');
        return;
      }
    }
    if (s && s.kind === 'dig') {
      const d = Math.hypot(s.x - at.x, s.z - at.z);
      if (d < 3.2) {
        s.progress = (s.progress || 0) + 1;
        if (s.progress >= 3) { this._unearth(s.loot, at, this.active); this.completeStep(); this.game.stats.dug = (this.game.stats.dug || 0) + 1; this.checkCommendations(); }
        else g.ui.toast('Your shovel strikes something wooden...');
        return;
      }
      if (d < 14 && g.world.islandAt(at.x, at.z)?.id === s.island) { g.ui.toast(d < 7 ? 'Very close now...' : 'You feel close...'); return; }
    }
    g.ui.toast('Nothing here but sand.');
  }
  _unearth(key, at, quest) {
    const g = this.game;
    const it = g.lootMgr.spawn(key, at.clone().setY(g.world.terrainAt(at.x, at.z) - 0.3), { vel: new THREE.Vector3(0, 5, 0), quest });
    g.fx.dust(at, 30, [0.85, 0.75, 0.55]);
    g.fx.coins(at.clone().setY(at.y + 1), 25);
    g.audio.play('chest', at);
    g.ui.banner('Treasure Found!', LOOT[key].name);
    return it;
  }

  // ---------------------------------------------------------------- selling
  sell(item, faction) {
    const L = LOOT[item.key];
    if (L.faction !== faction) return false;
    const lvl = this.level(faction);
    let gold = Math.round(L.gold * (1 + lvl * 0.03) * (item.wet ? 0.6 : 1));
    let rep = L.rep * (1 + lvl * 0.02);
    const s = this.step();
    if (L.type === 'cargo' || L.type === 'keg') {
      if (s && s.kind === 'deliver' && item.quest === this.active) {
        const here = this.game.nearOutpost();
        if (here && here.id === s.to) {
          s.deliveredN++;
          if (!s.late) { gold = Math.round(gold * 1.5); rep *= 1.3; }
          this.game.stats.delivered = (this.game.stats.delivered || 0) + 1;
          if (s.deliveredN >= s.cargo.length) this.game.later(0.2, () => this.completeStep());
        } else if (here && here.id === s.from) { this.game.ui.toast('This cargo must be delivered to ' + this.game.world.islands[s.to].name + '!'); return 'wrong'; }
      }
    }
    this.addGold(gold);
    this.addRep(faction, rep);
    this.game.audio.play('coins');
    this.game.ui.toast(`Sold ${L.name} for ${gold} gold (+${Math.round(rep)} ${FACTIONS[faction].short} rep)`);
    this.game.events.emit('sold', { key: item.key, gold });
    this.checkCommendations();
    return true;
  }

  // ---------------------------------------------------------------- fort raids
  _startFortEvent(fort = null, legendary = false) {
    const g = this.game;
    const forts = g.world.forts.filter((f) => !!f.legendary === legendary);
    const F = fort || forts[Math.floor(Math.random() * forts.length)];
    this.event = { fort: F, t: 0, wave: 0, waves: legendary ? 6 : 4 + Math.min(3, Math.floor(this.grade('bones') / 2)), killed: 0, started: false, legendary, beacon: this._beacon(F, legendary) };
    if (!legendary) g.ui.banner('A Fortress Awakens!', `A ghostly beacon burns over ${F.name}. Conquer it for the vault!`);
    g.audio.play('ghost', new THREE.Vector3(F.x, 20, F.z));
  }
  _beacon(F, leg) {
    const geo = new THREE.CylinderGeometry(3, 5, 400, 16, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: leg ? 0xffc040 : 0x40ffa0, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.position.set(F.x, 200, F.z);
    this.game.scene.add(m);
    return m;
  }
  _updateFort(dt) {
    const g = this.game, E = this.event, F = E.fort;
    E.t += dt;
    E.beacon.material.opacity = 0.14 + Math.sin(E.t * 2) * 0.05;
    const pw = g.player.worldPos(new THREE.Vector3());
    const inside = Math.hypot(pw.x - F.x, pw.z - F.z) < 40 && !g.player.ship;
    if (!E.started) {
      if (inside) { E.started = true; E.wave = 0; this._fortWave(); g.audio.setMood('combat'); g.ui.banner(E.legendary ? 'The Drowned Crown' : F.name, E.legendary ? 'The Drowned King awakens!' : 'Defeat every wave of the garrison!'); }
      else if (!E.legendary && E.t > 900) this._endFort(false);
      return;
    }
    const alive = g.npcs.hostiles().filter((n) => n.fort === E);
    if (alive.length === 0 && !E.bossDown) {
      E.wave++;
      if (E.wave < E.waves) this._fortWave();
      else if (!E.boss) {
        const sp = F.spawns[0];
        E.boss = g.npcs.spawnSkeleton(E.legendary ? 'king' : 'captain', new THREE.Vector3(sp.x, sp.y, sp.z), { hpScale: E.legendary ? 1 : 1.6, drop: E.legendary ? 'skull4' : 'skull3' });
        E.boss.fort = E;
        g.ui.banner(E.legendary ? 'The Drowned King' : 'Fortress Commander', 'Defeat him to claim the vault key!');
      } else if (!E.boss.alive) { E.bossDown = true; this._openVault(); }
    }
  }
  _fortWave() {
    const g = this.game, E = this.event, F = E.fort;
    const n = 5 + E.wave * 2 + (E.legendary ? 4 : 0);
    for (let i = 0; i < n; i++) {
      const sp = F.spawns[i % F.spawns.length];
      const kinds = ['grunt', 'lanky', 'gunner', 'armored', 'powder'];
      const k = kinds[Math.min(kinds.length - 1, Math.floor(Math.random() * (2 + E.wave)))];
      const npc = g.npcs.spawnSkeleton(k, new THREE.Vector3(sp.x + (Math.random() - 0.5) * 4, sp.y, sp.z + (Math.random() - 0.5) * 4), { hpScale: 1 + E.wave * 0.1 + (E.legendary ? 0.5 : 0) });
      npc.fort = E;
    }
    g.ui.toast(`Wave ${E.wave + 1} of ${E.waves}`);
  }
  _openVault() {
    const g = this.game, E = this.event, F = E.fort;
    g.ui.banner(E.legendary ? 'THE DROWNED CROWN FALLS!' : 'Fortress Conquered!', 'The vault spills its riches!');
    g.audio.play('quest');
    const v = F.vault;
    const loot = E.legendary ? ['vault', 'vault', 'chest4', 'chest4', 'gem', 'idol'] : ['vault', 'chest3', 'chest2', 'chest2', 'goblet', 'gem'];
    loot.forEach((k, i) => g.later(i * 0.3, () => g.lootMgr.spawn(k, new THREE.Vector3(v.x + (i % 3 - 1) * 1.3, v.y + 1, v.z + Math.floor(i / 3) * 1.3), { vel: new THREE.Vector3(0, 3, 0) })));
    g.stats.forts = (g.stats.forts || 0) + 1;
    if (E.legendary) {
      g.stats.legend = 1;
      this.save.legend = true;
      if (!this.save.skins.includes('bonebound')) this.save.skins.push('bonebound');
      this.save.sails = this.save.sails || [];
      if (!this.save.sails.includes('gold')) this.save.sails.push('gold');
      this.active = null;
      g.later(5, () => g.ui.showVictory());
    }
    this.checkCommendations();
    g.sdkHappy();
    this._endFort(true);
  }
  _endFort(win) {
    const E = this.event;
    this.game.scene.remove(E.beacon);
    this.event = null;
    this.eventTimer = 900 + Math.random() * 600;
    this.game.audio.setMood('explore');
  }
  startLegendary() {
    const F = this.game.world.islands.find((I) => I.legendary);
    this.active = { faction: 'gilded', grade: 5, title: 'Legendary Voyage: The Drowned Crown', steps: [{ kind: 'legend', island: F.id, text: 'Sail to The Drowned Crown in the far south-east and defeat the Drowned King.', done: false }], stepIdx: 0, legendary: true };
    if (this.event) this._endFort(false);
    this._startFortEvent(F, true);
    this.game.ui.banner('Legendary Voyage', 'Sail to The Drowned Crown. Bring a full crew and plenty of cannonballs!');
  }

  // compass/map target for the current objective
  target() {
    const s = this.step();
    const W = this.game.world;
    if (s) {
      if (s.kind === 'dig') return { x: W.islands[s.island].x, z: W.islands[s.island].z, label: W.islands[s.island].name, exact: s.riddle ? null : { x: s.x, z: s.z } };
      if (s.kind === 'bounty' || s.kind === 'legend') { const I = W.islands[s.island]; return { x: I.x, z: I.z, label: I.name }; }
      if (s.kind === 'deliver') {
        const carried = this.game.player.carrying && this.game.player.carrying.quest === this.active;
        const onShip = this.game.playerShip && this.game.lootMgr.items.some((it) => it.quest === this.active && it.ship === this.game.playerShip);
        const I = W.islands[carried || onShip ? s.to : s.from];
        return { x: I.town ? I.town.x : I.x, z: I.town ? I.town.z : I.z, label: (carried || onShip ? 'Deliver: ' : 'Collect: ') + I.name };
      }
    }
    if (this.event) return { x: this.event.fort.x, z: this.event.fort.z, label: this.event.fort.name, event: true };
    return null;
  }
}
