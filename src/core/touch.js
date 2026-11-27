// On-screen touch controls: floating move stick, swipe-to-look, context buttons.
// Writes into the same Input state the keyboard/mouse use, so gameplay code is shared.
const BTN = {
  atk: { key: 'LMB', label: '⚔', cls: 'big' },
  aim: { key: 'RMB', label: '◎' },
  jump: { key: 'Space', label: '⤒' },
  reload: { key: 'KeyR', label: '↻' },
  dive: { key: 'KeyC', label: '⤓' },
  anchor: { key: 'KeyX', label: '⚓' },
  trimL: { key: 'KeyQ', label: '⟲' },
  trimR: { key: 'KeyR', label: '⟳' },
  auto: { key: 'KeyT', label: 'A' },
  launch: { key: 'KeyF', label: '🧨' },
};
const TOP = [['pause', 'Escape', '❚❚'], ['map', 'KeyM', '🗺'], ['log', 'Tab', '📜'], ['view', 'KeyV', '👁'], ['full', null, '⛶']];
// fixed cells in the 3x2 action grid (row, column; column 3 is nearest the screen edge)
const CELL = { atk: [2, 3], aim: [2, 2], reload: [2, 1], launch: [2, 1], jump: [1, 3], dive: [1, 2], anchor: [1, 3], auto: [1, 2], trimL: [2, 2], trimR: [2, 3] };

export class TouchControls {
  constructor(game, input) {
    this.g = game; this.inp = input;
    this.held = new Map(); // pointerId -> key
    this.stick = null; this.look = null;
    this.axis = { x: 0, y: 0 };
    this.lookDX = 0; this.lookDY = 0;
    this.stickKeys = new Set();
    const r = this.root = document.createElement('div');
    r.id = 'touch';
    r.innerHTML = `
      <div id="t_zone"></div>
      <div id="t_stick" hidden><div id="t_knob"></div></div>
      <div id="t_stickhint">Move</div>
      <button id="t_use" data-btn="use" hidden>✋</button>
      <div id="t_top">${TOP.map(([id, , l]) => `<button class="tb" data-top="${id}" aria-label="${id}">${l}</button>`).join('')}</div>
      <div id="t_ctx"></div>
      <div id="t_btns">${Object.entries(BTN).map(([id, b]) => `<button class="tbtn ${b.cls || ''}" data-btn="${id}" aria-label="${id}" style="grid-area:${CELL[id][0]}/${CELL[id][1]}"><span>${b.label}</span><small></small></button>`).join('')}</div>`;
    document.body.appendChild(r);
    this.btn = {};
    r.querySelectorAll('[data-btn]').forEach((el) => (this.btn[el.dataset.btn] = el));
    BTN.use = { key: 'KeyE' };
    this.stickHint = r.querySelector('#t_stickhint');
    this.ctx = r.querySelector('#t_ctx');
    this.stickEl = r.querySelector('#t_stick'); this.knob = r.querySelector('#t_knob');
    const zone = r.querySelector('#t_zone');
    zone.addEventListener('pointerdown', (e) => this._down(e));
    addEventListener('pointermove', (e) => this._move(e), { passive: false });
    addEventListener('pointerup', (e) => this._up(e));
    addEventListener('pointercancel', (e) => this._up(e));
    for (const [id, el] of Object.entries(this.btn)) {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already released */ } this._press(BTN[id].key, e.pointerId); el.classList.add('on'); });
      const rel = (e) => { e.preventDefault(); if (this.held.has(e.pointerId)) this._release(e.pointerId); el.classList.remove('on'); };
      el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel); el.addEventListener('lostpointercapture', rel);
    }
    r.querySelectorAll('[data-top]').forEach((el) => el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const id = el.dataset.top;
      game.audio.init(); game.audio.resume();
      if (id === 'full') { this._fullscreen(); return; }
      if (id === 'pause') { game.ui.pause(); return; }
      const key = TOP.find((t) => t[0] === id)[1];
      this.inp.keys.add(key); this.inp.pressed.add(key);
      setTimeout(() => { this.inp.keys.delete(key); }, 60);
    }));
  }
  _fullscreen() {
    try {
      const d = document;
      if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const el = d.documentElement; const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); if (p && p.catch) p.catch(() => {}); try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) { /* ignore */ } }
    } catch (e) { /* not available */ }
  }
  _press(key, id) {
    this.held.set(id, key);
    const m = this.inp.mouse;
    if (key === 'LMB') { m.left = true; m.leftPressed = true; }
    else if (key === 'RMB') { m.right = true; m.rightPressed = true; }
    else { this.inp.keys.add(key); this.inp.pressed.add(key); }
    this.g.audio.init(); this.g.audio.resume();
  }
  _release(id) {
    const key = this.held.get(id);
    this.held.delete(id);
    const m = this.inp.mouse;
    if (key === 'LMB') { m.left = false; m.leftReleased = true; }
    else if (key === 'RMB') m.right = false;
    else { this.inp.keys.delete(key); this.inp.released.add(key); }
  }
  _down(e) {
    e.preventDefault();
    this.g.audio.init(); this.g.audio.resume();
    const leftSide = e.clientX < innerWidth * 0.42;
    if (leftSide && !this.stick) {
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.stickHint.hidden = true;
      this.stickEl.hidden = false;
      this.stickEl.style.left = e.clientX + 'px'; this.stickEl.style.top = e.clientY + 'px';
      this.knob.style.transform = 'translate(-50%,-50%)';
    } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  _move(e) {
    if (this.stick && e.pointerId === this.stick.id) {
      e.preventDefault();
      const R = Math.min(70, innerHeight * 0.12);
      let dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      this.axis.x = dx / R; this.axis.y = dy / R;
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    } else if (this.look && e.pointerId === this.look.id) {
      e.preventDefault();
      this.lookDX += e.clientX - this.look.x; this.lookDY += e.clientY - this.look.y;
      this.look.x = e.clientX; this.look.y = e.clientY;
    }
  }
  _up(e) {
    if (this.stick && e.pointerId === this.stick.id) { this.stick = null; this.axis.x = this.axis.y = 0; this.stickEl.hidden = true; }
    if (this.look && e.pointerId === this.look.id) this.look = null;
  }
  // called at the start of each game update
  apply() {
    const inp = this.inp;
    const ax = this.axis;
    const mag = Math.hypot(ax.x, ax.y);
    inp.axis = mag > 0.12 ? { x: -ax.x, z: -ax.y, mag: Math.min(1, mag) } : null;
    // digital keys for stations (helm etc.)
    const want = new Set();
    if (ax.y < -0.35) want.add('KeyW'); if (ax.y > 0.35) want.add('KeyS');
    if (ax.x < -0.35) want.add('KeyA'); if (ax.x > 0.35) want.add('KeyD');
    if (mag > 0.95 && ax.y < -0.5) want.add('ShiftLeft');
    for (const k of this.stickKeys) if (!want.has(k)) { inp.keys.delete(k); this.stickKeys.delete(k); }
    for (const k of want) if (!this.stickKeys.has(k)) { inp.keys.add(k); inp.pressed.add(k); this.stickKeys.add(k); }
    const sens = 1.7 * (inp.touchSens || 1);
    inp.mouse.dx += this.lookDX * sens; inp.mouse.dy += this.lookDY * sens;
    this.lookDX = this.lookDY = 0;
  }
  // context-sensitive button visibility and labels
  update() {
    const g = this.g, P = g.player;
    const st = P.station?.type;
    const show = (id, v) => { this.btn[id].hidden = !v; };
    const lab = (id, t) => { const el = this.btn[id].querySelector('small'); if (el && el.textContent !== t) el.textContent = t; };
    const dead = P.mode === 'dead';
    this.root.classList.toggle('menu', g.ui.menuOpen);
    show('atk', !dead && st !== 'helm' && st !== 'capstan');
    lab('atk', st === 'cannon' ? 'Fire' : P.carrying ? 'Throw' : { sword: 'Attack', pistol: 'Shoot', shovel: 'Dig', bucket: 'Bail', planks: 'Repair', banana: 'Eat', spyglass: 'Look' }[P.item] || 'Use');
    show('aim', !dead && !P.carrying && (st === 'cannon' || (!st && ['sword', 'pistol', 'spyglass'].includes(P.item))));
    lab('aim', P.item === 'sword' && !st ? 'Block' : 'Aim');
    show('jump', !dead && !st);
    show('reload', !dead && !st && P.item === 'pistol' && P.clip < 5);
    show('dive', P.mode === 'swim');
    for (const id of ['anchor', 'trimL', 'trimR', 'auto']) show(id, st === 'helm');
    show('launch', st === 'cannon');
    lab('anchor', g.playerShip?.anchored ? 'Raise' : 'Drop'); lab('trimL', 'Trim'); lab('trimR', 'Trim'); lab('auto', 'Auto');
    lab('launch', P.launchSelf ? 'Out' : 'Load me'); lab('jump', 'Jump'); lab('reload', 'Reload'); lab('dive', 'Dive');
    // context action pill
    const prompt = P.prompt ? P.prompt.replace(/\[[^\]]+\]\s*/g, '').replace(/\s*·.*$/, '') : '';
    const useText = st ? (st === 'capstan' ? '✋ Hold to raise' : '✋ Leave') : prompt ? '✋ ' + prompt : '';
    const u = this.btn.use;
    u.hidden = dead || !useText;
    if (u.textContent !== useText) u.textContent = useText;
    const hint = st === 'helm' ? 'Stick ↑↓ sails · ←→ steer' : st === 'cannon' ? 'Swipe to aim' : '';
    if (this.ctx.textContent !== hint) this.ctx.textContent = hint;
    if (P.mode !== 'foot' && P.mode !== 'swim') this.stickHint.hidden = true;
  }
}
