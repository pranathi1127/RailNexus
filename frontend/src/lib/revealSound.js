/**
 * Audio playback engine for the cropped 0.5s camera-flash sound effect
 * (`/camera-flash-0.5s.wav`), decoded via Web Audio API for low-latency playback.
 * - Preloads the audio bytes immediately on startup.
 * - Unlocks on first user gesture (browser autoplay policy).
 * - Fires the pending Hero cue on unlock if the Hero appeared while audio was locked.
 * - Respects prefers-reduced-motion.
 */

const FLASH_SFX_URL = "/camera-flash-0.5s.wav";

class RevealSoundEngine {
  constructor() {
    this.ctx = null;
    this.rawBytes = null;
    this.buffer = null;
    this.loadingPromise = null;
    this.unlocked = false;
    this.suppressed = false;
    this.lastPlayedAt = 0;
    this.pendingHeroCallback = null;

    if (typeof window !== "undefined") {
      this._preload();
    }
  }

  _preload() {
    if (this.loadingPromise || typeof fetch === "undefined") return this.loadingPromise;
    this.loadingPromise = fetch(FLASH_SFX_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Audio fetch failed (${res.status})`);
        return res.arrayBuffer();
      })
      .then((bytes) => {
        this.rawBytes = bytes;
        if (this.ctx && !this.buffer) {
          return this._decode();
        }
        return undefined;
      })
      .catch(() => {
        // Ignore network/test environment errors silently
      });
    return this.loadingPromise;
  }

  _decode() {
    if (!this.ctx || !this.rawBytes || this.buffer) return Promise.resolve();
    const copy = this.rawBytes.slice(0);
    return this.ctx
      .decodeAudioData(copy)
      .then((decoded) => {
        this.buffer = decoded;
      })
      .catch(() => {
        // Ignore decode errors
      });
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
      } catch (_) {
        return;
      }
    }

    const finalize = () => {
      this.unlocked = true;
      const playPending = () => {
        if (this.pendingHeroCallback && this.ctx && this.ctx.state === "running") {
          const cb = this.pendingHeroCallback;
          this.pendingHeroCallback = null;
          cb();
        }
      };
      if (this.buffer) {
        playPending();
      } else {
        (this.loadingPromise || this._preload() || Promise.resolve())
          .then(() => this._decode())
          .then(playPending);
      }
    };

    if (this.ctx.state === "suspended") {
      this.ctx.resume().then(finalize).catch(() => {});
    } else {
      finalize();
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

  setSuppressed(flag) {
    this.suppressed = Boolean(flag);
  }

  playLineTick(_indexOffset = 0, force = false) {
    if (this.suppressed) return;
    if (!this.unlocked || !this.ctx || !this.buffer) return;
    if (this._prefersReducedMotion()) return;
    if (this.ctx.state !== "running") return;

    const nowMs = performance.now();
    // Rate-limit cleanly so the 0.5s camera flash clip stays crisp without muddy stacking
    if (!force && nowMs - this.lastPlayedAt < 210) return;
    this.lastPlayedAt = nowMs;

    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.42, this.ctx.currentTime);

    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(this.ctx.currentTime, 0, Math.min(0.5, this.buffer.duration));
  }
}

export const revealSound = new RevealSoundEngine();
