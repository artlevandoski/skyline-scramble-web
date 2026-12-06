import { VIEW_W, VIEW_H } from '../config.js';

// Scales the fixed logical view (VIEW_W x VIEW_H) to fit the window, letterboxed,
// with devicePixelRatio support for crisp rendering.
export class Display {
  // w/h: logical view size (defaults to the config view); backdrop: letterbox colour.
  constructor(canvas, w = VIEW_W, h = VIEW_H, backdrop = '#05070c') {
    this.canvas = canvas;
    this.w = w;
    this.h = h;
    this.backdrop = backdrop;
    this.onBackdrop = null; // optional (ctx, display) => paints the letterbox area (e.g. a cabinet bezel)
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.dpr = 1;
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.scale = Math.min(w / this.w, h / this.h);
    this.dpr = dpr;
    this.offX = (w - this.w * this.scale) / 2;
    this.offY = (h - this.h * this.scale) / 2;
  }

  begin() {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = this.backdrop;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.onBackdrop) {
      this.onBackdrop(c, this);
      c.setTransform(1, 0, 0, 1, 0, 0);
    }
    const s = this.scale * this.dpr;
    c.setTransform(s, 0, 0, s, this.offX * this.dpr, this.offY * this.dpr);
    c.save();
    c.beginPath();
    c.rect(0, 0, this.w, this.h);
    c.clip();
  }

  end() {
    const c = this.ctx;
    c.restore();
    // subtle frame around the play field when letterboxed
    c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.lineWidth = 2;
    c.strokeRect(-1, -1, this.w + 2, this.h + 2);
  }

  // Convert client (CSS pixel) coordinates to logical view coordinates.
  toView(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left - this.offX) / this.scale,
      y: (clientY - r.top - this.offY) / this.scale,
    };
  }
}
