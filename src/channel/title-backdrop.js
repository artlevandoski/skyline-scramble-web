// Title-screen backdrop: London at dusk, 1940. A side-on night scene, separate from the level:
// graded sky and stars, drifting cloud banks, sweeping searchlights, flak bursts, a Spitfire
// formation in silhouette, barrage balloons and a two-layer skyline (Parliament, Big Ben, St Paul's).
import { VIEW } from './tuning.js';
import { makeCanvas, cloudSprite, glowSprite } from '../engine/sprites.js';
import { mulberry32 } from '../engine/util.js';

const W = VIEW.w, H = VIEW.h;
const HORIZON = 968; // where the near skyline meets the river
let sky = null, stars = null, far = null, near = null;

function buildSky() {
  const cv = makeCanvas(W, H), c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05070f');
  g.addColorStop(0.38, '#0d1430');
  g.addColorStop(0.62, '#2a2648');
  g.addColorStop(0.78, '#6a3f4a');
  g.addColorStop(0.86, '#b8643f');
  g.addColorStop(0.92, '#6b3a35');
  g.addColorStop(1, '#120e18');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // warm fire-glow pooled low behind the city
  const r = c.createRadialGradient(W * 0.62, HORIZON, 40, W * 0.62, HORIZON, 760);
  r.addColorStop(0, 'rgba(255,140,60,0.35)');
  r.addColorStop(1, 'rgba(255,140,60,0)');
  c.fillStyle = r;
  c.fillRect(0, 0, W, H);
  return cv;
}

function buildStars() {
  const R = mulberry32(77);
  return Array.from({ length: 170 }, () => ({ x: R() * W, y: R() * H * 0.55, r: 0.6 + R() * 1.4, ph: R() * 6.28, sp: 0.6 + R() * 2 }));
}

// far skyline: pale, hazy blocks with St Paul's dome
function buildFar() {
  const cv = makeCanvas(W, 260), c = cv.getContext('2d');
  const R = mulberry32(11);
  c.fillStyle = '#2b2236';
  const base = 230;
  for (let x = -10; x < W; ) {
    const bw = 24 + R() * 60, bh = 30 + R() * 70;
    c.fillRect(x, base - bh, bw, bh + 40);
    if (R() < 0.18) c.fillRect(x + bw / 2 - 3, base - bh - 22, 6, 22); // spires / chimneys
    x += bw - 6;
  }
  // St Paul's Cathedral
  const sx = 330;
  c.fillRect(sx - 70, base - 80, 140, 90);
  c.fillRect(sx - 38, base - 120, 76, 44);
  c.beginPath(); c.arc(sx, base - 120, 46, Math.PI, 0); c.fill();
  c.fillRect(sx - 8, base - 196, 16, 32);
  c.beginPath(); c.moveTo(sx - 5, base - 196); c.lineTo(sx, base - 214); c.lineTo(sx + 5, base - 196); c.fill();
  for (const dx of [-62, 62]) { c.fillRect(sx + dx - 9, base - 128, 18, 50); c.beginPath(); c.arc(sx + dx, base - 128, 9, Math.PI, 0); c.fill(); }
  // haze over the far layer
  const g = c.createLinearGradient(0, 0, 0, 260);
  g.addColorStop(0, 'rgba(120,80,90,0)');
  g.addColorStop(1, 'rgba(160,90,70,0.35)');
  c.fillStyle = g;
  c.globalCompositeOperation = 'source-atop';
  c.fillRect(0, 0, W, 260);
  return cv;
}

// near skyline: Houses of Parliament, Victoria Tower and the Elizabeth Tower (Big Ben)
function buildNear() {
  const top = 300, cv = makeCanvas(W, H - top), c = cv.getContext('2d');
  const Y = (y) => y - top;
  const ink = '#0a0a12';
  c.fillStyle = ink;
  const R = mulberry32(5);
  // embankment buildings, left
  for (let x = -10; x < 560; ) {
    const bw = 40 + R() * 70, bh = 50 + R() * 90;
    c.fillRect(x, Y(HORIZON) - bh, bw, bh + 10);
    x += bw;
  }
  // Westminster Bridge (left foreground)
  c.fillRect(0, Y(HORIZON - 26), 520, 14);
  for (let x = 0; x < 520; x += 74) {
    c.beginPath();
    c.moveTo(x, Y(HORIZON - 12));
    c.quadraticCurveTo(x + 37, Y(HORIZON - 40), x + 74, Y(HORIZON - 12));
    c.lineTo(x + 74, Y(HORIZON + 4)); c.lineTo(x, Y(HORIZON + 4));
    c.fill();
  }
  // Palace of Westminster group, scaled about the horizon so it sits below the menu
  c.save();
  c.translate(880, Y(HORIZON));
  c.scale(0.8, 0.8);
  c.translate(-880, -Y(HORIZON));
  // Palace of Westminster: long Gothic facade with pinnacles
  const px0 = 600, px1 = 1130;
  c.fillRect(px0, Y(HORIZON - 120), px1 - px0, 130);
  for (let x = px0 + 6; x < px1 - 6; x += 22) {
    c.fillRect(x, Y(HORIZON - 138), 6, 20);
    c.beginPath(); c.moveTo(x - 2, Y(HORIZON - 138)); c.lineTo(x + 3, Y(HORIZON - 160)); c.lineTo(x + 8, Y(HORIZON - 138)); c.fill();
  }
  c.fillRect(px0 + 80, Y(HORIZON - 150), 90, 34);
  c.fillRect(px1 - 210, Y(HORIZON - 150), 100, 34);
  // central spire
  c.fillRect(856, Y(HORIZON - 210), 34, 100);
  c.beginPath(); c.moveTo(850, Y(HORIZON - 210)); c.lineTo(873, Y(HORIZON - 290)); c.lineTo(896, Y(HORIZON - 210)); c.fill();
  // Victoria Tower
  c.fillRect(560, Y(HORIZON - 300), 92, 310);
  for (const x of [556, 578, 600, 622, 644]) { c.fillRect(x, Y(HORIZON - 318), 8, 20); }
  c.fillRect(603, Y(HORIZON - 360), 4, 44);
  // Elizabeth Tower (Big Ben)
  const bx = 1160, bw = 62;
  c.fillRect(bx, Y(HORIZON - 330), bw, 340);
  c.fillRect(bx - 8, Y(HORIZON - 392), bw + 16, 66); // clock stage
  c.fillRect(bx - 2, Y(HORIZON - 440), bw + 4, 50); // belfry
  c.beginPath(); c.moveTo(bx - 6, Y(HORIZON - 440)); c.lineTo(bx + bw / 2, Y(HORIZON - 540)); c.lineTo(bx + bw + 6, Y(HORIZON - 440)); c.fill();
  c.fillRect(bx + bw / 2 - 2, Y(HORIZON - 566), 4, 28);
  // clock face, lit
  c.fillStyle = '#f2d98e';
  c.beginPath(); c.arc(bx + bw / 2, Y(HORIZON - 359), 23, 0, 7); c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(bx + bw / 2, Y(HORIZON - 359)); c.lineTo(bx + bw / 2, Y(HORIZON - 376));
  c.moveTo(bx + bw / 2, Y(HORIZON - 359)); c.lineTo(bx + bw / 2 + 12, Y(HORIZON - 354));
  c.stroke();
  c.restore();
  // right-hand embankment
  c.fillStyle = ink;
  for (let x = 1200; x < W + 10; ) {
    const bw2 = 40 + R() * 60, bh = 40 + R() * 80;
    c.fillRect(x, Y(HORIZON) - bh, bw2, bh + 10);
    x += bw2;
  }
  // a few blackout-leak windows
  for (let i = 0; i < 90; i++) {
    const x = 664 + R() * 424, y = HORIZON - 16 - R() * 72;
    c.fillStyle = `rgba(255,${190 + R() * 50},110,${0.25 + R() * 0.45})`;
    c.fillRect(x, Y(y), 3, 4);
  }
  // the Thames, with the clock face and fire-glow reflected
  const g = c.createLinearGradient(0, Y(HORIZON), 0, H - top);
  g.addColorStop(0, '#2a1c26');
  g.addColorStop(1, '#07070d');
  c.fillStyle = g;
  c.fillRect(0, Y(HORIZON + 4), W, H - HORIZON);
  for (let i = 0; i < 26; i++) {
    c.fillStyle = `rgba(255,170,90,${0.08 + R() * 0.12})`;
    c.fillRect(R() * W, Y(HORIZON + 10 + R() * 160), 20 + R() * 80, 2);
  }
  for (let i = 0; i < 6; i++) {
    c.fillStyle = 'rgba(242,217,142,0.3)';
    c.fillRect(1120 + R() * 30, Y(HORIZON + 12 + i * 12), 12 + R() * 14, 2);
  }
  return { cv, top };
}

// side-view Spitfire silhouette, nose to the left
function spitfireSide(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = '#05060b';
  c.beginPath();
  c.moveTo(-30, 0);
  c.quadraticCurveTo(-28, -5, -18, -6);
  c.lineTo(-6, -7);
  c.quadraticCurveTo(-1, -12, 6, -8);
  c.lineTo(24, -4);
  c.lineTo(30, -14);
  c.lineTo(34, -14);
  c.lineTo(33, -2);
  c.lineTo(36, 0);
  c.lineTo(24, 2);
  c.lineTo(-18, 4);
  c.closePath();
  c.fill();
  c.beginPath(); // wing
  c.ellipse(-4, 2, 14, 3, 0, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-33, -9, 2, 18); // prop blur
  c.restore();
}

export function renderTitleBackdrop(g, ctx) {
  sky ||= buildSky();
  stars ||= buildStars();
  far ||= buildFar();
  near ||= buildNear();
  const t = g.time;
  ctx.drawImage(sky, 0, 0);
  // stars
  for (const s of stars) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * s.sp + s.ph);
    ctx.fillStyle = '#e8ecff';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // slow cloud banks, lit from below by the fires
  for (let i = 0; i < 6; i++) {
    const cs = cloudSprite(i % 5), sc = 2.6 + (i % 3) * 0.7;
    const x = ((i * 380 - t * (8 + i * 3)) % (W + 900) + W + 900) % (W + 900) - 450;
    const y = 140 + (i % 3) * 150 + Math.sin(i * 2.1) * 30;
    ctx.globalAlpha = 0.07 + (i % 3) * 0.03;
    ctx.drawImage(cs.canvas, x - (cs.canvas.width * sc) / 2, y - (cs.canvas.height * sc) / 2, cs.canvas.width * sc, cs.canvas.height * sc);
  }
  ctx.globalAlpha = 1;
  // searchlights sweeping from behind the city
  ctx.globalCompositeOperation = 'lighter';
  const lights = [[190, 0.9, 0.0], [470, 0.6, 1.7], [980, 0.75, 3.1], [1290, 0.5, 4.4], [760, 0.4, 5.6]];
  for (const [x0, sp, ph] of lights) {
    const a = -Math.PI / 2 + Math.sin(t * 0.18 * sp + ph) * 0.55;
    const len = 1300, spread = 0.035;
    const gx = ctx.createLinearGradient(x0, HORIZON - 120, x0 + Math.cos(a) * len, HORIZON - 120 + Math.sin(a) * len);
    gx.addColorStop(0, 'rgba(210,225,255,0.20)');
    gx.addColorStop(1, 'rgba(210,225,255,0)');
    ctx.fillStyle = gx;
    ctx.beginPath();
    ctx.moveTo(x0, HORIZON - 120);
    ctx.lineTo(x0 + Math.cos(a - spread) * len, HORIZON - 120 + Math.sin(a - spread) * len);
    ctx.lineTo(x0 + Math.cos(a + spread) * len, HORIZON - 120 + Math.sin(a + spread) * len);
    ctx.closePath();
    ctx.fill();
  }
  // flak bursts: brief flash, then a drifting smudge
  for (let k = 0; k < 5; k++) {
    const period = 4.5 + k * 0.9, phase = k * 1.7;
    const cyc = Math.floor((t + phase) / period), local = (t + phase) % period;
    if (local > 1.6) continue;
    const R = mulberry32(cyc * 31 + k * 7);
    const x = 120 + R() * (W - 240), y = 120 + R() * 560;
    if (local < 0.25) {
      ctx.globalAlpha = 1 - local / 0.25;
      ctx.drawImage(glowSprite('255,170,80', 32), x - 26, y - 26, 52, 52);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.max(0, 0.35 * (1 - local / 1.6));
    ctx.drawImage(glowSprite('30,26,34', 32, true), x - 22 - local * 10, y - 22, 44 + local * 20, 44 + local * 20);
    ctx.globalCompositeOperation = 'lighter';
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // skyline layers
  ctx.drawImage(far, 0, HORIZON - 230);
  // a vic of Spitfires crossing low over the city every so often, behind the near skyline
  const pass = (t % 16) / 16;
  if (pass < 0.6) {
    const fx = W + 120 - (pass / 0.6) * (W + 360), fy = 790 + Math.sin(t * 0.5) * 6;
    spitfireSide(ctx, fx, fy, 1.1);
    spitfireSide(ctx, fx + 70, fy - 24, 0.95);
    spitfireSide(ctx, fx + 74, fy + 22, 0.95);
  }
  // barrage balloons on their cables
  for (const [x, y, ph] of [[120, 700, 0], [400, 760, 1.4], [1040, 740, 2.2], [1360, 700, 3.1]]) {
    const by = y + Math.sin(t * 0.6 + ph) * 6;
    ctx.strokeStyle = 'rgba(10,10,18,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, by + 10); ctx.lineTo(x + 6, HORIZON - 40); ctx.stroke();
    ctx.fillStyle = '#4a4458';
    ctx.beginPath(); ctx.ellipse(x, by, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3546';
    ctx.beginPath(); ctx.moveTo(x + 24, by); ctx.lineTo(x + 40, by - 11); ctx.lineTo(x + 40, by + 11); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,110,0.25)';
    ctx.beginPath(); ctx.ellipse(x - 4, by + 5, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.drawImage(near.cv, 0, near.top);
  // vignette
  const v = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.35, W / 2, H * 0.5, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}
