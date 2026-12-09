import type { SpatialHash } from '../engine/SpatialHash';
import type { BossVariant, EnemyArchetype, Vec2 } from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';
import type { AtlasMap } from '../world/AtlasMap';
import type { GroundHazard } from './Projectile';

export interface ContagionState {
  remaining: number;
  duration: number;
  dps: number;
  spreadRadius: number;
  spreadBurst: number;
  tickAccum: number;
}

export interface EnemyUpdateHooks {
  onContagionTick: (enemy: Enemy, damage: number) => void;
  onIgniteTick: (enemy: Enemy, damage: number) => void;
  onSpawnEnemyProjectile: (
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    color: string,
    radius?: number
  ) => void;
  onSpawnGroundHazard: (hazard: GroundHazard) => void;
  onBossTelegraphSound: () => void;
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
  cultist: {
    baseHp: 46,
    speed: 92,
    damage: 12,
    radius: 14,
    scale: 2.7,
    xpValue: 13,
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
    baseHp: 1150,
    speed: 114,
    damage: 32,
    radius: 26,
    scale: 3.0,
    xpValue: 135,
    isElite: true,
    isBoss: true,
  },
};

export class Enemy {
  public x: number;
  public y: number;
  public readonly homeX: number;
  public readonly homeY: number;
  public readonly archetype: EnemyArchetype;
  public readonly collisionRadius: number;
  public readonly maxHp: number;
  public hp: number;
  public readonly contactDamage: number;
  public readonly xpValue: number;
  public readonly isElite: boolean;
  public readonly isBoss: boolean;
  public readonly bossName: string | null;
  public readonly bossVariant: BossVariant | null;
  public readonly structureId: string | null;
  public readonly isBreachEnemy: boolean;
  public readonly isRitualEnemy: boolean;
  public alive = true;

  // Altérations d'état (PoE 2 Ailments)
  public contagion: ContagionState | null = null;
  public shockTimer = 0;
  public shockBonus = 0.2;
  public igniteTimer = 0;
  public igniteDps = 0;
  private igniteTickAccum = 0;
  public pinTimer = 0;
  public cursedTimer = 0;

  public facingLeft = false;

  private readonly speed: number;
  private readonly scale: number;
  private hitFlashTimer = 0;
  private slowTimer = 0;
  private animTimer = Math.random() * 10;
  private knockbackX = 0;
  private knockbackY = 0;

  // Tir à distance pour Cultist
  private rangedCooldown = 1.6 + Math.random() * 1.1;

  // Patterns uniques & télégraphiés pour les Boss
  private bossPrimaryCooldown = 2.6;
  private bossSecondaryCooldown = 4.4;
  private bossDashWindup = 0;
  private bossDashMaxWindup = 0.65;
  private bossDashTimer = 0;
  private bossDashDirX = 0;
  private bossDashDirY = 0;

  constructor(
    x: number,
    y: number,
    archetype: EnemyArchetype,
    difficultyMultiplier: number,
    meta?: {
      name?: string;
      structureId?: string;
      bossVariant?: BossVariant;
      isBreachEnemy?: boolean;
      isRitualEnemy?: boolean;
    }
  ) {
    const cfg = ARCHETYPES[archetype];
    const isFinalBoss = meta?.bossVariant === 'arbiter_of_ash';
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.homeY = y;
    this.archetype = archetype;
    this.collisionRadius = isFinalBoss ? 36 : cfg.radius;
    this.scale = isFinalBoss ? 3.5 : cfg.scale;
    this.isElite = cfg.isElite;
    this.isBoss = cfg.isBoss;
    this.bossName = meta?.name ?? null;
    this.bossVariant = meta?.bossVariant ?? (cfg.isBoss ? 'iron_warden' : null);
    this.structureId = meta?.structureId ?? null;
    this.isBreachEnemy = meta?.isBreachEnemy ?? false;
    this.isRitualEnemy = meta?.isRitualEnemy ?? false;

    const bossHpBoost = isFinalBoss ? 2.3 : 1.0;
    this.maxHp = Math.round(cfg.baseHp * difficultyMultiplier * bossHpBoost);
    this.hp = this.maxHp;
    this.speed =
      cfg.speed *
      (isFinalBoss ? 1.1 : 1) *
      (this.isBreachEnemy ? 1.2 : 1) *
      (1 + Math.min(0.75, (difficultyMultiplier - 1) * 0.16));
    this.contactDamage = Math.round(
      cfg.damage * (isFinalBoss ? 1.25 : 1) * (1 + (difficultyMultiplier - 1) * 0.3)
    );
    this.xpValue = Math.round(cfg.xpValue * (1 + Math.max(0, difficultyMultiplier - 1) * 0.28));
  }

  public getIncomingDamageMultiplier(): number {
    let mult = 1;
    if (this.shockTimer > 0) mult += this.shockBonus;
    if (this.cursedTimer > 0) mult += 0.15;
    return mult;
  }

  public applyDamage(amount: number, knockX = 0, knockY = 0): { died: boolean; finalDamage: number } {
    if (!this.alive) return { died: false, finalDamage: 0 };
    const finalDamage = amount * this.getIncomingDamageMultiplier();
    this.hp -= finalDamage;
    this.hitFlashTimer = 0.11;

    const resist = this.isBoss ? 0.08 : this.isElite ? 0.2 : this.archetype === 'golem' ? 0.45 : 1.0;
    this.knockbackX += knockX * resist;
    this.knockbackY += knockY * resist;

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      return { died: true, finalDamage };
    }
    return { died: false, finalDamage };
  }

  public applySlow(duration: number): void {
    this.slowTimer = Math.max(this.slowTimer, duration * (this.isBoss ? 0.5 : 1));
  }

  public applyShock(duration = 3.5, bonus = 0.2): void {
    this.shockTimer = Math.max(this.shockTimer, duration * (this.isBoss ? 0.75 : 1));
    this.shockBonus = Math.max(this.shockBonus, bonus);
  }

  public applyIgnite(dps: number, duration = 3.0): void {
    this.igniteTimer = Math.max(this.igniteTimer, duration);
    this.igniteDps = Math.max(this.igniteDps, dps);
  }

  public applyPin(duration = 1.1): void {
    this.pinTimer = Math.max(this.pinTimer, duration * (this.isBoss ? 0.45 : 1));
  }

  public applyCurse(duration = 0.6): void {
    this.cursedTimer = Math.max(this.cursedTimer, duration);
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
    hooks: EnemyUpdateHooks
  ): void {
    if (!this.alive) return;

    this.animTimer += dt * (this.archetype === 'bat' ? 9 : 5.5);
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.shockTimer > 0) this.shockTimer -= dt;
    if (this.pinTimer > 0) this.pinTimer -= dt;
    if (this.cursedTimer > 0) this.cursedTimer -= dt;

    // DoT Contagion
    if (this.contagion) {
      this.contagion.remaining -= dt;
      this.contagion.tickAccum += dt;
      const tickInterval = 0.45;
      while (this.contagion && this.contagion.tickAccum >= tickInterval && this.alive) {
        this.contagion.tickAccum -= tickInterval;
        const tickDmg = this.contagion.dps * tickInterval;
        hooks.onContagionTick(this, tickDmg);
      }
      if (this.contagion && this.contagion.remaining <= 0) {
        this.contagion = null;
      }
      if (!this.alive) return;
    }

    // DoT Ignite (Fireball / Herald of Ash)
    if (this.igniteTimer > 0) {
      this.igniteTimer -= dt;
      this.igniteTickAccum += dt;
      const igniteInterval = 0.5;
      while (this.igniteTickAccum >= igniteInterval && this.alive) {
        this.igniteTickAccum -= igniteInterval;
        hooks.onIgniteTick(this, this.igniteDps * igniteInterval);
      }
      if (this.igniteTimer <= 0) {
        this.igniteDps = 0;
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

    // Comportement à distance pour Cultist (projette des orbes esquivables en roulade)
    let holdPosition = false;
    if (this.archetype === 'cultist' && dist < 340) {
      if (dist < 220) holdPosition = true;
      this.rangedCooldown -= dt;
      if (this.rangedCooldown <= 0 && this.pinTimer <= 0) {
        this.rangedCooldown = 2.4;
        const angle = Math.atan2(dy, dx);
        hooks.onSpawnEnemyProjectile(
          this.x,
          this.y - 10,
          angle,
          225,
          Math.round(this.contactDamage * 0.9),
          '#c084fc',
          6
        );
      }
    }

    // Patterns uniques télégraphiés par variante de Boss
    let speedMultiplier = 1;
    if (this.pinTimer > 0) {
      speedMultiplier = this.isBoss ? 0.35 : 0;
    } else {
      if (this.slowTimer > 0) speedMultiplier *= 0.55;
      if (this.cursedTimer > 0) speedMultiplier *= 0.65;
    }

    if (this.isBoss) {
      if (this.bossDashWindup > 0) {
        // Phase de télégraphie au sol avant la charge : le Boss reste immobile
        this.bossDashWindup -= dt;
        speedMultiplier = 0;
        if (this.bossDashWindup <= 0) {
          this.bossDashTimer = 0.44;
        }
      } else if (this.bossDashTimer > 0) {
        this.bossDashTimer -= dt;
        vx = this.bossDashDirX;
        vy = this.bossDashDirY;
        speedMultiplier = 2.55;
      } else {
        this.updateBossPatterns(dt, target, dist, vx, vy, hooks);
      }
    }

    if (holdPosition) {
      speedMultiplier = 0;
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

  private updateBossPatterns(
    dt: number,
    target: Vec2,
    dist: number,
    vx: number,
    vy: number,
    hooks: EnemyUpdateHooks
  ): void {
    this.bossPrimaryCooldown -= dt;
    this.bossSecondaryCooldown -= dt;

    const variant = this.bossVariant ?? 'iron_warden';

    if (variant === 'iron_warden') {
      // Citadelle de Fer : Charge télégraphiée + Nova de givre
      if (this.bossPrimaryCooldown <= 0 && dist < 380) {
        this.bossPrimaryCooldown = 4.5;
        this.bossDashMaxWindup = 0.65;
        this.bossDashWindup = this.bossDashMaxWindup;
        this.bossDashDirX = vx;
        this.bossDashDirY = vy;
        hooks.onBossTelegraphSound();
      } else if (this.bossSecondaryCooldown <= 0 && dist < 440) {
        this.bossSecondaryCooldown = 5.2;
        const count = 8;
        const baseAngle = Math.atan2(vy, vx);
        for (let i = 0; i < count; i++) {
          const a = baseAngle + (i / count) * Math.PI * 2;
          hooks.onSpawnEnemyProjectile(
            this.x,
            this.y - 10,
            a,
            235,
            Math.round(this.contactDamage * 0.85),
            '#38bdf8',
            8
          );
        }
      }
    } else if (variant === 'monolith_herald') {
      // Forteresse Précurseur : Slam massif (non esquivable par i-frames!) + Tempête de foudre
      if (this.bossPrimaryCooldown <= 0 && dist < 340) {
        this.bossPrimaryCooldown = 4.8;
        hooks.onBossTelegraphSound();
        hooks.onSpawnGroundHazard({
          kind: 'slam',
          x: target.x,
          y: target.y,
          radius: 108,
          damage: Math.round(this.contactDamage * 1.45),
          ignoresDodge: true,
          color: '#fb923c',
          windup: 1.05,
          maxWindup: 1.05,
          activeDuration: 0.16,
          activeTimer: 0,
          triggered: false,
          alive: true,
        });
      } else if (this.bossSecondaryCooldown <= 0 && dist < 460) {
        this.bossSecondaryCooldown = 4.2;
        for (let i = 0; i < 3; i++) {
          const ox = i === 0 ? 0 : (Math.random() * 2 - 1) * 140;
          const oy = i === 0 ? 0 : (Math.random() * 2 - 1) * 140;
          hooks.onSpawnGroundHazard({
            kind: 'lightning',
            x: target.x + ox,
            y: target.y + oy,
            radius: 54,
            damage: Math.round(this.contactDamage * 0.95),
            ignoresDodge: false,
            color: '#38bdf8',
            windup: 0.85 + i * 0.15,
            maxWindup: 0.85 + i * 0.15,
            activeDuration: 0.15,
            activeTimer: 0,
            triggered: false,
            alive: true,
          });
        }
      }
    } else if (variant === 'chaos_lord') {
      // Donjon Corrompu : Laser rotatif corrompu + Salve de projectiles du Chaos
      if (this.bossPrimaryCooldown <= 0 && dist < 420) {
        this.bossPrimaryCooldown = 6.2;
        hooks.onBossTelegraphSound();
        const aimAngle = Math.atan2(vy, vx) - 0.55;
        hooks.onSpawnGroundHazard({
          kind: 'beam',
          x: this.x,
          y: this.y,
          radius: 0,
          damage: Math.round(this.contactDamage * 0.75),
          ignoresDodge: false,
          color: '#f43f5e',
          windup: 0.85,
          maxWindup: 0.85,
          activeDuration: 1.85,
          activeTimer: 0,
          triggered: false,
          alive: true,
          owner: this,
          angle: aimAngle,
          angularSpeed: 0.78,
          length: 340,
          beamWidth: 20,
          beamTickAccum: 0,
        });
      } else if (this.bossSecondaryCooldown <= 0 && dist < 440) {
        this.bossSecondaryCooldown = 3.8;
        const baseAngle = Math.atan2(vy, vx);
        for (let i = -2; i <= 2; i++) {
          hooks.onSpawnEnemyProjectile(
            this.x,
            this.y - 10,
            baseAngle + i * 0.22,
            245,
            Math.round(this.contactDamage * 0.8),
            '#f43f5e',
            7
          );
        }
      }
    } else {
      // Burning Monolith : Arbiter of Ash (Boss final : Slam de flammes, Laser solaire & Anneau de feu)
      if (this.bossPrimaryCooldown <= 0 && dist < 440) {
        this.bossPrimaryCooldown = 3.4;
        hooks.onBossTelegraphSound();
        hooks.onSpawnGroundHazard({
          kind: 'slam',
          x: target.x,
          y: target.y,
          radius: 126,
          damage: Math.round(this.contactDamage * 1.55),
          ignoresDodge: true,
          color: '#f97316',
          windup: 0.95,
          maxWindup: 0.95,
          activeDuration: 0.18,
          activeTimer: 0,
          triggered: false,
          alive: true,
        });
      } else if (this.bossSecondaryCooldown <= 0 && dist < 480) {
        this.bossSecondaryCooldown = 4.1;
        const aimAngle = Math.atan2(vy, vx) - 0.65;
        hooks.onSpawnGroundHazard({
          kind: 'beam',
          x: this.x,
          y: this.y,
          radius: 0,
          damage: Math.round(this.contactDamage * 0.9),
          ignoresDodge: false,
          color: '#fbbf24',
          windup: 0.78,
          maxWindup: 0.78,
          activeDuration: 1.95,
          activeTimer: 0,
          triggered: false,
          alive: true,
          owner: this,
          angle: aimAngle,
          angularSpeed: 0.9,
          length: 400,
          beamWidth: 26,
          beamTickAccum: 0,
        });

        const ringCount = 12;
        for (let i = 0; i < ringCount; i++) {
          const a = (i / ringCount) * Math.PI * 2;
          hooks.onSpawnEnemyProjectile(
            this.x,
            this.y - 10,
            a,
            265,
            Math.round(this.contactDamage * 0.9),
            '#fb923c',
            8
          );
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteBank): void {
    ctx.save();

    // Télégraphie au sol pour la charge de Boss (ligne rouge qui se remplit)
    if (this.isBoss && this.bossDashWindup > 0) {
      const progress = 1 - this.bossDashWindup / this.bossDashMaxWindup;
      const laneLength = 250;
      const endX = this.x + this.bossDashDirX * laneLength;
      const endY = this.y + this.bossDashDirY * laneLength;

      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 34 * progress;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.x + this.bossDashDirX * laneLength * progress, this.y + this.bossDashDirY * laneLength * progress);
      ctx.stroke();

      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.restore();
    }

    // Aura de Boss / Élite / Breach
    if (this.isBoss && this.bossVariant === 'arbiter_of_ash') {
      // Aura ardente monumentale unique du Boss final (Arbiter of Ash)
      const pulse = 1 + Math.sin(this.animTimer * 1.8) * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(this.x, this.y - 16, 10, this.x, this.y - 16, 76 * pulse);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
      glow.addColorStop(0.55, 'rgba(249, 115, 22, 0.24)');
      glow.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(Math.round(this.x), Math.round(this.y - 16), 76 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 6), 54 * pulse, 23 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 6), 64, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (this.isBoss) {
      const auraStroke =
        this.bossVariant === 'iron_warden'
          ? '#38bdf8'
          : this.bossVariant === 'monolith_herald'
            ? '#fb923c'
            : '#f43f5e';
      ctx.fillStyle = this.bossDashTimer > 0 ? 'rgba(239, 68, 68, 0.36)' : 'rgba(249, 115, 22, 0.18)';
      ctx.strokeStyle = this.bossDashTimer > 0 ? '#ef4444' : auraStroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 5), 34, 15, 0, 0, Math.PI * 2);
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
    } else if (this.isBreachEnemy) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 3), this.collisionRadius + 4, 8, 0, 0, Math.PI * 2);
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

    // Pin (clous émeraude au sol)
    if (this.pinTimer > 0) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.x - 10, this.y + 4);
      ctx.lineTo(this.x + 10, this.y - 2);
      ctx.moveTo(this.x + 10, this.y + 4);
      ctx.lineTo(this.x - 10, this.y - 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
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

    const bank =
      this.bossVariant === 'arbiter_of_ash' ? sprites.arbiter : sprites.enemies[this.archetype];
    const frameIdx = Math.floor(this.animTimer) % bank.frames.length;
    const frameSet = this.hitFlashTimer > 0 ? bank.flashFrames : bank.frames;
    const sprite = frameSet[frameIdx] ?? frameSet[0];
    const hoverOffset =
      this.archetype === 'bat'
        ? -8 + Math.sin(this.animTimer * 1.4) * 3
        : this.bossVariant === 'arbiter_of_ash'
          ? -4 + Math.sin(this.animTimer * 1.2) * 3
          : 0;

    if (sprite) {
      drawSprite(ctx, sprite, this.x, this.y + 4 + hoverOffset, this.scale, this.facingLeft, 0.5, 0.9);
    }

    // Pastilles d'altérations au-dessus de l'ennemi (Contagion / Shock / Ignite / Pin)
    const statusY = Math.round(this.y - this.collisionRadius * 2.1 - 8);
    let badgeOffset = 0;
    if (this.contagion) {
      ctx.fillStyle = '#e599f7';
      ctx.fillRect(Math.round(this.x - 9 + badgeOffset), statusY, 5, 5);
      badgeOffset += 7;
    }
    if (this.shockTimer > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(Math.round(this.x - 9 + badgeOffset), statusY, 5, 5);
      badgeOffset += 7;
    }
    if (this.igniteTimer > 0) {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(Math.round(this.x - 9 + badgeOffset), statusY, 5, 5);
      badgeOffset += 7;
    }
    if (this.pinTimer > 0) {
      ctx.fillStyle = '#34d399';
      ctx.fillRect(Math.round(this.x - 9 + badgeOffset), statusY, 5, 5);
    }

    // Barre de PV individuelle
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
