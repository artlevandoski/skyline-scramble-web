// Unified input layer. Four control schemes feed one per-frame "intent" object:
//   mouse    -> absolute: the jet chases the cursor (speed-capped); fire is automatic;
//               hold LEFT = afterburner, hold RIGHT = air brake, MIDDLE or Space = strike
//   touch    -> relative: drag anywhere, the jet moves by the finger's delta (finger never
//               covers the jet); on-screen BOOST / BRAKE (hold) and STRIKE buttons
//   keyboard -> vector: arrows/WASD, Z/J fire, Shift/E boost, Q/C brake, X/K/B/Space strike
//   gamepad  -> vector: stick/d-pad, A fire, RT/RB boost, LT/LB brake, B/X strike, Start pause
// The active scheme switches automatically to whatever the player touched last.
import { VIEW_W, VIEW_H } from '../config.js';
import { clamp } from './util.js';

const MOVE = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const FIRE = ['KeyZ', 'KeyJ'];
const BOOST = ['ShiftLeft', 'ShiftRight', 'KeyE'];
const BRAKE = ['KeyQ', 'KeyC'];
const BOMB = new Set(['KeyX', 'KeyK', 'KeyB', 'Space']);
const PAUSE = new Set(['Escape', 'KeyP']);
const CONFIRM = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyZ', 'KeyJ']);
const BACK = new Set(['Escape', 'Backspace']);
const NAV = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
const PREVENT = new Set([...Object.keys(MOVE), ...FIRE, ...BOMB, ...BOOST, ...BRAKE, 'Enter', 'Tab', 'Backspace']);
const DEADZONE = 0.22;

export class Input {
  constructor(canvas, display) {
    this.canvas = canvas;
    this.display = display;
    this.scheme = 'mouse';
    this.keys = new Set();
    this.mouse = { x: VIEW_W / 2, y: VIEW_H * 0.8, left: false, right: false };
    this.pointer = { x: -999, y: -999, moved: false };
    this.steerId = null;
    this.steerLast = null;
    this.touchDelta = { x: 0, y: 0 };
    this.buttons = []; // on-screen buttons registered by the game each frame
    this.pressed = new Set(); // ids of on-screen buttons pressed this frame
    this.clicks = []; // UI clicks/taps this frame, in view coords
    this.e = blankEdges();
    this.pad = { prev: [], navPrev: { x: 0, y: 0 }, axes: [0, 0], fire: false, boost: false, brake: false };
    this.touchIds = new Map(); // pointerId -> 'steer' | 'extra' | 'btn:<id>'
    this._bind();
  }

  _bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (ev) => this._down(ev));
    window.addEventListener('pointermove', (ev) => this._move(ev));
    window.addEventListener('pointerup', (ev) => this._up(ev));
    window.addEventListener('pointercancel', (ev) => this._up(ev));
    c.addEventListener('contextmenu', (ev) => ev.preventDefault());
    c.addEventListener('auxclick', (ev) => ev.preventDefault());
    window.addEventListener('keydown', (ev) => this._key(ev, true));
    window.addEventListener('keyup', (ev) => this._key(ev, false));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = this.mouse.right = false;
      this.steerId = null;
      this.touchIds.clear();
    });
  }

  _hitButton(p, mouse) {
    for (const b of this.buttons) {
      if (mouse && !b.mouse) continue;
      const dx = p.x - b.x, dy = p.y - b.y, r = b.r * 1.2;
      if (dx * dx + dy * dy <= r * r) return b;
    }
    return null;
  }

  // ids of on-screen buttons currently held by a finger (BOOST / BRAKE)
  held(id) {
    for (const v of this.touchIds.values()) if (v === 'btn:' + id) return true;
    return false;
  }

  _down(ev) {
    ev.preventDefault();
    const p = this.display.toView(ev.clientX, ev.clientY);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.e.any = true;
    if (ev.pointerType === 'mouse') {
      this.scheme = 'mouse';
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      if (ev.button === 0) {
        const b = this._hitButton(p, true);
        if (b) this.pressed.add(b.id);
        else {
          this.mouse.left = true;
          this.clicks.push({ x: p.x, y: p.y, touch: false });
        }
      } else if (ev.button === 2) {
        this.mouse.right = true;
      } else if (ev.button === 1) {
        this.e.bomb = true;
      }
      try {
        this.canvas.setPointerCapture(ev.pointerId);
      } catch {
        /* ignore */
      }
    } else {
      this.scheme = 'touch';
      const b = this._hitButton(p, false);
      if (b) {
        this.pressed.add(b.id);
        this.touchIds.set(ev.pointerId, 'btn:' + b.id);
        return;
      }
      this.clicks.push({ x: p.x, y: p.y, touch: true });
      if (this.steerId === null) {
        this.steerId = ev.pointerId;
        this.steerLast = p;
        this.touchIds.set(ev.pointerId, 'steer');
      } else {
        this.touchIds.set(ev.pointerId, 'extra');
      }
    }
  }

  _move(ev) {
    const p = this.display.toView(ev.clientX, ev.clientY);
    if (ev.pointerType === 'mouse') {
      const moved = Math.abs(ev.movementX || 0) + Math.abs(ev.movementY || 0);
      if (this.scheme !== 'mouse' && moved > 3) this.scheme = 'mouse';
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.moved = true;
    } else if (ev.pointerId === this.steerId && this.steerLast) {
      this.touchDelta.x += p.x - this.steerLast.x;
      this.touchDelta.y += p.y - this.steerLast.y;
      this.steerLast = p;
      this.pointer.x = p.x;
      this.pointer.y = p.y;
    }
  }

  _up(ev) {
    if (ev.pointerType === 'mouse') {
      if (ev.button === 0) this.mouse.left = false;
      if (ev.button === 2) this.mouse.right = false;
    } else {
      if (ev.pointerId === this.steerId) {
        this.steerId = null;
        this.steerLast = null;
      }
      this.touchIds.delete(ev.pointerId);
    }
  }

  _key(ev, down) {
    const code = ev.code;
    if (PREVENT.has(code)) ev.preventDefault();
    if (down) {
      if (!this.keys.has(code)) {
        if (BOMB.has(code)) this.e.bomb = true;
        if (PAUSE.has(code)) this.e.pause = true;
        if (CONFIRM.has(code)) this.e.confirm = true;
        if (BACK.has(code)) this.e.back = true;
        if (NAV[code]) this.e[NAV[code]] = true;
        if (code === 'KeyM') this.e.mute = true;
        if (code === 'KeyF') this.e.fullscreen = true;
        this.e.any = true;
      }
      this.keys.add(code);
      if (MOVE[code]) this.scheme = 'keyboard';
    } else {
      this.keys.delete(code);
    }
  }

  // Poll gamepads; call once per frame before reading intent/edges.
  update() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of pads) if (g && g.connected) { gp = g; break; }
    if (!gp) return;
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const prev = this.pad.prev;
    const edge = (i) => btn(i) && !prev[i];
    let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (Math.hypot(ax, ay) < DEADZONE) { ax = 0; ay = 0; }
    if (btn(14)) ax = -1;
    if (btn(15)) ax = 1;
    if (btn(12)) ay = -1;
    if (btn(13)) ay = 1;
    this.pad.axes = [ax, ay];
    this.pad.fire = btn(0);
    this.pad.boost = btn(7) || btn(5);
    this.pad.brake = btn(6) || btn(4);
    if (ax || ay || gp.buttons.some((b) => b.pressed)) this.scheme = 'gamepad';
    if (edge(1) || edge(2)) this.e.bomb = true;
    if (edge(9)) this.e.pause = true;
    if (edge(0)) this.e.confirm = true;
    if (edge(1)) this.e.back = true;
    const nx = ax > 0.5 ? 1 : ax < -0.5 ? -1 : 0;
    const ny = ay > 0.5 ? 1 : ay < -0.5 ? -1 : 0;
    if (nx && nx !== this.pad.navPrev.x) this.e[nx > 0 ? 'right' : 'left'] = true;
    if (ny && ny !== this.pad.navPrev.y) this.e[ny > 0 ? 'down' : 'up'] = true;
    this.pad.navPrev = { x: nx, y: ny };
    this.pad.prev = gp.buttons.map((b) => b.pressed);
  }

  // Flight intent for this frame.
  intent(settings) {
    const it = { mode: 'none', tx: 0, ty: 0, dx: 0, dy: 0, vx: 0, vy: 0, fire: false, boost: false, brake: false };
    const has = (list) => list.some((k) => this.keys.has(k));
    const keyFire = has(FIRE);
    switch (this.scheme) {
      case 'mouse':
        it.mode = 'absolute';
        it.tx = this.mouse.x;
        it.ty = this.mouse.y;
        it.fire = true; // mouse buttons are the throttle, so fire is automatic
        it.boost = this.mouse.left;
        it.brake = this.mouse.right;
        break;
      case 'touch':
        it.mode = 'relative';
        it.dx = this.touchDelta.x;
        it.dy = this.touchDelta.y;
        it.fire = true;
        it.boost = this.held('boost');
        it.brake = this.held('brake');
        break;
      case 'keyboard': {
        let vx = 0, vy = 0;
        for (const k of this.keys) {
          const m = MOVE[k];
          if (m) { vx += m[0]; vy += m[1]; }
        }
        vx = clamp(vx, -1, 1);
        vy = clamp(vy, -1, 1);
        if (vx && vy) { vx *= Math.SQRT1_2; vy *= Math.SQRT1_2; }
        it.mode = 'vector';
        it.vx = vx;
        it.vy = vy;
        it.fire = keyFire || settings.autoFire;
        break;
      }
      case 'gamepad':
        it.mode = 'vector';
        it.vx = this.pad.axes[0];
        it.vy = this.pad.axes[1];
        it.fire = this.pad.fire || keyFire || settings.autoFire;
        it.boost = this.pad.boost;
        it.brake = this.pad.brake;
        break;
    }
    // keyboard throttle works alongside any scheme
    if (has(BOOST)) it.boost = true;
    if (has(BRAKE)) it.brake = true;
    if (it.boost && it.brake) it.brake = false;
    return it;
  }

  endFrame() {
    this.e = blankEdges();
    this.clicks.length = 0;
    this.pressed.clear();
    this.touchDelta.x = 0;
    this.touchDelta.y = 0;
    this.pointer.moved = false;
  }
}

function blankEdges() {
  return {
    bomb: false, pause: false, confirm: false, back: false,
    up: false, down: false, left: false, right: false,
    any: false, mute: false, fullscreen: false,
  };
}
