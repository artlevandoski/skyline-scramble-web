// Menu-driven screens: title, pause, options, controls and the Mission Objective briefing.
// Rendering only; the menu logic (which items exist, what they do) lives in game.js.
import { VIEW, ENEMIES, SPECIAL, DESTINATION } from './tuning.js';
import { planeSprite, blit } from './art.js';
import { label, fitLabel, wrap, plate, COLORS as C } from './ui.js';
import { FONT, MONO } from '../config.js';

const W = VIEW.w, H = VIEW.h;

const logo = new Image();
logo.src = 'assets/images/skyline-scramble-logo.webp';

function drawLogo(ctx, cx, y, w) {
  if (!logo.complete || !logo.naturalWidth) return 0;
  const h = (w * logo.naturalHeight) / logo.naturalWidth;
  ctx.drawImage(logo, cx - w / 2, y, w, h);
  return h;
}

function dim(ctx, a) {
  ctx.fillStyle = `rgba(6,10,18,${a})`;
  ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ menu list
// items: { label, action?, adjust?, value?(): string, slider?(): 0..10 }
// Records each row's rect on g.menuRects so the mouse can hover / click it.
export function drawMenu(g, ctx, items, cx, y0, w, rowH = 60) {
  g.menuRects = [];
  items.forEach((it, i) => {
    const x = cx - w / 2, y = y0 + i * rowH, h = rowH - 12;
    const sel = i === g.menuIndex;
    g.menuRects.push({ x, y, w, h });
    if (sel) {
      plate(ctx, x, y, w, h, 'rgba(201,162,79,0.16)', C.brass, 8);
      // chevrons
      const pulse = 4 * Math.sin(g.time * 6);
      ctx.fillStyle = C.brass;
      for (const s of [-1, 1]) {
        const ax = cx + s * (w / 2 + 22 + pulse);
        ctx.beginPath();
        ctx.moveTo(ax, y + h / 2);
        ctx.lineTo(ax - s * 12, y + h / 2 - 9);
        ctx.lineTo(ax - s * 12, y + h / 2 + 9);
        ctx.fill();
      }
    }
    const col = sel ? C.cream : C.muted;
    const my = y + h / 2;
    if (it.slider) {
      label(ctx, it.label, x + 24, my, 22, col, 'left');
      const v = it.slider(), segW = 16, gap = 5, sx = x + w - 24 - 10 * (segW + gap);
      for (let k = 0; k < 10; k++) {
        ctx.fillStyle = k < v ? (sel ? C.brass : '#7d6a43') : 'rgba(255,255,255,0.12)';
        ctx.fillRect(sx + k * (segW + gap), my - 9, segW, 18);
      }
    } else if (it.value) {
      label(ctx, it.label, x + 24, my, 22, col, 'left');
      label(ctx, sel ? `◀  ${it.value()}  ▶` : it.value(), x + w - 24, my, 22, sel ? C.brass : col, 'right');
    } else {
      label(ctx, it.label, cx, my, 26, col);
    }
  });
}

// ------------------------------------------------------------------ controls table
export function drawControls(g, ctx, cx, y, w) {
  const pad = !!g.input.pad;
  const cols = [cx - w / 2 + 24, cx - w / 2 + w * 0.4, cx - w / 2 + w * 0.7];
  label(ctx, 'ACTION', cols[0], y, 15, C.muted, 'left');
  label(ctx, 'KEYBOARD', cols[1], y, 15, C.muted, 'left');
  label(ctx, pad ? 'CONTROLLER ●' : 'CONTROLLER', cols[2], y, 15, pad ? '#7fdc6a' : C.muted, 'left');
  const rows = [
    ['Steer', 'WASD / Arrows', 'Left stick / D-pad'],
    ['Fire', 'Automatic', 'Automatic'],
    ['Scramble', 'K', 'X'],
    ['Pause', 'Esc / P', 'Start'],
    ['Menu select', 'Arrows / Mouse', 'D-pad / Stick'],
    ['Menu back', 'Esc', 'B'],
    ['Sound on / off', 'M', '—'],
    ['Fullscreen', 'F', '—'],
  ];
  rows.forEach((r, i) => {
    const ry = y + 40 + i * 34;
    label(ctx, r[0], cols[0], ry, 19, '#ffffff', 'left');
    label(ctx, r[1], cols[1], ry, 19, C.cream, 'left');
    label(ctx, r[2], cols[2], ry, 19, pad ? C.cream : C.muted, 'left');
  });
  return 40 + rows.length * 34;
}

function hint(g, ctx, y) {
  const pad = g._device() === 'pad';
  label(ctx, pad ? 'D-PAD  select   ·   A  choose   ·   B  back' : '↑ ↓  select   ·   ENTER  choose   ·   ESC  back', W / 2, y, 16, C.muted);
}

// ------------------------------------------------------------------ title
export function renderTitle(g, ctx) {
  // soft dark pool behind the logo and menu so they read against the sky
  const g0 = ctx.createRadialGradient(W / 2, 400, 60, W / 2, 400, 640);
  g0.addColorStop(0, 'rgba(4,6,14,0.55)');
  g0.addColorStop(1, 'rgba(4,6,14,0)');
  ctx.fillStyle = g0;
  ctx.fillRect(0, 0, W, H);

  const paged = !!g.page;
  const lw = paged ? 700 : 1000;
  const lh = drawLogo(ctx, W / 2, paged ? 24 : 36 + Math.sin(g.time * 1.2) * 4, lw) || (paged ? 320 : 460);
  const top = (paged ? 24 : 36) + lh;

  if (g.page === 'options') {
    plate(ctx, W / 2 - 360, top + 10, 720, 470, C.panel, 'rgba(201,162,79,0.5)', 14);
    label(ctx, 'OPTIONS', W / 2, top + 50, 30, C.cream);
    drawMenu(g, ctx, g._currentItems(), W / 2, top + 90, 600, 60);
  } else if (g.page === 'controls') {
    plate(ctx, W / 2 - 400, top + 10, 800, 470, C.panel, 'rgba(201,162,79,0.5)', 14);
    label(ctx, 'CONTROLS', W / 2, top + 50, 30, C.cream);
    const h = drawControls(g, ctx, W / 2, top + 96, 740);
    drawMenu(g, ctx, g._currentItems(), W / 2, top + 96 + h + 4, 300, 60);
  } else {
    drawMenu(g, ctx, g._currentItems(), W / 2, top + 24, 440, 66);
  }
  // Only if the browser refused to switch sound on from a controller press.
  if (g.audio.blocked && !g.audio.muted) {
    label(ctx, 'This browser needs one key press or click to turn the sound on.', W / 2, 1050, 16, '#c9b7c4');
  }
}

// ------------------------------------------------------------------ attract: demo + high scores
export function renderAttract(g, ctx) {
  const t = g.attractT;
  dim(ctx, 0.5);
  drawLogo(ctx, W / 2, 26, 520);
  const pw = 600, px = W / 2 - pw / 2, py = 290, rowH = 44;
  const rows = g.scores.slice(0, 10);
  const ph = 96 + rows.length * rowH;
  plate(ctx, px, py, pw, ph, 'rgba(9,15,24,0.82)', 'rgba(201,162,79,0.6)', 14);
  label(ctx, 'HIGH SCORES', W / 2, py + 42, 32, C.cream);
  ctx.fillStyle = 'rgba(201,162,79,0.5)';
  ctx.fillRect(px + 40, py + 70, pw - 80, 1.5);
  rows.forEach((r, i) => {
    // rows slide in one after another
    const a = Math.max(0, Math.min(1, (t - i * 0.12) * 4));
    ctx.globalAlpha = a;
    const y = py + 100 + i * rowH, col = i === 0 ? '#ffe680' : i < 3 ? C.cream : '#dfe8ee';
    label(ctx, `${i + 1}.`, px + 90, y, 24, col, 'right', MONO);
    label(ctx, r.i, px + 150, y, 26, col, 'left', MONO);
    if (r.w) label(ctx, `WAVE ${r.w}`, px + 290, y, 20, C.muted, 'center', MONO);
    label(ctx, String(r.s).padStart(7, '0'), px + pw - 70, y, 26, col, 'right', MONO);
  });
  ctx.globalAlpha = 1;
  label(ctx, 'DEMO', W - 70, 40, 22, C.red);
  if (Math.floor(g.time * 2) % 2 === 0) label(ctx, 'PRESS ANY KEY', W / 2, py + ph + 50, 28, '#ffffff');
}

// ------------------------------------------------------------------ pause
export function renderPause(g, ctx) {
  dim(ctx, 0.72);
  const pw = g.page === 'controls' ? 800 : 640, ph = g.page === 'controls' ? 520 : g.page === 'options' ? 500 : 470;
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2 - 30;
  plate(ctx, px, py, pw, ph, C.panel, 'rgba(201,162,79,0.55)', 14);
  const title = g.page === 'options' ? 'OPTIONS' : g.page === 'controls' ? 'CONTROLS' : 'PAUSED';
  label(ctx, title, W / 2, py + 50, 36, C.cream);
  ctx.fillStyle = 'rgba(201,162,79,0.5)';
  ctx.fillRect(px + 40, py + 84, pw - 80, 1.5);
  if (g.page === 'controls') {
    const h = drawControls(g, ctx, W / 2, py + 120, 740);
    drawMenu(g, ctx, g._currentItems(), W / 2, py + 120 + h + 6, 300, 60);
  } else {
    drawMenu(g, ctx, g._currentItems(), W / 2, py + 108, g.page === 'options' ? 560 : 440, g.page === 'options' ? 60 : 68);
  }
  hint(g, ctx, py + ph + 34);
}

// ------------------------------------------------------------------ Mission Objective briefing
// Stylised situation map of the Strait of Dover (local units 580 x 510).
const ENGLAND = [[0, 0], [520, 0], [500, 40], [460, 90], [420, 120], [330, 146], [298, 150], [330, 158], [430, 172], [470, 190], [455, 235], [440, 270], [400, 318], [300, 330], [150, 350], [0, 330]];
// Only a corner of France (smaller than life), so the Channel reads as a wide stretch of water.
const FRANCE = [[580, 510], [250, 510], [330, 498], [430, 476], [495, 448], [535, 416], [580, 400]];
const PLACES = { london: [298, 152], dover: [442, 268], calais: [546, 415] };

function drawMap(g, ctx, x, y, w, h) {
  const k = Math.min(w / 580, h / 510);
  const P = ([px, py]) => [x + px * k, y + py * k];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.clip();
  ctx.fillStyle = '#16324a';
  ctx.fillRect(x, y, w, h);
  // map grid
  ctx.strokeStyle = 'rgba(160,200,230,0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 0; gx <= 580; gx += 58) { const [a] = P([gx, 0]); ctx.moveTo(a, y); ctx.lineTo(a, y + h); }
  for (let gy = 0; gy <= 510; gy += 51) { const [, b] = P([0, gy]); ctx.moveTo(x, b); ctx.lineTo(x + w, b); }
  ctx.stroke();
  // land
  for (const [poly, fill] of [[ENGLAND, '#4f6142'], [FRANCE, '#5a5a48']]) {
    ctx.beginPath();
    poly.forEach((p, i) => (i ? ctx.lineTo(...P(p)) : ctx.moveTo(...P(p))));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,235,210,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  label(ctx, 'ENGLAND', ...P([150, 210]), 18, 'rgba(240,235,210,0.7)');
  label(ctx, 'FRANCE', ...P([490, 490]), 18, 'rgba(240,235,210,0.7)');
  // raid routes from the French coast to London (animated dashes)
  ctx.strokeStyle = '#ff5a3c';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -g.time * 30;
  const routes = [[[545, 452], [430, 300], [298, 156]], [[405, 494], [360, 310], [300, 160]]];
  for (const [a, m, b] of routes) {
    ctx.beginPath();
    ctx.moveTo(...P(a));
    ctx.quadraticCurveTo(...P(m), ...P(b));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // raid formation markers
  for (const [a] of routes) {
    const [ax, ay] = P(a);
    ctx.fillStyle = '#ff5a3c';
    for (const [dx, dy] of [[0, 0], [-10, 8], [10, 8]]) {
      ctx.beginPath();
      ctx.moveTo(ax + dx, ay + dy - 6);
      ctx.lineTo(ax + dx + 5, ay + dy + 4);
      ctx.lineTo(ax + dx - 5, ay + dy + 4);
      ctx.fill();
    }
  }
  // London
  const [lx, ly] = P(PLACES.london);
  const pulse = 0.5 + 0.5 * Math.sin(g.time * 4);
  ctx.strokeStyle = `rgba(255,214,120,${0.4 + pulse * 0.5})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(lx, ly, 14 + pulse * 6, 0, 7); ctx.stroke();
  ctx.fillStyle = '#ffd678';
  ctx.beginPath(); ctx.arc(lx, ly, 6, 0, 7); ctx.fill();
  label(ctx, 'LONDON', lx - 16, ly - 24, 16, '#ffd678');
  // towns
  for (const [name, p, dx, dy] of [['DOVER', PLACES.dover, -50, -4], ['CALAIS', PLACES.calais, -22, -22]]) {
    const [tx, ty] = P(p);
    ctx.fillStyle = '#f0ebd2';
    ctx.beginPath(); ctx.arc(tx, ty, 4, 0, 7); ctx.fill();
    label(ctx, name, tx + dx, ty + dy, 13, '#f0ebd2', 'left');
  }
  // your flight: scrambled from the London side, heading out to intercept the raid
  const [fx, fy] = P([352, 226]);
  const [tx, ty] = P([408, 296]); // short intercept vector toward the incoming raid
  ctx.strokeStyle = 'rgba(140,200,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -g.time * 20;
  ctx.beginPath();
  ctx.moveTo(fx + (tx - fx) * 0.3, fy + (ty - fy) * 0.3);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  const ang = Math.atan2(ty - fy, tx - fx);
  ctx.fillStyle = 'rgba(140,200,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(tx + Math.cos(ang) * 10, ty + Math.sin(ang) * 10);
  ctx.lineTo(tx + Math.cos(ang + 2.5) * 10, ty + Math.sin(ang + 2.5) * 10);
  ctx.lineTo(tx + Math.cos(ang - 2.5) * 10, ty + Math.sin(ang - 2.5) * 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,190,255,0.28)';
  ctx.beginPath(); ctx.arc(fx, fy, 20, 0, 7); ctx.fill();
  blit(ctx, planeSprite('spitfire', 32), fx, fy, ang + Math.PI / 2, 1, 1);
  label(ctx, 'B FLIGHT', fx - 26, fy - 4, 13, C.blue, 'right');
  // compass
  const [cx, cy] = [x + w - 34, y + 40];
  ctx.fillStyle = 'rgba(240,235,210,0.8)';
  ctx.beginPath(); ctx.moveTo(cx, cy - 18); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.fill();
  label(ctx, 'N', cx, cy + 12, 12, 'rgba(240,235,210,0.8)');
  ctx.restore();
  ctx.strokeStyle = 'rgba(201,162,79,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  label(ctx, 'SITUATION MAP', x + 14, y + 20, 13, 'rgba(240,235,210,0.75)', 'left');
}

export function renderBriefing(g, ctx) {
  const t = g.briefT;
  const a = Math.min(1, t * 3);
  ctx.globalAlpha = a;
  dim(ctx, 0.8);
  // header
  label(ctx, 'MISSION OBJECTIVE', W / 2, 70, 18, C.brass);
  label(ctx, 'THE CHANNEL, 1940', W / 2, 116, 52, C.cream);
  label(ctx, 'No. 11 Group, Fighter Command  ·  Summer 1940  ·  Raids plotted over the Channel', W / 2, 162, 18, C.muted);
  ctx.fillStyle = 'rgba(201,162,79,0.5)';
  ctx.fillRect(W / 2 - 520, 190, 1040, 1.5);

  // left: map
  const mx = 80, my = 222, mw = 600, mh = 528;
  drawMap(g, ctx, mx, my, mw, mh);

  // right: objectives, threats, support
  const rx = 730, rw = 630;
  let y = 232;
  label(ctx, 'OBJECTIVES', rx, y, 20, C.brass, 'left');
  y += 36;
  const objectives = [
    'Hold the line for as long as you can. Every wave is bigger, faster and tougher.',
    'Stop the bombers: every one that gets through damages London.',
    'Let nothing through to repair London and earn a Scramble.',
  ];
  ctx.font = `bold 20px ${FONT}`;
  objectives.forEach((s, i) => {
    ctx.fillStyle = C.brass;
    ctx.beginPath(); ctx.arc(rx + 14, y, 14, 0, 7); ctx.fill();
    label(ctx, String(i + 1), rx + 14, y + 1, 17, '#152029');
    ctx.font = `bold 20px ${FONT}`;
    const lines = wrap(ctx, s, rw - 50);
    lines.forEach((ln, j) => label(ctx, ln, rx + 44, y + j * 28, 20, '#ffffff', 'left'));
    y += lines.length * 28 + 14;
  });

  y += 10;
  label(ctx, 'THREATS', rx, y, 20, C.brass, 'left');
  y += 20;
  const threats = [
    ['he111', 'He 111 BOMBER', 'Priority target. Heading for London.', '#ff8a6a', DESTINATION.bomberDamage],
    ['bf109', 'Bf 109 FIGHTER', 'Escorts the bombers and will attack you.', C.text, DESTINATION.fighterDamage],
    ['ju87', 'Ju 87 DIVE BOMBER', 'Listen for the klaxon, then get out from under it.', C.text, DESTINATION.stukaDamage],
  ];
  // damage: London health lost if one gets through
  for (const [type, name, desc, col, damage] of threats) {
    plate(ctx, rx, y, rw, 70, 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.08)', 8);
    blit(ctx, planeSprite(type, Math.round(ENEMIES[type].length * 0.5)), rx + 46, y + 35, Math.PI, 1, 1);
    label(ctx, name, rx + 96, y + 22, 18, col, 'left');
    label(ctx, damage ? `LONDON -${damage}%` : 'NO LONDON DAMAGE', rx + rw - 16, y + 22, damage ? 18 : 14, damage ? C.red : C.muted, 'right');
    fitLabel(ctx, desc, rx + 96, y + 48, 16, C.muted, rw - 110);
    y += 80;
  }

  y += 6;
  label(ctx, 'SUPPORT', rx, y, 20, C.brass, 'left');
  y += 32;
  const pad = g._device() === 'pad';
  fitLabel(ctx, `${SPECIAL.start} Scrambles: press ${pad ? 'X' : 'K'} to call B Flight to sweep the sky clear.`, rx, y, 18, '#ffffff', rw);

  // prompt
  if (t > 0.4 && Math.floor(g.time * 2) % 2 === 0) {
    label(ctx, pad ? 'PRESS  A  TO SCRAMBLE' : 'PRESS  SPACE  OR  ENTER  TO SCRAMBLE', W / 2, 800, 30, '#ffffff');
  }
  label(ctx, pad ? 'B  back to title' : 'ESC  back to title', W / 2, 840, 15, C.muted);
  ctx.globalAlpha = 1;
}

