// Stage scripts.
//
// Timing is DISTANCE, measured in "cruise seconds" (1 unit = 1 s at cruise throttle), so boosting
// reaches waves and the boss sooner. The stage ETA is REAL time: every priority target (and the
// boss) must be destroyed before it runs out, or the strike reaches the destination.
//
// Each wave entry is [distance, () => spawnSpecs[]]. Positions are fractions of the playfield
// (xf 0..1, path points [fx, fy]); in canyon stages they map into the canyon interior.
const PATHS = {
  swoop: [[-0.05, 0.05], [0.75, 0.12], [0.8, 0.65], [0.1, 1.1]],
  uturn: [[0.25, -0.06], [0.25, 0.62], [0.7, 0.62], [0.7, -0.12]],
  cross: [[-0.04, 0.18], [0.33, 0.3], [0.66, 0.3], [1.04, 0.18]],
  hook: [[0.15, -0.06], [0.15, 0.5], [0.85, 0.45], [1.06, 0.15]],
};
const mirror = (pts) => pts.map(([x, y]) => [1 - x, y]);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const cat = (...a) => a.flat();

const stream = (type, path, n, { gap = 0.3, dur = 4.4, flip = false } = {}) =>
  range(n).map((i) => ({ type, beh: 'path', pathF: flip ? mirror(PATHS[path]) : PATHS[path], dur, delay: i * gap }));
const column = (type, n, xf, { gap = 0.4, speed = 200 } = {}) => range(n).map((i) => ({ type, xf, beh: 'straight', vy: speed, delay: i * gap }));
const vee = (type, n, xf, { speed = 170 } = {}) =>
  range(n).map((i) => {
    const k = Math.ceil(i / 2), s = i % 2 ? -1 : 1;
    return { type, xf, dx: s * k * 54, y: -40 - k * 42, beh: 'straight', vy: speed };
  });
const row = (type, n, { speed = 130, amp = 70, freq = 2.2, from = 0.08, to = 0.92 } = {}) =>
  range(n).map((i) => ({ type, xf: from + (i * (to - from)) / Math.max(1, n - 1), beh: 'sine', vy: speed, amp, freq, phase: i * 0.6 }));
const behind = (type, n, xf, { speed = 430, gap = 0.22 } = {}) =>
  range(n).map((i) => ({ type, xf, dx: (i % 2 ? 30 : -30) * Math.ceil(i / 2), beh: 'behind', vy: speed, wait: 1.2 + i * gap }));
const dive = (type, xfs, { stopY = 260, hold = 2.6 } = {}) => xfs.map((xf, i) => ({ type, xf, beh: 'dive', stopY: stopY + (i % 2) * 50, hold, delay: i * 0.25 }));
const helis = (xfs, { stopY = 240 } = {}) => xfs.map((xf, i) => ({ type: 'hind', xf, beh: 'heli', stopY: stopY + (i % 3) * 40, delay: i * 0.4 }));
const ground = (type, xfs, { vy = 0, gap = 0 } = {}) => xfs.map((xf, i) => ({ type, xf, y: -30, beh: 'ground', vy, delay: i * gap }));
const rim = (type, side, n, { gap = 0.9, off = 70 } = {}) =>
  range(n).map((i) => ({ type, anchor: side, off, y: -40, beh: 'ground', delay: i * gap }));
const boats = (xfs, { speed = 40 } = {}) => xfs.map((xf, i) => ({ type: 'boat', xf, y: -50, beh: 'boat', speed, delay: i * 0.5 }));
const transport = (xf) => [{ type: 'transport', xf, beh: 'straight', vy: 90 }];
const elite = (type, xf, { hold = 7 } = {}) => [{ type, xf, beh: 'dive', stopY: 240, hold }];
// fighters cutting in from a side edge (side -1 = from the left, 1 = from the right)
const flank = (type, n, side, { yf = 0.45, gap = 0.3, speed = 720 } = {}) =>
  range(n).map((i) => ({ type, side, beh: 'flank', yf: yf + (i % 2) * 0.06, speed, delay: i * gap }));
const flankBoth = (type, n, opts) => cat(flank(type, n, -1, opts), flank(type, n, 1, opts));
// priority chase target: from 'top' (already ahead) or 'behind' (overtakes you, then runs)
const target = (type, xf, { from = 'top', amp = 120 } = {}) => [{ type, xf, beh: 'flee', from, amp }];

export const STAGES = [
  {
    name: 'STAGE 1', title: 'INTERCEPT', theme: 'ocean', boss: 'kirov', carrier: true,
    destination: 'CARRIER GROUP', targetLabel: 'BOMBERS', eta: 150, bossAt: 96,
    waves: [
      [3, () => stream('mig21', 'swoop', 6)],
      [5, () => stream('mig21', 'swoop', 6, { flip: true })],
      [8, () => cat(column('f5', 4, 0.25), column('f5', 4, 0.75))],
      [10, () => boats([0.2, 0.5, 0.8])],
      [12, () => cat(target('tu95', 0.5), vee('f5', 3, 0.5, { speed: 150 }))],
      [16, () => cat(vee('mig21', 7, 0.3), vee('mig21', 7, 0.7))],
      [19, () => transport(0.2)],
      [21, () => row('mig21', 10)],
      [24, () => flankBoth('f5', 3)],
      [27, () => dive('mig29', [0.25, 0.5, 0.75])],
      [30, () => target('tu95', 0.3, { from: 'behind' })],
      [33, () => stream('f5', 'uturn', 6, { gap: 0.28, dur: 5 })],
      [34.5, () => stream('f5', 'uturn', 6, { gap: 0.28, dur: 5, flip: true })],
      [37, () => boats([0.15, 0.4, 0.6, 0.85])],
      [40, () => helis([0.3, 0.7])],
      [43, () => transport(0.8)],
      [45, () => behind('mig21', 5, 0.5)],
      [48, () => cat(target('tu95', 0.75), dive('mig29', [0.62, 0.88]))],
      [52, () => cat(column('mig21', 5, 0.2, { gap: 0.3, speed: 240 }), column('mig21', 5, 0.5, { gap: 0.3, speed: 240 }), column('mig21', 5, 0.8, { gap: 0.3, speed: 240 }))],
      [56, () => flankBoth('mig29', 2, { yf: 0.35 })],
      [59, () => dive('su27', [0.5], { hold: 4 })],
      [62, () => stream('mig21', 'swoop', 10, { gap: 0.22 })],
      [63.5, () => stream('mig21', 'swoop', 10, { gap: 0.22, flip: true })],
      [66, () => transport(0.5)],
      [69, () => cat(target('tu95', 0.6, { from: 'behind' }), vee('f5', 5, 0.4))],
      [73, () => cat(boats([0.25, 0.75]), helis([0.5]))],
      [77, () => stream('f5', 'cross', 8, { gap: 0.3, dur: 5 })],
      [80, () => stream('f5', 'cross', 8, { gap: 0.3, dur: 5, flip: true })],
      [83, () => row('f5', 10, { speed: 160 })],
      [86, () => dive('su27', [0.3, 0.7], { hold: 3 })],
      [89, () => transport(0.4)],
      [92, () => behind('mig29', 3, 0.5, { speed: 340 })],
    ],
  },
  {
    name: 'STAGE 2', title: 'CANYON RUN', theme: 'desert', boss: 'tu160',
    destination: 'FORWARD AIRBASE', targetLabel: 'TROOP TRANSPORTS', eta: 155, bossAt: 98,
    canyon: { from: 6, to: 90, style: 'desert' },
    waves: [
      [3, () => ground('tank', [0.3, 0.5, 0.7], { vy: 12, gap: 0.5 })],
      [5, () => stream('mig21', 'swoop', 6)],
      [8, () => cat(rim('aaa', 'L', 3), rim('aaa', 'R', 3, { gap: 1.1 }))],
      [11, () => target('cargo', 0.5)],
      [13, () => cat(column('f5', 5, 0.35), column('f5', 5, 0.65))],
      [16, () => cat(rim('sam', 'L', 2, { gap: 2 }), helis([0.35, 0.65]))],
      [19, () => transport(0.5)],
      [21, () => behind('mig21', 5, 0.4)],
      [24, () => cat(rim('aaa', 'R', 3), ground('tank', [0.4, 0.6], { vy: 20, gap: 0.6 }))],
      [26, () => target('cargo', 0.4, { from: 'behind' })],
      [28, () => vee('mig29', 3, 0.5)],
      [32, () => cat(rim('sam', 'R', 2, { gap: 2 }), rim('aaa', 'L', 2))],
      [34, () => row('mig21', 6, { from: 0.15, to: 0.85 })],
      [37, () => helis([0.3, 0.5, 0.7])],
      [40, () => stream('f5', 'uturn', 7, { gap: 0.25, dur: 5 })],
      [43, () => cat(target('cargo', 0.6), dive('mig29', [0.4, 0.6]))],
      [46, () => transport(0.4)],
      [48, () => cat(rim('aaa', 'L', 3), rim('aaa', 'R', 3))],
      [51, () => behind('f5', 6, 0.5)],
      [54, () => dive('su27', [0.35, 0.65])],
      [57, () => cat(rim('sam', 'L', 2, { gap: 1.5 }), rim('sam', 'R', 2, { gap: 1.5 }))],
      [60, () => vee('mig21', 9, 0.5, { speed: 200 })],
      [63, () => cat(target('cargo', 0.5, { from: 'behind' }), helis([0.3, 0.7]))],
      [66, () => transport(0.6)],
      [69, () => cat(ground('tank', [0.3, 0.45, 0.6, 0.75], { vy: 15, gap: 0.3 }), rim('aaa', 'R', 2))],
      [72, () => stream('mig21', 'cross', 8, { gap: 0.25, dur: 4.5 })],
      [75, () => elite('su57', 0.5)],
      [81, () => cat(rim('aaa', 'L', 3), rim('sam', 'R', 2))],
      [84, () => behind('mig29', 3, 0.5, { speed: 330 })],
      [88, () => transport(0.5)],
      [92, () => flankBoth('mig29', 2)],
    ],
  },
  {
    name: 'STAGE 3', title: 'AIR SUPERIORITY', theme: 'arctic', boss: 'su57ace',
    destination: 'EARLY-WARNING RADAR', targetLabel: 'BOMBERS', eta: 160, bossAt: 100,
    waves: [
      [3, () => stream('mig29', 'swoop', 3, { gap: 0.6, dur: 5 })],
      [5, () => stream('mig29', 'swoop', 4, { gap: 0.5, flip: true })],
      [8, () => ground('sam', [0.2, 0.8])],
      [10, () => cat(target('tu95', 0.35), target('tu95', 0.65))],
      [12, () => vee('mig29', 5, 0.5)],
      [15, () => flankBoth('f5', 4)],
      [18, () => helis([0.2, 0.5, 0.8])],
      [20, () => transport(0.15)],
      [22, () => behind('su27', 2, 0.5, { speed: 340 })],
      [24, () => row('f5', 12, { speed: 160, amp: 80 })],
      [27, () => ground('aaa', [0.15, 0.5, 0.85])],
      [29, () => dive('su27', [0.3, 0.7])],
      [32, () => target('tu95', 0.5, { from: 'behind' })],
      [34, () => stream('mig29', 'uturn', 6, { gap: 0.35, dur: 5.5 })],
      [35.5, () => stream('mig29', 'uturn', 6, { gap: 0.35, dur: 5.5, flip: true })],
      [40, () => elite('su57', 0.5, { hold: 6 })],
      [46, () => transport(0.85)],
      [48, () => cat(ground('tank', [0.3, 0.4], { vy: 15, gap: 0.4 }), ground('sam', [0.7]))],
      [51, () => flankBoth('mig29', 3, { yf: 0.3 })],
      [54, () => cat(target('tu95', 0.25), target('tu95', 0.75, { from: 'behind' }))],
      [57, () => dive('su27', [0.3, 0.7])],
      [62, () => helis([0.25, 0.75])],
      [65, () => vee('mig29', 3, 0.5, { speed: 140 })],
      [68, () => transport(0.5)],
      [71, () => cat(ground('aaa', [0.3, 0.7]), row('mig29', 6, { speed: 120 }))],
      [75, () => stream('mig29', 'hook', 4, { gap: 0.5 })],
      [76, () => stream('mig29', 'hook', 4, { gap: 0.5, flip: true })],
      [80, () => cat(elite('su57', 0.3, { hold: 6 }), elite('su57', 0.7, { hold: 6 }))],
      [87, () => behind('f5', 6, 0.5)],
      [90, () => transport(0.4)],
      [93, () => ground('sam', [0.2, 0.5, 0.8])],
      [95, () => flankBoth('mig29', 2)],
    ],
  },
  {
    name: 'STAGE 4', title: 'FJORD RUN', theme: 'arctic', boss: 'fortress',
    destination: 'FLEET ANCHORAGE', targetLabel: 'STRIKE PACKAGE', eta: 150, bossAt: 102,
    canyon: { from: 5, to: 94, style: 'arctic' },
    waves: [
      [3, () => stream('mig29', 'swoop', 5, { gap: 0.4 })],
      [6, () => cat(rim('aaa', 'L', 3), rim('aaa', 'R', 3, { gap: 1.1 }))],
      [9, () => target('tu95', 0.5)],
      [11, () => behind('f5', 5, 0.5)],
      [14, () => cat(rim('sam', 'L', 2, { gap: 2 }), rim('sam', 'R', 2, { gap: 2.2 }))],
      [17, () => helis([0.3, 0.7])],
      [20, () => transport(0.5)],
      [22, () => cat(target('cargo', 0.4, { from: 'behind' }), vee('mig29', 3, 0.5))],
      [26, () => cat(rim('aaa', 'L', 3), column('f5', 6, 0.5, { gap: 0.3 }))],
      [29, () => dive('su27', [0.35, 0.65])],
      [33, () => flankBoth('mig29', 2, { yf: 0.3 })],
      [36, () => cat(target('tu95', 0.5), rim('sam', 'R', 2))],
      [39, () => stream('f5', 'uturn', 7, { gap: 0.25, dur: 5 })],
      [42, () => transport(0.5)],
      [44, () => cat(rim('aaa', 'L', 3), rim('aaa', 'R', 3))],
      [47, () => behind('mig29', 3, 0.5, { speed: 350 })],
      [50, () => elite('su57', 0.5, { hold: 6 })],
      [56, () => cat(target('cargo', 0.6), helis([0.3, 0.7]))],
      [59, () => cat(rim('sam', 'L', 2, { gap: 1.5 }), rim('sam', 'R', 2, { gap: 1.5 }))],
      [62, () => vee('su27', 3, 0.5, { speed: 150 })],
      [65, () => transport(0.4)],
      [68, () => cat(target('tu95', 0.5, { from: 'behind' }), behind('f5', 4, 0.5))],
      [72, () => stream('mig29', 'cross', 6, { gap: 0.3 })],
      [75, () => cat(rim('aaa', 'L', 3), rim('aaa', 'R', 3))],
      [78, () => dive('su27', [0.3, 0.5, 0.7])],
      [83, () => helis([0.25, 0.5, 0.75])],
      [86, () => transport(0.5)],
      [90, () => flankBoth('mig29', 3)],
      [96, () => behind('su27', 2, 0.5, { speed: 340 })],
    ],
  },
];
