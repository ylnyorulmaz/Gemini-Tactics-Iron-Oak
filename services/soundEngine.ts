import { UnitType } from '../types';

/**
 * 100% Offline, Zero-Asset Procedural Web Audio Foley Engine.
 * Synthesizes layered wood clicks, steel rings, bowstring snaps, fireballs,
 * cavalry shock charges, and brass war-horns with 0ms latency.
 */
class TacticalSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.7;

  public configure(muted: boolean, volume: number) {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private getContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.01 || typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private jitter(base: number, pct = 0.06): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  private level(scale = 1): number {
    return Math.min(0.5, this.volume * 0.28 * scale);
  }

  // Tactile carved-wood chess piece pickup click
  public playSelect() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.jitter(360, 0.05), now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.038);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(this.level(0.7), now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Weighted tabletop wood piece placement / gallop thud
  public playMove(unitType: UnitType) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const pattern =
      unitType === UnitType.CAVALRY
        ? [0, 0.065, 0.13]
        : unitType === UnitType.HEAVY_INFANTRY
          ? [0, 0.095]
          : [0];

    pattern.forEach((offset, idx) => {
      const t = now + offset;
      // Low wood body thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const startF =
        unitType === UnitType.HEAVY_INFANTRY ? 130 : unitType === UnitType.CAVALRY ? 195 : 175;
      osc.frequency.setValueAtTime(this.jitter(startF + idx * 14), t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.06);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(this.level(0.95), t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);

      // Crisp tabletop tap transient
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950, t);
      bp.Q.setValueAtTime(2.2, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(this.level(0.42), t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.032);
    });
  }

  // Distinct weapon Foley per class
  public playAttack(unitType: UnitType) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (unitType === UnitType.CROSSBOW || unitType === UnitType.ARCHER) {
      // Mechanical string snap + air whistle
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(
        this.jitter(unitType === UnitType.CROSSBOW ? 390 : 520),
        now
      );
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(unitType === UnitType.CROSSBOW ? 1100 : 1700, now);
      filter.Q.setValueAtTime(2.6, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.level(0.95), now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
      return;
    }

    if (unitType === UnitType.MAGE) {
      // Resonant arcane chord sweep
      [330, 495, 660].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(this.jitter(freq), now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.85, now + 0.19);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(this.level(0.4), now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      });
      return;
    }

    // Steel blade slash + metallic ring overtones
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(unitType === UnitType.PIKEMAN ? 2300 : 1500, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(this.level(0.75), now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);

    // Metallic blade shimmer
    [1380, 2140].forEach((f) => {
      const ring = ctx.createOscillator();
      const rGain = ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(this.jitter(f, 0.04), now);
      rGain.gain.setValueAtTime(0.0001, now);
      rGain.gain.linearRampToValueAtTime(this.level(0.24), now + 0.005);
      rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      ring.connect(rGain);
      rGain.connect(ctx.destination);
      ring.start(now);
      ring.stop(now + 0.16);
    });
  }

  public playImpact(isCrit: boolean) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Punchy sub-bass impact body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isCrit ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isCrit ? 195 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (isCrit ? 0.22 : 0.13));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isCrit ? 900 : 520, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(this.level(isCrit ? 1.3 : 0.95), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isCrit ? 0.24 : 0.15));

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);

    if (isCrit) {
      // Sharp armor-crack transient
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1800, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(this.level(0.8), now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.12);
    }
  }

  // Deep Fireball explosion boom + crackle
  public playFireball() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.42);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(this.level(1.35), now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.48);

    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    sGain.gain.setValueAtTime(this.level(1.2), now);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    sub.connect(sGain);
    sGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.38);
  }

  // Rapid 3-arrow volley whoosh
  public playVolley() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    [0, 0.06, 0.12].forEach((offset) => {
      const t = now + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, t);
      bp.frequency.exponentialRampToValueAtTime(750, t + 0.11);
      bp.Q.setValueAtTime(3, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.level(0.7), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.13);
    });
  }

  // Warm brass rally horn / phalanx shield lock
  public playBuff(isShield: boolean) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isShield) {
      // Heavy metallic shield lock clank
      [340, 680, 1020].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(this.level(0.55 - idx * 0.12), now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      });
      return;
    }

    // Heroic warm horn fifth for Guardian Rally
    [293.66, 440, 587.33].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(this.level(0.45), t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playRout() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.34);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(this.level(0.75), now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playTurnChange(isPlayerTurn: boolean) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isPlayerTurn ? [392, 523.25] : [329.63, 246.94];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(this.level(0.6), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  public playGameEnd(isVictory: boolean) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isVictory ? [392, 493.88, 587.33, 783.99] : [329.63, 293.66, 261.63, 196];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(this.level(0.8), start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }
}

export const soundEngine = new TacticalSoundEngine();
