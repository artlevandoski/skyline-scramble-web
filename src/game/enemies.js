// Enemy definitions, movement behaviours and boss scripts.
//
// Pursuit model: behaviours are authored as seen at cruise speed. Every frame each air enemy is
// also shifted by g.drift = (throttle - 1) * DRIFT px/s, so boosting overtakes enemies (they
// slide down toward you) and braking lets them pull ahead / lets pursuers pass from below.
import { VIEW_W, VIEW_H, DRIFT } from '../config.js';
import { clamp, rand, bezier, lerpAngle } from '../engine/util.js';

// fire: { pattern, rate (seconds between volleys), speed, n }
// priority: a chase target that counts toward the stage objective; tspeed = its airspeed
//           relative to cruise (>1 means it escapes unless you boost)
export const ENEMY_TYPES = {
  mig21: { name: 'MiG-21', shape: 'mig21', len: 53, hp: 3, score: 100, boom: 0.9, fire: { pattern: 'aimed', rate: 2.6, speed: 230 } },
  f5: { name: 'F-5E Aggressor', shape: 'f5', len: 53, hp: 4, score: 150, boom: 0.9, fire: { pattern: 'aimed', rate: 2.2, speed: 250 } },
  mig29: { name: 'MiG-29', shape: 'mig29', len: 71, hp: 16, score: 500, boom: 1.4, fire: { pattern: 'spread3', rate: 1.7, speed: 230 } },
  su27: { name: 'Su-27', shape: 'su27', len: 80, hp: 26, score: 800, boom: 1.6, fire: { pattern: 'fan5', rate: 2.4, speed: 205 } },
  su57: { name: 'Su-57', shape: 'su57', len: 96, hp: 150, score: 5000, boom: 2.4, drop: 'P', elite: true, fire: { pattern: 'ring', rate: 1.3, speed: 175, n: 16 } },
  hind: { name: 'Mi-24 Hind', shape: 'hind', len: 83, hp: 24, score: 600, boom: 1.5, heli: true, fire: { pattern: 'burst', rate: 2.1, speed: 260, n: 4 } },
  transport: { name: 'An-12', shape: 'an12', len: 133, hp: 45, score: 1000, boom: 2.0, dropCycle: true, fire: null },
  tu95: { name: 'Tu-95 Bear', shape: 'tu95', len: 150, hp: 55, score: 3000, boom: 2.6, priority: true, tspeed: 1.28, drop: 'medal', fire: { pattern: 'burst', rate: 2.4, speed: 240, n: 3 } },
  cargo: { name: 'An-12 troop transport', shape: 'an12', len: 133, hp: 45, score: 2500, boom: 2.2, priority: true, tspeed: 1.22, drop: 'P', fire: { pattern: 'aimed', rate: 2.8, speed: 230 } },
  boat: { name: 'Patrol boat', unit: 'boat', turret: 'boatTurret', turretDy: -14, r: 20, hp: 12, score: 300, boom: 1.1, ground: true, fire: { pattern: 'spread3', rate: 2.3, speed: 200 } },
  tank: { name: 'Tank', unit: 'tank', turret: 'tankTurret', r: 17, hp: 7, score: 250, boom: 1.0, ground: true, fire: { pattern: 'aimed', rate: 2.1, speed: 215 } },
  aaa: { name: 'AAA gun', unit: 'aaa', turret: 'aaaTurret', r: 17, hp: 9, score: 300, boom: 1.0, ground: true, fire: { pattern: 'burst', rate: 2.5, speed: 280, n: 3 } },
  sam: { name: 'SAM launcher', unit: 'sam', turret: 'samTurret', r: 19, hp: 12, score: 400, boom: 1.2, ground: true, fire: { pattern: 'missile', rate: 3.4, speed: 160 } },
};

// ---------------------------------------------------------------- movement
export function updateMotion(e, dt, g) {
  const px = e.x, py = e.y;
  const drift = e.def.ground ? 0 : g.drift;
  switch (e.beh) {
    case 'straight':
      e.x += (e.vx || 0) * dt;
      e.y += (e.vy + drift) * dt;
      break;
    case 'sine':
      e.y += (e.vy + drift) * dt;
      e.x = e.x0 + Math.sin(e.t * e.freq + e.phase) * e.amp;
      break;
    case 'path': {
      e.offY = (e.offY || 0) + drift * dt;
      const k = e.t / e.dur;
      if (k < 1) {
        const [x, y] = bezier(e.path, k);
        e.x = x;
        e.y = y + e.offY;
      } else {
        if (e.lvx === undefined) {
          const [x0, y0] = bezier(e.path, 0.99);
          const [x1, y1] = bezier(e.path, 1);
          e.lvx = (x1 - x0) / (0.01 * e.dur);
          e.lvy = (y1 - y0) / (0.01 * e.dur);
        }
        e.x += e.lvx * dt;
        e.y += (e.lvy + drift) * dt;
      }
      break;
    }
    case 'dive': // swoop in, hover and shoot, then peel away upward
      if (e.st === 0) {
        const d = e.stopY - e.y;
        e.y += (Math.max(30, d * 2.4) + drift) * dt;
        if (d < 3 || e.t > 4) { e.st = 1; e.hold0 = e.t; }
      } else if (e.st === 1) {
        e.x += Math.sin(e.t * 1.7) * 40 * dt;
        e.y += drift * dt;
        if (e.t - e.hold0 > e.hold) {
          e.st = 2;
          e.exitA = e.x < VIEW_W / 2 ? -2.3 : -0.84;
          e.es = 40;
        }
      } else {
        e.es += 420 * dt;
        e.x += Math.cos(e.exitA) * e.es * dt;
        e.y += (Math.sin(e.exitA) * e.es + drift) * dt;
      }
      break;
    case 'behind': // pursuer: enters from below the player (warning arrow shown first)
      if (e.wait > 0) {
        e.wait -= dt;
        e.y = VIEW_H + 60;
        e.t = 0;
      } else {
        e.y += (-e.vy + drift) * dt;
        e.x += (e.vx || 0) * dt;
      }
      break;
    case 'flank': // enters from a side edge, curls forward across the screen
      e.x += e.vxF * dt;
      e.vxF += e.side * e.turn * dt; // lateral speed bleeds off, so the path bends forward
      e.y += (e.vyF + drift) * dt;
      e.vyF -= e.climb * dt;
      break;
    case 'flee': // priority target running for the destination
      e.y += (g.throttle - e.def.tspeed) * DRIFT * dt;
      e.x = e.x0 + Math.sin(e.t * 0.5 + e.phase) * e.amp;
      if (g.bg.canyon) {
        const [l, r] = g.bg.wallsAt(clamp(e.y, 0, VIEW_H));
        e.x = clamp(e.x, l + 90, r - 90);
      }
      e.y = clamp(e.y, -760, VIEW_H + 360);
      break;
    case 'heli':
      if (e.st === 0) {
        const d = e.stopY - e.y;
        e.y += (Math.max(40, d * 1.8) + drift) * dt;
        if (d < 3 || e.t > 5) { e.st = 1; e.hold0 = e.t; e.x0 = e.x; }
      } else if (e.st === 1) {
        e.x = e.x0 + Math.sin((e.t - e.hold0) * 0.9) * 90;
        e.y += drift * dt;
        if (e.t - e.hold0 > 7) e.st = 2;
      } else {
        e.y += (90 + drift) * dt;
      }
      break;
    case 'ground':
      e.y += (g.bg.speed + (e.vy || 0)) * dt;
      e.x += (e.vx || 0) * dt;
      if (e.anchor && g.bg.canyon) {
        // gun emplacement riding the canyon rim
        const [l, r] = g.bg.wallsAt(clamp(e.y, -50, VIEW_H + 50));
        e.x = e.anchor === 'L' ? l - e.off : r + e.off;
      }
      break;
    case 'boat':
      e.y += (g.bg.speed - e.speed) * dt;
      e.x += Math.sin(e.t * 0.5 + e.x0) * 10 * dt;
      break;
  }
  if (!e.fixedHeading && dt > 0) {
    const dx = e.x - px, dy = e.y - py - drift * dt; // heading follows own motion, not the drift
    if (dx * dx + dy * dy > 3600 * dt * dt) e.heading = lerpAngle(e.heading, Math.atan2(dy, dx), Math.min(1, dt * 7));
  }
}

// ---------------------------------------------------------------- bosses
// Each boss: core hit zones (zones: [dx, dy, r]) + destructible parts with their own guns.
// While any part survives, the core only takes 30% damage.
function enterTo(b, dt, speed, y) {
  if (b.st !== 'enter') return false;
  b.y += speed * dt;
  if (b.y >= y) { b.y = y; b.st = 'fight'; }
  return true;
}

export const BOSSES = {
  kirov: {
    name: 'KIROV-CLASS BATTLECRUISER',
    unit: 'kirov',
    ground: true,
    coreHp: 330,
    score: 60000,
    zones: [[0, 10, 42], [0, -150, 30], [0, -80, 36], [0, 80, 38], [0, 160, 32]],
    parts: [
      { id: 'bow', dx: 0, dy: -165, r: 20, hp: 60, sprite: 'turretBig', fire: { pattern: 'spread3', rate: 1.4, speed: 215 } },
      { id: 'vls', dx: 0, dy: -110, r: 22, hp: 65, sprite: 'vls', noAim: true, fire: { pattern: 'missile', rate: 3.0, speed: 170 } },
      { id: 'ciwsL', dx: -33, dy: -42, r: 14, hp: 38, sprite: 'ciws', fire: { pattern: 'burst', rate: 2.0, speed: 290, n: 5 } },
      { id: 'ciwsR', dx: 33, dy: -42, r: 14, hp: 38, sprite: 'ciws', fire: { pattern: 'burst', rate: 2.1, speed: 290, n: 5 } },
      { id: 'aft', dx: 0, dy: 145, r: 20, hp: 60, sprite: 'turretBig', fire: { pattern: 'ring', rate: 2.2, speed: 175, n: 14 } },
    ],
    move(b, dt) {
      if (enterTo(b, dt, 80, 300)) return;
      b.x = VIEW_W / 2 + Math.sin(b.ft * 0.3) * VIEW_W * 0.14;
    },
    attack(b, dt, g, armored) {
      b.atkT -= dt * g.diff;
      if (b.atkT > 0) return;
      const cx = b.x, cy = b.y + 10;
      if (armored) {
        g.enemyFire(b, { pattern: 'fan5', speed: 195 }, cx, cy);
        b.atkT = 3;
      } else {
        g.enemyFire(b, { pattern: 'spiral', speed: 175, n: 3, step: 0.29 }, cx, cy);
        b.atkT = 0.12;
        b.ringT = (b.ringT || 0) + 0.12;
        if (b.ringT > 2.2) { b.ringT = 0; g.enemyFire(b, { pattern: 'ring', speed: 160, n: 18 }, cx, cy); }
      }
    },
  },

  tu160: {
    name: 'TU-160 STRATEGIC BOMBER',
    shape: 'tu160',
    len: 380,
    air: true,
    coreHp: 440,
    score: 80000,
    zones: [[0, 23, 46], [0, -115, 25], [0, 126, 25], [-86, -12, 30], [86, -12, 30], [-144, -46, 21], [144, -46, 21]],
    parts: [
      { id: 'engL', dx: -32, dy: -69, r: 25, hp: 95, fire: { pattern: 'spread3', rate: 1.8, speed: 220 } },
      { id: 'engR', dx: 32, dy: -69, r: 25, hp: 95, fire: { pattern: 'spread3', rate: 1.9, speed: 220 } },
      { id: 'podL', dx: -147, dy: -41, r: 19, hp: 60, sprite: 'pod', noAim: true, fire: { pattern: 'burst', rate: 2.2, speed: 270, n: 4 } },
      { id: 'podR', dx: 147, dy: -41, r: 19, hp: 60, sprite: 'pod', noAim: true, fire: { pattern: 'burst', rate: 2.3, speed: 270, n: 4 } },
      { id: 'tail', dx: 0, dy: -182, r: 18, hp: 50, sprite: 'ciws', fire: { pattern: 'ring', rate: 2.4, speed: 170, n: 12 } },
    ],
    move(b, dt) {
      if (enterTo(b, dt, 100, 240)) return;
      b.x = VIEW_W / 2 + Math.sin(b.ft * 0.4) * VIEW_W * 0.25;
      b.y = 240 + Math.sin(b.ft * 0.9) * 40;
    },
    attack(b, dt, g, armored) {
      b.atkT -= dt * g.diff;
      b.escortT = (b.escortT ?? 9) - dt;
      if (armored && b.escortT <= 0) {
        b.escortT = 14;
        g.spawnEnemy({ type: 'mig29', xf: 0.15, beh: 'dive', stopY: 420, hold: 3 });
        g.spawnEnemy({ type: 'mig29', xf: 0.85, beh: 'dive', stopY: 420, hold: 3 });
      }
      if (b.atkT > 0) return;
      if (armored) {
        g.enemyFire(b, { pattern: 'missile', speed: 160 }, b.x - 24, b.y + 58);
        g.enemyFire(b, { pattern: 'missile', speed: 160 }, b.x + 24, b.y + 58);
        b.atkT = 4.5;
      } else {
        b.cycle = (b.cycle || 0) + 1;
        if (b.cycle % 3 === 0) {
          g.enemyFire(b, { pattern: 'ring', speed: 160, n: 22 }, b.x, b.y + 23);
          b.atkT = 1.1;
        } else {
          g.enemyFire(b, { pattern: 'fan5', speed: 215 }, b.x, b.y + 69);
          g.enemyFire(b, { pattern: 'missile', speed: 170 }, b.x, b.y + 46);
          b.atkT = 0.9;
        }
      }
    },
  },

  su57ace: {
    name: 'SU-57 "FELON" SQUADRON ACE',
    shape: 'su57',
    len: 140,
    air: true,
    coreHp: 820,
    score: 100000,
    zones: [[0, 0, 38], [-41, 11, 22], [41, 11, 22]],
    parts: [],
    move(b, dt) {
      if (enterTo(b, dt, 120, 220)) return;
      const hpFrac = b.hp / b.maxHp;
      if (!b.wp || Math.hypot(b.wp.x - b.x, b.wp.y - b.y) < 8) b.wp = { x: rand(VIEW_W * 0.25, VIEW_W * 0.75), y: rand(170, 440) }; // stays within reach
      const sp = 240 + (1 - hpFrac) * 180;
      const dx = b.wp.x - b.x, dy = b.wp.y - b.y, d = Math.hypot(dx, dy) || 1;
      const step = Math.min(d, sp * dt);
      b.x += (dx / d) * step;
      b.y += (dy / d) * step;
      b.bank = clamp(((dx / d) * step) / dt / 360, -1, 1);
    },
    attack(b, dt, g) {
      const hpFrac = b.hp / b.maxHp;
      const rage = 1 + (1 - hpFrac) * 0.6;
      if (hpFrac < 0.66 && !b.w1) {
        b.w1 = true;
        g.spawnEnemy({ type: 'su27', xf: 0.15, beh: 'dive', stopY: 360, hold: 4 });
        g.spawnEnemy({ type: 'su27', xf: 0.85, beh: 'dive', stopY: 360, hold: 4 });
      }
      if (hpFrac < 0.33 && !b.w2) {
        b.w2 = true;
        g.spawnEnemy({ type: 'su27', xf: 0.1, beh: 'dive', stopY: 380, hold: 4 });
        g.spawnEnemy({ type: 'su27', xf: 0.9, beh: 'dive', stopY: 380, hold: 4 });
        g.spawnEnemy({ type: 'mig29', side: -1, beh: 'flank', yf: 0.55 });
        g.spawnEnemy({ type: 'mig29', side: 1, beh: 'flank', yf: 0.55 });
      }
      b.modeT = (b.modeT ?? 3) - dt;
      if (b.modeT <= 0) {
        b.mode = ((b.mode ?? -1) + 1) % 4;
        b.modeT = [3, 2.6, 2.4, 2.2][b.mode];
        b.atkT = 0.3;
      }
      b.atkT -= dt * g.diff * rage;
      if (b.atkT > 0) return;
      const ox = b.x, oy = b.y + 34;
      switch (b.mode ?? 0) {
        case 0: g.enemyFire(b, { pattern: 'fan5', speed: 225 }, ox, oy); b.atkT = 0.55; break;
        case 1: g.enemyFire(b, { pattern: 'spiral', speed: 180, n: 3, step: 0.27 }, b.x, b.y); b.atkT = 0.08; break;
        case 2:
          g.enemyFire(b, { pattern: 'missile', speed: 180 }, b.x - 34, b.y + 11);
          g.enemyFire(b, { pattern: 'missile', speed: 180 }, b.x + 34, b.y + 11);
          b.atkT = 0.9;
          break;
        case 3: g.enemyFire(b, { pattern: 'ring', speed: 170, n: 24 }, b.x, b.y); b.atkT = 0.65; break;
      }
    },
  },

  fortress: {
    name: 'COASTAL MISSILE FORTRESS',
    unit: 'fortress',
    ground: true,
    coreHp: 520,
    score: 120000,
    zones: [[0, 0, 70], [-110, 40, 40], [110, 40, 40], [0, -100, 40]],
    parts: [
      { id: 'samL', dx: -150, dy: -90, r: 22, hp: 70, sprite: 'samTurret', fire: { pattern: 'missile', rate: 2.8, speed: 175 } },
      { id: 'samR', dx: 150, dy: -90, r: 22, hp: 70, sprite: 'samTurret', fire: { pattern: 'missile', rate: 3.0, speed: 175 } },
      { id: 'gunL', dx: -90, dy: 90, r: 22, hp: 80, sprite: 'turretBig', fire: { pattern: 'spread3', rate: 1.5, speed: 225 } },
      { id: 'gunR', dx: 90, dy: 90, r: 22, hp: 80, sprite: 'turretBig', fire: { pattern: 'spread3', rate: 1.6, speed: 225 } },
      { id: 'aaaL', dx: -190, dy: 40, r: 18, hp: 50, sprite: 'aaaTurret', fire: { pattern: 'burst', rate: 2.0, speed: 300, n: 5 } },
      { id: 'aaaR', dx: 190, dy: 40, r: 18, hp: 50, sprite: 'aaaTurret', fire: { pattern: 'burst', rate: 2.1, speed: 300, n: 5 } },
    ],
    move(b, dt) {
      enterTo(b, dt, 90, 320);
    },
    attack(b, dt, g, armored) {
      b.atkT -= dt * g.diff;
      b.escortT = (b.escortT ?? 6) - dt;
      if (b.escortT <= 0) {
        b.escortT = armored ? 12 : 8;
        g.spawnEnemy({ type: 'hind', xf: 0.25, beh: 'heli', stopY: 380 });
        g.spawnEnemy({ type: 'hind', xf: 0.75, beh: 'heli', stopY: 380 });
      }
      if (b.atkT > 0) return;
      if (armored) {
        g.enemyFire(b, { pattern: 'ring', speed: 165, n: 16 }, b.x, b.y);
        b.atkT = 2.6;
      } else {
        g.enemyFire(b, { pattern: 'spiral', speed: 185, n: 4, step: 0.23 }, b.x, b.y);
        b.atkT = 0.1;
        b.mT = (b.mT || 0) + 0.1;
        if (b.mT > 1.6) {
          b.mT = 0;
          g.enemyFire(b, { pattern: 'missile', speed: 190 }, b.x - 60, b.y - 20);
          g.enemyFire(b, { pattern: 'missile', speed: 190 }, b.x + 60, b.y - 20);
        }
      }
    },
  },
};
