// Menu widget + text helpers. Menus work with mouse hover/click, touch tap,
// keyboard arrows/Enter and gamepad d-pad/A.
import { VIEW_W, FONT } from '../config.js';

export function drawText(ctx, str, x, y, o = {}) {
  const { size = 20, color = '#fff', align = 'center', weight = 700, font = FONT, shadow = true, italic = false, base = 'middle', glow = null, alpha = 1 } = o;
  ctx.globalAlpha = alpha;
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText(str, x + 2, y + 2);
  }
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = size * 0.7;
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

export function wrapText(ctx, str, maxW) {
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, { fill = 'rgba(8,16,30,0.78)', stroke = 'rgba(255,255,255,0.18)', lw = 1.5, r = 10 } = {}) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

export const hit = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

// items: [{ label: () => string, action?: fn, adjust?: (dir) => void }]
export class Menu {
  constructor(items, { y = 520, spacing = 66, width = 420, height = 56 } = {}) {
    this.items = items;
    this.index = 0;
    this.y = y;
    this.spacing = spacing;
    this.width = width;
    this.height = height;
  }

  rect(i) {
    return { x: VIEW_W / 2 - this.width / 2, y: this.y + i * this.spacing - this.height / 2, w: this.width, h: this.height };
  }

  update(input, audio) {
    const e = input.e;
    const n = this.items.length;
    if (e.up) { this.index = (this.index + n - 1) % n; audio.play('select'); }
    if (e.down) { this.index = (this.index + 1) % n; audio.play('select'); }
    const it = this.items[this.index];
    if (e.left && it.adjust) { it.adjust(-1); audio.play('select'); }
    if (e.right && it.adjust) { it.adjust(1); audio.play('select'); }
    if (input.pointer.moved) {
      for (let i = 0; i < n; i++) {
        if (hit(input.pointer, this.rect(i)) && this.index !== i) { this.index = i; audio.play('select'); }
      }
    }
    if (e.confirm) { this.activate(this.index, 1, audio); return; }
    for (const c of input.clicks) {
      for (let i = 0; i < n; i++) {
        const r = this.rect(i);
        if (hit(c, r)) {
          this.index = i;
          const rel = (c.x - r.x) / r.w;
          this.activate(i, rel < 0.3 ? -1 : 1, audio);
          return;
        }
      }
    }
  }

  activate(i, dir, audio) {
    const it = this.items[i];
    audio.play('confirm');
    if (it.adjust) it.adjust(dir);
    else if (it.action) it.action();
  }

  render(ctx, t) {
    for (let i = 0; i < this.items.length; i++) {
      const r = this.rect(i);
      const sel = i === this.index;
      const it = this.items[i];
      panel(ctx, r.x, r.y, r.w, r.h, {
        fill: sel ? 'rgba(255,180,40,0.22)' : 'rgba(8,16,30,0.7)',
        stroke: sel ? `rgba(255,200,80,${0.7 + Math.sin(t * 6) * 0.3})` : 'rgba(255,255,255,0.15)',
        lw: sel ? 2.5 : 1.5,
        r: 8,
      });
      const label = typeof it.label === 'function' ? it.label() : it.label;
      drawText(ctx, label, VIEW_W / 2, r.y + r.h / 2 + 1, { size: 24, color: sel ? '#ffe7a6' : '#dfe8f0', weight: 800 });
      if (it.adjust && sel) {
        drawText(ctx, '◀', r.x + 26, r.y + r.h / 2 + 1, { size: 20, color: '#ffcc55', shadow: false });
        drawText(ctx, '▶', r.x + r.w - 26, r.y + r.h / 2 + 1, { size: 20, color: '#ffcc55', shadow: false });
      }
    }
  }
}
