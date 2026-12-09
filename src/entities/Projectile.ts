import type { Enemy } from './Enemy';

export interface ProjectileOptions {
  canFork?: boolean;
  remainingChains?: number;
  ailmentMult?: number;
  ignoredEnemies?: Enemy[];
}

export class Projectile {
  public x: number;
  public y: number;
  public readonly radius = 8;
  public readonly damage: number;
  public readonly splashRadius: number;
  public readonly speed: number;
  public readonly canFork: boolean;
  public remainingChains: number;
  public readonly ailmentMult: number;
  public readonly hitEnemies = new Set<Enemy>();
  public alive = true;

  public vx: number;
  public vy: number;
  private life = 1.65;
  private trailTimer = 0;

  constructor(
    startX: number,
    startY: number,
    angle: number,
    speed: number,
    damage: number,
    splashRadius: number,
    options?: ProjectileOptions
  ) {
    this.x = startX;
    this.y = startY;
    this.speed = speed;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.splashRadius = splashRadius;
    this.canFork = options?.canFork ?? false;
    this.remainingChains = options?.remainingChains ?? 0;
    this.ailmentMult = options?.ailmentMult ?? 1;
    if (options?.ignoredEnemies) {
      for (const e of options.ignoredEnemies) {
        this.hitEnemies.add(e);
      }
    }
  }

  public getAngle(): number {
    return Math.atan2(this.vy, this.vx);
  }

  public redirectTo(angle: number): void {
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.life = Math.max(this.life, 0.85);
  }

  public update(dt: number, onTrail?: (x: number, y: number) => void): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;

    this.trailTimer += dt;
    if (onTrail && this.trailTimer >= 0.035) {
      this.trailTimer = 0;
      onTrail(this.x, this.y);
    }

    if (this.life <= 0) {
      this.alive = false;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(rx - 5, ry + 8, 10, 4);

    // Halo additif lumineux PoE 2
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(rx, ry, 2, rx, ry, 18);
    glow.addColorStop(0, 'rgba(255, 180, 60, 0.72)');
    glow.addColorStop(1, 'rgba(247, 103, 7, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(rx, ry, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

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

export class EnemyProjectile {
  public x: number;
  public y: number;
  public readonly vx: number;
  public readonly vy: number;
  public readonly damage: number;
  public readonly radius: number;
  public readonly color: string;
  public readonly coreColor: string;
  public alive = true;

  private life: number;

  constructor(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    color = '#c084fc',
    radius = 7,
    life = 2.6
  ) {
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.color = color;
    this.coreColor = '#ffffff';
    this.radius = radius;
    this.life = life;
  }

  public update(dt: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const rx = Math.round(this.x);
    const ry = Math.round(this.y);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = this.color;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(rx, ry, this.radius + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, this.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.coreColor;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(2.5, this.radius * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export type GroundHazardKind = 'slam' | 'lightning' | 'beam' | 'pool' | 'lane';

export interface GroundHazard {
  kind: GroundHazardKind;
  x: number;
  y: number;
  radius: number;
  damage: number;
  ignoresDodge: boolean;
  color: string;
  windup: number;
  maxWindup: number;
  activeDuration: number;
  activeTimer: number;
  triggered: boolean;
  alive: boolean;
  // Pour les lasers rotatifs (beam) ou vagues de flammes (lane)
  owner?: Enemy;
  angle?: number;
  angularSpeed?: number;
  length?: number;
  beamWidth?: number;
  beamTickAccum?: number;
  x2?: number;
  y2?: number;
}
