// Global constants. The game renders into a fixed logical 1920x1080 landscape resolution and
// is letterboxed to fit any screen, so gameplay is identical on every device.
export const GAME_TITLE = 'JET ACES';
export const GAME_SUBTITLE = 'VERTICAL STRIKE';
export const VIEW_W = 1920;
export const VIEW_H = 1080;

// Pursuit model. Throttle is a speed factor relative to cruise (1.0).
export const THROTTLE = { boost: 1.75, cruise: 1, brake: 0.5 };
export const BASE_SCROLL = 150; // ground scroll in px/s at cruise (scales with throttle)
export const DRIFT = 260; // px/s of relative air motion per unit of throttle above/below cruise
export const MOUSE_SPEED_MUL = 1.6; // mouse-follow speed cap = jet speed x this
export const FUEL_DRAIN = 1 / 6; // afterburner lasts ~6 s from full
export const FUEL_REGEN = 1 / 8; // ~8 s to refill
export const STORAGE_PREFIX = 'jetaces:';

export const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const MONO = 'Consolas, "SF Mono", Menlo, "Roboto Mono", monospace';

export const DEFAULT_SETTINGS = {
  autoFire: true,
  sfxVolume: 0.7,
  musicVolume: 0.5,
  touchSensitivity: 1.3,
  showHitbox: true,
  screenShake: true,
};

// Score thresholds that award an extra life; after the list, one every EXTEND_EVERY.
export const EXTENDS = [100000, 250000, 500000];
export const EXTEND_EVERY = 300000;
