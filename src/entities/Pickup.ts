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

  public isRelic(): boolean {
    return this.kind === 'move_speed' || this.kind === 'attack_speed' || this.kind === 'attack_damage';
  }

  public getRelicType(): RelicType | null {
    if (this.isRelic()) {
      return this.kind as RelicType;
    }
    return null;
  }

  public update(dt: number, playerPos: Vec2, pickupRadius: number): boolean {
    if (!this.alive) return false;
    this.bobPhase += dt * 4.5;

    const dx = playerPos.x - this.x;
    const dy = playerPos.y - this.y;
    const dist = Math.hypot(dx, dy);

    const effectiveRadius = this.isRelic() || this.kind === 'health' ? pickupRadius * 1.15 : pickupRadius;
    if (dist <= effectiveRadius) {
      this.magnetized = true;
    }

    if (this.magnetized && dist > 1) {
      this.magnetSpeed = Math.min(620, this.magnetSpeed + 620 * dt);
      this.x += (dx / dist) * this.magnetSpeed * dt;
      this.y += (dy / dist) * this.magnetSpeed * dt;
    }

    if (dist <= 20) {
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

    // Faisceau lumineux vertical façon loot rare Path of Exile pour les reliques !
    if (this.isRelic()) {
      const beamColor =
        this.kind === 'move_speed'
          ? 'rgba(56, 189, 248, 0.35)'
          : this.kind === 'attack_speed'
            ? 'rgba(45, 212, 191, 0.35)'
            : 'rgba(245, 158, 11, 0.38)';
      const grad = ctx.createLinearGradient(rx, ry, rx, ry - 86);
      grad.addColorStop(0, beamColor);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(rx - 8, ry - 86, 16, 86);

      ctx.strokeStyle = 'rgba(255, 240, 170, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(rx, ry + 3, 13, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ombre discrète
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(rx, ry + 3, this.isRelic() ? 10 : 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const sprite = sprites.pickups[this.kind];
    const scale = this.isRelic() ? 2.4 : this.kind === 'health' ? 2.2 : 2.0;
    drawSprite(ctx, sprite, rx, ry + 2 + bob, scale, false, 0.5, 0.9);
    ctx.restore();
  }
}
