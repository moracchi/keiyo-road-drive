// ============================================================================
// js/audio.js — Web Audio API プロシージャル走行サウンドエンジン
// （エンジン音+6速ATシフト・ロードノイズ・江戸川大橋ジョイント音・クラクション・ウインカー・ETCチャイム・ニアミス音）
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.muted = false;
      this.started = false;

      // Engine nodes
      this.engOsc1 = null;
      this.engOsc2 = null;
      this.engSub = null;
      this.engFilter = null;
      this.engGain = null;

      // Road & wind noise nodes
      this.noiseGain = null;
      this.noiseFilter = null;

      // Horn nodes
      this.hornGain = null;
      this.hornOsc1 = null;
      this.hornOsc2 = null;
      this.hornActive = false;

      this.lastBlinkerPhase = 0;
    }

    init() {
      if (this.started) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);

        // ---- 1. Engine Synthesizer (multi-oscillator + lowpass warmth) ----
        this.engFilter = this.ctx.createBiquadFilter();
        this.engFilter.type = 'lowpass';
        this.engFilter.frequency.value = 180;
        this.engFilter.Q.value = 2.2;

        this.engGain = this.ctx.createGain();
        this.engGain.gain.value = 0.08;

        this.engOsc1 = this.ctx.createOscillator();
        this.engOsc1.type = 'sawtooth';
        this.engOsc1.frequency.value = 55;

        this.engOsc2 = this.ctx.createOscillator();
        this.engOsc2.type = 'triangle';
        this.engOsc2.frequency.value = 110;

        this.engSub = this.ctx.createOscillator();
        this.engSub.type = 'sine';
        this.engSub.frequency.value = 27.5;

        const g1 = this.ctx.createGain(); g1.gain.value = 0.35;
        const g2 = this.ctx.createGain(); g2.gain.value = 0.45;
        const gSub = this.ctx.createGain(); gSub.gain.value = 0.55;

        this.engOsc1.connect(g1); g1.connect(this.engFilter);
        this.engOsc2.connect(g2); g2.connect(this.engFilter);
        this.engSub.connect(gSub); gSub.connect(this.engFilter);
        this.engFilter.connect(this.engGain);
        this.engGain.connect(this.masterGain);

        this.engOsc1.start();
        this.engOsc2.start();
        this.engSub.start();

        // ---- 2. Filtered Noise for Tire Hum + Wind Rush ----
        const bufSize = this.ctx.sampleRate * 2;
        const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.06) * 1.4;
        }
        const noiseSrc = this.ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf;
        noiseSrc.loop = true;

        this.noiseFilter = this.ctx.createBiquadFilter();
        this.noiseFilter.type = 'bandpass';
        this.noiseFilter.frequency.value = 320;
        this.noiseFilter.Q.value = 0.7;

        this.noiseGain = this.ctx.createGain();
        this.noiseGain.gain.value = 0.0;

        noiseSrc.connect(this.noiseFilter);
        this.noiseFilter.connect(this.noiseGain);
        this.noiseGain.connect(this.masterGain);
        noiseSrc.start();

        // ---- 3. Dual-Tone Japanese Car Horn (400Hz + 500Hz) ----
        this.hornGain = this.ctx.createGain();
        this.hornGain.gain.value = 0.0;
        const hornFilter = this.ctx.createBiquadFilter();
        hornFilter.type = 'bandpass';
        hornFilter.frequency.value = 850;
        hornFilter.Q.value = 1.2;

        this.hornOsc1 = this.ctx.createOscillator();
        this.hornOsc1.type = 'sawtooth';
        this.hornOsc1.frequency.value = 400;
        this.hornOsc2 = this.ctx.createOscillator();
        this.hornOsc2.type = 'sawtooth';
        this.hornOsc2.frequency.value = 500;

        this.hornOsc1.connect(hornFilter);
        this.hornOsc2.connect(hornFilter);
        hornFilter.connect(this.hornGain);
        this.hornGain.connect(this.masterGain);
        this.hornOsc1.start();
        this.hornOsc2.start();

        this.started = true;
      } catch (e) {
        // Gracefully ignore audio errors in headless/restricted browsers
      }
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    setHorn(active) {
      if (!this.started || !this.hornGain) return;
      if (active === this.hornActive) return;
      this.hornActive = active;
      const now = this.ctx.currentTime;
      this.hornGain.gain.setTargetAtTime(active ? 0.16 : 0.0, now, 0.015);
    }

    update(speedKmh, rpm, throttle, blinkerDir, timeSec, paused) {
      if (!this.started || !this.ctx) return;
      const now = this.ctx.currentTime;

      if (paused) {
        this.engGain.gain.setTargetAtTime(0.0, now, 0.05);
        this.noiseGain.gain.setTargetAtTime(0.0, now, 0.05);
        this.setHorn(false);
        return;
      }

      // Map RPM (850..7200) to warm engine harmonics
      const rpmNorm = Math.max(0, Math.min(1, (rpm - 800) / 6200));
      const baseFreq = 44 + rpmNorm * 138;
      this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.engOsc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.04);
      this.engSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

      this.engFilter.frequency.setTargetAtTime(140 + rpmNorm * 680 + throttle * 260, now, 0.05);
      this.engGain.gain.setTargetAtTime(0.075 + rpmNorm * 0.10 + throttle * 0.055, now, 0.05);

      // Tire & wind noise scales smoothly with speed
      const spdNorm = Math.max(0, Math.min(1, speedKmh / 150));
      this.noiseFilter.frequency.setTargetAtTime(220 + spdNorm * 950, now, 0.06);
      this.noiseGain.gain.setTargetAtTime(spdNorm * spdNorm * 0.24, now, 0.06);

      // Turn signal click-clack relay
      if (blinkerDir !== 0) {
        const phase = Math.floor(timeSec * 2.5);
        if (phase !== this.lastBlinkerPhase) {
          this.lastBlinkerPhase = phase;
          this._playClick(phase % 2 === 0 ? 1150 : 880);
        }
      }
    }

    _playClick(freq) {
      if (!this.started || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.03);
    }

    // Bridge expansion joint "ka-thunk!" rhythmic sound on Edogawa Bridge
    playBridgeJoint() {
      if (!this.started || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.07);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    // Authentic Japanese ETC gate chime ("ピンポーン♪")
    playETCChime(isPerfect) {
      if (!this.started || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = isPerfect ? [1046.5, 1318.5, 1568.0] : [880, 659.25];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        g.gain.setValueAtTime(0.001, now + idx * 0.12);
        g.gain.linearRampToValueAtTime(0.20, now + idx * 0.12 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.34);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.36);
      });
    }

    // Clean overtake / near-miss whoosh + chime
    playNearMiss(combo) {
      if (!this.started || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const base = 587 + Math.min(combo, 8) * 55;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.14);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    // Checkpoint pass subtle harmonic ping
    playCheckpoint() {
      if (!this.started || this.muted) return;
      const now = this.ctx.currentTime;
      [659.25, 987.77].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        g.gain.setValueAtTime(0.12, now + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.25);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.26);
      });
    }

    // Collision / guardrail bump thud
    playCollision(heavy) {
      if (!this.started || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(heavy ? 120 : 180, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.24 : 0.12));
      g.gain.setValueAtTime(heavy ? 0.34 : 0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.26 : 0.13));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  }

  Keiyo.SoundEngine = SoundEngine;
})(window);
