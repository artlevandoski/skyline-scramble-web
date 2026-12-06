// Detailed top-down Supermarine Spitfire Mk I, drawn to real proportions
// (span 11.23 m, length 9.12 m) in 1940 Battle of Britain markings:
// Dark Earth / Dark Green camouflage, Type B upper-wing roundels, Sky spinner and
// fuselage band, red doped gun-port patches, ejector exhausts with soot staining.
// Drawn once per size and cached at 2x resolution so it stays crisp when the view is scaled up.
import { makeCanvas } from '../engine/sprites.js';

const K = 2; // internal supersampling; blit() divides by sprite.k
const LEN_M = 9.12;
const CENTER_Y = 4.4; // metres from the spinner tip to the sprite's centre point

const FP = [[0, 0], [0.15, 0.13], [0.45, 0.24], [0.6, 0.31], [1.2, 0.37], [2.2, 0.41], [3.2, 0.43], [4.2, 0.42], [5.2, 0.37], [6.2, 0.3], [7.2, 0.215], [8.2, 0.13], [8.9, 0.07], [9.12, 0.03]];
const WING = { yLE: 2.45, c0: 2.54, b: 5.615 };
const TAIL = { yLE: 7.85, c0: 1.05, b: 1.6 };

const COL = {
  green: '#3e4b2d', earth: [0x6e, 0x5a, 0x3b], sky: '#c4cfae', blue: '#2a3352', red: '#8e2a2a',
  dope: '#8f2b25', fin: '#34402a', stack: '#3a2c22', helmet: '#4a3825',
};

const chord = (g, x) => g.c0 * Math.sqrt(Math.max(0, 1 - (x / g.b) ** 2));
const LE = (g, x) => g.yLE + 0.25 * g.c0 - 0.25 * chord(g, x);
const TE = (g, x) => g.yLE + 0.25 * g.c0 + 0.75 * chord(g, x);
function fuseW(y) {
  for (let i = 1; i < FP.length; i++) {
    if (y <= FP[i][0]) {
      const [a, wa] = FP[i - 1], [b, wb] = FP[i];
      return wa + ((wb - wa) * (y - a)) / (b - a);
    }
  }
  return 0;
}

// elliptical planform with a straight quarter-chord line, as on the real wing
function ellipse(c, g) {
  const N = 60;
  c.beginPath();
  for (let i = 0; i <= N; i++) {
    const x = -g.b * Math.cos((Math.PI * i) / N);
    if (i) c.lineTo(x, LE(g, x));
    else c.moveTo(x, LE(g, x));
  }
  for (let i = N; i >= 0; i--) {
    const x = -g.b * Math.cos((Math.PI * i) / N);
    c.lineTo(x, TE(g, x));
  }
  c.closePath();
}
function smooth(c, P) {
  for (let i = 1; i < P.length - 1; i++) c.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
  c.lineTo(...P[P.length - 1]);
}
function fuselage(c) {
  c.beginPath();
  c.moveTo(0, 0);
  smooth(c, FP.map(([y, w]) => [w, y]));
  smooth(c, FP.slice().reverse().map(([y, w]) => [-w, y]));
  c.closePath();
}
function line(c, pts) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
  c.stroke();
}
// smooth wavy camouflage split, in metres
// (balanced so the wing is ~50/50 and the fuselage alternates green and brown along its length)
const isEarth = (x, y) =>
  Math.sin(0.8 * x + 0.55 * y + 0.3) + 0.55 * Math.sin(1.7 * x - 1.2 * y + 2) + 0.3 * Math.sin(2.9 * y - 2.2 * x) +
    0.75 * Math.sin(1.3 * y + 1.8 * x + 1.2) > 0.05;

const cache = new Map();

// len: on-screen length in logical px. sil: flat colour for shadows / flashes (no detail).
export function spitfireSprite(len, sil = null) {
  const key = `${len}|${sil}`;
  let spr = cache.get(key);
  if (spr) return spr;
  const s = (len / LEN_M) * K; // device px per metre
  const pad = 4;
  const w = Math.ceil(WING.b * 2 * s) + pad * 2;
  const h = Math.ceil((LEN_M - CENTER_Y) * 2 * s) + pad * 2;
  const cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  const cx = w / 2, oy = h / 2 - CENTER_Y * s;
  const T = () => c.setTransform(s, 0, 0, s, cx, oy);
  T();

  if (sil) {
    c.fillStyle = sil;
    ellipse(c, WING); c.fill();
    ellipse(c, TAIL); c.fill();
    fuselage(c); c.fill();
    spr = { canvas: cv, ox: cx, oy: h / 2, k: K };
    cache.set(key, spr);
    return spr;
  }

  // ---- base silhouette + camouflage
  c.fillStyle = COL.green;
  ellipse(c, WING); c.fill();
  ellipse(c, TAIL); c.fill();
  fuselage(c); c.fill();
  const img = c.getImageData(0, 0, w, h), d = img.data;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      if (d[i + 3] && isEarth((px + 0.5 - cx) / s, (py + 0.5 - oy) / s)) {
        d[i] = COL.earth[0]; d[i + 1] = COL.earth[1]; d[i + 2] = COL.earth[2];
      }
    }
  }
  c.putImageData(img, 0, 0);
  T();

  // ---- markings and weathering painted onto the airframe only
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = COL.sky;
  c.fillRect(-1, 7.15, 2, 0.42); // 18-inch Sky identification band
  for (const sd of [-1, 1]) {
    const x = 3.25 * sd, ry = LE(WING, x) + 0.45 * chord(WING, x);
    c.fillStyle = COL.blue;
    c.beginPath(); c.arc(x, ry, 0.71, 0, 7); c.fill();
    c.fillStyle = COL.red;
    c.beginPath(); c.arc(x, ry, 0.284, 0, 7); c.fill();
    c.fillStyle = COL.dope; // red fabric patches over the eight gun ports
    for (const gx of [1.95, 2.25, 2.85, 3.2]) { const X = gx * sd; c.fillRect(X - 0.04, LE(WING, X) + 0.01, 0.08, 0.07); }
    const g = c.createLinearGradient(0, 0.85, 0, 3.1); // exhaust soot
    g.addColorStop(0, 'rgba(24,20,16,.6)');
    g.addColorStop(1, 'rgba(24,20,16,0)');
    c.fillStyle = g;
    c.fillRect(sd > 0 ? 0.12 : -0.44, 0.85, 0.32, 2.25);
  }
  // panel lines
  c.strokeStyle = 'rgba(14,16,10,.5)';
  c.lineWidth = Math.max(0.018, 0.7 / s);
  for (const sd of [-1, 1]) {
    const ail = [];
    for (let x = 3.05; x <= 5.0; x += 0.1) ail.push([x * sd, TE(WING, x) - 0.27 * chord(WING, x)]);
    line(c, ail);
    for (const x of [3.05, 5.0]) line(c, [[x * sd, TE(WING, x) - 0.27 * chord(WING, x)], [x * sd, TE(WING, x)]]);
    for (const x of [1.15, 4.0]) line(c, [[x * sd, LE(WING, x)], [x * sd, TE(WING, x)]]);
    const bay = [];
    for (let x = 1.95; x <= 3.36; x += 0.1) bay.push([x * sd, LE(WING, x) + 0.12 * chord(WING, x)]);
    for (let x = 3.35; x >= 1.94; x -= 0.1) bay.push([x * sd, LE(WING, x) + 0.42 * chord(WING, x)]);
    bay.push(bay[0]);
    line(c, bay);
    const elev = [];
    for (let x = 0.12; x <= 1.55; x += 0.08) elev.push([x * sd, TE(TAIL, x) - 0.38 * chord(TAIL, x)]);
    line(c, elev);
  }
  for (const y of [0.6, 1.35, 2.25, 2.95, 4.6, 5.4, 6.2, 7.0, 7.85, 8.5]) { const fw = fuseW(y); line(c, [[-fw, y], [0, y + 0.04], [fw, y]]); }
  line(c, [[0, 0.6], [0, 2.95]]);
  // paint chipped by boots on the port wing-root walkway
  c.fillStyle = 'rgba(205,205,195,.55)';
  for (let i = 0; i < 26; i++) {
    const a = Math.abs((Math.sin(i * 12.9) * 43758.5) % 1), b = Math.abs((Math.sin(i * 78.2) * 12345.6) % 1);
    c.fillRect(-0.55 - a * 0.7, 2.7 + b * 1.2, 0.04, 0.025);
  }
  // lighting: rounded fuselage, sun from the upper left
  c.save();
  fuselage(c);
  c.clip();
  let g = c.createLinearGradient(-0.45, 0, 0.45, 0);
  g.addColorStop(0, 'rgba(255,250,230,.22)');
  g.addColorStop(0.35, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,.38)');
  c.fillStyle = g;
  c.fillRect(-1, 0, 2, 9.2);
  c.restore();
  g = c.createLinearGradient(-5, 1, 5, 8);
  g.addColorStop(0, 'rgba(255,248,230,.14)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.2)');
  c.fillStyle = g;
  c.fillRect(-6, 0, 12, 10);
  c.globalCompositeOperation = 'source-over';

  // ---- raised parts
  c.fillStyle = COL.fin;
  c.fillRect(-0.045, 7.55, 0.09, 1.6);
  for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { c.fillStyle = COL.stack; c.fillRect(sd > 0 ? 0.37 : -0.45, 0.8 + i * 0.19, 0.08, 0.1); }
  // pilot under the hood
  c.fillStyle = COL.helmet;
  c.beginPath(); c.arc(0, 3.92, 0.14, 0, 7); c.fill();
  // windscreen + sliding hood
  c.fillStyle = '#2b3a40';
  c.beginPath(); c.moveTo(-0.22, 3.18); c.lineTo(-0.18, 2.98); c.lineTo(0.18, 2.98); c.lineTo(0.22, 3.18); c.fill();
  g = c.createLinearGradient(-0.25, 3.2, 0.25, 4.35);
  g.addColorStop(0, 'rgba(190,220,232,.85)');
  g.addColorStop(0.5, 'rgba(60,99,120,.72)');
  g.addColorStop(1, 'rgba(20,35,44,.85)');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 3.78, 0.25, 0.58, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(28,33,22,.9)';
  c.lineWidth = 0.03;
  c.stroke();
  line(c, [[-0.24, 3.2], [0.24, 3.2]]);
  c.fillStyle = 'rgba(255,255,255,.45)';
  c.beginPath(); c.ellipse(-0.1, 3.55, 0.04, 0.22, 0.15, 0, 7); c.fill();
  // aerial mast and wire to the fin
  c.strokeStyle = 'rgba(20,20,20,.5)';
  c.lineWidth = Math.max(0.012, 0.5 / s);
  line(c, [[0, 5.0], [0, 8.95]]);
  c.fillStyle = '#1d1f18';
  c.beginPath(); c.ellipse(0, 5.0, 0.04, 0.14, 0, 0, 7); c.fill();
  // navigation lights: red port, green starboard
  c.fillStyle = '#d23a2a';
  c.beginPath(); c.arc(-WING.b + 0.07, LE(WING, -WING.b + 0.07) + 0.03, 0.05, 0, 7); c.fill();
  c.fillStyle = '#3fae5a';
  c.beginPath(); c.arc(WING.b - 0.07, LE(WING, WING.b - 0.07) + 0.03, 0.05, 0, 7); c.fill();
  // spinning de Havilland prop: blurred disc with yellow tips
  c.fillStyle = 'rgba(25,25,25,.25)';
  c.beginPath(); c.ellipse(0, 0.42, 1.63, 0.07, 0, 0, 7); c.fill();
  c.fillStyle = 'rgba(225,185,60,.55)';
  for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(1.57 * sd, 0.42, 0.07, 0.05, 0, 0, 7); c.fill(); }
  // Sky spinner
  g = c.createLinearGradient(-0.24, 0, 0.24, 0.6);
  g.addColorStop(0, '#e3ebd0');
  g.addColorStop(1, '#8e997a');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 0.34, 0.24, 0.34, 0, 0, 7); c.fill();
  // thin outline so the shape holds against sea and cloud
  c.strokeStyle = 'rgba(10,12,8,.55)';
  c.lineWidth = Math.max(0.02, 1 / s);
  ellipse(c, WING); c.stroke();
  ellipse(c, TAIL); c.stroke();

  spr = { canvas: cv, ox: cx, oy: h / 2, k: K };
  cache.set(key, spr);
  return spr;
}
