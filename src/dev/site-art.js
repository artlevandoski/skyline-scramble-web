// Dev-only: renders the icons, share image and website pictures from the game's own art.
// Usage: start the server with `node serve.mjs 8083 --export`, open channel1940.html, then in the
// browser console:   await (await import('/src/dev/site-art.js')).renderSiteArt();
// Files land in ./export/site/. The README says where each one goes.
import { planeSprite, blit } from '../channel/art.js';
import { renderTitleBackdrop } from '../channel/title-backdrop.js';
import { makeCanvas } from '../engine/sprites.js';

const VW = 1440, VH = 1080; // the game's field

const toBlob = (cv, type, q) => new Promise((res) => cv.toBlob(res, type, q));
async function put(name, cv, type = 'image/jpeg', q = 0.88) {
  const r = await fetch('/__export/site/' + name, { method: 'POST', body: await toBlob(cv, type, q) });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return name;
}

const loadImage = (src) => new Promise((res, rej) => {
  const im = new Image();
  im.onload = () => res(im);
  im.onerror = rej;
  im.src = src;
});

// The title scene cropped to w x h, keeping the skyline along the bottom.
function titleScene(w, h) {
  const full = makeCanvas(VW, VH);
  renderTitleBackdrop({ time: 14 }, full.getContext('2d'));
  const cv = makeCanvas(w, h), k = w / VW, srcH = h / k;
  cv.getContext('2d').drawImage(full, 0, VH - srcH, VW, srcH, 0, 0, w, h);
  return cv;
}

// Title scene + logo, for the share image and the arcade card.
async function poster(w, h, logoW, logoY) {
  const cv = titleScene(w, h), c = cv.getContext('2d');
  const logo = await loadImage('/assets/images/skyline-scramble-logo.png');
  c.imageSmoothingQuality = 'high';
  c.drawImage(logo, (w - logoW) / 2, logoY, logoW, (logoW * logo.naturalHeight) / logo.naturalWidth);
  return cv;
}

// A Spitfire over the sea, matching the game's colours.
function icon(size) {
  const cv = makeCanvas(size, size), c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#2f5f7d');
  g.addColorStop(1, '#14304a');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  const len = Math.round(size * 0.74);
  blit(c, planeSprite('spitfire', len, '#06141c'), size * 0.55, size * 0.58, -0.5, 1, 1, 0.4);
  blit(c, planeSprite('spitfire', len), size * 0.5, size * 0.5, -0.5, 1, 1);
  return cv;
}

// An aircraft on its own, transparent, nose up.
function plane(type, len) {
  const s = planeSprite(type, len);
  return s.canvas;
}

// The live game at a chosen moment of a given wave, flown by its autopilot.
function gameplay(game, wave, seconds) {
  game.startAttract();
  game.wave = wave - 1;
  for (let i = 0; i < seconds * 60; i++) {
    game.lives = 3;
    game.london = Math.max(game.london, 80);
    if (game.player.alive) game.player.invuln = 0.001; // can't be hit, and doesn't blink
    game.step(1 / 60);
  }
  const cv = makeCanvas(VW, VH);
  const held = game.state;
  game.state = 'play'; // draw it as a normal run, without the demo overlay
  game.fx.flash = 0;
  game.render(cv.getContext('2d'));
  game.state = held;
  return cv;
}

export async function renderSiteArt(game = window.__channel) {
  const done = [];
  done.push(await put('og-image.jpg', await poster(1200, 630, 820, 40)));
  done.push(await put('arcade-card.jpg', await poster(800, 450, 560, 24)));
  done.push(await put('hero.jpg', titleScene(1920, 1080)));
  for (const [name, size] of [['icon-512.png', 512], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) {
    done.push(await put(name, icon(size), 'image/png'));
  }
  for (const [type, len] of [['spitfire', 150], ['he111', 170], ['bf109', 130], ['ju87', 140]]) {
    done.push(await put(`${type}.webp`, plane(type, len), 'image/webp', 0.92));
  }
  for (const [name, wave, seconds] of [['shot-1', 5, 12], ['shot-2', 6, 15], ['shot-3', 8, 17], ['shot-4', 7, 13]]) {
    done.push(await put(`${name}.jpg`, gameplay(game, wave, seconds)));
  }
  game.toTitle();
  return done;
}
