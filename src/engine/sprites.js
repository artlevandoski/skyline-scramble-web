// Small procedural sprite helpers shared by the game: offscreen canvases, cached glow and cloud sprites.
import { TAU, mulberry32 } from './util.js';

const cache = new Map();

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function custom(key, w, h, draw) {
  let s = cache.get(key);
  if (s) return s;
  const cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  c.translate(cv.width / 2, cv.height / 2);
  c.lineJoin = 'round';
  draw(c, w, h);
  s = { canvas: cv, ox: cv.width / 2, oy: cv.height / 2 };
  cache.set(key, s);
  return s;
}

export function glowSprite(color, r, soft = false) {
  return custom(`glow|${color}|${r}|${soft}`, r * 2, r * 2, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    if (soft) {
      g.addColorStop(0, `rgba(${color},1)`);
      g.addColorStop(0.5, `rgba(${color},0.5)`);
      g.addColorStop(1, `rgba(${color},0)`);
    } else {
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, `rgba(${color},0.95)`);
      g.addColorStop(1, `rgba(${color},0)`);
    }
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
  }).canvas;
}

export function cloudSprite(variant) {
  return custom(`cloud|${variant}`, 320, 220, (c) => {
    const R = mulberry32(variant * 31337 + 7);
    for (let i = 0; i < 18; i++) {
      const x = (R() - 0.5) * 200, y = (R() - 0.5) * 100, r = 30 + R() * 45;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.6, 'rgba(250,252,255,0.35)');
      g.addColorStop(1, 'rgba(250,252,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    }
  });
}
