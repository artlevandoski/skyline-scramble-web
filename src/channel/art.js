// Procedural art for The Channel, 1940: aircraft lookup, bullets, London skyline.
// Original Canvas-drawn shapes, cached to offscreen canvases.
import { makeCanvas } from '../engine/sprites.js';
import { TAU, mulberry32 } from '../engine/util.js';
import { spitfireSprite } from './spitfire-art.js';
import { enemySprite } from './enemy-art.js';

const cache = new Map();

// ------------------------------------------------------------------ aircraft
// Detailed, real-proportion aircraft live in spitfire-art.js and enemy-art.js.
// Returns {canvas, ox, oy, k}. sil: flat colour (shadow / hit flash).
export function planeSprite(type, len, sil = null) {
  return type === 'spitfire' ? spitfireSprite(len, sil) : enemySprite(type, len, sil);
}

// Simple sprite drawing with rotation and x/y scale (bank and altitude).
export function blit(ctx, s, x, y, rot = 0, sx = 1, sy = 1, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  const k = s.k || 1; // supersampled sprites are drawn at 1/k
  ctx.scale(sx / k, sy / k);
  ctx.drawImage(s.canvas, -s.ox, -s.oy);
  ctx.restore();
}

// ------------------------------------------------------------------ bullets
export function tracer() {
  return custom('tracer', 12, 34, (c) => {
    const g = c.createLinearGradient(0, -16, 0, 16);
    g.addColorStop(0, 'rgba(255,250,210,1)');
    g.addColorStop(0.4, 'rgba(255,200,80,0.9)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, 3.2, 16, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(0, -8, 1.6, 6, 0, 0, TAU);
    c.fill();
  });
}

// Enemy rounds: hot red core with a dark rim so they read on sea, cloud and land alike.
export function enemyBullet(r = 6) {
  return custom(`eb${r}`, r * 6, r * 6, (c) => {
    const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.8);
    g.addColorStop(0, 'rgba(255,90,60,0.65)');
    g.addColorStop(1, 'rgba(255,90,60,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r * 2.8, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(40,0,0,0.9)';
    c.beginPath();
    c.arc(0, 0, r + 2, 0, TAU);
    c.fill();
    c.fillStyle = '#ff5a3c';
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.fill();
    c.fillStyle = '#fff4c8';
    c.beginPath();
    c.arc(0, 0, r * 0.5, 0, TAU);
    c.fill();
  });
}

// SC 250-style bomb, nose down, fins up
export function bombSprite() {
  return custom('bomb', 16, 36, (c) => {
    c.fillStyle = '#2e332c';
    c.beginPath(); c.ellipse(0, 4, 4.5, 11, 0, 0, TAU); c.fill();
    c.fillRect(-5.5, -12, 11, 3);
    c.fillRect(-1, -14, 2, 8);
    c.fillStyle = 'rgba(255,255,255,0.3)';
    c.beginPath(); c.ellipse(-1.5, 3, 1.2, 7, 0, 0, TAU); c.fill();
    c.fillStyle = '#c9a43a';
    c.fillRect(-4.4, -4, 8.8, 1.6);
  });
}

export function custom(key, w, h, draw) {
  let s = cache.get(key);
  if (s) return s;
  const cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  c.translate(cv.width / 2, cv.height / 2);
  draw(c, w, h);
  s = { canvas: cv, ox: cv.width / 2, oy: cv.height / 2 };
  cache.set(key, s);
  return s;
}

// ------------------------------------------------------------------ London
// The destination vista: Houses of Parliament, Victoria Tower and the Elizabeth Tower
// (Big Ben) on the Thames at dusk, seen across the haze behind the player.
// Drawn once into a canvas that covers y = top .. 1080 of the view.
export const LONDON_TOP = 840;
export function londonSprite(w) {
  return custom(`london|${w}`, w, 1080 - LONDON_TOP, (c, W, H) => {
    c.translate(-W / 2, -H / 2);
    const y0 = LONDON_TOP; // helper: convert view y to local y
    const Y = (y) => y - y0;
    // haze: fades in from the sea so the skyline reads as distant
    let g = c.createLinearGradient(0, Y(LONDON_TOP), 0, Y(1080));
    g.addColorStop(0, 'rgba(70,60,90,0)');
    g.addColorStop(0.32, 'rgba(92,74,98,0.75)');
    g.addColorStop(0.55, 'rgba(150,100,96,0.95)');
    g.addColorStop(0.72, 'rgba(120,84,90,1)');
    g.addColorStop(1, 'rgba(40,36,58,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    const R = mulberry32(1940);
    // far city: low pale silhouettes, St Paul's dome on the right
    c.fillStyle = 'rgba(70,58,82,0.85)';
    for (let x = 0; x < W; ) {
      const bw = 20 + R() * 50, bh = 10 + R() * 26;
      c.fillRect(x, Y(1012) - bh, bw, bh + 10);
      x += bw - 4;
    }
    c.beginPath();
    c.arc(1250, Y(990), 18, Math.PI, 0);
    c.fill();
    c.fillRect(1232, Y(990), 36, 22);
    c.fillRect(1248, Y(960), 4, 14);

    const ink = '#1d1a2c';
    c.fillStyle = ink;
    // Thames embankment line
    c.fillRect(0, Y(1022), W, 10);
    // Houses of Parliament: long Gothic facade with pinnacles
    c.fillRect(420, Y(985), 490, 40);
    for (let x = 424; x < 906; x += 18) {
      c.fillRect(x, Y(976), 5, 10);
      c.beginPath();
      c.moveTo(x - 1, Y(976));
      c.lineTo(x + 2.5, Y(966));
      c.lineTo(x + 6, Y(976));
      c.fill();
    }
    // stepped wings of the facade
    c.fillRect(470, Y(975), 60, 12);
    c.fillRect(780, Y(975), 70, 12);
    // central spire
    c.fillRect(640, Y(950), 24, 40);
    c.beginPath();
    c.moveTo(636, Y(950));
    c.lineTo(652, Y(908));
    c.lineTo(668, Y(950));
    c.fill();
    // Victoria Tower (big square tower, left)
    c.fillRect(368, Y(908), 58, 120);
    for (const x of [366, 382, 398, 414]) c.fillRect(x, Y(900), 6, 10);
    c.fillRect(392, Y(880), 4, 22); // flagpole
    // Elizabeth Tower — Big Ben (right)
    const bx = 918, bw = 34;
    c.fillRect(bx, Y(922), bw, 106);
    c.fillRect(bx - 4, Y(910), bw + 8, 14); // clock stage
    c.fillRect(bx - 1, Y(892), bw + 2, 20); // belfry
    c.beginPath();
    c.moveTo(bx - 3, Y(892));
    c.lineTo(bx + bw / 2, Y(846));
    c.lineTo(bx + bw + 3, Y(892));
    c.fill();
    c.fillRect(bx + bw / 2 - 1.5, Y(836), 3, 12);
    // illuminated clock face
    c.fillStyle = '#f3dd9a';
    c.beginPath();
    c.arc(bx + bw / 2, Y(917), 11, 0, TAU);
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(bx + bw / 2, Y(917));
    c.lineTo(bx + bw / 2, Y(909));
    c.moveTo(bx + bw / 2, Y(917));
    c.lineTo(bx + bw / 2 + 6, Y(919));
    c.stroke();
    // Westminster Bridge arches
    c.fillStyle = ink;
    c.fillRect(950, Y(1026), W - 950, 8);
    for (let x = 960; x < W; x += 56) {
      c.beginPath();
      c.arc(x + 28, Y(1040), 22, Math.PI, 0);
      c.lineTo(x + 56, Y(1034));
      c.lineTo(x, Y(1034));
      c.fill();
    }
    // window glints (blackout was imperfect)
    for (let i = 0; i < 70; i++) {
      const x = 425 + R() * 480, y = 988 + R() * 30;
      c.fillStyle = `rgba(255,${200 + R() * 40},120,${0.25 + R() * 0.4})`;
      c.fillRect(x, Y(y), 2, 3);
    }
    // the Thames with a warm sky reflection
    g = c.createLinearGradient(0, Y(1032), 0, Y(1080));
    g.addColorStop(0, '#5b4a62');
    g.addColorStop(1, '#232338');
    c.fillStyle = g;
    c.fillRect(0, Y(1032), W, 48);
    c.fillStyle = 'rgba(243,221,154,0.35)';
    for (let i = 0; i < 6; i++) c.fillRect(bx + 4 + R() * 26, Y(1036 + i * 7), 8 + R() * 10, 2);
    // barrage balloons
    for (const [x, y] of [[160, 920], [1110, 905], [1360, 930], [270, 950]]) {
      c.strokeStyle = 'rgba(30,26,40,0.5)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, Y(y));
      c.lineTo(x + 4, Y(1022));
      c.stroke();
      c.fillStyle = '#9a96a6';
      c.beginPath();
      c.ellipse(x, Y(y), 18, 8, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#6f6b7c';
      c.beginPath();
      c.moveTo(x + 14, Y(y));
      c.lineTo(x + 24, Y(y - 7));
      c.lineTo(x + 24, Y(y + 7));
      c.fill();
    }
  });
}

// Little Spitfire icon for the lives counter.
export function lifeIcon() {
  return planeSprite('spitfire', 34);
}
