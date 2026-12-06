// Real-world aircraft as top-down vector planforms + gameplay stats.
//
// Shape units: nose at y=-1, tail near y=+1, x = lateral offset (same unit, so the
// planform keeps real proportions: half-span ~= span / length).
// part: { pts, c, pair?, alpha? }
//   default (symmetric) parts: half outline from the centreline nose (x=0) to the
//   centreline tail (x=0); it is mirrored into one polygon.
//   pair parts: closed polygon on the right side; a mirrored copy is drawn on the left.
// Parts are layered in order (wings first, fuselage last).

const lerpPt = (s) => (a, b) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];

export const SHAPES = {
  // ---------------------------------------------------------------- players
  f14: {
    colors: { base: '#b7c0c9', dark: '#7a858f', light: '#d9dfe5', accent: '#1f242b' },
    parts: (s = 0.5) => {
      const L = lerpPt(s);
      return [
        { pair: true, pts: [[0.2, -0.24], L([0.95, -0.04], [0.5, 0.52]), L([0.95, 0.08], [0.44, 0.6]), L([0.24, 0.16], [0.24, 0.4])] },
        { pair: true, pts: [[0.2, 0.55], [0.56, 0.74], [0.57, 0.86], [0.2, 0.84]] },
        { pair: true, c: 'light', pts: [[0.11, -0.52], [0.3, -0.2], [0.3, 0.18], [0.12, 0.2]] },
        { pts: [[0, -1], [0.04, -0.9], [0.07, -0.76], [0.09, -0.56], [0.13, -0.5], [0.25, -0.3], [0.27, 0], [0.26, 0.6], [0.24, 0.94], [0.13, 0.96], [0.1, 0.86], [0, 0.86]] },
        { c: 'dark', alpha: 0.35, pts: [[0, -0.36], [0.09, -0.3], [0.09, 0.84], [0, 0.86]] },
      ];
    },
    fins: [{ x: 0.19, y0: 0.4, y1: 0.9, w: 0.045, cant: 0.05, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.66, h: 0.26, w: 0.065 },
    nozzles: [{ x: 0.185, y: 0.96, r: 0.055 }],
  },
  fa18: {
    colors: { base: '#98a3ad', dark: '#67727c', light: '#c0c9d1', accent: '#d9a62a' },
    parts: [
      { pair: true, pts: [[0.2, -0.05], [0.72, 0.24], [0.74, 0.34], [0.2, 0.38]] },
      { pair: true, pts: [[0.18, 0.58], [0.48, 0.76], [0.5, 0.88], [0.18, 0.86]] },
      { pair: true, c: 'light', pts: [[0.07, -0.62], [0.22, -0.12], [0.22, 0.05], [0.1, 0.0]] },
      { pts: [[0, -1], [0.04, -0.88], [0.07, -0.7], [0.1, -0.45], [0.17, -0.25], [0.2, 0], [0.2, 0.6], [0.17, 0.9], [0.15, 0.98], [0, 0.95]] },
    ],
    fins: [{ x: 0.17, y0: 0.32, y1: 0.74, w: 0.045, cant: 0.08, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.62, h: 0.22, w: 0.065 },
    nozzles: [{ x: 0.085, y: 0.97, r: 0.06 }],
  },
  f15e: {
    colors: { base: '#5f6870', dark: '#3f474e', light: '#848d95', accent: '#a9b1b7' },
    parts: [
      { pair: true, pts: [[0.18, -0.12], [0.66, 0.26], [0.67, 0.42], [0.18, 0.42]] },
      { pair: true, pts: [[0.18, 0.62], [0.48, 0.78], [0.48, 0.92], [0.18, 0.9]] },
      { pair: true, c: 'dark', pts: [[0.1, -0.5], [0.2, -0.48], [0.2, 0.02], [0.1, 0.02]] },
      { pts: [[0, -1], [0.04, -0.88], [0.07, -0.72], [0.09, -0.52], [0.14, -0.48], [0.15, 0.86], [0.17, 0.98], [0, 0.98]] },
      { pair: true, c: 'light', alpha: 0.5, pts: [[0.15, -0.1], [0.2, -0.1], [0.2, 0.5], [0.15, 0.5]] },
    ],
    fins: [{ x: 0.17, y0: 0.45, y1: 0.92, w: 0.045, cant: 0.02, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.64, h: 0.28, w: 0.065 },
    nozzles: [{ x: 0.09, y: 0.98, r: 0.07 }],
  },
  f16: {
    colors: { base: '#a8b1b8', dark: '#78818a', light: '#cbd2d8', accent: '#3a6ea5' },
    parts: [
      { pair: true, pts: [[0.1, -0.12], [0.62, 0.28], [0.63, 0.42], [0.1, 0.44]] },
      { pair: true, pts: [[0.1, 0.62], [0.42, 0.82], [0.42, 0.92], [0.1, 0.92]] },
      { pair: true, c: 'light', pts: [[0.06, -0.55], [0.13, -0.15], [0.13, 0.1], [0.06, 0.1]] },
      { pts: [[0, -1], [0.04, -0.86], [0.07, -0.62], [0.1, -0.3], [0.12, 0], [0.12, 0.85], [0.09, 1], [0, 1]] },
    ],
    fins: [{ x: 0, y0: 0.5, y1: 0.96, w: 0.05, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.62, h: 0.24, w: 0.06 },
    nozzles: [{ x: 0, y: 1, r: 0.08 }],
  },

  // ---------------------------------------------------------------- enemies
  mig21: {
    colors: { base: '#7e8a6a', dark: '#525c44', light: '#a3ad8c', accent: '#b8322a' },
    parts: [
      { pair: true, pts: [[0.08, -0.15], [0.48, 0.45], [0.48, 0.52], [0.08, 0.5]] },
      { pair: true, pts: [[0.08, 0.66], [0.3, 0.85], [0.3, 0.92], [0.08, 0.9]] },
      { pts: [[0, -1], [0.06, -0.92], [0.08, -0.6], [0.1, -0.2], [0.1, 0.9], [0.08, 1], [0, 1]] },
    ],
    fins: [{ x: 0, y0: 0.5, y1: 0.98, w: 0.05, c: 'dark', stripe: 'accent' }],
    canopy: { y: -0.5, h: 0.18, w: 0.05 },
    nozzles: [{ x: 0, y: 1, r: 0.07 }],
    decorate(c) {
      c.beginPath();
      c.arc(0, -0.97, 0.035, 0, Math.PI * 2);
      c.fillStyle = '#222';
      c.fill();
    },
  },
  f5: {
    // the black "aggressor" scheme seen in dogfight-training films
    colors: { base: '#2c2f36', dark: '#17191d', light: '#4a4f58', accent: '#c23b2e' },
    parts: [
      { pair: true, pts: [[0.08, -0.05], [0.55, 0.25], [0.56, 0.33], [0.08, 0.36]] },
      { pair: true, pts: [[0.08, 0.66], [0.3, 0.8], [0.3, 0.88], [0.08, 0.88]] },
      { pair: true, c: 'light', pts: [[0.05, -0.5], [0.11, -0.1], [0.11, 0.05], [0.05, 0.05]] },
      { pts: [[0, -1], [0.03, -0.85], [0.06, -0.6], [0.1, -0.35], [0.11, 0.85], [0.09, 0.98], [0, 0.98]] },
      { pair: true, c: 'accent', pts: [[0.48, 0.21], [0.55, 0.25], [0.56, 0.33], [0.49, 0.33]] },
    ],
    fins: [{ x: 0, y0: 0.5, y1: 0.96, w: 0.05, c: 'dark', stripe: 'accent' }],
    canopy: { y: -0.5, h: 0.18, w: 0.05 },
    nozzles: [{ x: 0.05, y: 0.97, r: 0.045 }],
  },
  mig29: {
    colors: { base: '#8697a8', dark: '#566573', light: '#b1bfcc', accent: '#c23b2e' },
    parts: [
      { pair: true, pts: [[0.2, -0.06], [0.66, 0.32], [0.66, 0.42], [0.2, 0.44]] },
      { pair: true, pts: [[0.22, 0.62], [0.52, 0.8], [0.52, 0.9], [0.22, 0.88]] },
      { pair: true, c: 'light', pts: [[0.06, -0.66], [0.24, -0.2], [0.24, 0.0], [0.1, 0.0]] },
      { pair: true, pts: [[0.12, -0.3], [0.26, -0.3], [0.26, 0.9], [0.12, 0.92]] },
      { pts: [[0, -1], [0.04, -0.86], [0.07, -0.64], [0.09, -0.4], [0.1, 0.85], [0.06, 0.95], [0, 0.95]] },
    ],
    fins: [{ x: 0.22, y0: 0.4, y1: 0.82, w: 0.045, cant: 0.05, c: 'dark', stripe: 'accent' }],
    canopy: { y: -0.58, h: 0.18, w: 0.06 },
    nozzles: [{ x: 0.19, y: 0.92, r: 0.065 }],
  },
  su27: {
    colors: { base: '#9fb4c8', dark: '#6a8197', light: '#c9d6e2', accent: '#2f5d8a' },
    parts: [
      { pair: true, pts: [[0.2, -0.1], [0.62, 0.28], [0.63, 0.38], [0.2, 0.38]] },
      { pair: true, pts: [[0.22, 0.56], [0.5, 0.72], [0.5, 0.82], [0.22, 0.8]] },
      { pair: true, c: 'light', pts: [[0.06, -0.68], [0.24, -0.22], [0.24, 0], [0.1, 0]] },
      { pair: true, pts: [[0.12, -0.3], [0.24, -0.3], [0.24, 0.82], [0.12, 0.84]] },
      { pts: [[0, -1], [0.04, -0.86], [0.07, -0.64], [0.09, -0.4], [0.1, 0.7], [0.05, 1.0], [0, 1.0]] },
    ],
    fins: [{ x: 0.22, y0: 0.36, y1: 0.78, w: 0.045, cant: 0.03, c: 'dark', stripe: 'accent' }],
    canopy: { y: -0.6, h: 0.18, w: 0.06 },
    nozzles: [{ x: 0.18, y: 0.84, r: 0.06 }],
  },
  su57: {
    colors: { base: '#4b5663', dark: '#2d353e', light: '#7d8a97', accent: '#c9b56a' },
    parts: [
      { pair: true, pts: [[0.22, -0.15], [0.7, 0.28], [0.7, 0.38], [0.25, 0.4]] },
      { pair: true, pts: [[0.25, 0.55], [0.58, 0.76], [0.56, 0.86], [0.25, 0.84]] },
      { pair: true, c: 'light', pts: [[0.07, -0.62], [0.26, -0.3], [0.28, -0.1], [0.12, -0.1]] },
      { pts: [[0, -1], [0.05, -0.82], [0.08, -0.62], [0.24, -0.3], [0.28, 0.1], [0.24, 0.86], [0.14, 0.96], [0, 0.9]] },
      { pair: true, c: 'dark', alpha: 0.5, pts: [[0.1, 0.0], [0.22, 0.1], [0.2, 0.5], [0.08, 0.4]] },
    ],
    fins: [{ x: 0.2, y0: 0.5, y1: 0.9, w: 0.05, cant: 0.1, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.58, h: 0.22, w: 0.06 },
    nozzles: [{ x: 0.1, y: 0.94, r: 0.06 }],
  },
  hind: {
    colors: { base: '#6e7a55', dark: '#454d33', light: '#97a27a' },
    parts: [
      { pair: true, c: 'dark', pts: [[0.1, -0.22], [0.44, -0.18], [0.44, 0.02], [0.1, 0.04]] },
      { pair: true, c: 'dark', pts: [[0.38, -0.26], [0.47, -0.26], [0.47, 0.08], [0.38, 0.08]] },
      { pair: true, pts: [[0.04, 0.76], [0.2, 0.8], [0.2, 0.87], [0.04, 0.87]] },
      { pts: [[0, -1], [0.1, -0.92], [0.16, -0.7], [0.17, -0.2], [0.15, 0.25], [0.07, 0.4], [0.05, 0.95], [0, 0.98]] },
    ],
    canopy: [{ y: -0.86, h: 0.12, w: 0.07 }, { y: -0.68, h: 0.14, w: 0.09 }],
    rotor: { y: -0.25, r: 0.95, blades: 5 },
  },
  an12: {
    colors: { base: '#9aa08e', dark: '#666b5c', light: '#c1c6b6' },
    parts: [
      { pair: true, pts: [[0.08, -0.3], [0.95, -0.22], [0.95, -0.1], [0.08, -0.04]] },
      { pair: true, c: 'dark', pts: [[0.25, -0.47], [0.33, -0.47], [0.33, -0.02], [0.25, -0.02]] },
      { pair: true, c: 'dark', pts: [[0.55, -0.44], [0.63, -0.44], [0.63, -0.08], [0.55, -0.08]] },
      { pair: true, pts: [[0.04, 0.72], [0.36, 0.75], [0.36, 0.86], [0.04, 0.88]] },
      { pts: [[0, -1], [0.08, -0.92], [0.11, -0.7], [0.11, 0.55], [0.05, 0.95], [0, 0.98]] },
    ],
    fins: [{ x: 0, y0: 0.6, y1: 0.98, w: 0.05, c: 'dark' }],
    canopy: { y: -0.84, h: 0.1, w: 0.07 },
    decorate(c) {
      c.fillStyle = 'rgba(220,225,230,0.35)';
      for (const [x, y] of [[0.29, -0.5], [0.59, -0.47]]) {
        for (const sx of [1, -1]) {
          c.beginPath();
          c.ellipse(x * sx, y, 0.12, 0.025, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
    },
  },
  tu95: {
    // Tu-95 "Bear": span is wider than its length; four contra-rotating turboprops
    colors: { base: '#b8bfc4', dark: '#7f878d', light: '#dde2e5', accent: '#b8322a' },
    parts: [
      { pair: true, pts: [[0.06, -0.22], [1.05, 0.3], [1.05, 0.38], [0.06, 0.08]] },
      { pair: true, c: 'dark', pts: [[0.3, -0.26], [0.39, -0.26], [0.39, 0.12], [0.3, 0.1]] },
      { pair: true, c: 'dark', pts: [[0.62, -0.08], [0.71, -0.08], [0.71, 0.27], [0.62, 0.25]] },
      { pair: true, pts: [[0.04, 0.72], [0.42, 0.92], [0.42, 0.98], [0.04, 0.93]] },
      { pts: [[0, -1], [0.05, -0.93], [0.075, -0.75], [0.075, 0.7], [0.04, 0.98], [0, 1]] },
    ],
    fins: [{ x: 0, y0: 0.64, y1: 1.0, w: 0.045, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.86, h: 0.1, w: 0.05 },
    decorate(c) {
      c.fillStyle = 'rgba(225,230,235,0.4)';
      for (const [x, y] of [[0.345, -0.3], [0.665, -0.12]]) {
        for (const sx of [1, -1]) {
          c.beginPath();
          c.ellipse(x * sx, y, 0.15, 0.03, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
    },
  },
  tu160: {
    colors: { base: '#dde2e6', dark: '#a3abb3', light: '#f3f5f7', accent: '#b8322a' },
    parts: (s = 0.5) => {
      const L = lerpPt(s);
      return [
        { pair: true, pts: [[0.2, -0.14], L([0.95, 0.02], [0.62, 0.5]), L([0.95, 0.1], [0.56, 0.56]), L([0.24, 0.1], [0.22, 0.3])] },
        { pair: true, c: 'dark', pts: [[0.1, 0.02], [0.24, 0.02], [0.24, 0.52], [0.1, 0.54]] },
        { pair: true, pts: [[0.06, 0.74], [0.36, 0.88], [0.36, 0.95], [0.06, 0.95]] },
        { pair: true, c: 'light', pts: [[0.07, -0.55], [0.28, -0.16], [0.28, 0.2], [0.08, 0.22]] },
        { pts: [[0, -1], [0.03, -0.9], [0.06, -0.74], [0.085, -0.45], [0.09, 0.6], [0.07, 0.92], [0, 0.98]] },
      ];
    },
    fins: [{ x: 0, y0: 0.62, y1: 1.0, w: 0.05, c: 'base', stripe: 'accent' }],
    canopy: { y: -0.82, h: 0.1, w: 0.04 },
    nozzles: [{ x: 0.135, y: 0.54, r: 0.035 }, { x: 0.205, y: 0.54, r: 0.035 }],
  },
};

// Player-selectable aircraft.
export const AIRCRAFT = [
  {
    id: 'f14', name: 'F-14 TOMCAT', role: 'FLEET DEFENDER', shape: 'f14', len: 92,
    speed: 560, shot: 'spread', missile: 'phoenix', fireRate: 0.1, sweep: true, hitR: 3.5,
    ratings: { speed: 3, power: 3, spread: 5, missile: 4 },
    weapons: 'Wide spread cannon · AIM-54 Phoenix heavy missiles',
    desc: 'Swing-wing interceptor. Its wings sweep back as you push forward.',
  },
  {
    id: 'fa18', name: 'F/A-18E SUPER HORNET', role: 'STRIKE FIGHTER', shape: 'fa18', len: 85,
    speed: 600, shot: 'twin', missile: 'amraam', fireRate: 0.085, hitR: 3.5,
    ratings: { speed: 4, power: 3, spread: 3, missile: 5 },
    weapons: 'Twin cannon fan · AIM-120 homing missiles',
    desc: 'Carrier multirole workhorse. Balanced guns, radar-guided homing missiles.',
  },
  {
    id: 'f15e', name: 'F-15E STRIKE EAGLE', role: 'HEAVY STRIKE', shape: 'f15e', len: 92,
    speed: 520, shot: 'heavy', missile: 'rockets', fireRate: 0.11, hitR: 4,
    ratings: { speed: 2, power: 5, spread: 2, missile: 4 },
    weapons: 'Heavy cannon stream · Rapid rocket salvos',
    desc: 'Twin-engine bruiser. Slowest jet, but nothing hits harder.',
  },
  {
    id: 'f16', name: 'F-16C FIGHTING FALCON', role: 'DOGFIGHTER', shape: 'f16', len: 76,
    speed: 630, shot: 'rapid', missile: 'sidewinder', fireRate: 0.065, hitR: 3,
    ratings: { speed: 5, power: 3, spread: 2, missile: 3 },
    weapons: 'Rapid-fire cannon · AIM-9 heat-seekers',
    desc: 'Light and agile. Fastest jet with the smallest profile.',
  },
];
