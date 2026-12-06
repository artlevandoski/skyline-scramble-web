// Detailed top-down Luftwaffe aircraft, summer 1940, drawn to real proportions:
//   Bf 109 E-4   span  9.87 m, length  8.65 m — RLM 71/02 splinter, yellow cowling, wingtips and rudder
//   He 111 H-3   span 22.60 m, length 16.40 m — RLM 70/71 splinter, glazed nose, dorsal gunner
//   Ju 87 B-1    span 13.80 m, length 11.00 m — RLM 70/71 splinter, long greenhouse, Junkers flaps
// Same pipeline as the Spitfire: silhouette -> per-pixel camouflage -> markings and panel lines ->
// lighting -> raised parts (canopies, props). Sprites face nose-up and are cached at 2x resolution.
// Enemies fly nose-down on screen, so their lighting is baked from the lower right: after the
// 180-degree turn the sun lands on the upper left, matching the player.
import { makeCanvas } from '../engine/sprites.js';

const K = 2;
const cache = new Map();

// ------------------------------------------------------------------ path helpers (metres)
function mirrorPoly(c, pts) {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  for (let i = pts.length - 1; i >= 0; i--) c.lineTo(-pts[i][0], pts[i][1]);
  c.closePath();
}
function pairPoly(c, pts) {
  for (const sd of [1, -1]) {
    c.moveTo(pts[0][0] * sd, pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0] * sd, pts[i][1]);
    c.closePath();
  }
}
function smooth(c, P) {
  for (let i = 1; i < P.length - 1; i++) c.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
  c.lineTo(...P[P.length - 1]);
}
// symmetric body of revolution from [y, halfWidth] stations, centred on x0
function body(c, st, x0 = 0) {
  c.moveTo(x0, st[0][0]);
  smooth(c, st.map(([y, w]) => [x0 + w, y]));
  smooth(c, st.slice().reverse().map(([y, w]) => [x0 - w, y]));
  c.closePath();
}
function widthAt(st, y) {
  for (let i = 1; i < st.length; i++) {
    if (y <= st[i][0]) {
      const [a, wa] = st[i - 1], [b, wb] = st[i];
      return wa + ((wb - wa) * (y - a)) / (b - a);
    }
  }
  return 0;
}
function line(c, pts) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
  c.stroke();
}
// point on a polyline edge at lateral position x (edge points sorted by x)
function edgeY(edge, x) {
  for (let i = 1; i < edge.length; i++) {
    const [x0, y0] = edge[i - 1], [x1, y1] = edge[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
  }
  return edge[edge.length - 1][1];
}
// 1940 Balkenkreuz: black cross, white flanks, thin black edge
function balkenkreuz(c, x, y, a) {
  const arm = a, wB = a * 0.36, wW = a * 0.62;
  c.fillStyle = '#111';
  c.fillRect(x - arm - 0.04, y - wW / 2 - 0.04, (arm + 0.04) * 2, wW + 0.08);
  c.fillRect(x - wW / 2 - 0.04, y - arm - 0.04, wW + 0.08, (arm + 0.04) * 2);
  c.fillStyle = '#f1f0e8';
  c.fillRect(x - arm, y - wW / 2, arm * 2, wW);
  c.fillRect(x - wW / 2, y - arm, wW, arm * 2);
  c.fillStyle = '#111';
  c.fillRect(x - arm * 0.78, y - wB / 2, arm * 1.56, wB);
  c.fillRect(x - wB / 2, y - arm * 0.78, wB, arm * 1.56);
}
// angular splinter camouflage: three families of straight bands -> parallelogram patches
// (each patch's colour is hashed, so the straight-edged patches fall irregularly rather than as a checkerboard)
function splinter(cell, seed) {
  const A = [0.42, 2.05, 1.18].map((t) => [Math.cos(t), Math.sin(t)]);
  return (x, y) => {
    const a = Math.floor((x * A[0][0] + y * A[0][1]) / cell + seed);
    const b = Math.floor((x * A[1][0] + y * A[1][1]) / (cell * 1.35) + seed * 1.7);
    const d = Math.floor((x * A[2][0] + y * A[2][1]) / (cell * 2.4) + seed * 0.6);
    let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(d, 83492791);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h >>> 16) & 1;
  };
}
function hex(h) {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function glass(c, x0, y0, x1, y1) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, 'rgba(195,222,234,.85)');
  g.addColorStop(0.5, 'rgba(62,100,122,.75)');
  g.addColorStop(1, 'rgba(18,32,42,.88)');
  return g;
}
function helmet(c, x, y, r) {
  c.fillStyle = '#4b3f2c';
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}
function propDisc(c, x, y, r, tips = false) {
  c.fillStyle = 'rgba(20,20,20,.26)';
  c.beginPath(); c.ellipse(x, y, r, 0.07, 0, 0, 7); c.fill();
  if (tips) {
    c.fillStyle = 'rgba(225,185,60,.5)';
    for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(x + (r - 0.06) * sd, y, 0.07, 0.05, 0, 0, 7); c.fill(); }
  }
}
function spinner(c, x, y, rx, ry, col = '#2a2f25', wedge = null) {
  c.fillStyle = col;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
  if (wedge) {
    c.fillStyle = wedge;
    c.beginPath(); c.moveTo(x, y); c.ellipse(x, y, rx, ry, 0, Math.PI * 1.1, Math.PI * 1.6); c.closePath(); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,.18)';
  c.beginPath(); c.ellipse(x + rx * 0.3, y + ry * 0.2, rx * 0.3, ry * 0.4, 0, 0, 7); c.fill();
}
function stacks(c, ys, x, col = '#3a2c22') {
  c.fillStyle = col;
  for (const sd of [-1, 1]) for (const y of ys) c.fillRect(sd > 0 ? x : -x - 0.08, y, 0.08, 0.09);
}
function soot(c, x0, x1, y0, y1) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, 'rgba(22,19,15,.6)');
  g.addColorStop(1, 'rgba(22,19,15,0)');
  c.fillStyle = g;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.fillRect(-x1, y0, x1 - x0, y1 - y0);
}

// ------------------------------------------------------------------ aircraft specs
// shape(c): fills the whole silhouette (call c.beginPath()/c.fill() per part)
// paint(c, s): markings, panel lines, soot — clipped to the airframe
// top(c, s): canopies, props, spinners, masts — drawn over everything

const BF109 = (() => {
  const L = 8.65, hs = 4.935;
  const wing = [[0.3, 2.15], [4.8, 2.6], [4.92, 2.7], [4.935, 3.6], [4.85, 3.72], [0.3, 4.15]];
  const le = [[0.3, 2.15], [4.8, 2.6]], te = [[0.3, 4.15], [4.85, 3.72]];
  const fus = [[0, 0], [0.12, 0.12], [0.4, 0.2], [0.55, 0.3], [1.2, 0.4], [2.2, 0.43], [3.0, 0.42], [3.8, 0.38], [4.8, 0.31], [5.8, 0.24], [6.8, 0.17], [7.8, 0.11], [8.4, 0.07], [8.65, 0.03]];
  const tail = [[0.06, 7.45], [1.45, 7.6], [1.55, 7.75], [1.5, 8.15], [0.06, 8.3]];
  const YEL = '#e2ad1e';
  return {
    L, hs, center: 4.2, base: '#454e3a',
    camo: [splinter(1.05, 0.3), ['#454e3a', '#6f7259']],
    shape(c) {
      c.beginPath(); mirrorPoly(c, wing); c.fill();
      c.beginPath(); mirrorPoly(c, tail); c.fill();
      c.beginPath(); body(c, fus); c.fill();
    },
    paint(c) {
      c.fillStyle = YEL; // Channel-front recognition yellow
      c.fillRect(-0.6, 0.42, 1.2, 1.15);
      c.fillRect(4.3, 2, 1, 2.2);
      c.fillRect(-5.3, 2, 1, 2.2);
      for (const sd of [-1, 1]) balkenkreuz(c, 3.35 * sd, 3.2, 0.5);
      soot(c, 0.16, 0.44, 0.85, 3.3);
      c.strokeStyle = 'rgba(14,16,10,.5)';
      for (const sd of [-1, 1]) {
        line(c, [[2.6 * sd, edgeY(le, 2.6) + 0.13], [4.6 * sd, edgeY(le, 4.6) + 0.13]]); // leading-edge slat
        line(c, [[2.9 * sd, edgeY(te, 2.9) - 0.3], [4.8 * sd, edgeY(te, 4.8) - 0.3]]); // aileron
        line(c, [[0.5 * sd, edgeY(te, 0.5) - 0.42], [2.9 * sd, edgeY(te, 2.9) - 0.42]]); // flap
        for (const x of [0.5, 2.9, 4.8]) line(c, [[x * sd, edgeY(te, x) - (x < 2.9 ? 0.42 : 0.3)], [x * sd, edgeY(te, x)]]);
        line(c, [[1.4 * sd, edgeY(le, 1.4)], [1.4 * sd, edgeY(te, 1.4)]]);
        line(c, [[0.1 * sd, 7.95], [1.48 * sd, 7.98]]); // elevator
      }
      for (const y of [0.55, 1.6, 2.5, 4.0, 5.0, 6.0, 7.0]) { const w = widthAt(fus, y); line(c, [[-w, y], [0, y + 0.03], [w, y]]); }
      line(c, [[0, 0.55], [0, 2.45]]);
      // 20 mm MG FF bulges
      c.fillStyle = 'rgba(255,255,240,.18)';
      for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(2.35 * sd, 2.95, 0.09, 0.22, 0, 0, 7); c.fill(); }
    },
    top(c, s) {
      c.fillStyle = YEL;
      c.fillRect(-0.05, 7.95, 0.1, 0.7); // rudder edge
      c.fillStyle = '#3d4535';
      c.fillRect(-0.05, 7.2, 0.1, 0.75);
      stacks(c, [0.88, 1.03, 1.18, 1.33, 1.48, 1.63], 0.4);
      c.fillStyle = '#3a4232'; // supercharger intake, port side
      c.beginPath(); c.roundRect(-0.52, 1.85, 0.14, 0.45, 0.05); c.fill();
      helmet(c, 0, 3.32, 0.13);
      c.fillStyle = '#2b3a40';
      c.beginPath(); c.moveTo(-0.2, 2.55); c.lineTo(0.2, 2.55); c.lineTo(0.25, 2.85); c.lineTo(-0.25, 2.85); c.fill();
      c.fillStyle = glass(c, -0.25, 2.85, 0.25, 3.75);
      c.beginPath(); c.roundRect(-0.25, 2.85, 0.5, 0.9, 0.12); c.fill();
      c.strokeStyle = 'rgba(30,34,24,.95)';
      c.lineWidth = 0.035;
      c.stroke();
      line(c, [[-0.25, 3.12], [0.25, 3.12]]);
      line(c, [[-0.25, 3.45], [0.25, 3.45]]);
      c.fillStyle = '#2c3026'; // head armour
      c.fillRect(-0.18, 3.55, 0.36, 0.08);
      c.strokeStyle = 'rgba(20,20,20,.5)';
      c.lineWidth = Math.max(0.012, 0.5 / s);
      line(c, [[0, 4.2], [0, 8.5]]);
      c.fillStyle = '#1d1f18';
      c.beginPath(); c.ellipse(0, 4.2, 0.035, 0.12, 0, 0, 7); c.fill();
      propDisc(c, 0, 0.4, 1.5);
      spinner(c, 0, 0.3, 0.21, 0.32, '#2a2f25', '#e8e6dc');
    },
  };
})();

const HE111 = (() => {
  const L = 16.4, hs = 11.3;
  const wing = [[0.85, 5.0], [4.0, 5.55], [9.0, 6.6], [10.6, 7.05], [11.2, 7.5], [11.3, 7.9], [11.1, 8.35], [10.5, 8.6], [6, 9.2], [3.5, 9.6], [0.85, 10.0]];
  const le = wing.slice(0, 6), te = [[0.85, 10.0], [3.5, 9.6], [6, 9.2], [10.5, 8.6], [11.1, 8.35]];
  const fus = [[0, 0], [0.25, 0.35], [0.7, 0.62], [1.3, 0.8], [2.2, 0.88], [4, 0.9], [6, 0.88], [8, 0.8], [10, 0.66], [12, 0.48], [14, 0.3], [15.6, 0.16], [16.4, 0.05]];
  const nac = [[2.6, 0.05], [2.8, 0.22], [3.05, 0.36], [3.6, 0.48], [5.0, 0.52], [7.5, 0.5], [9.5, 0.35], [10.6, 0.08]];
  const tail = [[0.15, 13.9], [3.3, 14.2], [3.9, 14.5], [4.0, 14.9], [3.6, 15.3], [0.15, 15.7]];
  const NX = 3.0;
  return {
    L, hs, center: 7.6, base: '#2f3a2c',
    camo: [splinter(2.3, 0.7), ['#2f3a2c', '#4a5440']],
    shape(c) {
      c.beginPath(); mirrorPoly(c, wing); c.fill();
      c.beginPath(); mirrorPoly(c, tail); c.fill();
      c.beginPath(); body(c, nac, NX); body(c, nac, -NX); c.fill();
      c.beginPath(); body(c, fus); c.fill();
    },
    paint(c) {
      for (const sd of [-1, 1]) balkenkreuz(c, 8.0 * sd, 7.45, 0.85);
      soot(c, NX - 0.3, NX + 0.3, 3.3, 6.4);
      soot(c, -NX - 0.3, -NX + 0.3, 3.3, 6.4);
      c.strokeStyle = 'rgba(12,14,9,.5)';
      for (const sd of [-1, 1]) {
        line(c, [[6.8 * sd, edgeY(te, 6.8) - 0.55], [10.6 * sd, edgeY(te, 10.6) - 0.45]]); // aileron
        line(c, [[1.0 * sd, edgeY(te, 1.0) - 0.7], [6.6 * sd, edgeY(te, 6.6) - 0.6]]); // flap
        for (const x of [1.0, 6.6, 6.8, 10.6]) line(c, [[x * sd, edgeY(te, x) - (x < 6.7 ? 0.7 : 0.55)], [x * sd, edgeY(te, x)]]);
        for (const x of [4.6, 8.6]) line(c, [[x * sd, edgeY(le, x)], [x * sd, edgeY(te, x)]]);
        line(c, [[0.2 * sd, 15.05], [3.8 * sd, 14.95]]); // elevator
        // nacelle cowl panels
        for (const y of [3.9, 5.2, 7.5]) { const w = widthAt(nac, y); line(c, [[NX * sd - w, y], [NX * sd + w, y]]); }
      }
      for (const y of [2.5, 4.0, 5.5, 9.0, 10.5, 12, 13.5]) { const w = widthAt(fus, y); line(c, [[-w, y], [0, y + 0.05], [w, y]]); }
      line(c, [[0, 2.5], [0, 7.4]]);
    },
    top(c, s) {
      c.fillStyle = '#26301f';
      c.fillRect(-0.07, 13.6, 0.14, 2.8); // fin
      // fully glazed nose with crew inside
      helmet(c, -0.28, 1.9, 0.17);
      helmet(c, 0.1, 0.9, 0.16);
      c.fillStyle = glass(c, -0.8, 0.2, 0.8, 2.5);
      c.beginPath();
      body(c, [[0, 0], [0.25, 0.35], [0.7, 0.62], [1.3, 0.8], [2.2, 0.86], [2.45, 0.6], [2.5, 0.05]]);
      c.fill();
      c.strokeStyle = 'rgba(28,32,22,.85)';
      c.lineWidth = 0.04;
      for (const y of [0.45, 0.95, 1.5, 2.05]) { const w = widthAt(fus, y) * 0.95; c.beginPath(); c.moveTo(-w, y); c.quadraticCurveTo(0, y - 0.18, w, y); c.stroke(); }
      for (const x of [-0.45, 0, 0.45]) line(c, [[x * 0.5, 0.15], [x, 2.35]]);
      c.fillStyle = 'rgba(255,255,255,.4)';
      c.beginPath(); c.ellipse(-0.35, 1.0, 0.07, 0.45, 0.25, 0, 7); c.fill();
      // dorsal gun position: gunner and rear-facing MG 15
      c.fillStyle = '#1e2620';
      c.beginPath(); c.roundRect(-0.36, 7.5, 0.72, 1.1, 0.2); c.fill();
      helmet(c, 0, 7.85, 0.15);
      c.strokeStyle = '#151515';
      c.lineWidth = 0.06;
      line(c, [[0, 8.0], [0.05, 8.95]]);
      c.fillStyle = glass(c, -0.36, 7.4, 0.36, 7.9);
      c.beginPath(); c.roundRect(-0.36, 7.3, 0.72, 0.35, 0.15); c.fill();
      // antenna mast and wire
      c.strokeStyle = 'rgba(20,20,20,.5)';
      c.lineWidth = Math.max(0.02, 0.5 / s);
      line(c, [[0, 9.6], [0, 15.9]]);
      c.fillStyle = '#1d1f18';
      c.beginPath(); c.ellipse(0, 9.6, 0.06, 0.2, 0, 0, 7); c.fill();
      for (const sd of [-1, 1]) {
        propDisc(c, NX * sd, 2.68, 1.75);
        spinner(c, NX * sd, 2.72, 0.24, 0.32);
      }
    },
  };
})();

const JU87 = (() => {
  const L = 11.0, hs = 6.9;
  const wing = [[0.6, 3.0], [2.0, 3.02], [6.75, 3.5], [6.9, 3.75], [6.9, 4.45], [6.75, 4.6], [2.0, 5.6], [0.6, 5.65]];
  const le = [[0.6, 3.0], [2.0, 3.02], [6.75, 3.5]], te = [[0.6, 5.65], [2.0, 5.6], [6.75, 4.6]];
  // Junkers "double wing": separate flap/aileron strip trailing behind the wing
  const flap = (() => {
    const pts = [], back = [];
    for (let x = 0.9; x <= 6.41; x += 0.5) { pts.push([x, edgeY(te, x) + 0.1]); back.push([x, edgeY(te, x) + 0.46]); }
    return [...pts, ...back.reverse()];
  })();
  const fus = [[0, 0], [0.15, 0.13], [0.45, 0.24], [0.6, 0.36], [1.5, 0.45], [2.6, 0.5], [4, 0.5], [5.5, 0.45], [7, 0.36], [8.5, 0.26], [10, 0.15], [10.6, 0.1], [11, 0.04]];
  const tail = [[0.1, 9.75], [2.2, 9.85], [2.4, 10.05], [2.4, 10.5], [2.2, 10.65], [0.1, 10.7]];
  return {
    L, hs, center: 5.1, base: '#2f3a2c',
    camo: [splinter(1.4, 1.3), ['#2f3a2c', '#4a5440']],
    shape(c) {
      c.beginPath(); // fixed, spatted undercarriage peeking ahead of the wing
      for (const sd of [-1, 1]) c.ellipse(1.95 * sd, 3.05, 0.22, 0.55, 0, 0, 7);
      c.fill();
      c.beginPath(); mirrorPoly(c, wing); c.fill();
      c.beginPath(); pairPoly(c, flap); c.fill();
      c.beginPath(); mirrorPoly(c, tail); c.fill();
      c.beginPath(); body(c, fus); c.fill();
    },
    paint(c) {
      for (const sd of [-1, 1]) balkenkreuz(c, 4.7 * sd, 4.05, 0.6);
      soot(c, 0.22, 0.5, 0.9, 3.4);
      c.strokeStyle = 'rgba(12,14,9,.5)';
      for (const sd of [-1, 1]) {
        line(c, [[2.0 * sd, edgeY(le, 2.0)], [2.0 * sd, edgeY(te, 2.0)]]); // gull-wing crank
        line(c, [[4.3 * sd, edgeY(le, 4.3)], [4.3 * sd, edgeY(te, 4.3)]]);
        line(c, [[3.9 * sd, edgeY(te, 3.9) + 0.1], [3.9 * sd, edgeY(te, 3.9) + 0.46]]); // flap / aileron split
        line(c, [[0.1 * sd, 10.3], [2.38 * sd, 10.28]]);
      }
      for (const y of [0.6, 1.6, 2.6, 6.0, 7.2, 8.4, 9.6]) { const w = widthAt(fus, y); line(c, [[-w, y], [0, y + 0.04], [w, y]]); }
      line(c, [[0, 0.6], [0, 2.6]]);
    },
    top(c, s) {
      c.fillStyle = '#26301f';
      c.fillRect(-0.06, 9.3, 0.12, 1.7);
      stacks(c, [0.95, 1.15, 1.35, 1.55, 1.75, 1.95], 0.44);
      // long greenhouse: pilot forward, gunner facing aft
      helmet(c, 0, 3.6, 0.15);
      helmet(c, 0, 5.05, 0.14);
      c.fillStyle = glass(c, -0.3, 2.85, 0.3, 5.6);
      c.beginPath(); c.roundRect(-0.3, 2.85, 0.6, 2.75, 0.22); c.fill();
      c.strokeStyle = 'rgba(28,32,22,.9)';
      c.lineWidth = 0.035;
      c.stroke();
      for (let y = 3.15; y < 5.5; y += 0.32) line(c, [[-0.3, y], [0.3, y]]);
      line(c, [[0, 2.9], [0, 5.55]]);
      c.strokeStyle = '#151515';
      c.lineWidth = 0.05;
      line(c, [[0.06, 5.2], [0.1, 5.95]]); // rear MG 15
      c.fillStyle = 'rgba(255,255,255,.4)';
      c.beginPath(); c.ellipse(-0.14, 3.4, 0.04, 0.4, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(20,20,20,.5)';
      c.lineWidth = Math.max(0.012, 0.5 / s);
      line(c, [[0, 5.6], [0, 10.6]]);
      propDisc(c, 0, 0.4, 1.7);
      spinner(c, 0, 0.3, 0.23, 0.33);
    },
  };
})();

const SPECS = { bf109: BF109, he111: HE111, ju87: JU87 };

export function enemySprite(type, len, sil = null) {
  const key = `${type}|${len}|${sil}`;
  let spr = cache.get(key);
  if (spr) return spr;
  const S = SPECS[type];
  const s = (len / S.L) * K;
  const pad = 4;
  const ext = Math.max(S.center, S.L - S.center);
  const w = Math.ceil(S.hs * 2 * s) + pad * 2;
  const h = Math.ceil(ext * 2 * s) + pad * 2;
  const cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  const cx = w / 2, oy = h / 2 - S.center * s;
  const T = () => c.setTransform(s, 0, 0, s, cx, oy);
  T();
  c.lineJoin = 'round';
  c.fillStyle = sil || S.base;
  S.shape(c);
  if (!sil) {
    // camouflage
    const [fn, cols] = S.camo;
    const rgb = cols.map(hex);
    const img = c.getImageData(0, 0, w, h), d = img.data;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = (py * w + px) * 4;
        if (!d[i + 3]) continue;
        const col = rgb[fn((px + 0.5 - cx) / s, (py + 0.5 - oy) / s)];
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
      }
    }
    c.putImageData(img, 0, 0);
    T();
    c.globalCompositeOperation = 'source-atop';
    c.lineWidth = Math.max(0.02, 0.7 / s);
    S.paint(c, s);
    // light from the lower right in sprite space (= upper left once flying nose-down)
    const g = c.createLinearGradient(S.hs, S.L, -S.hs, 0);
    g.addColorStop(0, 'rgba(255,248,230,.14)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.22)');
    c.fillStyle = g;
    c.fillRect(-S.hs - 1, -1, S.hs * 2 + 2, S.L + 2);
    c.globalCompositeOperation = 'source-over';
    S.top(c, s);
    // thin outline so the shape holds against sea and cloud
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = 'rgba(8,10,6,.6)';
    c.save();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.setTransform(s, 0, 0, s, cx + dx, oy + dy);
      S.shape(c);
    }
    c.restore();
    c.globalCompositeOperation = 'source-over';
  }
  spr = { canvas: cv, ox: cx, oy: h / 2, k: K };
  cache.set(key, spr);
  return spr;
}
