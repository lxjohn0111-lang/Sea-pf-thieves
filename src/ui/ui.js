// HUD + menus (DOM).
import * as THREE from '../../lib/three.module.min.js';
import { FACTIONS, levelInfo, COMMENDATIONS, LEGEND_REQ } from '../game/quests.js';
import { ITEMS, ITEM_NAMES } from '../game/player.js';
import { SKINS } from '../char/skins.js';
import { CLASSES } from '../ship/shipmodel.js';
import { LOOT } from '../game/items.js';
import { WORLD_SIZE } from '../gfx/waves.js';

const ICON = { sword: '🗡️', pistol: '🔫', shovel: '⛏️', bucket: '🪣', planks: '🪵', banana: '🍌', spyglass: '🔭' };
const $ = (id) => document.getElementById(id);
const h = (s) => { const d = document.createElement('div'); d.innerHTML = s.trim(); return d.firstChild; };
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export const SHIP_PRICES = { sloop: 0, brig: 18000, galleon: 45000 };
export const UPG = { hull: [2500, 6000, 12000], sails: [2000, 5000, 10000], cannons: [2500, 6000, 12000] };
export const SAIL_COLORS = { plain: 0, red: 1500, black: 2500, blue: 2000, green: 2000, purple: 3500, gold: 0 };
export const HULL_PAINTS = { default: 0, red: 1500, green: 1500, black: 3000, royal: 4500, white: 2000 };
const RUMORS = [
  'They say the Drowned King only wakes for pirates who have earned the respect of all three companies...',
  'Supply barrels on remote islands often hide cannonballs and planks. Never sail out empty!',
  'Drop your anchor while moving fast and hold the rudder hard — you\'ll spin on a doubloon.',
  'Gunpowder kegs make fine presents for skeleton crews. Just don\'t carry one near a cannonball.',
  'Bucket water out of the hold before you patch every hole — a full hold means a sunken ship.',
  'Hired crew will patch holes and man the guns while you steer. Worth every coin, mate.',
  'Fortresses glow with ghostfire when the dead gather. The vault inside holds a king\'s ransom.',
  'Trim the sails toward the wind arrow and you\'ll fly — or press T at the wheel to let the bosun do it.',
  'A spyglass can spot a skeleton ship long before it spots you.',
  'Silk spoils in seawater. Keep it dry if you want a full price.',
];

export class UI {
  constructor(game) {
    this.game = game;
    this.menuOpen = false;
    this.root = $('ui');
    this.root.innerHTML = `
    <div id="hud">
      <canvas id="compass" width="640" height="42"></canvas>
      <div id="lcol">
        <div id="topleft"><span id="gold">⛃ <b id="goldv">0</b></span><span class="mini" id="reps"></span><span class="mini" id="clock"></span></div>
        <div id="health"><div id="hpbar"><div id="hpfill"></div></div><div id="stock"></div></div>
        <div id="goal" hidden><div id="goalh"></div><div id="goalt"></div><div id="goalk"></div></div>
      </div>
      <div id="rcol"><div id="shippanel" class="hidden"></div></div>
      <div id="banner"><h2 id="banh"></h2><p id="banp"></p></div>
      <div id="crosshair"></div><div id="hitmark"></div>
      <div id="tgt" hidden><div id="tgta">▲</div><span id="tgtd"></span></div>
      <div id="prompt" class="hidden"></div>
      <div id="breath"><div></div></div>
      <div id="toasts"></div>
      <div id="hotbar"></div>
      <div id="vignette"></div><div id="underwater"></div><div id="fade"></div>
      <div id="deathmsg"></div>
    </div>
    <div id="menu" class="hidden"></div>`;
    this.hotbar = $('hotbar');
    this.hotbar.innerHTML = ITEMS.map((it, i) => `<div class="slot" data-it="${it}"><span class="k">${i + 1}</span>${ICON[it]}<span class="n" id="n_${it}"></span></div>`).join('');
    this.compass = $('compass').getContext('2d');
    this.hotbar.querySelectorAll('.slot').forEach((el) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!game.player.carrying && game.player.mode !== 'station') game.player.selectItem(el.dataset.it); }));
    $('ui').addEventListener('touchmove', (e) => { if (!this.menuOpen) e.preventDefault(); }, { passive: false });
    this.bannerT = 0; this.vig = 0; this.dialogT = 0;
    this.mapCanvas = null;
    this.hl = { slot: null, btn: [] };
  }

  // ---------------------------------------------------------------- HUD
  toast(msg, ms = 3000) {
    const box = $('toasts');
    if (box.lastChild && box.lastChild.dataset.msg === msg) return;
    const t = h(`<div class="toast">${msg}</div>`);
    t.dataset.msg = msg;
    box.appendChild(t);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 400); }, ms);
  }
  banner(title, sub = '', ms = 3200) {
    $('banh').textContent = title; $('banp').textContent = sub;
    $('banner').style.opacity = 1;
    clearTimeout(this._bt); this._bt = setTimeout(() => ($('banner').style.opacity = 0), ms);
  }
  say(who, text, ms = 4000) { this.toast(`<b>${who}:</b> ${text}`, ms); }
  // goal card: step label, one short line, key chips; hl = {slot, btn:[...]} to highlight
  tutorial(step, goal, keys, hl) {
    const card = $('goal');
    this._tut = !!step;
    if (!step) { card.hidden = true; this.setHighlight({}); return; }
    card.hidden = false;
    card.classList.remove('done');
    $('goalh').textContent = 'Tutorial ' + step;
    $('goalt').textContent = goal;
    $('goalk').innerHTML = (keys || []).map((k) => `<span class="key">${k}</span>`).join('');
    this.setHighlight(hl || {});
  }
  tutorialDone() { $('goal').classList.add('done'); }
  setHighlight(hl) {
    this.hl = { slot: hl.slot || null, btn: hl.btn || [] };
    this.hotbar.querySelectorAll('.slot').forEach((el) => el.classList.toggle('hl', el.dataset.it === this.hl.slot && this.game.player.item !== this.hl.slot));
    document.querySelectorAll('#touch [data-btn]').forEach((el) => el.classList.toggle('hl', this.hl.btn.includes(el.dataset.btn)));
  }
  damageFlash(a) { this.vig = Math.max(this.vig, 0.4 + a * 0.6); }
  hitMarker(kill) { const m = $('hitmark'); m.style.opacity = 1; m.style.filter = kill ? 'drop-shadow(0 0 4px red)' : ''; clearTimeout(this._hm); this._hm = setTimeout(() => (m.style.opacity = 0), 140); }
  fade(v) { $('fade').style.opacity = v; }
  showDeath(src) {
    const msgs = { shark: 'Eaten by a shark!', skeleton: 'Bested by the bones...', pirate: 'Cut down by a rival pirate...', cannonball: 'A cannonball found you...', explosion: 'Blown sky-high!', drown: 'The sea claimed you...', shot: 'Shot through!' };
    const d = $('deathmsg');
    d.innerHTML = `You Perished<small>${msgs[src] || 'Your tale pauses here...'} The tides will carry you back.</small>`;
    d.style.opacity = 1;
  }
  hideDeath() { $('deathmsg').style.opacity = 0; }

  update(dt) {
    const g = this.game, P = g.player, S = g.save;
    $('goldv').textContent = fmt(S.gold);
    $('reps').innerHTML = Object.keys(FACTIONS).map((f) => `<span style="color:${FACTIONS[f].color}">${FACTIONS[f].icon} ${levelInfo(S.rep[f] || 0).level}</span>`).join(' &nbsp; ');
    const tod = g.sky.tod;
    const hh = Math.floor(tod * 24), mm = Math.floor((tod * 24 - hh) * 60);
    $('clock').textContent = `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')} ${g.sky.storm > 0.3 ? '⛈' : g.sky.isNight() ? '🌙' : '☀'}`;
    $('hpfill').style.width = Math.max(0, P.hp / P.maxHp * 100) + '%';
    $('stock').innerHTML = `<span>🪵 ${P.stock.planks}</span><span>🍌 ${P.stock.food}</span><span>⚫ ${P.clip}/${P.stock.ammo}</span>${P.lantern ? '<span>🏮</span>' : ''}`;
    for (const it of ITEMS) {
      const el = this.hotbar.querySelector(`[data-it="${it}"]`);
      el.classList.toggle('on', P.item === it && !P.carrying);
    }
    $('n_planks').textContent = P.stock.planks; $('n_banana').textContent = P.stock.food; $('n_pistol').textContent = P.clip;
    this.hotbar.style.opacity = P.carrying || P.mode === 'station' ? 0.35 : 1;
    document.body.classList.toggle('station', P.mode === 'station');
    // prompt
    const pr = $('prompt');
    if (P.prompt && !this.menuOpen) { pr.classList.remove('hidden'); pr.innerHTML = P.prompt.replace(/\[([^\]]+)\]/g, '<span class="key">$1</span>'); } else pr.classList.add('hidden');
    $('crosshair').style.display = P.tps || P.mode === 'station' && P.station.type !== 'cannon' ? 'none' : 'block';
    // vignette
    this.vig = Math.max(0, this.vig - dt * 1.5);
    const low = P.hp < 35 ? (1 - P.hp / 35) * 0.5 * (0.7 + 0.3 * Math.sin(g.time * 5)) : 0;
    $('vignette').style.opacity = Math.max(this.vig, low);
    $('underwater').style.opacity = g.underwater ? 1 : 0;
    const br = $('breath');
    if (P.underwaterTime > 3) { br.style.display = 'block'; br.firstChild.style.width = Math.max(0, 100 - P.underwaterTime / 25 * 100) + '%'; } else br.style.display = 'none';
    // objective (voyage) in the goal card when the tutorial isn't running
    if (!this._tut) {
      const st = g.quests.step();
      let obj = '', head = '';
      if (st) {
        head = '📜 ' + (g.quests.active?.title || 'Voyage');
        obj = st.text;
        if (st.kind === 'deliver' && st.deadline) { const rem = st.deadline - g.time; obj += rem > 0 ? ` (${Math.floor(rem / 60)}:${Math.floor(rem % 60).toString().padStart(2, '0')})` : ' (late)'; if (st.deliveredN) obj += ` ${st.deliveredN}/${st.cargo.length}`; }
      } else if (g.quests.event) { head = '☠ Fortress'; obj = g.quests.event.fort.name; }
      else if (S.tutorialDone && g.time < 600) { head = '⚓ Next'; obj = 'Get a voyage at an outpost stall'; }
      const card = $('goal');
      card.hidden = !obj;
      if (obj && $('goalt').textContent !== obj) { $('goalh').textContent = head; $('goalt').textContent = obj; $('goalk').innerHTML = ''; }
    }
    // keep highlights in sync with the selected item
    if (this.hl.slot) this.hotbar.querySelectorAll('.slot').forEach((el) => el.classList.toggle('hl', el.dataset.it === this.hl.slot && P.item !== this.hl.slot));
    this._targetArrow();
    this._drawCompass();
    this._shipPanel();
  }
  // golden arrow over the current target + edge-of-screen pointer when it's off-screen
  _targetArrow() {
    const g = this.game;
    const tg = (g.tutorial && g.tutorial.active ? g.tutorial.target() : null) || this._questPoint();
    if (!this.marker) {
      const m = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd040, depthTest: false, transparent: true, opacity: 0.95 });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 16), mat); cone.rotation.x = Math.PI; m.add(cone);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 10), mat); shaft.position.y = 0.85; m.add(shaft);
      m.renderOrder = 50; cone.renderOrder = 50; shaft.renderOrder = 50;
      g.scene.add(m);
      this.marker = m;
    }
    const el = $('tgt');
    if (!tg) { this.marker.visible = false; el.hidden = true; return; }
    const p = tg.isVector3 ? tg.clone() : new THREE.Vector3(tg.x, tg.y ?? 2, tg.z);
    if (!tg.isVector3 && tg.y === undefined) p.y = Math.max(2, g.world.terrainAt(p.x, p.z) + 3);
    const cam = g.camera;
    const dist = cam.position.distanceTo(p);
    const s = Math.max(0.7, Math.min(14, dist * 0.06));
    this.marker.visible = true;
    this.marker.position.copy(p).add(new THREE.Vector3(0, 0.6 * s + Math.sin(g.time * 4) * 0.25 * s, 0));
    this.marker.scale.setScalar(s);
    this.marker.rotation.y = g.time * 2;
    // screen projection
    const v = p.clone().project(cam);
    const behind = v.z > 1;
    const W = innerWidth, H = innerHeight;
    let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    const m = 60;
    const on = !behind && x > m && x < W - m && y > m && y < H - m;
    el.hidden = false;
    if (on) {
      el.className = 'on';
      el.style.left = x + 'px'; el.style.top = Math.max(m, y - 40) + 'px';
      $('tgta').style.transform = 'rotate(180deg)';
    } else {
      if (behind) { x = W - x; y = H - y; }
      // keep edge arrows in the open middle band, clear of the side columns and bottom controls
      const lr = $('lcol').getBoundingClientRect(), rr = $('rcol').getBoundingClientRect();
      const x0 = Math.min(W / 2 - 40, (lr.width ? lr.right : 0) + 28), x1 = Math.max(W / 2 + 40, (rr.width && rr.height ? rr.left : W) - 28);
      const y0 = 70, y1 = H - (g.touch ? 130 : 100);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      let dx = x - cx, dy = y - cy;
      if (behind && Math.abs(dy) < 1) dy = 1;
      const k = Math.min((x1 - x0) / 2 / Math.max(1e-3, Math.abs(dx)), (y1 - y0) / 2 / Math.max(1e-3, Math.abs(dy)));
      el.className = 'edge';
      el.style.left = cx + dx * k + 'px'; el.style.top = cy + dy * k + 'px';
      $('tgta').style.transform = `rotate(${Math.atan2(dx, -dy)}rad)`;
    }
    $('tgtd').textContent = dist > 6 ? Math.round(dist) + 'm' : '';
  }
  _questPoint() {
    const g = this.game, st = g.quests.step();
    if (st && st.kind === 'dig' && !st.riddle) { const p = g.player.worldPos(new THREE.Vector3()); if (Math.hypot(p.x - st.x, p.z - st.z) < 220) return new THREE.Vector3(st.x, g.world.terrainAt(st.x, st.z) + 2.5, st.z); }
    return null;
  }
  _drawCompass() {
    const g = this.game, c = this.compass, W = 640, H = 42;
    c.clearRect(0, 0, W, H);
    const yaw = g.player.mode === 'station' && g.player.station.type === 'cannon' ? g.player.worldYaw() : -Math.atan2(g.cameraDir.x, -g.cameraDir.z) + Math.PI;
    const heading = Math.atan2(g.cameraDir.x, g.cameraDir.z); // 0 = +Z (south on our map), we define north = -Z
    const bearingOf = (dx, dz) => Math.atan2(dx, -dz); // 0 = north
    const camB = bearingOf(g.cameraDir.x, g.cameraDir.z);
    const fov = Math.PI * 0.75;
    const toX = (b) => { let d = b - camB; d = Math.atan2(Math.sin(d), Math.cos(d)); return W / 2 + (d / fov) * W; };
    c.font = '13px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let i = 0; i < 72; i++) {
      const b = (i / 72) * Math.PI * 2;
      const x = toX(b);
      if (x < 0 || x > W) continue;
      const major = i % 9 === 0;
      c.fillStyle = 'rgba(246,231,196,' + (major ? 1 : 0.5) + ')';
      if (major) { c.font = names[i / 9].length === 1 ? 'bold 17px Georgia' : '13px Georgia'; c.fillStyle = i === 0 ? '#ff8a6a' : '#f6e7c4'; c.fillText(names[i / 9], x, 15); }
      else c.fillRect(x - 0.5, 4, 1, i % 3 === 0 ? 8 : 4);
    }
    const P = g.player.worldPos(new THREE.Vector3());
    // islands nearby
    c.font = '11px Georgia';
    for (const I of g.world.islands) {
      const dx = I.x - P.x, dz = I.z - P.z, d = Math.hypot(dx, dz);
      if (d > 1400 || d < I.r) continue;
      const x = toX(bearingOf(dx, dz));
      if (x < 20 || x > W - 20) continue;
      c.fillStyle = 'rgba(246,231,196,0.55)';
      c.fillText(g.save.discovered.includes(I.id) ? I.name : '???', x, 33);
    }
    // enemies
    for (const a of g.aiShips) { if (a.ship.sinkingStarted) continue; const dx = a.ship.pos.x - P.x, dz = a.ship.pos.z - P.z; if (Math.hypot(dx, dz) > 700) continue; const x = toX(bearingOf(dx, dz)); c.fillStyle = a.F.passive ? '#7ab8f0' : '#ff5a4a'; c.beginPath(); c.arc(x, 28, 4, 0, 7); c.fill(); }
    // objective
    const tg = g.quests.target() || (g.tutorial && g.tutorial.target());
    if (tg) {
      const dx = tg.x - P.x, dz = tg.z - P.z, d = Math.hypot(dx, dz);
      const x = Math.max(8, Math.min(W - 8, toX(bearingOf(dx, dz))));
      c.fillStyle = tg.event ? '#7fffb0' : '#ffd040';
      c.beginPath(); c.moveTo(x, 26); c.lineTo(x - 7, 40); c.lineTo(x + 7, 40); c.fill();
      c.font = 'bold 11px Georgia'; c.fillText(Math.round(d) + 'm', x, 22 - 6 + 2);
    }
    c.fillStyle = '#ffd77a'; c.fillRect(W / 2 - 1, 0, 2, 8);
  }
  _shipPanel() {
    const g = this.game, P = g.player, el = $('shippanel');
    const s = P.ship || (P.station && P.station.ship);
    const show = !!s && s === g.playerShip;
    document.body.classList.toggle('aboard', show);
    if (!show) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const kn = Math.abs(s.speed) * 1.94;
    const atHelm = P.station?.type === 'helm';
    if (!this._wc) {
      el.innerHTML = `<div class="row"><b>${CLASSES[s.cls].name}</b><span id="sp_kn"></span></div>
        <canvas id="windcanvas" width="96" height="96"></canvas>
        <div class="row"><span>Sails</span><span id="sp_sail"></span></div><div class="bar"><div id="sp_sailb"></div></div>
        <div class="row"><span>Hold water</span><span id="sp_water"></span></div><div class="bar"><div id="sp_waterb" style="background:#3a9ac8"></div></div>
        <div class="row"><span id="sp_anchor"></span><span id="sp_holes"></span></div>
        <div class="row"><span id="sp_sup"></span></div>
        <div id="sp_help"></div>`;
      this._wc = $('windcanvas').getContext('2d');
    }
    $('sp_kn').textContent = kn.toFixed(1) + ' kn';
    $('sp_sail').textContent = Math.round(s.sail * 100) + '%' + (s.autoTrim ? ' (auto)' : '');
    $('sp_sailb').style.width = s.sail * 100 + '%';
    $('sp_water').textContent = Math.round(s.water * 100) + '%';
    $('sp_waterb').style.width = s.water * 100 + '%';
    $('sp_anchor').textContent = s.raisingAnchor ? '⚓ Raising...' : s.anchored ? '⚓ Anchored' : '⚓ Up';
    $('sp_holes').innerHTML = s.holes.length ? `<span style="color:#ff8a6a">🕳 ${s.holes.length} hole${s.holes.length > 1 ? 's' : ''}!</span>` : '✓ Hull sound';
    $('sp_sup').textContent = `⚫ ${s.supplies.cannonballs}  🪵 ${s.supplies.planks}  🍌 ${s.supplies.food}`;
    if (atHelm && g.touch) $('sp_help').innerHTML = 'Stick ↑↓ sails · ←→ steer';
    else $('sp_help').innerHTML = atHelm ? '<span class="key">A D</span> steer <span class="key">W S</span> sails <span class="key">X</span> anchor <span class="key">E</span> leave' : '';
    // wind dial: ship-relative
    const c = this._wc;
    c.clearRect(0, 0, 96, 96);
    c.strokeStyle = 'rgba(214,170,90,.7)'; c.lineWidth = 2; c.beginPath(); c.arc(48, 48, 44, 0, 7); c.stroke();
    // ship (up = bow)
    c.fillStyle = '#c8a060'; c.beginPath(); c.moveTo(48, 22); c.quadraticCurveTo(60, 48, 54, 72); c.lineTo(42, 72); c.quadraticCurveTo(36, 48, 48, 22); c.fill();
    // sail yard
    c.strokeStyle = '#f6e7c4'; c.lineWidth = 3; c.beginPath(); const ya = s.trim * 0.6; c.moveTo(48 - Math.cos(ya) * 20, 46 - Math.sin(ya) * 20); c.lineTo(48 + Math.cos(ya) * 20, 46 + Math.sin(ya) * 20); c.stroke();
    // wind arrow
    const w = g.sky.wind;
    const wa = Math.atan2(w.x, w.y) - s.heading; // relative to bow
    c.save(); c.translate(48, 48); c.rotate(-wa + Math.PI);
    c.strokeStyle = '#8fd8ff'; c.fillStyle = '#8fd8ff'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, -40); c.lineTo(0, -16); c.stroke();
    c.beginPath(); c.moveTo(0, -12); c.lineTo(-6, -22); c.lineTo(6, -22); c.fill();
    c.restore();
    c.fillStyle = s.windEff > 0.75 ? '#8f8' : s.windEff > 0.5 ? '#fd8' : '#f88';
    c.font = '11px Georgia'; c.textAlign = 'center'; c.fillText(Math.round((s.windEff || 0) * 100) + '%', 48, 92);
  }

  // ---------------------------------------------------------------- menus
  open(html, onClose) {
    const m = $('menu');
    m.innerHTML = `<div class="panel">${html}</div>`;
    m.classList.remove('hidden');
    this.menuOpen = true;
    this._onClose = onClose;
    this.game.input.unlock();
    this.game.onMenu(true);
    m.querySelectorAll('.btn').forEach((b) => b.addEventListener('mouseenter', () => this.game.audio.play('click', null, 0.3)));
    return m;
  }
  close() {
    if (!this.menuOpen) return;
    $('menu').classList.add('hidden');
    this.menuOpen = false;
    if (this._onClose) this._onClose();
    this.game.onMenu(false);
    this.game.input.lock();
    if (!this.game.touch && !this.game.input.lockFailed) setTimeout(() => { if (!this.game.input.locked && !this.menuOpen) document.getElementById('clickhint')?.classList.remove('hidden'); }, 400);
  }
  bind(sel, fn) { const m = $('menu'); m.querySelectorAll(sel).forEach((el) => el.addEventListener('click', (e) => { this.game.audio.play('click'); fn(el, e); })); }

  pause() {
    const g = this.game;
    const s = g.settings;
    this.open(`<h1>⚓ Paused</h1>
      <div><span class="btn" id="m_resume">Resume</span><span class="btn" id="m_log">Voyage Log</span><span class="btn" id="m_map">Map</span><span class="btn" id="m_lantern">🏮 Lantern</span><span class="btn" id="m_dance">♪ Dance</span>${g.tutorial && g.tutorial.active ? '<span class="btn" id="m_skip">Skip Tutorial</span>' : ''}</div>
      <h3>Settings</h3>
      <table class="ctl">
      <tr><td>Master volume</td><td><input type="range" id="s_vol" min="0" max="1" step="0.05" value="${g.audio.vol.master}"></td></tr>
      <tr><td>Music volume</td><td><input type="range" id="s_mus" min="0" max="1" step="0.05" value="${g.audio.vol.music}"></td></tr>
      <tr><td>Mouse sensitivity</td><td><input type="range" id="s_sens" min="0.3" max="2.5" step="0.05" value="${g.input.sensitivity}"></td></tr>
      <tr><td>Field of view</td><td><input type="range" id="s_fov" min="60" max="100" step="1" value="${s.fov}"></td></tr>
      <tr><td>${g.touch ? 'Look sensitivity (touch)' : ''}</td><td>${g.touch ? `<input type="range" id="s_tsens" min="0.4" max="2.5" step="0.05" value="${g.input.touchSens}">` : ''}</td></tr>
      <tr><td>Graphics quality</td><td><select id="s_q"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></td></tr>
      <tr><td>Difficulty</td><td><select id="s_diff"><option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option></select></td></tr>
      <tr><td>Cannon aim guide</td><td><select id="s_aim"><option value="1">Always</option><option value="0">Only while aiming (RMB)</option></select></td></tr>
      <tr><td>Invert mouse Y</td><td><select id="s_inv"><option value="0">No</option><option value="1">Yes</option></select></td></tr>
      </table>
      <h3>Controls</h3>
      ${g.touch ? `<table class="ctl"><tr><td>Left side: move stick (push fully to run)</td><td>Right side: swipe to look</td></tr><tr><td><span class="key">⚔</span> attack / use tool</td><td><span class="key">◎</span> aim / block</td></tr><tr><td><span class="key">✋</span> interact (label shows what)</td><td>Tap hotbar to switch tools</td></tr><tr><td>At the wheel: stick ↑↓ sails, ←→ steer</td><td>Top bar: map, log, view, lantern, dance, fullscreen</td></tr></table>` : ''}
      <table class="ctl"${g.touch ? ' hidden' : ''}>
      <tr><td><span class="key">W A S D</span> Move</td><td><span class="key">Shift</span> Sprint</td><td><span class="key">Space</span> Jump</td></tr>
      <tr><td><span class="key">E</span> Interact / pick up</td><td><span class="key">1</span>–<span class="key">7</span> Tools</td><td><span class="key">LMB</span>/<span class="key">RMB</span> Use / aim / block</td></tr>
      <tr><td><span class="key">V</span> Third person</td><td><span class="key">L</span> Lantern</td><td><span class="key">M</span> Map &nbsp;<span class="key">Tab</span> Log</td></tr>
      <tr><td><span class="key">G</span> Emote (dance)</td><td><span class="key">C</span> Dive</td><td><span class="key">R</span> Reload</td></tr>
      </table>
      <div style="margin-top:12px"><span class="btn" id="m_reset">Reset Progress</span></div>`);
    $('s_q').value = s.quality; $('s_diff').value = s.difficulty; $('s_aim').value = s.aimAssist ? '1' : '0'; $('s_inv').value = g.input.invertY ? '1' : '0';
    this.bind('#m_resume', () => this.close());
    this.bind('#m_lantern', () => { g.player.lantern = !g.player.lantern; this.close(); });
    this.bind('#m_dance', () => { this.close(); g.playEmote(['dance1', 'dance2', 'jig'][Math.floor(Math.random() * 3)]); });
    this.bind('#m_log', () => this.log());
    this.bind('#m_map', () => this.map());
    this.bind('#m_skip', () => { g.tutorial.skip(); this.close(); });
    this.bind('#m_reset', (el) => { if (el.dataset.armed) g.resetSave(); else { el.dataset.armed = '1'; el.textContent = 'Tap again to erase ALL progress'; el.style.borderColor = '#e05040'; } });
    const on = (id, fn) => $(id).addEventListener('input', (e) => fn(e.target.value));
    on('s_vol', (v) => { g.audio.vol.master = +v; g.audio._applyVol(); g.saveSettings(); });
    on('s_mus', (v) => { g.audio.vol.music = +v; g.audio._applyVol(); g.saveSettings(); });
    on('s_sens', (v) => { g.input.sensitivity = +v; g.saveSettings(); });
    on('s_fov', (v) => { s.fov = +v; g.saveSettings(); });
    if ($('s_tsens')) on('s_tsens', (v) => { g.input.touchSens = +v; s.touchSens = +v; g.saveSettings(); });
    $('s_q').addEventListener('change', (e) => { s.quality = e.target.value; g.applyQuality(); g.saveSettings(); });
    $('s_diff').addEventListener('change', (e) => { s.difficulty = e.target.value; g.saveSettings(); });
    $('s_aim').addEventListener('change', (e) => { s.aimAssist = e.target.value === '1'; g.saveSettings(); });
    $('s_inv').addEventListener('change', (e) => { g.input.invertY = e.target.value === '1'; g.saveSettings(); });
  }

  log() {
    const g = this.game, S = g.save, q = g.quests;
    const v = q.active;
    const fac = Object.keys(FACTIONS).map((f) => { const L = levelInfo(S.rep[f] || 0); return `<div class="card"><h4 style="color:${FACTIONS[f].color}">${FACTIONS[f].icon} ${FACTIONS[f].name}</h4><div class="row2"><span>Rank ${L.level}</span><span>${L.level >= 50 ? 'MAX' : fmt(L.cur) + ' / ' + fmt(L.need)}</span></div><div class="xp"><div style="width:${L.level >= 50 ? 100 : L.cur / L.need * 100}%;background:${FACTIONS[f].color}"></div></div><p>${FACTIONS[f].desc}</p></div>`; }).join('');
    const steps = v ? v.steps.map((s, i) => `<div style="opacity:${s.done ? 0.5 : 1}">${s.done ? '✔' : i === v.stepIdx ? '➤' : '•'} ${s.text}</div>`).join('') : '<i>No active voyage. Visit a trading company at any outpost.</i>';
    const comm = COMMENDATIONS.map((c) => { const done = S.commendations.includes(c.id); const cur = Math.min(c.n, g.stats[c.stat] || (c.stat === 'discovered' ? S.discovered.length : 0)); return `<div class="card ${done ? 'owned' : ''}"><h4>${done ? '🏅' : '○'} ${c.name}</h4><p>${c.desc}</p><div class="xp"><div style="width:${cur / c.n * 100}%;background:#d8b050"></div></div><p>${fmt(cur)} / ${fmt(c.n)} · ${fmt(c.gold)}g</p></div>`; }).join('');
    const legendProg = ['gilded', 'bones', 'traders'].map((f) => Math.min(LEGEND_REQ, levelInfo(S.rep[f] || 0).level)).reduce((a, b) => a + b, 0) / (LEGEND_REQ * 3);
    this.open(`<h1>📜 Captain's Log</h1>
      <h3>Current Voyage ${v ? '— ' + v.title : ''}</h3>${steps}${v ? '<div><span class="btn small" id="l_ab">Abandon voyage</span></div>' : ''}
      <h3>Trading Companies</h3><div class="list">${fac}</div>
      <h3>Path to Legend ${S.legend ? '— ✨ Legend of the Tides ✨' : ''}</h3><div class="xp" style="height:14px"><div style="width:${legendProg * 100}%;background:linear-gradient(90deg,#ffd040,#ff8a3a)"></div></div><p style="font-size:14px">Reach rank ${LEGEND_REQ} with all three companies to unlock the Legendary Voyage.</p>
      <h3>Commendations (${S.commendations.length}/${COMMENDATIONS.length})</h3><div class="list">${comm}</div>
      <div style="margin-top:12px"><span class="btn" id="l_close">Close</span></div>`);
    this.bind('#l_close', () => this.close());
    this.bind('#l_ab', () => { g.quests.abandon(); this.log(); });
  }

  map() {
    const g = this.game, W = g.world;
    if (!this.mapCanvas) this.mapBase = W.makeMapCanvas(1024);
    this.open(`<h1>🗺 Chart of the Shattered Isles</h1><canvas id="mapcanvas" width="1024" height="1024"></canvas><div style="text-align:center"><span class="btn" id="mp_close">Close</span></div>`);
    const c = $('mapcanvas').getContext('2d');
    c.drawImage(this.mapBase, 0, 0);
    const toM = (x, z) => [(x / WORLD_SIZE + 0.5) * 1024, (z / WORLD_SIZE + 0.5) * 1024];
    c.textAlign = 'center';
    for (const I of W.islands) {
      const [x, y] = toM(I.x, I.z);
      const known = g.save.discovered.includes(I.id);
      c.font = I.type === 'outpost' ? 'bold 15px Georgia' : '13px Georgia';
      c.fillStyle = 'rgba(40,24,8,.9)';
      c.fillText(known ? I.name : '???', x, y - I.r / WORLD_SIZE * 1024 - 6);
      if (I.type === 'outpost' && known) { c.fillStyle = '#7a3a10'; c.fillText('⚓', x, y + 5); }
      if (I.type === 'fort' && known) { c.fillStyle = '#3a3a3a'; c.fillText('☠', x, y + 5); }
    }
    const tg = g.quests.target();
    const st = g.quests.step();
    if (st && st.kind === 'dig' && !st.riddle) { const [x, y] = toM(st.x, st.z); c.strokeStyle = '#b01010'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 8, y - 8); c.lineTo(x + 8, y + 8); c.moveTo(x + 8, y - 8); c.lineTo(x - 8, y + 8); c.stroke(); }
    else if (tg) { const [x, y] = toM(tg.x, tg.z); c.strokeStyle = '#b01010'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 18, 0, 7); c.stroke(); }
    if (g.quests.event) { const [x, y] = toM(g.quests.event.fort.x, g.quests.event.fort.z); c.fillStyle = 'rgba(60,255,160,.5)'; c.beginPath(); c.arc(x, y, 20, 0, 7); c.fill(); }
    if (g.playerShip) { const [x, y] = toM(g.playerShip.pos.x, g.playerShip.pos.z); c.fillStyle = '#2a4a8a'; c.font = 'bold 18px Georgia'; c.fillText('⛵', x, y + 6); }
    const p = g.player.worldPos(new THREE.Vector3());
    const [px, py] = toM(p.x, p.z);
    c.save(); c.translate(px, py); c.rotate(-g.player.worldYaw() + Math.PI); c.fillStyle = '#d02020'; c.beginPath(); c.moveTo(0, -10); c.lineTo(6, 7); c.lineTo(-6, 7); c.fill(); c.restore();
    for (const a of g.aiShips) { if (a.ship.sinkingStarted) continue; if (a.ship.pos.distanceTo(p) > 600) continue; const [x, y] = toM(a.ship.pos.x, a.ship.pos.z); c.fillStyle = '#a01010'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
    c.font = 'italic 16px Georgia'; c.fillStyle = 'rgba(40,24,8,.8)'; c.fillText('N', 1000, 30); c.fillText('▲', 1000, 16);
    this.bind('#mp_close', () => this.close());
  }

  // ---------------------------------------------------------------- vendors
  vendor(role, outpost) {
    const g = this.game, S = g.save, P = g.player;
    if (['gilded', 'bones', 'traders'].includes(role)) return this._company(role, outpost);
    if (role === 'shipwright') return this._shipwright(outpost);
    if (role === 'outfitter') return this._outfitter();
    if (role === 'armory') return this._armory();
    if (role === 'tavern') return this._tavern();
  }
  _company(f, outpost) {
    const g = this.game, S = g.save, P = g.player, q = g.quests;
    const F = FACTIONS[f];
    const L = levelInfo(S.rep[f] || 0);
    const offers = q.offersFor(outpost, f);
    const carrying = P.carrying ? LOOT[P.carrying.key] : null;
    const shipLoot = g.lootMgr.items.filter((it) => it.state === 'ship' && it.ship === g.playerShip && LOOT[it.key].faction === f);
    let html = `<h1 style="color:${F.color}">${F.icon} ${F.name}</h1><p>${F.desc}</p>
      <div class="row2"><span>Rank ${L.level}</span><span>${L.level >= 50 ? 'MAX RANK' : fmt(L.cur) + ' / ' + fmt(L.need) + ' rep'}</span></div><div class="xp"><div style="width:${L.level >= 50 ? 100 : L.cur / L.need * 100}%;background:${F.color}"></div></div>`;
    if (carrying) html += `<h3>Sell</h3><div class="card"><h4>${carrying.name}</h4>${carrying.faction === f ? `<span class="btn" id="v_sell">Sell (${fmt(Math.round(carrying.gold * (1 + L.level * 0.03)))} gold)</span>` : `<p>The ${F.name} doesn't buy that. Try the ${carrying.faction ? FACTIONS[carrying.faction].name : 'nobody'}.</p>`}</div>`;
    if (shipLoot.length) html += `<p style="font-size:14px;opacity:.85">You have ${shipLoot.length} item(s) for us aboard your ship — carry them here to sell.</p>`;
    html += `<h3>Voyages</h3>`;
    if (q.active) html += `<p><i>You're on a voyage: ${q.active.title}. Finish or abandon it (Tab) first.</i></p>`;
    html += `<div class="list">${offers.map((v, i) => `<div class="card"><h4>${'★'.repeat(v.grade)} ${v.title}</h4><p>${v.desc}</p><span class="btn small ${q.active ? 'dis' : ''}" data-v="${i}">${v.price ? 'Buy (' + v.price + 'g)' : 'Accept'}</span></div>`).join('')}</div>`;
    if (f === 'gilded' && q.legendReady() && !S.legend) html += `<h3 style="color:#ffc040">Legendary Voyage</h3><div class="card"><h4>✨ The Drowned Crown</h4><p>Face the Drowned King in his sunken fortress. Glory, gold and the title of Legend await.</p><span class="btn" id="v_legend">Begin the Legend</span></div>`;
    html += `<div style="margin-top:12px"><span class="btn" id="v_close">Farewell</span></div>`;
    this.open(html);
    this.bind('#v_close', () => this.close());
    this.bind('#v_sell', () => { const it = P.carrying; const r = q.sell(it, f); if (r === true) { P.carrying = null; g.lootMgr.remove(it); g.fx.coins(P.worldPos(new THREE.Vector3()).setY(P.worldPos(new THREE.Vector3()).y + 1.5), 30); g.maybeMidgameAd(); } this._company(f, outpost); });
    this.bind('[data-v]', (el) => { if (q.accept(offers[+el.dataset.v])) this.close(); });
    this.bind('#v_legend', () => { q.startLegendary(); this.close(); });
    g.audio.setMood('tavern');
  }
  _shipwright(outpost) {
    const g = this.game, S = g.save, ps = g.playerShip;
    const cls = Object.keys(CLASSES).map((k) => { const owned = S.ships.includes(k); const cur = S.shipClass === k; return `<div class="card ${owned ? 'owned' : ''}"><h4>${CLASSES[k].name}</h4><p>${k === 'sloop' ? 'Nimble, 4 cannons. Easy to sail alone.' : k === 'brig' ? 'Two masts, 6 cannons, sturdier hull.' : 'Three masts, 8 cannons, a floating fortress.'}</p>${cur ? '<b>Current ship</b>' : owned ? `<span class="btn small" data-cls="${k}">Sail this ship</span>` : `<span class="btn small ${S.gold < SHIP_PRICES[k] ? 'dis' : ''}" data-buy="${k}">Buy ${fmt(SHIP_PRICES[k])}g</span>`}</div>`; }).join('');
    const upg = Object.keys(UPG).map((k) => { const lv = S.upgrades[k] || 0; const price = UPG[k][lv]; return `<div class="card"><h4>${{ hull: 'Reinforced Hull', sails: 'Fine Sailcloth', cannons: 'Bronze Cannons' }[k]} ${'◆'.repeat(lv)}${'◇'.repeat(3 - lv)}</h4><p>${{ hull: 'Fewer, smaller leaks when hit.', sails: '+7% top speed per level.', cannons: '+20% damage, faster reload per level.' }[k]}</p>${price ? `<span class="btn small ${S.gold < price ? 'dis' : ''}" data-upg="${k}">Upgrade ${fmt(price)}g</span>` : '<b>Maxed</b>'}</div>`; }).join('');
    const sails = Object.keys(SAIL_COLORS).filter((k) => k !== 'gold' || (S.sails || []).includes('gold')).map((k) => { const owned = (S.sails || ['plain']).includes(k); return `<span class="btn small ${S.sail === k ? 'dis' : ''}" data-sail="${k}">${k[0].toUpperCase() + k.slice(1)} ${owned ? '' : '(' + fmt(SAIL_COLORS[k]) + 'g)'}</span>`; }).join('');
    const hulls = Object.keys(HULL_PAINTS).map((k) => { const owned = (S.hulls || ['default']).includes(k); return `<span class="btn small ${S.hull === k ? 'dis' : ''}" data-hull="${k}">${k === 'default' ? 'Ocean Blue' : k[0].toUpperCase() + k.slice(1)} ${owned ? '' : '(' + fmt(HULL_PAINTS[k]) + 'g)'}</span>`; }).join('');
    const crewMax = CLASSES[S.shipClass].crewMax;
    const crewPrice = 1500 + S.crew.length * 1500;
    this.open(`<h1>🔨 Shipwright</h1><p>"Fine timber and finer prices, captain."</p>
      <h3>Services</h3><span class="btn" id="w_fix">Repair & restock (${g.restockPrice()}g)</span>
      <span class="btn ${S.crew.length >= crewMax || S.gold < crewPrice ? 'dis' : ''}" id="w_crew">Hire crewmate (${fmt(crewPrice)}g) — ${S.crew.length}/${crewMax}</span>
      <h3>Ships</h3><div class="list">${cls}</div>
      <h3>Upgrades</h3><div class="list">${upg}</div>
      <h3>Sails</h3>${sails}<h3>Hull paint</h3>${hulls}
      <div style="margin-top:12px"><span class="btn" id="w_close">Farewell</span></div>`);
    this.bind('#w_close', () => this.close());
    this.bind('#w_fix', () => { g.restockShip(true); this._shipwright(outpost); });
    this.bind('#w_crew', () => { g.hireCrew(); this._shipwright(outpost); });
    this.bind('[data-buy]', (el) => { const k = el.dataset.buy; if (S.gold >= SHIP_PRICES[k]) { S.gold -= SHIP_PRICES[k]; S.ships.push(k); g.audio.play('coins'); this.banner('New Ship!', CLASSES[k].name + ' purchased'); g.changeShip(k, outpost); this._shipwright(outpost); } });
    this.bind('[data-cls]', (el) => { g.changeShip(el.dataset.cls, outpost); this._shipwright(outpost); });
    this.bind('[data-upg]', (el) => { const k = el.dataset.upg; const lv = S.upgrades[k] || 0; if (S.gold >= UPG[k][lv]) { S.gold -= UPG[k][lv]; S.upgrades[k] = lv + 1; ps.upgrades[k] = lv + 1; g.audio.play('coins'); g.saveGame(); } this._shipwright(outpost); });
    this.bind('[data-sail]', (el) => { const k = el.dataset.sail; S.sails = S.sails || ['plain']; if (!S.sails.includes(k)) { if (S.gold < SAIL_COLORS[k]) return; S.gold -= SAIL_COLORS[k]; S.sails.push(k); } S.sail = k; g.changeShip(S.shipClass, outpost, true); this._shipwright(outpost); });
    this.bind('[data-hull]', (el) => { const k = el.dataset.hull; S.hulls = S.hulls || ['default']; if (!S.hulls.includes(k)) { if (S.gold < HULL_PAINTS[k]) return; S.gold -= HULL_PAINTS[k]; S.hulls.push(k); } S.hull = k; g.changeShip(S.shipClass, outpost, true); this._shipwright(outpost); });
  }
  _outfitter() {
    const g = this.game, S = g.save;
    const req = (sk) => { const r = { Common: 0, Uncommon: 4, Rare: 10, Epic: 18, Legendary: 28 }[sk.rarity] || 0; return r; };
    const maxLvl = Math.max(...Object.keys(FACTIONS).map((f) => levelInfo(S.rep[f] || 0).level));
    const cards = SKINS.map((sk) => {
      const owned = S.skins.includes(sk.id);
      const lockR = req(sk) > maxLvl;
      const special = sk.unlock === 'legend';
      let btn;
      if (S.skin === sk.id) btn = '<b>Wearing</b>';
      else if (owned) btn = `<span class="btn small" data-wear="${sk.id}">Wear</span>`;
      else if (special) btn = '<i>Reward: Legend of the Tides</i>';
      else if (lockR) btn = `<i>Requires any company rank ${req(sk)}</i>`;
      else btn = `<span class="btn small ${S.gold < sk.cost ? 'dis' : ''}" data-buy="${sk.id}">Buy ${fmt(sk.cost)}g</span>`;
      return `<div class="card ${owned ? 'owned' : ''} ${lockR && !owned ? 'locked' : ''}"><h4>${sk.name}</h4><p class="rar-${sk.rarity}">${sk.rarity} · ${sk.body.arch}</p>${btn}</div>`;
    }).join('');
    this.open(`<h1>🎩 Outfitter</h1><p>"Every scallywag deserves to look the part." Press <span class="key">V</span> after changing to admire yourself.</p><p>Collected ${S.skins.length} / ${SKINS.length}</p><div class="list">${cards}</div><div style="margin-top:12px"><span class="btn" id="o_close">Farewell</span></div>`);
    this.bind('#o_close', () => this.close());
    this.bind('[data-wear]', (el) => { g.setSkin(el.dataset.wear); this._outfitter(); });
    this.bind('[data-buy]', (el) => { const sk = SKINS.find((s) => s.id === el.dataset.buy); if (S.gold >= sk.cost) { S.gold -= sk.cost; S.skins.push(sk.id); g.audio.play('coins'); g.setSkin(sk.id); g.saveGame(); } this._outfitter(); });
  }
  _armory() {
    const g = this.game, S = g.save, P = g.player;
    const wl = S.weaponLvl || 0;
    const wp = [3000, 8000, 16000, 30000][wl];
    this.open(`<h1>⚔ Armory</h1><p>"Sharp steel and dry powder."</p>
      <div class="list">
        <div class="card"><h4>Weapon Mastery ${'◆'.repeat(wl)}${'◇'.repeat(4 - wl)}</h4><p>+15% cutlass & flintlock damage per level.</p>${wp ? `<span class="btn small ${S.gold < wp ? 'dis' : ''}" id="a_w">Upgrade ${fmt(wp)}g</span>` : '<b>Maxed</b>'}</div>
        <div class="card"><h4>Shot pouch</h4><p>+15 pistol shot (carrying ${P.stock.ammo}).</p><span class="btn small ${S.gold < 80 ? 'dis' : ''}" id="a_ammo">Buy 80g</span></div>
        <div class="card"><h4>Bananas</h4><p>+3 bananas (heal 50 each).</p><span class="btn small ${S.gold < 60 ? 'dis' : ''}" id="a_food">Buy 60g</span></div>
        <div class="card"><h4>Planks</h4><p>+5 planks for patching holes.</p><span class="btn small ${S.gold < 60 ? 'dis' : ''}" id="a_planks">Buy 60g</span></div>
        <div class="card"><h4>Toughness ${'◆'.repeat(S.hpLvl || 0)}${'◇'.repeat(3 - (S.hpLvl || 0))}</h4><p>+25 max health per level.</p>${(S.hpLvl || 0) < 3 ? `<span class="btn small ${S.gold < [2500, 6000, 12000][S.hpLvl || 0] ? 'dis' : ''}" id="a_hp">Train ${fmt([2500, 6000, 12000][S.hpLvl || 0])}g</span>` : '<b>Maxed</b>'}</div>
      </div><div style="margin-top:12px"><span class="btn" id="a_close">Farewell</span></div>`);
    this.bind('#a_close', () => this.close());
    this.bind('#a_w', () => { if (S.gold >= wp) { S.gold -= wp; S.weaponLvl = wl + 1; g.audio.play('coins'); } this._armory(); });
    this.bind('#a_ammo', () => { if (S.gold >= 80) { S.gold -= 80; P.stock.ammo += 15; g.audio.play('coins'); } this._armory(); });
    this.bind('#a_food', () => { if (S.gold >= 60) { S.gold -= 60; P.stock.food += 3; g.audio.play('coins'); } this._armory(); });
    this.bind('#a_planks', () => { if (S.gold >= 60) { S.gold -= 60; P.stock.planks += 5; g.audio.play('coins'); } this._armory(); });
    this.bind('#a_hp', () => { const c = [2500, 6000, 12000][S.hpLvl || 0]; if (S.gold >= c) { S.gold -= c; S.hpLvl = (S.hpLvl || 0) + 1; P.maxHp = 100 + S.hpLvl * 25; P.hp = P.maxHp; g.audio.play('coins'); } this._armory(); });
  }
  _tavern() {
    const g = this.game, S = g.save, P = g.player;
    const rumor = RUMORS[Math.floor(Math.random() * RUMORS.length)];
    this.open(`<h1>🍺 The Salty Tankard</h1><p>"Pull up a barrel, sailor."</p>
      <div class="card"><h4>Overheard rumour</h4><p><i>"${rumor}"</i></p></div>
      <div class="list" style="margin-top:10px">
        <div class="card"><h4>Tankard of Grog</h4><p>On the house! Warning: may cause wobbling.</p><span class="btn small" id="t_grog">Drink</span></div>
        <div class="card"><h4>Hearty Stew</h4><p>Fully restores health.</p><span class="btn small ${S.gold < 30 ? 'dis' : ''}" id="t_stew">30g</span></div>
        <div class="card"><h4>Rest a while</h4><p>Sleep until ${g.sky.isNight() ? 'morning' : 'nightfall'}.</p><span class="btn small" id="t_rest">Rest</span></div>
        <div class="card"><h4>Sea Shanty</h4><p>Ask the crowd to strike up a tune (and dance with <span class="key">G</span>).</p><span class="btn small" id="t_music">Play</span></div>
      </div><div style="margin-top:12px"><span class="btn" id="t_close">Farewell</span></div>`);
    g.audio.setMood('tavern');
    this.bind('#t_close', () => this.close());
    this.bind('#t_grog', () => { this.close(); g.drinkGrog(); });
    this.bind('#t_stew', () => { if (S.gold >= 30) { S.gold -= 30; P.hp = P.maxHp; g.audio.play('eat'); } this._tavern(); });
    this.bind('#t_rest', () => { const tod = g.sky.tod; g.sky.setTimeOfDay(g.sky.isNight() ? 0.3 : 0.8); this.close(); this.banner('You wake rested', g.sky.isNight() ? 'Night has fallen.' : 'A new day dawns.'); });
    this.bind('#t_music', () => { g.audio.setMood('tavern'); this.close(); g.player.tps = true; g.playEmote('jig'); });
  }
  showVictory() {
    const g = this.game;
    this.open(`<h1 style="text-align:center;font-size:60px">✨ Legend of the Tides ✨</h1>
      <p style="text-align:center;font-size:20px">The Drowned King is no more. Your name will be sung in every tavern from Driftwood Landing to the Ember Reaches.</p>
      <p style="text-align:center">Unlocked: <b class="rar-Legendary">Bonebound</b> outfit · <b class="rar-Legendary">Golden Sails</b> · 20,000 gold commendation</p>
      <p style="text-align:center;opacity:.85">The seas are still yours — keep ranking up all three companies to 50 and collect every outfit.</p>
      <div style="text-align:center"><span class="btn" id="vic_close">Sail On</span></div>`);
    this.bind('#vic_close', () => this.close());
  }
}
