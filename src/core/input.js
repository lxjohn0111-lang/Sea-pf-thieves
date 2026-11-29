// Keyboard / mouse input with pointer lock.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mouse = { dx: 0, dy: 0, left: false, right: false, leftPressed: false, rightPressed: false, leftReleased: false, wheel: 0 };
    this.locked = false;
    this.enabled = true;
    this.sensitivity = 1;
    this.invertY = false;
    this.onLockChange = null;
    this.touchMode = false; // set when on-screen touch controls drive input
    this.axis = null; // analog move axis from the touch stick
    this.touchSens = 1;
    this.lockFailed = false; // pointer lock unavailable (sandboxed frame) -> drag to look
    this.onLockFail = null;
    document.addEventListener('pointerlockerror', () => this._failLock());
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code); this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.released.add(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (this.touchMode) return;
      this._lastX = e.clientX; this._lastY = e.clientY;
      if (!this.locked && this.enabled && !this.lockFailed) this.lock();
      if (e.button === 0 && this.lockFailed && !this.locked) {
        // drag-to-look mode: decide on release whether this was a click or a drag
        // whether this becomes a held press or a look-drag is decided in poll(), after queued moves arrive
        this.drag = { moved: 0, t: performance.now(), held: false, look: false };
        return;
      }
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
      if (e.button === 2) { this.mouse.right = true; this.mouse.rightPressed = true; }
    });
    addEventListener('mouseup', (e) => {
      if (this.touchMode) return;
      if (e.button === 0 && this.drag) {
        const d = this.drag; this.drag = null;
        if (d.held) { this.mouse.left = false; this.mouse.leftReleased = true; }
        else if (!d.look) { this.mouse.left = true; this.mouse.leftPressed = true; this.mouse.leftReleased = true; this._clickPulse = 2; }
        return;
      }
      if (e.button === 0) { this.mouse.left = false; this.mouse.leftReleased = true; }
      if (e.button === 2) this.mouse.right = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (this.touchMode) return;
      // deltas from client coordinates: movementX is unreliable without pointer lock (and in some frames)
      const lx = this._lastX, ly = this._lastY;
      this._lastX = e.clientX; this._lastY = e.clientY;
      if (this.locked) { this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0; return; }
      // without pointer lock, look while a mouse button is held (drag-to-look fallback)
      if (!(this.lockFailed && e.buttons) || lx == null) return;
      const mx = (e.clientX - lx) * 1.4, my = (e.clientY - ly) * 1.4;
      const d = this.drag;
      if (d && !d.look) {
        d.moved += Math.abs(mx) + Math.abs(my);
        if (!d.held && d.moved >= 8) d.look = true;
        // a slow frame can mark a drag as held before its first moves arrive: a clear drag is always a look
        else if (d.held && d.moved >= 24) { d.held = false; d.look = true; this.mouse.left = false; this.mouse.leftReleased = true; }
      }
      if (d && d.held) return; // holding still = using the tool, not looking
      this.mouse.dx += mx; this.mouse.dy += my;
    });
    addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }
  lock() {
    if (this.touchMode) return;
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => this._failLock()); } catch (e) { this._failLock(); }
  }
  _failLock() {
    if (this.locked) return;
    const first = !this.lockFailed;
    this.lockFailed = true;
    if (first && this.onLockFail) this.onLockFail();
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  // called at the start of each game update (input events for the frame have been delivered by then)
  poll() {
    const d = this.drag;
    if (d && !d.held && !d.look && performance.now() - d.t > 260) { d.held = true; this.mouse.left = true; this.mouse.leftPressed = true; }
  }
  down(code) { return this.enabled && this.keys.has(code); }
  hit(code) { return this.enabled && this.pressed.has(code); }
  up(code) { return this.released.has(code); }
  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.mouse.dx = this.mouse.dy = 0; this.mouse.wheel = 0;
    this.mouse.leftPressed = this.mouse.rightPressed = this.mouse.leftReleased = false;
    if (this._clickPulse > 0 && --this._clickPulse === 0) this.mouse.left = false;
  }
}
