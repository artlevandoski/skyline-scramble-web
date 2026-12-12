// Dev-only: export everything the web build generates at runtime as files a game engine can
// import (PNG art, WAV sound effects, JSON data). The game never loads this module.
// Usage: start the server with `node serve.mjs 8083 --export`, open channel1940.html, then in the
// browser console:   const m = await import('/src/dev/export-assets.js'); await m.exportAll();
// Files land in ./export/.
import { planeSprite, tracer, enemyBullet, bombSprite, londonSprite } from '../channel/art.js';
import { cloudSprite, glowSprite, makeCanvas } from '../engine/sprites.js';
import { pilotPortrait } from '../channel/pilot-portrait.js';
import { renderTitleBackdrop } from '../channel/title-backdrop.js';
import { ChannelAudio } from '../channel/audio.js';
import * as T from '../channel/tuning.js';
import { TIMELINE } from './classic-mission.js';
import { MUSIC } from '../channel/tuning.js';

const log = [];

async function put(path, body) {
  const r = await fetch('/__export/' + path, { method: 'POST', body });
  if (!r.ok) throw new Error(`export failed for ${path}: ${r.status}`);
  log.push(path);
}
const toBlob = (cv) => new Promise((res) => cv.toBlob(res, 'image/png'));
const png = async (path, cv) => put(path, await toBlob(cv));

// ---------------------------------------------------------------- art
const LENGTHS = { spitfire: 88, bf109: 76, he111: 140, ju87: 92 }; // in-game lengths (px)

async function exportArt() {
  // Aircraft are cached at 2x: import with Pixels Per Unit = 2 to keep in-game size.
  for (const [type, len] of Object.entries(LENGTHS)) {
    await png(`art/aircraft/${type}.png`, planeSprite(type, len).canvas);
    await png(`art/aircraft/${type}_white.png`, planeSprite(type, len, '#ffffff').canvas);
  }
  // Bullets and bombs (1x)
  await png('art/fx/tracer.png', tracer().canvas);
  await png('art/fx/enemy_bullet.png', enemyBullet(6).canvas);
  await png('art/fx/bomb.png', bombSprite().canvas);
  // Soft glows used for fire, smoke and flashes (white, tinted in-engine)
  await png('art/fx/glow.png', glowSprite('255,255,255', 64));
  await png('art/fx/glow_soft.png', glowSprite('255,255,255', 64, true));
  // Clouds and their shadows
  const { seaTile, landTile, cloudShadow } = await import('../channel/world.js');
  for (let v = 0; v < 6; v++) {
    await png(`art/world/cloud_${v}.png`, cloudSprite(v).canvas);
    await png(`art/world/cloud_shadow_${v}.png`, cloudShadow(v).canvas);
  }
  // Ground tiles (512px, repeat seamlessly in both directions)
  await png('art/world/sea_tile.png', seaTile().canvas);
  await png('art/world/land_tile.png', landTile().canvas);
  // London skyline band (1440 x 240, sits at the bottom of the field)
  await png('art/world/london_band.png', londonSprite(T.VIEW.w).canvas);
  // Title backdrop (one still frame) and the pilot portrait (2x)
  const tb = makeCanvas(T.VIEW.w, T.VIEW.h);
  renderTitleBackdrop({ time: 3.0 }, tb.getContext('2d'));
  await png('art/ui/title_backdrop.png', tb);
  const img = pilotPortrait();
  if (!img.complete) await new Promise((r) => (img.onload = r));
  const pp = makeCanvas(img.naturalWidth * 2, img.naturalHeight * 2);
  pp.getContext('2d').drawImage(img, 0, 0, pp.width, pp.height);
  await png('art/ui/pilot_portrait.png', pp);
  // Logo (already a file in the web build)
  await put('art/ui/skyline-scramble-logo.png', await (await fetch('/assets/images/skyline-scramble-logo.png')).blob());
}

// ---------------------------------------------------------------- audio
// Each synthesized effect is rendered offline through the same ChannelAudio code the game uses.
const SFX = {
  gun: 0.15, eshot: 0.15, hit: 0.12, explodeSmall: 0.7, explodeBig: 1.6, playerDie: 1.5,
  stuka: 1.9, diveWarn: 1.05, bombFall: 1.0, londonHit: 1.3, raid: 2.0, special: 1.7,
  ready: 0.2, start: 0.55, select: 0.1, confirm: 0.2, oneUp: 0.65, clear: 1.7, gameover: 1.6,
};

function wav(buffer) {
  const ch = buffer.getChannelData(0), n = ch.length, sr = buffer.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, ch[i])) * 0x7fff, true);
  return new Blob([out], { type: 'audio/wav' });
}

// An OfflineAudioContext that reports itself as running, so ChannelAudio.play() will schedule into it.
function offline(seconds, sr = 44100) {
  const off = new OfflineAudioContext(1, Math.ceil(seconds * sr), sr);
  const proxy = new Proxy(off, {
    get(t, p) {
      if (p === 'state') return 'running';
      const v = t[p];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  return { off, proxy };
}

function rig(ctx) {
  const a = new ChannelAudio({ sfxVolume: 0.75, musicVolume: 0.5 });
  a.ctx = ctx;
  a.master = ctx.createGain();
  a.master.connect(ctx.destination);
  a.sfxGain = ctx.createGain();
  a.sfxGain.gain.value = 0.9;
  a.sfxGain.connect(a.master);
  a.musicGain = ctx.createGain();
  a.musicGain.connect(a.master);
  const len = ctx.sampleRate;
  const nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  a.noiseBuf = nb;
  a.activated = true;
  return a;
}

async function exportAudio() {
  for (const [name, dur] of Object.entries(SFX)) {
    const { off, proxy } = offline(dur);
    rig(proxy).play(name);
    await put(`audio/sfx/${name}.wav`, wav(await off.startRendering()));
  }
  // Engine drone: render 5 s and keep 1..5 s. Every oscillator completes whole cycles in 4 s,
  // so the clip loops seamlessly.
  const { off, proxy } = offline(5);
  rig(proxy).startEngine();
  const full = await off.startRendering();
  const sr = full.sampleRate, from = sr, n = sr * 4;
  const loop = new AudioBuffer({ length: n, sampleRate: sr, numberOfChannels: 1 });
  loop.getChannelData(0).set(full.getChannelData(0).subarray(from, from + n));
  await put('audio/sfx/engine_loop.wav', wav(loop));
  // Music (already a file)
  await put('audio/music/defend-the-square.mp3', await (await fetch('/' + MUSIC.file)).blob());
}

// ---------------------------------------------------------------- data
async function exportData() {
  const tuning = {};
  for (const [k, v] of Object.entries(T)) tuning[k] = v;
  await put('data/tuning.json', new Blob([JSON.stringify(tuning, null, 2)], { type: 'application/json' }));

  // Flatten the scripted timeline into plain timed events by running it against a recorder.
  const events = [];
  let now = 0;
  const rec = {
    world: {
      set franceCoastAt(_) { events.push({ t: now, kind: 'franceCoast' }); },
      get dist() { return 0; },
    },
    spawn(type, o = {}) {
      const e = { t: +(now + (o.delay || 0)).toFixed(3), kind: 'spawn', type };
      for (const key of ['x', 'y', 'yOff', 'pattern', 'side']) if (o[key] !== undefined) e[key] = o[key];
      if (e.x === 'player') { delete e.x; e.aimAtPlayer = true; }
      if (type === 'ju87' && o.x === undefined) e.aimAtPlayer = true;
      events.push(e);
    },
    banner(title, sub, sound) { events.push({ t: now, kind: 'banner', title, sub, sound: sound || null }); },
  };
  for (const entry of TIMELINE) {
    now = entry.t;
    entry.do(rec);
  }
  events.sort((a, b) => a.t - b.t);
  const missionEnd = TIMELINE[TIMELINE.length - 1].t + 1;
  const callouts = [
    { id: 'channel', title: 'THE CHANNEL', line: 'Intercept the raid over open water!', trigger: 'dist', value: 1400 },
    { id: 'coast', title: 'THE FRENCH COAST', line: 'Calais ahead. Catch the last of the raid!', trigger: 'franceEdge', value: 40 },
    { id: 'france', title: 'OVER FRANCE', line: 'None of them get through!', trigger: 'franceEdge', value: T.VIEW.h + 60 },
    { id: 'won', title: null, line: 'Job well done!', trigger: 'missionComplete', value: 0 },
  ];
  const mission = { id: 'channel-1940', name: 'The Channel, 1940', missionEnd, events, callouts };
  await put('data/mission_channel_1940.json', new Blob([JSON.stringify(mission, null, 2)], { type: 'application/json' }));
}

export async function exportAll() {
  log.length = 0;
  await exportArt();
  await exportAudio();
  await exportData();
  return log.slice();
}
