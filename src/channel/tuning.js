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
  max: 5,
  awardEvery: 25000, // +1 use every N points
  sweepTime: 1.4, // seconds for the flight to cross the screen
  damage: 40, // damage dealt to each enemy touched by the sweep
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

// Global multipliers — the quickest way to make the level easier or harder.
export const DIFFICULTY = {
  enemySpeed: 1.0, // scales every enemy's flight speed
  spawnRate: 1.0, // > 1 = waves arrive sooner (timeline runs faster)
  enemyFire: 0.85, // > 1 = enemies shoot more often (eased when boost was removed)
  enemyBulletSpeed: 1.0,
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
};

export const SCORE = {
  londonBonusPerPoint: 200, // mission-complete bonus per remaining London health point
  lifeBonus: 5000,
};
