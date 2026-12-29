/**
 * Tiny precision Web Audio micro-flash sound engine.
 * - Ultra-brief filtered relay click + subtle crisp flash transient (~32ms).
 * - Always active (respecting prefers-reduced-motion).
 * - Auto-unlocks on first user gesture and fires a crisp catch-up hero tick sequence
 *   if the initial hero reveal occurred while browser autoplay was still locked.
 */

class RevealSoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    this.lastPlayedAt = 0;
    this.pendingHeroCallback = null;
  }

  queueHeroIfLocked(cb) {
    if (this.unlocked && this.ctx && this.ctx.state === "running") {
      return false;
    }
    this.pendingHeroCallback = cb;
    return true;
  }

  unlock() {
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        const len = Math.floor(this.ctx.sampleRate * 0.04);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.16));
        }
        this.noiseBuffer = buf;
      } catch (_) {
        return;
      }
    }
    const triggerPending = () => {
      this.unlocked = true;
      if (this.pendingHeroCallback && this.ctx && this.ctx.state === "running") {
        const cb = this.pendingHeroCallback;
        this.pendingHeroCallback = null;
        cb();
      }
    };
    if (this.ctx.state === "suspended") {
      this.ctx.resume().then(triggerPending).catch(() => {});
    } else {
      triggerPending();
    }
  }

  _prefersReducedMotion() {
    try {
      return (
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch (_) {
      return false;
    }
  }

  playLineTick(indexOffset = 0, force = false) {
    if (!this.unlocked || !this.ctx) return;
    if (this._prefersReducedMotion()) return;
    if (this.ctx.state !== "running") return;

    const nowMs = performance.now();
    if (!force && nowMs - this.lastPlayedAt < 105) return;
    this.lastPlayedAt = nowMs;

    const t = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(2400 + (indexOffset % 4) * 260, t);
      bp.Q.setValueAtTime(2.6, t);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.024, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.ctx.destination);
      noise.start(t);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq = 980 + (indexOffset % 4) * 110;
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, t + 0.026);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.02, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.044);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.048);
  }
}

export const revealSound = new RevealSoundEngine();
