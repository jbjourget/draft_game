import type { SpatialHash } from '../engine/SpatialHash';
import type { EnemyArchetype, Vec2 } from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';
import type { AtlasMap } from '../world/AtlasMap';

export interface ContagionState {
  remaining: number;
  duration: number;
  dps: number;
  spreadRadius: number;
  spreadBurst: number;
  tickAccum: number;
}

interface ArchetypeConfig {
  baseHp: number;
  speed: number;
  damage: number;
  radius: number;
  scale: number;
  xpValue: number;
  isElite: boolean;
  isBoss: boolean;
}

const ARCHETYPES: Record<EnemyArchetype, ArchetypeConfig> = {
  slime: {
    baseHp: 34,
    speed: 98,
    damage: 11,
    radius: 14,
    scale: 2.5,
    xpValue: 7,
    isElite: false,
    isBoss: false,
  },
  bat: {
    baseHp: 24,
    speed: 158,
    damage: 9,
    radius: 12,
    scale: 2.5,
    xpValue: 9,
    isElite: false,
    isBoss: false,
  },
  golem: {
    baseHp: 135,
    speed: 70,
    damage: 20,
    radius: 19,
    scale: 2.8,
    xpValue: 18,
    isElite: false,
    isBoss: false,
  },
  elite: {
    baseHp: 420,
    speed: 114,
    damage: 26,
    radius: 24,
    scale: 3.1,
    xpValue: 60,
    isElite: true,
    isBoss: false,
  },
  boss: {
    baseHp: 1350,
    speed: 112,
    damage: 32,
    radius: 30,
    scale: 3.6,
    xpValue: 140,
    isElite: true,
    isBoss: true,
  },
};

export class Enemy {
  public x: number;
  public y: number;
  public readonly archetype: EnemyArchetype;
  public readonly collisionRadius: number;
  public readonly maxHp: number;
  public hp: number;
  public readonly contactDamage: number;
  public readonly xpValue: number;
  public readonly isElite: boolean;
  public readonly isBoss: boolean;
  public readonly bossName: string | null;
  public readonly structureId: string | null;
  public alive = true;

  public contagion: ContagionState | null = null;
  public facingLeft = false;

  private readonly speed: number;
  private readonly scale: number;
  private hitFlashTimer = 0;
  private slowTimer = 0;
  private animTimer = Math.random() * 10;
  private knockbackX = 0;
  private knockbackY = 0;

  // Petit dash périodique pour les Boss de Citadelle / Forteresse / Donjon
  private bossDashCooldown = 3.2;
  private bossDashTimer = 0;
  private bossDashDirX = 0;
  private bossDashDirY = 0;

  constructor(
    x: number,
    y: number,
    archetype: EnemyArchetype,
    difficultyMultiplier: number,
    bossMeta?: { name: string; structureId: string }
  ) {
    const cfg = ARCHETYPES[archetype];
    this.x = x;
    this.y = y;
    this.archetype = archetype;
    this.collisionRadius = cfg.radius;
    this.scale = cfg.scale;
    this.isElite = cfg.isElite;
    this.isBoss = cfg.isBoss;
    this.bossName = bossMeta?.name ?? null;
    this.structureId = bossMeta?.structureId ?? null;
    this.maxHp = Math.round(cfg.baseHp * difficultyMultiplier);
    this.hp = this.maxHp;
    this.speed = cfg.speed * (1 + Math.min(0.55, (difficultyMultiplier - 1) * 0.12));
    this.contactDamage = Math.round(cfg.damage * (1 + (difficultyMultiplier - 1) * 0.18));
    this.xpValue = cfg.xpValue;
  }

  public applyDamage(amount: number, knockX = 0, knockY = 0): boolean {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hitFlashTimer = 0.11;

    const resist = this.isBoss ? 0.08 : this.isElite ? 0.2 : this.archetype === 'golem' ? 0.45 : 1.0;
    this.knockbackX += knockX * resist;
    this.knockbackY += knockY * resist;

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      return true;
    }
    return false;
  }

  public applySlow(duration: number): void {
    this.slowTimer = Math.max(this.slowTimer, duration * (this.isBoss ? 0.5 : 1));
  }

  public applyContagion(dps: number, duration: number, spreadRadius: number, spreadBurst: number): void {
    if (this.contagion) {
      this.contagion.remaining = Math.max(this.contagion.remaining, duration);
      this.contagion.dps = Math.max(this.contagion.dps, dps);
      this.contagion.spreadRadius = Math.max(this.contagion.spreadRadius, spreadRadius);
      this.contagion.spreadBurst = Math.max(this.contagion.spreadBurst, spreadBurst);
    } else {
      this.contagion = {
        remaining: duration,
        duration,
        dps,
        spreadRadius,
        spreadBurst,
        tickAccum: 0,
      };
    }
  }

  public update(
    dt: number,
    target: Vec2,
    world: AtlasMap,
    spatialHash: SpatialHash<Enemy>,
    neighborScratch: Enemy[],
    onContagionTick: (enemy: Enemy, damage: number) => void
  ): void {
    if (!this.alive) return;

    this.animTimer += dt * (this.archetype === 'bat' ? 9 : 5.5);
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;

    if (this.contagion) {
      this.contagion.remaining -= dt;
      this.contagion.tickAccum += dt;
      const tickInterval = 0.45;
      while (this.contagion && this.contagion.tickAccum >= tickInterval && this.alive) {
        this.contagion.tickAccum -= tickInterval;
        const tickDmg = this.contagion.dps * tickInterval;
        onContagionTick(this, tickDmg);
      }
      if (this.contagion && this.contagion.remaining <= 0) {
        this.contagion = null;
      }
      if (!this.alive) return;
    }

    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    let vx = dx / dist;
    let vy = dy / dist;

    if (dx < -4) this.facingLeft = true;
    else if (dx > 4) this.facingLeft = false;

    // Charge périodique du Boss pour dynamiser le combat de Citadelle
    let speedMultiplier = this.slowTimer > 0 ? 0.55 : 1;
    if (this.isBoss) {
      if (this.bossDashTimer > 0) {
        this.bossDashTimer -= dt;
        vx = this.bossDashDirX;
        vy = this.bossDashDirY;
        speedMultiplier = 2.45;
      } else {
        this.bossDashCooldown -= dt;
        if (this.bossDashCooldown <= 0 && dist < 340) {
          this.bossDashCooldown = 4.2;
          this.bossDashTimer = 0.42;
          this.bossDashDirX = vx;
          this.bossDashDirY = vy;
        }
      }
    }

    const sepRadius = this.collisionRadius * 2.1;
    const neighbors = spatialHash.queryRadiusInto(this.x, this.y, sepRadius, neighborScratch);
    let sepX = 0;
    let sepY = 0;
    let sepCount = 0;

    for (let i = 0; i < neighbors.length && sepCount < 6; i++) {
      const other = neighbors[i];
      if (!other || other === this || !other.alive) continue;
      const ndx = this.x - other.x;
      const ndy = this.y - other.y;
      const minSep = this.collisionRadius + other.collisionRadius;
      const dSq = ndx * ndx + ndy * ndy;
      if (dSq > 0.001 && dSq < minSep * minSep) {
        const d = Math.sqrt(dSq);
        const factor = (minSep - d) / minSep;
        sepX += (ndx / d) * factor;
        sepY += (ndy / d) * factor;
        sepCount += 1;
      }
    }

    const effectiveSpeed = this.speed * speedMultiplier;
    const nextX = this.x + (vx * effectiveSpeed + sepX * 95 + this.knockbackX) * dt;
    const nextY = this.y + (vy * effectiveSpeed + sepY * 95 + this.knockbackY) * dt;

    this.knockbackX *= Math.pow(0.015, dt);
    this.knockbackY *= Math.pow(0.015, dt);

    const resolved = world.resolveObstacles({ x: nextX, y: nextY }, this.collisionRadius);
    this.x = resolved.x;
    this.y = resolved.y;
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteBank): void {
    ctx.save();

    if (this.isBoss) {
      ctx.fillStyle = this.bossDashTimer > 0 ? 'rgba(239, 68, 68, 0.34)' : 'rgba(249, 115, 22, 0.22)';
      ctx.strokeStyle = this.bossDashTimer > 0 ? '#ef4444' : '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 5), 38, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (this.isElite) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 4), 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (this.contagion) {
      ctx.fillStyle = 'rgba(174, 62, 201, 0.28)';
      ctx.strokeStyle = '#d05ce3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        Math.round(this.x),
        Math.round(this.y + 3),
        this.collisionRadius + 6,
        this.collisionRadius * 0.55,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(
      Math.round(this.x),
      Math.round(this.y + 4),
      this.collisionRadius * 0.95,
      this.collisionRadius * 0.42,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    const bank = sprites.enemies[this.archetype];
    const frameIdx = Math.floor(this.animTimer) % bank.frames.length;
    const frameSet = this.hitFlashTimer > 0 ? bank.flashFrames : bank.frames;
    const sprite = frameSet[frameIdx] ?? frameSet[0];
    const hoverOffset = this.archetype === 'bat' ? -8 + Math.sin(this.animTimer * 1.4) * 3 : 0;

    if (sprite) {
      drawSprite(ctx, sprite, this.x, this.y + 4 + hoverOffset, this.scale, this.facingLeft, 0.5, 0.9);
    }

    if (this.contagion) {
      ctx.fillStyle = '#e599f7';
      ctx.fillRect(Math.round(this.x - 3), Math.round(this.y - this.collisionRadius * 2.1 - 6), 6, 6);
    }

    // Barre de PV individuelle (les Boss ont en plus la grande barre PoE en haut de l'écran)
    if (!this.isBoss && (this.isElite || this.hp < this.maxHp)) {
      const barW = this.isElite ? 44 : 28;
      const barH = this.isElite ? 5 : 4;
      const bx = Math.round(this.x - barW / 2);
      const by = Math.round(this.y - this.collisionRadius * 2.1);

      ctx.fillStyle = '#111318';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      ctx.fillStyle = this.isElite ? '#facc15' : '#ef4444';
      ctx.fillRect(bx, by, Math.round(barW * Math.max(0, this.hp / this.maxHp)), barH);
    }

    ctx.restore();
  }
}
