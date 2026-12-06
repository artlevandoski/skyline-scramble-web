// Entry point: wires the platform, display, input and audio layers to the game loop.
import { Display } from './engine/display.js';
import { Input } from './engine/input.js';
import { AudioEngine } from './engine/audio.js';
import { platform } from './platform/platform.js';
import { DEFAULT_SETTINGS } from './config.js';
import { Game } from './game/game.js';

const canvas = document.getElementById('game');
const display = new Display(canvas);
const settings = { ...DEFAULT_SETTINGS, ...platform.storage.get('settings', {}) };
const audio = new AudioEngine(settings);
const input = new Input(canvas, display);
if (platform.isTouchDevice()) input.scheme = 'touch';
const game = new Game({ display, input, audio, platform, settings });

// Browsers only allow audio after a user gesture.
const unlock = () => audio.unlock();
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlock, { passive: true });

platform.onBackground(() => {
  game.autoPause();
  audio.suspend();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) audio.resume();
});

let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;
  input.update();
  game.update(dt);
  display.begin();
  game.render(display.ctx);
  display.end();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__jetAces = game; // handy for debugging in the console
