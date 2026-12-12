// Entry point for The Channel, 1940: wires display, input and audio to the game loop.
import { Display } from '../engine/display.js';
import { platform } from '../platform/platform.js';
import { DEFAULT_SETTINGS } from '../config.js';
import { VIEW } from './tuning.js';
import { Input } from './input.js';
import { ChannelAudio } from './audio.js';
import { Game } from './game.js';
import { drawBezel } from './bezel.js';

const canvas = document.getElementById('game');
const display = new Display(canvas, VIEW.w, VIEW.h, '#0b1016');
const audio = new ChannelAudio({ ...DEFAULT_SETTINGS, sfxVolume: 0.75 });
const input = new Input(canvas, display);
const game = new Game({ input, audio, platform, display });
// arcade cabinet art in the letterbox area; bare on the menu / attract screens
display.onBackdrop = (ctx, d) => drawBezel(ctx, d, game.bezelMode());

// Browsers only allow audio after the player interacts. Set it up silently now (music decoded and
// ready), then switch it on with the first key, click, tap or controller button.
audio.prepare();
const unlock = () => audio.unlock();
for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlock, { passive: true });
input.onPadPress = unlock;

platform.onBackground(() => {
  game.autoPause();
  audio.suspend();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) audio.resume();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  input.update();
  game.update(dt);
  display.begin();
  game.render(display.ctx);
  display.end();
  game.renderSide(display.ctx); // HUD in the left cabinet panel, outside the play field
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for tweaking in the console; left out of the live site
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__channel = game;
