import type { AtlasMap } from '../world/AtlasMap';

export class Projectile {
  public x: number;
  public y: number;
  public readonly radius = 8;
  public readonly damage: number;
  public readonly splashRadius: number;
  public alive = true;

  private readonly vx: number;
  private readonly vy: number;
  private life = 1.85;
  private trailTimer = 0;

  constructor(
    startX: number,
    startY: number,
    angle: number,
    speed: number,
    damage: number,
    splashRadius: number
  ) {
    this.x = startX;
    this.y = startY;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.splashRadius = splashRadius;
  }

  public update(dt: number, world: AtlasMap, onTrail?: (x: number, y: number) => void): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;

    this.trailTimer += dt;
    if (onTrail && this.trailTimer >= 0.035) {
      this.trailTimer = 0;
      onTrail(this.x, this.y);
    }

    if (this.life <= 0 || !world.containsPoint({ x: this.x, y: this.y }, 20)) {
      this.alive = false;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);

    ctx.save();
    // Ombre discrète
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(rx - 5, ry + 8, 10, 4);

    // Boule de feu pixel art (contour sombre + halo orange + cœur blanc-jaune)
    ctx.fillStyle = '#240b08';
    ctx.fillRect(rx - 8, ry - 8, 16, 16);

    ctx.fillStyle = '#e03131';
    ctx.fillRect(rx - 6, ry - 6, 12, 12);

    ctx.fillStyle = '#f76707';
    ctx.fillRect(rx - 5, ry - 5, 10, 10);

    ctx.fillStyle = '#ffd43b';
    ctx.fillRect(rx - 3, ry - 3, 6, 6);

    ctx.fillStyle = '#fff9db';
    ctx.fillRect(rx - 2, ry - 2, 4, 4);
    ctx.restore();
  }
}
