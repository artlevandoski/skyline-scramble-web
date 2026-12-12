// ============================================================================
//  THE CHANNEL, 1940 — tuning knobs
//  Everything you are likely to tweak while judging speed and feel lives here.
//  Speeds are logical pixels per second on a 1440 x 1080 field.
// ============================================================================

export const VIEW = { w: 1440, h: 1080 };

// The band at the bottom of the screen that shows London. Bombers that cross
// the top of this band have "got through".
export const LONDON_LINE = 958;

export const PLAYER = {
  speed: 560, // normal steering speed
  accel: 9, // how quickly the plane reaches full speed (higher = snappier)
  fireInterval: 0.07, // seconds between gun bursts while fire is held
  bulletSpeed: 1500,
  bulletDamage: 1,
  hitRadius: 10, // the small, forgiving hitbox at the centre of the plane
  invulnAfterRespawn: 2.5,
  lives: 3,
};

export const SPECIAL = {
  // "Scramble": a flight of friendly Spitfires sweeps up the screen.
  start: 3, // uses at the start of the game
  max: 5, // most you can hold at once, however they were earned
  awardEvery: 25000, // +1 use every N points (and +1 for a wave where nothing gets through)
  sweepTime: 1.4, // seconds for the flight to cross the screen
  damage: 40, // damage dealt to each enemy touched by the sweep
};

export const EXTRA_LIVES = {
  max: 5, // most aircraft you can hold at once
  at: [25000, 75000, 150000, 250000], // scores that earn an extra aircraft...
  thenEvery: 150000, // ...and then one more every N points after the last of those
};

export const SCROLL = {
  sea: 260, // base sea scroll speed
  lowCloud: 380,
  highCloud: 620,
  // 1 = clouds stream down the screen with the ground; -1 = clouds drift up the screen
  cloudDir: 1,
};

export const DESTINATION = {
  health: 100,
  bomberDamage: 10, // He 111 that crosses the London line
  stukaDamage: 6, // Ju 87 that completes its dive past the line
  bombFallTime: 0.9, // seconds from crossing the line to the bombs hitting London
  fighterDamage: 0, // Bf 109s are escorts: they do not bomb London
};

// Global multipliers — the quickest way to make every wave easier or harder (see also WAVES).
export const DIFFICULTY = {
  enemySpeed: 1.0, // scales every enemy's flight speed
  spawnRate: 1.0, // > 1 = aircraft arrive sooner within each wave
  enemyFire: 0.85, // > 1 = enemies shoot more often (eased when boost was removed)
  enemyBulletSpeed: 1.0,
};

// Endless waves. Each wave has more aircraft than the last, and they fly faster, take more hits and
// shoot more often. The ramps below are multipliers: 1 on wave 1, then +perWave each wave up to max.
export const WAVES = {
  lead: 3, // seconds of warning (WAVE n title) before the first aircraft arrive
  breather: 3.5, // seconds between clearing a wave and the next one starting
  duration: { start: 18, perWave: 2, max: 36 }, // seconds over which a wave's aircraft arrive
  bombers: { start: 5, perWave: 2.6 }, // aircraft on the first wave, and extra per wave after it
  fighters: { start: 4, perWave: 2.4 },
  stukas: { from: 3, start: 2, perWave: 1.4 }, // from = first wave they appear on
  headonFrom: 4, // first wave with head-on Bf 109 passes
  raidEvery: 5, // every Nth wave is a main raid...
  raidSize: 1.35, // ...with this many times the aircraft
  speed: { perWave: 0.05, max: 1.6 },
  fire: { perWave: 0.14, max: 3 },
  bulletSpeed: { perWave: 0.04, max: 1.6 },
  hp: { perWave: 0.08 }, // no max: bombers keep getting tougher, so no run lasts for ever
  // rewards for clearing a wave
  clearBonus: 500, // points x wave number
  cleanBonus: 500, // extra points x wave number if nothing got through
  repair: 5, // London health restored
  cleanRepair: 5, // extra London health if nothing got through
  // ...plus a Scramble if nothing got through, and an extra aircraft for beating a main raid
};

// length = on-screen length in px (roughly true scale against the 88 px Spitfire); radius = hitbox
export const ENEMIES = {
  bf109: { hp: 3, speed: 430, score: 150, radius: 30, fireEvery: 1.9, length: 76 },
  he111: { hp: 14, speed: 120, score: 500, radius: 56, fireEvery: 2.4, length: 140 },
  ju87: { hp: 6, speed: 150, diveSpeed: 720, score: 300, radius: 36, length: 92, warnTime: 1.1 },
};

export const ENEMY_BULLET_SPEED = 330;

export const MUSIC = {
  file: 'assets/audio/defend-the-square.mp3', // loops; restarts at each mission start
  volume: 0.28, // music level relative to sound effects (0..1); sits under the engine drone and guns
  pausedLevel: 0.3, // fraction of that volume while paused
};

export const ATTRACT = {
  idle: 20, // seconds of no input on the title screen before the demo starts
  length: 40, // seconds of demo before returning to the title
  wave: 4, // the demo shows this wave
};

// End-of-mission bonuses of the old two-minute mission. Not used by the endless web game; kept
// because they are exported to the Unity project.
export const SCORE = {
  londonBonusPerPoint: 200, // mission-complete bonus per remaining London health point
  lifeBonus: 5000,
};
