// Sound for The Channel, 1940: synthesized effects plus the music track. Builds on the shared
// WebAudio engine. Browsers only let audio start after the player interacts, so:
//   prepare()  at page load: builds the audio graph and decodes the music, silently (suspended).
//   unlock()   on any key, click, tap or controller button: switches sound on, instantly.
// Nothing is ever heard before the player interacts.
import { AudioEngine } from '../engine/audio.js';
import { MUSIC } from './tuning.js';

const GAP = { gun: 55, hit: 40, eshot: 110, explodeSmall: 45, londonHit: 300 };

export class ChannelAudio extends AudioEngine {
  constructor(settings) {
    super(settings);
    this.engine = null;
    this.gap = {};
    this.music = { buf: null, src: null, gain: null, loading: false, level: 1, vol: 1 };
    this.baseSfx = settings.sfxVolume;
    this.activated = false; // the player has interacted (so sound is allowed)
  }

  // Page load: set everything up and load the music while staying silent.
  prepare() {
    if (this.ctx) return;
    super.unlock(); // creates the AudioContext (the browser starts it suspended without a gesture)
    if (!this.ctx) return;
    if (this.ctx.state === 'running' && !this.activated) this.ctx.suspend(); // never play before interaction
    this._loadMusic();
  }

  // Any player input: switch sound on. Safe to call repeatedly.
  unlock() {
    if (!this.activated) this.firstTry = performance.now();
    this.activated = true;
    if (!this.ctx) {
      super.unlock();
      this._loadMusic();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // True when the player has tried to interact but the browser still holds sound back.
  get blocked() {
    return this.activated && !!this.ctx && this.ctx.state !== 'running' && performance.now() - this.firstTry > 900;
  }

  resume() {
    if (this.activated) super.resume();
  }

  // Route the music through the master (so M mutes it) and fetch / decode the track once.
  _loadMusic() {
    const tr = this.music;
    if (!this.ctx || tr.loading) return;
    tr.loading = true;
    tr.gain = this.ctx.createGain();
    tr.gain.gain.value = MUSIC.volume * tr.level * tr.vol;
    tr.gain.connect(this.master);
    fetch(MUSIC.file)
      .then((r) => r.arrayBuffer())
      .then((b) => this.ctx.decodeAudioData(b))
      .then((buf) => {
        tr.buf = buf;
        this.startTrack();
      })
      .catch(() => { /* music is optional: the game plays fine without it */ });
  }

  // Loop the music; does nothing until the track has loaded.
  startTrack() {
    const tr = this.music;
    if (!this.ctx || !tr.buf || tr.src) return;
    const src = this.ctx.createBufferSource();
    src.buffer = tr.buf;
    src.loop = true;
    src.connect(tr.gain);
    src.start();
    tr.src = src;
  }

  // Start the music from the top (each new mission).
  restartTrack() {
    const tr = this.music;
    if (tr.src) {
      tr.src.stop();
      tr.src.disconnect();
      tr.src = null;
    }
    this.startTrack();
  }

  // 1 = full music volume; lower values duck it (e.g. while paused).
  setTrackLevel(level) {
    const tr = this.music;
    if (tr.level === level) return;
    tr.level = level;
    this._applyMusic();
  }

  // Player volume settings: each 0..1 multiplies the tuned base level.
  setVolumes(music, sfx) {
    this.music.vol = music;
    this.settings.sfxVolume = this.baseSfx * sfx;
    this.applyVolumes();
    this._applyMusic();
  }

  _applyMusic() {
    const tr = this.music;
    if (tr.gain) tr.gain.gain.setTargetAtTime(MUSIC.volume * tr.level * tr.vol, this.ctx.currentTime, 0.12);
  }

  play(name) {
    if (!this.ctx || this.muted || this.quiet || this.ctx.state !== 'running') return; // quiet: attract demo
    const now = performance.now();
    if (GAP[name] && now - (this.gap[name] || 0) < GAP[name]) return;
    this.gap[name] = now;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'gun': // eight Brownings: a dry, rattling burst
        this.noise({ filter: 'bandpass', freq: 1800, freqEnd: 700, q: 1.4, dur: 0.05, vol: 0.13 });
        this.tone({ type: 'square', freq: 180, freqEnd: 90, dur: 0.035, vol: 0.035 });
        break;
      case 'eshot':
        this.noise({ filter: 'bandpass', freq: 1100, freqEnd: 500, q: 2, dur: 0.06, vol: 0.05 });
        break;
      case 'hit':
        this.tone({ type: 'square', freq: 420, freqEnd: 200, dur: 0.03, vol: 0.04 });
        break;
      case 'stuka': { // rising-then-falling dive siren
        const ctx = this.ctx;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(380, t);
        o.frequency.linearRampToValueAtTime(980, t + 0.9);
        o.frequency.linearRampToValueAtTime(760, t + 1.6);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 900;
        f.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.2, t + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
        o.connect(f); f.connect(g); g.connect(this.sfxGain);
        o.start(t); o.stop(t + 1.75);
        break;
      }
      case 'diveWarn': // klaxon the moment a Ju 87 is plotted overhead: loud enough to cut through
        for (let i = 0; i < 3; i++) {
          this.tone({ type: 'square', freq: 980, dur: 0.13, vol: 0.13, at: t + i * 0.3 });
          this.tone({ type: 'square', freq: 740, dur: 0.13, vol: 0.13, at: t + i * 0.3 + 0.14 });
        }
        break;
      case 'londonHit':
        this.noise({ freq: 900, freqEnd: 60, dur: 1.1, vol: 0.45 });
        this.tone({ type: 'sine', freq: 70, freqEnd: 30, dur: 0.9, vol: 0.45 });
        break;
      case 'bombFall': // falling-bomb whistle
        this.tone({ type: 'sine', freq: 1500, freqEnd: 380, dur: 0.85, vol: 0.06, attack: 0.05 });
        break;
      case 'raid': // short air-raid siren warble
        this.tone({ type: 'triangle', freq: 420, freqEnd: 760, dur: 0.9, vol: 0.08, attack: 0.2 });
        this.tone({ type: 'triangle', freq: 760, freqEnd: 420, dur: 0.9, vol: 0.08, at: t + 0.9 });
        break;
      case 'special': // squadron horn + flyby roar
        [392, 523, 659].forEach((f, i) => this.tone({ type: 'square', freq: f, dur: 0.16, vol: 0.08, at: t + i * 0.09 }));
        this.noise({ filter: 'bandpass', freq: 300, freqEnd: 2600, q: 0.7, dur: 1.4, vol: 0.35, attack: 0.3 });
        break;
      case 'ready':
        this.tone({ type: 'triangle', freq: 990, dur: 0.06, vol: 0.06 });
        break;
      case 'start':
        [523, 659, 784, 1047].forEach((f, i) => this.tone({ type: 'square', freq: f, dur: 0.1, vol: 0.08, at: t + i * 0.08 }));
        break;
      default:
        super.play(name); // explodeSmall, explodeBig, playerDie, oneUp, clear, gameover, select ...
    }
  }

  // Continuous Merlin-ish engine drone under the music.
  startEngine() {
    if (!this.ctx || this.engine) return;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.07, ctx.currentTime, 0.3);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    f.Q.value = 2;
    const oscs = [62, 93, 124.5].map((fr, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? 'square' : 'sawtooth';
      o.frequency.value = fr;
      o.connect(f);
      o.start();
      return o;
    });
    // slow throb from the propeller
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 9;
    lg.gain.value = 0.012;
    lfo.connect(lg);
    lg.connect(g.gain);
    lfo.start();
    f.connect(g);
    g.connect(this.sfxGain);
    this.engine = { g, f, oscs, lfo };
  }

  stopEngine() {
    const e = this.engine;
    if (!e) return;
    this.engine = null;
    const t = this.ctx.currentTime;
    e.g.gain.setTargetAtTime(0.0001, t, 0.1);
    for (const o of [...e.oscs, e.lfo]) o.stop(t + 0.5);
  }
}
