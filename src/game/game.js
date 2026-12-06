// Game state machine + world simulation + rendering.
import {
  VIEW_W, VIEW_H, GAME_TITLE, GAME_SUBTITLE, FONT, MONO, EXTENDS, EXTEND_EVERY,
  THROTTLE, BASE_SCROLL, DRIFT, MOUSE_SPEED_MUL, FUEL_DRAIN, FUEL_REGEN,
} from '../config.js';
import { TAU, clamp, rand, pick, chance, dist2, angleTo, angleDiff, approach, easeOut, easeIn, compact } from '../engine/util.js';
import { AIRCRAFT, SHAPES } from './aircraft-data.js';
import { aircraftSprite, drawSprite, unitSprite, bulletSprite, tracerSprite, missileSprite, pickupSprite, glowSprite } from './sprites.js';
import { Background } from './background.js';
import { FX } from './fx.js';
import { ENEMY_TYPES, BOSSES, updateMotion } from './enemies.js';
import { STAGES } from './stages.js';
import { Menu, drawText, wrapText, panel, hit } from './ui.js';

const PLAYER_Y = VIEW_H - 190;
const TOP_LIMIT = 150; // keep the jet below the HUD band
const SHOT_SPEED = 1100;
const SHADOW_X = 26, SHADOW_Y = 46;
const DROP_CYCLE = ['P', 'M', 'P', 'B', 'P', 'M'];
const pad8 = (n) => String(n).padStart(8, '0');
const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// step a numeric setting, wrapping around at the ends (so repeated clicks cycle)
function stepWrap(v, d, inc, min, max) {
  let n = Math.round((v + d * inc) / inc) * inc;
  if (n > max + 1e-9) n = min;
  if (n < min - 1e-9) n = max;
  return Math.round(n * 100) / 100;
}

export class Game {
  constructor({ display, input, audio, platform, settings }) {
    this.display = display;
    this.input = input;
    this.audio = audio;
    this.platform = platform;
    this.settings = settings;
    this.bg = new Background();
    this.fx = new FX();
    this.time = 0;
    this.hiscore = platform.storage.get('hiscore', 30000);
    this.selected = clamp(platform.storage.get('lastAircraft', 0) | 0, 0, AIRCRAFT.length - 1);
    this.enemies = [];
    this.pShots = [];
    this.eShots = [];
    this.pickups = [];
    this.pending = [];
    this.boss = null;
    this.inRun = false;
    this.throttle = 1;
    this.drift = 0;
    this.speedLines = Array.from({ length: 46 }, () => ({ x: rand(0, VIEW_W), y: rand(0, VIEW_H), len: rand(60, 200), s: rand(0.7, 1.3) }));
    this.buildMenus();
    this.setState('title');
    this.audio.playMusic('title');
  }

  // ================================================================ menus / states
  buildMenus() {
    const s = this.settings;
    const save = () => {
      this.platform.storage.set('settings', s);
      this.audio.applyVolumes();
    };
    const pct = (v) => `${Math.round(v * 100)}%`;
    this.titleMenu = new Menu(
      [
        { label: 'START MISSION', action: () => this.setState('select') },
        { label: 'OPTIONS', action: () => this.openOptions('title') },
        { label: () => `FULLSCREEN: ${this.platform.isFullscreen() ? 'ON' : 'OFF'}`, action: () => this.platform.toggleFullscreen() },
      ],
      { y: 640, spacing: 70, width: 460 },
    );
    this.optionsMenu = new Menu(
      [
        { label: () => `AUTO FIRE (KEYS / PAD): ${s.autoFire ? 'ON' : 'OFF'}`, adjust: () => { s.autoFire = !s.autoFire; save(); } },
        { label: () => `SFX VOLUME: ${pct(s.sfxVolume)}`, adjust: (d) => { s.sfxVolume = stepWrap(s.sfxVolume, d, 0.1, 0, 1); save(); this.audio.play('item'); } },
        { label: () => `MUSIC VOLUME: ${pct(s.musicVolume)}`, adjust: (d) => { s.musicVolume = stepWrap(s.musicVolume, d, 0.1, 0, 1); save(); } },
        { label: () => `TOUCH SENSITIVITY: ${s.touchSensitivity.toFixed(1)}x`, adjust: (d) => { s.touchSensitivity = stepWrap(s.touchSensitivity, d, 0.1, 0.6, 2.5); save(); } },
        { label: () => `HITBOX MARKER: ${s.showHitbox ? 'SHOW' : 'HIDE'}`, adjust: () => { s.showHitbox = !s.showHitbox; save(); } },
        { label: () => `SCREEN SHAKE: ${s.screenShake ? 'ON' : 'OFF'}`, adjust: () => { s.screenShake = !s.screenShake; save(); } },
        { label: 'BACK', action: () => this.closeOptions() },
      ],
      { y: 320, spacing: 70, width: 600 },
    );
    this.pauseMenu = new Menu(
      [
        { label: 'RESUME', action: () => this.resume() },
        { label: 'OPTIONS', action: () => this.openOptions('paused') },
        { label: 'QUIT TO TITLE', action: () => this.quitToTitle() },
      ],
      { y: 540, spacing: 70, width: 460 },
    );
  }

  setState(s) {
    this.state = s;
    this.stateT = 0;
    this.updateCursor();
  }

  updateCursor() {
    const hide = this.state === 'playing' && this.input.scheme === 'mouse';
    this.display.canvas.classList.toggle('hide-cursor', hide);
  }

  openOptions(from) {
    this.optionsFrom = from;
    this.optionsMenu.index = 0;
    this.setState('options');
  }

  closeOptions() {
    this.setState(this.optionsFrom || 'title');
  }

  pause() {
    if (this.state !== 'playing') return;
    this.pauseMenu.index = 0;
    this.setState('paused');
    this.audio.play('select');
  }

  autoPause() {
    if (this.state === 'playing') this.pause();
  }

  resume() {
    this.setState('playing');
  }

  quitToTitle() {
    this.saveHiscore();
    this.inRun = false;
    this.boss = null;
    this.enemies = [];
    this.pShots = [];
    this.eShots = [];
    this.pickups = [];
    this.fx.clear();
    this.throttle = 1;
    this.drift = 0;
    this.bg.setTheme('ocean');
    this.bg.speed = this.bg.targetSpeed = BASE_SCROLL;
    this.setState('title');
    this.audio.playMusic('title');
  }

  // ================================================================ update
  update(dt) {
    this.time += dt;
    this.stateT += dt;
    const inp = this.input;
    if (inp.e.mute) this.audio.toggleMute();
    if (inp.e.fullscreen) this.platform.toggleFullscreen();
    inp.buttons = this.touchButtons();
    switch (this.state) {
      case 'title':
        this.bg.update(dt);
        this.titleMenu.update(inp, this.audio);
        break;
      case 'options':
        if (!this.inRun || this.optionsFrom === 'title') this.bg.update(dt);
        this.optionsMenu.update(inp, this.audio);
        if (inp.e.back && this.state === 'options') this.closeOptions();
        break;
      case 'select':
        this.bg.update(dt);
        this.updateSelect();
        break;
      case 'playing':
        this.updatePlay(dt);
        break;
      case 'paused':
        this.pauseMenu.update(inp, this.audio);
        if (this.state === 'paused' && (inp.e.pause || inp.pressed.has('pause'))) this.resume();
        break;
      case 'gameover':
        this.fx.update(dt);
        this.updateGameOver(dt);
        break;
    }
    this.updateCursor();
  }

  touchButtons() {
    if (this.state !== 'playing') return [];
    const b = [{ id: 'pause', x: VIEW_W - 50, y: 150, r: 28, mouse: true }];
    if (this.input.scheme === 'touch') {
      b.push({ id: 'bomb', x: VIEW_W - 120, y: VIEW_H - 130, r: 74 });
      b.push({ id: 'boost', x: 120, y: VIEW_H - 300, r: 70 });
      b.push({ id: 'brake', x: 120, y: VIEW_H - 120, r: 70 });
    }
    return b;
  }

  // ---------------------------------------------------------------- select screen
  cardRect(i) {
    const w = 400, gap = 30, x0 = (VIEW_W - (w * 4 + gap * 3)) / 2;
    return { x: x0 + i * (w + gap), y: 160, w, h: 440 };
  }
  launchRect() {
    return { x: VIEW_W / 2 - 190, y: 880, w: 380, h: 76 };
  }
  backRect() {
    return { x: 30, y: 30, w: 150, h: 52 };
  }

  updateSelect() {
    const inp = this.input, e = inp.e;
    let i = this.selected;
    const prev = i;
    if (e.left) i = (i + AIRCRAFT.length - 1) % AIRCRAFT.length;
    if (e.right) i = (i + 1) % AIRCRAFT.length;
    if (inp.pointer.moved) for (let k = 0; k < AIRCRAFT.length; k++) if (hit(inp.pointer, this.cardRect(k))) i = k;
    for (const c of inp.clicks) {
      if (hit(c, this.backRect())) { this.audio.play('select'); this.setState('title'); return; }
      if (hit(c, this.launchRect())) { this.startRun(this.selected); return; }
      for (let k = 0; k < AIRCRAFT.length; k++) {
        if (hit(c, this.cardRect(k))) {
          if (c.touch && k !== this.selected) i = k; // first tap selects, second tap launches
          else { this.startRun(k); return; }
        }
      }
    }
    if (i !== prev) {
      this.selected = i;
      this.audio.play('select');
    }
    if (e.confirm) { this.startRun(this.selected); return; }
    if (e.back) this.setState('title');
  }

  // ================================================================ run / stage flow
  startRun(idx) {
    this.audio.play('confirm');
    this.selected = idx;
    this.platform.storage.set('lastAircraft', idx);
    this.ac = AIRCRAFT[idx];
    this.score = 0;
    this.lives = 2; // spare jets
    this.loop = 0;
    this.stageIndex = 0;
    this.continues = 0;
    this.extendIdx = 0;
    this.nextExtend = EXTENDS[0];
    this.dropIdx = 0;
    this.player = this.newPlayer();
    this.player.hitR = this.ac.hitR || 3.5; // smaller jets have a smaller hitbox
    this.inRun = true;
    this.startStage();
    this.setState('playing');
  }

  newPlayer() {
    return {
      x: VIEW_W / 2, y: PLAYER_Y, bank: 0, sweep: 0.3, boost: 0, alt: 1,
      power: 1, missile: 0, bombs: 3, invuln: 0, control: false, entry: null,
      fireT: 0, missileT: 0, mside: 1, alive: true, respawnT: 0, hitR: 3.5, flyOut: 0,
      fuel: 1, burnout: false,
    };
  }

  startStage() {
    const st = (this.stage = STAGES[this.stageIndex]);
    this.bg.setTheme(st.theme);
    this.bg.setCanyon(st.canyon ? { from: st.canyon.from * BASE_SCROLL, to: st.canyon.to * BASE_SCROLL, style: st.canyon.style } : null);
    this.bg.speed = this.bg.targetSpeed = BASE_SCROLL;
    this.enemies = [];
    this.pShots = [];
    this.eShots = [];
    this.pickups = [];
    this.pending = [];
    this.fx.clear();
    this.boss = null;
    this.bombT = 0;
    this.stageTime = 0;
    this.stageDist = 0;
    this.waveIdx = 0;
    this.phase = 'intro';
    this.phaseT = 0;
    this.stageFailed = false;
    this.throttle = 1;
    this.drift = 0;
    // the wide field holds more shooters at once, so loop 1 starts gentler and ramps per stage
    this.diff = 0.65 + this.stageIndex * 0.1 + this.loop * 0.35;
    this.bulletSpeedMul = 0.92 + this.stageIndex * 0.02 + this.loop * 0.15;
    this.hpMul = 1 + this.loop * 0.4;
    this.eta = st.eta * (1 - Math.min(0.25, this.loop * 0.08));
    this.etaMax = this.eta;
    this.targetsDown = 0;
    this.targetsTotal = 0;
    for (const [, fn] of st.waves) for (const s of fn()) if (ENEMY_TYPES[s.type].priority) this.targetsTotal++;
    this.clearInfo = null;
    this.banner = { kind: 'stage', t: 0, dur: 4, title: st.name + (this.loop ? `  ·  LOOP ${this.loop + 1}` : ''), sub: st.title, line: `Stop the ${st.targetLabel.toLowerCase()} before they reach the ${st.destination.toLowerCase()}` };
    const p = this.player;
    p.alive = true;
    p.invuln = 0;
    p.control = false;
    p.flyOut = 0;
    p.bank = 0;
    p.fuel = 1;
    p.burnout = false;
    if (st.carrier) {
      const car = this.bg.addCarrier(VIEW_W / 2, PLAYER_Y + 150);
      p.entry = { kind: 'carrier', t: 0, car, launched: false };
      p.x = car.x - 14;
      p.y = car.y - 150;
      p.alt = 0;
      this.bg.speed = this.bg.targetSpeed = BASE_SCROLL * 0.25;
    } else {
      p.entry = { kind: 'flyin', t: 0 };
      p.x = VIEW_W / 2;
      p.y = VIEW_H + 60;
      p.alt = 1;
    }
    this.audio.playMusic('stage');
  }

  nextStage() {
    this.stageIndex++;
    if (this.stageIndex >= STAGES.length) {
      this.stageIndex = 0;
      this.loop++;
    }
    this.saveHiscore();
    this.startStage();
  }

  // ================================================================ play update
  updatePlay(dt) {
    const inp = this.input;
    if (inp.e.pause || inp.pressed.has('pause')) {
      this.pause();
      return;
    }
    const it = inp.intent(this.settings);
    if (inp.e.bomb || inp.pressed.has('bomb')) this.useBomb();
    this.phaseT += dt;
    this.updateThrottle(dt, it);
    this.bg.update(dt);
    this.updatePhase(dt);
    this.updatePlayer(dt, it);
    this.updateEnemies(dt);
    if (this.boss) this.updateBoss(this.boss, dt);
    this.updateShots(dt);
    this.updatePickups(dt);
    this.collide();
    this.updateBomb(dt);
    this.updateSpeedLines(dt);
    this.fx.update(dt);
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
  }

  // Afterburner / air brake. Throttle drives ground scroll, enemy drift and stage distance.
  updateThrottle(dt, it) {
    const p = this.player;
    const canFly = p.alive && p.control && !p.entry && this.phase !== 'clear' && this.phase !== 'failed';
    let want = THROTTLE.cruise;
    if (canFly && it.boost && !p.burnout && p.fuel > 0) want = THROTTLE.boost;
    else if (canFly && it.brake) want = THROTTLE.brake;
    const boosting = want === THROTTLE.boost;
    if (boosting) {
      p.fuel = Math.max(0, p.fuel - FUEL_DRAIN * dt);
      if (p.fuel <= 0) {
        p.burnout = true;
        this.fx.text(p.x, p.y - 60, 'OVERHEAT', '#ff8a5a', 18);
      }
    } else {
      p.fuel = Math.min(1, p.fuel + FUEL_REGEN * dt * (want === THROTTLE.brake ? 1.4 : 1));
      if (p.burnout && p.fuel > 0.3) p.burnout = false;
    }
    if (boosting && this.lastWant !== want) this.audio.play('boost');
    if (want === THROTTLE.brake && this.lastWant !== want) this.audio.play('brake');
    this.lastWant = want;
    this.throttle = approach(this.throttle, want, dt * 2.4);
    this.drift = (this.throttle - 1) * DRIFT;
    if (!p.entry) this.bg.targetSpeed = BASE_SCROLL * this.throttle;
    if (this.phase !== 'clear' && this.phase !== 'failed') this.stageDist += this.throttle * dt;
  }

  priorityAlive() {
    let n = 0;
    for (const e of this.enemies) if (e.def.priority && !e.dead) n++;
    for (const pd of this.pending) if (ENEMY_TYPES[pd.spec.type].priority) n++;
    return n;
  }

  updatePhase(dt) {
    const st = this.stage;
    const p = this.player;
    this.stageTime += dt;
    if (this.phase !== 'clear' && this.phase !== 'failed' && this.phase !== 'intro') {
      this.eta -= dt;
      if (this.eta <= 0) {
        this.failMission();
        return;
      }
    }
    if (this.phase === 'intro' || this.phase === 'combat') {
      while (this.waveIdx < st.waves.length && st.waves[this.waveIdx][0] <= this.stageDist) {
        for (const s of st.waves[this.waveIdx][1]()) this.pending.push({ at: this.stageDist + (s.delay || 0), spec: s });
        this.waveIdx++;
      }
      if (this.phase === 'combat' && this.stageDist >= st.bossAt) {
        this.phase = 'warning';
        this.phaseT = 0;
        this.audio.stopMusic();
        this.audio.play('warning');
      }
    }
    if (this.phase !== 'clear' && this.phase !== 'failed') {
      for (const pd of this.pending) {
        if (pd.at <= this.stageDist) {
          this.spawnEnemy(pd.spec);
          pd.done = true;
        }
      }
      compact(this.pending, (pd) => !pd.done);
    }
    if (this.phase === 'warning' && this.phaseT >= 3.6) {
      this.spawnBoss(st.boss);
      this.phase = 'boss';
      this.phaseT = 0;
      this.audio.playMusic('boss');
    }
    if (this.phase === 'mop' && this.priorityAlive() === 0) this.startClear();
    if (this.phase === 'clear') {
      const ci = this.clearInfo;
      if (!ci.jingle && this.phaseT > 1.0) { ci.jingle = true; this.audio.play('clear'); }
      if (!ci.added && this.phaseT > 2.2) { ci.added = true; this.addScore(ci.stage + ci.bombs + ci.time); }
      if (this.phaseT > 4.6 && p.alive) {
        p.control = false;
        p.flyOut += dt;
        p.y -= p.flyOut * 900 * dt;
        p.boost = 1;
      }
      if (this.phaseT > 7.2) this.nextStage();
    }
    if (this.phase === 'failed' && this.phaseT > 4.2) {
      this.lives--;
      if (this.lives < 0) this.toGameOver();
      else this.startStage();
    }
  }

  failMission() {
    this.phase = 'failed';
    this.phaseT = 0;
    this.stageFailed = true;
    this.player.control = false;
    this.audio.stopMusic();
    this.audio.play('gameover');
    this.fx.flash = 0.7;
    this.fx.flashColor = '255,60,40';
    this.platform.haptic(300);
  }

  startClear() {
    this.phase = 'clear';
    this.phaseT = 0;
    this.audio.stopMusic();
    this.clearInfo = {
      stage: 10000 * (this.stageIndex + 1) * (this.loop + 1),
      bombs: this.player.bombs * 3000,
      time: Math.floor(Math.max(0, this.eta)) * 300,
    };
    this.saveHiscore();
  }

  // ---------------------------------------------------------------- player
  playerSweep() {
    if (!this.ac.sweep) return 0.5;
    const s = this.player.sweep;
    return s < 0.33 ? 0 : s < 0.7 ? 0.5 : 1;
  }

  canyonCenter(y) {
    if (!this.bg.canyon) return VIEW_W / 2;
    const [l, r] = this.bg.wallsAt(y);
    // outside the canyon section the walls are "open" sentinels far off-screen
    return clamp((clamp(l, 0, VIEW_W) + clamp(r, 0, VIEW_W)) / 2, 100, VIEW_W - 100);
  }

  updateEntry(p, dt) {
    const en = p.entry;
    en.t += dt;
    if (en.kind === 'carrier') {
      if (en.t < 1.4) {
        p.x = en.car.x - 14;
        p.y = en.car.y - 150;
        if (chance(dt * 20)) this.fx.smoke(p.x + rand(-10, 10), p.y + 36, 6, 0.7, rand(-20, 20), 40, '230,232,236');
      } else {
        if (!en.launched) {
          en.launched = true;
          en.y0 = p.y;
          this.audio.play('launch');
          this.bg.targetSpeed = BASE_SCROLL;
          for (let i = 0; i < 10; i++) this.fx.smoke(p.x + rand(-12, 12), p.y + rand(0, 40), 9, 1.2, rand(-40, 40), 30, '235,236,240');
        }
        const k = Math.min(1, (en.t - 1.4) / 1.1);
        p.y = en.y0 - easeIn(k) * 300;
        p.alt = Math.min(1, k * 1.3);
        p.boost = 1;
        if (k >= 1) {
          p.entry = null;
          p.control = true;
          if (this.phase === 'intro') this.phase = 'combat';
        }
      }
    } else {
      const k = Math.min(1, en.t / 1.2);
      p.y = VIEW_H + 60 - easeOut(k) * (VIEW_H + 60 - PLAYER_Y);
      p.x += (this.canyonCenter(p.y) - p.x) * Math.min(1, dt * 6);
      p.boost = 1 - k;
      if (k >= 1) {
        p.entry = null;
        p.control = true;
        if (this.phase === 'intro') this.phase = 'combat';
      }
    }
  }

  updatePlayer(dt, it) {
    const p = this.player;
    if (!p.alive) {
      p.respawnT -= dt;
      if (p.respawnT <= 0 && this.phase !== 'failed') {
        if (this.lives < 0) this.toGameOver();
        else this.respawn();
      }
      return;
    }
    const ox = p.x, oy = p.y;
    if (p.entry) this.updateEntry(p, dt);
    else if (p.control) {
      const sp = this.ac.speed;
      if (it.mode === 'absolute') {
        const dx = it.tx - p.x, dy = it.ty - p.y, d = Math.hypot(dx, dy);
        const max = sp * MOUSE_SPEED_MUL * dt;
        if (d <= max) { p.x = it.tx; p.y = it.ty; }
        else { p.x += (dx / d) * max; p.y += (dy / d) * max; }
      } else if (it.mode === 'relative') {
        const s = this.settings.touchSensitivity;
        p.x += it.dx * s;
        p.y += it.dy * s;
      } else if (it.mode === 'vector') {
        p.x += it.vx * sp * dt;
        p.y += it.vy * sp * dt;
      }
      p.x = clamp(p.x, 30, VIEW_W - 30);
      p.y = clamp(p.y, TOP_LIMIT, VIEW_H - 40);
    }
    // canyon walls: deadly, except while invulnerable (respawn) or flying in, when they push
    if (this.bg.canyon && p.alive) {
      const [l, r] = this.bg.wallsAt(p.y);
      const half = this.ac.len * 0.3;
      if (p.x - half < l || p.x + half > r) {
        if (p.entry || p.invuln > 0 || this.phase === 'clear' || this.phase === 'failed') {
          p.x = r - l > half * 2 + 4 ? clamp(p.x, l + half + 2, r - half - 2) : (l + r) / 2;
        } else {
          this.fx.sparks(p.x, p.y, 10, '255,200,120');
          this.killPlayer('wall');
          return;
        }
      }
    }
    const idt = 1 / Math.max(dt, 1e-4);
    const vx = (p.x - ox) * idt, vy = (p.y - oy) * idt;
    p.bank = approach(p.bank, clamp(vx / 600, -1, 1), dt * 5);
    if (!p.entry) p.boost = approach(p.boost, this.throttle > 1.2 ? 1 : this.throttle < 0.8 ? -1 : 0, dt * 5);
    p.sweep = approach(p.sweep, clamp(0.3 + (this.throttle - 1) * 1.2 - vy / 1000, 0, 1), dt * 1.5);
    if (p.invuln > 0) p.invuln -= dt;

    if (p.control && !p.entry) {
      p.fireT -= dt;
      if (it.fire && p.fireT <= 0) {
        this.firePlayer();
        p.fireT = this.ac.fireRate;
      }
      if (p.missile > 0) {
        p.missileT -= dt;
        if (it.fire && p.missileT <= 0) this.fireMissiles();
      }
    }
  }

  firePlayer() {
    const p = this.player, lvl = p.power;
    const list = [];
    let kind = 'std', dmg = 1, r = 5;
    const add = (dx, a = 0) => list.push([dx, a]);
    const addAll = (arr) => arr.forEach(([dx, a]) => add(dx, a));
    switch (this.ac.shot) {
      case 'spread': // widest coverage; a solid centre stream keeps it viable on bosses
        addAll([
          [[-6, 0], [6, 0], [-10, -0.12], [10, 0.12]],
          [[-6, 0], [0, 0], [6, 0], [-10, -0.12], [10, 0.12]],
          [[-8, 0], [-3, 0], [3, 0], [8, 0], [-12, -0.12], [12, 0.12], [-14, -0.24], [14, 0.24]],
          [[-8, 0], [-3, 0], [3, 0], [8, 0], [-10, -0.07], [10, 0.07], [-14, -0.17], [14, 0.17], [-16, -0.3], [16, 0.3]],
          [[-9, 0], [-3, 0], [3, 0], [9, 0], [-10, -0.06], [10, 0.06], [-14, -0.14], [14, 0.14], [-16, -0.24], [16, 0.24], [-18, -0.36], [18, 0.36]],
        ][lvl - 1]);
        break;
      case 'twin':
        add(-7); add(7);
        if (lvl >= 2) add(0);
        if (lvl >= 3) { add(-14, -0.06); add(14, 0.06); }
        if (lvl >= 4) { add(-20, -0.11); add(20, 0.11); }
        if (lvl >= 5) { add(-26, -0.18); add(26, 0.18); }
        break;
      case 'heavy':
        kind = 'heavy'; dmg = 1.35; r = 7;
        addAll([
          [[-5, 0], [5, 0]],
          [[-12, 0], [0, 0], [12, 0]],
          [[-16, 0], [-6, 0], [6, 0], [16, 0]],
          [[-16, 0], [-6, 0], [6, 0], [16, 0], [-22, -0.06], [22, 0.06]],
          [[-18, 0], [-8, 0], [0, 0], [8, 0], [18, 0], [-24, -0.1], [24, 0.1]],
        ][lvl - 1]);
        break;
      case 'rapid':
        kind = 'rapid'; dmg = 0.6; r = 4.5;
        addAll([
          [[-6, 0], [0, 0], [6, 0]],
          [[-9, 0], [-3, 0], [3, 0], [9, 0]],
          [[-9, 0], [-3, 0], [3, 0], [9, 0], [-12, -0.07], [12, 0.07]],
          [[-12, 0], [-4, 0], [4, 0], [12, 0], [0, 0], [-13, -0.08], [13, 0.08]],
          [[-12, 0], [-4, 0], [4, 0], [12, 0], [-14, -0.08], [14, 0.08], [-16, -0.15], [16, 0.15]],
        ][lvl - 1]);
        break;
    }
    for (const [dx, a] of list) {
      this.pShots.push({ x: p.x + dx, y: p.y - 30, vx: Math.sin(a) * SHOT_SPEED, vy: -Math.cos(a) * SHOT_SPEED, dmg, r, kind, ang: a });
    }
    this.audio.play('shoot');
  }

  fireMissiles() {
    const p = this.player, m = p.missile;
    const mk = (dx, ang, o) =>
      this.pShots.push({ missile: true, x: p.x + dx, y: p.y, vx: Math.sin(ang) * o.speed, vy: -Math.cos(ang) * o.speed, r: 6, trailT: 0, life: 0, ...o });
    switch (this.ac.missile) {
      case 'phoenix': {
        const sides = m === 1 ? [p.mside] : m === 2 ? [-1, 1] : [-1, 1, -1, 1];
        sides.forEach((s, i) => mk(s * (14 + (i >> 1) * 10), 0, { speed: 160, accel: 1200, maxSpeed: 1000, dmg: 5, turn: 0 }));
        p.mside *= -1;
        p.missileT = 0.75;
        break;
      }
      case 'amraam':
        for (let i = 0; i < m; i++) {
          const s = i % 2 ? 1 : -1;
          mk(s * 16, s * 0.5, { speed: 280, accel: 1000, maxSpeed: 860, dmg: 3, turn: 5 });
        }
        p.missileT = 0.6;
        break;
      case 'rockets':
        for (let i = 0; i <= m; i++) mk((i - m / 2) * 10, (i - m / 2) * 0.05, { speed: 560, accel: 1000, maxSpeed: 1100, dmg: 2.2, turn: 0 });
        p.missileT = 0.32;
        break;
      case 'sidewinder':
        for (let i = 0; i < Math.min(2, m); i++) {
          const s = i % 2 ? 1 : -1;
          mk(s * 12, s * 0.3, { speed: 360, accel: 1300, maxSpeed: 1000, dmg: 2.4, turn: 7 });
        }
        p.missileT = m === 3 ? 0.3 : 0.45;
        break;
    }
    this.audio.play('missile');
  }

  useBomb() {
    const p = this.player;
    if (!p.alive || p.entry || p.bombs <= 0 || this.bombT > 0 || this.phase === 'clear' || this.phase === 'failed') return;
    p.bombs--;
    this.bombT = 1.8;
    this.bombTick = 0;
    this.bombDmgT = 0;
    p.invuln = Math.max(p.invuln, 2.4);
    this.clearEnemyShots(true);
    this.fx.flash = 0.9;
    this.fx.flashColor = '255,240,200';
    this.fx.shake = 16;
    this.fx.ring(p.x, p.y, 320, 0.7);
    this.fx.ring(p.x, p.y, 180, 0.5);
    this.audio.play('bomb');
    this.platform.haptic(80);
    this.damageAll(30);
  }

  updateBomb(dt) {
    if (this.bombT <= 0) return;
    this.bombT -= dt;
    this.bombTick -= dt;
    if (this.bombTick <= 0) {
      this.bombTick = 0.05;
      this.fx.explode(rand(40, VIEW_W - 40), rand(120, VIEW_H - 120), rand(1, 1.8));
    }
    this.bombDmgT += dt;
    if (this.bombDmgT > 0.1) {
      this.bombDmgT = 0;
      this.damageAll(4);
      this.eShots.length = 0;
    }
  }

  damageAll(dmg) {
    for (const e of this.enemies) if (!e.dead && e.seen && e.y > -20 && e.y < VIEW_H) this.damageEnemy(e, dmg);
    const b = this.boss;
    if (b && b.st === 'fight' && !b.dying) {
      for (const pt of b.parts) {
        if (pt.hp > 0) {
          pt.hp -= dmg * 0.25;
          pt.flash = 0.05;
          if (pt.hp <= 0) this.destroyPart(b, pt);
        }
      }
      this.damageBossCore(b, dmg * 0.25, true);
    }
  }

  clearEnemyShots(score) {
    for (const b of this.eShots) {
      this.fx.sparks(b.x, b.y, 2, '255,230,150');
      if (score) this.addScore(10);
    }
    this.eShots.length = 0;
  }

  killPlayer() {
    const p = this.player;
    p.alive = false;
    p.respawnT = 2.2;
    this.fx.explode(p.x, p.y, 2.4);
    this.fx.flash = 0.4;
    this.fx.flashColor = '255,120,80';
    this.audio.play('playerDie');
    this.platform.haptic(250);
    if (p.power > 1) this.spawnPickup('P', clamp(p.x, 100, VIEW_W - 100), Math.min(p.y, VIEW_H - 200));
    p.power = Math.max(1, p.power - 1);
    p.missile = Math.max(0, p.missile - 1);
    this.lives--;
    this.clearEnemyShots(false);
  }

  respawn() {
    const p = this.player;
    p.alive = true;
    p.x = this.canyonCenter(VIEW_H);
    p.y = VIEW_H + 60;
    p.entry = { kind: 'flyin', t: 0 };
    p.control = false;
    p.invuln = 3.6;
    p.bombs = Math.max(p.bombs, 3);
    p.fuel = 1;
    p.burnout = false;
    p.bank = 0;
    p.alt = 1;
  }

  toGameOver() {
    this.saveHiscore();
    this.continueT = 9.99;
    this.audio.stopMusic();
    this.audio.play('gameover');
    this.setState('gameover');
  }

  updateGameOver(dt) {
    this.continueT -= dt;
    const inp = this.input;
    if (this.stateT > 0.8 && (inp.e.confirm || inp.clicks.length)) {
      this.continues++;
      this.score = 0;
      this.lives = 2;
      this.extendIdx = 0;
      this.nextExtend = EXTENDS[0];
      this.setState('playing');
      if (this.stageFailed) {
        this.startStage(); // the strike got through: fly the stage again
      } else {
        this.respawn();
        this.audio.playMusic(this.boss ? 'boss' : 'stage');
      }
      return;
    }
    if (this.continueT <= 0 || (this.stateT > 0.8 && inp.e.back)) this.quitToTitle();
  }

  addScore(n) {
    this.score += Math.round(n);
    if (this.score > this.hiscore) this.hiscore = this.score;
    while (this.score >= this.nextExtend) {
      this.lives++;
      this.audio.play('oneUp');
      if (this.player) this.fx.text(this.player.x, this.player.y - 50, '1UP', '#7ff4ff', 24);
      this.extendIdx++;
      this.nextExtend = this.extendIdx < EXTENDS.length
        ? EXTENDS[this.extendIdx]
        : EXTENDS[EXTENDS.length - 1] + EXTEND_EVERY * (this.extendIdx - EXTENDS.length + 1);
    }
  }

  saveHiscore() {
    this.platform.storage.set('hiscore', this.hiscore);
  }

  // ---------------------------------------------------------------- enemies
  // Map a playfield fraction to screen x (inside the canyon when there is one).
  mapX(xf, y = 0) {
    if (this.bg.canyon) {
      const [l, r] = this.bg.wallsAt(clamp(y, 0, VIEW_H));
      const L = Math.max(l, 0) + 80, R = Math.min(r, VIEW_W) - 80;
      if (R - L > 120) return L + xf * (R - L);
    }
    return 80 + xf * (VIEW_W - 160);
  }

  spawnEnemy(spec) {
    const def = ENEMY_TYPES[spec.type];
    const e = {
      ...spec, def, t: 0, st: 0, flash: 0, seen: false,
      hp: def.hp * this.hpMul, maxHp: def.hp * this.hpMul,
      heading: Math.PI / 2, aim: Math.PI / 2,
      r: def.r || def.len * 0.36,
      fireT: def.fire ? def.fire.rate * rand(0.4, 1.0) : 0,
    };
    if (e.pathF) {
      e.path = e.pathF.map(([fx, fy]) => [this.mapX(fx, Math.max(0, fy * VIEW_H)), fy * VIEW_H]);
      e.x = e.path[0][0];
      e.y = e.path[0][1];
      e.heading = Math.atan2(e.path[1][1] - e.path[0][1], e.path[1][0] - e.path[0][0]);
    }
    if (e.y === undefined) e.y = e.beh === 'behind' ? VIEW_H + 60 : -50;
    if (e.x === undefined) e.x = e.xf !== undefined ? this.mapX(e.xf, Math.max(0, e.y)) + (e.dx || 0) : VIEW_W / 2;
    switch (e.beh) {
      case 'sine':
        e.x0 = e.x;
        break;
      case 'behind':
        e.heading = -Math.PI / 2;
        break;
      case 'boat':
        e.x0 = e.x;
        e.heading = -Math.PI / 2;
        break;
      case 'flank':
        e.y = (e.yf ?? 0.45) * VIEW_H;
        e.x = e.side < 0 ? -80 : VIEW_W + 80;
        e.speed = e.speed || 720;
        e.vxF = -e.side * e.speed;
        e.turn = e.speed / 2.6;
        e.vyF = 90;
        e.climb = 170;
        e.heading = e.side < 0 ? 0 : Math.PI;
        break;
      case 'flee':
        e.y = e.from === 'behind' ? VIEW_H + 140 : -140;
        e.x = e.x0 = this.mapX(e.xf, VIEW_H / 2);
        e.phase = rand(0, TAU);
        e.fixedHeading = true;
        e.heading = -Math.PI / 2; // nose toward the destination, tail toward you
        break;
    }
    if (e.anchor && this.bg.canyon) {
      const [l, r] = this.bg.wallsAt(0);
      e.x = e.anchor === 'L' ? l - e.off : r + e.off;
    }
    if (def.ground || def.heli) e.fixedHeading = true;
    if (def.elite) this.fx.text(e.x, 180, 'ACE INBOUND', '#ff7a6a', 22);
    if (def.priority) this.fx.text(clamp(e.x, 200, VIEW_W - 200), e.from === 'behind' ? VIEW_H - 140 : 190, `${this.stage.targetLabel.replace(/S$/, '')} SPOTTED`, '#ff9a7a', 22);
    this.enemies.push(e);
    return e;
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      e.t += dt;
      updateMotion(e, dt, this);
      if (e.flash > 0) e.flash -= dt;
      const on = e.y > -10 && e.y < VIEW_H + 10 && e.x > -10 && e.x < VIEW_W + 10;
      if (on) e.seen = true;
      if (e.def.turret) e.aim = angleTo(e.x, e.y, p.x, p.y);
      // no point-blank shots: enemies hold fire low on screen or within reaction distance
      const tooClose = dist2(e.x, e.y, p.x, p.y) < 190 * 190;
      // on the wide field, only enemies roughly ahead of you engage (no steep crossfire from the far side)
      const inArc = Math.abs(e.x - p.x) < 650;
      if (e.def.fire && on && inArc && e.y > 0 && e.y < VIEW_H * 0.62 && !tooClose && p.alive && this.phase !== 'clear' && this.phase !== 'failed') {
        e.fireT -= dt * this.diff;
        if (e.fireT <= 0) {
          this.enemyFire(e, e.def.fire, e.x, e.y + (e.def.turretDy || 0));
          e.fireT = e.def.fire.rate * rand(0.8, 1.25);
        }
      }
      this.updateBurst(e, dt, e.x, e.y);
      if (e.def.len >= 60 && !e.def.ground && e.hp < e.maxHp * 0.5 && chance(dt * 12)) this.fx.smoke(e.x, e.y, 5, 0.6, 0, 50);
      if (e.def.priority) continue; // chase targets never leave: they are running for the destination
      const far = e.y > VIEW_H + 120 || e.y < -200 || e.x < -200 || e.x > VIEW_W + 200;
      if ((e.seen && far) || e.t > 45) e.remove = true;
    }
    compact(this.enemies, (e) => !e.remove && !e.dead);
  }

  updateBurst(e, dt, ox, oy) {
    if (!(e.burstLeft > 0)) return;
    e.burstT -= dt;
    if (e.burstT <= 0) {
      e.burstT = 0.09;
      e.burstLeft--;
      const p = this.player;
      this.eShot(ox, oy, angleTo(ox, oy, p.x, p.y) + rand(-0.05, 0.05), e.burstSpeed, 'orange', 4.5);
      this.audio.play('eshot');
    }
  }

  enemyFire(e, f, ox, oy) {
    const p = this.player;
    const s = (f.speed || 200) * this.bulletSpeedMul;
    const a = angleTo(ox, oy, p.x, p.y);
    switch (f.pattern) {
      case 'aimed':
        this.eShot(ox, oy, a, s);
        break;
      case 'spread3':
        for (let i = -1; i <= 1; i++) this.eShot(ox, oy, a + i * 0.22, s);
        break;
      case 'fan5':
        for (let i = -2; i <= 2; i++) this.eShot(ox, oy, a + i * 0.2, s, 'orange');
        break;
      case 'ring': {
        const n = f.n || 12, o = rand(0, TAU);
        for (let i = 0; i < n; i++) this.eShot(ox, oy, o + (i * TAU) / n, s, 'blue');
        break;
      }
      case 'burst':
        e.burstLeft = f.n || 3;
        e.burstT = 0;
        e.burstSpeed = s;
        return;
      case 'missile':
        this.eShots.push({ x: ox, y: oy, vx: Math.cos(a) * s * 0.5, vy: Math.sin(a) * s * 0.5, r: 6, missile: true, speed: s, turn: 1.8, life: 0, trailT: 0 });
        break;
      case 'spiral': {
        e.spin = (e.spin || 0) + (f.step || 0.33);
        const n = f.n || 2;
        for (let i = 0; i < n; i++) this.eShot(ox, oy, e.spin + (i * TAU) / n, s, 'pink');
        break;
      }
    }
    this.audio.play('eshot');
  }

  eShot(x, y, a, s, color = 'pink', r = 5.5) {
    if (this.eShots.length > 800) return;
    this.eShots.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r, color });
  }

  damageEnemy(e, dmg) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.06;
    if (e.hp <= 0) this.killEnemy(e);
    else this.audio.play('hit');
  }

  killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    const d = e.def;
    const pts = Math.round(d.score * (1 + this.loop * 0.5));
    this.addScore(pts);
    const g = d.ground || d.heli;
    this.fx.explode(e.x, e.y, d.boom, g ? 0 : Math.cos(e.heading) * 120, g ? 0 : Math.sin(e.heading) * 120);
    if (d.ground) this.bg.addDecal(e.x, e.y, d.boom * 0.9);
    this.audio.play(d.boom >= 1.4 ? 'explodeBig' : 'explodeSmall');
    if (d.priority) {
      this.targetsDown++;
      this.fx.text(e.x, e.y - 40, 'TARGET DOWN', '#ffd36a', 24);
      this.platform.haptic(60);
    }
    if (d.boom >= 1.4) this.fx.text(e.x, e.y - 12, String(pts), '#ffe680', 16);
    if (d.dropCycle) this.spawnPickup(DROP_CYCLE[this.dropIdx++ % DROP_CYCLE.length], e.x, e.y);
    else if (d.drop) {
      this.spawnPickup(d.drop, e.x, e.y);
      this.spawnPickup('medal', e.x + 24, e.y);
    } else if (chance(d.ground ? 0.25 : 0.05)) this.spawnPickup('medal', e.x, e.y);
    if (d.boom >= 2) this.platform.haptic(40);
  }

  // ---------------------------------------------------------------- bosses
  spawnBoss(key) {
    const def = BOSSES[key];
    const m = this.hpMul;
    const b = {
      isBoss: true, key, def, x: this.bg.canyon ? this.canyonCenter(0) : VIEW_W / 2, y: def.ground ? -280 : -240, t: 0, ft: 0, st: 'enter',
      hp: def.coreHp * m, maxHp: def.coreHp * m, flash: 0, atkT: 2, bank: 0, dying: 0,
      parts: def.parts.map((pt) => ({ ...pt, hp: pt.hp * m, maxHp: pt.hp * m, fireT: rand(1, 2) * pt.fire.rate, flash: 0, aim: Math.PI / 2 })),
    };
    b.totalMax = b.maxHp + b.parts.reduce((s, pt) => s + pt.maxHp, 0);
    this.boss = b;
    this.banner = { kind: 'boss', t: 0, dur: 3, title: def.name };
  }

  updateBoss(b, dt) {
    b.t += dt;
    if (b.st === 'fight') b.ft += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.dying > 0) {
      b.dying -= dt;
      b.dieTick = (b.dieTick || 0) - dt;
      if (b.def.ground) b.y += 30 * dt;
      if (b.dieTick <= 0) {
        b.dieTick = 0.1;
        const z = pick(b.def.zones);
        this.fx.explode(b.x + z[0] + rand(-z[2], z[2]), b.y + z[1] + rand(-z[2], z[2]), rand(1, 2));
        this.audio.play('explodeSmall');
      }
      if (b.dying <= 0) this.finishBoss(b);
      return;
    }
    b.def.move(b, dt, this);
    const p = this.player;
    for (const pt of b.parts) {
      const px = b.x + pt.dx, py = b.y + pt.dy;
      if (pt.flash > 0) pt.flash -= dt;
      if (pt.hp <= 0) {
        if (chance(dt * 6)) this.fx.smoke(px + rand(-6, 6), py, 6, 0.9, 0, 50);
        continue;
      }
      pt.aim = angleTo(px, py, p.x, p.y);
      if (b.st === 'fight' && p.alive && this.phase !== 'failed') {
        pt.fireT -= dt * this.diff;
        if (pt.fireT <= 0) {
          pt.fireT = pt.fire.rate * rand(0.85, 1.2);
          this.enemyFire(pt, pt.fire, px, py);
        }
        this.updateBurst(pt, dt, px, py);
      }
    }
    if (b.st === 'fight' && p.alive && this.phase !== 'failed') {
      const armored = b.parts.some((pt) => pt.hp > 0);
      b.def.attack(b, dt, this, armored);
      this.updateBurst(b, dt, b.x, b.y);
    }
    if (b.def.air && b.hp < b.maxHp * 0.4 && chance(dt * 10)) this.fx.smoke(b.x + rand(-20, 20), b.y - 30, 7, 0.8, 0, 60);
  }

  hitBoss(b, s) {
    for (const pt of b.parts) {
      if (pt.hp <= 0) continue;
      const rr = pt.r + s.r;
      if (dist2(s.x, s.y, b.x + pt.dx, b.y + pt.dy) < rr * rr) {
        pt.hp -= s.dmg;
        pt.flash = 0.06;
        this.fx.sparks(s.x, s.y, 2);
        if (pt.hp <= 0) this.destroyPart(b, pt);
        else this.audio.play('hit');
        return true;
      }
    }
    for (const z of b.def.zones) {
      const rr = z[2] + s.r;
      if (dist2(s.x, s.y, b.x + z[0], b.y + z[1]) < rr * rr) {
        // While armored, a shot skims over the hull if a live part lies further along its path,
        // so turrets are never shielded by the hull circles around them.
        const dirY = s.vy <= 0 ? -1 : 1;
        const shielding = b.parts.some(
          (pt) => pt.hp > 0 && Math.abs(b.x + pt.dx - s.x) < pt.r + s.r && (b.y + pt.dy - s.y) * dirY > 0,
        );
        if (shielding) return false;
        this.fx.sparks(s.x, s.y, 2, b.parts.some((pt) => pt.hp > 0) ? '180,220,255' : '255,220,120');
        this.damageBossCore(b, s.dmg, false);
        return true;
      }
    }
    return false;
  }

  damageBossCore(b, dmg, raw) {
    if (b.dying) return;
    const armored = b.parts.some((pt) => pt.hp > 0);
    b.hp -= armored && !raw ? dmg * 0.3 : dmg;
    b.flash = 0.05;
    this.audio.play(armored ? 'armor' : 'hit');
    if (b.hp <= 0) this.startBossDeath(b);
  }

  destroyPart(b, pt) {
    pt.hp = 0;
    const x = b.x + pt.dx, y = b.y + pt.dy;
    this.fx.explode(x, y, 1.7);
    this.addScore(2000);
    this.fx.text(x, y - 14, '2000', '#ffe680', 16);
    this.audio.play('explodeBig');
  }

  startBossDeath(b) {
    b.hp = 0;
    b.dying = 3;
    b.dieTick = 0;
    for (const pt of b.parts) pt.hp = 0;
    this.clearEnemyShots(true);
    // the blast takes out nearby escorts, but chase targets still have to be run down
    for (const e of this.enemies) if (!e.def.priority && e.y > 0 && e.y < VIEW_H) this.killEnemy(e);
    this.fx.flash = 0.5;
    this.fx.flashColor = '255,255,255';
    this.audio.play('explodeBig');
    this.platform.haptic(120);
  }

  finishBoss(b) {
    this.fx.explode(b.x, b.y, 4.5);
    for (let i = 0; i < 6; i++) {
      const z = pick(b.def.zones);
      this.fx.explode(b.x + z[0], b.y + z[1], 2.2);
    }
    this.fx.flash = 1;
    this.fx.shake = 22;
    const pts = Math.round(b.def.score * (1 + this.loop * 0.5));
    this.addScore(pts);
    this.fx.text(b.x, b.y, String(pts), '#fff1a8', 28);
    if (b.def.ground) this.bg.addDecal(b.x, b.y, 3.5);
    this.audio.play('explodeBig');
    this.platform.haptic(300);
    this.boss = null;
    if (this.priorityAlive() > 0) {
      this.phase = 'mop';
      this.phaseT = 0;
      this.banner = { kind: 'alert', t: 0, dur: 3.5, title: `${this.stage.targetLabel} STILL INBOUND`, sub: 'Run them down before the ETA expires' };
    } else this.startClear();
  }

  // ---------------------------------------------------------------- shots & pickups
  findTarget(x, y) {
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      if (e.dead || !e.seen || e.y < 10 || e.y > VIEW_H - 40) continue;
      const d = dist2(x, y, e.x, e.y) * (e.def.ground ? 1.6 : 1) * (e.def.priority ? 0.6 : 1);
      if (d < bd) { bd = d; best = e; }
    }
    const b = this.boss;
    if (b && !b.dying && b.st === 'fight') {
      const [bx, by] = this.targetPos(b);
      if (dist2(x, y, bx, by) * 0.8 < bd) best = b;
    }
    return best;
  }

  targetPos(t) {
    if (t.isBoss) {
      const pt = t.parts.find((q) => q.hp > 0);
      return pt ? [t.x + pt.dx, t.y + pt.dy] : [t.x + t.def.zones[0][0], t.y + t.def.zones[0][1]];
    }
    return [t.x, t.y];
  }

  updateShots(dt) {
    const p = this.player;
    for (const s of this.pShots) {
      if (s.missile) {
        s.life += dt;
        s.speed = Math.min(s.maxSpeed, s.speed + s.accel * dt);
        let a = Math.atan2(s.vy, s.vx);
        if (s.turn) {
          const tg = s.target;
          if (!tg || tg.dead || tg.remove || (tg.isBoss && (tg !== this.boss || tg.dying))) s.target = this.findTarget(s.x, s.y);
          if (s.target && s.life > 0.1) {
            const [tx, ty] = this.targetPos(s.target);
            a += clamp(angleDiff(a, angleTo(s.x, s.y, tx, ty)), -s.turn * dt, s.turn * dt);
          }
        }
        s.vx = Math.cos(a) * s.speed;
        s.vy = Math.sin(a) * s.speed;
        s.trailT -= dt;
        if (s.trailT <= 0) {
          s.trailT = 0.025;
          this.fx.smoke(s.x - s.vx * 0.012, s.y - s.vy * 0.012, 3.5, 0.45, 0, 30, '215,215,220');
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    compact(this.pShots, (s) => !s.hit && s.y > -40 && s.y < VIEW_H + 40 && s.x > -40 && s.x < VIEW_W + 40 && !(s.life > 4));

    for (const b of this.eShots) {
      if (b.missile) {
        b.life += dt;
        if (b.life < 2.6 && p.alive) {
          let a = Math.atan2(b.vy, b.vx);
          a += clamp(angleDiff(a, angleTo(b.x, b.y, p.x, p.y)), -b.turn * dt, b.turn * dt);
          const sp = Math.min(b.speed, Math.hypot(b.vx, b.vy) + 140 * dt);
          b.vx = Math.cos(a) * sp;
          b.vy = Math.sin(a) * sp;
        }
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.04;
          this.fx.smoke(b.x, b.y, 3, 0.4, 0, 30, '140,140,140');
        }
        if (b.life > 7) b.dead = true;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    compact(this.eShots, (b) => !b.dead && b.y > -30 && b.y < VIEW_H + 30 && b.x > -30 && b.x < VIEW_W + 30);
  }

  spawnPickup(kind, x, y) {
    const medal = kind === 'medal';
    x = clamp(x, 40, VIEW_W - 40);
    if (this.bg.canyon) {
      const [l, r] = this.bg.wallsAt(clamp(y, 0, VIEW_H));
      if (r - l > 120) x = clamp(x, l + 50, r - 50);
    }
    this.pickups.push({ kind, x, y: clamp(y, TOP_LIMIT, VIEW_H - 120), vx: medal ? 0 : rand(-90, 90), vy: medal ? 110 : rand(-70, 50), t: 0 });
  }

  updatePickups(dt) {
    for (const k of this.pickups) {
      k.t += dt;
      if (k.kind === 'medal') {
        k.y += k.vy * dt;
        continue;
      }
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      if (k.t < 9) {
        let lo = 30, hi = VIEW_W - 30;
        if (this.bg.canyon) {
          const [l, r] = this.bg.wallsAt(clamp(k.y, 0, VIEW_H));
          if (r - l > 120) { lo = Math.max(lo, l + 40); hi = Math.min(hi, r - 40); }
        }
        if ((k.x < lo && k.vx < 0) || (k.x > hi && k.vx > 0)) k.vx *= -1;
        if ((k.y < TOP_LIMIT && k.vy < 0) || (k.y > VIEW_H - 100 && k.vy > 0)) k.vy *= -1;
        const sp = Math.hypot(k.vx, k.vy);
        if (sp < 1) k.vx = 70;
        else if (sp < 70) { k.vx *= 70 / sp; k.vy *= 70 / sp; }
      } else {
        k.vy += 160 * dt;
      }
    }
    compact(this.pickups, (k) => !k.dead && k.y < VIEW_H + 40);
  }

  collect(k) {
    const p = this.player;
    const say = (str, col) => this.fx.text(p.x, p.y - 50, str, col, 18);
    switch (k.kind) {
      case 'P':
        if (p.power < 5) { p.power++; say(p.power === 5 ? 'MAX POWER' : 'POWER UP', '#ff9a8a'); }
        else { this.addScore(5000); say('5000', '#ffe680'); }
        this.audio.play('power');
        break;
      case 'M':
        if (p.missile < 3) { p.missile++; say('MISSILES ' + ['', 'I', 'II', 'III'][p.missile], '#8affa0'); }
        else { this.addScore(5000); say('5000', '#ffe680'); }
        this.audio.play('power');
        break;
      case 'B':
        p.bombs = Math.min(p.bombs + 1, 7);
        say('STRIKE +1', '#ffe066');
        this.audio.play('item');
        break;
      case 'medal':
        this.addScore(1000);
        this.fx.text(k.x, k.y - 16, '1000', '#ffe680', 15);
        this.audio.play('medal');
        break;
      case '1UP':
        this.lives++;
        this.audio.play('oneUp');
        break;
    }
    this.platform.haptic(15);
  }

  collide() {
    const p = this.player, b = this.boss;
    for (const s of this.pShots) {
      if (s.hit) continue;
      for (const e of this.enemies) {
        if (e.dead || !e.seen) continue;
        const rr = e.r + s.r;
        if (dist2(s.x, s.y, e.x, e.y) < rr * rr) {
          this.damageEnemy(e, s.dmg);
          this.fx.sparks(s.x, s.y, 1);
          s.hit = true;
          break;
        }
      }
      if (s.hit) continue;
      if (b && b.st === 'fight' && !b.dying && this.hitBoss(b, s)) {
        s.hit = true;
        continue;
      }
      for (const m of this.eShots) {
        if (m.missile && !m.dead && dist2(s.x, s.y, m.x, m.y) < (m.r + s.r + 2) ** 2) {
          m.dead = true;
          s.hit = true;
          this.fx.explode(m.x, m.y, 0.4);
          this.addScore(50);
          break;
        }
      }
    }
    if (!p.alive || p.entry) return;
    for (const k of this.pickups) {
      if (!k.dead && dist2(k.x, k.y, p.x, p.y) < 36 * 36) {
        k.dead = true;
        this.collect(k);
      }
    }
    if (p.invuln > 0 || this.bombT > 0 || this.phase === 'clear' || this.phase === 'failed') return;
    for (const m of this.eShots) {
      const rr = m.r * 0.8 + p.hitR;
      if (dist2(m.x, m.y, p.x, p.y) < rr * rr) {
        m.dead = true;
        this.killPlayer();
        return;
      }
    }
    for (const e of this.enemies) {
      if (e.dead || e.def.ground) continue;
      const rr = e.r * 0.55 + p.hitR + 2; // ~visible fuselage overlap, not the wingtips
      if (dist2(e.x, e.y, p.x, p.y) < rr * rr) {
        this.damageEnemy(e, 20);
        this.killPlayer();
        return;
      }
    }
    if (b && b.def.air && !b.dying) {
      for (const z of b.def.zones) {
        const rr = z[2] * 0.8 + p.hitR;
        if (dist2(b.x + z[0], b.y + z[1], p.x, p.y) < rr * rr) {
          this.killPlayer();
          return;
        }
      }
    }
  }

  updateSpeedLines(dt) {
    const v = BASE_SCROLL * this.throttle * 7;
    for (const l of this.speedLines) {
      l.y += v * l.s * dt;
      if (l.y - l.len > VIEW_H) {
        l.y = rand(-300, -20);
        l.x = rand(0, VIEW_W);
      }
    }
  }

  // ================================================================ rendering
  render(ctx) {
    const world = this.inRun && this.state !== 'title' && this.state !== 'select' && !(this.state === 'options' && this.optionsFrom === 'title');
    const shake = this.settings.screenShake && this.state === 'playing' ? this.fx.shake : 0;
    ctx.save();
    if (shake > 0.4) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    this.bg.renderGround(ctx);
    if (world) this.renderWorld(ctx);
    else this.bg.renderClouds(ctx);
    ctx.restore();
    if (world) this.renderHUD(ctx);
    switch (this.state) {
      case 'title': this.renderTitle(ctx); break;
      case 'select': this.renderSelect(ctx); break;
      case 'options': this.renderOptions(ctx); break;
      case 'paused': this.renderPause(ctx); break;
      case 'gameover': this.renderGameOver(ctx); break;
    }
    if (this.fx.flash > 0 && world) {
      ctx.fillStyle = `rgba(${this.fx.flashColor},${Math.min(0.85, this.fx.flash)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (this.platform.isTouchDevice() && window.innerHeight > window.innerWidth) {
      this.dim(ctx, 0.85);
      drawText(ctx, '↻  ROTATE YOUR DEVICE', VIEW_W / 2, VIEW_H / 2 - 30, { size: 110, weight: 900, color: '#ffd36a' });
      drawText(ctx, 'Jet Aces plays in landscape', VIEW_W / 2, VIEW_H / 2 + 90, { size: 64, weight: 700 });
    }
  }

  renderShadow(ctx, shape, len, x, y, rot, sweep = 0.5, alt = 1, sx = 1) {
    const spr = aircraftSprite(shape, len, { sweep, silhouette: '#000' });
    const sc = 0.62 + (1 - alt) * 0.38;
    drawSprite(ctx, spr, x + SHADOW_X * alt + 2, y + SHADOW_Y * alt + 2, rot, sc * sx, sc);
  }

  renderFlames(ctx, shape, len, x, y, rot, sx, power) {
    const def = SHAPES[shape];
    if (!def.nozzles) return;
    const u = len / 2;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (sx !== 1) ctx.scale(sx, 1);
    ctx.globalCompositeOperation = 'lighter';
    const fl = (0.75 + Math.random() * 0.25) * (0.5 + power * 0.9);
    const outer = glowSprite('255,130,40', 32), inner = glowSprite('150,200,255', 32);
    for (const n of def.nozzles) {
      for (const nx of n.x ? [n.x, -n.x] : [0]) {
        const px = nx * u, py = n.y * u, r = Math.max(2.5, n.r * u);
        const L = r * 5 * fl;
        ctx.drawImage(outer, px - r * 1.7, py - r * 0.6, r * 3.4, L * 1.5);
        ctx.drawImage(inner, px - r * 0.85, py - r * 0.2, r * 1.7, L * 0.7);
      }
    }
    ctx.restore();
  }

  renderRotor(ctx, shape, len, x, y, rot) {
    const rd = SHAPES[shape].rotor;
    if (!rd) return;
    const u = len / 2, R = rd.r * u;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.translate(0, rd.y * u);
    ctx.fillStyle = 'rgba(25,25,25,0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,20,20,0.55)';
    ctx.lineWidth = 3;
    const a0 = this.time * 26;
    ctx.beginPath();
    for (let i = 0; i < rd.blades; i++) {
      const a = a0 + (i * TAU) / rd.blades;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    ctx.stroke();
    ctx.fillStyle = '#333';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  renderSpeedLines(ctx) {
    const k = clamp((this.throttle - 1.05) / 0.6, 0, 1);
    if (k <= 0) return;
    ctx.strokeStyle = `rgba(235,245,255,${0.28 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const l of this.speedLines) {
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x, l.y - l.len * (0.6 + k));
    }
    ctx.stroke();
  }

  renderWorld(ctx) {
    const p = this.player, b = this.boss;
    for (const e of this.enemies) if (e.def.ground) this.renderGroundUnit(ctx, e);
    if (b && b.def.ground) this.renderBoss(ctx, b);

    ctx.globalAlpha = 0.28;
    for (const e of this.enemies) if (!e.def.ground) this.renderShadow(ctx, e.def.shape, e.def.len, e.x, e.y, e.heading + Math.PI / 2, 0.5, e.def.heli ? 0.6 : 1);
    if (b && b.def.air) this.renderShadow(ctx, b.def.shape, b.def.len, b.x, b.y, Math.PI, 0.5, 1.4, 1 - Math.abs(b.bank) * 0.25);
    if (p.alive) this.renderShadow(ctx, this.ac.shape, this.ac.len, p.x, p.y, 0, this.playerSweep(), p.alt, 1 - Math.abs(p.bank) * 0.28);
    ctx.globalAlpha = 1;

    this.bg.renderClouds(ctx);
    this.renderSpeedLines(ctx);

    for (const k of this.pickups) {
      if (k.t > 7.5 && Math.floor(k.t * 10) % 2) continue;
      const sx = k.kind === 'medal' ? Math.cos(k.t * 5) : 1;
      drawSprite(ctx, pickupSprite(k.kind), k.x, k.y, 0, sx * 1.2, 1.2);
    }
    for (const e of this.enemies) if (!e.def.ground) this.renderAir(ctx, e);
    if (b && b.def.air) this.renderBoss(ctx, b);

    for (const s of this.pShots) {
      if (s.missile) drawSprite(ctx, missileSprite(false), s.x, s.y, Math.atan2(s.vy, s.vx) + Math.PI / 2);
      else drawSprite(ctx, tracerSprite(s.kind), s.x, s.y, s.ang);
    }
    if (p.alive) this.renderPlayer(ctx);
    this.fx.render(ctx);
    for (const m of this.eShots) {
      if (m.missile) drawSprite(ctx, missileSprite(true), m.x, m.y, Math.atan2(m.vy, m.vx) + Math.PI / 2);
      else {
        const s = bulletSprite(m.color, m.r);
        ctx.drawImage(s.canvas, m.x - s.ox, m.y - s.oy);
      }
    }
    if (p.alive && !p.entry && this.settings.showHitbox) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, TAU);
      ctx.strokeStyle = 'rgba(255,60,60,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, TAU);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
  }

  renderPlayer(ctx) {
    const p = this.player;
    if (p.invuln > 0 && !p.entry && Math.floor(this.time * 18) % 2 === 0) ctx.globalAlpha = 0.35;
    const sx = 1 - Math.abs(p.bank) * 0.28;
    const sc = 0.86 + p.alt * 0.14;
    const len = this.ac.len;
    const power = p.entry && !p.entry.launched ? 0.25 : p.boost >= 0 ? 0.45 + p.boost * 1.1 : 0.45 + p.boost * 0.4;
    this.renderFlames(ctx, this.ac.shape, len * sc, p.x, p.y, 0, sx, power);
    drawSprite(ctx, aircraftSprite(this.ac.shape, len, { sweep: this.playerSweep() }), p.x, p.y, 0, sx * sc, sc);
    if (p.boost < -0.3) {
      // air brake: puffs of disturbed air off the wingtips
      if (chance(0.4)) this.fx.smoke(p.x + rand(-1, 1) * len * 0.45, p.y + 10, 3, 0.25, 0, 220, '230,235,240');
    }
    ctx.globalAlpha = 1;
  }

  renderAir(ctx, e) {
    const d = e.def, rot = e.heading + Math.PI / 2;
    if (!d.heli) this.renderFlames(ctx, d.shape, d.len, e.x, e.y, rot, 1, d.priority ? 0.8 : 0.5);
    drawSprite(ctx, aircraftSprite(d.shape, d.len), e.x, e.y, rot);
    if (e.flash > 0) {
      ctx.globalAlpha = 0.65;
      drawSprite(ctx, aircraftSprite(d.shape, d.len, { silhouette: '#fff' }), e.x, e.y, rot);
      ctx.globalAlpha = 1;
    }
    if (d.heli) this.renderRotor(ctx, d.shape, d.len, e.x, e.y, rot);
    if (d.elite || d.priority) {
      // target box around elites and chase targets
      const r = d.len * 0.62;
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(this.time * 8);
      ctx.strokeStyle = d.priority ? '#ffcf3a' : '#ff5a3a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(e.x + sx * r, e.y + sy * r * 0.6);
        ctx.lineTo(e.x + sx * r, e.y + sy * r);
        ctx.lineTo(e.x + sx * r * 0.6, e.y + sy * r);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (d.priority) {
        const w = 90, f = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - w / 2, e.y + r + 6, w, 6);
        ctx.fillStyle = '#ffcf3a';
        ctx.fillRect(e.x - w / 2, e.y + r + 6, w * f, 6);
      }
    }
  }

  renderGroundUnit(ctx, e) {
    const d = e.def, theme = this.bg.theme;
    if (e.beh === 'boat') {
      ctx.fillStyle = 'rgba(230,240,255,0.32)';
      ctx.beginPath();
      ctx.moveTo(e.x - 9, e.y + 34);
      ctx.lineTo(e.x + 9, e.y + 34);
      ctx.lineTo(e.x + 28, e.y + 110);
      ctx.lineTo(e.x - 28, e.y + 110);
      ctx.closePath();
      ctx.fill();
    }
    drawSprite(ctx, unitSprite(d.unit, theme), e.x, e.y, e.heading + Math.PI / 2);
    if (d.turret) drawSprite(ctx, unitSprite(d.turret, theme), e.x, e.y + (d.turretDy || 0), e.aim + Math.PI / 2);
    if (e.flash > 0) {
      ctx.globalAlpha = 0.55;
      ctx.drawImage(glowSprite('255,255,255', 32), e.x - e.r, e.y - e.r, e.r * 2, e.r * 2);
      ctx.globalAlpha = 1;
    }
  }

  renderBoss(ctx, b) {
    const def = b.def;
    if (b.key === 'kirov') {
      ctx.fillStyle = 'rgba(230,240,255,0.32)';
      ctx.beginPath();
      ctx.moveTo(b.x - 30, b.y + 215);
      ctx.lineTo(b.x + 30, b.y + 215);
      ctx.lineTo(b.x + 90, b.y + 460);
      ctx.lineTo(b.x - 90, b.y + 460);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(235,245,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 205, 30, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.stroke();
      drawSprite(ctx, unitSprite('kirov'), b.x, b.y);
    } else if (def.unit) {
      drawSprite(ctx, unitSprite(def.unit), b.x, b.y);
    } else {
      const sx = 1 - Math.abs(b.bank) * 0.25;
      this.renderFlames(ctx, def.shape, def.len, b.x, b.y, Math.PI, sx, 1);
      drawSprite(ctx, aircraftSprite(def.shape, def.len), b.x, b.y, Math.PI, sx, 1);
      if (b.flash > 0) {
        ctx.globalAlpha = 0.45;
        drawSprite(ctx, aircraftSprite(def.shape, def.len, { silhouette: '#fff' }), b.x, b.y, Math.PI, sx, 1);
        ctx.globalAlpha = 1;
      }
    }
    if (def.unit && b.flash > 0) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glowSprite('255,255,255', 32), b.x - 50, b.y - 40, 100, 100);
      ctx.globalAlpha = 1;
    }
    for (const pt of b.parts) {
      const x = b.x + pt.dx, y = b.y + pt.dy;
      if (pt.hp <= 0) {
        drawSprite(ctx, unitSprite('scorch'), x, y, 0, 0.6, 0.6);
        continue;
      }
      if (pt.sprite) drawSprite(ctx, unitSprite(pt.sprite, this.bg.theme), x, y, pt.noAim ? 0 : pt.aim + Math.PI / 2);
      else {
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.time * 8);
        ctx.strokeStyle = '#ff5a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, pt.r * 0.75, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (pt.flash > 0) {
        ctx.globalAlpha = 0.6;
        ctx.drawImage(glowSprite('255,255,255', 32), x - pt.r, y - pt.r, pt.r * 2, pt.r * 2);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------------------------------------------------------------- HUD
  renderHUD(ctx) {
    const p = this.player;
    const g = ctx.createLinearGradient(0, 0, 0, 120);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, 120);

    // score (left)
    drawText(ctx, 'SCORE', 28, 24, { size: 15, align: 'left', color: '#ffcf5a', weight: 800 });
    drawText(ctx, pad8(this.score), 28, 54, { size: 32, align: 'left', font: MONO });
    // weapons panel under the score
    panel(ctx, 18, 80, 250, 62, { fill: 'rgba(5,10,20,0.45)', stroke: 'rgba(255,255,255,0.1)', r: 8 });
    const pip = (x, y, on, col) => {
      ctx.fillStyle = on ? col : 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y, 16, 9);
    };
    drawText(ctx, 'PWR', 30, 98, { size: 12, align: 'left', color: '#ff9a8a', weight: 800 });
    for (let i = 0; i < 5; i++) pip(66 + i * 19, 93, i < p.power, '#ff5a4a');
    drawText(ctx, 'MSL', 30, 122, { size: 12, align: 'left', color: '#8affa0', weight: 800 });
    for (let i = 0; i < 3; i++) pip(66 + i * 19, 117, i < p.missile, '#3fd46a');
    for (let i = 0; i < Math.min(p.bombs, 5); i++) drawSprite(ctx, pickupSprite('B'), 176 + i * 18, 110, 0, 0.55, 0.55);

    // hi-score + lives (right)
    drawText(ctx, 'HI-SCORE', VIEW_W - 28, 24, { size: 15, align: 'right', color: '#ff8a5a', weight: 800 });
    drawText(ctx, pad8(this.hiscore), VIEW_W - 28, 54, { size: 32, align: 'right', font: MONO });
    const life = aircraftSprite(this.ac.shape, 30);
    const shown = Math.max(0, Math.min(this.lives, 6));
    for (let i = 0; i < shown; i++) drawSprite(ctx, life, VIEW_W - 44 - i * 30, 96);
    if (this.lives > 6) drawText(ctx, `+${this.lives - 6}`, VIEW_W - 44 - 6 * 30, 96, { size: 15, font: MONO });

    // pause button
    if (this.state === 'playing' || this.state === 'paused') {
      ctx.beginPath();
      ctx.arc(VIEW_W - 50, 150, 24, 0, TAU);
      ctx.fillStyle = 'rgba(8,16,30,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(VIEW_W - 58, 140, 5, 20);
      ctx.fillRect(VIEW_W - 47, 140, 5, 20);
    }

    this.renderObjective(ctx);
    this.renderThrottle(ctx);
    this.renderTargetMarkers(ctx);

    if (this.input.scheme === 'touch' && this.state === 'playing') {
      const btn = (x, y, r, label, sub, on, col) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fillStyle = on ? `rgba(${col},0.35)` : `rgba(${col},0.15)`;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(${col},0.85)`;
        ctx.stroke();
        drawText(ctx, label, x, y - (sub ? 10 : 0), { size: 22, weight: 900, color: '#fff3d6' });
        if (sub) drawText(ctx, sub, x, y + 18, { size: 18, weight: 800, font: MONO });
      };
      btn(VIEW_W - 120, VIEW_H - 130, 74, 'STRIKE', `x${p.bombs}`, false, p.bombs > 0 ? '255,200,70' : '150,150,150');
      btn(120, VIEW_H - 300, 70, 'BOOST', null, this.input.held('boost'), '255,140,60');
      btn(120, VIEW_H - 120, 70, 'BRAKE', null, this.input.held('brake'), '120,190,255');
    }

    const b = this.boss;
    if (b && !b.dying) {
      const total = Math.max(0, b.hp) + b.parts.reduce((s, pt) => s + Math.max(0, pt.hp), 0);
      const frac = total / b.totalMax;
      const w = 900, x = VIEW_W / 2 - w / 2, y = 168;
      drawText(ctx, b.def.name, x, y - 12, { size: 14, align: 'left', color: '#ffb3a0', weight: 800 });
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = frac > 0.5 ? '#ff9a3a' : frac > 0.25 ? '#ff6a3a' : '#ff2f2f';
      ctx.fillRect(x, y, w * frac, 10);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, 10);
    }

    if (Math.floor(this.time * 8) % 2 === 0) {
      for (const e of this.enemies) {
        if (e.beh === 'behind' && e.wait > 0) {
          ctx.fillStyle = '#ff3b3b';
          ctx.beginPath();
          ctx.moveTo(e.x, VIEW_H - 80);
          ctx.lineTo(e.x - 16, VIEW_H - 52);
          ctx.lineTo(e.x + 16, VIEW_H - 52);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    this.renderBanner(ctx);
  }

  // Objective: targets remaining, ETA countdown, route progress.
  renderObjective(ctx) {
    const st = this.stage;
    const cx = VIEW_W / 2;
    const left = this.targetsTotal - this.targetsDown;
    const urgent = this.eta < 25 && this.phase !== 'clear';
    const flash = urgent && Math.floor(this.time * 4) % 2 === 0;
    panel(ctx, cx - 330, 10, 660, 100, { fill: 'rgba(5,10,20,0.5)', stroke: urgent ? 'rgba(255,90,60,0.8)' : 'rgba(255,255,255,0.14)', r: 10 });
    drawText(ctx, `${st.targetLabel}  ${this.targetsDown} / ${this.targetsTotal}`, cx - 310, 34, { size: 18, align: 'left', weight: 900, color: left ? '#ffcf3a' : '#8affa0' });
    drawText(ctx, `→ ${st.destination}`, cx + 310, 34, { size: 15, align: 'right', weight: 800, color: '#cfe0ee' });
    drawText(ctx, 'ETA', cx - 54, 70, { size: 15, align: 'right', weight: 800, color: '#ff9a7a' });
    drawText(ctx, fmtTime(this.eta), cx - 44, 70, { size: 34, align: 'left', font: MONO, color: flash ? '#ff4a3a' : urgent ? '#ffb0a0' : '#ffffff' });
    // route progress: distance flown toward the boss / destination
    const prog = clamp(this.stageDist / st.bossAt, 0, 1);
    const x0 = cx - 310, w = 620, y = 96;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x0, y, w, 4);
    ctx.fillStyle = '#7fc6ff';
    ctx.fillRect(x0, y, w * prog, 4);
    drawSprite(ctx, aircraftSprite(this.ac.shape, 22), x0 + w * prog, y + 1, Math.PI / 2);
    ctx.fillStyle = '#ff5a3a';
    ctx.fillRect(x0 + w - 3, y - 6, 6, 16);
  }

  renderThrottle(ctx) {
    const p = this.player;
    const w = 380, h = 54, x = VIEW_W / 2 - w / 2, y = VIEW_H - h - 18;
    panel(ctx, x, y, w, h, { fill: 'rgba(5,10,20,0.5)', stroke: 'rgba(255,255,255,0.14)', r: 10 });
    const t = this.throttle;
    const mode = p.burnout ? 'OVERHEAT' : t > 1.2 ? 'AFTERBURNER' : t < 0.8 ? 'AIR BRAKE' : 'CRUISE';
    const col = p.burnout ? '#ff6a4a' : t > 1.2 ? '#ffb347' : t < 0.8 ? '#8fd0ff' : '#dfe8f0';
    drawText(ctx, mode, x + 16, y + 18, { size: 15, align: 'left', weight: 900, color: col });
    drawText(ctx, `${Math.round(t * 100)}%`, x + w - 16, y + 18, { size: 15, align: 'right', weight: 800, font: MONO, color: col });
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x + 16, y + 34, w - 32, 10);
    ctx.fillStyle = p.burnout ? '#ff6a4a' : p.fuel < 0.25 ? '#ff9a3a' : '#ffb347';
    ctx.fillRect(x + 16, y + 34, (w - 32) * p.fuel, 10);
  }

  // Arrows at the screen edge for chase targets that are ahead (above) or behind (below).
  renderTargetMarkers(ctx) {
    const blink = 0.65 + 0.35 * Math.sin(this.time * 7);
    for (const e of this.enemies) {
      if (!e.def.priority || e.dead) continue;
      const above = e.y < TOP_LIMIT + 10, below = e.y > VIEW_H + 10;
      if (!above && !below) continue;
      const x = clamp(e.x, 60, VIEW_W - 60);
      const y = above ? 210 : VIEW_H - 110;
      const dist = Math.round((above ? TOP_LIMIT - e.y : e.y - VIEW_H) * 3);
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      const d = above ? -1 : 1;
      ctx.moveTo(x, y + d * 26);
      ctx.lineTo(x - 18, y);
      ctx.lineTo(x + 18, y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      drawText(ctx, `${dist} m`, x, y - d * 18, { size: 15, weight: 800, font: MONO, color: '#ffe7a6' });
      drawText(ctx, above ? 'BOOST' : 'BRAKE', x, y - d * 38, { size: 12, weight: 900, color: above ? '#ffb347' : '#8fd0ff' });
    }
  }

  renderBanner(ctx) {
    const cy = VIEW_H / 2;
    if (this.phase === 'warning' && this.state === 'playing') {
      const a = 0.5 + 0.5 * Math.sin(this.phaseT * 9);
      ctx.fillStyle = `rgba(190,15,15,${0.22 + a * 0.2})`;
      ctx.fillRect(0, cy - 70, VIEW_W, 140);
      ctx.fillStyle = 'rgba(255,220,60,0.8)';
      for (let x = -40 + ((this.phaseT * 80) % 40); x < VIEW_W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, cy - 70); ctx.lineTo(x + 20, cy - 70); ctx.lineTo(x + 10, cy - 62); ctx.lineTo(x - 10, cy - 62);
        ctx.moveTo(x, cy + 62); ctx.lineTo(x + 20, cy + 62); ctx.lineTo(x + 10, cy + 70); ctx.lineTo(x - 10, cy + 70);
        ctx.fill();
      }
      drawText(ctx, 'WARNING', VIEW_W / 2, cy - 10, { size: 72, weight: 900, color: `rgba(255,${80 + a * 80},${60 + a * 40},1)`, italic: true });
      drawText(ctx, 'HEAVY TARGET APPROACHING', VIEW_W / 2, cy + 40, { size: 18, weight: 800, color: '#ffe0d0' });
    }
    if (this.phase === 'failed') {
      const a = clamp(this.phaseT * 2, 0, 1);
      ctx.fillStyle = `rgba(80,0,0,${0.45 * a})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawText(ctx, 'MISSION FAILED', VIEW_W / 2, cy - 40, { size: 80, weight: 900, italic: true, color: '#ff5a3a', alpha: a });
      drawText(ctx, `The ${this.stage.targetLabel.toLowerCase()} reached the ${this.stage.destination.toLowerCase()}`, VIEW_W / 2, cy + 30, { size: 24, weight: 800, alpha: a });
      drawText(ctx, this.lives > 0 ? 'Retrying the stage — it costs a jet' : 'Out of jets', VIEW_W / 2, cy + 70, { size: 18, weight: 700, color: '#ffb0a0', alpha: a });
    }
    const bn = this.banner;
    if (bn) {
      const a = clamp(Math.min(bn.t * 3, (bn.dur - bn.t) * 3), 0, 1);
      if (bn.kind === 'stage') {
        drawText(ctx, bn.title, VIEW_W / 2, VIEW_H * 0.34, { size: 52, weight: 900, italic: true, color: '#ffd36a', alpha: a });
        drawText(ctx, bn.sub, VIEW_W / 2, VIEW_H * 0.34 + 56, { size: 28, weight: 800, color: '#e6eef5', alpha: a });
        drawText(ctx, bn.line, VIEW_W / 2, VIEW_H * 0.34 + 100, { size: 20, weight: 700, color: '#ffcf9a', alpha: a });
      } else if (bn.kind === 'boss') {
        drawText(ctx, bn.title, VIEW_W / 2, 214, { size: 22, weight: 900, color: '#ff9a7a', alpha: a });
      } else if (bn.kind === 'alert') {
        drawText(ctx, bn.title, VIEW_W / 2, VIEW_H * 0.34, { size: 44, weight: 900, italic: true, color: '#ffcf3a', alpha: a });
        drawText(ctx, bn.sub, VIEW_W / 2, VIEW_H * 0.34 + 50, { size: 20, weight: 700, alpha: a });
      }
    }
    if (this.phase === 'clear' && this.clearInfo && this.phaseT > 0.8) {
      const a = clamp((this.phaseT - 0.8) * 2.5, 0, 1) * clamp((7.2 - this.phaseT) * 2, 0, 1);
      const w = 720, x = VIEW_W / 2 - w / 2, y = 330;
      ctx.globalAlpha = a;
      panel(ctx, x, y, w, 290, { r: 14 });
      ctx.globalAlpha = 1;
      drawText(ctx, 'MISSION COMPLETE', VIEW_W / 2, y + 50, { size: 40, weight: 900, italic: true, color: '#ffd36a', alpha: a });
      const rows = [
        ['STAGE BONUS', this.clearInfo.stage],
        [`TIME BONUS  (${Math.floor(Math.max(0, this.eta))} s x 300)`, this.clearInfo.time],
        [`STRIKE BONUS  (${this.player.bombs} x 3000)`, this.clearInfo.bombs],
      ];
      rows.forEach(([label, v], i) => {
        drawText(ctx, label, x + 50, y + 115 + i * 40, { size: 20, align: 'left', alpha: a });
        drawText(ctx, String(v), x + w - 50, y + 115 + i * 40, { size: 22, align: 'right', font: MONO, alpha: a });
      });
      drawText(ctx, `SCORE  ${pad8(this.score)}`, VIEW_W / 2, y + 255, { size: 24, font: MONO, color: '#ffe7a6', alpha: a });
    }
  }

  // ---------------------------------------------------------------- screens
  dim(ctx, a = 0.55) {
    ctx.fillStyle = `rgba(2,6,14,${a})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  drawLogo(ctx, y) {
    ctx.save();
    ctx.translate(VIEW_W / 2, y);
    ctx.transform(1, 0, -0.2, 1, 0, 0);
    ctx.strokeStyle = 'rgba(255,170,60,0.55)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const yy = -50 + i * 20;
      ctx.beginPath();
      ctx.moveTo(-620, yy); ctx.lineTo(-440 + i * 8, yy);
      ctx.moveTo(440 - i * 8, yy); ctx.lineTo(620, yy);
      ctx.stroke();
    }
    ctx.font = `900 150px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const g = ctx.createLinearGradient(0, -75, 0, 65);
    g.addColorStop(0, '#fff6d0');
    g.addColorStop(0.45, '#ffb52e');
    g.addColorStop(0.55, '#e8641c');
    g.addColorStop(1, '#8a1e0c');
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#0b0f18';
    ctx.strokeText(GAME_TITLE, 0, 0);
    ctx.fillStyle = g;
    ctx.fillText(GAME_TITLE, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.letterSpacing = '14px';
    drawText(ctx, GAME_SUBTITLE, VIEW_W / 2 + 7, y + 106, { size: 32, color: '#d6e4f0', weight: 800 });
    ctx.restore();
  }

  helpLines() {
    const af = this.settings.autoFire;
    switch (this.input.scheme) {
      case 'touch':
        return ['DRAG ANYWHERE to fly · fire is automatic · hold BOOST / BRAKE to change speed', 'Tap STRIKE to bomb · catch the marked targets before the ETA runs out'];
      case 'keyboard':
        return [`ARROWS / WASD fly · ${af ? 'auto-fire ON' : 'Z fire'} · SHIFT / E afterburner · Q / C air brake · X / SPACE strike`, 'P pause · M mute · F fullscreen · catch the marked targets before the ETA runs out'];
      case 'gamepad':
        return [`STICK fly · ${af ? 'auto-fire ON' : 'A fire'} · RT afterburner · LT air brake · B strike`, 'START pause · catch the marked targets before the ETA runs out'];
      default:
        return ['MOUSE flies the jet · fire is automatic · HOLD LEFT afterburner · HOLD RIGHT air brake · MIDDLE / SPACE strike', 'Keyboard & gamepad also work · F fullscreen · M mute · catch the marked targets before the ETA runs out'];
    }
  }

  renderTitle(ctx) {
    const t = this.time;
    const cycle = (t * 90) % (VIEW_H + 800);
    const baseY = VIEW_H + 250 - cycle;
    const form = [[0, 0], [-80, 70], [80, 70], [-160, 140]];
    AIRCRAFT.forEach((a, i) => {
      const [dx, dy] = form[i];
      const x = VIEW_W / 2 + dx + Math.sin(t * 0.8 + i) * 6, y = baseY + dy;
      ctx.globalAlpha = 0.28;
      this.renderShadow(ctx, a.shape, a.len, x, y, 0, 1);
      ctx.globalAlpha = 1;
      this.renderFlames(ctx, a.shape, a.len, x, y, 0, 1, 1);
      drawSprite(ctx, aircraftSprite(a.shape, a.len, { sweep: 1 }), x, y);
    });
    this.dim(ctx, 0.3);
    this.drawLogo(ctx, 300);
    this.titleMenu.render(ctx, t);
    drawText(ctx, `HI-SCORE  ${pad8(this.hiscore)}`, VIEW_W / 2, 885, { size: 24, font: MONO, color: '#ffcf5a' });
    this.helpLines().forEach((l, i) => drawText(ctx, l, VIEW_W / 2, 950 + i * 30, { size: 18, color: '#c3d0dc', weight: 600 }));
    drawText(ctx, 'Original fan game · real-world aircraft types · not affiliated with any film or game studio', VIEW_W / 2, VIEW_H - 18, { size: 13, color: 'rgba(200,210,220,0.55)', weight: 500, shadow: false });
  }

  renderSelect(ctx) {
    this.dim(ctx, 0.55);
    drawText(ctx, 'SELECT YOUR AIRCRAFT', VIEW_W / 2, 92, { size: 40, weight: 900, italic: true, color: '#ffd36a' });
    const br = this.backRect();
    panel(ctx, br.x, br.y, br.w, br.h, { r: 8 });
    drawText(ctx, '‹ BACK', br.x + br.w / 2, br.y + br.h / 2 + 1, { size: 20, weight: 800 });

    AIRCRAFT.forEach((a, i) => {
      const r = this.cardRect(i), sel = i === this.selected;
      panel(ctx, r.x, r.y, r.w, r.h, {
        fill: sel ? 'rgba(36,58,92,0.88)' : 'rgba(8,16,30,0.78)',
        stroke: sel ? `rgba(255,201,74,${0.75 + Math.sin(this.time * 5) * 0.25})` : 'rgba(255,255,255,0.18)',
        lw: sel ? 3.5 : 1.5,
        r: 14,
      });
      const L = Math.round(a.len * 2.2);
      const sweep = a.sweep ? (sel ? (Math.sin(this.time * 1.3) > 0 ? 1 : 0) : 0.5) : 0.5;
      const bob = sel ? Math.sin(this.time * 3) * 5 : 0;
      const cx = r.x + r.w / 2, cy = r.y + 185 + bob;
      ctx.globalAlpha = 0.3;
      drawSprite(ctx, aircraftSprite(a.shape, L, { sweep, silhouette: '#000' }), cx + 18, cy + 28, 0, 0.8, 0.8);
      ctx.globalAlpha = 1;
      if (sel) this.renderFlames(ctx, a.shape, L, cx, cy, 0, 1, 0.9);
      drawSprite(ctx, aircraftSprite(a.shape, L, { sweep }), cx, cy);
      drawText(ctx, a.name, cx, r.y + r.h - 58, { size: 22, weight: 900, color: sel ? '#ffffff' : '#cdd8e2' });
      drawText(ctx, a.role, cx, r.y + r.h - 28, { size: 15, weight: 700, color: '#8fc3e8' });
    });

    const a = AIRCRAFT[this.selected];
    const c0 = this.cardRect(0), c3 = this.cardRect(3);
    const px = c0.x, pw = c3.x + c3.w - c0.x, py = 630;
    panel(ctx, px, py, pw, 220, { r: 14 });
    const stats = [['SPEED', a.ratings.speed], ['POWER', a.ratings.power], ['SPREAD', a.ratings.spread], ['MISSILE', a.ratings.missile]];
    stats.forEach(([label, v], i) => {
      const y = py + 44 + i * 40;
      drawText(ctx, label, px + 40, y, { size: 17, align: 'left', weight: 800, color: '#9fb6c8' });
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = k < v ? '#ffb52e' : 'rgba(255,255,255,0.14)';
        ctx.fillRect(px + 160 + k * 34, y - 8, 28, 16);
      }
    });
    drawText(ctx, a.name, px + 420, py + 44, { size: 26, align: 'left', weight: 900 });
    ctx.font = `600 19px ${FONT}`;
    wrapText(ctx, a.desc, 640).forEach((l, i) => drawText(ctx, l, px + 420, py + 86 + i * 28, { size: 19, align: 'left', weight: 600, color: '#dfe8f0' }));
    drawText(ctx, a.weapons, px + 420, py + 160, { size: 18, align: 'left', weight: 700, color: '#ffd9a0' });
    drawText(ctx, 'Pick-ups:  P power  ·  M missiles  ·  B strike  ·  ★ medals', px + pw - 40, py + 196, { size: 15, align: 'right', weight: 600, color: '#9fb6c8' });

    const lr = this.launchRect();
    panel(ctx, lr.x, lr.y, lr.w, lr.h, { fill: 'rgba(230,110,20,0.9)', stroke: `rgba(255,230,160,${0.7 + Math.sin(this.time * 6) * 0.3})`, lw: 3, r: 12 });
    drawText(ctx, 'LAUNCH  ▶', lr.x + lr.w / 2, lr.y + lr.h / 2 + 1, { size: 32, weight: 900, italic: true });
    drawText(ctx, '◀ ▶ choose  ·  ENTER / click to launch', VIEW_W / 2, 990, { size: 16, weight: 600, color: '#9fb6c8' });
  }

  renderOptions(ctx) {
    this.dim(ctx, 0.62);
    drawText(ctx, 'OPTIONS', VIEW_W / 2, 210, { size: 48, weight: 900, italic: true, color: '#ffd36a' });
    this.optionsMenu.render(ctx, this.time);
    drawText(ctx, 'Click / tap or use ◀ ▶ to change a setting', VIEW_W / 2, 850, { size: 18, color: '#b9c7d3', weight: 600 });
  }

  renderPause(ctx) {
    this.dim(ctx, 0.6);
    drawText(ctx, 'PAUSED', VIEW_W / 2, 400, { size: 64, weight: 900, italic: true, color: '#ffd36a' });
    this.pauseMenu.render(ctx, this.time);
    this.helpLines().forEach((l, i) => drawText(ctx, l, VIEW_W / 2, 820 + i * 30, { size: 18, color: '#c3d0dc', weight: 600 }));
  }

  renderGameOver(ctx) {
    this.dim(ctx, 0.62);
    drawText(ctx, this.stageFailed ? 'MISSION FAILED' : 'GAME OVER', VIEW_W / 2, 330, { size: 72, weight: 900, italic: true, color: '#ff7a5a' });
    drawText(ctx, 'CONTINUE?', VIEW_W / 2, 440, { size: 40, weight: 900, color: '#ffd36a' });
    drawText(ctx, String(Math.max(0, Math.ceil(this.continueT))), VIEW_W / 2, 540, { size: 110, weight: 900, font: MONO });
    const how = this.input.scheme === 'touch' ? 'TAP' : this.input.scheme === 'mouse' ? 'CLICK' : 'PRESS ENTER / A';
    drawText(ctx, `${how} TO CONTINUE`, VIEW_W / 2, 640, { size: 24, weight: 800, color: '#e6eef5', alpha: 0.6 + 0.4 * Math.sin(this.time * 5) });
    drawText(ctx, `FINAL SCORE  ${pad8(this.score)}`, VIEW_W / 2, 720, { size: 24, font: MONO, color: '#ffe7a6' });
    drawText(ctx, this.stageFailed ? 'Continuing restarts the stage and resets your score' : 'Continuing resets your score', VIEW_W / 2, 762, { size: 17, color: '#9fb6c8', weight: 600 });
  }
}
