/* ==========================================================================
   G0515: Cryo Planimeter - Web Audio Synthesizer
   Zero external assets required; crisp cryogenic sci-fi sound effects.
   ========================================================================== */

(function (global) {
  'use strict';

  class CryoAudio {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
    }

    playTone({ freq = 440, endFreq = null, type = 'sine', duration = 0.1, gain = 0.08, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(gain, now + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    step(isTrail) {
      if (isTrail) {
        this.playTone({ freq: 580, endFreq: 720, type: 'triangle', duration: 0.055, gain: 0.045 });
      } else {
        this.playTone({ freq: 340, endFreq: 380, type: 'sine', duration: 0.04, gain: 0.03 });
      }
    }

    capture(cellCount) {
      // Shimmering crystalline arpeggio proportional to captured area
      const base = 440 + Math.min(cellCount, 14) * 14;
      this.playTone({ freq: base, type: 'sine', duration: 0.16, gain: 0.08, delay: 0 });
      this.playTone({ freq: base * 1.25, type: 'triangle', duration: 0.18, gain: 0.07, delay: 0.05 });
      this.playTone({ freq: base * 1.5, type: 'sine', duration: 0.24, gain: 0.075, delay: 0.1 });
    }

    overshoot() {
      this.playTone({ freq: 320, endFreq: 210, type: 'sawtooth', duration: 0.18, gain: 0.06 });
    }

    valve(active) {
      if (active) {
        this.playTone({ freq: 280, endFreq: 660, type: 'triangle', duration: 0.13, gain: 0.09 });
        this.playTone({ freq: 880, type: 'sine', duration: 0.1, gain: 0.05, delay: 0.06 });
      } else {
        this.playTone({ freq: 600, endFreq: 240, type: 'triangle', duration: 0.13, gain: 0.08 });
      }
    }

    lockedClick() {
      this.playTone({ freq: 170, endFreq: 120, type: 'square', duration: 0.09, gain: 0.055 });
    }

    fractureHit() {
      this.playTone({ freq: 240, endFreq: 65, type: 'sawtooth', duration: 0.28, gain: 0.11 });
      this.playTone({ freq: 920, endFreq: 180, type: 'square', duration: 0.16, gain: 0.06, delay: 0.02 });
    }

    empWarning() {
      this.playTone({ freq: 680, endFreq: 520, type: 'square', duration: 0.08, gain: 0.045 });
    }

    empPulse() {
      this.playTone({ freq: 180, endFreq: 55, type: 'sawtooth', duration: 0.35, gain: 0.1 });
      this.playTone({ freq: 420, endFreq: 110, type: 'triangle', duration: 0.25, gain: 0.07, delay: 0.03 });
    }

    undo() {
      this.playTone({ freq: 460, endFreq: 310, type: 'sine', duration: 0.11, gain: 0.06 });
    }

    levelComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, type: 'triangle', duration: 0.24, gain: 0.085, delay: idx * 0.09 });
      });
    }

    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, type: 'sine', duration: 0.3, gain: 0.09, delay: idx * 0.085 });
      });
    }

    gameOver() {
      const notes = [330, 277.18, 220, 164.81];
      notes.forEach((n, idx) => {
        this.playTone({ freq: n, type: 'sawtooth', duration: 0.22, gain: 0.065, delay: idx * 0.11 });
      });
    }

    uiClick() {
      this.playTone({ freq: 540, endFreq: 680, type: 'sine', duration: 0.05, gain: 0.04 });
    }
  }

  global.CryoAudio = new CryoAudio();
})(window);
