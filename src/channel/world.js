// Scrolling 2.5D backdrop: sea, coastlines, convoy ships, two cloud layers (below and above
// the aircraft, moving at different speeds for depth) and the London vista with its damage.
import { VIEW, SCROLL, LONDON_LINE } from './tuning.js';
import { londonSprite, LONDON_TOP, custom } from './art.js';
import { cloudSprite, glowSprite } from '../engine/sprites.js';
import { TAU, rand, mulberry32, compact } from '../engine/util.js';

const W = VIEW.w;
const TILE = 512;

function seaTile() {
  return custom('seaTile', TILE, TILE, (c) => {
    c.translate(-TILE / 2, -TILE / 2);
    // flat base: the tile must repeat seamlessly (depth shading is a separate full-screen pass)
    c.fillStyle = '#29506a';
    c.fillRect(0, 0, TILE, TILE);
    const R = mulberry32(7);
    // long swell bands
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(${R() < 0.5 ? '20,40,55' : '70,110,128'},${0.08 + R() * 0.1})`;
      const x = R() * TILE, y = R() * TILE, w = 80 + R() * 200, h = 6 + R() * 8;
      // drawn at every wrap offset with the same size, so it continues across tile edges
      for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) {
        c.beginPath();
        c.ellipse(x + dx, y + dy, w, h, -0.15, 0, TAU);
        c.fill();
      }
    }
    // whitecaps
    for (let i = 0; i < 90; i++) {
      const x = R() * TILE, y = R() * TILE, w = 3 + R() * 9;
      c.strokeStyle = `rgba(230,240,245,${0.15 + R() * 0.35})`;
      c.lineWidth = 1.2;
      for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) {
        c.beginPath();
        c.moveTo(x + dx - w, y + dy);
        c.quadraticCurveTo(x + dx, y + dy - 2.5, x + dx + w, y + dy);
        c.stroke();
      }
    }
  });
}

function landTile() {
  return custom('landTile', TILE, TILE, (c) => {
    c.translate(-TILE / 2, -TILE / 2);
    c.fillStyle = '#5e7140';
    c.fillRect(0, 0, TILE, TILE);
    const R = mulberry32(11);
    const cols = ['#6d7d45', '#7f8a4c', '#56693a', '#8c8a55', '#68783f', '#9a9160'];
    // patchwork fields bordered by hedgerows. Each row is shifted by a random amount and wraps
    // around the tile, so field boundaries never line up into a straight seam when tiled.
    c.strokeStyle = 'rgba(38,54,26,0.85)';
    c.lineWidth = 2.5;
    for (let y = 0; y < TILE; ) {
      const h = Math.min(50 + R() * 80, TILE - y);
      const shift = R() * TILE;
      for (let x = 0; x < TILE; ) {
        const w = Math.min(60 + R() * 120, TILE - x);
        const col = cols[Math.floor(R() * cols.length)];
        const vert = R() < 0.5;
        for (const ox of [shift - TILE, shift]) {
          const fx = x + ox;
          c.fillStyle = col;
          c.fillRect(fx, y, w, h);
          // faint plough lines
          c.save();
          c.beginPath();
          c.rect(fx, y, w, h);
          c.clip();
          c.strokeStyle = 'rgba(0,0,0,0.06)';
          c.lineWidth = 1;
          for (let k = 0; k < (vert ? w : h); k += 6) {
            c.beginPath();
            if (vert) { c.moveTo(fx + k, y); c.lineTo(fx + k, y + h); } else { c.moveTo(fx, y + k); c.lineTo(fx + w, y + k); }
            c.stroke();
          }
          c.restore();
          c.strokeRect(fx, y, w, h);
        }
        x += w;
      }
      y += h;
    }
    // copses (wrapped at the edges) and a winding lane
    for (let i = 0; i < 14; i++) {
      const x = R() * TILE, y = R() * TILE, r = 5 + R() * 7;
      c.fillStyle = 'rgba(40,58,30,0.9)';
      for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) {
        c.beginPath();
        c.arc(x + dx, y + dy, r, 0, TAU);
        c.fill();
      }
    }
    c.strokeStyle = 'rgba(200,190,150,0.6)';
    c.lineWidth = 3;
    const laneX = 80 + R() * (TILE - 160); // starts and ends at the same x so the tile repeats seamlessly
    c.beginPath();
    c.moveTo(laneX, 0);
    c.bezierCurveTo(R() * TILE, TILE * 0.33, R() * TILE, TILE * 0.66, laneX, TILE);
    c.stroke();
  });
}

// Fill the whole field with a repeating tile, offset by (ox, oy). A pattern samples across tile
// edges correctly, so unlike separate drawImage calls it never shows hairline seams when scaled.
const patterns = new WeakMap();
function fillTiled(ctx, tile, ox, oy) {
  let p = patterns.get(tile);
  if (!p) {
    p = ctx.createPattern(tile, 'repeat');
    patterns.set(tile, p);
  }
  p.setTransform(new DOMMatrix([1, 0, 0, 1, ox, oy]));
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, W, VIEW.h);
}

function cloudShadow(v) {
  const src = cloudSprite(v);
  return custom(`cshadow${v}`, src.canvas.width, src.canvas.height, (c, w, h) => {
    c.drawImage(src.canvas, -w / 2, -h / 2);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#0a1a24';
    c.fillRect(-w / 2, -h / 2, w, h);
  });
}

// jagged coastline offset for column x (deterministic)
function coastJag(x, seed) {
  return Math.sin(x * 0.006 + seed) * 38 + Math.sin(x * 0.017 + seed * 2) * 16 + Math.sin(x * 0.051 + seed * 3) * 6;
}

export class World {
  constructor() {
    this.reset();
  }

  reset() {
    this.dist = 0; // total sea scrolled (px)
    this.speedMul = 1;
    this.lowClouds = [];
    this.highClouds = [];
    this.ships = [];
    this.fires = []; // London fires: {x, life, size}
    this.londonFlash = 0;
    this.cloudDensity = 1;
    this.franceCoastAt = Infinity; // dist at which the French coast appears ahead (set by the mission timeline)
    for (let i = 0; i < 6; i++) this._addCloud(this.lowClouds, rand(-200, VIEW.h), false);
    for (let i = 0; i < 3; i++) this._addCloud(this.highClouds, rand(-300, VIEW.h), true);
    this._shipT = 4;
  }

  _addCloud(list, y, high) {
    list.push({
      x: rand(-100, W + 100),
      y,
      v: Math.floor(rand(0, 6)),
      s: high ? rand(2.4, 3.6) : rand(1.3, 2.2),
      a: high ? rand(0.18, 0.3) : rand(0.55, 0.8),
      flip: Math.random() < 0.5 ? -1 : 1,
    });
  }

  update(dt) {
    const m = this.speedMul;
    const sea = SCROLL.sea * m * dt;
    this.dist += sea;
    const dir = SCROLL.cloudDir >= 0 ? 1 : -1; // see tuning.js
    for (const c of this.lowClouds) c.y += SCROLL.lowCloud * m * dt * dir;
    for (const c of this.highClouds) c.y += SCROLL.highCloud * m * dt * dir;
    for (const s of this.ships) s.y += sea;
    // clouds leave off the far edge and new ones come in from the near edge
    const onScreen = (c, margin) => (dir > 0 ? c.y < VIEW.h + margin : c.y > -margin);
    compact(this.lowClouds, (c) => onScreen(c, 360));
    compact(this.highClouds, (c) => onScreen(c, 700));
    compact(this.ships, (s) => s.y < VIEW.h + 100);
    const wantLow = Math.round(6 * this.cloudDensity), wantHigh = Math.round(3 * this.cloudDensity);
    const entry = (a, b) => (dir > 0 ? rand(-b, -a) : rand(VIEW.h + a, VIEW.h + b));
    while (this.lowClouds.length < wantLow) this._addCloud(this.lowClouds, entry(200, 500), false);
    while (this.highClouds.length < wantHigh) this._addCloud(this.highClouds, entry(400, 900), true);
    this._shipT -= dt * m;
    if (this._shipT <= 0 && this.dist > 2400 && this.dist < this.franceCoastAt) {
      this._shipT = rand(6, 11);
      const x = rand(120, W - 120), n = Math.random() < 0.5 ? 3 : 1;
      for (let i = 0; i < n; i++) this.ships.push({ x: x + i * 70 - (n - 1) * 35, y: -80 - i * 90, len: rand(46, 70), dir: Math.random() < 0.5 ? -0.35 : 0.35 });
    }
    for (const f of this.fires) f.life += dt;
    this.londonFlash = Math.max(0, this.londonFlash - dt * 1.5);
  }

  hitLondon(x) {
    this.londonFlash = 1;
    this.fires.push({ x: Math.max(30, Math.min(W - 30, x + rand(-30, 30))), life: 0, size: rand(0.8, 1.3) });
    if (this.fires.length > 14) this.fires.shift();
  }

  // ---------------------------------------------------------------- render: below aircraft
  renderGround(ctx) {
    // sea, drawn as a repeating pattern so tiles meet with no seams at any screen scale
    fillTiled(ctx, seaTile().canvas, 0, this.dist % TILE);
    // a second, slower glint layer reads as depth / sun on the water
    ctx.globalAlpha = 0.25;
    fillTiled(ctx, seaTile().canvas, TILE / 2, (this.dist * 0.6) % TILE);
    ctx.globalAlpha = 1;
    // depth shading across the whole field (kept out of the tile so it can't repeat)
    const depth = ctx.createLinearGradient(0, 0, W, VIEW.h);
    depth.addColorStop(0, 'rgba(8,22,34,0.22)');
    depth.addColorStop(0.5, 'rgba(8,22,34,0)');
    depth.addColorStop(1, 'rgba(120,160,175,0.08)');
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, W, VIEW.h);

    this._renderShips(ctx);
    // English coast (white cliffs of Dover) scrolls away beneath us at the start
    // The route follows the briefing map: scramble from the London side (the white cliffs of
    // Dover scroll away beneath us), intercept over the Channel, and push on to the French coast.
    const englandEdge = 40 + this.dist; // land is below this line
    if (englandEdge < VIEW.h + 120) this._coast(ctx, englandEdge, true, true);
    // French coast appears at the top near the end of the mission
    if (this.dist > this.franceCoastAt) {
      // moves with the ground, then keeps going: the sea leaves the bottom and we're over France
      const edge = -260 + (this.dist - this.franceCoastAt);
      this._coast(ctx, edge, false, false);
    }
    // cloud shadows on the sea
    ctx.globalAlpha = 0.16;
    for (const c of this.lowClouds) {
      const s = cloudShadow(c.v);
      ctx.save();
      ctx.translate(c.x + 70, c.y + 110);
      ctx.scale(c.s * c.flip, c.s);
      ctx.drawImage(s.canvas, -s.ox, -s.oy);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // landBelow: land is below the edge (coast scrolling away) or above it (coast arriving).
  // chalk: white cliffs of Dover; otherwise sand and rock (the French side).
  _coast(ctx, edge, landBelow, chalk) {
    const seed = landBelow ? 1.3 : 4.1;
    const step = 16;
    const yAt = (x) => edge + coastJag(x + (landBelow ? 0 : 700), seed);
    // land
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-10, landBelow ? VIEW.h + 10 : -10);
    for (let x = -10; x <= W + step; x += step) ctx.lineTo(x, yAt(x));
    ctx.lineTo(W + 10, landBelow ? VIEW.h + 10 : -10);
    ctx.closePath();
    ctx.clip();
    fillTiled(ctx, landTile().canvas, 0, this.dist % TILE);
    ctx.restore();
    // cliff face + surf on the sea side of the edge
    const dir = landBelow ? -1 : 1; // which way is the sea
    ctx.beginPath();
    for (let x = -10; x <= W + step; x += step) ctx.lineTo(x, yAt(x));
    for (let x = W + step; x >= -10; x -= step) ctx.lineTo(x, yAt(x) + dir * (chalk ? 26 : 14));
    ctx.closePath();
    ctx.fillStyle = chalk ? '#e9e6d6' : '#c9bf9a'; // chalk cliffs vs. sand/rock
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -10; x <= W + step; x += step) ctx.lineTo(x, yAt(x) + dir * (chalk ? 34 : 22) + Math.sin(x * 0.05 + this.dist * 0.01) * 3);
    ctx.stroke();
  }

  _renderShips(ctx) {
    for (const s of this.ships) {
      const sp = custom(`ship${Math.round(s.len)}`, 30, s.len + 10, (c) => {
        const L = s.len / 2;
        c.fillStyle = '#4d5357';
        c.beginPath();
        c.moveTo(0, -L);
        c.quadraticCurveTo(9, -L * 0.4, 8, L * 0.8);
        c.lineTo(-8, L * 0.8);
        c.quadraticCurveTo(-9, -L * 0.4, 0, -L);
        c.fill();
        c.fillStyle = '#7a7f80';
        c.fillRect(-4, -L * 0.2, 8, L * 0.5);
        c.fillStyle = '#2a2d2f';
        c.fillRect(-2.5, L * 0.05, 5, 5);
      });
      // wake
      ctx.strokeStyle = 'rgba(235,245,250,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x - 6, s.y + s.len * 0.4);
      ctx.lineTo(s.x - 22, s.y + s.len * 1.8);
      ctx.moveTo(s.x + 6, s.y + s.len * 0.4);
      ctx.lineTo(s.x + 22, s.y + s.len * 1.8);
      ctx.stroke();
      ctx.drawImage(sp.canvas, s.x - sp.ox, s.y - sp.oy);
    }
  }

  // London vista along the bottom; damage shows as fires and red sky.
  renderLondon(ctx, health01) {
    const ls = londonSprite(W);
    ctx.drawImage(ls.canvas, 0, LONDON_TOP);
    // the sky reddens as London burns
    const burn = 1 - health01;
    if (burn > 0.02 || this.londonFlash > 0) {
      const g = ctx.createLinearGradient(0, LONDON_TOP + 40, 0, VIEW.h);
      g.addColorStop(0, 'rgba(255,80,30,0)');
      g.addColorStop(1, `rgba(255,80,30,${Math.min(0.5, burn * 0.45 + this.londonFlash * 0.35)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, LONDON_TOP, W, VIEW.h - LONDON_TOP);
    }
    // fires with rising smoke
    const t = performance.now() / 1000;
    for (const f of this.fires) {
      const baseY = 1018;
      for (let i = 0; i < 4; i++) {
        const k = ((t * 0.35 + i * 0.25 + f.x * 0.001) % 1);
        ctx.globalAlpha = (1 - k) * 0.45;
        const r = (16 + k * 40) * f.size;
        ctx.drawImage(glowSprite('45,38,40', 32, true), f.x - r + k * 30, baseY - 30 - k * 120 - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'lighter';
      const flick = 0.7 + Math.sin(t * 13 + f.x) * 0.15 + Math.sin(t * 7.3 + f.x * 2) * 0.15;
      ctx.globalAlpha = Math.min(1, f.life * 3) * flick;
      const r = 26 * f.size;
      ctx.drawImage(glowSprite('255,120,40', 32), f.x - r, baseY - r * 1.2, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    // the "got through" line, faint
    ctx.strokeStyle = `rgba(255,210,150,${0.18 + this.londonFlash * 0.5})`;
    ctx.setLineDash([14, 12]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, LONDON_LINE);
    ctx.lineTo(W, LONDON_LINE);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  renderLowClouds(ctx) {
    for (const c of this.lowClouds) this._cloud(ctx, c);
  }

  renderHighClouds(ctx) {
    for (const c of this.highClouds) this._cloud(ctx, c);
  }

  _cloud(ctx, c) {
    const s = cloudSprite(c.v);
    ctx.save();
    ctx.globalAlpha = c.a;
    ctx.translate(c.x, c.y);
    ctx.scale(c.s * c.flip, c.s);
    ctx.drawImage(s.canvas, -s.ox, -s.oy);
    ctx.restore();
  }
}


// Exposed for the dev asset exporter (src/dev/export-assets.js).
export { seaTile, landTile, cloudShadow };
