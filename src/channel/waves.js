// Endless waves. buildWave(n) returns everything that happens in wave n: a title, the difficulty
// multipliers for its aircraft, and a list of timed spawns. The numbers live in WAVES (tuning.js).
// x positions are fractions of the screen width (0 = left edge, 1 = right edge).
import { WAVES } from './tuning.js';
import { rand, clamp } from '../engine/util.js';

// ---- formation helpers ------------------------------------------------------
// Bf 109 patterns: 'dive' (curve toward the player, then break away),
//                  'headon' (fast straight pass), 'cross' (arc in from one side).
export const pair = (x, pattern = 'dive') => (g) => {
  g.spawn('bf109', { x, pattern, delay: 0 });
  g.spawn('bf109', { x: x + 0.05, pattern, delay: 0.35 });
};
export const schwarm = (x, pattern = 'dive') => (g) => {
  [[0, 0], [0.045, 0.3], [-0.045, 0.3], [0.09, 0.6]].forEach(([dx, d]) => g.spawn('bf109', { x: x + dx, pattern, delay: d }));
};
export const cross = (side) => (g) => {
  for (let i = 0; i < 3; i++) g.spawn('bf109', { pattern: 'cross', side, delay: i * 0.32, y: 0.12 + i * 0.06 });
};
// He 111 bombers in a V ("vic"); n = number of aircraft, gap = sideways spacing, back = px further behind
export const vic = (x, n = 3, gap = 0.11, back = 0) => (g) => {
  for (let i = 0; i < n; i++) {
    const rank = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
    g.spawn('he111', { x: x + side * rank * gap, yOff: -rank * 140 - back });
  }
};
// Ju 87 dive attack. x = 'player' aims at the player's current position.
export const stuka = (x = 'player', delay = 0) => (g) => g.spawn('ju87', { x, delay });
export const all = (...fns) => (g) => fns.forEach((f) => f(g));

// ---- wave generator ---------------------------------------------------------
export const isRaid = (n) => n % WAVES.raidEvery === 0;

// Split `total` aircraft into near-equal groups of at most `size`.
function groups(total, size) {
  const n = Math.ceil(total / size);
  return Array.from({ length: n }, (_, i) => Math.floor((total * (i + 1)) / n) - Math.floor((total * i) / n));
}

// A bomber group of any size: one V in the middle, or V's side by side, further rows behind.
function bomberGroup(n) {
  if (n <= 5) {
    const reach = Math.ceil((n - 1) / 2) * 0.11 + 0.07;
    return vic(rand(reach, 1 - reach), n);
  }
  return all(...groups(n, 5).map((k, i) => vic(i % 2 ? 0.73 : 0.27, k, 0.09, Math.floor(i / 2) * 460)));
}

function fighterGroup(n, wave) {
  const pattern = wave >= WAVES.headonFrom && Math.random() < 0.35 ? 'headon' : 'dive';
  if (n >= 4) return schwarm(rand(0.15, 0.8), pattern);
  if (n === 3) return cross(Math.random() < 0.5 ? 'left' : 'right');
  return n === 2 ? pair(rand(0.12, 0.83), pattern) : (g) => g.spawn('bf109', { x: rand(0.12, 0.88), pattern });
}

// The first Stuka goes for the player; the others come down across the rest of the field.
function stukaGroup(n) {
  return all(...Array.from({ length: n }, (_, i) => stuka(i ? rand(0.08, 0.92) : 'player', i * 0.45)));
}

export function buildWave(n) {
  const w = n - 1, raid = isRaid(n), size = raid ? WAVES.raidSize : 1;
  const ramp = ({ perWave, max = Infinity }) => Math.min(max, 1 + perWave * w);
  const count = ({ start, perWave, from = 1 }) => (n < from ? 0 : Math.round((start + perWave * (n - from)) * size));
  const T = Math.min(WAVES.duration.max, WAVES.duration.start + WAVES.duration.perWave * w);

  const events = [];
  // space the groups evenly over the wave, with a little jitter so no two runs play the same
  const spread = (sizes, phase, make) => sizes.forEach((k, i) => {
    const at = clamp((i + phase + rand(-0.15, 0.15)) / sizes.length, 0, 1);
    events.push({ t: WAVES.lead + at * T, do: make(k) });
  });
  spread(groups(count(WAVES.fighters), n < 2 ? 2 : clamp(2 + Math.floor(w / 2), 3, 4)), 0.2, (k) => fighterGroup(k, n));
  spread(groups(count(WAVES.bombers), Math.min(10, 3 + Math.floor(w / 2))), 0.35, bomberGroup);
  spread(groups(count(WAVES.stukas), Math.min(4, 1 + Math.floor(w / 3))), 0.6, stukaGroup);
  events.sort((a, b) => a.t - b.t);

  const sub = n === 1 ? 'Stop the bombers before they reach London.'
    : raid ? 'Main raid inbound. Every bomber counts!'
      : n === WAVES.stukas.from ? 'Stukas! Listen for the klaxon.'
        : n === WAVES.headonFrom ? 'Fighters coming in head-on.'
          : 'They are coming faster, and in greater numbers.';
  return {
    n, raid, sub, events,
    mul: { speed: ramp(WAVES.speed), fire: ramp(WAVES.fire), bullet: ramp(WAVES.bulletSpeed), hp: ramp(WAVES.hp) },
  };
}
