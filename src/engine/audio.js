// Procedural audio: every sound effect is synthesized with WebAudio and the music is an
// original step-sequenced score, so the game ships with zero audio assets. To use real
// recorded audio later, replace play()/playMusic() bodies with buffer playback.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const THROTTLE = { shoot: 75, hit: 45, armor: 70, eshot: 90, explodeSmall: 40, missile: 120, medal: 60 };

// 8th-note bass bars -> 16th-step array
function bars8(...bars) {
  const out = [];
  for (const b of bars) for (const n of b) out.push(n, 0);
  return out;
}
const R16 = (n) => new Array(n).fill(0);

const TRACKS = {
  title: {
    bpm: 112, leadLen: 3.5, bassLen: 1.8,
    bass: bars8(
      [45, 45, 45, 45, 45, 45, 45, 45], [41, 41, 41, 41, 41, 41, 41, 41],
      [48, 48, 48, 48, 48, 48, 48, 48], [43, 43, 43, 43, 43, 43, 43, 47],
    ),
    lead: [
      76, 0, 0, 0, 74, 0, 72, 0, 74, 0, 0, 0, 76, 0, 0, 0,
      77, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 69, 0, 0, 0,
      72, 0, 0, 0, 74, 0, 76, 0, 79, 0, 0, 0, 76, 0, 0, 0,
      74, 0, 0, 0, 0, 0, 71, 0, 74, 0, 0, 0, 79, 0, 0, 0,
    ],
    drums: 'k...s...k.k.s...',
  },
  stage: {
    bpm: 148, leadLen: 1.8, bassLen: 1.5,
    bass: bars8(
      [45, 45, 57, 45, 45, 57, 45, 55], [41, 41, 53, 41, 41, 53, 41, 52],
      [43, 43, 55, 43, 43, 55, 43, 50], [40, 40, 52, 40, 40, 52, 47, 52],
    ),
    lead: [
      ...R16(64),
      69, 0, 72, 0, 76, 0, 74, 72, 0, 0, 69, 0, 67, 0, 69, 0,
      69, 0, 72, 0, 77, 0, 76, 72, 0, 0, 69, 0, 72, 0, 74, 0,
      71, 0, 74, 0, 79, 0, 77, 74, 0, 0, 71, 0, 74, 0, 76, 0,
      76, 0, 0, 74, 72, 0, 71, 0, 68, 0, 71, 0, 76, 0, 0, 0,
    ],
    drums: 'k.h.s.h.k.khs.hh',
  },
  boss: {
    bpm: 164, leadLen: 1.6, bassLen: 0.9,
    bass: [
      38, 38, 50, 38, 38, 50, 38, 48, 38, 38, 50, 38, 46, 0, 45, 0,
      38, 38, 50, 38, 38, 50, 38, 48, 38, 38, 50, 38, 46, 0, 48, 0,
      34, 34, 46, 34, 34, 46, 34, 44, 34, 34, 46, 34, 36, 0, 37, 0,
      33, 33, 45, 33, 33, 45, 33, 44, 33, 45, 33, 44, 33, 45, 44, 45,
    ],
    lead: [
      74, 0, 0, 74, 0, 0, 77, 0, 0, 76, 0, 0, 74, 0, 72, 0,
      74, 0, 0, 74, 0, 0, 77, 0, 0, 79, 0, 0, 77, 0, 76, 0,
      70, 0, 0, 70, 0, 0, 74, 0, 0, 72, 0, 0, 70, 0, 69, 0,
      69, 0, 0, 73, 0, 0, 76, 0, 0, 79, 0, 0, 81, 0, 0, 0,
    ],
    drums: 'k.hsk.hsk.hsksss',
  },
};

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.muted = false;
    this.last = {};
    this.track = null;
    this.pendingTrack = null;
    this.timer = null;
  }

  // Must be called from a user gesture (browser autoplay policy).
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(this.master);
    this.musicGain = ctx.createGain();
    this.musicGain.connect(this.master);
    this.applyVolumes();
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    if (this.pendingTrack) {
      const t = this.pendingTrack;
      this.pendingTrack = null;
      this.playMusic(t);
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.sfxGain.gain.value = this.settings.sfxVolume;
    this.musicGain.gain.value = this.settings.musicVolume * 0.55;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    return this.muted;
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  // ---- primitives -------------------------------------------------------
  _env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  tone({ type = 'square', freq = 440, freqEnd = 0, dur = 0.1, vol = 0.2, attack = 0.005, at = 0, dest = null, detune = 0 }) {
    const ctx = this.ctx;
    const t = at || ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    osc.detune.value = detune;
    const g = ctx.createGain();
    this._env(g, t, vol, attack, dur);
    osc.connect(g);
    g.connect(dest || this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  noise({ dur = 0.3, vol = 0.3, filter = 'lowpass', freq = 2000, freqEnd = 0, q = 1, attack = 0.005, at = 0, dest = null }) {
    const ctx = this.ctx;
    const t = at || ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this._env(g, t, vol, attack, dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.sfxGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  // ---- sound effects ----------------------------------------------------
  play(name) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = performance.now();
    const gap = THROTTLE[name] || 0;
    if (gap && now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'shoot':
        this.tone({ type: 'square', freq: 1400, freqEnd: 500, dur: 0.045, vol: 0.035 });
        break;
      case 'missile':
        this.noise({ filter: 'bandpass', freq: 3200, freqEnd: 700, q: 2, dur: 0.28, vol: 0.09 });
        break;
      case 'eshot':
        this.tone({ type: 'triangle', freq: 620, freqEnd: 300, dur: 0.06, vol: 0.025 });
        break;
      case 'hit':
        this.tone({ type: 'square', freq: 320, freqEnd: 160, dur: 0.035, vol: 0.04 });
        break;
      case 'armor':
        this.tone({ type: 'triangle', freq: 2200, freqEnd: 1800, dur: 0.04, vol: 0.04 });
        break;
      case 'explodeSmall':
        this.noise({ freq: 3000, freqEnd: 180, dur: 0.38, vol: 0.32 });
        this.tone({ type: 'sine', freq: 130, freqEnd: 40, dur: 0.28, vol: 0.28 });
        break;
      case 'explodeBig':
        this.noise({ freq: 2200, freqEnd: 70, dur: 1.3, vol: 0.55 });
        this.tone({ type: 'sine', freq: 90, freqEnd: 28, dur: 0.9, vol: 0.5 });
        break;
      case 'bomb':
        this.noise({ freq: 5000, freqEnd: 50, dur: 2.2, vol: 0.7, attack: 0.02 });
        this.tone({ type: 'sawtooth', freq: 70, freqEnd: 25, dur: 1.6, vol: 0.3 });
        this.tone({ type: 'sine', freq: 50, freqEnd: 20, dur: 1.8, vol: 0.5 });
        break;
      case 'power':
        [523, 659, 784, 1047].forEach((f, i) => this.tone({ type: 'square', freq: f, dur: 0.09, vol: 0.09, at: t + i * 0.06 }));
        break;
      case 'item':
        this.tone({ type: 'triangle', freq: 880, freqEnd: 1760, dur: 0.18, vol: 0.14 });
        break;
      case 'medal':
        this.tone({ type: 'sine', freq: 1568, dur: 0.08, vol: 0.1 });
        this.tone({ type: 'sine', freq: 2093, dur: 0.12, vol: 0.1, at: t + 0.05 });
        break;
      case 'oneUp':
        [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tone({ type: 'triangle', freq: f, dur: 0.12, vol: 0.14, at: t + i * 0.08 }));
        break;
      case 'playerDie':
        this.noise({ freq: 3000, freqEnd: 90, dur: 1.2, vol: 0.6 });
        this.tone({ type: 'sawtooth', freq: 420, freqEnd: 40, dur: 0.9, vol: 0.22 });
        break;
      case 'warning':
        for (let i = 0; i < 6; i++) {
          this.tone({ type: 'square', freq: 880, dur: 0.26, vol: 0.09, at: t + i * 0.55 });
          this.tone({ type: 'square', freq: 660, dur: 0.26, vol: 0.09, at: t + i * 0.55 + 0.27 });
        }
        break;
      case 'launch':
        this.noise({ filter: 'bandpass', freq: 300, freqEnd: 3500, q: 0.8, dur: 1.8, vol: 0.35, attack: 0.4 });
        this.tone({ type: 'sawtooth', freq: 60, freqEnd: 220, dur: 1.5, vol: 0.08, attack: 0.3 });
        break;
      case 'boost':
        this.noise({ filter: 'bandpass', freq: 500, freqEnd: 2600, q: 0.9, dur: 0.7, vol: 0.28, attack: 0.05 });
        this.tone({ type: 'sawtooth', freq: 90, freqEnd: 180, dur: 0.6, vol: 0.07, attack: 0.05 });
        break;
      case 'brake':
        this.noise({ filter: 'lowpass', freq: 1800, freqEnd: 300, q: 0.7, dur: 0.45, vol: 0.18 });
        break;
      case 'select':
        this.tone({ type: 'square', freq: 660, dur: 0.04, vol: 0.06 });
        break;
      case 'confirm':
        this.tone({ type: 'square', freq: 880, freqEnd: 1320, dur: 0.12, vol: 0.09 });
        break;
      case 'clear':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
          this.tone({ type: 'square', freq: f, dur: i === 6 ? 0.6 : 0.13, vol: 0.1, at: t + i * 0.13 }),
        );
        break;
      case 'gameover':
        [392, 349, 311, 262].forEach((f, i) => this.tone({ type: 'triangle', freq: f, dur: 0.35, vol: 0.15, at: t + i * 0.3 }));
        break;
    }
  }

  // ---- music sequencer ----------------------------------------------------
  playMusic(name) {
    if (!this.ctx) {
      this.pendingTrack = name;
      return;
    }
    if (this.track === name) return;
    this.stopMusic();
    const tr = TRACKS[name];
    if (!tr) return;
    this.track = name;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this._schedule(tr), 25);
  }

  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.track = null;
    this.pendingTrack = null;
  }

  _schedule(tr) {
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    const stepDur = 60 / tr.bpm / 4;
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    const len = Math.max(tr.bass.length, tr.lead.length);
    while (this.nextTime < ctx.currentTime + 0.12) {
      this._step(tr, this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % len;
    }
  }

  _step(tr, i, t, sd) {
    const dest = this.musicGain;
    const b = tr.bass[i % tr.bass.length];
    if (b) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = mtof(b);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1400, t);
      f.frequency.exponentialRampToValueAtTime(300, t + sd * tr.bassLen);
      f.Q.value = 5;
      const g = ctx.createGain();
      this._env(g, t, 0.22, 0.004, sd * tr.bassLen);
      osc.connect(f);
      f.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + sd * tr.bassLen + 0.03);
    }
    const l = tr.lead[i % tr.lead.length];
    if (l) {
      const dur = sd * tr.leadLen;
      this.tone({ type: 'square', freq: mtof(l), dur, vol: 0.06, attack: 0.01, at: t, dest });
      this.tone({ type: 'square', freq: mtof(l), dur, vol: 0.04, attack: 0.01, at: t, dest, detune: 9 });
    }
    const d = tr.drums[i % tr.drums.length];
    if (d === 'k') {
      this.tone({ type: 'sine', freq: 150, freqEnd: 42, dur: 0.16, vol: 0.55, at: t, dest });
    } else if (d === 's') {
      this.noise({ filter: 'highpass', freq: 1400, dur: 0.13, vol: 0.22, at: t, dest });
      this.tone({ type: 'triangle', freq: 210, freqEnd: 140, dur: 0.07, vol: 0.12, at: t, dest });
    } else if (d === 'h') {
      this.noise({ filter: 'highpass', freq: 7500, dur: 0.04, vol: 0.07, at: t, dest });
    }
  }
}
