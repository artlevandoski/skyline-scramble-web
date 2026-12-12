// The Channel, 1940 — game state machine, simulation, collisions, rendering and HUD.
// States: 'title' -> 'briefing' -> 'play' <-> 'paused' -> 'over' -> 'play' (restart) or 'title'.
// Play is endless: waves keep coming, each harder, until London falls or the last aircraft is lost.
import { VIEW, LONDON_LINE, PLAYER, SPECIAL, DESTINATION, DIFFICULTY, ENEMIES, ENEMY_BULLET_SPEED, WAVES, EXTRA_LIVES, MUSIC, ATTRACT, SCROLL } from './tuning.js';
import { buildWave } from './waves.js';
import { World } from './world.js';
import { planeSprite, blit, tracer, enemyBullet, lifeIcon, bombSprite } from './art.js';
import { FX } from '../engine/fx.js';
import { sidePanel } from './bezel.js';
import { label, fitLabel, wrap, plate, keycap } from './ui.js';
import { renderTitle, renderPause, renderBriefing, renderAttract } from './screens.js';
import { renderTitleBackdrop } from './title-backdrop.js';
import { pilotPortrait, PORTRAIT_W, PORTRAIT_H } from './pilot-portrait.js';
import { clamp, rand, compact, angleDiff, approach } from '../engine/util.js';
import { FONT, MONO } from '../config.js';

const W = VIEW.w, H = VIEW.h;
const PLAYER_LEN = 88;
const PLAYER_TOP = 140, PLAYER_BOTTOM = LONDON_LINE - 72;
const HI_KEY = 'channel1940:endless-hi'; // endless scores are kept apart from the old two-minute mission's
const MUTE_KEY = 'channel1940:muted';
const OPT_KEY = 'channel1940:options';
const SCORES_KEY = 'channel1940:endless-scores'; // rows: { i: initials, s: score, w: wave reached }
const TABLE_SIZE = 10;
// starter table so the attract screen is never empty; real runs push these out
const DEFAULT_SCORES = [
  ['ACE', 100000, 10], ['RAF', 80000, 8], ['SKY', 60000, 6], ['DOV', 45000, 5], ['HRN', 32000, 5],
  ['BIG', 22000, 4], ['BEN', 15000, 3], ['TOM', 10000, 3], ['SPT', 6000, 2], ['MKI', 3000, 1],
].map(([i, s, w]) => ({ i, s, w }));
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Pilot callout timing (seconds): the pilot appears, then speaks, then lingers and leaves.
const CALL = { fadeIn: 0.5, lead: 2.5, after: 2.5, fadeOut: 0.5 };
const readTime = (text) => Math.max(3.2, 1.4 + text.length * 0.06); // long enough to read the line
const WAVE_MSG = 3; // seconds the large wave title stays up
const VOL_DEFAULT = 7; // slider position that plays at the tuned base volume (0..10)
const IMPACT_Y = 1004; // where bombs burst on the London skyline
const SHADOW = { dx: 26, dy: 40 }; // shadow offset per unit of altitude (sun upper-left)

// Tells the host page what is happening; web/leaderboard.js listens. Harmless when nothing does.
const emit = (name, detail) => window.dispatchEvent(new CustomEvent('skyline:' + name, { detail }));

export class Game {
  constructor({ input, audio, platform, display }) {
    this.input = input;
    this.display = display;
    this.audio = audio;
    this.platform = platform;
    this.world = new World();
    this.fx = new FX();
    this.scores = platform.storage.get(SCORES_KEY, null) || DEFAULT_SCORES.slice();
    this.hi = Math.max(platform.storage.get(HI_KEY, 0), this.scores[0] ? this.scores[0].s : 0);
    this.entry = null; // initials entry after a run: { letters, slot, rank, done }
    this.idleT = 0;
    this.attractT = 0;
    this.toastMsg = null;
    this.time = 0; // real time, for blinking UI
    if (platform.storage.get(MUTE_KEY, false)) audio.toggleMute();
    this.opts = { music: VOL_DEFAULT, sfx: VOL_DEFAULT, shake: true, ...platform.storage.get(OPT_KEY, {}) };
    this.audio.setVolumes(this.opts.music / VOL_DEFAULT, this.opts.sfx / VOL_DEFAULT);
    this.page = null; // null | 'options' | 'controls' (sub-pages of the title and pause menus)
    this.menuIndex = 0;
    this.menuRects = [];
    this.briefT = 0;
    pilotPortrait(); // preload so the first callout fades in cleanly
    input.onConnect = (id) => this.toast(id ? `CONTROLLER CONNECTED — ${shortPadName(id)}` : 'CONTROLLER DISCONNECTED');
    this.toTitle();
  }

  newGame() {
    this.world.reset();
    this.fx.clear();
    this.player = {
      x: W / 2, y: PLAYER_BOTTOM - 90, vx: 0, vy: 0, bank: 0,
      alive: true, invuln: 1.5, respawnT: 0,
      fireT: 0, gun: 0,
    };
    this.enemies = [];
    this.pending = [];
    this.bullets = [];
    this.eBullets = [];
    this.sweep = null;
    this.score = 0;
    this.lives = PLAYER.lives;
    this.london = DESTINATION.health;
    this.specials = SPECIAL.start;
    this.nextAward = SPECIAL.awardEvery;
    this.livesEarned = 0; // extra aircraft earned by score so far
    this.wave = 0; // step() starts wave 1 (see _startWave)
    this.plan = null; // the wave in progress, from buildWave()
    this.waveT = 0; // seconds since this wave started
    this.waveIdx = 0; // next entry of plan.events
    this.waveThrough = 0; // raiders that reached London this wave
    this.clearT = 0; // > 0: wave beaten, counting down to the next one
    this.waveMsg = null; // large on-screen wave title
    this.bannerMsg = null;
    this.ending = null;
    this.endT = 0;
    this.stats = { kills: 0, bombersDown: 0, through: 0, held: 0 };
    this.londonHitT = 0;
    this.strikes = []; // bombs falling on London after a raider crosses the line
    this.callout = null; // the pilot appears, speaks the line, then leaves
    this.channelSeen = false;
  }

  // ======================================================================== update
  update(dt) {
    const e = this.input.e;
    this.time += dt;
    // while initials are being typed, M and F are letters, not shortcuts
    const typing = this.entry && !this.entry.done && this.state === 'over';
    if (e.mute && !typing) this.toast(this.toggleMute() ? 'SOUND OFF' : 'SOUND ON');
    if (e.fullscreen && !typing) this.platform.toggleFullscreen();
    if (this.toastMsg) {
      this.toastMsg.t += dt;
      if (this.toastMsg.t > 2.6) this.toastMsg = null;
    }

    switch (this.state) {
      case 'title':
        this.world.update(dt);
        this._menuUpdate();
        // left alone long enough: run the attract demo with the high-score table
        if (e.any || e.click || e.up || e.down || e.left || e.right || this.input.pointer.moved) this.idleT = 0;
        else this.idleT += dt;
        if (!this.page && this.idleT > ATTRACT.idle) this.startAttract();
        break;
      case 'attract':
        this.attractT += dt;
        if (e.any || e.click || this.ending || this.attractT > ATTRACT.length) {
          this.toTitle();
          break;
        }
        this.step(dt);
        break;
      case 'briefing':
        this.briefT += dt;
        this.world.update(dt);
        if (e.back) this.toTitle();
        else if (this.briefT > 0.4 && (e.confirm || e.click)) this.start();
        break;
      case 'play':
        if (e.pause) {
          this.state = 'paused';
          this.page = null;
          this.menuIndex = 0;
          this.audio.stopEngine();
          this.audio.play('select');
          break;
        }
        this.step(dt);
        break;
      case 'paused':
        if (!this.page && (e.pause || e.back)) this.resume();
        else if (this.page && e.pause && !e.back) this.closePage();
        else this._menuUpdate();
        break;
      case 'over':
        this.endT += dt;
        this.world.update(dt);
        this.fx.update(dt);
        if (!this.reported && this.endT > 1.2 && (!this.entry || this.entry.done)) {
          this.reported = true;
          emit('runend', { score: this.score, wave: this.wave, initials: this.entry ? this.entry.letters.join('') : '' });
        }
        if (this.endT > 1.2) {
          if (this.entry && !this.entry.done) this._entryUpdate();
          else if (this.entry && this.endT - this.entry.doneT < 0.4) break;
          else if (e.confirm || e.restart || e.click) this.start();
          else if (e.quit || e.back) this.toTitle();
        }
        break;
    }
    this.audio.setTrackLevel(this.state === 'paused' ? MUSIC.pausedLevel : 1);
    // keep the engine drone in step with the game state
    if (this.state === 'play' && this.player.alive && !this.ending) {
      this.audio.startEngine();
    } else this.audio.stopEngine();
  }

  start() {
    this.audio.unlock(); // starting a level always counts as interaction: music on
    this.newGame();
    this.audio.quiet = false;
    this.state = 'play';
    this.audio.play('start');
    this.audio.restartTrack();
    emit('runstart');
  }

  toTitle() {
    this.newGame();
    this.world.dist = 3000; // open sea behind the title, past the Dover cliffs
    this.state = 'title';
    this.audio.quiet = false;
    this.idleT = 0;
    this.page = null;
    this.menuIndex = 0;
    emit('menu');
  }

  // Attract mode: the game flies itself (silently) under the high-score table.
  startAttract() {
    this.newGame();
    this.wave = ATTRACT.wave - 1; // skip ahead to a busier wave
    this.state = 'attract';
    this.attractT = 0;
    this.audio.quiet = true;
  }

  // Bare cabinet sides on the menu screens, full HUD / recognition panels elsewhere.
  bezelMode() {
    return this.state === 'title' || this.state === 'attract' ? 'empty' : 'full';
  }

  _flight() {
    if (this.state === 'attract') return demoPilot(this);
    const f = this.input.flight();
    // the guns fire by themselves, but rest while the sky is empty between waves
    if (this.enemies.some((e) => !e.through && e.y > -40)) f.fire = true;
    return f;
  }

  _specialPressed() {
    if (this.state !== 'attract') return this.input.e.special;
    return this.enemies.filter((e) => e.type === 'he111' && e.y > 500 && !e.through).length >= 2;
  }

  // ---- initials entry: arrows / D-pad pick letters, or type them; Enter / A confirms
  _entryUpdate() {
    const en = this.entry, e = this.input.e;
    if (e.chars.length) {
      for (const ch of e.chars) {
        en.letters[en.slot] = ch;
        if (en.slot < 2) en.slot++;
      }
      this.audio.play('select');
      if (e.confirm && en.letters[en.slot]) this._submitIfLast(en);
      return; // typed letters (incl. W/A/S/D) are not navigation
    }
    const cur = en.letters[en.slot];
    if (e.up || e.down) {
      const at = LETTERS.indexOf(cur);
      // from a blank slot, up starts at A and down at Z
      en.letters[en.slot] = at < 0 ? (e.up ? 'A' : 'Z') : LETTERS[(at + (e.up ? 1 : -1) + LETTERS.length) % LETTERS.length];
      this.audio.play('select');
    }
    if (e.left && en.slot > 0) en.slot--;
    if (e.right && en.slot < 2 && cur) en.slot++;
    if (e.back) {
      // Backspace / B: clear this letter, or step back and clear the previous one
      if (cur) en.letters[en.slot] = '';
      else if (en.slot > 0) { en.slot--; en.letters[en.slot] = ''; }
    }
    if ((e.confirm || e.click) && en.letters[en.slot]) this._submitIfLast(en, true);
  }

  // Enter on the last letter submits; on an earlier letter it moves to the next one.
  _submitIfLast(en, advance = false) {
    if (en.slot < 2) {
      if (advance) { en.slot++; this.audio.play('select'); }
    } else this._submitEntry();
  }

  _submitEntry() {
    const en = this.entry, name = en.letters.map((l) => l || ' ').join('').trimEnd() || '???';
    this.scores.splice(en.rank, 0, { i: name, s: this.score, w: this.wave });
    this.scores.length = Math.min(this.scores.length, TABLE_SIZE);
    this.platform.storage.set(SCORES_KEY, this.scores);
    this.hi = Math.max(this.hi, this.scores[0].s);
    this.platform.storage.set(HI_KEY, this.hi);
    en.done = true;
    en.doneT = this.endT;
    this.audio.play('oneUp');
  }

  openBriefing() {
    this.newGame(); // mission starts over the Dover cliffs, visible behind the briefing
    this.state = 'briefing';
    this.briefT = 0;
  }

  resume() {
    this.state = 'play';
    this.page = null;
    this.audio.play('select');
  }

  openPage(page) {
    this.page = page;
    this.menuIndex = 0;
  }

  closePage() {
    const back = { options: 2, controls: 3 }[this.page];
    this.page = null;
    this.menuIndex = this.state === 'paused' ? back : back - 1;
  }

  setOpt(key, value) {
    this.opts[key] = value;
    this.platform.storage.set(OPT_KEY, this.opts);
    this.audio.setVolumes(this.opts.music / VOL_DEFAULT, this.opts.sfx / VOL_DEFAULT);
  }

  toggleMute() {
    const m = this.audio.toggleMute();
    this.platform.storage.set(MUTE_KEY, m);
    return m;
  }

  // Menu items for whatever menu is on screen.
  // { label, action?() , adjust?(dir), value?(): string, slider?(): 0..10 }
  _currentItems() {
    const o = this.opts;
    if (this.page === 'options') {
      return [
        { label: 'MUSIC VOLUME', slider: () => o.music, adjust: (d) => this.setOpt('music', clamp(o.music + d, 0, 10)) },
        { label: 'EFFECTS VOLUME', slider: () => o.sfx, adjust: (d) => this.setOpt('sfx', clamp(o.sfx + d, 0, 10)) },
        { label: 'SOUND', value: () => (this.audio.muted ? 'OFF' : 'ON'), adjust: () => this.toggleMute() },
        { label: 'SCREEN SHAKE', value: () => (o.shake ? 'ON' : 'OFF'), adjust: () => this.setOpt('shake', !o.shake) },
        { label: 'FULLSCREEN', value: () => (this.platform.isFullscreen() ? 'ON' : 'OFF'), adjust: () => this.platform.toggleFullscreen() },
        { label: 'BACK', action: () => this.closePage() },
      ];
    }
    if (this.page === 'controls') return [{ label: 'BACK', action: () => this.closePage() }];
    if (this.state === 'paused') {
      return [
        { label: 'RESUME', action: () => this.resume() },
        { label: 'RESTART MISSION', action: () => this.start() },
        { label: 'OPTIONS', action: () => this.openPage('options') },
        { label: 'CONTROLS', action: () => this.openPage('controls') },
        { label: 'QUIT TO TITLE', action: () => this.toTitle() },
      ];
    }
    return [
      { label: 'START MISSION', action: () => this.openBriefing() },
      { label: 'OPTIONS', action: () => this.openPage('options') },
      { label: 'CONTROLS', action: () => this.openPage('controls') },
    ];
  }

  // Keyboard / controller / mouse navigation for the menu on screen.
  _menuUpdate() {
    const e = this.input.e, pt = this.input.pointer;
    const items = this._currentItems(), n = items.length;
    let i = clamp(this.menuIndex, 0, n - 1);
    let hovered = -1;
    this.menuRects.forEach((r, k) => {
      if (k < n && pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) hovered = k;
    });
    if (pt.moved && hovered >= 0 && hovered !== i) { i = hovered; this.audio.play('select'); }
    if (e.up) { i = (i - 1 + n) % n; this.audio.play('select'); }
    if (e.down) { i = (i + 1) % n; this.audio.play('select'); }
    this.menuIndex = i;
    const it = items[i];
    if ((e.left || e.right) && it.adjust) { it.adjust(e.right ? 1 : -1); this.audio.play('select'); }
    const clicked = e.click && hovered === i;
    if (e.confirm || clicked) {
      if (it.action) { this.audio.play('confirm'); it.action(); }
      else if (it.adjust) {
        // clicking a slider: left part lowers, right part raises; toggles just flip
        const r = this.menuRects[i];
        it.adjust(clicked && it.slider && r && pt.x < r.x + r.w * 0.72 ? -1 : 1);
        this.audio.play('select');
      }
    } else if (e.back && this.page) this.closePage();
  }

  autoPause() {
    if (this.state === 'play') this.state = 'paused';
    this.audio.stopEngine();
  }

  step(dt) {
    // --- waves
    if (!this.plan) this._startWave(this.wave + 1);
    this.waveT += dt * DIFFICULTY.spawnRate;
    const events = this.plan.events;
    while (this.waveIdx < events.length && events[this.waveIdx].t <= this.waveT) events[this.waveIdx++].do(this);
    for (const p of this.pending) {
      p.t -= dt;
      if (p.t <= 0) this.spawn(p.type, p.o);
    }
    compact(this.pending, (p) => p.t > 0);
    if (this.bannerMsg) {
      this.bannerMsg.t += dt;
      if (this.bannerMsg.t > 4) this.bannerMsg = null;
    }
    if (this.waveMsg && (this.waveMsg.t += dt) > WAVE_MSG) this.waveMsg = null;

    this._updatePlayer(dt);
    this.world.update(dt);
    this._updateOpening(dt);
    this._updateEnemies(dt);
    this._updateBullets(dt);
    this._updateSweep(dt);
    this._updateStrikes(dt);
    this._collide();
    this.fx.update(dt);
    this.londonHitT = Math.max(0, this.londonHitT - dt);

    // --- lose, or on to the next wave
    if (!this.ending) {
      if (this.london <= 0) this.ending = { reason: 'london', t: 1.6 };
      else if (this.lives <= 0 && !this.player.alive) this.ending = { reason: 'shot', t: 1.8 };
      else if (this.clearT > 0) {
        this.clearT -= dt;
        if (this.clearT <= 0) this.plan = null; // the next step starts the next wave
      } else if (this.waveIdx >= events.length && !this.enemies.length && !this.pending.length && !this.strikes.length) this._waveCleared();
    } else {
      this.ending.t -= dt;
      if (this.ending.t <= 0) this._finish(this.ending.reason);
    }
  }

  _finish(reason) {
    this.callout = null; // any callout in progress gives way to the result
    this.audio.play('gameover');
    this.stats.reason = reason;
    this.stats.newHi = this.score > this.hi;
    // a score that makes the top ten gets an initials entry
    let rank = this.scores.findIndex((r) => this.score > r.s);
    if (rank < 0 && this.scores.length < TABLE_SIZE) rank = this.scores.length;
    this.entry = this.score > 0 && rank >= 0 && rank < TABLE_SIZE
      ? { letters: ['', '', ''], slot: 0, rank, done: false, doneT: 0 } // always blank: never someone else's initials
      : null;
    this.state = 'over';
    this.reported = false; // 'runend' not sent yet
    this.endT = 0;
    this.bannerMsg = null;
    this.waveMsg = null;
  }

  // ------------------------------------------------------------------------ waves
  _startWave(n) {
    this.wave = n;
    this.plan = buildWave(n);
    this.waveT = 0;
    this.waveIdx = 0;
    this.waveThrough = 0;
    this.clearT = 0;
    this.waveMsg = { title: `WAVE ${n}`, sub: this.plan.sub, color: this.plan.raid ? '#ff8a6a' : '#f3e6c0', t: 0 };
    if (this.plan.raid) this.audio.play('raid');
    else if (n > 1) this.audio.play('ready'); // wave 1 already has the mission-start sound
  }

  // Sky clear: pay the bonus, patch London up a little, and take a short breather.
  _waveCleared() {
    const n = this.wave, clean = !this.waveThrough;
    this.stats.held = n;
    this.clearT = WAVES.breather;
    const bonus = n * (WAVES.clearBonus + (clean ? WAVES.cleanBonus : 0));
    const before = this.london;
    this.london = Math.min(DESTINATION.health, before + WAVES.repair + (clean ? WAVES.cleanRepair : 0));
    const repaired = Math.round(this.london - before);
    if (repaired) this.world.repairLondon();
    if (this.london >= DESTINATION.health) this.world.fires.length = 0;
    let sub = `${clean ? 'Nothing got through' : 'Wave bonus'}  +${bonus}`;
    if (repaired) sub += `  ·  London repaired +${repaired}%`;
    this.waveMsg = { title: `WAVE ${n} HELD`, sub, color: '#7fdc6a', t: 0 };
    this.audio.play('clear');
    if (this.plan.raid) {
      this._awardLife();
      if (!this.callout) this._startCallout('Job well done!', 0.5);
    }
    if (clean) this._awardScramble();
    this._addPoints(bonus);
  }

  // +1 Scramble / aircraft, unless already holding the maximum
  _awardScramble() {
    if (this.specials >= SPECIAL.max) return;
    this.specials++;
    this._awardToast('SCRAMBLE');
  }

  _awardLife() {
    if (this.lives >= EXTRA_LIVES.max) return;
    this.lives++;
    this._awardToast('AIRCRAFT');
  }

  // Awards that land together (say, a clean raid) share one message: "+1 AIRCRAFT · +2 SCRAMBLES"
  _awardToast(what) {
    const m = this.toastMsg;
    const got = m && m.got && m.t < 0.5 ? m.got : {};
    got[what] = (got[what] || 0) + 1;
    this.toast(Object.entries(got).map(([k, n]) => `+${n} ${k}${n > 1 && k === 'SCRAMBLE' ? 'S' : ''}`).join(' · '));
    this.toastMsg.got = got;
    this.audio.play('oneUp');
  }

  banner(title, sub, sound) {
    this.bannerMsg = { title, sub, t: 0 };
    if (sound) this.audio.play(sound);
  }

  toast(text) {
    this.toastMsg = { text, t: 0 };
  }

  // ------------------------------------------------------------------------ player
  _updatePlayer(dt) {
    const p = this.player;
    const f = this.ending ? { vx: 0, vy: 0, fire: false } : this._flight();
    if (!p.alive) {
      if (this.lives > 0) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) {
          Object.assign(p, { alive: true, x: W / 2, y: PLAYER_BOTTOM - 90, vx: 0, vy: 0, invuln: PLAYER.invulnAfterRespawn });
          this.eBullets.length = 0;
        }
      }
      return;
    }
    p.invuln = Math.max(0, p.invuln - dt);
    // steering with a little inertia
    const speed = PLAYER.speed;
    const k = Math.min(1, PLAYER.accel * dt);
    p.vx += (f.vx * speed - p.vx) * k;
    p.vy += (f.vy * speed - p.vy) * k;
    p.x = clamp(p.x + p.vx * dt, 40, W - 40);
    p.y = clamp(p.y + p.vy * dt, PLAYER_TOP, PLAYER_BOTTOM);
    p.bank = approach(p.bank, clamp(p.vx / PLAYER.speed, -1, 1), dt * 6);
    // guns: eight Brownings, fired as alternating inner / outer pairs
    p.fireT -= dt;
    if (f.fire && p.fireT <= 0) {
      p.fireT = PLAYER.fireInterval;
      p.gun ^= 1;
      const off = p.gun ? 15 : 25;
      for (const s of [-1, 1]) {
        this.bullets.push({ x: p.x + s * off * (1 - Math.abs(p.bank) * 0.25), y: p.y - 18, vx: p.vx * 0.15 + s * 18, vy: -PLAYER.bulletSpeed });
      }
      this.audio.play('gun');
    }
    // special attack: "Scramble" — a friendly flight sweeps the screen
    if (this._specialPressed() && !this.ending) {
      if (this.specials > 0 && !this.sweep) {
        this.specials--;
        this.sweep = { t: 0, hit: new Set() };
        for (const b of this.eBullets) this.fx.sparks(b.x, b.y, 2, '255,160,120');
        this.eBullets.length = 0;
        this.fx.flash = 0.35;
        this.audio.play('special');
        this.banner('SCRAMBLE!', 'B Flight sweeping through.');
      } else if (!this.specials) this.toast('NO SCRAMBLES LEFT');
    }
  }

  _killPlayer() {
    const p = this.player;
    if (!p.alive || p.invuln > 0 || this.ending) return;
    p.alive = false;
    p.respawnT = 1.4;
    this.lives--;
    this.fx.explode(p.x, p.y, 2.2);
    this.fx.flash = 0.5;
    this.fx.flashColor = '255,120,80';
    this.audio.play('playerDie');
    this.platform.haptic(120);
  }

  // ------------------------------------------------------------------------ enemies
  spawn(type, o = {}) {
    if (o.delay) {
      this.pending.push({ t: o.delay, type, o: { ...o, delay: 0 } });
      return;
    }
    const def = ENEMIES[type];
    const mul = this.plan.mul; // this wave's difficulty
    const speedMul = DIFFICULTY.enemySpeed * mul.speed, maxHp = Math.round(def.hp * mul.hp);
    const e = { type, def, hp: maxHp, maxHp, x: 0, y: -80, heading: Math.PI / 2, speedMul, speed: def.speed * speedMul, turn: 0, t: 0, flash: 0, scale: 1, alt: 1, fireT: def.fireEvery ? rand(0.6, 1.2) * def.fireEvery : 0, through: false, seed: rand(0, 100) };
    if (type === 'bf109') {
      e.pattern = o.pattern || 'dive';
      e.phase = e.pattern;
      e.alt = 1.1;
      if (e.pattern === 'cross') {
        const left = o.side !== 'right';
        e.x = left ? -60 : W + 60;
        e.y = (o.y ?? 0.15) * H;
        e.heading = left ? -0.05 : Math.PI + 0.05;
        e.turnRate = left ? 0.18 : -0.18; // shallow arc: a strafing pass across the upper half
        e.speed *= 1.05;
      } else {
        e.x = (o.x ?? 0.5) * W;
        e.y = -60;
        if (e.pattern === 'headon') e.speed *= 1.25;
      }
    } else if (type === 'he111') {
      e.x = (o.x ?? 0.5) * W;
      e.y = -100 + (o.yOff || 0);
      e.alt = 1.7;
    } else if (type === 'ju87') {
      e.aim = o.x === 'player' || o.x == null;
      e.x = e.aim ? clamp(this.player.x + rand(-60, 60), 80, W - 80) : o.x * W;
      e.y = -40;
      e.phase = 'cruise';
      e.scale = 0.55;
      e.alt = 2.4;
      e.warn = def.warnTime;
      this.audio.play('diveWarn');
    }
    this.enemies.push(e);
  }

  _updateEnemies(dt) {
    const p = this.player;
    const fireMul = DIFFICULTY.enemyFire * this.plan.mul.fire;
    for (const e of this.enemies) {
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      if (e.through) {
        // past the London line: sink into the haze and fade
        e.y += e.speed * 0.6 * dt;
        e.scale = Math.max(0.3, e.scale - dt * 0.6);
        e.fade = (e.fade ?? 1) - dt * 1.2;
        continue;
      }
      if (e.type === 'bf109') this._fighter(e, dt, p, fireMul);
      else if (e.type === 'he111') this._bomber(e, dt, p, fireMul);
      else this._stuka(e, dt, p, fireMul);

      // damaged aircraft trail smoke
      if (e.hp < e.maxHp * 0.5 && Math.random() < dt * 25) this.fx.smoke(e.x + rand(-10, 10), e.y - 10, 6 * e.scale, 0.8, 0, -40, '60,60,60');

      if (!e.through && (e.type === 'he111' || e.type === 'ju87') && e.y > LONDON_LINE) this._reachLondon(e);
    }
    compact(this.enemies, (e) => !e.dead && (e.fade ?? 1) > 0 && e.y < H + 160 && e.x > -260 && e.x < W + 260);
  }

  _fighter(e, dt, p, fireMul) {
    let turn = 0;
    if (e.phase === 'dive') {
      // curve toward the player, then break away before colliding
      const want = Math.atan2(p.y - e.y, p.x - e.x);
      turn = clamp(angleDiff(e.heading, want) * 3, -1.8, 1.8);
      e.heading = clamp(e.heading + turn * dt, 0.35, Math.PI - 0.35);
      if (e.t > 1.8 || e.y > p.y - 320) {
        e.phase = 'break';
        e.breakTo = Math.PI / 2 + (e.x < p.x ? 1.0 : -1.0);
      }
    } else if (e.phase === 'break') {
      turn = clamp(angleDiff(e.heading, e.breakTo) * 4, -3.2, 3.2);
      e.heading += turn * dt;
      e.speed = Math.min(e.speed + 300 * dt, e.def.speed * 1.5 * e.speedMul);
    } else if (e.phase === 'headon') {
      turn = Math.sin(e.t * 3 + e.seed) * 0.35;
      e.heading = Math.PI / 2 + turn * 0.2;
    } else if (e.phase === 'cross') {
      turn = e.turnRate;
      e.heading += turn * dt;
    }
    e.turn = turn;
    e.x += Math.cos(e.heading) * e.speed * dt;
    e.y += Math.sin(e.heading) * e.speed * dt;
    // short aimed bursts while attacking
    if (e.phase !== 'break' && p.alive && e.y > 30 && e.y < p.y - 140) {
      e.fireT -= dt * fireMul;
      if (e.fireT <= 0) {
        e.fireT = e.def.fireEvery * rand(0.8, 1.3);
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        this._eShot(e.x, e.y + 20, a - 0.06);
        this._eShot(e.x, e.y + 20, a + 0.06);
      }
    }
  }

  _bomber(e, dt, p, fireMul) {
    e.y += e.speed * dt;
    e.x += Math.sin(e.t * 0.7 + e.seed) * 10 * dt;
    e.turn = Math.cos(e.t * 0.7 + e.seed) * 0.15;
    // dorsal and ventral gunners
    if (p.alive && e.y > 30 && e.y < LONDON_LINE - 120) {
      e.fireT -= dt * fireMul;
      if (e.fireT <= 0) {
        e.fireT = e.def.fireEvery * rand(0.7, 1.3);
        this._eShot(e.x, e.y, Math.atan2(p.y - e.y, p.x - e.x) + rand(-0.05, 0.05));
      }
    }
  }

  _stuka(e, dt, p, fireMul) {
    const def = e.def;
    if (e.phase === 'cruise') {
      // high and small: telegraphs the dive with a warning marker
      e.y += 50 * dt;
      if (e.aim) e.x = approach(e.x, clamp(p.x, 80, W - 80), 120 * dt);
      e.warn -= dt;
      if (e.warn <= 0) {
        e.phase = 'dive';
        e.vy = def.speed;
        e.tx = e.aim ? p.x : e.x;
        this.audio.play('stuka');
      }
    } else {
      e.vy = Math.min(e.vy + 900 * dt, def.diveSpeed * e.speedMul);
      e.y += e.vy * dt;
      e.x = approach(e.x, e.tx, 140 * dt);
      e.scale = Math.min(1.3, e.scale + dt * 0.9);
      e.alt = Math.max(0.5, e.alt - dt * 2);
      if (!e.fired && e.scale > 0.95 && p.alive) {
        e.fired = true;
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        for (const da of [-0.22, 0, 0.22]) this._eShot(e.x, e.y + 30, a + da, 1.15);
      }
    }
  }

  _eShot(x, y, a, speedMul = 1) {
    const s = ENEMY_BULLET_SPEED * DIFFICULTY.enemyBulletSpeed * this.plan.mul.bullet * speedMul;
    this.eBullets.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s });
    this.audio.play('eshot');
  }

  // A raider crossed the line: it releases its bombs, which visibly fall onto the skyline.
  // Damage lands on impact, a moment later, so the cause and effect read clearly.
  _reachLondon(e) {
    e.through = true;
    const bomber = e.type === 'he111';
    const dmg = bomber ? DESTINATION.bomberDamage : DESTINATION.stukaDamage;
    if (!dmg) return;
    this.stats.through++;
    this.waveThrough++;
    this.strikes.push({
      x: clamp(e.x, 40, W - 40), y0: e.y, t: 0,
      T: DESTINATION.bombFallTime * (bomber ? 1 : 0.6),
      dmg, n: bomber ? 4 : 1, size: bomber ? 1 : 1.4,
    });
    this.fx.text(clamp(e.x, 90, W - 90), LONDON_LINE - 34, 'BOMBS AWAY', '#ff6a50', 22);
    this.audio.play('bombFall');
  }

  _updateStrikes(dt) {
    for (const s of this.strikes) {
      s.t += dt;
      if (s.t < s.T) continue;
      s.done = true;
      this.london = Math.max(0, this.london - s.dmg);
      this.world.hitLondon(s.x);
      this.londonHitT = 0.6;
      this.fx.explode(s.x, IMPACT_Y, 2.6);
      this.fx.ring(s.x, IMPACT_Y, 70, 0.6);
      this.fx.text(s.x, IMPACT_Y - 70, `LONDON -${s.dmg}`, '#ff8a6a', 26);
      this.fx.shake = Math.max(this.fx.shake, 10);
      this.audio.play('londonHit');
      this.platform.haptic(80);
    }
    compact(this.strikes, (s) => !s.done);
  }

  _damage(e, d) {
    if (e.dead || e.through) return;
    e.hp -= d;
    e.flash = 0.07;
    if (e.hp > 0) {
      this.audio.play('hit');
      return;
    }
    e.dead = true;
    const size = e.type === 'he111' ? 2.4 : e.type === 'ju87' ? 1.5 : 1.1;
    this.fx.explode(e.x, e.y, size * e.scale, Math.cos(e.heading) * e.speed * 0.5, Math.sin(e.heading) * e.speed * 0.5);
    this.audio.play(e.type === 'he111' ? 'explodeBig' : 'explodeSmall');
    this.stats.kills++;
    if (e.type === 'he111') this.stats.bombersDown++;
    this._addScore(e.def.score, e.x, e.y);
  }

  _addScore(n, x, y) {
    this.fx.text(x, y - 20, String(n), n >= 500 ? '#ffe680' : '#ffffff', n >= 500 ? 26 : 20);
    this._addPoints(n);
  }

  _addPoints(n) {
    this.score += n;
    while (this.score >= this.nextAward) {
      this.nextAward += SPECIAL.awardEvery;
      this._awardScramble();
    }
    while (!this.ending && this.score >= lifeScore(this.livesEarned)) {
      this.livesEarned++;
      this._awardLife();
    }
  }

  // ------------------------------------------------------------------------ bullets, sweep, collisions
  _updateBullets(dt) {
    for (const b of this.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    compact(this.bullets, (b) => b.y > -40);
    for (const b of this.eBullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    compact(this.eBullets, (b) => b.y > -30 && b.y < H + 30 && b.x > -30 && b.x < W + 30);
  }

  _sweepY() {
    return H + 160 - (H + 480) * (this.sweep.t / SPECIAL.sweepTime);
  }

  _updateSweep(dt) {
    const s = this.sweep;
    if (!s) return;
    s.t += dt;
    const y = this._sweepY();
    for (const e of this.enemies) {
      if (!s.hit.has(e) && Math.abs(e.y - y) < 110) {
        s.hit.add(e);
        this._damage(e, SPECIAL.damage);
      }
    }
    compact(this.eBullets, (b) => b.y < y - 80);
    if (s.t >= SPECIAL.sweepTime) this.sweep = null;
  }

  _collide() {
    const p = this.player;
    for (const b of this.bullets) {
      for (const e of this.enemies) {
        if (e.dead || e.through) continue;
        const r = e.def.radius * e.scale;
        const dx = b.x - e.x, dy = b.y - e.y;
        if (dx * dx + dy * dy < r * r) {
          this.fx.sparks(b.x, b.y, 2);
          b.y = -999;
          this._damage(e, PLAYER.bulletDamage);
          break;
        }
      }
    }
    if (!p.alive) return;
    const hr = PLAYER.hitRadius;
    for (const b of this.eBullets) {
      const dx = b.x - p.x, dy = b.y - p.y;
      if (dx * dx + dy * dy < (hr + 5) * (hr + 5)) {
        b.y = -999;
        this._killPlayer();
        if (!p.alive) return;
      }
    }
    for (const e of this.enemies) {
      if (e.dead || e.through) continue;
      if (e.type === 'ju87' && e.scale < 0.8) continue; // still high above
      const r = e.def.radius * 0.45 * e.scale + hr; // forgiving body hitbox
      const dx = e.x - p.x, dy = e.y - p.y;
      if (dx * dx + dy * dy < r * r) {
        if (p.invuln > 0) continue;
        this._killPlayer();
        this._damage(e, 8);
        return;
      }
    }
  }

  // ======================================================================== render
  render(ctx) {
    if (this.state === 'title') {
      // the title has its own night-time London scene rather than the level
      renderTitleBackdrop(this, ctx);
      renderTitle(this, ctx);
      return;
    }
    const shake = this.fx.shake;
    ctx.save();
    if (shake > 0.3 && this.opts.shake) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    const play = this.state !== 'title' && this.state !== 'briefing';
    // sea and clouds sit behind London, so no cloud ever drifts across the skyline
    this.world.renderGround(ctx);
    this.world.renderLowClouds(ctx);
    if (play) {
      this._renderShadows(ctx);
      this._renderEnemies(ctx, false);
      this._renderSweep(ctx);
    }
    this.world.renderHighClouds(ctx);
    this.world.renderLondon(ctx, this.london / DESTINATION.health);
    if (play) {
      // in front of London: raiders that got through, their falling bombs, and the action
      this._renderEnemies(ctx, true);
      this._renderStrikes(ctx);
      this.fx.render(ctx);
      this._renderPlayer(ctx);
      this._renderBullets(ctx);
      this._renderWarnings(ctx);
      this._renderWaveMsg(ctx);
    }
    ctx.restore();
    if (this.fx.flash > 0) {
      ctx.fillStyle = `rgba(${this.fx.flashColor},${this.fx.flash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (this.state === 'title') renderTitle(this, ctx);
    else if (this.state === 'briefing') renderBriefing(this, ctx);
    else if (this.state === 'attract') renderAttract(this, ctx);
    else {
      this._renderHUD(ctx);
      if (this.state === 'paused') renderPause(this, ctx);
      else if (this.state === 'over') this._renderEnd(ctx);
    }
  }

  _renderShadows(ctx) {
    ctx.globalAlpha = 0.22;
    for (const e of this.enemies) {
      if (e.through) continue;
      const s = planeSprite(e.type, e.def.length, '#06141c');
      const k = e.scale * 0.9;
      blit(ctx, s, e.x + SHADOW.dx * e.alt, e.y + SHADOW.dy * e.alt, e.heading + Math.PI / 2, k, k, 0.22);
    }
    const p = this.player;
    if (p.alive) blit(ctx, planeSprite('spitfire', PLAYER_LEN, '#06141c'), p.x + SHADOW.dx, p.y + SHADOW.dy, 0, 0.88 * (1 - Math.abs(p.bank) * 0.25), 0.88, 0.25);
    ctx.globalAlpha = 1;
  }

  _renderEnemies(ctx, through) {
    const order = { he111: 0, ju87: 1, bf109: 2 };
    const list = this.enemies.filter((e) => !!e.through === through).sort((a, b) => order[a.type] - order[b.type] || a.scale - b.scale);
    for (const e of list) {
      const rot = e.heading + Math.PI / 2;
      const bank = 1 - Math.min(0.35, Math.abs(e.turn) * 0.18);
      const a = e.through ? Math.max(0, e.fade ?? 1) : 1;
      if (e.type === 'he111') this._engineTrails(ctx, e, a);
      blit(ctx, planeSprite(e.type, e.def.length), e.x, e.y, rot, e.scale * bank, e.scale, a);
      if (e.flash > 0) blit(ctx, planeSprite(e.type, e.def.length, '#ffffff'), e.x, e.y, rot, e.scale * bank, e.scale, 0.75);
      // health tick for big, damaged bombers
      if (e.type === 'he111' && !e.through && e.hp < e.maxHp) {
        const w = 70, f = e.hp / e.maxHp, by = e.y - e.def.length * 0.6;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - w / 2 - 1, by, w + 2, 7);
        ctx.fillStyle = f > 0.5 ? '#ffd24a' : '#ff6a3d';
        ctx.fillRect(e.x - w / 2, by + 1, w * f, 5);
      }
    }
  }

  // Faint exhaust trails streaming back from a bomber's two engines. The ground scrolls faster
  // than the bombers fly, which can make them look like they drift tail-first; trails fixed to
  // the aircraft show which way it is really heading.
  _engineTrails(ctx, e, alpha) {
    const k = (e.def.length / 140) * e.scale;
    const fx = Math.cos(e.heading), fy = Math.sin(e.heading); // forward
    const lx = -fy, ly = fx; // lateral
    const len = 110 * k, flick = 0.85 + 0.15 * Math.sin(this.time * 23 + e.seed);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const sx = e.x + lx * side * 26 * k - fx * 18 * k, sy = e.y + ly * side * 26 * k - fy * 18 * k;
      const ex = sx - fx * len, ey = sy - fy * len;
      const g = ctx.createLinearGradient(sx, sy, ex, ey);
      g.addColorStop(0, `rgba(230,236,240,${0.32 * alpha * flick})`);
      g.addColorStop(1, 'rgba(230,236,240,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 7 * k;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  // Opening callout: as the cliffs fall behind, the pilot fades in and calls out the line. It
  // triggers early by the lead time so the words land over open water.
  _updateOpening(dt) {
    this._tickCallout(dt);
    const lead = (CALL.fadeIn + CALL.lead) * SCROLL.sea; // the lead time, in scrolled distance
    if (!this.channelSeen && !this.callout && this.world.dist > 1400 - lead) {
      this.channelSeen = true;
      this._startCallout('Intercept the raid over open water!');
    }
  }

  // lead: seconds the pilot is on screen before he speaks
  _startCallout(line, lead = CALL.lead) {
    const speak = CALL.fadeIn + lead, read = readTime(line);
    this.callout = { line, t: 0, speak, quiet: speak + read, end: speak + read + CALL.after + CALL.fadeOut };
  }

  _tickCallout(dt) {
    const c = this.callout;
    if (!c) return;
    c.t += dt;
    if (c.t >= c.end) this.callout = null;
  }

  // 0..1 visibility of the pilot portrait, and whether his line is being spoken right now
  _calloutState() {
    const c = this.callout;
    if (!c) return { pilot: 0, speaking: false, text: 0 };
    const pilot = Math.max(0, Math.min(1, c.t / CALL.fadeIn, (c.end - c.t) / CALL.fadeOut));
    const speaking = c.t >= c.speak && c.t < c.quiet;
    const text = speaking ? Math.min(1, (c.t - c.speak) / 0.3, (c.quiet - c.t) / 0.4) : 0;
    return { pilot, speaking, text };
  }

  // "WAVE n" / "WAVE n HELD"
  _renderWaveMsg(ctx) {
    const m = this.waveMsg;
    if (!m || this.state !== 'play') return;
    ctx.globalAlpha = Math.max(0, Math.min(1, m.t * 4, (WAVE_MSG - m.t) * 2.5));
    ctx.font = `bold 22px ${FONT}`;
    const subW = ctx.measureText(m.sub).width;
    ctx.font = `bold 64px ${FONT}`;
    const pw = Math.max(subW, ctx.measureText(m.title).width) + 72; // dark backing: readable over cloud and fields
    plate(ctx, W / 2 - pw / 2, 290, pw, 128, 'rgba(9,15,24,0.62)');
    label(ctx, m.title, W / 2, 340, 64, m.color);
    label(ctx, m.sub, W / 2, 392, 22, '#dfe8ee');
    ctx.globalAlpha = 1;
  }

  // The pilot (you) in the lower part of the left cabinet panel, with a speech bubble above him.
  _renderPilot(ctx, sp) {
    const { pilot, text } = this._calloutState();
    if (!pilot) return;
    const img = pilotPortrait();
    if (!img.complete || !img.naturalWidth) return;
    const x0 = sp.x + 14, w = sp.w - 28, h = (w * PORTRAIT_H) / PORTRAIT_W;
    const bottom = VIEW.h - 30, py = bottom - h + (1 - pilot) * 24;
    // cover the static Spitfire art underneath while he's on screen
    ctx.globalAlpha = pilot;
    ctx.fillStyle = '#10161e';
    ctx.beginPath();
    ctx.roundRect(sp.x + 6, Math.min(py, 760) - 10, sp.w - 12, VIEW.h - Math.min(py, 760) - 14, 10);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0, py, w, h, 8);
    ctx.clip();
    ctx.drawImage(img, x0, py, w, h);
    ctx.restore();
    ctx.strokeStyle = '#8a6d32';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x0, py, w, h, 8);
    ctx.stroke();
    // speech bubble, tail pointing down at him
    if (text) {
      const c = this.callout;
      ctx.globalAlpha = pilot * text;
      ctx.font = `bold 17px ${FONT}`;
      const lines = wrap(ctx, c.line, w - 36);
      const bh = lines.length * 24 + 22, by = py - 22 - bh;
      ctx.fillStyle = '#f1e4bf';
      ctx.beginPath();
      ctx.roundRect(x0 + 4, by, w - 8, bh, 10);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x0 + w / 2 - 12, by + bh - 1);
      ctx.lineTo(x0 + w / 2, by + bh + 14);
      ctx.lineTo(x0 + w / 2 + 12, by + bh - 1);
      ctx.fill();
      ctx.fillStyle = '#2a2214';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, i) => ctx.fillText(ln, x0 + w / 2, by + 22 + i * 24));
    }
    ctx.globalAlpha = 1;
  }

  _renderStrikes(ctx) {
    const bomb = bombSprite();
    for (const s of this.strikes) {
      const k = s.t / s.T;
      // the stretch of line the raider crossed flashes red
      if (s.t < 0.6) {
        const a = 1 - s.t / 0.6;
        ctx.strokeStyle = `rgba(255,70,40,${a})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s.x - 110, LONDON_LINE);
        ctx.lineTo(s.x + 110, LONDON_LINE);
        ctx.stroke();
      }
      // target marker on the skyline, pulsing faster as the bombs close in
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (10 + k * 20));
      ctx.strokeStyle = `rgba(255,80,50,${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 3;
      const r = 22 - k * 8;
      ctx.beginPath();
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(s.x + dx * r, IMPACT_Y + dy * r * 0.6 - dy * 8);
        ctx.lineTo(s.x + dx * r, IMPACT_Y + dy * r * 0.6);
        ctx.lineTo(s.x + dx * r - dx * 8, IMPACT_Y + dy * r * 0.6);
      }
      ctx.stroke();
      // the stick of bombs, accelerating and shrinking into the distance
      const fall = k * k;
      for (let i = 0; i < s.n; i++) {
        const off = (i - (s.n - 1) / 2) * (12 + k * 10);
        const y = s.y0 + 30 + (IMPACT_Y - s.y0 - 30) * fall - i * 10 * (1 - k);
        const sc = s.size * (1.6 - 1.1 * k); // shrinking as they fall away toward the city
        ctx.strokeStyle = 'rgba(235,240,245,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x + off, y - 14 * sc);
        ctx.lineTo(s.x + off, Math.max(s.y0 + 20, y - 60 * sc));
        ctx.stroke();
        blit(ctx, bomb, s.x + off, y, 0, sc, sc);
      }
    }
  }

  _renderPlayer(ctx) {
    const p = this.player;
    if (!p.alive) return;
    const sx = 1 - Math.abs(p.bank) * 0.25;
    if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0) return;
    // pale halo keeps the player distinct from the (also olive) enemy aircraft
    blit(ctx, planeSprite('spitfire', PLAYER_LEN, '#e6f6ff'), p.x, p.y, 0, sx * 1.07, 1.05, 0.22);
    blit(ctx, planeSprite('spitfire', PLAYER_LEN), p.x, p.y, 0, sx, 1);
  }

  _renderSweep(ctx) {
    if (!this.sweep) return;
    const y = this._sweepY();
    const xs = [0.12, 0.31, 0.5, 0.69, 0.88];
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,220,120,0.55)';
    ctx.lineWidth = 3;
    xs.forEach((fx, i) => {
      const yy = y + Math.abs(i - 2) * 50;
      for (const s of [-14, 14]) {
        ctx.beginPath();
        ctx.moveTo(W * fx + s, yy - 40);
        ctx.lineTo(W * fx + s, yy - 260);
        ctx.stroke();
      }
    });
    ctx.globalCompositeOperation = 'source-over';
    xs.forEach((fx, i) => {
      const yy = y + Math.abs(i - 2) * 50;
      blit(ctx, planeSprite('spitfire', PLAYER_LEN, '#06141c'), W * fx + SHADOW.dx, yy + SHADOW.dy, 0, 0.9, 0.9, 0.22);
      blit(ctx, planeSprite('spitfire', PLAYER_LEN), W * fx, yy, 0, 1, 1);
    });
  }

  _renderBullets(ctx) {
    const tr = tracer();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bullets) ctx.drawImage(tr.canvas, b.x - tr.ox, b.y - tr.oy);
    ctx.globalCompositeOperation = 'source-over';
    const eb = enemyBullet(6);
    for (const b of this.eBullets) ctx.drawImage(eb.canvas, b.x - eb.ox, b.y - eb.oy);
  }

  _renderWarnings(ctx) {
    for (const e of this.enemies) {
      if (e.type !== 'ju87' || e.phase !== 'cruise') continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 16);
      ctx.strokeStyle = `rgba(255,70,50,${0.25 + pulse * 0.3})`;
      ctx.setLineDash([10, 14]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y + 30);
      ctx.lineTo(e.x, PLAYER_BOTTOM);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(255,70,50,${0.6 + pulse * 0.4})`;
      const wx = clamp(e.x, 50, W - 50);
      ctx.beginPath();
      ctx.moveTo(wx - 18, 150);
      ctx.lineTo(wx + 18, 150);
      ctx.lineTo(wx, 174);
      ctx.fill();
      label(ctx, 'DIVE!', wx, 134, 22, '#ff6a50');
    }
  }

  // ------------------------------------------------------------------------ HUD
  _device() {
    return this.input.pad && this.input.lastDevice === 'gamepad' ? 'pad' : 'key';
  }

  // In-field HUD: only the London meter (and the centre "aircraft left" notice). Everything else
  // lives in the left cabinet panel (renderSide), keeping the top of the play area clear.
  // Narrow windows with no room for the panel get a compact fallback in the bottom-left corner.
  _renderHUD(ctx) {
    const lw = 560, lx = W / 2 - lw / 2, ly = H - 44;
    const f = this.london / DESTINATION.health;
    const hit = this.londonHitT > 0 && Math.floor(this.time * 14) % 2 === 0;
    plate(ctx, lx - 130, ly - 14, lw + 220, 44);
    label(ctx, 'LONDON', lx - 112, ly + 8, 20, hit ? '#ff6a50' : '#ffffff', 'left');
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(lx, ly, lw, 16);
    ctx.fillStyle = hit ? '#ffffff' : f > 0.6 ? '#7fdc6a' : f > 0.3 ? '#ffc23a' : '#ff5a3c';
    ctx.fillRect(lx + 2, ly + 2, (lw - 4) * f, 12);
    for (let i = 1; i < 10; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(lx + (lw * i) / 10, ly + 2, 2, 12);
    }
    label(ctx, `${Math.ceil(this.london)}%`, lx + lw + 16, ly + 8, 20, '#ffffff', 'left', MONO);

    if (!sidePanel(this.display)) this._renderCompactHUD(ctx);
    const p = this.player;
    if (!p.alive && this.lives > 0 && !this.ending) label(ctx, `${this.lives} AIRCRAFT LEFT`, W / 2, H / 2, 34, '#ffffff');
  }

  _renderCompactHUD(ctx) {
    const icon = lifeIcon(), iw = icon.canvas.width / icon.k, ih = icon.canvas.height / icon.k;
    plate(ctx, 18, H - 124, 250, 106);
    label(ctx, String(this.score).padStart(7, '0'), 34, H - 102, 28, '#ffffff', 'left', MONO);
    label(ctx, `WAVE ${this.wave}`, 256, H - 102, 16, '#ffe680', 'right');
    for (let i = 0; i < Math.max(0, this.lives); i++) ctx.drawImage(icon.canvas, 34 + i * 36, H - 86, iw * 0.75, ih * 0.75);
    keycap(ctx, this._device() === 'pad' ? 'X' : 'K', 34, H - 46, this._device() === 'pad');
    for (let i = 0; i < SPECIAL.max; i++) {
      ctx.globalAlpha = i < this.specials ? 1 : 0.2;
      ctx.drawImage(icon.canvas, 74 + i * 36, H - 52, iw * 0.7, ih * 0.7);
    }
    ctx.globalAlpha = 1;
    // messages mid-screen (never at the top)
    this._messages().forEach((l, i) => {
      ctx.globalAlpha = l.a;
      label(ctx, l.text, W / 2, 520 + i * 34, l.size + 6, l.color);
    });
    ctx.globalAlpha = 1;
  }

  // Current message lines: banner, toast, early control hint.
  _messages() {
    const out = [];
    const b = this.bannerMsg;
    if (b && this.state !== 'paused') {
      const a = Math.max(0, Math.min(1, b.t * 3, (4 - b.t) * 2));
      out.push({ text: b.title, size: 24, color: '#ffe680', a });
      out.push({ text: b.sub, size: 16, color: '#dfe8ee', a });
    }
    if (this.toastMsg) out.push({ text: this.toastMsg.text, size: 16, color: '#9fe0ff', a: Math.max(0, Math.min(1, (2.6 - this.toastMsg.t) * 3)) });
    if (this.state === 'play' && this.wave === 1 && this.waveT < 7) {
      const pad = this._device() === 'pad';
      const a = Math.min(1, (7 - this.waveT) / 1.5);
      out.push({ text: 'Guns fire automatically', size: 16, color: '#ffffff', a });
      out.push({ text: pad ? 'Left stick to steer · X scramble' : 'WASD / arrows steer · K scramble', size: 16, color: '#ffffff', a });
    }
    return out;
  }

  // Left cabinet panel: score, hi-score, aircraft left, scrambles, messages. Drawn after the
  // play field, in view coordinates, over the bezel art (see bezel.js).
  renderSide(ctx) {
    const sp = sidePanel(this.display);
    if (!sp) return;
    const x0 = sp.x + 18, w = sp.w - 36, cx = sp.x + sp.w / 2;
    const left = (str, y, size, color, font = FONT) => label(ctx, str, x0, y, size, color, 'left', font);
    const rule = (y) => {
      ctx.fillStyle = 'rgba(184,145,63,0.45)';
      ctx.fillRect(x0, y, w, 1.5);
    };
    const hi = String(Math.max(this.hi, this.score)).padStart(7, '0');
    if (this.state === 'title' || this.state === 'attract') return;
    if (this.state === 'briefing') {
      left('HIGH SCORE', 70, 15, '#9fb4c4');
      fitLabel(ctx, hi, x0, 108, 40, '#ffe680', w, MONO);
      return;
    }
    left('SCORE', 70, 15, '#9fb4c4');
    fitLabel(ctx, String(this.score).padStart(7, '0'), x0, 110, 46, '#ffffff', w, MONO);
    left(`HI ${hi}`, 150, 15, '#c8b27a', MONO);
    rule(178);

    const icon = lifeIcon(), iw = icon.canvas.width / icon.k, ih = icon.canvas.height / icon.k;
    left('AIRCRAFT', 206, 15, '#9fb4c4');
    const lk = Math.min(1.15, (w / Math.max(3, this.lives) - 8) / iw);
    for (let i = 0; i < Math.max(0, this.lives); i++) ctx.drawImage(icon.canvas, x0 + i * (iw * lk + 8), 226, iw * lk, ih * lk);
    rule(290);

    const pad = this._device() === 'pad';
    left('SCRAMBLE', 318, 15, this.specials ? '#ffe680' : '#7d8890');
    keycap(ctx, pad ? 'X' : 'K', x0 + w - 30, 310, pad);
    const sk = Math.min(1, (w / SPECIAL.max - 6) / iw);
    for (let i = 0; i < SPECIAL.max; i++) {
      ctx.globalAlpha = i < this.specials ? 1 : 0.2;
      ctx.drawImage(icon.canvas, x0 + i * (iw * sk + 6), 338, iw * sk, ih * sk);
    }
    ctx.globalAlpha = 1;
    rule(400);

    left('WAVE', 430, 15, '#9fb4c4');
    label(ctx, String(Math.max(1, this.wave)), x0 + w, 430, 34, '#ffe680', 'right', MONO);
    rule(458);

    // messages (banners, toasts, early hints), wrapped to the panel
    let y = 494;
    for (const m of this._messages()) {
      ctx.globalAlpha = m.a;
      ctx.font = `bold ${m.size}px ${FONT}`;
      for (const ln of wrap(ctx, m.text, w)) {
        label(ctx, ln, cx, y, m.size, m.color);
        y += m.size + 8;
      }
      y += 8;
    }
    ctx.globalAlpha = 1;
    if (this.state === 'play' || this.state === 'paused') this._renderPilot(ctx, sp);
  }

  // ------------------------------------------------------------------------ screens
  _renderEnd(ctx) {
    const a = Math.min(1, this.endT * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(6,12,20,0.72)';
    ctx.fillRect(0, 0, W, H);
    const s = this.stats;
    const title = s.reason === 'london' ? 'LONDON HAS FALLEN' : 'SHOT DOWN';
    const why = s.reason === 'london' ? 'Too many bombers got through' : 'No aircraft left to fly';
    label(ctx, title, W / 2, 250, 72, '#ff8a6a');
    label(ctx, `${why}. You reached wave ${this.wave}.`, W / 2, 314, 22, '#dfe8ee');
    plate(ctx, W / 2 - 300, 360, 600, 230);
    const rows = [
      ['Waves held', s.held],
      ['Enemy aircraft destroyed', s.kills],
      ['Bombers shot down', s.bombersDown],
      ['Raiders through to London', s.through],
      ['London', `${Math.ceil(this.london)}%`],
    ];
    rows.forEach((r, i) => {
      label(ctx, r[0], W / 2 - 260, 396 + i * 40, 22, '#ffffff', 'left');
      label(ctx, String(r[1]), W / 2 + 260, 396 + i * 40, 22, '#ffe680', 'right', MONO);
    });
    const yS = 650;
    label(ctx, `SCORE ${String(this.score).padStart(7, '0')}`, W / 2, yS, 40, '#ffffff', 'center', MONO);
    if (s.newHi) label(ctx, 'NEW HIGH SCORE', W / 2, yS + 46, 24, '#7fdc6a');
    const en = this.entry;
    if (en && this.endT > 1.2) {
      const ey = yS + 96;
      if (!en.done) {
        const pad = this._device() === 'pad';
        label(ctx, `TOP TEN!  RANK #${en.rank + 1}  ·  ENTER YOUR INITIALS`, W / 2, ey, 24, '#ffe680');
        for (let k = 0; k < 3; k++) {
          const bx = W / 2 - 105 + k * 75, by = ey + 26, sel = k === en.slot;
          plate(ctx, bx, by, 60, 72, sel ? 'rgba(201,162,79,0.25)' : 'rgba(255,255,255,0.06)', sel ? '#c9a24f' : 'rgba(255,255,255,0.2)', 8);
          if (!sel || Math.floor(this.time * 4) % 2 === 0) label(ctx, en.letters[k] || '_', bx + 30, by + 38, 44, en.letters[k] ? '#ffffff' : '#8f9cab', 'center', MONO);
          if (sel) {
            label(ctx, '▲', bx + 30, by - 10, 14, '#c9a24f');
            label(ctx, '▼', bx + 30, by + 86, 14, '#c9a24f');
          }
        }
        label(ctx, pad ? 'D-PAD  change letter   ·   A  next / done' : 'Type your initials, or ↑ ↓ to change  ·  ENTER  next / done', W / 2, ey + 136, 16, '#9fb4c4');
        ctx.globalAlpha = 1;
        return;
      }
      label(ctx, `${en.letters.join('')}  ·  RANK #${en.rank + 1}  SAVED`, W / 2, ey, 22, '#7fdc6a');
    }
    if (this.endT > 1.2 && (!en || this.endT - en.doneT > 0.4) && Math.floor(this.time * 2) % 2 === 0) {
      const pad = this._device() === 'pad';
      label(ctx, pad ? 'A  —  FLY AGAIN      B  —  TITLE' : 'ENTER / SPACE / CLICK  —  FLY AGAIN      ESC  —  TITLE', W / 2, yS + (en ? 150 : 110), 26, '#ffffff');
    }
    ctx.globalAlpha = 1;
  }
}

// Score that earns the k-th extra aircraft (k from 0)
function lifeScore(k) {
  const { at, thenEvery } = EXTRA_LIVES;
  return k < at.length ? at[k] : at[at.length - 1] + (k - at.length + 1) * thenEvery;
}

// Autopilot for the attract demo: chase the lowest bomber, sidestep incoming rounds.
function demoPilot(g) {
  const p = g.player;
  let best = null, bs = -1e9;
  for (const e of g.enemies) {
    if (e.through || e.dead) continue;
    const s = (e.type === 'he111' ? 600 : 0) + e.y;
    if (s > bs) { bs = s; best = e; }
  }
  let vx = best ? clamp((best.x - p.x) / 60, -1, 1) : Math.sin(g.attractT * 0.7) * 0.4;
  for (const b of g.eBullets) {
    const dx = b.x - p.x, dy = b.y - p.y;
    if (dy < 0 && dy > -140 && Math.abs(dx) < 40) vx = dx > 0 ? -1 : 1;
  }
  return { vx, vy: clamp((780 - p.y) / 100, -1, 1), fire: true };
}

function shortPadName(id) {
  const s = id.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  return (s.length > 32 ? s.slice(0, 32) + '…' : s).toUpperCase() || 'GAMEPAD';
}
