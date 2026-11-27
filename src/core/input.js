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
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code); this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.released.add(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (this.touchMode) return;
      if (!this.locked && this.enabled && !this.lockFailed) this.lock();
      if (e.button === 0 && this.lockFailed && !this.locked) {
        // drag-to-look mode: decide on release whether this was a click or a drag
        this.drag = { moved: 0, t: performance.now(), held: false };
        clearTimeout(this._holdT);
        this._holdT = setTimeout(() => { if (this.drag && this.drag.moved < 8) { this.drag.held = true; this.mouse.left = true; this.mouse.leftPressed = true; } }, 260);
        return;
      }
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
      if (e.button === 2) { this.mouse.right = true; this.mouse.rightPressed = true; }
    });
    addEventListener('mouseup', (e) => {
      if (this.touchMode) return;
      if (e.button === 0 && this.drag) {
        clearTimeout(this._holdT);
        const d = this.drag; this.drag = null;
        if (d.held) { this.mouse.left = false; this.mouse.leftReleased = true; }
        else if (d.moved < 8) { this.mouse.left = true; this.mouse.leftPressed = true; this.mouse.leftReleased = true; this._clickPulse = 2; }
        return;
      }
      if (e.button === 0) { this.mouse.left = false; this.mouse.leftReleased = true; }
      if (e.button === 2) this.mouse.right = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (this.touchMode) return;
      // without pointer lock, look while a mouse button is held (drag-to-look fallback)
      if (!this.locked && !(this.lockFailed && e.buttons)) return;
      if (this.drag && !this.drag.held) this.drag.moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      if (this.drag && this.drag.held) return; // holding still = using the tool, not looking
      this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0;
    });
    addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }
  lock() {
    if (this.touchMode) return;
    try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockFailed = true; }); } catch (e) { this.lockFailed = true; }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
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
