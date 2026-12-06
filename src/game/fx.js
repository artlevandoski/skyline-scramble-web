// Particle effects: fireballs, smoke, sparks, shock rings, debris, score popups,
// plus screen shake and flash state.
import { TAU, rand, compact } from '../engine/util.js';
import { glowSprite } from './sprites.js';
import { MONO } from '../config.js';

const FIRE = ['255,250,220', '255,190,70', '255,110,30', '190,50,20'];

export class FX {
  constructor() {
    this.p = [];
    this.texts = [];
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '255,255,255';
  }

  clear() {
    this.p.length = 0;
    this.texts.length = 0;
    this.shake = 0;
    this.flash = 0;
  }

  add(o) {
    if (this.p.length < 1600) this.p.push(o);
  }

  explode(x, y, size = 1, vx = 0, vy = 0) {
    const n = Math.max(4, Math.round(9 * size));
    const sq = Math.sqrt(size);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(10, 110) * sq;
      this.add({ k: 'fire', x: x + rand(-8, 8) * sq, y: y + rand(-8, 8) * sq, vx: vx * 0.3 + Math.cos(a) * s, vy: vy * 0.3 + Math.sin(a) * s, life: -rand(0, 0.1 * size), max: rand(0.35, 0.7) * (0.8 + sq * 0.25), r: rand(9, 18) * sq });
    }
    for (let i = 0; i < n * 0.6; i++) {
      const a = rand(0, TAU), s = rand(10, 50) * sq;
      this.add({ k: 'smoke', x: x + rand(-10, 10) * sq, y: y + rand(-10, 10) * sq, vx: vx * 0.2 + Math.cos(a) * s, vy: vy * 0.2 + Math.sin(a) * s + 25, life: -rand(0.05, 0.25), max: rand(0.8, 1.6), r: rand(8, 15) * sq });
    }
    for (let i = 0; i < n * 1.2; i++) {
      const a = rand(0, TAU), s = rand(160, 460) * sq;
      this.add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.2, 0.5), r: 2 });
    }
    if (size >= 1.2) this.add({ k: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.45, r: 50 * sq });
    if (size >= 0.9) {
      for (let i = 0; i < n * 0.35; i++) {
        const a = rand(0, TAU), s = rand(60, 220) * sq;
        this.add({ k: 'debris', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.6, 1.3), r: rand(1.5, 4), rot: rand(0, TAU), vr: rand(-12, 12) });
      }
    }
    this.shake = Math.max(this.shake, Math.min(16, size * 3));
  }

  sparks(x, y, n = 3, color = '255,220,120') {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(80, 240);
      this.add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.1, 0.25), r: 1.5, color });
    }
  }

  smoke(x, y, r = 5, max = 0.6, vx = 0, vy = 40, color = null) {
    this.add({ k: 'smoke', x, y, vx, vy, life: 0, max, r, color });
  }

  ring(x, y, r, max = 0.5) {
    this.add({ k: 'ring', x, y, vx: 0, vy: 0, life: 0, max, r });
  }

  text(x, y, str, color = '#ffe680', size = 16) {
    // stack above recent popups at the same spot instead of overlapping them
    for (let guard = 0; guard < 6; guard++) {
      const clash = this.texts.some((t) => t.t < 0.6 && Math.abs(t.x - x) < 70 && Math.abs(t.y - y) < size + 2);
      if (!clash) break;
      y -= size + 4;
    }
    this.texts.push({ x, y, str, color, size, t: 0 });
  }

  update(dt) {
    for (const p of this.p) {
      p.life += dt;
      if (p.life < 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = p.k === 'spark' ? 3 : p.k === 'debris' ? 1.2 : 2.2;
      const f = Math.exp(-drag * dt);
      p.vx *= f;
      p.vy *= f;
      if (p.k === 'debris') p.rot += p.vr * dt;
    }
    compact(this.p, (p) => p.life < p.max);
    for (const t of this.texts) {
      t.t += dt;
      t.y -= 30 * dt;
    }
    compact(this.texts, (t) => t.t < 1.1);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 1.8);
  }

  render(ctx) {
    for (const p of this.p) {
      if (p.life < 0) continue;
      const k = p.life / p.max;
      if (p.k === 'smoke') {
        const r = p.r * (1 + k * 1.6);
        ctx.globalAlpha = (1 - k) * 0.5;
        ctx.drawImage(glowSprite(p.color || '70,70,75', 32, true), p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.k === 'debris') {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#2a2420';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
        ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.p) {
      if (p.life < 0) continue;
      const k = p.life / p.max;
      if (p.k === 'fire') {
        const ci = Math.min(3, Math.floor(k * 4));
        const r = p.r * (0.6 + k * 0.9);
        ctx.globalAlpha = 1 - k * k;
        ctx.drawImage(glowSprite(FIRE[ci], 32), p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.k === 'spark') {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = `rgb(${p.color || '255,220,140'})`;
        ctx.lineWidth = p.r;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
        ctx.stroke();
      } else if (p.k === 'ring') {
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = 'rgb(255,220,160)';
        ctx.lineWidth = 4 * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.3 + k * 1.4), 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, (1.1 - t.t) * 3);
      ctx.font = `bold ${t.size}px ${MONO}`;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillText(t.str, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
