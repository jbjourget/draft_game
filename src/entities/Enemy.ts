import type { Vec2 } from '../engine/types';

export class Enemy {
  public x: number;
  public y: number;
  public readonly size = 28;
  public readonly collisionRadius = 15;
  public alive = true;

  private readonly speed = 135;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  public update(dt: number, target: Vec2): void {
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.001) {
      this.x += (dx / dist) * this.speed * dt;
      this.y += (dy / dist) * this.speed * dt;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const half = this.size / 2;

    ctx.save();
    // Ombre légère
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(this.x - half + 2, this.y - half + 4, this.size, this.size);

    // Carré rouge principal
    ctx.fillStyle = '#e63946';
    ctx.strokeStyle = '#590d16';
    ctx.lineWidth = 2.5;
    ctx.fillRect(this.x - half, this.y - half, this.size, this.size);
    ctx.strokeRect(this.x - half, this.y - half, this.size, this.size);

    // Détail géométrique intérieur pour un meilleur contraste
    const inner = this.size * 0.42;
    ctx.fillStyle = '#ff758f';
    ctx.fillRect(this.x - inner / 2, this.y - inner / 2, inner, inner);
    ctx.restore();
  }
}
