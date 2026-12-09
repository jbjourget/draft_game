import type { GameSettings } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastXpTime = 0;
  private lastHitTime = 0;

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public playFireball(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 310, 115, 0.09, 0.22);
    this.playFilteredNoise(settings, 900, 0.07, 0.12);
  }

  public playExplosion(settings: GameSettings): void {
    this.playFilteredNoise(settings, 420, 0.14, 0.22);
    this.playTone(settings, 'triangle', 120, 42, 0.15, 0.24);
  }

  public playArc(settings: GameSettings): void {
    this.playTone(settings, 'square', 1020, 440, 0.08, 0.16);
  }

  public playCyclone(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 160, 290, 0.14, 0.18);
    this.playFilteredNoise(settings, 1400, 0.12, 0.1);
  }

  public playArrows(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 640, 270, 0.09, 0.16);
    this.playFilteredNoise(settings, 2200, 0.08, 0.09);
  }

  public playContagion(settings: GameSettings): void {
    this.playTone(settings, 'sine', 240, 130, 0.16, 0.24);
  }

  public playDodgeRoll(settings: GameSettings): void {
    this.playFilteredNoise(settings, 1100, 0.13, 0.24);
    this.playTone(settings, 'sine', 260, 130, 0.1, 0.14);
  }

  public playFlask(settings: GameSettings): void {
    this.playTone(settings, 'sine', 440, 680, 0.09, 0.24, 0);
    this.playTone(settings, 'triangle', 680, 1020, 0.15, 0.26, 0.06);
  }

  public playXp(settings: GameSettings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastXpTime < 0.05) return;
    this.lastXpTime = now;
    this.playTone(settings, 'sine', 660 + Math.random() * 140, 990, 0.06, 0.15);
  }

  public playLoot(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 523, 784, 0.12, 0.26, 0);
    this.playTone(settings, 'triangle', 784, 1046, 0.18, 0.26, 0.08);
  }

  // Loot Filter PoE : son grave + carillon cristallin pour les Orbes de Chaos
  public playChaosDrop(settings: GameSettings): void {
    this.playTone(settings, 'sine', 130, 65, 0.28, 0.42, 0);
    this.playTone(settings, 'triangle', 784, 784, 0.22, 0.34, 0.02);
    this.playTone(settings, 'sine', 1568, 1520, 0.36, 0.3, 0.06);
    this.playTone(settings, 'sine', 2093, 2040, 0.32, 0.18, 0.12);
  }

  // Loot Filter PoE : carillon argenté pour les Reliques
  public playRelicDrop(settings: GameSettings): void {
    this.playTone(settings, 'sine', 196, 98, 0.22, 0.32, 0);
    this.playTone(settings, 'triangle', 659, 659, 0.16, 0.28, 0.02);
    this.playTone(settings, 'sine', 1318, 1290, 0.32, 0.26, 0.08);
  }

  // Loot Filter PoE : résonance majeure pour les Crisis Fragments
  public playFragmentDrop(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 110, 55, 0.45, 0.35, 0);
    this.playTone(settings, 'triangle', 587, 587, 0.3, 0.36, 0.03);
    this.playTone(settings, 'sine', 1175, 1175, 0.48, 0.34, 0.09);
    this.playTone(settings, 'sine', 1760, 1740, 0.55, 0.26, 0.16);
  }

  public playTowerActivate(settings: GameSettings): void {
    this.playTone(settings, 'sine', 220, 440, 0.22, 0.28, 0);
    this.playTone(settings, 'triangle', 440, 660, 0.26, 0.3, 0.14);
    this.playTone(settings, 'sine', 880, 1320, 0.4, 0.28, 0.26);
  }

  public playBreachOpen(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 95, 220, 0.38, 0.32, 0);
    this.playFilteredNoise(settings, 650, 0.35, 0.26);
    this.playTone(settings, 'sine', 440, 210, 0.42, 0.24, 0.15);
  }

  public playBossTelegraph(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 165, 235, 0.22, 0.22, 0);
  }

  public playBossAwaken(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 110, 58, 0.55, 0.4, 0);
    this.playTone(settings, 'triangle', 165, 82, 0.48, 0.32, 0.08);
    this.playFilteredNoise(settings, 320, 0.35, 0.25);
  }

  public playLevelUp(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 440, 440, 0.1, 0.3, 0);
    this.playTone(settings, 'triangle', 554, 554, 0.1, 0.3, 0.08);
    this.playTone(settings, 'triangle', 659, 659, 0.12, 0.3, 0.16);
    this.playTone(settings, 'triangle', 880, 880, 0.24, 0.32, 0.24);
  }

  public playVictory(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 392, 392, 0.14, 0.32, 0);
    this.playTone(settings, 'triangle', 523, 523, 0.14, 0.32, 0.12);
    this.playTone(settings, 'triangle', 659, 659, 0.16, 0.34, 0.24);
    this.playTone(settings, 'triangle', 784, 784, 0.28, 0.36, 0.38);
    this.playTone(settings, 'sine', 1046, 1046, 0.55, 0.32, 0.52);
  }

  public playPlayerHit(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 140, 58, 0.18, 0.38);
    this.playFilteredNoise(settings, 520, 0.1, 0.2);
  }

  public playEnemyHit(settings: GameSettings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.045) return;
    this.lastHitTime = now;
    this.playTone(settings, 'square', 210, 110, 0.04, 0.09);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playFilteredNoise(
    settings: GameSettings,
    cutoffHz: number,
    duration: number,
    gainScale: number
  ): void {
    if (!settings.sfxEnabled || settings.sfxVolume <= 0 || !this.ctx || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = this.ctx.createGain();
    const peak = Math.max(0.001, settings.sfxVolume * gainScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  private playTone(
    settings: GameSettings,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainScale: number,
    delay = 0
  ): void {
    if (!settings.sfxEnabled || settings.sfxVolume <= 0 || !this.ctx) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    const peak = Math.max(0.001, settings.sfxVolume * gainScale);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }
}
