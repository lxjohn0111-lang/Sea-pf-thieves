// Game orchestration: renderer, systems, update loop, director, saves, SDK hooks.
import * as THREE from '../../lib/three.module.min.js';
import { EffectComposer } from '../../lib/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../lib/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../lib/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../../lib/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../../lib/addons/postprocessing/OutputPass.js';
import { Sky } from '../gfx/sky.js';
import { Ocean } from '../gfx/water.js';
import { waveState, waterHeight, WORLD_SIZE } from '../gfx/waves.js';
import { FX } from '../gfx/fx.js';
import { Birds } from '../gfx/birds.js';
import { World } from '../world/world.js';
import { Ship } from '../ship/ship.js';
import { CLASSES } from '../ship/shipmodel.js';
import { Player } from './player.js';
import { ViewModel } from './viewmodel.js';
import { NPCManager } from './npc.js';
import { LootManager } from './loot.js';
import { Combat } from './combat.js';
import { QuestManager, FACTIONS, levelInfo } from './quests.js';
import { AIShip } from './aiships.js';
import { Tutorial } from './tutorial.js';
import { Creatures } from './creatures.js';
import { LOOT, makeItem, attachToHand } from './items.js';
import { UI } from '../ui/ui.js';
import { charFactory, createCharacter } from '../char/rig.js';
import { Animator } from '../char/anim.js';
import { attachAccessories } from '../char/accessories.js';
import { SKINS, skinById } from '../char/skins.js';
import { TEX } from '../gfx/textures.js';
import * as SDK from '../core/sdk.js';
import { TouchControls } from '../core/touch.js';

class Events {
  constructor() { this.m = new Map(); }
  on(k, f) { if (!this.m.has(k)) this.m.set(k, new Set()); this.m.get(k).add(f); }
  off(k, f) { this.m.get(k)?.delete(f); }
  emit(k, a) { const s = this.m.get(k); if (s) for (const f of [...s]) f(a); }
}

const SAVE_KEY = 'plundertides_save_v1';
const SET_KEY = 'plundertides_settings_v1';
export function defaultSave() {
  return { v: 1, gold: 250, rep: { gilded: 0, bones: 0, traders: 0 }, skins: ['castaway'], skin: 'castaway', ships: ['sloop'], shipClass: 'sloop', upgrades: { hull: 0, sails: 0, cannons: 0 }, sail: 'plain', sails: ['plain'], hull: 'default', hulls: ['default'], crew: [], discovered: [0], commendations: [], stats: {}, tutorialDone: false, weaponLvl: 0, hpLvl: 0, legend: false };
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.35 }, uSat: { value: 1.12 }, uUnder: { value: 0 }, uTime: { value: 0 }, uDrunk: { value: 0 }, uContrast: { value: 1.06 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat, uUnder, uTime, uDrunk, uContrast; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      uv += vec2(sin(uv.y * 10.0 + uTime * 2.0), cos(uv.x * 8.0 + uTime * 1.7)) * 0.004 * uDrunk;
      uv += vec2(sin(uv.y * 26.0 + uTime * 3.0) * 0.0025, cos(uv.x * 20.0 + uTime * 2.0) * 0.002) * uUnder;
      vec4 c = texture2D(tDiffuse, uv);
      if (uDrunk > 0.01) c = mix(c, 0.5 * (texture2D(tDiffuse, uv + vec2(0.007, 0.0) * uDrunk) + texture2D(tDiffuse, uv - vec2(0.007, 0.002) * uDrunk)), 0.55 * uDrunk);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb = (c.rgb - 0.18) * uContrast + 0.18;
      c.rgb = mix(c.rgb, c.rgb * vec3(0.3, 0.72, 0.78) + vec3(0.0, 0.025, 0.035), uUnder * 0.85);
      float v = smoothstep(0.95, 0.3, length(vUv - 0.5) * 1.15);
      c.rgb *= mix(1.0, v, uVig + uUnder * 0.4);
      gl_FragColor = max(c, 0.0);
    }`,
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.events = new Events();
    this.time = 0;
    this.shakeAmt = 0;
    this.digSpots = [];
    this.timers = [];
    this.aiShips = [];
    this.ships = [];
    this.cameraDir = new THREE.Vector3(0, 0, -1);
    this.paused = false;
    this.settings = Object.assign({ quality: 'high', difficulty: 'normal', fov: 75, aimAssist: true, autoCenter: false, vol: 0.8, music: 0.45, sens: 1, invertY: false }, SDK.loadData(SET_KEY) || {});
    this.mobile = Game.isMobile();
    if (!SDK.loadData(SET_KEY)) this.settings.quality = this._guessQuality();
    this.renderScale = 1; this.frameAvg = 16; this.resT = 0;
  }
  static isMobile() {
    let coarse = false;
    try { coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch (e) { /* ignore */ }
    return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  }
  _guessQuality() {
    const cores = navigator.hardwareConcurrency || 4;
    return this.mobile ? 'low' : cores >= 8 ? 'high' : 'medium';
  }

  async init(progress, input, audio) {
    this.input = input;
    this.audio = audio;
    audio.vol.master = this.settings.vol; audio.vol.music = this.settings.music;
    input.sensitivity = this.settings.sens; input.invertY = this.settings.invertY; input.touchSens = this.settings.touchSens || 1;
    input.touchMode = this.mobile;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.08, 9000);
    this.sky = new Sky(this.scene);
    this.sky.onLightning = () => setTimeout(() => this.audio.play('thunder'), 300 + Math.random() * 1500);
    this.ocean = new Ocean(this.scene, this.sky, this.settings.quality);
    this.envUniforms = { uTime: { value: 0 } };
    this.world = new World(this.scene, this.envUniforms, this.settings.quality === 'low');
    this.world.build((p) => progress(0.3 + p * 0.35, 'Raising islands from the deep...'));
    this.ocean.setDepthTexture(this.world.depthTex);
    waveState.depthAt = (x, z) => this.world.depthAt(x, z);
    this._buildEnv();
    this.fx = new FX(this.scene, this.camera);
    this.birds = new Birds(this.scene);
    this.combat = new Combat(this);
    this.lootMgr = new LootManager(this);
    this.npcs = new NPCManager(this);
    this.quests = new QuestManager(this);
    this.player = new Player(this);
    this.vm = new ViewModel(this);
    this.ui = new UI(this);
    this.tutorial = new Tutorial(this);
    this.creatures = new Creatures(this);
    // save
    this.save = Object.assign(defaultSave(), this.hotSave || SDK.loadData(SAVE_KEY) || {});
    this.stats = this.save.stats;
    this.player.maxHp = 100 + (this.save.hpLvl || 0) * 25; this.player.hp = this.player.maxHp;
    if (this.save.playerStock) Object.assign(this.player.stock, this.save.playerStock);
    // post
    this._setupComposer();
    this.applyQuality();
    addEventListener('resize', () => this.resize());
    this.resize();
    // vendors
    // vendors appear when their outpost comes into range (see _vendorStream)
    this.vendorsSpawned = new Set();
    this._vendorStream(true);
    if (this.mobile) { this.touch = new TouchControls(this, input); document.body.classList.add('touch'); }
    // player ship at the starter outpost
    const start = this.world.islands[0];
    this.spawnPlayerShip(start);
    // player character
    progress(0.7, 'Sculpting your pirate...');
    await this.loadPlayerSkin(this.save.skin);
    progress(0.95, 'Hoisting the colours...');
    // place player
    if (this.save.tutorialDone) { this.player.placeOnShip(this.playerShip); }
    else {
      const T = start.town;
      const p = new THREE.Vector3(T.x + T.fx * 8, 2.7, T.z + T.fz * 8);
      this.player.teleport(p.x, this.world.groundAt(p.x, p.z, 50).h, p.z, Math.atan2(-T.fx, -T.fz) + 0.4);
    }
    this.sky.setTimeOfDay(this.save.tod ?? 0.33);
    for (const id of this.save.crew) this.npcs.spawnCrew(this.playerShip, id);
    // pre-generate enemy meshes in the background so fights start without hitches
    this.later(4, () => this.npcs.prewarm());
    // storms
    this.storm = { x: 1e5, z: 1e5, r: 500, timer: 600, active: false };
    this.encounterT = 150;
    // events
    this.events.on('npcKilled', (n) => this.quests.onNpcKilled(n));
    this.events.on('died', () => { this.stats.deaths = (this.stats.deaths || 0) + 1; });
    this.autosaveT = 60;
    SDK.setAdHooks({ onStart: () => { this.adPause = true; this.audio.setMuted(true); }, onEnd: () => { this.adPause = false; this.audio.setMuted(SDK.sdkState.muted); } });
    SDK.onSettings((st) => this.audio.setMuted(!!st.muteAudio));
    this.audio.setMuted(SDK.sdkState.muted);
  }

  // image-based lighting for metals/wet surfaces: a soft sky gradient prefiltered with PMREM
  _buildEnv() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const sc = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { top: { value: new THREE.Color('#7fb0e8') }, hor: { value: new THREE.Color('#dce8f0') }, bot: { value: new THREE.Color('#5a5040') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top, hor, bot; varying vec3 vP; void main(){ float y = normalize(vP).y; vec3 c = y > 0.0 ? mix(hor, top, pow(y, 0.6)) : mix(hor, bot, pow(-y, 0.4)); c += vec3(1.0, 0.95, 0.85) * pow(max(dot(normalize(vP), normalize(vec3(0.4, 0.6, 0.3))), 0.0), 64.0) * 6.0; gl_FragColor = vec4(c, 1.0); }' });
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
    this.envTex = pm.fromScene(sc, 0.02).texture;
    this.scene.environment = this.envTex;
    pm.dispose();
  }
  _setupComposer() {
    const r = this.renderer;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.settings.quality === 'high' ? 4 : 0 });
    this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.vmPass = new RenderPass(this.vm.scene, this.vm.camera);
    this.vmPass.clear = false; this.vmPass.clearDepth = true;
    this.composer.addPass(this.vmPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.82);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }
  applyQuality() {
    const q = this.settings.quality;
    const r = this.renderer;
    this.basePR = q === 'high' ? Math.min(devicePixelRatio, 1.5) : q === 'medium' ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 1) * 0.75;
    r.setPixelRatio(this.basePR * this.renderScale);
    this.composer?.setPixelRatio?.(this.basePR * this.renderScale);
    r.shadowMap.enabled = q !== 'low';
    this.sky.sun.castShadow = q !== 'low';
    const ms = q === 'high' ? 2048 : 1024;
    if (this.sky.sun.shadow.mapSize.x !== ms) { this.sky.sun.shadow.mapSize.set(ms, ms); if (this.sky.sun.shadow.map) { this.sky.sun.shadow.map.dispose(); this.sky.sun.shadow.map = null; } }
    this.bloom.enabled = q !== 'low';
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vm.resize(w / h);
    this.bloom.resolution.set(w / 2, h / 2);
  }

  // ---------------------------------------------------------------- player character
  async loadPlayerSkin(id) {
    const spec = skinById(id);
    const data = await charFactory().get(spec, this.mobile || this.settings.quality === 'low' ? 1 : 0, 10);
    if (this.body) this.scene.remove(this.body.root);
    const ch = createCharacter(data);
    attachAccessories(ch, spec);
    ch.anim = new Animator(ch);
    // body is rendered in 3rd person, and casts a shadow in 1st person (layer 1)
    ch.root.traverse((o) => { o.layers.set(1); });
    this.sky.sun.shadow.camera.layers.enable(1);
    this.scene.add(ch.root);
    this.body = ch;
    this.bodyItems = {};
    for (const k of ['sword', 'pistol', 'shovel', 'bucket', 'planks', 'banana', 'spyglass', 'tankard']) {
      const it = makeItem(k);
      it.traverse((o) => o.layers.set(1));
      attachToHand(ch, it, k === 'planks' ? 'L' : 'R', k === 'bucket' ? 'handle' : 'fist');
      it.visible = false;
      this.bodyItems[k] = it;
    }
    this.vm.setCharacter(data, spec);
    this.player.eyeH = data.meta.eyeY + 0.02;
  }
  async setSkin(id) {
    this.save.skin = id;
    await this.loadPlayerSkin(id);
    this.ui.toast('Now wearing: ' + skinById(id).name + ' (press V to see yourself)');
    this.saveGame();
  }
  _updateBody(dt) {
    const ch = this.body, P = this.player;
    if (!ch) return;
    const tps = P.tps || P.mode === 'dead';
    this.camera.layers.set(0);
    if (tps) this.camera.layers.enable(1);
    const r = ch.root;
    if (P.ship && P.mode !== 'swim') {
      r.position.copy(P.ship.toWorld(P.lpos));
      r.quaternion.copy(P.ship.group.quaternion); r.rotateY(P.yaw);
    } else { r.position.copy(P.pos); r.rotation.set(0, P.yaw, 0); }
    const a = ch.anim;
    const state = P.mode === 'swim' ? 'swim' : !P.grounded && P.mode === 'foot' ? 'air' : 'ground';
    a.setLoco(P.moveSpeed || 0, (P.moveSpeed || 0) > 0.3, state);
    a.look.pitch = P.pitch * 0.6;
    a.look.yaw = 0;
    a.drunk = P.drunk;
    for (const k in this.bodyItems) this.bodyItems[k].visible = false;
    const st = P.station?.type;
    if (st === 'helm') a.play('steer'); else a.stop('steer');
    if (st === 'cannon') a.play('cannon'); else a.stop('cannon');
    if (P.carrying) a.play('carry'); else a.stop('carry');
    if (!P.carrying && !st) {
      const it = P.item;
      if (this.bodyItems[it]) this.bodyItems[it].visible = true;
      if (it === 'planks') this.bodyItems.planks.visible = true;
      if (it === 'sword' && !a.isPlaying('ready')) a.play('ready');
      if (it !== 'sword') a.stop('ready');
      if (P.blocking) a.play('block'); else a.stop('block');
      if (P.aiming && it === 'pistol') a.play('aim'); else a.stop('aim');
      const va = this.vm.action;
      if (va && va !== this._lastVA) { const map = { swing1: 'swing1', swing2: 'swing2', swing3: 'swing3', lunge: 'lunge', fire: 'fire', dig: 'dig', hammer: 'hammer', scoop: 'bucket', throw: 'bucket', eat: 'eat', drink: 'drink' }; if (map[va]) a.play(map[va], { restart: true }); }
      this._lastVA = va;
    }
    if (P.mode === 'ladder') a.play('climb'); else a.stop('climb');
    if (P.mode === 'dead') a.play('death'); else a.stop('death');
    if (this.emote && (P.moveSpeed > 0.5 || P.mode !== 'foot')) { a.stop(this.emote); this.emote = null; }
    a.update(dt);
  }
  playEmote(name) { this.emote = name; this.body.anim.play(name, { loop: true }); this.player.tps = true; }

  // ---------------------------------------------------------------- ships
  spawnPlayerShip(outpost) {
    const S = this.save;
    if (this.playerShip) { this.ships.splice(this.ships.indexOf(this.playerShip), 1); this.playerShip.dispose(); }
    const m = outpost.moor || { x: outpost.x + outpost.r * 1.4, z: outpost.z, ang: 0 };
    const ship = new Ship(this, S.shipClass, { x: m.x, z: m.z, heading: m.ang + Math.PI, player: true, anchored: true, sail: S.sail, hull: S.hull, upgrades: S.upgrades });
    ship.anchorDepth = 1;
    // make sure we're in deep water
    for (let k = 0; k < 30 && this.world.depthAt(ship.pos.x, ship.pos.z) < CLASSES[S.shipClass].D + 2; k++) { ship.pos.x += Math.sin(m.ang) * 3; ship.pos.z += Math.cos(m.ang) * 3; }
    ship.onSinking = () => this._playerShipSinking();
    this.playerShip = ship;
    this.ships.push(ship);
    return ship;
  }
  changeShip(cls, outpost, cosmeticOnly = false) {
    const S = this.save;
    S.shipClass = cls;
    const P = this.player;
    const wasAboard = P.ship === this.playerShip;
    if (P.station) P.exitStation();
    if (wasAboard) P.leaveShip();
    // keep loot aboard: drop onto dock
    for (const it of this.lootMgr.items) if (it.ship === this.playerShip) { it.state = 'world'; it.pos.copy(this.playerShip.toWorld(it.lpos)); it.ship = null; }
    this.npcs.list.filter((n) => n.type === 'crew').forEach((n) => this.npcs.remove(n));
    this.spawnPlayerShip(outpost);
    for (const id of S.crew) this.npcs.spawnCrew(this.playerShip, id);
    if (!cosmeticOnly) this.ui.toast(`Your ${CLASSES[cls].name} awaits at the dock!`);
    this.saveGame();
  }
  _playerShipSinking() {
    this.ui.banner('Your ship is sinking!', 'Swim for it! A new ship will await at the nearest outpost.');
    this.audio.play('crash', this.playerShip.pos);
    this.shipLost = true;
    this.later(9, () => {
      const near = this.nearestOutpost(this.playerShip.pos);
      for (const it of [...this.lootMgr.items]) if (it.ship === this.playerShip) { it.state = 'world'; it.pos.copy(this.playerShip.toWorld(it.lpos)); it.ship = null; }
      this.npcs.list.filter((n) => n.type === 'crew').forEach((n) => this.npcs.remove(n));
      this.spawnPlayerShip(near);
      for (const id of this.save.crew) this.npcs.spawnCrew(this.playerShip, id);
      this.restockShip(false);
      this.ui.toast('A new ' + CLASSES[this.save.shipClass].name + ' is moored at ' + near.name + '.');
    });
  }
  restockPrice() {
    const s = this.playerShip, P = this.player;
    const need = Math.max(0, 30 - s.supplies.cannonballs) * 3 + Math.max(0, 15 - s.supplies.planks) * 4 + Math.max(0, 8 - s.supplies.food) * 4 + s.holes.length * 40 + Math.round(s.water * 100);
    return need;
  }
  restockShip(pay = true) {
    const s = this.playerShip;
    const price = this.restockPrice();
    if (pay && this.save.gold < price) { this.ui.toast('Not enough gold.'); return; }
    if (pay) this.save.gold -= price;
    for (const h of [...s.holes]) s.repairHole(h, 2);
    s.water = 0;
    s.supplies = { cannonballs: Math.max(30, s.supplies.cannonballs), planks: Math.max(15, s.supplies.planks), food: Math.max(8, s.supplies.food) };
    if (pay) { this.audio.play('coins'); this.ui.toast('Ship repaired and restocked.'); }
  }
  hireCrew() {
    const S = this.save;
    const price = 1500 + S.crew.length * 1500;
    if (S.gold < price || S.crew.length >= CLASSES[S.shipClass].crewMax) return;
    S.gold -= price;
    const pool = SKINS.filter((s) => s.id !== S.skin && s.kind !== 'skeleton');
    const sk = pool[Math.floor(Math.random() * pool.length)];
    S.crew.push(sk.id);
    this.npcs.spawnCrew(this.playerShip, sk.id);
    this.audio.play('coins');
    this.ui.banner('New Crewmate!', sk.name + ' joins your crew. They\'ll patch holes, bail water and man the cannons.');
    this.saveGame();
  }
  onShipSunk(ai) {
    this.stats.sunk = (this.stats.sunk || 0) + 1;
    const F = ai.F;
    const gold = Math.round(F.gold * (1 + ai.level * 0.3) * (ai.ship.cls === 'galleon' ? 2.2 : ai.ship.cls === 'brig' ? 1.5 : 1));
    this.quests.addGold(gold);
    this.quests.addRep(F.rep, 180 * (1 + ai.level * 0.4));
    this.ui.banner('Ship Sunk!', `${F.name} sent to the depths. +${gold} gold`);
    this.audio.play('quest');
    this.audio.setMood('explore');
    this.quests.checkCommendations();
    this.sdkHappy();
  }

  // ---------------------------------------------------------------- interactions
  findInteractions(P) {
    const out = [];
    const wp = P.worldPos(new THREE.Vector3());
    const eye = wp.clone(); eye.y += P.eyeH;
    const dir = this.cameraDir;
    const add = (label, pos, radius, act, extra = {}) => {
      const to = pos.clone().sub(eye);
      const d = to.length();
      if (d > radius) return;
      const dot = to.normalize().dot(dir);
      if (dot < (extra.minDot ?? 0.25) && d > 1.2) return;
      out.push(Object.assign({ label, act, score: -d + dot * 2.5 }, extra));
    };
    const s = P.ship;
    if (s && P.mode === 'foot') {
      const L = (v) => s.toWorld(v.clone());
      add('[E] Take the wheel', L(s.ud.wheelPos.clone().add(new THREE.Vector3(0, 1.2, 0.8))), 2.4, () => P.enterStation('helm', s));
      s.ud.cannons.forEach((c, i) => add('[E] Man the cannon' + (s.cannonLoaded[i] ? '' : ' (reloading)'), L(new THREE.Vector3(c.x, c.y + 0.7, c.z)), 2.2, () => P.enterStation('cannon', s, i)));
      if (s.anchored) add('[E] Raise anchor at the capstan', L(s.ud.capstanPos.clone().add(new THREE.Vector3(0, 0.9, 0))), 2.2, () => P.enterStation('capstan', s));
      else add('[E] Drop anchor', L(s.ud.capstanPos.clone().add(new THREE.Vector3(0, 0.9, 0))), 2.2, () => s.toggleAnchor());
      for (const sp of s.ud.supply) {
        const pos = L(new THREE.Vector3(sp.x, sp.y, sp.z));
        if (sp.kind === 'cannonballs') add(`[E] Take pistol shot (${s.supplies.cannonballs} balls aboard)`, pos, 2, () => { const n = Math.min(10, s.supplies.cannonballs); if (n <= 0) return this.ui.toast('Empty!'); s.supplies.cannonballs -= Math.ceil(n / 3); P.stock.ammo += n; this.ui.toast(`+${n} shot`); this.audio.play('pickup', pos); });
        if (sp.kind === 'planks') add(`[E] Take planks (${s.supplies.planks} aboard)`, pos, 2, () => { const n = Math.min(10 - P.stock.planks, s.supplies.planks); if (n <= 0) return this.ui.toast(P.stock.planks >= 10 ? 'Your arms are full of planks.' : 'No planks left aboard!'); s.supplies.planks -= n; P.stock.planks += n; this.ui.toast(`+${n} planks`); this.audio.play('pickup', pos); });
        if (sp.kind === 'food') add(`[E] Take bananas (${s.supplies.food} aboard)`, pos, 2, () => { const n = Math.min(6 - P.stock.food, s.supplies.food); if (n <= 0) return this.ui.toast(P.stock.food >= 6 ? 'You can\'t carry more food.' : 'No food left aboard!'); s.supplies.food -= n; P.stock.food += n; this.ui.toast(`+${n} bananas`); this.audio.play('pickup', pos); });
      }
      add('[E] Open the chart', L(new THREE.Vector3(s.S.mapTable.x, s.S.mapTable.y, s.S.mapTable.z)), 2.2, () => this.ui.map());
    }
    if (P.mode === 'foot' || P.mode === 'swim') {
      const it = this.lootMgr.nearest(eye, 2.6, dir);
      if (it && !P.carrying) {
        const L = LOOT[it.key];
        if (L.type === 'bottle') add('[E] Read the message in the bottle', it.mesh.position, 2.6, () => this.readBottle(it), { score: 5 });
        else add('[E] Pick up ' + L.name, it.mesh.position.clone().setY(it.mesh.position.y + 0.3), 2.8, () => P.pickUp(it));
      }
      for (const w of this.world.interactables) {
        if (Math.abs(w.x - wp.x) > 6 || Math.abs(w.z - wp.z) > 6) continue;
        const pos = new THREE.Vector3(w.x, w.y, w.z);
        if (w.type === 'vendor') {
          const names = { shipwright: 'Shipwright', outfitter: 'Outfitter', gilded: 'Gilded Compact', bones: 'Bonewardens', traders: 'Tidewright Traders', armory: 'Armory', tavern: 'Tavern Keeper' };
          const sellable = P.carrying && LOOT[P.carrying.key].faction === w.role;
          add(sellable ? `[E] Sell ${LOOT[P.carrying.key].name} to the ${names[w.role]}` : `[E] Talk to the ${names[w.role]}`, pos, w.radius + 1, () => this.ui.vendor(w.role, w.island), { minDot: 0.1 });
        } else if (w.type === 'supply' && !w.used) {
          add('[E] Search the barrel', pos, 2.2, () => this.searchSupply(w));
        }
      }
      if (this.tutorial.active && this.tutorial.mentor?.ready) add('[E] Talk to Old Barnacle', this.tutorial.mentor.pos.clone().setY(this.tutorial.mentor.pos.y + 1.4), 3, () => this.tutorial.say(this.tutorial.cur?.say || 'Arr!'), { minDot: 0.3 });
    }
    return out;
  }
  searchSupply(w) {
    w.used = true;
    const P = this.player;
    const kind = w.contents === 'random' ? ['cannonballs', 'planks', 'food', 'ammo', 'gold'][Math.floor(Math.random() * 5)] : w.contents;
    const s = this.playerShip;
    this.audio.play('pickup', new THREE.Vector3(w.x, w.y, w.z));
    if (kind === 'cannonballs') { const n = 6 + Math.floor(Math.random() * 8); s.supplies.cannonballs += n; this.ui.toast(`Found ${n} cannonballs (sent to your ship's stores)`); }
    else if (kind === 'planks') { const n = 3 + Math.floor(Math.random() * 4); P.stock.planks += n; this.ui.toast(`Found ${n} planks`); }
    else if (kind === 'food') { const n = 2 + Math.floor(Math.random() * 3); P.stock.food += n; this.ui.toast(`Found ${n} bananas`); }
    else if (kind === 'ammo') { const n = 8; P.stock.ammo += n; this.ui.toast(`Found ${n} pistol shot`); }
    else { const n = 40 + Math.floor(Math.random() * 120); this.quests.addGold(n); this.ui.toast(`Found ${n} gold!`); this.audio.play('coins'); }
    this.later(600, () => { w.used = false; });
  }
  readBottle(it) {
    this.lootMgr.remove(it);
    const I = this.world.islands.filter((x) => x.type !== 'outpost' && !x.legendary)[Math.floor(Math.random() * 25)];
    const p = this.world.randomLandPoint(I, Math.floor(Math.random() * 1e6), 1.5);
    this.digSpots.push({ x: p.x, z: p.z, loot: 'chest' + Math.min(3, Math.floor(Math.random() * 3) + 1), onDug: () => {} });
    this.ui.banner('A Message in a Bottle', `"I buried me fortune on ${I.name}... near ${I.landmarks[0] ? 'the ' + I.landmarks[0].name : 'the heart of the isle'}." — dig within sight of it!`, 7000);
    this.bottleHint = { x: I.x, z: I.z, label: I.name };
  }
  nearOutpost() {
    const p = this.player.worldPos(new THREE.Vector3());
    return this.world.outposts.find((O) => Math.hypot(O.x - p.x, O.z - p.z) < O.r * 1.3) || null;
  }
  nearestOutpost(p) { return this.world.outposts.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; }
  drinkGrog() {
    const P = this.player;
    const prev = P.item;
    P.item = 'tankard';
    this.vm.play('drink');
    this.audio.play('drink');
    this.stats.grog = (this.stats.grog || 0) + 1;
    this.later(1.4, () => { P.drunk = Math.min(1, P.drunk + 0.35); P.item = prev; this.audio.play('hiccup'); if (P.drunk > 0.6) this.ui.toast('*hic* The world is... wobbly.'); this.quests.checkCommendations(); });
  }
  respawnPlayer() {
    const P = this.player;
    this.ui.hideDeath();
    P.hp = P.maxHp;
    P.underwaterTime = 0;
    P.mode = 'foot';
    const s = this.playerShip;
    if (s && !s.sinkingStarted) { P.placeOnShip(s); }
    else { const O = this.nearestOutpost(P.worldPos(new THREE.Vector3())); const T = O.town; P.teleport(T.x, this.world.groundAt(T.x, T.z, 50).h, T.z); }
    this.ui.fade(0);
    this.maybeMidgameAd();
  }
  // game-time scheduler (pauses with menus/ads)
  later(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }
  _runTimers() {
    if (!this.timers.length) return;
    const due = this.timers.filter((t) => t.t <= this.time);
    if (!due.length) return;
    this.timers = this.timers.filter((t) => t.t > this.time);
    for (const t of due) { try { t.fn(); } catch (e) { console.error(e); } }
  }
  diffMul() { return this.settings.difficulty === 'easy' ? 0.7 : this.settings.difficulty === 'hard' ? 1.25 : 1; }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  onMenu(open) {
    if (open) { SDK.gameplayStop(); } else { SDK.gameplayStart(); this.audio.setMood(this.sky.isNight() ? 'night' : 'explore'); }
  }
  sdkHappy() { SDK.happytime(); }
  maybeMidgameAd() {
    // only between activities and respecting pacing
    if (!this.save.tutorialDone) return;
    SDK.midgameAd().then(() => {});
  }

  // ---------------------------------------------------------------- saving
  saveGame() {
    this.save.stats = this.stats;
    this.save.tod = this.sky.tod;
    this.save.playerStock = this.player.stock;
    SDK.saveData(SAVE_KEY, this.save);
  }
  saveSettings() {
    this.settings.vol = this.audio.vol.master; this.settings.music = this.audio.vol.music;
    this.settings.sens = this.input.sensitivity; this.settings.invertY = this.input.invertY;
    SDK.saveData(SET_KEY, this.settings);
  }
  resetSave() { SDK.clearData(SAVE_KEY); location.reload(); }

  // ---------------------------------------------------------------- director
  _director(dt) {
    const P = this.player, ps = this.playerShip;
    if (!this.save.tutorialDone) return;
    // remove far/sunk AI ships
    for (const a of [...this.aiShips]) {
      if (a.dead || a.ship.pos.distanceTo(ps.pos) > 2200) { a.dispose(); this.aiShips.splice(this.aiShips.indexOf(a), 1); this.ships.splice(this.ships.indexOf(a.ship), 1); }
    }
    const atSea = P.ship === ps && !this.nearOutpost();
    if (!atSea) return;
    this.encounterT -= dt;
    const lvSum = ['gilded', 'bones', 'traders'].reduce((s, f) => s + this.quests.level(f), 0);
    const maxShips = lvSum < 12 ? 1 : 2;
    if (this.encounterT < 0 && this.aiShips.filter((a) => !a.F.passive).length < maxShips) {
      this.encounterT = 200 + Math.random() * 160 - Math.min(90, lvSum * 2);
      const night = this.sky.isNight();
      const ember = this.world.nearestIsland(ps.pos.x, ps.pos.z)?.region === 'Ember';
      const r = Math.random();
      const fac = night && r < 0.6 ? 'bone' : r < 0.28 ? 'merchant' : ember && r < 0.6 ? 'bone' : 'corsair';
      const lvl = Math.max(1, Math.min(8, Math.round(lvSum / 8) + (ember ? 2 : 0) + Math.floor(Math.random() * 2)));
      const cls = lvl < 3 ? 'sloop' : lvl < 5 ? (Math.random() < 0.5 ? 'sloop' : 'brig') : lvl < 7 ? 'brig' : (Math.random() < 0.5 ? 'brig' : 'galleon');
      for (let tries = 0; tries < 12; tries++) {
        const a = Math.random() * Math.PI * 2, d = 520 + Math.random() * 180;
        const x = ps.pos.x + Math.cos(a) * d, z = ps.pos.z + Math.sin(a) * d;
        if (Math.abs(x) > 3000 || Math.abs(z) > 3000 || this.world.depthAt(x, z) < 15) continue;
        const ai = new AIShip(this, cls, fac, x, z, Math.atan2(ps.pos.x - x, ps.pos.z - z), lvl);
        this.aiShips.push(ai); this.ships.push(ai.ship);
        if (!ai.F.passive) { this.ui.banner(ai.F.name + ' sighted!', fac === 'bone' ? 'A ghostly ship approaches...' : 'Enemy sails on the horizon!'); this.audio.play('bell', null); }
        else this.ui.toast('A smuggler sloop is sailing nearby. Sink it for its cargo!');
        break;
      }
    }
    // combat music
    const hostileNear = this.aiShips.some((a) => !a.F.passive && !a.ship.sinkingStarted && a.ship.pos.distanceTo(ps.pos) < 350) || this.npcs.hostiles().some((n) => n.ready && this.npcs._world(n, new THREE.Vector3()).distanceTo(P.worldPos(new THREE.Vector3())) < 30);
    this.audio.setMood(hostileNear ? 'combat' : this.sky.isNight() ? 'night' : 'explore');
  }
  _stormUpdate(dt) {
    const S = this.storm;
    S.timer -= dt;
    const p = this.player.worldPos(new THREE.Vector3());
    if (!S.active && S.timer < 0 && this.save.tutorialDone) {
      S.active = true; S.life = 300 + Math.random() * 240;
      const a = Math.random() * 6.28;
      S.x = p.x + Math.cos(a) * 700; S.z = p.z + Math.sin(a) * 700; S.vx = -Math.cos(a) * 1.8; S.vz = -Math.sin(a) * 1.8;
      this.ui.toast('Dark clouds gather on the horizon...');
    }
    if (S.active) {
      S.x += S.vx * dt; S.z += S.vz * dt; S.life -= dt;
      if (S.life < 0) { S.active = false; S.timer = 900 + Math.random() * 900; }
    }
    const d = Math.hypot(p.x - S.x, p.z - S.z);
    const target = S.active ? THREE.MathUtils.smoothstep(S.r + 250 - d, 0, 250) * Math.min(1, S.life / 30) : 0;
    this.sky.storm += (target - this.sky.storm) * Math.min(1, dt * 0.3);
    waveState.scale = 1 + this.sky.storm * 1.5;
  }

  // ---------------------------------------------------------------- loop
  _vendorStream(first = false) {
    const p = this.player.worldPos(new THREE.Vector3());
    for (const O of this.world.outposts) {
      if (this.vendorsSpawned.has(O.id)) continue;
      if (!first && Math.hypot(O.x - p.x, O.z - p.z) > 900) continue;
      if (first && O.id !== 0) continue;
      this.vendorsSpawned.add(O.id);
      for (const spot of this.world.npcSpots) if (spot.island === O) this.npcs.spawnVendor(spot);
    }
  }
  // adaptive resolution: keep the frame rate smooth on weaker GPUs
  _dynRes(dt) {
    this.frameAvg += (dt * 1000 - this.frameAvg) * 0.05;
    this.resT += dt;
    if (this.resT < 2) return;
    this.resT = 0;
    const target = this.mobile ? 33 : 20;
    let s = this.renderScale;
    if (this.frameAvg > target * 1.15 && s > 0.55) s = Math.max(0.55, s - 0.1);
    else if (this.frameAvg < target * 0.7 && s < 1) s = Math.min(1, s + 0.05);
    if (s !== this.renderScale) { this.renderScale = s; this.renderer.setPixelRatio(this.basePR * s); this.composer.setPixelRatio(this.basePR * s); this.resize(); }
  }
  update(dt) {
    const inp = this.input;
    inp.poll();
    if (this.touch) this.touch.apply();
    this.vendT = (this.vendT || 0) - dt;
    if (this.vendT < 0) { this.vendT = 1; this._vendorStream(); }
    if (this.adPause) { inp.endFrame(); return; }
    // global keys
    if (inp.hit('Escape') && this.ui.menuOpen) this.ui.close();
    if (!this.ui.menuOpen) {
      if (inp.hit('KeyM')) this.ui.map();
      if (inp.hit('Tab')) this.ui.log();
      if (inp.hit('KeyG') && this.player.mode === 'foot' && !this.player.carrying) this.playEmote(['dance1', 'dance2', 'jig'][Math.floor(Math.random() * 3)]);
    }
    if (this.ui.menuOpen) {
      if (inp.hit('ArrowRight') || inp.hit('PageDown')) this.ui.page(1);
      if (inp.hit('ArrowLeft') || inp.hit('PageUp')) this.ui.page(-1);
      inp.endFrame(); this.renderOnly = true; return;
    }
    this.renderOnly = false;
    this.time += dt;
    waveState.time = this.time;
    this.envUniforms.uTime.value = this.time;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2);
    this._runTimers();
    this.player.update(dt);
    const env = { wind: this.sky.wind, windStrength: this.sky.windStrength, night: this.sky.night };
    for (const s of this.ships) if (!s.sunk) { s.update(dt, env); this.fx.wake(s, dt); }
    for (const a of this.aiShips) a.update(dt);
    this.npcs.update(dt);
    this.lootMgr.update(dt);
    this.combat.update(dt);
    this.quests.update(dt);
    this.tutorial.update(dt);
    this.creatures.update(dt);
    this._director(dt);
    this._stormUpdate(dt);
    this.autosaveT -= dt;
    if (this.autosaveT < 0) { this.autosaveT = 60; this.saveGame(); }
    inp.endFrame();
  }
  render(dt) {
    this.prepare(dt);
    this.audio.updateMusic();
    if (this.touch) this.touch.update();
    this.composer.render(dt);
    this._dynRes(dt);
  }
  prepare(dt) {
    const cam = this.camera;
    if (!this.renderOnly) {
      this._updateBody(dt);
      this.cameraDir.set(0, 0, -1).applyQuaternion(cam.quaternion);
      this.sky.update(this.renderOnly ? 0 : dt, cam.position);
      this.world.update(cam.position);
      this.ocean.update(this.time, cam, waveState.scale, this.sky);
      this.fx.update(dt, cam.position, this.sky.storm);
      const gullTargets = [];
      for (const it of this.lootMgr.items) if (it.floating && gullTargets.length < 12) gullTargets.push(it.mesh.position);
      if (!this.sky.isNight() && this.sky.storm < 0.4) this.birds.update(dt, this.time, gullTargets, cam.position); else this.birds.mesh.count = 0;
      // underwater
      const wh = waterHeight(cam.position.x, cam.position.z);
      this.underwater = cam.position.y < wh - 0.05;
      this.ocean.uniforms.uUnder.value = this.underwater ? 1 : 0;
      if (this.underwater) { this.scene.fog.color.setRGB(0.02, 0.16, 0.18); this.scene.fog.density = 0.045; }
      this.grade.uniforms.uUnder.value = this.underwater ? 1 : 0;
      this.grade.uniforms.uDrunk.value = this.player.drunk;
      this.grade.uniforms.uTime.value = this.time;
      this.grade.uniforms.uSat.value = 1.12 - this.sky.storm * 0.35;
      // viewmodel
      const P = this.player;
      const showVM = !P.tps && P.mode !== 'dead' && !(P.mode === 'station' && P.station.type === 'cannon');
      this.vm.scene.visible = showVM;
      const envI = 0.25 + (1 - this.sky.night) * 0.55 - this.sky.storm * 0.2;
      this.scene.environmentIntensity = envI;
      this.vm.scene.environment = this.envTex; this.vm.scene.environmentIntensity = envI;
      this.vm.hemi.color.copy(this.sky.hemi.color); this.vm.hemi.groundColor.copy(this.sky.hemi.groundColor); this.vm.hemi.intensity = this.sky.hemi.intensity;
      this.vm.sun.color.copy(this.sky.sun.color); this.vm.sun.intensity = this.sky.sun.intensity * 0.8;
      this.vm.sun.position.copy(this.sky.lightDir).applyQuaternion(cam.quaternion.clone().invert());
      this.vm.camera.fov = 58;
      this.vm.update(dt, { item: P.item, carrying: !!P.carrying, station: P.station?.type, wheel: P.station?.ship?.wheelAngle, swimming: P.mode === 'swim', blocking: P.blocking, aiming: P.aiming, moveSpeed: P.moveSpeed || 0, mouseDX: this.input.mouse.dx, mouseDY: this.input.mouse.dy, pitch: P.pitch, lantern: P.lantern, bucketFull: P.bucketFull });
      this.vmPass.enabled = showVM;
      // player lantern light in world
      if (!this.lanternLight) { this.lanternLight = new THREE.PointLight(0xffc890, 0, 18, 1.4); this.scene.add(this.lanternLight); }
      this.lanternLight.intensity = P.lantern ? 2.4 : 0;
      this.lanternLight.position.copy(cam.position).addScaledVector(this.cameraDir, 0.5).add(new THREE.Vector3(0, -0.3, 0));
      // audio
      this.audio.setListener(cam.position.x, cam.position.y, cam.position.z, Math.atan2(this.cameraDir.x, this.cameraDir.z));
      const ps = this.playerShip;
      const near = this.world.nearestIsland(cam.position.x, cam.position.z);
      const shore = near ? Math.max(0, 1 - Math.max(0, Math.hypot(near.x - cam.position.x, near.z - cam.position.z) - near.r) / 120) : 0;
      this.audio.updateAmbience({ underwater: this.underwater, storm: this.sky.storm, wind: this.sky.windStrength, speed: P.ship ? Math.abs(P.ship.speed) : 0, shore, aboard: !!P.ship, land: !P.ship && P.mode === 'foot', night: this.sky.isNight(), sailLuff: P.ship ? P.ship.luff || 0 : 0 });
      this.ui.update(dt);
    }
  }
}
