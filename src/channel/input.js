// Keyboard + gamepad + mouse input for The Channel, 1940.
//   Keyboard:  WASD / arrows steer, K special, Esc / P pause, M mute, F fullscreen (guns are automatic; Space also fires)
//   Gamepad:   left stick / D-pad steer, A or RT fire, X special, Start pause
//   Menus:     arrows / WASD / D-pad / stick to move, Enter / Space / A to choose, Esc / B to go back;
//              the mouse can hover and click menu items too.
// All devices work at the same time. Held state is read every frame; edges (this.e) last one frame.

const MOVE = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
const FIRE = ['Space'];
// Keys whose browser default (page scroll, focus moves) must never fire during play.
const PREVENT = new Set([...Object.keys(MOVE), 'Space', 'KeyK', 'Enter', 'Escape', 'Tab', 'PageUp', 'PageDown', 'Home', 'End']);

// Standard gamepad mapping indices
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DEADZONE = 0.2;
const NAV = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

export class Input {
  constructor(canvas, display) {
    this.keys = new Set();
    this.display = display;
    this.canvas = canvas;
    this.pointer = { x: -1, y: -1, moved: false }; // in view coordinates
    this.navPrev = { x: 0, y: 0 };
    this.pad = null; // {id} of the active controller, or null
    this.padPrev = [];
    this.padState = { x: 0, y: 0, fire: false };
    this.lastDevice = 'keyboard'; // which device the player touched last ('keyboard' | 'gamepad')
    this.onConnect = null; // callback(name | null) when a controller connects / disconnects
    this.onPadPress = null; // callback() on any new controller button press (used to switch sound on)
    this.e = blank();
    window.addEventListener('keydown', (ev) => this._key(ev, true));
    window.addEventListener('keyup', (ev) => this._key(ev, false));
    window.addEventListener('blur', () => this.keys.clear());
    if (canvas) {
      canvas.addEventListener('pointermove', (ev) => this._pointer(ev));
      canvas.addEventListener('pointerdown', (ev) => {
        this._pointer(ev);
        if (ev.button === 0) this.e.click = true;
      });
    }
    window.addEventListener('gamepadconnected', (ev) => this.onConnect?.(ev.gamepad.id));
    window.addEventListener('gamepaddisconnected', () => {
      this.pad = null;
      this.onConnect?.(null);
    });
  }

  // The mouse cursor hides while a controller is in use and returns as soon as the mouse moves.
  _cursor(visible) {
    if (this.canvas) this.canvas.classList.toggle('hide-cursor', !visible);
  }

  _pointer(ev) {
    if (ev.pointerType === 'mouse' && (ev.movementX || ev.movementY || ev.type === 'pointerdown')) this._cursor(true);
    if (!this.display) return;
    const p = this.display.toView(ev.clientX, ev.clientY);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.pointer.moved = true;
  }

  _key(ev, down) {
    const code = ev.code;
    if (PREVENT.has(code)) ev.preventDefault();
    if (down) {
      if (NAV[code]) this.e[NAV[code]] = true; // menu navigation repeats while held
      if (!ev.repeat) {
        if (code === 'Escape' || code === 'Backspace') this.e.back = true;
        if (/^Key[A-Z]$/.test(code)) this.e.chars.push(code[3]); // initials entry (queued: several per frame)
        if (code === 'Escape' || code === 'KeyP') this.e.pause = true;
        if (code === 'KeyK') this.e.special = true;
        if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') this.e.confirm = true;
        if (code === 'KeyR') this.e.restart = true;
        if (code === 'KeyM') this.e.mute = true;
        if (code === 'KeyF') this.e.fullscreen = true;
        if (code === 'KeyQ') this.e.quit = true;
        this.e.any = true;
      }
      this.keys.add(code);
      this.lastDevice = 'keyboard';
    } else {
      this.keys.delete(code);
    }
  }

  // Poll the first connected controller. Call once per frame.
  update() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of pads) if (g && g.connected) { gp = g; break; }
    if (!gp) {
      this.pad = null;
      this.padState = { x: 0, y: 0, fire: false };
      return;
    }
    if (!this.pad || this.pad.id !== gp.id) this.pad = { id: gp.id };
    const val = (i) => (gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0);
    const btn = (i) => val(i) > 0.35;
    const edge = (i) => btn(i) && !this.padPrev[i];
    let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
    const mag = Math.hypot(x, y);
    if (mag < DEADZONE) { x = 0; y = 0; } else {
      // rescale so motion starts smoothly at the deadzone edge
      const k = Math.min(1, (mag - DEADZONE) / (1 - DEADZONE)) / mag;
      x *= k; y *= k;
    }
    if (btn(PAD.LEFT)) x = -1;
    if (btn(PAD.RIGHT)) x = 1;
    if (btn(PAD.UP)) y = -1;
    if (btn(PAD.DOWN)) y = 1;
    this.padState = { x, y, fire: btn(PAD.A) || btn(PAD.RT) };
    const anyBtn = gp.buttons.some((b, i) => btn(i));
    if (x || y || anyBtn) {
      this.lastDevice = 'gamepad';
      this._cursor(false);
    }
    if (edge(PAD.START)) this.e.pause = true;
    if (edge(PAD.X)) this.e.special = true;
    if (edge(PAD.A) || edge(PAD.START)) this.e.confirm = true;
    if (edge(PAD.Y)) this.e.restart = true;
    if (edge(PAD.BACK)) this.e.quit = true;
    if (edge(PAD.B)) this.e.back = true;
    // stick / d-pad as menu navigation edges
    const nx = x > 0.55 ? 1 : x < -0.55 ? -1 : 0, ny = y > 0.55 ? 1 : y < -0.55 ? -1 : 0;
    if (nx && nx !== this.navPrev.x) this.e[nx > 0 ? 'right' : 'left'] = true;
    if (ny && ny !== this.navPrev.y) this.e[ny > 0 ? 'down' : 'up'] = true;
    this.navPrev = { x: nx, y: ny };
    if (anyBtn && gp.buttons.some((b, i) => btn(i) && !this.padPrev[i])) {
      this.e.any = true;
      // called straight after getGamepads() with a button down: browsers that treat that as a
      // user gesture (Chrome) will let audio start here, so controller players need no click
      this.onPadPress?.();
    }
    this.padPrev = gp.buttons.map((b, i) => btn(i));
  }

  // Continuous flight controls for this frame.
  flight() {
    let vx = 0, vy = 0;
    for (const k of this.keys) {
      const m = MOVE[k];
      if (m) { vx += m[0]; vy += m[1]; }
    }
    vx = Math.max(-1, Math.min(1, vx));
    vy = Math.max(-1, Math.min(1, vy));
    if (vx && vy) { vx *= Math.SQRT1_2; vy *= Math.SQRT1_2; }
    const p = this.padState;
    if (p.x || p.y) { vx = p.x; vy = p.y; }
    const has = (list) => list.some((k) => this.keys.has(k));
    return { vx, vy, fire: has(FIRE) || p.fire };
  }

  endFrame() {
    this.e = blank();
    this.pointer.moved = false;
  }
}

function blank() {
  return {
    pause: false, special: false, confirm: false, restart: false, mute: false, fullscreen: false, quit: false, any: false,
    up: false, down: false, left: false, right: false, back: false, click: false, chars: [],
  };
}
