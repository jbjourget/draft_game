import type { PickupKind, RelicType, Vec2 } from '../engine/types';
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

  public isImportantDrop(): boolean {
    return this.isRelic() || this.kind === 'chaos_orb' || this.kind === 'xp_magnet';
  }

  public getRelicType(): RelicType | null {
    if (this.isRelic()) {
      return this.kind as RelicType;
    }
    return null;
  }

  public forceMagnetize(): void {
    this.magnetized = true;
    this.magnetSpeed = Math.max(this.magnetSpeed, 560);
  }

  public update(dt: number, playerPos: Vec2, pickupRadius: number): boolean {
    if (!this.alive) return false;
    this.bobPhase += dt * 4.5;

    const dx = playerPos.x - this.x;
    const dy = playerPos.y - this.y;
    const dist = Math.hypot(dx, dy);

    const effectiveRadius =
      this.isImportantDrop() || this.kind === 'health' ? pickupRadius * 1.15 : pickupRadius;
    if (dist <= effectiveRadius) {
      this.magnetized = true;
    }

    if (this.magnetized && dist > 1) {
      this.magnetSpeed = Math.min(780, this.magnetSpeed + 720 * dt);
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

    // Faisceau lumineux PoE pour les Reliques, Orbes de Chaos et Aimants à XP
    if (this.isImportantDrop()) {
      const beamColor =
        this.kind === 'chaos_orb'
          ? 'rgba(234, 179, 8, 0.48)'
          : this.kind === 'xp_magnet'
            ? 'rgba(56, 189, 248, 0.45)'
            : this.kind === 'move_speed'
              ? 'rgba(56, 189, 248, 0.35)'
              : this.kind === 'attack_speed'
                ? 'rgba(45, 212, 191, 0.35)'
                : 'rgba(245, 158, 11, 0.38)';
      const grad = ctx.createLinearGradient(rx, ry, rx, ry - 92);
      grad.addColorStop(0, beamColor);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(rx - 8, ry - 92, 16, 92);

      ctx.strokeStyle =
        this.kind === 'xp_magnet'
          ? 'rgba(125, 211, 252, 0.9)'
          : 'rgba(254, 240, 138, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(rx, ry + 3, 14, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(rx, ry + 3, this.isImportantDrop() ? 10 : 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const sprite = sprites.pickups[this.kind];
    const scale =
      this.kind === 'chaos_orb' || this.kind === 'xp_magnet'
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
