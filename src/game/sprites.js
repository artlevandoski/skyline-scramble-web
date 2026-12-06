// Procedural sprite factory. Everything is drawn once with Canvas 2D paths and cached
// as an offscreen canvas, so the game needs no image assets and stays fast on mobile.
// To swap in hand-made art later, return {canvas, ox, oy} from an Image here instead.
import { SHAPES } from './aircraft-data.js';
import { TAU, mulberry32 } from '../engine/util.js';

const cache = new Map();

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function mirrorHalf(h) {
  const out = h.slice();
  for (let i = h.length - 2; i >= 1; i--) out.push([-h[i][0], h[i][1]]);
  return out;
}
const polysOf = (part) => (part.pair ? [part.pts, part.pts.map(([x, y]) => [-x, y])] : [mirrorHalf(part.pts)]);
function trace(c, poly) {
  c.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i];
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.closePath();
}

export function drawSprite(ctx, s, x, y, rot = 0, sx = 1, sy = 1) {
  if (!rot && sx === 1 && sy === 1) {
    ctx.drawImage(s.canvas, x - s.ox, y - s.oy);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  ctx.drawImage(s.canvas, -s.ox, -s.oy);
  ctx.restore();
}

// Generic cached custom sprite drawn around its centre.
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

// ------------------------------------------------------------------ aircraft
// opts.sweep: wing sweep 0..1 (for swing-wing types); opts.silhouette: flat colour (shadow / hit flash)
export function aircraftSprite(shapeId, len, opts = {}) {
  const sweep = opts.sweep ?? 0.5;
  const sil = opts.silhouette || null;
  const key = `ac|${shapeId}|${len}|${sweep}|${sil}`;
  let s = cache.get(key);
  if (s) return s;
  const def = SHAPES[shapeId];
  const parts = typeof def.parts === 'function' ? def.parts(sweep) : def.parts;
  let maxX = 0, minY = -1, maxY = 1;
  for (const p of parts) for (const [x, y] of p.pts) {
    maxX = Math.max(maxX, Math.abs(x));
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (const f of def.fins || []) {
    maxX = Math.max(maxX, Math.abs(f.x) + Math.abs(f.cant || 0) + f.w);
    maxY = Math.max(maxY, f.y1);
  }
  const u = len / 2, pad = 3;
  const cv = makeCanvas(maxX * 2 * u + pad * 2, (maxY - minY) * u + pad * 2);
  const c = cv.getContext('2d');
  const ox = cv.width / 2, oy = pad - minY * u;
  c.translate(ox, oy);
  c.scale(u, u);
  c.lineJoin = 'round';
  const col = (k) => sil || def.colors[k] || k;
  const lw = 1.5 / u;

  for (const part of parts) {
    const a = part.alpha ?? 1;
    c.globalAlpha = sil ? 1 : a;
    for (const poly of polysOf(part)) {
      trace(c, poly);
      c.fillStyle = col(part.c || 'base');
      c.fill();
      if (!sil && a === 1) {
        c.lineWidth = lw;
        c.strokeStyle = 'rgba(0,0,0,0.55)';
        c.stroke();
      }
    }
  }
  c.globalAlpha = 1;

  if (!sil) {
    // soft lighting from the upper-left
    c.globalCompositeOperation = 'source-atop';
    let g = c.createLinearGradient(-maxX, 0, maxX, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.20)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.30)');
    c.fillStyle = g;
    c.fillRect(-maxX - 1, minY - 1, maxX * 2 + 2, maxY - minY + 2);
    g = c.createLinearGradient(0, minY, 0, maxY);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    c.fillStyle = g;
    c.fillRect(-maxX - 1, minY - 1, maxX * 2 + 2, maxY - minY + 2);
    c.globalCompositeOperation = 'source-over';
    // spine highlight
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 1.2 / u;
    c.beginPath();
    c.moveTo(0, -0.9);
    c.lineTo(0, 0.8);
    c.stroke();
    if (def.decorate) def.decorate(c, u);
  }

  for (const n of def.nozzles || []) {
    for (const x of n.x ? [n.x, -n.x] : [0]) {
      c.beginPath();
      c.arc(x, n.y, n.r, 0, TAU);
      c.fillStyle = sil || '#2b2e33';
      c.fill();
      if (!sil) {
        c.beginPath();
        c.arc(x, n.y, n.r * 0.55, 0, TAU);
        c.fillStyle = '#121416';
        c.fill();
      }
    }
  }

  for (const f of def.fins || []) {
    for (const sgn of f.x ? [1, -1] : [0]) {
      const x = f.x * sgn, ct = (f.cant || 0) * sgn, hw = f.w / 2;
      const at = (t) => x + ct * t;
      trace(c, [[x - hw, f.y0 + 0.05], [x + hw, f.y0], [at(1) + hw, f.y1], [at(1) - hw, f.y1]]);
      c.fillStyle = col(f.c || 'dark');
      c.fill();
      if (!sil) {
        c.lineWidth = lw;
        c.strokeStyle = 'rgba(0,0,0,0.5)';
        c.stroke();
        if (f.stripe) {
          const y0 = f.y1 - (f.y1 - f.y0) * 0.35;
          const t0 = (y0 - f.y0) / (f.y1 - f.y0);
          trace(c, [[at(t0) - hw, y0], [at(t0) + hw, y0], [at(1) + hw, f.y1], [at(1) - hw, f.y1]]);
          c.fillStyle = col(f.stripe);
          c.fill();
        }
        c.beginPath();
        c.moveTo(x - hw * 0.4, f.y0 + 0.04);
        c.lineTo(at(1) - hw * 0.4, f.y1);
        c.strokeStyle = 'rgba(255,255,255,0.35)';
        c.stroke();
      }
    }
  }

  if (def.canopy && !sil) {
    for (const cp of Array.isArray(def.canopy) ? def.canopy : [def.canopy]) {
      c.beginPath();
      c.ellipse(0, cp.y, cp.w, cp.h / 2, 0, 0, TAU);
      const g = c.createLinearGradient(-cp.w, cp.y - cp.h / 2, cp.w, cp.y + cp.h / 2);
      g.addColorStop(0, '#a8d8f5');
      g.addColorStop(0.4, '#2f5f86');
      g.addColorStop(1, '#0d1b2a');
      c.fillStyle = g;
      c.fill();
      c.lineWidth = lw;
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      c.stroke();
      c.beginPath();
      c.ellipse(-cp.w * 0.3, cp.y - cp.h * 0.15, cp.w * 0.25, cp.h * 0.18, 0, 0, TAU);
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fill();
    }
  }
  s = { canvas: cv, ox, oy, u };
  cache.set(key, s);
  return s;
}

// ------------------------------------------------------------------ glows / bullets
// color as 'r,g,b'. soft=true -> no white core (smoke). Returns the raw canvas (for drawImage scaling).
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

export const BULLET_COLORS = { pink: '255,70,150', orange: '255,140,30', blue: '90,170,255', red: '255,60,50' };

export function bulletSprite(color, r) {
  const rgb = BULLET_COLORS[color] || color;
  return custom(`eb|${rgb}|${r}`, r * 5, r * 5, (c) => {
    const g = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.4);
    g.addColorStop(0, `rgba(${rgb},0.7)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r * 2.4, 0, TAU);
    c.fill();
    // dark rim keeps bullets readable on bright sand / snow
    c.fillStyle = 'rgba(40,0,20,0.85)';
    c.beginPath();
    c.arc(0, 0, r + 1.6, 0, TAU);
    c.fill();
    c.fillStyle = `rgb(${rgb})`;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(0, 0, r * 0.55, 0, TAU);
    c.fill();
  });
}

export function tracerSprite(kind) {
  const spec = {
    std: { w: 5, h: 22, rgb: '255,220,90' },
    heavy: { w: 8, h: 26, rgb: '255,150,50' },
    rapid: { w: 4, h: 24, rgb: '140,230,255' },
  }[kind];
  return custom(`tr|${kind}`, spec.w * 3, spec.h + 8, (c) => {
    const g = c.createLinearGradient(0, -spec.h / 2, 0, spec.h / 2);
    g.addColorStop(0, `rgba(${spec.rgb},1)`);
    g.addColorStop(1, `rgba(${spec.rgb},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, spec.w * 1.3, spec.h / 2, 0, 0, TAU);
    c.globalAlpha = 0.5;
    c.fill();
    c.globalAlpha = 1;
    c.beginPath();
    c.ellipse(0, -spec.h * 0.12, spec.w / 2, spec.h * 0.38, 0, 0, TAU);
    c.fillStyle = '#fff';
    c.fill();
  });
}

export function missileSprite(enemy = false) {
  return custom(`msl|${enemy}`, 14, 22, (c) => {
    c.fillStyle = enemy ? '#555b60' : '#eef1f3';
    c.fillRect(-2, -8, 4, 15);
    c.beginPath();
    c.moveTo(-2, -8);
    c.lineTo(0, -11);
    c.lineTo(2, -8);
    c.fillStyle = enemy ? '#d23a2a' : '#c8cdd2';
    c.fill();
    c.fillStyle = enemy ? '#3a3f44' : '#9aa3aa';
    c.beginPath();
    c.moveTo(-2, 3); c.lineTo(-5, 8); c.lineTo(-2, 7);
    c.moveTo(2, 3); c.lineTo(5, 8); c.lineTo(2, 7);
    c.fill();
  });
}

export function pickupSprite(kind) {
  const spec = {
    P: { fill: '#e2403a', text: 'P' },
    M: { fill: '#2fae55', text: 'M' },
    B: { fill: '#e8b52a', text: 'B' },
    '1UP': { fill: '#23b6d6', text: '1UP' },
  }[kind];
  if (kind === 'medal') {
    return custom('pk|medal', 30, 30, (c) => {
      const g = c.createRadialGradient(-3, -3, 1, 0, 0, 12);
      g.addColorStop(0, '#fff6c0');
      g.addColorStop(0.5, '#f2c230');
      g.addColorStop(1, '#a8740c');
      c.fillStyle = g;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 6 : 13, a = -Math.PI / 2 + (i * Math.PI) / 5;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.strokeStyle = '#6b4a06';
      c.lineWidth = 1.2;
      c.stroke();
    });
  }
  return custom(`pk|${kind}`, 36, 36, (c) => {
    c.beginPath();
    c.arc(0, 0, 15, 0, TAU);
    const g = c.createRadialGradient(-4, -5, 2, 0, 0, 15);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, spec.fill);
    g.addColorStop(1, '#1a1a1a');
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#fff';
    c.stroke();
    c.fillStyle = '#fff';
    c.font = `900 ${spec.text.length > 1 ? 11 : 18}px Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(spec.text, 0, 1);
  });
}

// ------------------------------------------------------------------ ground & sea units
const UNIT_COLORS = {
  desert: { body: '#a48a58', dark: '#6e5c38', light: '#c4ab78' },
  arctic: { body: '#c9d0d4', dark: '#7d878e', light: '#eef1f3' },
  ocean: { body: '#6d7450', dark: '#454a32', light: '#8f9670' },
};

export function unitSprite(name, theme = 'desert') {
  const col = UNIT_COLORS[theme] || UNIT_COLORS.desert;
  switch (name) {
    case 'tank':
      return custom(`u|tank|${theme}`, 34, 44, (c) => {
        c.fillStyle = '#2a2a26';
        c.fillRect(-15, -19, 7, 38);
        c.fillRect(8, -19, 7, 38);
        c.fillStyle = 'rgba(255,255,255,0.15)';
        for (let y = -18; y < 19; y += 4) { c.fillRect(-15, y, 7, 1.5); c.fillRect(8, y, 7, 1.5); }
        c.fillStyle = col.body;
        c.fillRect(-10, -16, 20, 33);
        c.strokeStyle = col.dark;
        c.lineWidth = 1.5;
        c.strokeRect(-10, -16, 20, 33);
        c.fillStyle = col.dark;
        c.fillRect(-7, -14, 14, 4);
      });
    case 'tankTurret':
      return custom(`u|tankT|${theme}`, 24, 48, (c) => {
        c.fillStyle = col.dark;
        c.fillRect(-2, -22, 4, 18);
        c.beginPath();
        c.arc(0, 0, 8, 0, TAU);
        c.fillStyle = col.light;
        c.fill();
        c.strokeStyle = col.dark;
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = col.dark;
        c.beginPath();
        c.arc(2, 2, 2.5, 0, TAU);
        c.fill();
      });
    case 'aaa':
      return custom(`u|aaa|${theme}`, 44, 44, (c) => {
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.beginPath();
        c.arc(3, 4, 19, 0, TAU);
        c.fill();
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          c.beginPath();
          c.ellipse(Math.cos(a) * 15, Math.sin(a) * 15, 5, 4, a, 0, TAU);
          c.fillStyle = i % 2 ? '#8b7d5a' : '#9d8f69';
          c.fill();
        }
        c.beginPath();
        c.arc(0, 0, 11, 0, TAU);
        c.fillStyle = col.dark;
        c.fill();
      });
    case 'aaaTurret':
      return custom(`u|aaaT|${theme}`, 26, 50, (c) => {
        c.fillStyle = '#2d2f2c';
        c.fillRect(-5, -23, 3, 20);
        c.fillRect(2, -23, 3, 20);
        c.fillStyle = col.body;
        c.fillRect(-7, -6, 14, 13);
        c.strokeStyle = col.dark;
        c.strokeRect(-7, -6, 14, 13);
      });
    case 'sam':
      return custom(`u|sam|${theme}`, 34, 52, (c) => {
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(-10, -20, 26, 46);
        c.fillStyle = '#2a2a26';
        for (const y of [-16, -4, 8, 18]) { c.fillRect(-14, y, 4, 7); c.fillRect(10, y, 4, 7); }
        c.fillStyle = col.body;
        c.fillRect(-11, -22, 22, 46);
        c.fillStyle = col.dark;
        c.fillRect(-11, 12, 22, 12);
        c.strokeStyle = col.dark;
        c.strokeRect(-11, -22, 22, 46);
      });
    case 'samTurret':
      return custom(`u|samT|${theme}`, 30, 44, (c) => {
        c.fillStyle = col.dark;
        c.fillRect(-10, -12, 20, 24);
        c.fillStyle = '#e9ecee';
        for (const x of [-7, -2.5, 2, 6.5]) {
          c.fillRect(x - 1, -18, 3, 26);
          c.fillStyle = '#c23b2e';
          c.fillRect(x - 1, -18, 3, 3);
          c.fillStyle = '#e9ecee';
        }
      });
    case 'boat':
      return custom('u|boat', 36, 84, (c) => {
        const hull = [[0, -38], [8, -26], [12, -8], [12, 30], [9, 38], [0, 38]];
        trace(c, mirrorHalf(hull));
        c.fillStyle = '#5b646b';
        c.fill();
        c.strokeStyle = '#2b3135';
        c.lineWidth = 1.5;
        c.stroke();
        c.save();
        c.scale(0.8, 0.9);
        trace(c, mirrorHalf(hull));
        c.fillStyle = '#7b858c';
        c.fill();
        c.restore();
        c.fillStyle = '#9aa4ab';
        c.fillRect(-6, -2, 12, 16);
        c.fillStyle = '#3e454a';
        c.fillRect(-4, 18, 8, 6);
      });
    case 'boatTurret':
      return custom('u|boatT', 18, 36, (c) => {
        c.fillStyle = '#2f3438';
        c.fillRect(-1.5, -15, 3, 13);
        c.beginPath();
        c.arc(0, 0, 5.5, 0, TAU);
        c.fillStyle = '#a5aeb5';
        c.fill();
        c.strokeStyle = '#2f3438';
        c.stroke();
      });
    case 'turretBig':
      return custom('u|turretBig', 40, 72, (c) => {
        c.fillStyle = '#2b3135';
        c.fillRect(-5, -32, 3, 26);
        c.fillRect(2, -32, 3, 26);
        c.beginPath();
        c.arc(0, 0, 13, 0, TAU);
        c.fillStyle = '#7d878e';
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = '#2b3135';
        c.stroke();
        c.beginPath();
        c.arc(-3, -3, 6, 0, TAU);
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.fill();
      });
    case 'vls':
      return custom('u|vls', 44, 44, (c) => {
        c.fillStyle = '#3e454b';
        c.fillRect(-18, -18, 36, 36);
        c.strokeStyle = '#22272b';
        c.lineWidth = 2;
        c.strokeRect(-18, -18, 36, 36);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          c.fillStyle = '#5c656c';
          c.beginPath();
          c.arc(-11 + i * 11, -11 + j * 11, 4, 0, TAU);
          c.fill();
        }
      });
    case 'ciws':
      return custom('u|ciws', 24, 36, (c) => {
        c.fillStyle = '#2b3135';
        c.fillRect(-1.5, -15, 3, 10);
        c.beginPath();
        c.arc(0, 0, 8, 0, TAU);
        c.fillStyle = '#e4e7e9';
        c.fill();
        c.strokeStyle = '#6b747a';
        c.stroke();
      });
    case 'pod':
      return custom('u|pod', 16, 40, (c) => {
        c.beginPath();
        c.ellipse(0, 0, 5, 16, 0, 0, TAU);
        c.fillStyle = '#9aa3ab';
        c.fill();
        c.strokeStyle = '#4a5157';
        c.stroke();
        c.fillStyle = '#2b3135';
        c.fillRect(-1.5, 12, 3, 8);
      });
    case 'scorch':
      return custom('u|scorch', 64, 64, (c) => {
        const g = c.createRadialGradient(0, 0, 2, 0, 0, 30);
        g.addColorStop(0, 'rgba(20,14,10,0.85)');
        g.addColorStop(0.6, 'rgba(40,30,20,0.45)');
        g.addColorStop(1, 'rgba(40,30,20,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, 30, 0, TAU);
        c.fill();
      });
    case 'kirov':
      return custom('u|kirov', 110, 470, drawKirov);
    case 'carrier':
      return custom('u|carrier', 200, 720, drawCarrier);
    case 'fortress':
      return custom('u|fortress', 480, 340, drawFortress);
  }
  return null;
}

function drawKirov(c) {
  const hull = [[0, -226], [12, -200], [26, -160], [38, -100], [44, -30], [45, 60], [43, 140], [38, 195], [30, 222], [0, 226]];
  const full = mirrorHalf(hull);
  trace(c, full);
  c.fillStyle = '#4a535a';
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#1f2529';
  c.stroke();
  c.save();
  c.scale(0.86, 0.95);
  trace(c, full);
  c.fillStyle = '#6c767d';
  c.fill();
  c.clip();
  c.strokeStyle = 'rgba(0,0,0,0.12)';
  c.lineWidth = 1;
  for (let y = -230; y < 230; y += 12) {
    c.beginPath();
    c.moveTo(-50, y);
    c.lineTo(50, y);
    c.stroke();
  }
  c.restore();
  // granit launcher deck
  for (let r = 0; r < 3; r++) for (let q = -2; q < 2; q++) {
    c.fillStyle = '#3d454b';
    c.fillRect(q * 9 + 1, -78 + r * 9, 7, 7);
  }
  // superstructure
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.fillRect(-20, -26, 52, 104);
  c.fillStyle = '#88929a';
  c.fillRect(-25, -32, 50, 102);
  c.fillStyle = '#a6afb5';
  c.fillRect(-19, -26, 38, 42);
  c.fillStyle = '#5b646a';
  c.fillRect(-14, 34, 28, 30);
  c.fillStyle = '#2f3438';
  c.fillRect(-9, 40, 18, 18);
  c.strokeStyle = '#2c3236';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-22, 0); c.lineTo(22, 0);
  c.moveTo(0, -22); c.lineTo(0, 20);
  c.stroke();
  c.beginPath();
  c.arc(0, -8, 8, 0, TAU);
  c.fillStyle = '#dde2e6';
  c.fill();
  // helipad
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 196, 14, 0, TAU);
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.font = 'bold 14px Arial';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('H', 0, 197);
}

function drawFortress(c) {
  // concrete hexagonal missile complex, top-down
  const hex = (r, sy = 0.75) => {
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      c.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * sy);
    }
    c.closePath();
  };
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.save();
  c.translate(12, 14);
  hex(170);
  c.fill();
  c.restore();
  hex(170);
  c.fillStyle = '#6f7471';
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = '#3d413f';
  c.stroke();
  hex(140);
  c.fillStyle = '#868b88';
  c.fill();
  // access roads / blast trenches
  c.strokeStyle = 'rgba(40,44,42,0.6)';
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(-190, 40); c.lineTo(190, 40);
  c.moveTo(-150, -90); c.lineTo(0, 0); c.lineTo(150, -90);
  c.moveTo(-90, 90); c.lineTo(0, 0); c.lineTo(90, 90);
  c.stroke();
  // pads for the turrets
  c.fillStyle = '#5c615e';
  for (const [x, y, r] of [[-150, -90, 30], [150, -90, 30], [-90, 90, 30], [90, 90, 30], [-190, 40, 24], [190, 40, 24]]) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  // command bunker
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath(); c.arc(8, 8, 62, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(-20, -20, 10, 0, 0, 62);
  g.addColorStop(0, '#b4b9b6');
  g.addColorStop(1, '#5d625f');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, 60, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#3a3e3c';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#2b2f2d';
  c.fillRect(-22, -6, 44, 12);
  // radar mast
  c.strokeStyle = '#2b2f2d';
  c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, -100); c.lineTo(0, -60); c.stroke();
  c.fillStyle = '#d9dddb';
  c.beginPath(); c.ellipse(0, -104, 22, 7, 0, 0, Math.PI * 2); c.fill();
}

function drawCarrier(c) {
  // wake below the stern
  const wg = c.createLinearGradient(0, 280, 0, 360);
  wg.addColorStop(0, 'rgba(235,245,255,0.7)');
  wg.addColorStop(1, 'rgba(235,245,255,0)');
  c.fillStyle = wg;
  c.beginPath();
  c.moveTo(-40, 278);
  c.lineTo(40, 278);
  c.lineTo(70, 360);
  c.lineTo(-70, 360);
  c.closePath();
  c.fill();
  const hull = [[0, -300], [22, -282], [42, -250], [54, -190], [58, -80], [58, 200], [52, 268], [0, 282]];
  trace(c, mirrorHalf(hull));
  c.fillStyle = '#3d4248';
  c.fill();
  // angled deck sponson
  trace(c, [[-58, -40], [-92, 50], [-92, 230], [-56, 272], [-50, 0]]);
  c.fill();
  // flight deck
  c.save();
  c.scale(0.94, 0.97);
  trace(c, mirrorHalf(hull));
  c.restore();
  c.fillStyle = '#4c5258';
  c.fill();
  trace(c, [[-54, -36], [-86, 50], [-86, 226], [-52, 262], [-46, 0]]);
  c.fill();
  // markings
  c.setLineDash([14, 10]);
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-64, 262);
  c.lineTo(-8, -40);
  c.stroke();
  c.setLineDash([]);
  c.strokeStyle = 'rgba(255,220,60,0.7)';
  c.beginPath();
  c.moveTo(-82, 240); c.lineTo(-30, -36);
  c.moveTo(-40, 266); c.lineTo(10, -20);
  c.stroke();
  // bow catapults
  c.strokeStyle = 'rgba(210,215,220,0.8)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-14, -280); c.lineTo(-14, -140);
  c.moveTo(16, -268); c.lineTo(16, -130);
  c.stroke();
  // elevators
  c.fillStyle = '#373c41';
  c.fillRect(44, -60, 14, 40);
  c.fillRect(44, 110, 14, 40);
  // island
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillRect(42, 26, 26, 82);
  c.fillStyle = '#7e868c';
  c.fillRect(36, 20, 22, 78);
  c.fillStyle = '#9aa3a9';
  c.fillRect(39, 24, 16, 30);
  c.fillStyle = '#2b3035';
  c.fillRect(40, 62, 14, 10);
  c.fillStyle = '#ffffff';
  c.font = 'bold 26px Arial';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.globalAlpha = 0.65;
  c.fillText('7', 0, 200);
  c.globalAlpha = 1;
  // parked jets
  const jet = aircraftSprite('fa18', 30);
  const tom = aircraftSprite('f14', 32, { sweep: 1 });
  for (const [x, y, r, s] of [[32, -170, 2.4, jet], [34, -130, 2.4, jet], [34, 150, 2.6, tom], [30, 190, 2.6, tom], [-70, 120, -0.6, jet]]) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.drawImage(s.canvas, -s.ox, -s.oy);
    c.restore();
  }
}

// ------------------------------------------------------------------ decor & clouds
export function decorSprite(kind, variant) {
  const R = mulberry32(variant * 7919 + kind.length * 104729);
  switch (kind) {
    case 'island': {
      const size = 130 + variant * 45;
      return custom(`d|island|${variant}`, size * 1.5, size * 1.5, (c) => {
        const blob = (scale) => {
          c.beginPath();
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * TAU;
            const r = size * 0.5 * scale * (0.78 + 0.12 * Math.sin(a * 3 + variant) + 0.08 * Math.sin(a * 5 + variant * 2));
            c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85);
          }
          c.closePath();
        };
        blob(1.3); c.fillStyle = 'rgba(70,170,200,0.35)'; c.fill();
        blob(1.12); c.fillStyle = 'rgba(110,200,215,0.45)'; c.fill();
        blob(1.0); c.fillStyle = '#e2d39f'; c.fill();
        blob(0.86); c.fillStyle = '#4e7c38'; c.fill();
        blob(0.55); c.fillStyle = '#3a6229'; c.fill();
        for (let i = 0; i < 40; i++) {
          const a = R() * TAU, r = R() * size * 0.35;
          c.beginPath();
          c.arc(Math.cos(a) * r, Math.sin(a) * r * 0.85, 3 + R() * 5, 0, TAU);
          c.fillStyle = R() > 0.5 ? '#2f5322' : '#5d8c45';
          c.fill();
        }
      });
    }
    case 'compound':
      return custom(`d|compound|${variant}`, 170, 170, (c) => {
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.fillRect(-66, -62, 136, 136);
        c.fillStyle = '#b89462';
        c.fillRect(-70, -70, 140, 140);
        c.strokeStyle = '#7d6440';
        c.lineWidth = 4;
        c.strokeRect(-68, -68, 136, 136);
        for (let i = 0; i < 5; i++) {
          const w = 24 + R() * 30, h = 20 + R() * 30, x = -60 + R() * (120 - w), y = -60 + R() * (120 - h);
          c.fillStyle = 'rgba(0,0,0,0.3)';
          c.fillRect(x + 5, y + 6, w, h);
          c.fillStyle = '#ddc8a3';
          c.fillRect(x, y, w, h);
          c.strokeStyle = '#9a835e';
          c.lineWidth = 1.5;
          c.strokeRect(x, y, w, h);
        }
      });
    case 'tanks':
      return custom(`d|tanks|${variant}`, 150, 120, (c) => {
        const spots = [[-40, -20], [10, -25], [-20, 28], [40, 20]];
        c.strokeStyle = '#6d6a60';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-60, 0); c.lineTo(60, 0);
        c.stroke();
        for (const [x, y] of spots) {
          const r = 16 + R() * 8;
          c.fillStyle = 'rgba(0,0,0,0.3)';
          c.beginPath(); c.arc(x + 5, y + 6, r, 0, TAU); c.fill();
          c.fillStyle = '#d4d3cb';
          c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
          c.strokeStyle = '#8e8c84';
          c.lineWidth = 2;
          c.stroke();
          c.beginPath(); c.arc(x, y, r * 0.4, 0, TAU); c.stroke();
        }
      });
    case 'mesa':
      return custom(`d|mesa|${variant}`, 190, 160, (c) => {
        const blob = (s, ox = 0, oy = 0) => {
          c.beginPath();
          for (let i = 0; i <= 24; i++) {
            const a = (i / 24) * TAU, r = (55 + 20 * Math.sin(a * 2 + variant) + R() * 10) * s;
            c.lineTo(ox + Math.cos(a) * r * 1.3, oy + Math.sin(a) * r);
          }
          c.closePath();
        };
        blob(1, 10, 12); c.fillStyle = 'rgba(70,40,15,0.35)'; c.fill();
        blob(1); c.fillStyle = '#9b6c3f'; c.fill();
        blob(0.8, -4, -4); c.fillStyle = '#b98652'; c.fill();
      });
    case 'hangar':
      return custom(`d|hangar|${variant}`, 220, 150, (c) => {
        c.fillStyle = '#a9b2b9';
        c.fillRect(-105, 20, 210, 50);
        for (let i = 0; i < 3; i++) {
          const x = -95 + i * 66;
          c.fillStyle = 'rgba(0,0,0,0.3)';
          c.fillRect(x + 6, -46, 56, 64);
          const g = c.createLinearGradient(x, 0, x + 56, 0);
          g.addColorStop(0, '#9aa3aa');
          g.addColorStop(0.5, '#cfd5da');
          g.addColorStop(1, '#79828a');
          c.fillStyle = g;
          c.fillRect(x, -52, 56, 66);
          c.fillStyle = '#ffffff';
          c.fillRect(x, -52, 56, 6);
        }
      });
    case 'radar':
      return custom(`d|radar|${variant}`, 120, 120, (c) => {
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.beginPath(); c.arc(8, 8, 30, 0, TAU); c.fill();
        const g = c.createRadialGradient(-10, -10, 4, 0, 0, 30);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, '#a9b3bb');
        c.fillStyle = g;
        c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.fill();
        c.fillStyle = '#7f8890';
        c.fillRect(24, 18, 30, 22);
      });
    case 'rocks':
      return custom(`d|rocks|${variant}`, 160, 130, (c) => {
        for (let i = 0; i < 7; i++) {
          const x = (R() - 0.5) * 100, y = (R() - 0.5) * 70, r = 10 + R() * 20;
          c.fillStyle = 'rgba(40,50,60,0.3)';
          c.beginPath(); c.ellipse(x + 6, y + 6, r * 1.2, r, 0.4, 0, TAU); c.fill();
          c.fillStyle = '#7e8790';
          c.beginPath(); c.ellipse(x, y, r * 1.2, r, 0.4, 0, TAU); c.fill();
          c.fillStyle = '#f4f7f9';
          c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.3, r * 0.7, r * 0.5, 0.4, 0, TAU); c.fill();
        }
      });
  }
  return null;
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
