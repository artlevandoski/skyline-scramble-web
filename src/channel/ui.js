// Shared canvas UI helpers: shadowed labels, panels, key caps, fitting and wrapping text.
import { FONT } from '../config.js';

export function label(ctx, str, x, y, size, color, align = 'center', font = FONT) {
  ctx.font = `bold ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// label shrunk to fit a width
export function fitLabel(ctx, str, x, y, size, color, maxW, font = FONT, align = 'left') {
  let sz = size;
  ctx.font = `bold ${sz}px ${font}`;
  while (ctx.measureText(str).width > maxW && sz > 10) { sz -= 1; ctx.font = `bold ${sz}px ${font}`; }
  label(ctx, str, x, y, sz, color, align, font);
}

// greedy word wrap using the current ctx.font
export function wrap(ctx, str, maxW) {
  const out = [];
  let ln = '';
  for (const word of str.split(' ')) {
    const t = ln ? ln + ' ' + word : word;
    if (ctx.measureText(t).width > maxW && ln) { out.push(ln); ln = word; } else ln = t;
  }
  if (ln) out.push(ln);
  return out;
}

export function plate(ctx, x, y, w, h, fill = 'rgba(8,14,22,0.62)', stroke = 'rgba(255,255,255,0.12)', r = 10) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export function keycap(ctx, text, x, y, round) {
  ctx.font = `bold 14px ${FONT}`;
  const w = round ? 28 : ctx.measureText(text).width + 18;
  ctx.fillStyle = '#e8edf0';
  ctx.beginPath();
  if (round) ctx.arc(x + 14, y + 8, 14, 0, Math.PI * 2);
  else ctx.roundRect(x, y - 4, w, 24, 5);
  ctx.fill();
  ctx.fillStyle = '#152029';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + 8);
}

export const COLORS = {
  cream: '#f3e6c0', brass: '#c9a24f', muted: '#8f9cab', text: '#dfe8ee', red: '#ff6a50', blue: '#9fd0ff',
  panel: 'rgba(9,15,24,0.88)',
};
