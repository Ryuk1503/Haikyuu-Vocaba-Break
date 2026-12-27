/**
 * HAIKYU!! VOBACA!! BREAK — Tactile Web Audio API Sound FX Engine
 * Zero external audio assets required; crisp dry sports-tabletop sound palette:
 * - Card place thud/slap, card draw flick, phase chime, volleyball spike smack,
 *   Receive/Block clash impact, skill activation chime, referee whistle.
 */

const SOUND_STORAGE_KEY = 'vobaca_sound_enabled';
const SFX_VOL_KEY = 'vobaca_sfx_volume';
const CROWD_VOL_KEY = 'vobaca_crowd_volume';
const BASE_AMBIENCE_VOL = 0.13;

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.sfxMasterGain = null;
    const saved = localStorage.getItem(SOUND_STORAGE_KEY);
    this.enabled = saved === null ? true : saved === 'true';
    const savedSfx = Number(localStorage.getItem(SFX_VOL_KEY));
    const savedCrowd = Number(localStorage.getItem(CROWD_VOL_KEY));
    this.sfxVolume = Number.isFinite(savedSfx) && localStorage.getItem(SFX_VOL_KEY) !== null ? Math.max(0, Math.min(100, Math.round(savedSfx))) : 100;
    this.crowdVolume = Number.isFinite(savedCrowd) && localStorage.getItem(CROWD_VOL_KEY) !== null ? Math.max(0, Math.min(100, Math.round(savedCrowd))) : 100;
    this.noiseBuffer = null;

    // Bundled real stadium audio assets (embedded inside Tauri .exe & web build)
    this.ambienceWanted = false;
    this.ambienceTargetVol = BASE_AMBIENCE_VOL * (this.crowdVolume / 100);
    this.ambienceAudio = null;
    this.ambienceFadeRaf = null;
    this.activeCelebrations = [];
    this.celebrationTimers = [];
    this.unlockBound = false;
  }

  getSfxVolume() {
    return this.sfxVolume;
  }

  setSfxVolume(pct) {
    this.sfxVolume = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    localStorage.setItem(SFX_VOL_KEY, String(this.sfxVolume));
    if (this.sfxMasterGain && this.ctx) {
      this.sfxMasterGain.gain.setValueAtTime(this.sfxVolume / 100, this.ctx.currentTime);
    }
  }

  getCrowdVolume() {
    return this.crowdVolume;
  }

  setCrowdVolume(pct) {
    this.crowdVolume = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    localStorage.setItem(CROWD_VOL_KEY, String(this.crowdVolume));
    this.ambienceTargetVol = BASE_AMBIENCE_VOL * (this.crowdVolume / 100);
    if (this.ambienceTargetVol <= 0.0005) {
      this.pauseAmbienceImmediate();
      this.stopCelebrations();
    } else if (this.enabled && this.ambienceWanted) {
      if (this.ambienceAudio && !this.ambienceAudio.paused) {
        if (this.ambienceFadeRaf) { this.ambienceFadeRaf(); this.ambienceFadeRaf = null; }
        this.ambienceAudio.volume = this.ambienceTargetVol;
      } else {
        this.resumeAmbiencePlayback();
      }
    }
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    localStorage.setItem(SOUND_STORAGE_KEY, String(this.enabled));
    if (this.enabled) {
      this.playUiClick();
      if (this.ambienceWanted) this.resumeAmbiencePlayback();
    } else {
      this.pauseAmbienceImmediate();
      this.stopCelebrations();
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  ensureContext() {
    if (!this.enabled || this.sfxVolume <= 0) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (!this.sfxMasterGain && this.ctx) {
        this.sfxMasterGain = this.ctx.createGain();
        this.sfxMasterGain.gain.value = this.sfxVolume / 100;
        this.sfxMasterGain.connect(this.ctx.destination);
      } else if (this.sfxMasterGain) {
        this.sfxMasterGain.gain.value = this.sfxVolume / 100;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const sampleRate = this.ctx.sampleRate;
        const len = Math.floor(sampleRate * 0.35);
        const buf = this.ctx.createBuffer(1, len, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  // Subtle crisp UI button click
  playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.sfxMasterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Crisp paper flick when drawing a card
  playCardDraw() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(4200, now + 0.075);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter).connect(gain).connect(this.sfxMasterGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  // Dry punchy card slam onto playmat (matches test.mp4 card placement thud)
  playCardPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low membrane thud
    const osc = ctx.createOscillator();
    const gOsc = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.095);
    gOsc.gain.setValueAtTime(0.32, now);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gOsc).connect(this.sfxMasterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Crisp card-slap transient
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);
      filter.Q.value = 0.9;
      const gN = ctx.createGain();
      gN.gain.setValueAtTime(0.22, now);
      gN.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      src.connect(filter).connect(gN).connect(this.sfxMasterGain);
      src.start(now);
      src.stop(now + 0.06);
    }
  }

  // Clean two-note phase sweep chime (matches test.mp4 phase banner)
  playPhaseChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 783.99]; // C5 -> G5
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain).connect(this.sfxMasterGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  // Tight leather volleyball smack when ball launches over the net
  playVolleyballHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gOsc = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.12);
    gOsc.gain.setValueAtTime(0.38, now);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gOsc).connect(this.sfxMasterGain);
    osc.start(now);
    osc.stop(now + 0.15);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.value = 1.6;
      const gN = ctx.createGain();
      gN.gain.setValueAtTime(0.32, now);
      gN.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(filter).connect(gN).connect(this.sfxMasterGain);
      src.start(now);
      src.stop(now + 0.075);
    }
  }

  // Clash result sound (Receive success vs Block shutdown)
  playClashResult(kind = 'receive') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Impact punch
    const impact = ctx.createOscillator();
    const gImp = ctx.createGain();
    impact.type = 'sine';
    impact.frequency.setValueAtTime(kind === 'block' ? 140 : 190, now);
    impact.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    gImp.gain.setValueAtTime(kind === 'block' ? 0.42 : 0.28, now);
    gImp.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    impact.connect(gImp).connect(this.sfxMasterGain);
    impact.start(now);
    impact.stop(now + 0.19);

    // Harmonic confirm chord
    const chord = kind === 'block' ? [392.0, 587.33, 783.99] : [523.25, 659.25, 783.99];
    chord.forEach((freq, idx) => {
      const t = now + 0.04 + idx * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'block' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(kind === 'block' ? 1800 : 2600, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(kind === 'block' ? 0.08 : 0.1, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(filter).connect(gain).connect(this.sfxMasterGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  // Rising sparkle triad for Skill / Event activation
  playSkillTrigger() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain).connect(this.sfxMasterGain);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  // Crisp sports referee whistle on Set Point / Victory
  playWhistle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const master = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2880, now);
    osc2.frequency.setValueAtTime(3020, now);

    // Classic pea-whistle trill
    lfo.frequency.setValueAtTime(36, now);
    lfoGain.gain.setValueAtTime(75, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.11, now + 0.03);
    master.gain.setValueAtTime(0.1, now + 0.34);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    osc1.connect(master);
    osc2.connect(master);
    master.connect(this.sfxMasterGain);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + 0.47);
    osc2.stop(now + 0.47);
    lfo.stop(now + 0.47);
  }

  // =========================================================================
  // STADIUM CROWD AMBIENCE LOOP + SET / MATCH VICTORY APPLAUSE & CHEERING
  // =========================================================================
  ensureAmbienceAudio() {
    if (typeof Audio === 'undefined') return null;
    if (!this.ambienceAudio) {
      const a = new Audio('assets/audio/crowd-ambience.mp3');
      a.loop = true;
      a.preload = 'auto';
      a.volume = 0;
      this.ambienceAudio = a;
    }
    return this.ambienceAudio;
  }

  fadeAudioVolume(audio, toVol, durationMs, onDone = null) {
    if (!audio) return null;
    const fromVol = audio.volume;
    const start = performance.now();
    let rafId = null;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / Math.max(1, durationMs));
      audio.volume = Math.max(0, Math.min(1, fromVol + (toVol - fromVol) * t));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else if (onDone) {
        onDone();
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => { if (rafId) cancelAnimationFrame(rafId); };
  }

  bindAutoplayUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.ambienceWanted && this.enabled) {
        this.resumeAmbiencePlayback();
      }
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      this.unlockBound = false;
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  resumeAmbiencePlayback() {
    const a = this.ensureAmbienceAudio();
    if (!a || !this.enabled || !this.ambienceWanted || this.ambienceTargetVol <= 0.0005) return;
    if (this.ambienceFadeRaf) { this.ambienceFadeRaf(); this.ambienceFadeRaf = null; }
    const p = a.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (!this.ambienceWanted || !this.enabled) { a.pause(); return; }
        this.ambienceFadeRaf = this.fadeAudioVolume(a, this.ambienceTargetVol, 900);
      }).catch(() => {
        this.bindAutoplayUnlock();
      });
    } else {
      this.ambienceFadeRaf = this.fadeAudioVolume(a, this.ambienceTargetVol, 900);
    }
  }

  pauseAmbienceImmediate() {
    if (this.ambienceFadeRaf) { this.ambienceFadeRaf(); this.ambienceFadeRaf = null; }
    if (this.ambienceAudio) {
      this.ambienceAudio.pause();
      this.ambienceAudio.volume = 0;
    }
  }

  startMatchAmbience() {
    this.ambienceWanted = true;
    if (!this.enabled) return;
    this.resumeAmbiencePlayback();
  }

  stopMatchAmbience() {
    this.ambienceWanted = false;
    this.stopCelebrations();
    if (this.ambienceFadeRaf) { this.ambienceFadeRaf(); this.ambienceFadeRaf = null; }
    const a = this.ambienceAudio;
    if (!a || a.paused) {
      if (a) { a.currentTime = 0; a.volume = 0; }
      return;
    }
    this.ambienceFadeRaf = this.fadeAudioVolume(a, 0, 420, () => {
      if (!this.ambienceWanted) {
        a.pause();
        a.currentTime = 0;
      }
    });
  }

  stopCelebrations() {
    for (const tid of this.celebrationTimers) clearTimeout(tid);
    this.celebrationTimers = [];
    for (const item of this.activeCelebrations) {
      if (item.cancelFade) item.cancelFade();
      try { item.audio.pause(); item.audio.currentTime = 0; } catch {}
    }
    this.activeCelebrations = [];
  }

  playAudioClip(src, { volume = 0.42, maxDurationMs = 5000, fadeOutMs = 900, delayMs = 0 } = {}) {
    const scaledVol = volume * (this.crowdVolume / 100);
    if (!this.enabled || scaledVol <= 0.001 || typeof Audio === 'undefined') return;
    const launch = () => {
      if (!this.enabled || this.crowdVolume <= 0) return;
      const audio = new Audio(src);
      audio.volume = Math.min(1, scaledVol);
      const entry = { audio, cancelFade: null };
      this.activeCelebrations.push(entry);
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});

      const fadeAt = Math.max(250, maxDurationMs - fadeOutMs);
      const tFade = setTimeout(() => {
        entry.cancelFade = this.fadeAudioVolume(audio, 0, fadeOutMs, () => {
          try { audio.pause(); } catch {}
          this.activeCelebrations = this.activeCelebrations.filter((x) => x !== entry);
        });
      }, fadeAt);
      this.celebrationTimers.push(tFade);
    };

    if (delayMs > 0) {
      this.celebrationTimers.push(setTimeout(launch, delayMs));
    } else {
      launch();
    }
  }

  // Applause & cheering burst on winning a Set
  playSetWinCelebration() {
    if (!this.enabled) return;
    this.stopCelebrations();
    this.playAudioClip('assets/audio/set-win-applause.mp3', {
      volume: 0.42,
      maxDurationMs: 4400,
      fadeOutMs: 950,
    });
  }

  // Huge stadium cheering & roaring applause on Match Victory
  playMatchWinCelebration() {
    if (!this.enabled) return;
    this.stopCelebrations();
    this.playAudioClip('assets/audio/match-win-cheer.mp3', {
      volume: 0.46,
      maxDurationMs: 7400,
      fadeOutMs: 1300,
    });
    this.playAudioClip('assets/audio/set-win-applause.mp3', {
      volume: 0.34,
      maxDurationMs: 6800,
      fadeOutMs: 1200,
      delayMs: 220,
    });
  }

  // Crisp foil-pack rip sound when tearing open a Booster Pack / Box
  playPackRip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.28;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(5200, now + dur);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(this.sfxMasterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // Card flip sound inside Pack Opening (escalates for Rare / SR / SEC-UT pulls!)
  playCardFlip(tier = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playCardDraw();
    if (tier < 2) return;

    const now = ctx.currentTime;
    const chords = {
      2: [587.33, 880.0], // Parallel / Promo crisp chime
      3: [523.25, 659.25, 783.99, 1046.5], // SR / SRP bright arpeggio
      4: [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98], // UT / UTP / SEC triumphant fanfare
    };
    const notes = chords[tier] || chords[2];
    notes.forEach((freq, i) => {
      const t = now + i * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tier >= 4 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(tier >= 4 ? 0.14 : 0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (tier >= 4 ? 0.42 : 0.25));
      osc.connect(gain).connect(this.sfxMasterGain);
      osc.start(t);
      osc.stop(t + (tier >= 4 ? 0.44 : 0.27));
    });
  }

  // Clean metallic chime when crafting or dismantling cards for VB Dust
  playCraftDust() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [698.46, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(this.sfxMasterGain);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }
}
