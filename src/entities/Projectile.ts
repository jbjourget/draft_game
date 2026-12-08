import type { Arena } from '../world/Arena';

export class Projectile {
  public x: number;
  public y: number;
  public readonly radius = 6;
  public alive = true;

  private readonly vx: number;
  private readonly vy: number;
  private readonly speed = 580;

  constructor(startX: number, startY: number, angle: number) {
    this.x = startX;
    this.y = startY;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
  }

  public update(dt: number, arena: Arena): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (!arena.containsPoint({ x: this.x, y: this.y }, this.radius)) {
      this.alive = false;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#f77f00';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }
}
