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
      <div id="topmid"><div id="banner"><h2 id="banh"></h2><p id="banp"></p></div><div id="toasts"></div></div>
      <div id="crosshair"></div><div id="hitmark"></div>
      <div id="tgt" hidden><div id="tgta">▲</div><span id="tgtd"></span></div>
      <div id="prompt" class="hidden"></div>
      <div id="breath"><div></div></div>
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
    this.mapBase = null;
    this.hl = { slot: null, btn: [] };
    this._initMenu();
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
    const b = $('banner');
    b.classList.remove('out'); b.classList.add('show');
    clearTimeout(this._bt); clearTimeout(this._bt2);
    this._bt = setTimeout(() => { b.classList.add('out'); this._bt2 = setTimeout(() => b.classList.remove('show', 'out'), 500); }, ms);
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
      const tm = $('topmid').getBoundingClientRect();
      const y0 = Math.max(70, tm.height ? tm.bottom + 26 : 0), y1 = H - (g.touch ? 130 : 100);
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
      el.innerHTML = `<div class="row"><b id="sp_name"></b><span id="sp_kn"></span></div>
        <div class="sp-main"><canvas id="windcanvas" width="96" height="96"></canvas><div class="sp-stats">
          <div class="row"><span>Sails</span><span id="sp_sail"></span></div><div class="bar"><div id="sp_sailb"></div></div>
          <div class="row"><span>Water</span><span id="sp_water"></span></div><div class="bar"><div id="sp_waterb" style="background:#3a9ac8"></div></div>
        </div></div>
        <div class="row sp-status"><span id="sp_anchor"></span><span id="sp_holes"></span></div>
        <div class="row sp-sup"><span id="sp_sup"></span></div>
        <div id="sp_help"></div>`;
      this._wc = $('windcanvas').getContext('2d');
    }
    $('sp_name').textContent = CLASSES[s.cls].name;
    $('sp_kn').textContent = kn.toFixed(1) + ' kn';
    $('sp_sail').textContent = (s.autoTrim ? 'auto ' : '') + Math.round(s.sail * 100) + '%';
    $('sp_sailb').style.width = s.sail * 100 + '%';
    $('sp_water').textContent = Math.round(s.water * 100) + '%';
    $('sp_waterb').style.width = s.water * 100 + '%';
    $('sp_anchor').textContent = s.raisingAnchor ? '⚓ Raising…' : s.anchored ? '⚓ Down' : '⚓ Up';
    $('sp_holes').innerHTML = s.holes.length ? `<span style="color:#ff8a6a">🕳 ${s.holes.length} hole${s.holes.length > 1 ? 's' : ''}!</span>` : '✓ Hull OK';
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
  // Every menu is a fixed-size "sheet": header, optional tabs, a paged grid and a footer.
  // Pages are measured against the space that is actually available, so menus never scroll
  // (phones included): what does not fit goes on the next page (‹ › buttons or swipe).
  open(html, onClose) {
    const m = $('menu');
    m.innerHTML = `<div class="panel sheet">${html}</div>`;
    m.classList.remove('hidden');
    const was = this.menuOpen;
    this.menuOpen = true;
    this._onClose = onClose;
    this.game.input.unlock();
    if (!was) this.game.onMenu(true);
    return m;
  }
  close() {
    if (!this.menuOpen) return;
    $('menu').classList.add('hidden');
    $('menu').innerHTML = '';
    this.menuOpen = false;
    this._sheet = null;
    this.game.saveGame(); // shops and settings change progress: persist on the way out
    if (this._onClose) this._onClose();
    this.game.onMenu(false);
    this.game.input.lock();
    if (!this.game.touch && !this.game.input.lockFailed) setTimeout(() => { if (!this.game.input.locked && !this.menuOpen) document.getElementById('clickhint')?.classList.remove('hidden'); }, 400);
  }
  _initMenu() {
    const menu = $('menu');
    this._acts = {}; this._sets = {};
    menu.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (!el || el.classList.contains('dis')) return;
      const a = el.dataset.act;
      this.game.audio.play('click');
      if (a === 'close') { this.close(); return; }
      if (a === 'prev' || a === 'next') { this.page(a === 'next' ? 1 : -1); return; }
      if (a === 'tab') { const s = this._sheet; if (s) { s.tab = el.dataset.tab; s.first = 0; s.rebuild(); } return; }
      const fn = this._acts[a];
      if (fn) fn(el);
    });
    const onSet = (e) => { const k = e.target.dataset && e.target.dataset.set; if (k && this._sets[k]) this._sets[k](e.target.value, e.target); };
    menu.addEventListener('input', onSet);
    menu.addEventListener('change', onSet);
    // swipe the page area left/right to turn pages
    menu.addEventListener('pointerdown', (e) => { if (e.target.closest('.sh-body') && !e.target.closest('input,select')) this._sw = { x: e.clientX, y: e.clientY }; else this._sw = null; });
    menu.addEventListener('pointerup', (e) => {
      const s = this._sw; this._sw = null;
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.page(dx < 0 ? 1 : -1);
    });
    addEventListener('resize', () => { if (!this.menuOpen || !this._sheet) return; clearTimeout(this._rsz); this._rsz = setTimeout(() => this._layoutSheet(), 120); });
  }
  // cfg: { key, title, sub, tabs:[{id,label,items:[html],kind,top,custom}], tab, act, set, foot:[{act,label,cls}], closeLabel, rebuild }
  sheet(cfg) {
    const prev = this._sheet;
    if (prev && this.menuOpen && prev.key === cfg.key) { if (cfg.tab == null) cfg.tab = prev.tab; cfg.first = prev.first; }
    const tabs = cfg.tabs.filter((t) => t.custom || t.items.length);
    const tab = tabs.find((t) => t.id === cfg.tab) || tabs[0];
    if (cfg.tab !== tab.id) cfg.first = 0;
    cfg.tab = tab.id;
    this._sheet = cfg; this._tab = tab;
    this._acts = cfg.act || {}; this._sets = cfg.set || {};
    const foot = (cfg.foot || []).map((b) => `<button class="btn ${b.cls || ''}" data-act="${b.act}">${b.label}</button>`).join('');
    this.open(`
      <div class="sh-head"><h1>${cfg.title}</h1>${cfg.gold === false ? '' : `<span class="sh-gold">⛃ ${fmt(this.game.save.gold)}</span>`}<button class="sh-x" data-act="close" aria-label="Close">✕</button></div>
      ${cfg.sub ? `<div class="sh-sub">${cfg.sub}</div>` : ''}
      ${tabs.length > 1 ? `<div class="sh-tabs">${tabs.map((t) => `<button class="sh-tab${t === tab ? ' on' : ''}" data-act="tab" data-tab="${t.id}">${t.label}</button>`).join('')}</div>` : ''}
      ${tab.top ? `<div class="sh-top">${tab.top}</div>` : ''}
      <div class="sh-body"><div class="sh-grid k-${tab.kind || 'card'}"></div></div>
      <div class="sh-foot"><button class="btn sh-close" data-act="close">${cfg.closeLabel || 'Close'}</button>${foot}<span class="sh-pager" hidden><button class="sh-pb" data-act="prev" aria-label="Previous page">‹</button><span class="sh-pg"></span><button class="sh-pb" data-act="next" aria-label="Next page">›</button></span></div>`, cfg.onClose);
    this._layoutSheet();
  }
  _layoutSheet() {
    const tab = this._tab, m = $('menu');
    const panel = m.querySelector('.sheet'), body = m.querySelector('.sh-body'), grid = m.querySelector('.sh-grid');
    if (!body || !tab) return;
    panel.classList.remove('fit');
    if (tab.custom) { tab.custom(body); return; }
    const items = tab.items;
    const W = body.clientWidth, H = body.clientHeight;
    const gap = parseFloat(getComputedStyle(grid).rowGap) || 8;
    const kind = tab.kind || 'card';
    const minW = kind === 'card' && innerHeight <= 440 ? 250 : ({ card: 210, row: 250, chip: 150, btn: 170, text: 100000 }[kind]) * (W < 660 ? 0.82 : 1);
    const cols = Math.max(1, Math.min(tab.cols || 99, items.length, Math.floor((W + gap) / (minW + gap))));
    grid.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
    // greedy pagination: render the remaining items and keep the whole rows that fit
    const pages = [];
    for (let s = 0; s < items.length;) {
      grid.innerHTML = items.slice(s).join('');
      let n = 0;
      for (const k of grid.children) { if (k.offsetTop + k.offsetHeight <= H + 1) n++; else break; }
      n = Math.max(1, n);
      pages.push(s); s += n;
    }
    this._pages = pages.length ? pages : [0];
    const first = this._sheet.first || 0;
    let pi = 0;
    for (let i = 0; i < this._pages.length; i++) if (this._pages[i] <= first) pi = i;
    this._showPage(pi);
    if (this._pages.length <= 1) panel.classList.add('fit');
  }
  _showPage(pi) {
    const m = $('menu'), items = this._tab.items, pages = this._pages;
    pi = Math.max(0, Math.min(pages.length - 1, pi));
    this._page = pi; this._sheet.first = pages[pi];
    m.querySelector('.sh-grid').innerHTML = items.slice(pages[pi], pi + 1 < pages.length ? pages[pi + 1] : items.length).join('');
    const pager = m.querySelector('.sh-pager');
    pager.hidden = pages.length <= 1;
    m.querySelector('.sh-pg').textContent = `${pi + 1} / ${pages.length}`;
    const [pv, nx] = m.querySelectorAll('.sh-pb');
    pv.classList.toggle('dis', pi === 0); nx.classList.toggle('dis', pi === pages.length - 1);
  }
  page(d) { if (this.menuOpen && this._pages && !this._tab.custom) this._showPage(this._page + d); }

  // small builders
  _card(title, body, cta = '', cls = '') { return `<div class="card ${cls}"><h4>${title}</h4>${body ? `<p>${body}</p>` : ''}${cta ? `<div class="cta">${cta}</div>` : ''}</div>`; }
  _buy(act, price, label, extra = '') { const S = this.game.save; return `<button class="btn small ${S.gold < price ? 'dis' : ''}" data-act="${act}" ${extra}>${label} ${fmt(price)}g</button>`; }
  _row(label, ctl) { return `<div class="setrow"><span>${label}</span>${ctl}</div>`; }
  _rank(f) {
    const L = levelInfo(this.game.save.rep[f] || 0), F = FACTIONS[f];
    return `<div class="rank"><span style="color:${F.color}">Rank ${L.level}</span><div class="xp"><div style="width:${L.level >= 50 ? 100 : L.cur / L.need * 100}%;background:${F.color}"></div></div><span>${L.level >= 50 ? 'MAX' : fmt(L.cur) + ' / ' + fmt(L.need)}</span></div>`;
  }

  pause() {
    const g = this.game, s = g.settings, T = g.touch;
    const sel = (key, val, opts) => `<select data-set="${key}">${opts.map(([v, l]) => `<option value="${v}"${String(val) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const rng = (key, min, max, step, val) => `<input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${val}">`;
    const game = [
      `<button class="btn" data-act="resume">▶ Resume</button>`,
      `<button class="btn" data-act="map">🗺 Map</button>`,
      `<button class="btn" data-act="log">📜 Voyage log</button>`,
      `<button class="btn" data-act="lantern">🏮 Lantern</button>`,
      `<button class="btn" data-act="dance">♪ Dance</button>`,
      ...(g.tutorial && g.tutorial.active ? [`<button class="btn" data-act="skip">⏭ Skip tutorial</button>`] : []),
      `<button class="btn" data-act="reset">Reset progress</button>`,
    ];
    const settings = [
      this._row('Master volume', rng('vol', 0, 1, 0.05, g.audio.vol.master)),
      this._row('Music volume', rng('mus', 0, 1, 0.05, g.audio.vol.music)),
      T ? this._row('Look sensitivity', rng('tsens', 0.4, 2.5, 0.05, g.input.touchSens)) : this._row('Mouse sensitivity', rng('sens', 0.3, 2.5, 0.05, g.input.sensitivity)),
      this._row('Field of view', rng('fov', 60, 100, 1, s.fov)),
      this._row('Graphics', sel('q', s.quality, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])),
      this._row('Difficulty', sel('diff', s.difficulty, [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])),
      this._row('Cannon aim guide', sel('aim', s.aimAssist ? '1' : '0', [['1', 'Always'], ['0', 'While aiming']])),
      ...(T ? [] : [this._row('Invert mouse Y', sel('inv', g.input.invertY ? '1' : '0', [['0', 'No'], ['1', 'Yes']]))]),
    ];
    const K = (k) => `<span class="key">${k}</span>`;
    const controls = T ? [
      this._row('Move (push fully to run)', 'Left stick'), this._row('Look around', 'Swipe right side'),
      this._row('Attack / use tool', K('⚔')), this._row('Aim / block', K('◎')), this._row('Jump', K('⤒')),
      this._row('Interact (shows what)', K('✋')), this._row('Switch tools', 'Tap hotbar'),
      this._row('At the wheel', 'Stick ↑↓ sails, ←→ steer'), this._row('Map · log · view', '🗺 📜 👁'),
    ] : [
      this._row('Move · sprint · jump', K('WASD') + ' ' + K('Shift') + ' ' + K('Space')), this._row('Use · aim / block', K('LMB') + ' ' + K('RMB')),
      this._row('Interact / pick up', K('E')), this._row('Tools', K('1') + '–' + K('7')),
      this._row('At the wheel: steer · sails', K('A D') + ' ' + K('W S')), this._row('Trim · auto-trim · anchor', K('Q R') + ' ' + K('T') + ' ' + K('X')),
      this._row('Third person · lantern', K('V') + ' ' + K('L')), this._row('Map · log', K('M') + ' ' + K('Tab')),
      this._row('Dance · dive · reload', K('G') + ' ' + K('C') + ' ' + K('R')),
    ];
    this.sheet({
      key: 'pause', title: '⚓ Paused', closeLabel: 'Resume', rebuild: () => this.pause(),
      tabs: [{ id: 'game', label: 'Game', kind: 'btn', items: game }, { id: 'set', label: 'Settings', kind: 'row', items: settings }, { id: 'ctl', label: 'Controls', kind: 'row', items: controls }],
      act: {
        resume: () => this.close(), map: () => this.map(), log: () => this.log(),
        lantern: () => { g.player.lantern = !g.player.lantern; this.close(); },
        dance: () => { this.close(); g.playEmote(['dance1', 'dance2', 'jig'][Math.floor(Math.random() * 3)]); },
        skip: () => { g.tutorial.skip(); this.close(); },
        reset: (el) => { if (el.dataset.armed) g.resetSave(); else { el.dataset.armed = '1'; el.textContent = 'Tap again: erase ALL'; el.style.borderColor = '#e05040'; } },
      },
      set: {
        vol: (v) => { g.audio.vol.master = +v; g.audio._applyVol(); g.saveSettings(); },
        mus: (v) => { g.audio.vol.music = +v; g.audio._applyVol(); g.saveSettings(); },
        sens: (v) => { g.input.sensitivity = +v; g.saveSettings(); },
        tsens: (v) => { g.input.touchSens = +v; s.touchSens = +v; g.saveSettings(); },
        fov: (v) => { s.fov = +v; g.saveSettings(); },
        q: (v) => { if (s.quality === v) return; s.quality = v; g.applyQuality(); g.saveSettings(); },
        diff: (v) => { s.difficulty = v; g.saveSettings(); },
        aim: (v) => { s.aimAssist = v === '1'; g.saveSettings(); },
        inv: (v) => { g.input.invertY = v === '1'; g.saveSettings(); },
      },
    });
  }

  log() {
    const g = this.game, S = g.save, q = g.quests;
    const v = q.active;
    const steps = v ? v.steps.map((s, i) => `<div class="setrow step${s.done ? ' done' : ''}"><span>${s.done ? '✔' : i === v.stepIdx ? '➤' : '•'} ${s.text}</span></div>`) : [`<div class="setrow"><span><i>No active voyage — visit a trading company at any outpost.</i></span></div>`];
    const fac = Object.keys(FACTIONS).map((f) => this._card(`<span style="color:${FACTIONS[f].color}">${FACTIONS[f].icon} ${FACTIONS[f].name}</span>`, FACTIONS[f].desc, this._rank(f)));
    const legendProg = ['gilded', 'bones', 'traders'].map((f) => Math.min(LEGEND_REQ, levelInfo(S.rep[f] || 0).level)).reduce((a, b) => a + b, 0) / (LEGEND_REQ * 3);
    fac.push(this._card(S.legend ? '✨ Legend of the Tides' : '✨ Path to Legend', `Reach rank ${LEGEND_REQ} with all three companies to unlock the Legendary Voyage.`, `<div class="xp" style="flex:1"><div style="width:${legendProg * 100}%;background:linear-gradient(90deg,#ffd040,#ff8a3a)"></div></div>`));
    const comm = COMMENDATIONS.map((c) => {
      const done = S.commendations.includes(c.id);
      const cur = Math.min(c.n, g.stats[c.stat] || (c.stat === 'discovered' ? S.discovered.length : 0));
      return this._card(`${done ? '🏅' : '○'} ${c.name}`, c.desc, `<div class="xp" style="flex:1"><div style="width:${cur / c.n * 100}%;background:#d8b050"></div></div><span class="mini">${fmt(cur)}/${fmt(c.n)} · ${fmt(c.gold)}g</span>`, done ? 'owned' : '');
    });
    this.sheet({
      key: 'log', title: "📜 Captain's Log", rebuild: () => this.log(),
      tabs: [
        { id: 'voy', label: 'Voyage', kind: 'row', cols: 1, top: v ? `<b class="gold">${v.title}</b>` : '', items: steps },
        { id: 'fac', label: 'Companies', kind: 'card', items: fac },
        { id: 'com', label: `Commendations ${S.commendations.length}/${COMMENDATIONS.length}`, kind: 'card', items: comm },
      ],
      foot: v ? [{ act: 'abandon', label: 'Abandon voyage' }] : [],
      act: { abandon: () => { q.abandon(); this.log(); } },
    });
  }

  map() {
    const g = this.game, W = g.world;
    if (!this.mapBase) this.mapBase = W.makeMapCanvas(1024);
    this.sheet({
      key: 'map', title: '🗺 Chart of the Shattered Isles', rebuild: () => this.map(),
      tabs: [{ id: 'map', custom: (body) => {
        const side = Math.max(120, Math.floor(Math.min(body.clientWidth, body.clientHeight)) - 6);
        const px = Math.min(2048, Math.round(side * Math.min(2, devicePixelRatio || 1)));
        body.innerHTML = `<canvas id="mapcanvas" width="${px}" height="${px}" style="width:${side}px;height:${side}px"></canvas>`;
        this._drawMap($('mapcanvas').getContext('2d'), px, px / side);
      } }],
    });
  }
  // size: canvas pixels; dpr: canvas pixels per CSS pixel (labels stay readable on small maps)
  _drawMap(c, size, dpr) {
    const g = this.game, W = g.world;
    c.drawImage(this.mapBase, 0, 0, size, size);
    const k = size / 1024;
    c.save(); c.scale(k, k);
    const toM = (x, z) => [(x / WORLD_SIZE + 0.5) * 1024, (z / WORLD_SIZE + 0.5) * 1024];
    const small = size / dpr < 520; // CSS size of the map
    const fs = (n) => Math.max(n, (small ? 10 : 11) * dpr / k); // font size in map units, at least ~10-11 CSS px
    c.textAlign = 'center';
    for (const I of W.islands) {
      const [x, y] = toM(I.x, I.z);
      const known = g.save.discovered.includes(I.id);
      if (!known && small) continue; // unexplored names would only be clutter on a small chart
      c.font = `${I.type === 'outpost' ? 'bold ' : ''}${fs(I.type === 'outpost' ? 17 : 15)}px Georgia`;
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
    if (g.playerShip) { const [x, y] = toM(g.playerShip.pos.x, g.playerShip.pos.z); c.fillStyle = '#2a4a8a'; c.font = `bold ${fs(20)}px Georgia`; c.fillText('⛵', x, y + fs(20) * 0.3); }
    const p = g.player.worldPos(new THREE.Vector3());
    const [px, py] = toM(p.x, p.z);
    c.save(); c.translate(px, py); c.rotate(-g.player.worldYaw() + Math.PI); c.scale(fs(12) / 12, fs(12) / 12); c.fillStyle = '#d02020'; c.beginPath(); c.moveTo(0, -12); c.lineTo(7, 8); c.lineTo(-7, 8); c.fill(); c.restore();
    for (const a of g.aiShips) { if (a.ship.sinkingStarted) continue; if (a.ship.pos.distanceTo(p) > 600) continue; const [x, y] = toM(a.ship.pos.x, a.ship.pos.z); c.fillStyle = '#a01010'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
    c.font = `italic ${fs(18)}px Georgia`; c.fillStyle = 'rgba(40,24,8,.8)'; c.fillText('N', 990, 20 + fs(18) * 1.6); c.fillText('▲', 990, 12 + fs(18) * 0.6);
    c.restore();
  }

  // ---------------------------------------------------------------- vendors
  vendor(role, outpost) {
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
    const items = [];
    if (carrying) items.push(carrying.faction === f
      ? this._card('💰 Sell: ' + carrying.name, 'Hand it over for gold and reputation.', `<button class="btn small" data-act="sell">Sell ${fmt(Math.round(carrying.gold * (1 + L.level * 0.03)))}g</button>`, 'owned')
      : this._card(carrying.name, `We don't buy that. Try the ${carrying.faction ? FACTIONS[carrying.faction].name : 'nobody'}.`));
    if (shipLoot.length) items.push(this._card(`⛵ ${shipLoot.length} item(s) aboard`, 'Carry them here from your ship to sell them.'));
    if (q.active) items.push(this._card('On a voyage', `Finish or abandon "${q.active.title}" (Log) before taking another.`));
    offers.forEach((v, i) => items.push(this._card(`${'★'.repeat(v.grade)} ${v.title}`, v.desc, `<button class="btn small ${q.active ? 'dis' : ''}" data-act="accept" data-i="${i}">${v.price ? 'Buy ' + fmt(v.price) + 'g' : 'Accept'}</button>`)));
    if (f === 'gilded' && q.legendReady() && !S.legend) items.push(this._card('✨ The Drowned Crown', 'Face the Drowned King in his sunken fortress.', `<button class="btn small" data-act="legend">Begin the Legend</button>`, 'owned'));
    this.sheet({
      key: 'co_' + f, title: `<span style="color:${F.color}">${F.icon} ${F.name}</span>`, sub: F.desc, closeLabel: 'Farewell', rebuild: () => this._company(f, outpost),
      tabs: [{ id: 'v', kind: 'card', top: this._rank(f), items }],
      act: {
        sell: () => { const it = P.carrying; const r = q.sell(it, f); if (r === true) { P.carrying = null; g.lootMgr.remove(it); const wp = P.worldPos(new THREE.Vector3()); g.fx.coins(wp.setY(wp.y + 1.5), 30); g.maybeMidgameAd(); } if (this.menuOpen) this._company(f, outpost); },
        accept: (el) => { if (q.accept(offers[+el.dataset.i])) this.close(); },
        legend: () => { q.startLegendary(); this.close(); },
      },
    });
    g.audio.setMood('tavern');
  }
  _shipwright(outpost) {
    const g = this.game, S = g.save, ps = g.playerShip;
    const DESC = { sloop: 'Nimble, 4 cannons. Easy to sail alone.', brig: 'Two masts, 6 cannons, sturdier hull.', galleon: 'Three masts, 8 cannons, a floating fortress.' };
    const ships = Object.keys(CLASSES).map((k) => { const owned = S.ships.includes(k), cur = S.shipClass === k; return this._card(CLASSES[k].name, DESC[k], cur ? '<b>Current ship</b>' : owned ? `<button class="btn small" data-act="sailcls" data-k="${k}">Sail this ship</button>` : this._buy('buyship', SHIP_PRICES[k], 'Buy', `data-k="${k}"`), owned ? 'owned' : ''); });
    const UN = { hull: 'Reinforced Hull', sails: 'Fine Sailcloth', cannons: 'Bronze Cannons' }, UD = { hull: 'Fewer, smaller leaks when hit.', sails: '+7% top speed per level.', cannons: '+20% damage, faster reload per level.' };
    const upg = Object.keys(UPG).map((k) => { const lv = S.upgrades[k] || 0; const price = UPG[k][lv]; return this._card(`${UN[k]} ${'◆'.repeat(lv)}${'◇'.repeat(3 - lv)}`, UD[k], price ? this._buy('upg', price, 'Upgrade', `data-k="${k}"`) : '<b>Maxed</b>'); });
    const cap = (k) => k[0].toUpperCase() + k.slice(1);
    const sails = Object.keys(SAIL_COLORS).filter((k) => k !== 'gold' || (S.sails || []).includes('gold')).map((k) => { const owned = (S.sails || ['plain']).includes(k), on = S.sail === k; return `<button class="btn chip ${on ? 'on dis' : ''} ${!owned && S.gold < SAIL_COLORS[k] ? 'dis' : ''}" data-act="sail" data-k="${k}">${on ? '✔ ' : ''}${cap(k)}${owned ? '' : ' · ' + fmt(SAIL_COLORS[k]) + 'g'}</button>`; });
    const hulls = Object.keys(HULL_PAINTS).map((k) => { const owned = (S.hulls || ['default']).includes(k), on = S.hull === k; return `<button class="btn chip ${on ? 'on dis' : ''} ${!owned && S.gold < HULL_PAINTS[k] ? 'dis' : ''}" data-act="hull" data-k="${k}">${on ? '✔ ' : ''}${k === 'default' ? 'Ocean Blue' : cap(k)}${owned ? '' : ' · ' + fmt(HULL_PAINTS[k]) + 'g'}</button>`; });
    const crewMax = CLASSES[S.shipClass].crewMax;
    const crewPrice = 1500 + S.crew.length * 1500;
    const services = [
      this._card('🔧 Repair & restock', 'Patch every hole and refill cannonballs, planks and food.', this._buy('fix', g.restockPrice(), 'Repair')),
      this._card(`🧑‍✈️ Hire crewmate · ${S.crew.length}/${crewMax}`, 'Crew patch holes, bail water and man the cannons.', S.crew.length >= crewMax ? '<b>Crew full</b>' : this._buy('crew', crewPrice, 'Hire')),
    ];
    this.sheet({
      key: 'wright', title: '🔨 Shipwright', sub: '"Fine timber and finer prices, captain."', closeLabel: 'Farewell', rebuild: () => this._shipwright(outpost),
      tabs: [
        { id: 'srv', label: 'Repair', items: services },
        { id: 'shp', label: 'Ships', items: ships },
        { id: 'upg', label: 'Upgrades', items: upg },
        { id: 'sail', label: 'Sails', kind: 'chip', items: sails },
        { id: 'hull', label: 'Hull', kind: 'chip', items: hulls },
      ],
      act: {
        fix: () => { g.restockShip(true); this._shipwright(outpost); },
        crew: () => { g.hireCrew(); this._shipwright(outpost); },
        buyship: (el) => { const k = el.dataset.k; if (S.gold >= SHIP_PRICES[k]) { S.gold -= SHIP_PRICES[k]; S.ships.push(k); g.audio.play('coins'); this.banner('New Ship!', CLASSES[k].name + ' purchased'); g.changeShip(k, outpost); } this._shipwright(outpost); },
        sailcls: (el) => { g.changeShip(el.dataset.k, outpost); this._shipwright(outpost); },
        upg: (el) => { const k = el.dataset.k; const lv = S.upgrades[k] || 0; if (S.gold >= UPG[k][lv]) { S.gold -= UPG[k][lv]; S.upgrades[k] = lv + 1; ps.upgrades[k] = lv + 1; g.audio.play('coins'); g.saveGame(); } this._shipwright(outpost); },
        sail: (el) => { const k = el.dataset.k; S.sails = S.sails || ['plain']; if (!S.sails.includes(k)) { if (S.gold < SAIL_COLORS[k]) return; S.gold -= SAIL_COLORS[k]; S.sails.push(k); } S.sail = k; g.changeShip(S.shipClass, outpost, true); this._shipwright(outpost); },
        hull: (el) => { const k = el.dataset.k; S.hulls = S.hulls || ['default']; if (!S.hulls.includes(k)) { if (S.gold < HULL_PAINTS[k]) return; S.gold -= HULL_PAINTS[k]; S.hulls.push(k); } S.hull = k; g.changeShip(S.shipClass, outpost, true); this._shipwright(outpost); },
      },
    });
  }
  _outfitter() {
    const g = this.game, S = g.save;
    const req = (sk) => ({ Common: 0, Uncommon: 4, Rare: 10, Epic: 18, Legendary: 28 }[sk.rarity] || 0);
    const maxLvl = Math.max(...Object.keys(FACTIONS).map((f) => levelInfo(S.rep[f] || 0).level));
    const card = (sk) => {
      const owned = S.skins.includes(sk.id), lockR = req(sk) > maxLvl;
      let btn;
      if (S.skin === sk.id) btn = '<b>Wearing</b>';
      else if (owned) btn = `<button class="btn small" data-act="wear" data-k="${sk.id}">Wear</button>`;
      else if (sk.unlock === 'legend') btn = '<i class="mini">Legend reward</i>';
      else if (lockR) btn = `<i class="mini">🔒 Rank ${req(sk)}</i>`;
      else btn = this._buy('buy', sk.cost, 'Buy', `data-k="${sk.id}"`);
      return this._card(sk.name, `<span class="rar-${sk.rarity}">${sk.rarity}</span> · ${sk.body.arch}`, btn, `${owned ? 'owned' : ''} ${lockR && !owned ? 'locked' : ''}`);
    };
    const mine = SKINS.filter((sk) => S.skins.includes(sk.id));
    const shop = SKINS.filter((sk) => !S.skins.includes(sk.id));
    this.sheet({
      key: 'outfit', title: '🎩 Outfitter', sub: `"Every scallywag deserves to look the part." ${g.touch ? 'Tap 👁' : 'Press V'} to see yourself.`, closeLabel: 'Farewell', rebuild: () => this._outfitter(),
      tabs: [{ id: 'shop', label: `Shop ${shop.length}`, items: shop.map(card) }, { id: 'mine', label: `Wardrobe ${mine.length}/${SKINS.length}`, items: mine.map(card) }],
      act: {
        wear: (el) => { g.setSkin(el.dataset.k); this._outfitter(); },
        buy: (el) => { const sk = SKINS.find((s) => s.id === el.dataset.k); if (S.gold >= sk.cost) { S.gold -= sk.cost; S.skins.push(sk.id); g.audio.play('coins'); g.setSkin(sk.id); g.saveGame(); } this._outfitter(); },
      },
    });
  }
  _armory() {
    const g = this.game, S = g.save, P = g.player;
    const wl = S.weaponLvl || 0, wp = [3000, 8000, 16000, 30000][wl];
    const hl = S.hpLvl || 0, hp = [2500, 6000, 12000][hl];
    this.sheet({
      key: 'armory', title: '⚔ Armory', sub: '"Sharp steel and dry powder."', closeLabel: 'Farewell', rebuild: () => this._armory(),
      tabs: [{ id: 'a', items: [
        this._card(`Weapon Mastery ${'◆'.repeat(wl)}${'◇'.repeat(4 - wl)}`, '+15% cutlass & flintlock damage per level.', wp ? this._buy('w', wp, 'Upgrade') : '<b>Maxed</b>'),
        this._card(`Toughness ${'◆'.repeat(hl)}${'◇'.repeat(3 - hl)}`, '+25 max health per level.', hl < 3 ? this._buy('hp', hp, 'Train') : '<b>Maxed</b>'),
        this._card('Shot pouch', `+15 pistol shot (carrying ${P.stock.ammo}).`, this._buy('ammo', 80, 'Buy')),
        this._card('Bananas', `+3 bananas, heal 50 each (carrying ${P.stock.food}).`, this._buy('food', 60, 'Buy')),
        this._card('Planks', `+5 planks for patching holes (carrying ${P.stock.planks}).`, this._buy('planks', 60, 'Buy')),
      ] }],
      act: {
        w: () => { if (S.gold >= wp) { S.gold -= wp; S.weaponLvl = wl + 1; g.audio.play('coins'); } this._armory(); },
        hp: () => { if (S.gold >= hp) { S.gold -= hp; S.hpLvl = hl + 1; P.maxHp = 100 + S.hpLvl * 25; P.hp = P.maxHp; g.audio.play('coins'); } this._armory(); },
        ammo: () => { if (S.gold >= 80) { S.gold -= 80; P.stock.ammo += 15; g.audio.play('coins'); } this._armory(); },
        food: () => { if (S.gold >= 60) { S.gold -= 60; P.stock.food += 3; g.audio.play('coins'); } this._armory(); },
        planks: () => { if (S.gold >= 60) { S.gold -= 60; P.stock.planks += 5; g.audio.play('coins'); } this._armory(); },
      },
    });
  }
  _tavern() {
    const g = this.game, S = g.save, P = g.player;
    if (!this.menuOpen || this._sheet?.key !== 'tavern') this._rumor = RUMORS[Math.floor(Math.random() * RUMORS.length)];
    this.sheet({
      key: 'tavern', title: '🍺 The Salty Tankard', sub: `Rumour: <i>"${this._rumor}"</i>`, closeLabel: 'Farewell', rebuild: () => this._tavern(),
      tabs: [{ id: 't', items: [
        this._card('Tankard of Grog', 'On the house! May cause wobbling.', '<button class="btn small" data-act="grog">Drink</button>'),
        this._card('Hearty Stew', 'Fully restores health.', this._buy('stew', 30, 'Eat')),
        this._card('Rest a while', `Sleep until ${g.sky.isNight() ? 'morning' : 'nightfall'}.`, '<button class="btn small" data-act="rest">Rest</button>'),
        this._card('Sea Shanty', 'Ask the crowd for a tune and dance along.', '<button class="btn small" data-act="music">Play</button>'),
      ] }],
      act: {
        grog: () => { this.close(); g.drinkGrog(); },
        stew: () => { if (S.gold >= 30) { S.gold -= 30; P.hp = P.maxHp; g.audio.play('eat'); } this._tavern(); },
        rest: () => { g.sky.setTimeOfDay(g.sky.isNight() ? 0.3 : 0.8); this.close(); this.banner('You wake rested', g.sky.isNight() ? 'Night has fallen.' : 'A new day dawns.'); },
        music: () => { g.audio.setMood('tavern'); this.close(); g.player.tps = true; g.playEmote('jig'); },
      },
    });
    g.audio.setMood('tavern');
  }
  showVictory() {
    this.sheet({
      key: 'victory', title: '✨ Legend of the Tides ✨', gold: false, closeLabel: 'Sail on', rebuild: () => this.showVictory(),
      tabs: [{ id: 'v', kind: 'text', items: [`<div class="victory"><p>The Drowned King is no more. Your name will be sung in every tavern from Driftwood Landing to the Ember Reaches.</p><p>Unlocked: <b class="rar-Legendary">Bonebound</b> outfit · <b class="rar-Legendary">Golden Sails</b> · 20,000 gold</p><p class="mini">The seas are still yours: rank every company to 50 and collect every outfit.</p></div>`] }],
    });
  }
}
