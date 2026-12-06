// Shared constants for the engine layer (src/engine) and the game (src/channel).
export const VIEW_W = 1920; // default logical view; the game passes its own 1440x1080 field to Display
export const VIEW_H = 1080;
export const STORAGE_PREFIX = 'jetaces:'; // kept as-is so players' saved scores and options survive

export const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const MONO = 'Consolas, "SF Mono", Menlo, "Roboto Mono", monospace';

export const DEFAULT_SETTINGS = {
  sfxVolume: 0.7,
  musicVolume: 0.5,
};
