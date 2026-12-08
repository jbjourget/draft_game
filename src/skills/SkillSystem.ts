import type { SoundEngine } from '../engine/Audio';
import type { EffectsSystem } from '../engine/Effects';
import type { SpatialHash } from '../engine/SpatialHash';
import {
  MAX_UNLOCKED_SKILLS,
  STARTER_SKILL_IDS,
  type GameSettings,
  type ShopItem,
  type SkillId,
  type UpgradeChoice,
  type Vec2,
} from '../engine/types';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import type { SpriteBank } from '../graphics/Sprites';
import { ALL_SKILL_IDS, MAX_SKILL_LEVEL, SKILL_DEFINITIONS } from './SkillData';

interface PendingArrowVolley {
  x: number;
  y: number;
  radius: number;
  damage: number;
  delay: number;
}

export interface SkillHudSlot {
  id: SkillId;
  name: string;
  level: number;
  cooldownRatio: number;
  active: boolean;
}

export interface SkillExecutionContext {
  player: Player;
  enemies: Enemy[];
  enemyHash: SpatialHash<Enemy>;
  projectiles: Projectile[];
  effects: EffectsSystem;
  audio: SoundEngine;
  settings: GameSettings;
  aimWorld: Vec2;
  damageEnemy: (
    enemy: Enemy,
    damage: number,
    color: string,
    knockX?: number,
    knockY?: number,
    big?: boolean
  ) => void;
}

export class SkillSystem {
  private readonly levels = new Map<SkillId, number>();
  private readonly cooldowns = new Map<SkillId, number>();
  private readonly maxCooldowns = new Map<SkillId, number>();

  private cycloneActiveTimer = 0;
  private cycloneTickTimer = 0;
  private pendingVolleys: PendingArrowVolley[] = [];
  private readonly scratchEnemies: Enemy[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.levels.clear();
    this.cooldowns.clear();
    this.maxCooldowns.clear();
    this.cycloneActiveTimer = 0;
    this.cycloneTickTimer = 0;
    this.pendingVolleys = [];
  }

  public startWithSkill(id: SkillId): void {
    this.reset();
    this.unlockOrUpgrade(id);
  }

  public getSkillLevel(id: SkillId): number {
    return this.levels.get(id) ?? 0;
  }

  public getUnlockedCount(): number {
    let count = 0;
    for (const lv of this.levels.values()) {
      if (lv > 0) count += 1;
    }
    return count;
  }

  public getUnlockedSkills(): Array<{ id: SkillId; level: number; name: string }> {
    const list: Array<{ id: SkillId; level: number; name: string }> = [];
    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level > 0) {
        list.push({ id, level, name: SKILL_DEFINITIONS[id].name });
      }
    }
    return list;
  }

  public unlockOrUpgrade(id: SkillId): number {
    const current = this.levels.get(id) ?? 0;
    if (current === 0 && this.getUnlockedCount() >= MAX_UNLOCKED_SKILLS) {
      return 0;
    }
    const next = Math.min(MAX_SKILL_LEVEL, current + 1);
    this.levels.set(id, next);
    if (current === 0) {
      this.cooldowns.set(id, 0.2);
      this.maxCooldowns.set(id, SKILL_DEFINITIONS[id].baseCooldown);
    }
    return next;
  }

  public generateStarterChoices(sprites: SpriteBank): UpgradeChoice[] {
    return STARTER_SKILL_IDS.map((id) => {
      const def = SKILL_DEFINITIONS[id];
      return {
        id: `starter_${id}`,
        kind: 'skill',
        skillId: id,
        title: def.name,
        description: def.shortDesc,
        effectText: def.levelNotes[0],
        badgeText: 'DÉPART',
        isNew: true,
        iconDataUrl: sprites.skillIconUrls[id],
      };
    });
  }

  public generateLevelUpChoices(sprites: SpriteBank): UpgradeChoice[] {
    const candidates: UpgradeChoice[] = [];
    const atSkillCap = this.getUnlockedCount() >= MAX_UNLOCKED_SKILLS;

    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level >= MAX_SKILL_LEVEL) continue;
      // Limite stricte de 3 sorts débloqués simultanément
      if (level === 0 && atSkillCap) continue;

      const def = SKILL_DEFINITIONS[id];
      const nextLevel = level + 1;
      const isNew = level === 0;
      const note = def.levelNotes[nextLevel - 1] ?? def.levelNotes[4];

      candidates.push({
        id: `skill_${id}`,
        kind: 'skill',
        skillId: id,
        title: def.name,
        description: def.shortDesc,
        effectText: note,
        badgeText: isNew ? `NOUVEAU (${this.getUnlockedCount() + 1}/${MAX_UNLOCKED_SKILLS})` : `Niv. ${level} → ${nextLevel}`,
        isNew,
        iconDataUrl: sprites.skillIconUrls[id],
      });
    }

    this.shuffleInPlace(candidates);
    const picked = candidates.slice(0, 3);

    const fallbackStats: UpgradeChoice[] = [
      {
        id: 'stat_damage',
        kind: 'stat',
        statType: 'damage',
        title: 'Maîtrise de Fureur',
        description: 'Renforce la puissance brute de vos 3 sorts.',
        effectText: '+18% Dégâts globaux',
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.damage,
      },
      {
        id: 'stat_attack_speed',
        kind: 'stat',
        statType: 'attack_speed',
        title: 'Maîtrise de Célérité',
        description: 'Accélère la cadence et la récupération de tous vos sorts.',
        effectText: "+14% Vitesse d'attaque",
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.attack_speed,
      },
      {
        id: 'stat_move_speed',
        kind: 'stat',
        statType: 'move_speed',
        title: 'Foulée du Corgi',
        description: "Augmente votre agilité pour esquiver les boss de l'Atlas.",
        effectText: '+12% Vitesse de déplacement',
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.move_speed,
      },
      {
        id: 'stat_max_hp',
        kind: 'stat',
        statType: 'max_hp',
        title: "Vitalité de l'Atlas",
        description: 'Augmente vos PV maximum et vous soigne immédiatement.',
        effectText: '+25 PV Max & Soin +35 PV',
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.max_hp,
      },
    ];

    this.shuffleInPlace(fallbackStats);
    for (const statChoice of fallbackStats) {
      if (picked.length >= 3) break;
      picked.push(statChoice);
    }

    return picked;
  }

  public generateShopStock(sprites: SpriteBank, structureTier: number): ShopItem[] {
    const costScale = Math.max(0, structureTier - 1);
    const pool: ShopItem[] = [
      {
        id: 'shop_blade',
        kind: 'relic_damage',
        title: 'Lame de Fureur',
        description: 'Relique forgée augmentant durablement tous vos dégâts.',
        effectText: "+15% Dégâts d'attaque",
        cost: 2 + costScale,
        iconDataUrl: sprites.statIconUrls.damage,
        purchased: false,
      },
      {
        id: 'shop_celerity',
        kind: 'relic_atk_speed',
        title: 'Gemme de Célérité',
        description: 'Réduit le temps de recharge de vos 3 sorts.',
        effectText: "+12% Vitesse d'attaque",
        cost: 2 + costScale,
        iconDataUrl: sprites.statIconUrls.attack_speed,
        purchased: false,
      },
      {
        id: 'shop_boots',
        kind: 'relic_speed',
        title: 'Bottes de Hâte',
        description: 'Accroît durablement la vitesse de course du Corgi.',
        effectText: '+10% Vitesse de déplacement',
        cost: 2,
        iconDataUrl: sprites.statIconUrls.move_speed,
        purchased: false,
      },
      {
        id: 'shop_magnet',
        kind: 'magnet_range',
        title: "Aimant de l'Atlas",
        description: "Agrandit votre rayon permanent d'aspiration d'XP.",
        effectText: "+30% Rayon d'aimantation XP",
        cost: 2,
        iconDataUrl: sprites.statIconUrls.magnet,
        purchased: false,
      },
      {
        id: 'shop_flask',
        kind: 'heal_max_hp',
        title: 'Flacon de Vie Divin',
        description: 'Restaure toute votre vie et renforce votre jauge.',
        effectText: '+30 PV Max & Soin complet',
        cost: 1 + costScale,
        iconDataUrl: sprites.statIconUrls.max_hp,
        purchased: false,
      },
    ];

    // Ajouter une offre "+1 Niveau" sur un sort débloqué non-maxé s'il en existe
    const upgradeable = this.getUnlockedSkills().filter((s) => s.level < MAX_SKILL_LEVEL);
    if (upgradeable.length > 0) {
      const target = upgradeable[Math.floor(Math.random() * upgradeable.length)];
      if (target) {
        pool.push({
          id: `shop_skill_${target.id}`,
          kind: 'skill_level',
          skillId: target.id,
          title: `Gemme : ${target.name}`,
          description: `Améliore immédiatement votre sort ${target.name}.`,
          effectText: `Niv. ${target.level} → ${target.level + 1}`,
          cost: 3 + costScale,
          iconDataUrl: sprites.skillIconUrls[target.id],
          purchased: false,
        });
      }
    }

    this.shuffleInPlace(pool);
    return pool.slice(0, 4);
  }

  public getHudSlots(): SkillHudSlot[] {
    const slots: SkillHudSlot[] = [];
    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level <= 0) continue;
      const cd = Math.max(0, this.cooldowns.get(id) ?? 0);
      const maxCd = Math.max(0.1, this.maxCooldowns.get(id) ?? SKILL_DEFINITIONS[id].baseCooldown);
      slots.push({
        id,
        name: SKILL_DEFINITIONS[id].name,
        level,
        cooldownRatio: Math.min(1, cd / maxCd),
        active: id === 'cyclone' && this.cycloneActiveTimer > 0,
      });
    }
    return slots;
  }

  public update(dt: number, ctx: SkillExecutionContext): void {
    const atkMult = ctx.player.getAttackSpeedMultiplier();
    const dmgMult = ctx.player.getDamageMultiplier();

    const cycloneLv = this.getSkillLevel('cyclone');
    if (this.cycloneActiveTimer > 0 && cycloneLv > 0) {
      this.cycloneActiveTimer -= dt;
      this.cycloneTickTimer -= dt;

      const radius = 82 + (cycloneLv - 1) * 18;
      ctx.player.isCycloning = true;
      ctx.player.cycloneRadius = radius;

      if (this.cycloneTickTimer <= 0) {
        const tickInterval = Math.max(0.14, 0.24 / Math.sqrt(atkMult));
        this.cycloneTickTimer = tickInterval;
        const tickDmg = (15 + (cycloneLv - 1) * 6.5) * dmgMult;

        const targets = ctx.enemyHash.queryRadiusInto(
          ctx.player.x,
          ctx.player.y,
          radius + 16,
          this.scratchEnemies
        );
        for (let i = 0; i < targets.length; i++) {
          const enemy = targets[i];
          if (!enemy || !enemy.alive) continue;
          const dx = enemy.x - ctx.player.x;
          const dy = enemy.y - ctx.player.y;
          const dist = Math.hypot(dx, dy) || 1;
          ctx.damageEnemy(enemy, tickDmg, '#cbd5e1', (dx / dist) * 80, (dy / dist) * 80);
        }
      }

      if (this.cycloneActiveTimer <= 0) {
        ctx.player.isCycloning = false;
        ctx.player.cycloneRadius = 0;
      }
    } else {
      ctx.player.isCycloning = false;
      ctx.player.cycloneRadius = 0;
    }

    for (let i = this.pendingVolleys.length - 1; i >= 0; i--) {
      const volley = this.pendingVolleys[i];
      if (!volley) continue;
      volley.delay -= dt;
      if (volley.delay <= 0) {
        this.pendingVolleys.splice(i, 1);
        this.impactArrowVolley(volley, ctx);
      }
    }

    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level <= 0) continue;

      if (id === 'cyclone' && this.cycloneActiveTimer > 0) continue;

      const currentCd = (this.cooldowns.get(id) ?? 0) - dt;
      if (currentCd > 0) {
        this.cooldowns.set(id, currentCd);
        continue;
      }

      let fired = false;
      let nextCd = SKILL_DEFINITIONS[id].baseCooldown;

      if (id === 'fireball') {
        fired = this.castFireball(level, dmgMult, ctx);
        const levelCd = [0.76, 0.72, 0.68, 0.56, 0.48][level - 1] ?? 0.48;
        nextCd = levelCd / atkMult;
      } else if (id === 'cyclone') {
        fired = this.castCyclone(level, ctx);
        const levelCd = [4.4, 3.9, 3.1, 2.4, 1.4][level - 1] ?? 1.4;
        nextCd = Math.max(0.6, levelCd / atkMult);
      } else if (id === 'rain_of_arrows') {
        fired = this.castRainOfArrows(level, dmgMult, ctx);
        const levelCd = [2.8, 2.6, 2.45, 2.05, 1.8][level - 1] ?? 1.8;
        nextCd = levelCd / atkMult;
      } else if (id === 'contagion') {
        fired = this.castContagion(level, dmgMult, ctx);
        const levelCd = [2.3, 2.1, 1.95, 1.75, 1.55][level - 1] ?? 1.55;
        nextCd = levelCd / atkMult;
      } else if (id === 'arc') {
        fired = this.castArc(level, dmgMult, ctx);
        const levelCd = [1.55, 1.45, 1.25, 1.15, 0.95][level - 1] ?? 0.95;
        nextCd = levelCd / atkMult;
      }

      if (fired) {
        this.cooldowns.set(id, nextCd);
        this.maxCooldowns.set(id, nextCd);
      } else {
        this.cooldowns.set(id, 0.18);
      }
    }
  }

  public handleContagionSpread(deadEnemy: Enemy, ctx: SkillExecutionContext): void {
    const c = deadEnemy.contagion;
    if (!c || c.remaining <= 0) return;

    ctx.effects.spawnRing(
      deadEnemy.x,
      deadEnemy.y,
      14,
      c.spreadRadius,
      '#d05ce3',
      0.34,
      'rgba(174, 62, 201, 0.16)'
    );
    ctx.effects.spawnBurst(deadEnemy.x, deadEnemy.y, '#e599f7', 10, 45, 150, 4, 0.38);

    const nearby = ctx.enemyHash.queryRadius(deadEnemy.x, deadEnemy.y, c.spreadRadius);
    for (let i = 0; i < nearby.length; i++) {
      const target = nearby[i];
      if (!target || target === deadEnemy || !target.alive) continue;
      target.applyContagion(c.dps, c.duration, c.spreadRadius, c.spreadBurst);
      if (c.spreadBurst > 0) {
        ctx.damageEnemy(target, c.spreadBurst, '#e599f7');
      }
    }
  }

  private castFireball(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    let targetAngle = Math.atan2(ctx.aimWorld.y - ctx.player.y, ctx.aimWorld.x - ctx.player.x);

    if (ctx.settings.aimMode === 'auto') {
      const nearest = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 580);
      if (!nearest) return false;
      targetAngle = Math.atan2(nearest.y - ctx.player.y, nearest.x - ctx.player.x);
    }

    const count = [1, 2, 3, 4, 5][level - 1] ?? 5;
    const baseDmg = [26, 33, 38, 49, 62][level - 1] ?? 62;
    const splash = [40, 46, 58, 66, 80][level - 1] ?? 80;
    const spreadStep = 0.16;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const angle = targetAngle + offset;
      ctx.projectiles.push(
        new Projectile(
          ctx.player.x + Math.cos(angle) * 20,
          ctx.player.y - 6 + Math.sin(angle) * 20,
          angle,
          500,
          baseDmg * dmgMult,
          splash
        )
      );
    }

    ctx.audio.playFireball(ctx.settings);
    return true;
  }

  private castCyclone(level: number, ctx: SkillExecutionContext): boolean {
    const duration = [2.3, 2.8, 3.0, 3.4, 4.1][level - 1] ?? 4.1;
    this.cycloneActiveTimer = duration;
    this.cycloneTickTimer = 0;
    ctx.audio.playCyclone(ctx.settings);
    return true;
  }

  private castRainOfArrows(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    const nearest = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 520);
    if (!nearest) return false;

    const radius = [78, 96, 100, 120, 138][level - 1] ?? 138;
    const volleys = [1, 1, 2, 2, 3][level - 1] ?? 3;
    const damage = ([42, 54, 60, 74, 92][level - 1] ?? 92) * dmgMult;

    for (let v = 0; v < volleys; v++) {
      const jitterX = v === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const jitterY = v === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const tx = nearest.x + jitterX;
      const ty = nearest.y + jitterY;

      ctx.effects.spawnRing(tx, ty, radius * 0.9, radius, '#38d9a9', 0.35 + v * 0.22, 'rgba(56, 217, 169, 0.12)');
      ctx.effects.spawnArrowVolley(tx, ty, radius, 12 + level * 2);

      this.pendingVolleys.push({
        x: tx,
        y: ty,
        radius,
        damage,
        delay: 0.24 + v * 0.22,
      });
    }

    ctx.audio.playArrows(ctx.settings);
    return true;
  }

  private impactArrowVolley(volley: PendingArrowVolley, ctx: SkillExecutionContext): void {
    ctx.effects.spawnBurst(volley.x, volley.y, '#7dffb3', 10, 30, 110, 4, 0.28);
    const hits = ctx.enemyHash.queryRadius(volley.x, volley.y, volley.radius + 14);
    for (let i = 0; i < hits.length; i++) {
      const enemy = hits[i];
      if (!enemy || !enemy.alive) continue;
      enemy.applySlow(1.2);
      ctx.damageEnemy(enemy, volley.damage, '#7dffb3', 0, 0, true);
    }
  }

  private castContagion(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    const targetCount = [1, 1, 2, 2, 3][level - 1] ?? 3;
    // DPS et impact initial équilibrés pour être viable en sort de départ !
    const dps = ([19, 27, 34, 44, 58][level - 1] ?? 58) * dmgMult;
    const initialHit = ([14, 18, 22, 28, 36][level - 1] ?? 36) * dmgMult;
    const duration = [4.8, 5.2, 5.6, 6.2, 7.0][level - 1] ?? 7.0;
    const spreadRadius = [115, 140, 155, 185, 220][level - 1] ?? 220;
    const spreadBurst = ([8, 14, 22, 32, 46][level - 1] ?? 46) * dmgMult;

    const chosen = new Set<Enemy>();
    for (let t = 0; t < targetCount; t++) {
      let target = ctx.enemyHash.findNearest(
        ctx.player.x,
        ctx.player.y,
        480,
        (e) => !chosen.has(e) && !e.contagion
      );
      if (!target) {
        target = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 480, (e) => !chosen.has(e));
      }
      if (!target) break;

      chosen.add(target);
      target.applyContagion(dps, duration, spreadRadius, spreadBurst);
      ctx.damageEnemy(target, initialHit, '#e599f7');
      ctx.effects.spawnRing(target.x, target.y, 8, 38, '#d05ce3', 0.25, 'rgba(174, 62, 201, 0.2)');
      ctx.effects.spawnBurst(target.x, target.y, '#e599f7', 6, 25, 85, 3, 0.3);
    }

    if (chosen.size === 0) return false;
    ctx.audio.playContagion(ctx.settings);
    return true;
  }

  private castArc(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    const first = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 460);
    if (!first) return false;

    const maxChains = [3, 5, 6, 8, 10][level - 1] ?? 10;
    const bounceRange = [190, 210, 240, 260, 295][level - 1] ?? 295;
    const baseDmg = ([28, 36, 44, 56, 70][level - 1] ?? 70) * dmgMult;

    const visited = new Set<Enemy>();
    const chainPoints: Vec2[] = [{ x: ctx.player.x, y: ctx.player.y - 12 }];

    let current: Enemy | null = first;
    for (let step = 0; step < maxChains && current; step++) {
      visited.add(current);
      chainPoints.push({ x: current.x, y: current.y - 10 });

      const stepDmg = baseDmg * Math.max(0.68, 1 - step * 0.04);
      ctx.damageEnemy(current, stepDmg, '#7dd3fc', 0, 0, step === 0);
      ctx.effects.spawnBurst(current.x, current.y - 8, '#38bdf8', 4, 40, 120, 3, 0.2);

      const nextTarget = ctx.enemyHash.findNearest(
        current.x,
        current.y,
        bounceRange,
        (candidate) => !visited.has(candidate)
      );
      current = nextTarget;
    }

    ctx.effects.spawnLightningChain(chainPoints);
    ctx.audio.playArc(ctx.settings);
    return true;
  }

  private shuffleInPlace<T>(arr: T[]): void {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = arr[i];
      const b = arr[j];
      if (a !== undefined && b !== undefined) {
        arr[i] = b;
        arr[j] = a;
      }
    }
  }
}
