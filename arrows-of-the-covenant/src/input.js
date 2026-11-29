import { TUNING } from './config.js';

/**
 * One input abstraction for keyboard+mouse and touch.
 * Each frame the game reads:
 *   getMove()            -> {x, y} strafe/forward in [-1,1]
 *   lookX / lookY        -> radians of look this frame
 *   fireDown / firePressed / fireReleased
 *   wasPressed(code)     -> key pressed this frame (touch buttons map to keys)
 * and then calls endFrame().
 */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressedKeys = new Set();
    this.lookX = 0; this.lookY = 0;
    this.fireDown = false; this.firePressed = false; this.fireReleased = false;
    this.enabled = false;
    this.locked = false; this.lockWorked = false; this.lockFailed = false;
    this.joy = { x: 0, y: 0 };
    this.onPause = null; // set by main
    this.mode = (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1) && !matchMedia('(pointer: fine)').matches ? 'touch' : 'desktop';
    if (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)) this.mode = 'touch'; // iPadOS reports as Mac
    this._bindKeyboard();
    this._bindMouse();
    this.touch = new TouchUI(this);
    this.setMode(this.mode);
  }

  setMode(m) {
    this.mode = m;
    document.body.classList.toggle('touch', m === 'touch');
    document.body.classList.toggle('desktop', m !== 'touch');
  }
  enable(on = true) {
    this.enabled = on;
    if (!on) { this._fireEnd(true); this.keys.clear(); this.joy.x = this.joy.y = 0; this.touch.reset(); }
  }

  // ---------- per-frame API ----------
  getMove() {
    const k = this.keys;
    let x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.joy.x;
    let y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) + this.joy.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  isDown(code) { return this.keys.has(code); }
  wasPressed(code) { return this.pressedKeys.has(code); }
  get sprint() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.joy.x, this.joy.y) > 0.95; }
  endFrame() {
    this.lookX = 0; this.lookY = 0;
    this.firePressed = false; this.fireReleased = false;
    this.pressedKeys.clear();
  }
  /** Simulate a key press (used by touch buttons). */
  tap(code) { if (this.enabled || code === 'Escape') this.pressedKeys.add(code); }

  _fireStart() {
    if (!this.enabled || this.fireDown) return;
    this.fireDown = true; this.firePressed = true;
  }
  _fireEnd(cancel = false) {
    if (!this.fireDown) return;
    this.fireDown = false;
    if (!cancel) this.fireReleased = true;
  }

  // ---------- keyboard ----------
  _bindKeyboard() {
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressedKeys.add(e.code);
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) this._fireStart();
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') this._fireEnd();
    });
    addEventListener('blur', () => { this.keys.clear(); this._fireEnd(true); });
  }

  // ---------- mouse + pointer lock ----------
  requestLock() {
    if (this.mode === 'touch' || this.lockFailed || !this.canvas.requestPointerLock) return;
    try {
      const r = this.canvas.requestPointerLock();
      if (r && r.catch) r.catch(() => this._lockError());
    } catch { this._lockError(); }
  }
  _lockError() {
    // Browsers refuse a re-lock for ~1s after Esc; only fall back if it never worked.
    if (!this.lockWorked) this.lockFailed = true;
  }
  _bindMouse() {
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) this.lockWorked = true;
      if (was && !this.locked && this.enabled) { this._fireEnd(true); this.onPause?.(); }
    });
    document.addEventListener('pointerlockerror', () => this._lockError());

    // Any mouse use switches to desktop mode, any touch to touch mode.
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && this.mode === 'touch') this.setMode('desktop');
      if (e.pointerType === 'touch' && this.mode !== 'touch') this.setMode('touch');
    }, true);

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.mode === 'touch') return;
      if (!this.locked && !this.lockFailed) { this.requestLock(); return; }
      if (e.button === 0) this._fireStart();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this._fireEnd(); });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || this.mode === 'touch') return;
      const s = TUNING.look.mouse;
      // Normal: pointer lock. Fallback (lock blocked, e.g. in some iframes): drag while held.
      if (this.locked || (this.lockFailed && this.fireDown)) {
        this.lookX += (e.movementX || 0) * s;
        this.lookY += (e.movementY || 0) * s;
      }
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

/** On-screen controls for iPad / iPhone. Built from plain DOM so it is cheap. */
class TouchUI {
  constructor(input) {
    this.input = input;
    const el = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
    this.root = el('touch-ui');
    this.joyZone = el('joy-zone');
    this.joyBase = el('joy-base');
    this.joyKnob = el('joy-knob');
    this.joyBase.append(this.joyKnob);
    this.joyZone.append(this.joyBase);
    this.lookZone = el('look-zone');
    this.fire = el('tbtn fire-btn', '<span class="ico">🏹</span><span class="lbl">HOLD</span>');
    this.swap = el('tbtn swap-btn', '⇄');
    this.reset2 = el('tbtn reset-btn', '⟲');
    this.pause = el('tbtn pause-btn', 'Ⅱ');
    this.root.append(this.joyZone, this.lookZone, this.fire, this.swap, this.reset2, this.pause);
    document.body.append(this.root);
    this.R = 58;
    this._joy(); this._look(); this._fire();
    const btn = (node, code) => node.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); node.classList.add('on'); setTimeout(() => node.classList.remove('on'), 150); input.tap(code); });
    btn(this.swap, 'KeyQ');
    btn(this.reset2, 'KeyR');
    this.pause.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (input.enabled) input.onPause?.(); });
    // stop iOS pinch/zoom/scroll gestures
    for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.target.closest?.('.touch-ui, canvas')) e.preventDefault(); }, { passive: false });
  }
  reset() {
    this.joyId = this.lookId = this.fireId = null;
    this.joyBase.classList.remove('active');
    this.joyKnob.style.transform = '';
    this.fire.classList.remove('held');
  }
  setFireIcon(weapon) { this.fire.querySelector('.ico').textContent = weapon === 'sling' ? '🪨' : '🏹'; }
  _joy() {
    const z = this.joyZone, inp = this.input;
    z.addEventListener('pointerdown', (e) => {
      if (this.joyId != null) return;
      e.preventDefault();
      this.joyId = e.pointerId; z.setPointerCapture(e.pointerId);
      const r = z.getBoundingClientRect();
      this.ox = e.clientX; this.oy = e.clientY;
      this.joyBase.style.left = e.clientX - r.left + 'px';
      this.joyBase.style.top = e.clientY - r.top + 'px';
      this.joyBase.classList.add('active');
    });
    z.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyId) return;
      let dx = e.clientX - this.ox, dy = e.clientY - this.oy;
      const l = Math.hypot(dx, dy);
      if (l > this.R) { dx *= this.R / l; dy *= this.R / l; }
      this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      inp.joy.x = dx / this.R; inp.joy.y = -dy / this.R;
      // small dead zone
      if (Math.hypot(inp.joy.x, inp.joy.y) < 0.12) inp.joy.x = inp.joy.y = 0;
    });
    const end = (e) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null; inp.joy.x = inp.joy.y = 0;
      this.joyKnob.style.transform = '';
      this.joyBase.classList.remove('active');
      this.joyBase.style.left = ''; this.joyBase.style.top = '';
    };
    z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end);
  }
  _look() {
    const z = this.lookZone, inp = this.input;
    z.addEventListener('pointerdown', (e) => {
      if (this.lookId != null) return;
      e.preventDefault();
      this.lookId = e.pointerId; z.setPointerCapture(e.pointerId);
      this.lx = e.clientX; this.ly = e.clientY;
    });
    z.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId || !inp.enabled) return;
      inp.lookX += (e.clientX - this.lx) * TUNING.look.touch;
      inp.lookY += (e.clientY - this.ly) * TUNING.look.touch;
      this.lx = e.clientX; this.ly = e.clientY;
    });
    const end = (e) => { if (e.pointerId === this.lookId) this.lookId = null; };
    z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end);
  }
  _fire() {
    const b = this.fire, inp = this.input;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (this.fireId != null) return;
      this.fireId = e.pointerId; b.setPointerCapture(e.pointerId);
      this.fx = e.clientX; this.fy = e.clientY;
      b.classList.add('held');
      inp._fireStart();
    });
    // dragging the fire button also aims, so one thumb can draw + aim
    b.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.fireId || !inp.enabled) return;
      inp.lookX += (e.clientX - this.fx) * TUNING.look.touchFire;
      inp.lookY += (e.clientY - this.fy) * TUNING.look.touchFire;
      this.fx = e.clientX; this.fy = e.clientY;
    });
    const end = (e) => {
      if (e.pointerId !== this.fireId) return;
      this.fireId = null; b.classList.remove('held');
      inp._fireEnd(e.type === 'pointercancel');
    };
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  }
}
