/**
 * Unified Sound Engine for MONARCH CASINO
 *
 * - Supports custom MP3/WAV overrides from:
 *     /assets/sounds/slots/<name>.(mp3|wav)
 *     /assets/sounds/lucky_jet/<name>.(mp3|wav)
 * - Falls back automatically to soft, non-fatiguing Web Audio API synthesis
 *   when custom files are not present in the folder.
 * - Global mute silences and stops all active playback immediately.
 */

const SLOT_BASE = '/assets/sounds/slots';
const JET_BASE = '/assets/sounds/lucky_jet';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    // Cache resolved audio URLs (or null if neither .mp3 nor .wav exists)
    this.resolvedCache = new Map();
    this.probingCache = new Map();
    this.activeAudios = new Set();
    this.spinAudio = null;
    this.takeAudio = null;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.slotSpinStop();
      this.slotTakeStop();
      this.activeAudios.forEach((audio) => {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore pause errors
        }
      });
      this.activeAudios.clear();
    }
  }

  /**
   * Probes `<base>/<name>.mp3` then `<base>/<name>.wav` once and caches the result.
   * Returns URL string if found, or null if absent.
   */
  async resolveCustomFile(base, name) {
    const key = `${base}/${name}`;
    if (this.resolvedCache.has(key)) {
      return this.resolvedCache.get(key);
    }
    if (this.probingCache.has(key)) {
      return this.probingCache.get(key);
    }

    const probe = (async () => {
      for (const ext of ['mp3', 'wav']) {
        const url = `${key}.${ext}`;
        try {
          const res = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && !contentType.includes('text/html')) {
            this.resolvedCache.set(key, url);
            return url;
          }
        } catch {
          // Ignore network probe error and try next extension
        }
      }
      this.resolvedCache.set(key, null);
      return null;
    })();

    this.probingCache.set(key, probe);
    const result = await probe;
    this.probingCache.delete(key);
    return result;
  }

  playCustomOrFallback(base, name, volume, fallbackFn) {
    if (this.muted) return;
    const key = `${base}/${name}`;

    if (this.resolvedCache.has(key)) {
      const url = this.resolvedCache.get(key);
      if (url) {
        this.playAudioFile(url, volume);
      } else {
        fallbackFn();
      }
      return;
    }

    // First-time probe: resolve asynchronously; if missing, play fallback immediately
    this.resolveCustomFile(base, name).then((url) => {
      if (this.muted) return;
      if (url) {
        this.playAudioFile(url, volume);
      } else {
        fallbackFn();
      }
    });
  }

  playAudioFile(url, volume = 0.65) {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, volume));
      this.activeAudios.add(audio);
      const cleanup = () => this.activeAudios.delete(audio);
      audio.addEventListener('ended', cleanup, { once: true });
      audio.addEventListener('error', cleanup, { once: true });
      audio.play().catch(cleanup);
    } catch {
      // Ignore playback errors
    }
  }

  playTone(freq, duration = 0.08, type = 'sine', volume = 0.055, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // ===== UI SOFT CLICK (used in Lobby / Menus / Modals, NEVER on Slot SPIN) =====
  click() {
    this.playTone(520, 0.04, 'sine', 0.035);
  }

  // ===== SLOT SOUNDS =====
  slotSpinStart() {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      if (!this.spinAudio) {
        this.spinAudio = new Audio(`${SLOT_BASE}/spin.mp4`);
        this.spinAudio.preload = 'auto';
        this.spinAudio.loop = true;
        this.spinAudio.volume = 0.72;
      }
      this.spinAudio.pause();
      this.spinAudio.currentTime = 0;
      this.activeAudios.add(this.spinAudio);
      const playPromise = this.spinAudio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } catch {
      // Never block spin if audio fails
    }
  }

  slotSpinStop() {
    if (!this.spinAudio) return;
    try {
      this.spinAudio.pause();
      this.spinAudio.currentTime = 0;
      this.activeAudios.delete(this.spinAudio);
    } catch {
      // Ignore stop errors
    }
  }

  slotTakeStart() {
    if (this.muted || typeof Audio === 'undefined') return;
    try {
      this.slotSpinStop();
      if (!this.takeAudio) {
        this.takeAudio = new Audio(`${SLOT_BASE}/take.mp3`);
        this.takeAudio.preload = 'auto';
        this.takeAudio.volume = 0.78;
      }
      this.takeAudio.pause();
      this.takeAudio.currentTime = 0;
      this.activeAudios.add(this.takeAudio);
      const playPromise = this.takeAudio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } catch {
      // Never block win collection if audio fails
    }
  }

  slotTakeStop() {
    if (!this.takeAudio) return;
    try {
      this.takeAudio.pause();
      this.takeAudio.currentTime = 0;
      this.activeAudios.delete(this.takeAudio);
    } catch {
      // Ignore stop errors
    }
  }

  slotStop() {
    this.playCustomOrFallback(SLOT_BASE, 'stop', 0.6, () => {
      this.playTone(260, 0.065, 'triangle', 0.065, 0);
      this.playTone(180, 0.075, 'sine', 0.055, 0.03);
    });
  }

  slotWin(isBig = false) {
    const name = isBig ? 'big_win' : 'win';
    this.playCustomOrFallback(SLOT_BASE, name, 0.7, () => {
      const notes = isBig
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        this.playTone(n, isBig ? 0.2 : 0.13, 'sine', isBig ? 0.065 : 0.055, idx * 0.075);
      });
    });
  }

  slotLineCount(stepIndex = 0) {
    this.playCustomOrFallback(SLOT_BASE, 'line_count', 0.55, () => {
      const freq = Math.min(1080, 490 + stepIndex * 50);
      this.playTone(freq, 0.085, 'sine', 0.055);
    });
  }

  slotTakeTick() {
    this.playCustomOrFallback(SLOT_BASE, 'take_tick', 0.5, () => {
      this.playTone(880, 0.04, 'sine', 0.045);
    });
  }

  slotTakeDone() {
    this.playCustomOrFallback(SLOT_BASE, 'take_done', 0.65, () => {
      this.playTone(659.25, 0.08, 'sine', 0.055, 0);
      this.playTone(987.77, 0.14, 'sine', 0.06, 0.06);
    });
  }

  // ===== LUCKY JET DEDICATED SOUND CHANNEL =====
  jetLaunch() {
    this.playCustomOrFallback(JET_BASE, 'launch', 0.65, () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.34);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  jetTick(multiplier = 1.0) {
    this.playCustomOrFallback(JET_BASE, 'tick', 0.38, () => {
      const freq = Math.min(1150, 380 + Math.log(Math.max(1, multiplier)) * 220);
      this.playTone(freq, 0.05, 'sine', 0.032);
    });
  }

  jetCashout() {
    this.playCustomOrFallback(JET_BASE, 'cashout', 0.7, () => {
      this.playTone(587.33, 0.09, 'sine', 0.065, 0);
      this.playTone(880, 0.14, 'sine', 0.065, 0.065);
      this.playTone(1174.66, 0.2, 'sine', 0.065, 0.14);
    });
  }

  jetCrash() {
    this.playCustomOrFallback(JET_BASE, 'crash', 0.72, () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.32);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }
}

export const soundEngine = new SoundEngine();
