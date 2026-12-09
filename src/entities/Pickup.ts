import type { CrisisFragmentKind, PickupKind, RelicType, Vec2 } from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';

export class Pickup {
  public x: number;
  public y: number;
  public readonly kind: PickupKind;
  public readonly value: number;
  public alive = true;

  private bobPhase = Math.random() * Math.PI * 2;
  private magnetized = false;
  private magnetSpeed = 240;

  constructor(x: number, y: number, kind: PickupKind, value = 0) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.value = value;
  }

  public isXpGem(): boolean {
    return this.kind === 'xp_small' || this.kind === 'xp_medium' || this.kind === 'xp_large';
  }

  public isRelic(): boolean {
    return this.kind === 'move_speed' || this.kind === 'attack_speed' || this.kind === 'attack_damage';
  }

  public isCrisisFragment(): boolean {
    return (
      this.kind === 'fragment_iron' ||
      this.kind === 'fragment_copper' ||
      this.kind === 'fragment_corrupted'
    );
  }

  public getCrisisFragmentKind(): CrisisFragmentKind | null {
    if (this.kind === 'fragment_iron') return 'iron';
    if (this.kind === 'fragment_copper') return 'copper';
    if (this.kind === 'fragment_corrupted') return 'corrupted';
    return null;
  }

  public isImportantDrop(): boolean {
    return (
      this.isRelic() ||
      this.isCrisisFragment() ||
      this.kind === 'chaos_orb' ||
      this.kind === 'xp_magnet'
    );
  }

  public getRelicType(): RelicType | null {
    if (this.isRelic()) {
      return this.kind as RelicType;
    }
    return null;
  }

  public forceMagnetize(): void {
    this.magnetized = true;
    this.magnetSpeed = Math.max(this.magnetSpeed, 580);
  }

  public update(dt: number, playerPos: Vec2, pickupRadius: number): boolean {
    if (!this.alive) return false;
    this.bobPhase += dt * 4.5;

    const dx = playerPos.x - this.x;
    const dy = playerPos.y - this.y;
    const dist = Math.hypot(dx, dy);

    const effectiveRadius =
      this.isImportantDrop() || this.kind === 'health' ? pickupRadius * 1.2 : pickupRadius;
    if (dist <= effectiveRadius) {
      this.magnetized = true;
    }

    if (this.magnetized && dist > 1) {
      this.magnetSpeed = Math.min(820, this.magnetSpeed + 740 * dt);
      this.x += (dx / dist) * this.magnetSpeed * dt;
      this.y += (dy / dist) * this.magnetSpeed * dt;
    }

    if (dist <= 22) {
      this.alive = false;
      return true;
    }
    return false;
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteBank): void {
    const bob = Math.sin(this.bobPhase) * 2.5;
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);

    ctx.save();

    // Faisceau lumineux additif PoE pour Reliques, Orbes de Chaos, Aimants et Crisis Fragments
    if (this.isImportantDrop()) {
      const isFragment = this.isCrisisFragment();
      const beamHeight = isFragment ? 155 : 98;
      const beamColor =
        this.kind === 'fragment_iron'
          ? 'rgba(56, 189, 248, 0.72)'
          : this.kind === 'fragment_copper'
            ? 'rgba(251, 146, 60, 0.72)'
            : this.kind === 'fragment_corrupted'
              ? 'rgba(244, 63, 94, 0.72)'
              : this.kind === 'chaos_orb'
                ? 'rgba(250, 204, 21, 0.62)'
                : this.kind === 'xp_magnet'
                  ? 'rgba(56, 189, 248, 0.52)'
                  : this.kind === 'move_speed'
                    ? 'rgba(56, 189, 248, 0.44)'
                    : this.kind === 'attack_speed'
                      ? 'rgba(45, 212, 191, 0.44)'
                      : 'rgba(245, 158, 11, 0.48)';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(rx, ry, rx, ry - beamHeight);
      grad.addColorStop(0, beamColor);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      const beamW = isFragment ? 22 : 16;
      ctx.fillRect(rx - beamW / 2, ry - beamHeight, beamW, beamHeight);
      ctx.restore();

      ctx.strokeStyle =
        this.kind === 'fragment_iron' || this.kind === 'xp_magnet'
          ? 'rgba(125, 211, 252, 0.92)'
          : this.kind === 'fragment_corrupted'
            ? 'rgba(251, 113, 133, 0.92)'
            : 'rgba(254, 240, 138, 0.92)';
      ctx.lineWidth = isFragment ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.ellipse(rx, ry + 3, isFragment ? 18 : 14, isFragment ? 8 : 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(rx, ry + 3, this.isImportantDrop() ? 10 : 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const sprite = sprites.pickups[this.kind];
    const scale = this.isCrisisFragment()
      ? 2.7
      : this.kind === 'chaos_orb'
        ? 1.2
        : this.kind === 'xp_magnet'
          ? 2.4
          : this.isRelic()
            ? 2.3
            : this.kind === 'health'
              ? 2.2
              : 2.0;
    drawSprite(ctx, sprite, rx, ry + 2 + bob, scale, false, 0.5, 0.9);
    ctx.restore();
  }
}
