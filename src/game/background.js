// Vertically scrolling terrain: a procedurally generated seamless tile per theme, scrolling
// props (islands, compounds...), ground decals (craters), a parallax cloud layer, and optional
// canyon walls whose winding profile is a function of distance flown.
import { VIEW_W, VIEW_H } from '../config.js';
import { TAU, clamp, lerp, mulberry32, rand, randInt, pick, compact } from '../engine/util.js';
import { makeCanvas, decorSprite, cloudSprite, unitSprite, drawSprite } from './sprites.js';

const TILE_H = 1024;
const DENSITY = VIEW_W / 540; // feature counts were authored for a 540px-wide tile

const THEMES = {
  ocean: { decor: ['island'], decorGap: [4, 8], clouds: 2.2, cloudAlpha: 0.55 },
  desert: { decor: ['compound', 'tanks', 'mesa', 'mesa'], decorGap: [1.2, 2.6], clouds: 0.9, cloudAlpha: 0.4 },
  arctic: { decor: ['hangar', 'radar', 'rocks', 'rocks'], decorGap: [1.2, 2.6], clouds: 2.6, cloudAlpha: 0.6 },
};

const CANYON_STYLE = {
  desert: { rock: ['#93512d', '#b06a3c', '#6e3a1f'], rim: '#e6b27a', snow: false },
  arctic: { rock: ['#5f666d', '#7d858c', '#41474d'], rim: '#f2f6f9', snow: true },
};

const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};

export class Background {
  constructor() {
    this.speed = 150;
    this.targetSpeed = 150;
    this.offset = 0;
    this.dist = 0;
    this.tiles = {};
    this.patterns = {};
    this.decor = [];
    this.decals = [];
    this.clouds = [];
    this.canyon = null;
    this.setTheme('ocean');
  }

  setTheme(name) {
    this.theme = name;
    this.cfg = THEMES[name];
    if (!this.tiles[name]) this.tiles[name] = makeTile(name);
    this.tile = this.tiles[name];
    this.decor = [];
    this.decals = [];
    this.clouds = [];
    this.dist = 0;
    this.canyon = null;
    this.decorT = rand(0.5, 2);
    this.cloudT = 0;
    for (let i = 0; i < 4 * this.cfg.clouds; i++) this.spawnCloud(rand(-120, VIEW_H));
    this.spawnDecor(rand(80, 400));
  }

  // cfg: { from, to } in px of distance flown, style: 'desert' | 'arctic'
  setCanyon(cfg) {
    this.canyon = cfg;
    if (cfg && !this.patterns[cfg.style]) this.patterns[cfg.style] = makeRockPattern(cfg.style);
  }

  // Canyon walls [left, right] at a given distance flown.
  profile(d) {
    const cy = this.canyon;
    if (!cy) return [-9999, 9999];
    const f = smooth((d - cy.from) / 900) * (1 - smooth((d - (cy.to - 900)) / 900));
    if (f <= 0) return [-9999, 9999];
    const hw = clamp(470 + 170 * Math.sin(d / 1100) + 80 * Math.sin(d / 430 + 1.3), 300, 700);
    let c = VIEW_W / 2 + 330 * Math.sin(d / 1700 + 0.5) + 140 * Math.sin(d / 650 + 2.1);
    c = clamp(c, hw + 70, VIEW_W - hw - 70);
    const openHW = VIEW_W * 0.8;
    const h = lerp(openHW, hw, f), cc = lerp(VIEW_W / 2, c, f);
    return [cc - h, cc + h];
  }

  // Walls at a screen y (things higher on screen are further ahead).
  wallsAt(y) {
    return this.profile(this.dist + (VIEW_H - y));
  }

  inCanyon() {
    if (!this.canyon) return false;
    const [l, r] = this.wallsAt(VIEW_H / 2);
    return l > -200 || r < VIEW_W + 200;
  }

  spawnDecor(y = -160) {
    if (this.canyon && this.dist > this.canyon.from - 1400 && this.dist < this.canyon.to) return;
    const kind = pick(this.cfg.decor);
    const spr = decorSprite(kind, randInt(0, 2));
    this.decor.push({ spr, x: rand(60, VIEW_W - 60), y: y - spr.oy });
  }

  addCarrier(x, y) {
    const o = { spr: unitSprite('carrier'), x, y };
    this.decor.push(o);
    return o;
  }

  addDecal(x, y, size = 1) {
    this.decals.push({ x, y, s: size, rot: rand(0, TAU) });
  }

  spawnCloud(y = -140) {
    this.clouds.push({ spr: cloudSprite(randInt(0, 5)), x: rand(-80, VIEW_W + 80), y, par: rand(1.9, 2.8), s: rand(0.8, 1.5) });
  }

  update(dt) {
    this.speed += (this.targetSpeed - this.speed) * Math.min(1, dt * 2.5);
    const d = this.speed * dt;
    this.dist += d;
    this.offset = (this.offset + d) % TILE_H;
    for (const o of this.decor) o.y += d;
    for (const o of this.decals) o.y += d;
    for (const o of this.clouds) o.y += d * o.par;
    compact(this.decor, (o) => o.y - o.spr.oy < VIEW_H + 40);
    compact(this.decals, (o) => o.y < VIEW_H + 60);
    compact(this.clouds, (o) => o.y - 140 < VIEW_H);
    // spawn timers scale with scroll speed so prop density stays constant
    const rate = this.speed / 150;
    this.decorT -= dt * rate;
    if (this.decorT <= 0) {
      this.spawnDecor();
      this.decorT = rand(...this.cfg.decorGap);
    }
    this.cloudT -= dt * this.cfg.clouds * rate;
    if (this.cloudT <= 0) {
      this.spawnCloud();
      this.cloudT = rand(1.6, 3.6);
    }
  }

  renderGround(ctx) {
    for (let y = this.offset - TILE_H; y < VIEW_H; y += TILE_H) ctx.drawImage(this.tile, 0, Math.floor(y), VIEW_W, TILE_H + 2);
    for (const o of this.decor) drawSprite(ctx, o.spr, o.x, o.y);
    const sc = unitSprite('scorch');
    for (const o of this.decals) drawSprite(ctx, sc, o.x, o.y, o.rot, o.s, o.s);
    if (this.canyon) this.renderWalls(ctx);
  }

  renderWalls(ctx) {
    const step = 12;
    const L = [], R = [];
    let visible = false;
    for (let y = -step; y <= VIEW_H + step; y += step) {
      const [l, r] = this.wallsAt(y);
      L.push([l, y]);
      R.push([r, y]);
      if (l > -60 || r < VIEW_W + 60) visible = true;
    }
    if (!visible) return;
    const st = CANYON_STYLE[this.canyon.style];
    const pat = this.patterns[this.canyon.style];
    pat.setTransform(new DOMMatrix().translate(0, this.dist % 512));
    const edge = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    };
    const wall = (pts, outerX) => {
      ctx.beginPath();
      ctx.moveTo(outerX, -step);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(outerX, VIEW_H + step);
      ctx.closePath();
    };
    ctx.save();
    ctx.lineJoin = 'round';
    // shadow the left wall casts onto the canyon floor (light from the upper-left)
    ctx.save();
    ctx.translate(26, 0);
    edge(L);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 60;
    ctx.stroke();
    ctx.restore();
    for (const [pts, outer] of [[L, -step * 4], [R, VIEW_W + step * 4]]) {
      wall(pts, outer);
      ctx.fillStyle = pat;
      ctx.fill();
    }
    // cliff faces: left face is in shadow, right face catches the light
    ctx.save();
    ctx.translate(-16, 0);
    edge(L);
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.lineWidth = 34;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(16, 0);
    edge(R);
    ctx.strokeStyle = 'rgba(255,235,210,0.22)';
    ctx.lineWidth = 34;
    ctx.stroke();
    ctx.restore();
    // crisp rim lines so the deadly edge is always obvious
    for (const pts of [L, R]) {
      edge(pts);
      ctx.strokeStyle = 'rgba(20,10,5,0.85)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.save();
      ctx.translate(pts === L ? -5 : 5, 0);
      edge(pts);
      ctx.strokeStyle = st.rim;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  renderClouds(ctx) {
    ctx.globalAlpha = this.cfg.cloudAlpha;
    for (const o of this.clouds) drawSprite(ctx, o.spr, o.x, o.y, 0, o.s, o.s);
    ctx.globalAlpha = 1;
  }
}

// --------------------------------------------------------------- canyon rock texture
function makeRockPattern(style) {
  const st = CANYON_STYLE[style];
  const S = 512;
  const cv = makeCanvas(S, S);
  const g = cv.getContext('2d');
  const R = mulberry32(style.length * 7331);
  g.fillStyle = st.rock[0];
  g.fillRect(0, 0, S, S);
  const wrapDraw = (x, y, r, fn) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
      fn(x + ox, y + oy);
    }
  };
  for (let i = 0; i < 220; i++) {
    const x = R() * S, y = R() * S, r = 10 + R() * 50, col = R() > 0.5 ? st.rock[1] : st.rock[2], a = 0.25 + R() * 0.35, rot = R() * Math.PI;
    wrapDraw(x, y, r * 1.6, (xx, yy) => {
      g.globalAlpha = a;
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(xx, yy, r * 1.6, r, rot, 0, TAU);
      g.fill();
    });
  }
  g.globalAlpha = 0.5;
  g.strokeStyle = st.rock[2];
  g.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    let x = R() * S, y = R() * S;
    const pts = [[x, y]];
    for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 50; y += (R() - 0.5) * 50; pts.push([x, y]); }
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      g.beginPath();
      pts.forEach(([px, py], j) => (j ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
      g.stroke();
    }
  }
  if (st.snow) {
    for (let i = 0; i < 90; i++) {
      const x = R() * S, y = R() * S, r = 8 + R() * 30, rot = R() * Math.PI;
      wrapDraw(x, y, r * 1.5, (xx, yy) => {
        g.globalAlpha = 0.55 + R() * 0.3;
        g.fillStyle = '#eef3f7';
        g.beginPath();
        g.ellipse(xx, yy, r * 1.5, r, rot, 0, TAU);
        g.fill();
      });
    }
  }
  g.globalAlpha = 1;
  return g.createPattern(cv, 'repeat');
}

// --------------------------------------------------------------- seamless tiles
function makeTile(theme) {
  const cv = makeCanvas(VIEW_W, TILE_H);
  const g = cv.getContext('2d');
  const R = mulberry32(theme.length * 977 + 13);
  const N = (n) => Math.round(n * DENSITY);
  // draws fn at y and wrapped copies so the tile repeats seamlessly
  const wrap = (y, h, fn) => {
    fn(y);
    if (y - h < 0) fn(y + TILE_H);
    if (y + h > TILE_H) fn(y - TILE_H);
  };
  const blob = (x, y, r, color) =>
    wrap(y, r, (yy) => {
      const gr = g.createRadialGradient(x, yy, 0, x, yy, r);
      gr.addColorStop(0, color);
      gr.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, yy, r, 0, TAU);
      g.fill();
    });

  if (theme === 'ocean') {
    g.fillStyle = '#0d4166';
    g.fillRect(0, 0, VIEW_W, TILE_H);
    for (let i = 0; i < N(40); i++) blob(R() * VIEW_W, R() * TILE_H, 80 + R() * 160, 'rgba(6,30,60,0.35)');
    for (let i = 0; i < N(30); i++) blob(R() * VIEW_W, R() * TILE_H, 60 + R() * 140, 'rgba(40,120,170,0.18)');
    for (let i = 0; i < N(700); i++) {
      const x = R() * VIEW_W, y = R() * TILE_H, len = 6 + R() * 16, a = 0.08 + R() * 0.2, lw = 1 + R();
      wrap(y, 4, (yy) => {
        g.strokeStyle = `rgba(220,240,255,${a})`;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x - len / 2, yy);
        g.quadraticCurveTo(x, yy - 3, x + len / 2, yy);
        g.stroke();
      });
    }
  } else if (theme === 'desert') {
    g.fillStyle = '#c79d60';
    g.fillRect(0, 0, VIEW_W, TILE_H);
    for (let i = 0; i < N(40); i++) blob(R() * VIEW_W, R() * TILE_H, 60 + R() * 150, 'rgba(225,190,130,0.35)');
    for (let i = 0; i < N(40); i++) blob(R() * VIEW_W, R() * TILE_H, 50 + R() * 130, 'rgba(150,105,55,0.25)');
    for (let i = 0; i < N(260); i++) {
      const x = R() * VIEW_W, y = R() * TILE_H, len = 40 + R() * 90, a = 0.12 + R() * 0.2;
      wrap(y, 10, (yy) => {
        g.strokeStyle = `rgba(140,98,52,${a})`;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x - len / 2, yy);
        g.bezierCurveTo(x - len / 4, yy - 8, x + len / 4, yy + 8, x + len / 2, yy);
        g.stroke();
      });
    }
    // dirt roads (period divides the tile height, so they tile)
    for (const [bx, amp, per] of [[VIEW_W * 0.3, 60, 2], [VIEW_W * 0.74, 34, 1]]) {
      g.strokeStyle = '#a88a5c';
      g.lineWidth = 16;
      g.beginPath();
      for (let y = 0; y <= TILE_H; y += 8) {
        const x = bx + Math.sin((y / TILE_H) * TAU * per) * amp;
        if (y) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(90,70,40,0.35)';
      g.lineWidth = 2;
      g.stroke();
    }
    for (let i = 0; i < N(160); i++) {
      const x = R() * VIEW_W, y = R() * TILE_H, r = 2 + R() * 4;
      wrap(y, r, (yy) => {
        g.fillStyle = R() > 0.5 ? '#7a5c38' : '#7d7a45';
        g.beginPath();
        g.arc(x, yy, r, 0, TAU);
        g.fill();
      });
    }
  } else {
    // slightly dimmed, low-contrast snow so bullets and grey jets stay readable on top
    g.fillStyle = '#cfd9e2';
    g.fillRect(0, 0, VIEW_W, TILE_H);
    for (let i = 0; i < N(40); i++) blob(R() * VIEW_W, R() * TILE_H, 60 + R() * 150, 'rgba(160,180,202,0.4)');
    for (const [bx, amp, per] of [[VIEW_W * 0.28, 90, 1], [VIEW_W * 0.7, 70, 2]]) {
      g.strokeStyle = '#a7c6dd';
      g.lineWidth = 36;
      g.beginPath();
      for (let y = 0; y <= TILE_H; y += 8) {
        const x = bx + Math.sin((y / TILE_H) * TAU * per) * amp;
        if (y) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      g.lineWidth = 6;
      g.stroke();
    }
    for (let i = 0; i < N(70); i++) {
      const cx = R() * VIEW_W, cy = R() * TILE_H, ang = R() * Math.PI;
      for (let k = 0; k < 8; k++) {
        const t = (k - 4) * 9, x = cx + Math.cos(ang) * t, y = cy + Math.sin(ang) * t, r = 4 + R() * 7;
        wrap(y, r * 2, (yy) => {
          g.fillStyle = 'rgba(125,135,148,0.3)';
          g.beginPath();
          g.ellipse(x, yy, r * 1.5, r, ang, 0, TAU);
          g.fill();
        });
      }
    }
    for (let i = 0; i < N(55); i++) {
      const cx = R() * VIEW_W, cy = R() * TILE_H, n = 8 + Math.floor(R() * 24);
      for (let k = 0; k < n; k++) {
        const x = cx + (R() - 0.5) * 70, y = cy + (R() - 0.5) * 50, r = 2 + R() * 3;
        wrap(y, r, (yy) => {
          g.fillStyle = 'rgba(30,50,40,0.25)';
          g.beginPath(); g.arc(x + 2, yy + 3, r, 0, TAU); g.fill();
          g.fillStyle = '#2d4636';
          g.beginPath(); g.arc(x, yy, r, 0, TAU); g.fill();
        });
      }
    }
  }
  return cv;
}
