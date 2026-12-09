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

export interface ArenaCollisionContext {
  x: number;
  y: number;
  radius: number;
  pillars: Array<{ x: number; y: number; radius: number }>;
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
  onSummonAdds?: (x: number, y: number, archetype: 'cultist' | 'bat', count: number) => void;
  onBossStunned?: (boss: Enemy) => void;
  onBossPhaseTwo?: (boss: Enemy) => void;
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
    baseHp: 1200,
    speed: 92,
    damage: 30,
    radius: 26,
    scale: 3.0,
    xpValue: 140,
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

  // États de combat d'arène de Boss
  public spawnIntroTimer = 0;
  public readonly spawnIntroDuration = 1.8;
  public stunTimer = 0;
  public bossPhase: 1 | 2 = 1;
  public phaseTransitionTimer = 0;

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
  private bossPrimaryCooldown = 1.8;
  private bossSecondaryCooldown = 3.4;
  private bossSummonCooldown = 8.5;
  private bossRecoveryTimer = 0;
  private bossDashWindup = 0;
  private bossDashMaxWindup = 0.72;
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
      useSpawnIntro?: boolean;
    }
  ) {
    const cfg = ARCHETYPES[archetype];
    const isFinalBoss = meta?.bossVariant === 'arbiter_of_ash';
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.homeY = y;
    this.archetype = archetype;
    this.collisionRadius = isFinalBoss ? 38 : cfg.radius;
    // Arbiter of Divinity est 38x28 -> scale 3.2 donne ~122px d'envergure majestueuse !
    this.scale = isFinalBoss ? 3.2 : cfg.scale;
    this.isElite = cfg.isElite;
    this.isBoss = cfg.isBoss;
    this.bossName = meta?.name ?? null;
    this.bossVariant = meta?.bossVariant ?? (cfg.isBoss ? 'iron_warden' : null);
    this.structureId = meta?.structureId ?? null;
    this.isBreachEnemy = meta?.isBreachEnemy ?? false;
    this.isRitualEnemy = meta?.isRitualEnemy ?? false;
    this.spawnIntroTimer = cfg.isBoss && meta?.useSpawnIntro !== false ? this.spawnIntroDuration : 0;

    const bossHpBoost = isFinalBoss ? 2.4 : 1.0;
    this.maxHp = Math.round(cfg.baseHp * difficultyMultiplier * bossHpBoost);
    this.hp = this.maxHp;
    this.speed =
      cfg.speed *
      (isFinalBoss ? 1.06 : 1) *
      (this.isBreachEnemy ? 1.2 : 1) *
      (1 + Math.min(0.75, (difficultyMultiplier - 1) * 0.16));
    this.contactDamage = Math.round(
      cfg.damage * (isFinalBoss ? 1.2 : 1) * (1 + (difficultyMultiplier - 1) * 0.3)
    );
    this.xpValue = Math.round(cfg.xpValue * (1 + Math.max(0, difficultyMultiplier - 1) * 0.28));
  }

  public isHarmlessToTouch(): boolean {
    return this.spawnIntroTimer > 0 || this.phaseTransitionTimer > 0;
  }

  public getIncomingDamageMultiplier(): number {
    let mult = 1;
    if (this.shockTimer > 0) mult += this.shockBonus;
    if (this.cursedTimer > 0) mult += 0.15;
    if (this.stunTimer > 0) mult += 0.25;
    return mult;
  }

  public applyDamage(amount: number, knockX = 0, knockY = 0): { died: boolean; finalDamage: number } {
    if (!this.alive) return { died: false, finalDamage: 0 };
    // Invulnérable pendant l'invocation initiale ou la transition de Phase II
    if (this.spawnIntroTimer > 0 || this.phaseTransitionTimer > 0) {
      return { died: false, finalDamage: 0 };
    }

    const finalDamage = amount * this.getIncomingDamageMultiplier();
    this.hp -= finalDamage;
    this.hitFlashTimer = 0.11;

    const resist = this.isBoss ? 0.08 : this.isElite ? 0.22 : this.archetype === 'golem' ? 0.48 : 1.0;
    this.knockbackX += knockX * resist;
    this.knockbackY += knockY * resist;

    // Clamping de la transition Phase II à 50% PV pour l'Arbiter of Divinity
    if (
      this.bossVariant === 'arbiter_of_ash' &&
      this.bossPhase === 1 &&
      this.hp > 0 &&
      this.hp <= this.maxHp * 0.5
    ) {
      this.hp = Math.round(this.maxHp * 0.5);
      this.bossPhase = 2;
      this.phaseTransitionTimer = 1.4;
      this.bossDashWindup = 0;
      this.bossDashTimer = 0;
      this.bossRecoveryTimer = 0;
      return { died: false, finalDamage };
    }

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
    hooks: EnemyUpdateHooks,
    arena?: ArenaCollisionContext | null
  ): void {
    if (!this.alive) return;

    this.animTimer += dt * (this.archetype === 'bat' ? 9 : 5.5);
    if (this.hitFlashTimer > 0) this.hitFlashTimer -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.shockTimer > 0) this.shockTimer -= dt;
    if (this.pinTimer > 0) this.pinTimer -= dt;
    if (this.cursedTimer > 0) this.cursedTimer -= dt;

    // 1. Phase d'éveil de Boss (1.8 s inoffensif et immobile : zéro mort injuste au spawn)
    if (this.spawnIntroTimer > 0) {
      this.spawnIntroTimer = Math.max(0, this.spawnIntroTimer - dt);
      return;
    }

    // 2. Phase de transition II de l'Arbiter of Divinity
    if (this.phaseTransitionTimer > 0) {
      const wasAboveHalf = this.phaseTransitionTimer > 1.3;
      this.phaseTransitionTimer = Math.max(0, this.phaseTransitionTimer - dt);
      if (wasAboveHalf && this.phaseTransitionTimer <= 1.3) {
        hooks.onBossPhaseTwo?.(this);
        hooks.onSummonAdds?.(this.x, this.y, 'cultist', 2);
      }
      return;
    }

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

    // DoT Ignite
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

    // 3. Boss étourdi (ex. Gardien de Fer ayant percuté un pilier/mur pendant sa charge)
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      return;
    }

    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    let vx = dx / dist;
    let vy = dy / dist;

    if (dx < -4) this.facingLeft = true;
    else if (dx > 4) this.facingLeft = false;

    // Cultiste à distance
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

    let speedMultiplier = 1;
    if (this.pinTimer > 0) {
      speedMultiplier = this.isBoss ? 0.35 : 0;
    } else {
      if (this.slowTimer > 0) speedMultiplier *= 0.55;
      if (this.cursedTimer > 0) speedMultiplier *= 0.65;
    }

    let isCurrentlyDashing = false;
    if (this.isBoss) {
      if (this.bossRecoveryTimer > 0) {
        // Fenêtre de récupération PoE 2 après une attaque télégraphiée (fenêtre de DPS)
        this.bossRecoveryTimer = Math.max(0, this.bossRecoveryTimer - dt);
        speedMultiplier = 0.2;
      } else if (this.bossDashWindup > 0) {
        this.bossDashWindup -= dt;
        speedMultiplier = 0;
        if (this.bossDashWindup <= 0) {
          this.bossDashTimer = 0.52;
        }
      } else if (this.bossDashTimer > 0) {
        isCurrentlyDashing = true;
        this.bossDashTimer -= dt;
        vx = this.bossDashDirX;
        vy = this.bossDashDirY;
        speedMultiplier = 3.1;
        if (this.bossDashTimer <= 0) {
          this.bossRecoveryTimer = 0.95;
        }
      } else {
        this.updateBossPatterns(dt, target, dist, vx, vy, hooks, arena);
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

    // Friction de knockback adoucie pour rendre le léger recul de Cyclone net et réactif
    this.knockbackX *= Math.pow(0.04, dt);
    this.knockbackY *= Math.pow(0.04, dt);

    if (arena) {
      let rx = nextX;
      let ry = nextY;
      let hitHardObstacle = false;

      // Collisions avec les piliers d'arène (Citadelle de Fer)
      for (let p = 0; p < arena.pillars.length; p++) {
        const pil = arena.pillars[p];
        if (!pil) continue;
        const pdx = rx - pil.x;
        const pdy = ry - pil.y;
        const minDist = this.collisionRadius + pil.radius;
        const dSq = pdx * pdx + pdy * pdy;
        if (dSq < minDist * minDist) {
          const d = Math.sqrt(dSq) || 0.001;
          rx = pil.x + (pdx / d) * minDist;
          ry = pil.y + (pdy / d) * minDist;
          hitHardObstacle = true;
        }
      }

      // Confinement dans l'arène circulaire
      const adx = rx - arena.x;
      const ady = ry - arena.y;
      const aDist = Math.hypot(adx, ady);
      const maxR = arena.radius - this.collisionRadius - 6;
      if (aDist > maxR && aDist > 0.001) {
        rx = arena.x + (adx / aDist) * maxR;
        ry = arena.y + (ady / aDist) * maxR;
        hitHardObstacle = true;
      }

      // Mécanique signature de la Citadelle de Fer : percuter un mur/pilier en chargeant étourdit le Boss !
      if (isCurrentlyDashing && hitHardObstacle && this.bossVariant === 'iron_warden') {
        this.bossDashTimer = 0;
        this.bossRecoveryTimer = 0;
        this.stunTimer = 1.65;
        hooks.onBossStunned?.(this);
      }

      this.x = rx;
      this.y = ry;
    } else {
      const resolved = world.resolveObstacles({ x: nextX, y: nextY }, this.collisionRadius);
      this.x = resolved.x;
      this.y = resolved.y;
    }
  }

  private updateBossPatterns(
    dt: number,
    target: Vec2,
    dist: number,
    vx: number,
    vy: number,
    hooks: EnemyUpdateHooks,
    arena?: ArenaCollisionContext | null
  ): void {
    this.bossPrimaryCooldown -= dt;
    this.bossSecondaryCooldown -= dt;
    this.bossSummonCooldown -= dt;

    const variant = this.bossVariant ?? 'iron_warden';

    if (variant === 'iron_warden') {
      // Citadelle de Fer : Charge télégraphiée (étourdit si crash mur/pilier !) + Nova de givre
      if (this.bossPrimaryCooldown <= 0 && dist < 440) {
        this.bossPrimaryCooldown = 4.3;
        this.bossDashMaxWindup = 0.72;
        this.bossDashWindup = this.bossDashMaxWindup;
        this.bossDashDirX = vx;
        this.bossDashDirY = vy;
        hooks.onBossTelegraphSound();
      } else if (this.bossSecondaryCooldown <= 0 && dist < 480) {
        this.bossSecondaryCooldown = 5.0;
        this.bossRecoveryTimer = 0.85;
        const count = 10;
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
      // Forteresse Précurseur : Slam massif (non esquivable i-frames) + Anneau de foudre + Adds chauves-souris
      if (this.bossPrimaryCooldown <= 0 && dist < 420) {
        this.bossPrimaryCooldown = 4.6;
        this.bossRecoveryTimer = 1.05;
        hooks.onBossTelegraphSound();
        hooks.onSpawnGroundHazard({
          kind: 'slam',
          x: target.x,
          y: target.y,
          radius: 112,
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
      } else if (this.bossSecondaryCooldown <= 0) {
        this.bossSecondaryCooldown = 4.2;
        // Tempête de foudre sur la périphérie et autour du joueur
        const ringCenterX = arena ? arena.x : this.x;
        const ringCenterY = arena ? arena.y : this.y;
        const ringR = arena ? arena.radius * 0.65 : 190;
        const baseA = Math.random() * Math.PI * 2;
        for (let i = 0; i < 4; i++) {
          const a = baseA + (i / 4) * Math.PI * 2;
          hooks.onSpawnGroundHazard({
            kind: 'lightning',
            x: i === 0 ? target.x : ringCenterX + Math.cos(a) * ringR,
            y: i === 0 ? target.y : ringCenterY + Math.sin(a) * ringR,
            radius: 56,
            damage: Math.round(this.contactDamage * 0.9),
            ignoresDodge: false,
            color: '#38bdf8',
            windup: 0.9 + i * 0.12,
            maxWindup: 0.9 + i * 0.12,
            activeDuration: 0.16,
            activeTimer: 0,
            triggered: false,
            alive: true,
          });
        }
      } else if (this.bossSummonCooldown <= 0) {
        this.bossSummonCooldown = 10.5;
        hooks.onSummonAdds?.(this.x, this.y, 'bat', 3);
      }
    } else if (variant === 'chaos_lord') {
      // Donjon Corrompu : Laser rotatif + Flaques corrompues + Salve Chaos + Invocation de Cultistes
      if (this.bossPrimaryCooldown <= 0 && dist < 460) {
        this.bossPrimaryCooldown = 6.0;
        this.bossRecoveryTimer = 1.1;
        hooks.onBossTelegraphSound();
        const aimAngle = Math.atan2(vy, vx) - 0.55;
        hooks.onSpawnGroundHazard({
          kind: 'beam',
          x: this.x,
          y: this.y,
          radius: 0,
          damage: Math.round(this.contactDamage * 0.72),
          ignoresDodge: false,
          color: '#f43f5e',
          windup: 0.9,
          maxWindup: 0.9,
          activeDuration: 1.9,
          activeTimer: 0,
          triggered: false,
          alive: true,
          owner: this,
          angle: aimAngle,
          angularSpeed: 0.76,
          length: 360,
          beamWidth: 22,
          beamTickAccum: 0,
        });
      } else if (this.bossSecondaryCooldown <= 0 && dist < 480) {
        this.bossSecondaryCooldown = 3.9;
        // Flaque corrompue persistante (6s) + salve éventail
        hooks.onSpawnGroundHazard({
          kind: 'pool',
          x: target.x,
          y: target.y,
          radius: 64,
          damage: Math.round(this.contactDamage * 0.45),
          ignoresDodge: false,
          color: '#e11d48',
          windup: 0.65,
          maxWindup: 0.65,
          activeDuration: 6.0,
          activeTimer: 0,
          triggered: false,
          alive: true,
          beamTickAccum: 0,
        });

        const baseAngle = Math.atan2(vy, vx);
        for (let i = -2; i <= 2; i++) {
          hooks.onSpawnEnemyProjectile(
            this.x,
            this.y - 10,
            baseAngle + i * 0.22,
            240,
            Math.round(this.contactDamage * 0.78),
            '#f43f5e',
            7
          );
        }
      } else if (this.bossSummonCooldown <= 0) {
        this.bossSummonCooldown = 9.5;
        hooks.onSummonAdds?.(this.x, this.y, 'cultist', 2);
      }
    } else {
      // Burning Monolith : ARBITER OF DIVINITY (Combat en 2 phases)
      const isP2 = this.bossPhase === 2;
      if (this.bossPrimaryCooldown <= 0 && dist < 500) {
        this.bossPrimaryCooldown = isP2 ? 3.2 : 4.0;
        this.bossRecoveryTimer = isP2 ? 0.8 : 1.05;
        hooks.onBossTelegraphSound();

        // Halberd Flame Slam (double slam décalé en Phase 2)
        const slamCount = isP2 ? 2 : 1;
        for (let s = 0; s < slamCount; s++) {
          const ox = s === 0 ? 0 : (Math.random() * 2 - 1) * 110;
          const oy = s === 0 ? 0 : (Math.random() * 2 - 1) * 110;
          hooks.onSpawnGroundHazard({
            kind: 'slam',
            x: target.x + ox,
            y: target.y + oy,
            radius: isP2 ? 124 : 114,
            damage: Math.round(this.contactDamage * 1.45),
            ignoresDodge: true,
            color: '#f97316',
            windup: 0.98 + s * 0.28,
            maxWindup: 0.98 + s * 0.28,
            activeDuration: 0.18,
            activeTimer: 0,
            triggered: false,
            alive: true,
          });
        }
      } else if (this.bossSecondaryCooldown <= 0) {
        this.bossSecondaryCooldown = isP2 ? 3.9 : 4.8;
        if (isP2 && arena && Math.random() < 0.55) {
          // Phase 2 : Vagues de feu en couloirs parallèles (esquivables au Dodge Roll ou en trouvant le couloir sûr !)
          hooks.onBossTelegraphSound();
          const horizontal = Math.random() < 0.5;
          const offsets = [-210, -70, 70, 210];
          const safeIdx = Math.floor(Math.random() * offsets.length);
          offsets.forEach((off, idx) => {
            if (idx === safeIdx) return;
            hooks.onSpawnGroundHazard({
              kind: 'lane',
              x: horizontal ? arena.x - arena.radius : arena.x + off,
              y: horizontal ? arena.y + off : arena.y - arena.radius,
              x2: horizontal ? arena.x + arena.radius : arena.x + off,
              y2: horizontal ? arena.y + off : arena.y + arena.radius,
              radius: 0,
              beamWidth: 52,
              damage: Math.round(this.contactDamage * 1.15),
              ignoresDodge: false,
              color: '#fb923c',
              windup: 1.05,
              maxWindup: 1.05,
              activeDuration: 0.3,
              activeTimer: 0,
              triggered: false,
              alive: true,
            });
          });
        } else {
          // Laser Solaire rotatif + Anneau de braises
          const aimAngle = Math.atan2(vy, vx) - 0.65;
          hooks.onSpawnGroundHazard({
            kind: 'beam',
            x: this.x,
            y: this.y,
            radius: 0,
            damage: Math.round(this.contactDamage * 0.85),
            ignoresDodge: false,
            color: '#fbbf24',
            windup: 0.85,
            maxWindup: 0.85,
            activeDuration: isP2 ? 2.1 : 1.85,
            activeTimer: 0,
            triggered: false,
            alive: true,
            owner: this,
            angle: aimAngle,
            angularSpeed: isP2 ? 0.92 : 0.78,
            length: 440,
            beamWidth: 26,
            beamTickAccum: 0,
          });

          const ringCount = isP2 ? 12 : 10;
          for (let i = 0; i < ringCount; i++) {
            const a = (i / ringCount) * Math.PI * 2;
            hooks.onSpawnEnemyProjectile(
              this.x,
              this.y - 10,
              a,
              isP2 ? 265 : 240,
              Math.round(this.contactDamage * 0.82),
              '#fb923c',
              8
            );
          }
        }
      } else if (isP2 && this.bossSummonCooldown <= 0) {
        this.bossSummonCooldown = 11.5;
        hooks.onSummonAdds?.(this.x, this.y, 'cultist', 2);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteBank): void {
    ctx.save();

    // Visuel de phase d'invocation (1.8 s) ou transition Phase II
    if (this.spawnIntroTimer > 0 || this.phaseTransitionTimer > 0) {
      const ratio =
        this.spawnIntroTimer > 0
          ? 1 - this.spawnIntroTimer / this.spawnIntroDuration
          : 1 - this.phaseTransitionTimer / 1.4;
      const col =
        this.bossVariant === 'iron_warden'
          ? '#38bdf8'
          : this.bossVariant === 'monolith_herald'
            ? '#fb923c'
            : this.bossVariant === 'chaos_lord'
              ? '#f43f5e'
              : '#fde047';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(this.x, this.y + 10, this.x, this.y - 260);
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 0.55 * (1 - ratio * 0.3);
      ctx.fillStyle = grad;
      const bw = 32 + ratio * 38;
      ctx.fillRect(Math.round(this.x - bw / 2), Math.round(this.y - 260), Math.round(bw), 270);

      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 18 + ratio * 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Télégraphie au sol pour la charge de Boss (ligne rouge qui se remplit)
    if (this.isBoss && this.bossDashWindup > 0) {
      const progress = 1 - this.bossDashWindup / this.bossDashMaxWindup;
      const laneLength = 290;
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
      const pulse = 1 + Math.sin(this.animTimer * 1.8) * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glowR = (this.bossPhase === 2 ? 96 : 82) * pulse;
      const glow = ctx.createRadialGradient(this.x, this.y - 22, 12, this.x, this.y - 22, glowR);
      glow.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
      glow.addColorStop(0.55, 'rgba(249, 115, 22, 0.25)');
      glow.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(Math.round(this.x), Math.round(this.y - 22), glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = this.bossPhase === 2 ? 'rgba(220, 38, 38, 0.28)' : 'rgba(249, 115, 22, 0.24)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(Math.round(this.x), Math.round(this.y + 6), 56 * pulse, 24 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (this.isBoss) {
      const auraStroke =
        this.stunTimer > 0
          ? '#fde047'
          : this.bossVariant === 'iron_warden'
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

    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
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

    if (this.spawnIntroTimer > 0) {
      ctx.globalAlpha = Math.max(0.25, 1 - this.spawnIntroTimer / this.spawnIntroDuration);
    }

    const bank =
      this.bossVariant === 'arbiter_of_ash' ? sprites.arbiter : sprites.enemies[this.archetype];
    const frameIdx = Math.floor(this.animTimer) % bank.frames.length;
    const frameSet = this.hitFlashTimer > 0 ? bank.flashFrames : bank.frames;
    const sprite = frameSet[frameIdx] ?? frameSet[0];
    const hoverOffset =
      this.archetype === 'bat'
        ? -8 + Math.sin(this.animTimer * 1.4) * 3
        : this.bossVariant === 'arbiter_of_ash'
          ? -6 + Math.sin(this.animTimer * 1.2) * 3
          : 0;

    if (sprite) {
      drawSprite(ctx, sprite, this.x, this.y + 4 + hoverOffset, this.scale, this.facingLeft, 0.5, 0.9);
    }

    // Badge d'état Boss Étourdi
    if (this.stunTimer > 0) {
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090b10';
      const sy = Math.round(this.y - this.collisionRadius * 2.5 - 10);
      ctx.strokeText('ÉTOURDI ! (+25% DÉG)', Math.round(this.x), sy);
      ctx.fillStyle = '#fde047';
      ctx.fillText('ÉTOURDI ! (+25% DÉG)', Math.round(this.x), sy);
    }

    // Pastilles d'altérations au-dessus de l'ennemi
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
