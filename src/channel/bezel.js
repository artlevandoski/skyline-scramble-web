// Arcade-cabinet bezel for the letterbox area around the 4:3 play field.
//   Left panel:  live HUD area (score, aircraft, scrambles, messages) above a Spitfire.
//   Right panel: wartime-style aircraft recognition chart (enemy, role, points).
// Painted once per window size into a cached canvas; each frame just blits it.
import { VIEW, ENEMIES } from './tuning.js';
import { planeSprite, blit } from './art.js';
import { FONT } from '../config.js';

const W = VIEW.w, H = VIEW.h;
const CREAM = '#f1e4bf', RED = '#c4423a', BRASS = '#b8913f', MUTED = '#8f9aa6';
let cache = null, cacheKey = '';

const panelWidth = (sideW) => Math.min(sideW - 22, 330);

// Rect of the left panel in view units, or null when the window is too narrow to hold the HUD.
export function sidePanel(d) {
  const sideW = d.offX / d.scale;
  if (sideW < 200) return null;
  const w = panelWidth(sideW);
  return { x: -22 - w, w };
}

// mode: 'full' (HUD panel + recognition chart) or 'empty' (bare cabinet, for the menu screens)
export function drawBezel(ctx, d, mode = 'full') {
  const key = `${d.canvas.width}x${d.canvas.height}|${mode}`;
  if (key !== cacheKey) {
    cache = build(d, mode);
    cacheKey = key;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cache, 0, 0);
}

function build(d, mode) {
  const cv = document.createElement('canvas');
  cv.width = d.canvas.width;
  cv.height = d.canvas.height;
  const c = cv.getContext('2d');
  const s = d.scale * d.dpr;
  c.setTransform(s, 0, 0, s, d.offX * d.dpr, d.offY * d.dpr); // logical view units
  const sideW = d.offX / d.scale, topH = d.offY / d.scale;
  const X0 = -sideW - 4, X1 = W + sideW + 4, Y0 = -topH - 4, Y1 = H + topH + 4;

  // lacquered cabinet panel with fine pinstripes
  let g = c.createLinearGradient(0, Y0, 0, Y1);
  g.addColorStop(0, '#0d131a');
  g.addColorStop(1, '#151d27');
  c.fillStyle = g;
  c.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  c.strokeStyle = 'rgba(255,255,255,0.025)';
  c.lineWidth = 2;
  c.beginPath();
  for (let x = X0 - (Y1 - Y0); x < X1; x += 16) { c.moveTo(x, Y1); c.lineTo(x + (Y1 - Y0), Y0); }
  c.stroke();
  // fade toward the outer edges for depth
  for (const [x0, x1] of [[X0, 0], [X1, W]]) {
    g = c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(Math.min(x0, x1), Y0, Math.abs(x1 - x0), Y1 - Y0);
  }

  // screen surround: black rubber gasket + brass trim
  c.fillStyle = '#040608';
  c.fillRect(-14, -14, W + 28, 14);
  c.fillRect(-14, H, W + 28, 14);
  c.fillRect(-14, 0, 14, H);
  c.fillRect(W, 0, 14, H);
  c.strokeStyle = BRASS;
  c.lineWidth = 2.5;
  c.strokeRect(-16, -16, W + 32, H + 32);
  c.strokeStyle = 'rgba(255,230,170,0.25)';
  c.lineWidth = 1;
  c.strokeRect(-19, -19, W + 38, H + 38);

  if (mode === 'full' && sideW >= 90) {
    const bw = panelWidth(sideW);
    const u = Math.max(0.45, Math.min(1.1, (bw - 20) / 220));
    leftPanel(c, -22 - bw, bw, u);
    rightPanel(c, W + 22, bw, u);
  }
  return cv;
}

function plate(c, x, w) {
  c.fillStyle = 'rgba(255,255,255,0.025)';
  c.beginPath();
  c.roundRect(x, 18, w, H - 36, 14);
  c.fill();
  c.strokeStyle = 'rgba(184,145,63,0.55)';
  c.lineWidth = 2;
  c.stroke();
  for (const [sx, sy] of [[x + 16, 34], [x + w - 16, 34], [x + 16, H - 34], [x + w - 16, H - 34]]) {
    c.fillStyle = '#6d5a33';
    c.beginPath(); c.arc(sx, sy, 6, 0, 7); c.fill();
    c.strokeStyle = '#2a2214';
    c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(sx - 4, sy - 2); c.lineTo(sx + 4, sy + 2); c.stroke();
  }
}

// text shrunk to fit a width
function text(c, str, x, y, size, color, maxW, weight = 'bold') {
  let sz = size;
  c.font = `${weight} ${sz}px ${FONT}`;
  while (c.measureText(str).width > maxW && sz > 9) { sz -= 1; c.font = `${weight} ${sz}px ${FONT}`; }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fillText(str, x + 2, y + 2);
  c.fillStyle = color;
  c.fillText(str, x, y);
}

// Left panel: the live HUD (score, aircraft, scrambles, messages) is drawn over the top of it
// each frame by Game.renderSide; the static art is just the Spitfire at the bottom.
function leftPanel(c, x, bw, u) {
  plate(c, x, bw);
  const cx = x + bw / 2, maxW = bw - 36;
  const len = 150 * u;
  blit(c, planeSprite('spitfire', Math.round(len), '#000000'), cx + 14, 948, -0.25, 0.9, 0.9, 0.35);
  blit(c, planeSprite('spitfire', Math.round(len)), cx, 930, -0.25, 0.92, 1);
  text(c, 'SPITFIRE Mk I', cx, 1028, 18 * u, CREAM, maxW);
}

function rightPanel(c, x, bw, u) {
  plate(c, x, bw);
  const cx = x + bw / 2, maxW = bw - 36;
  text(c, 'AIRCRAFT', cx, 72, 22 * u, CREAM, maxW);
  text(c, 'RECOGNITION', cx, 100, 22 * u, CREAM, maxW);
  c.strokeStyle = 'rgba(184,145,63,0.6)';
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(cx - maxW / 2, 124); c.lineTo(cx + maxW / 2, 124); c.stroke();
  const rows = [
    { type: 'he111', len: 150, y: 270, name: 'HEINKEL He 111', role: `BOMBER · ${ENEMIES.he111.score} PTS`, note: 'STOP IT BEFORE LONDON' },
    { type: 'ju87', len: 112, y: 560, name: 'JUNKERS Ju 87', role: `DIVE BOMBER · ${ENEMIES.ju87.score} PTS`, note: 'DIVES AFTER A WARNING' },
    { type: 'bf109', len: 100, y: 830, name: 'MESSERSCHMITT Bf 109', role: `FIGHTER · ${ENEMIES.bf109.score} PTS`, note: 'ESCORT · ATTACKS YOU' },
  ];
  for (const r of rows) {
    const len = Math.round(r.len * u);
    blit(c, planeSprite(r.type, len, '#000000'), cx + 10, r.y + 14, Math.PI, 1, 1, 0.35);
    blit(c, planeSprite(r.type, len), cx, r.y, Math.PI, 1, 1);
    const ty = r.y + len * 0.62 + 18;
    text(c, r.name, cx, ty, 19 * u, CREAM, maxW);
    text(c, r.role, cx, ty + 26 * u, 15 * u, BRASS, maxW);
    text(c, r.note, cx, ty + 48 * u, 13 * u, r.type === 'he111' ? RED : MUTED, maxW);
  }
}
