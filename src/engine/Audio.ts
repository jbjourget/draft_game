import type { GameSettings } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private lastXpTime = 0;
  private lastHitTime = 0;

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public playFireball(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 320, 120, 0.09, 0.25);
  }

  public playArc(settings: GameSettings): void {
    this.playTone(settings, 'square', 980, 420, 0.08, 0.18);
  }

  public playCyclone(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 170, 290, 0.14, 0.2);
  }

  public playArrows(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 620, 260, 0.1, 0.18);
  }

  public playContagion(settings: GameSettings): void {
    this.playTone(settings, 'sine', 240, 135, 0.15, 0.24);
  }

  public playXp(settings: GameSettings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastXpTime < 0.05) return;
    this.lastXpTime = now;
    this.playTone(settings, 'sine', 660 + Math.random() * 140, 990, 0.06, 0.16);
  }

  public playLoot(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 523, 784, 0.12, 0.3, 0);
    this.playTone(settings, 'triangle', 784, 1046, 0.18, 0.3, 0.09);
  }

  public playLevelUp(settings: GameSettings): void {
    this.playTone(settings, 'triangle', 440, 440, 0.1, 0.3, 0);
    this.playTone(settings, 'triangle', 554, 554, 0.1, 0.3, 0.08);
    this.playTone(settings, 'triangle', 659, 659, 0.12, 0.3, 0.16);
    this.playTone(settings, 'triangle', 880, 880, 0.24, 0.32, 0.24);
  }

  public playPlayerHit(settings: GameSettings): void {
    this.playTone(settings, 'sawtooth', 140, 60, 0.18, 0.38);
  }

  public playEnemyHit(settings: GameSettings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTime < 0.045) return;
    this.lastHitTime = now;
    this.playTone(settings, 'square', 210, 110, 0.04, 0.1);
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
