import type { SoundEngine } from '../engine/Audio';
import type { EffectsSystem } from '../engine/Effects';
import type { SpatialHash } from '../engine/SpatialHash';
import type { GameSettings, SkillId, UpgradeChoice, Vec2 } from '../engine/types';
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
  cooldownRatio: number; // 0 = prêt, 1 = vient d'être lancé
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

    // Fireball est l'attaque de départ niveau 1
    this.unlockOrUpgrade('fireball');
  }

  public getSkillLevel(id: SkillId): number {
    return this.levels.get(id) ?? 0;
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
    const next = Math.min(MAX_SKILL_LEVEL, current + 1);
    this.levels.set(id, next);
    if (current === 0) {
      // Déclenchement quasi immédiat dès le déblocage pour un feedback satisfaisant !
      this.cooldowns.set(id, 0.25);
      this.maxCooldowns.set(id, SKILL_DEFINITIONS[id].baseCooldown);
    }
    return next;
  }

  public generateLevelUpChoices(sprites: SpriteBank): UpgradeChoice[] {
    const candidates: UpgradeChoice[] = [];

    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level >= MAX_SKILL_LEVEL) continue;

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
        badgeText: isNew ? 'NOUVEAU' : `Niv. ${level} → ${nextLevel}`,
        isNew,
        iconDataUrl: sprites.skillIconUrls[id],
      });
    }

    // Mélange Fisher-Yates
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = candidates[i];
      const swap = candidates[j];
      if (tmp && swap) {
        candidates[i] = swap;
        candidates[j] = tmp;
      }
    }

    const picked = candidates.slice(0, 3);

    // Si moins de 3 sorts restent à débloquer/améliorer, compléter avec des maîtrises de stats
    const fallbackStats: UpgradeChoice[] = [
      {
        id: 'stat_damage',
        kind: 'stat',
        statType: 'damage',
        title: 'Maîtrise de Fureur',
        description: 'Renforce la puissance brute de tous vos sorts.',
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
        effectText: '+14% Vitesse d\'attaque',
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.attack_speed,
      },
      {
        id: 'stat_move_speed',
        kind: 'stat',
        statType: 'move_speed',
        title: 'Foulée du Corgi',
        description: 'Augmente votre agilité pour esquiver les hordes de l\'Atlas.',
        effectText: '+12% Vitesse de déplacement',
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.move_speed,
      },
      {
        id: 'stat_max_hp',
        kind: 'stat',
        statType: 'max_hp',
        title: 'Vitalité de l\'Atlas',
        description: 'Augmente vos points de vie maximum et vous soigne.',
        effectText: '+25 PV Max & Soin +35 PV',
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.max_hp,
      },
    ];

    for (const statChoice of fallbackStats) {
      if (picked.length >= 3) break;
      picked.push(statChoice);
    }

    return picked;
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

    // 1. Mise à jour du Cyclone actif (tourbillon continu)
    const cycloneLv = this.getSkillLevel('cyclone');
    if (this.cycloneActiveTimer > 0 && cycloneLv > 0) {
      this.cycloneActiveTimer -= dt;
      this.cycloneTickTimer -= dt;

      const radius = 78 + (cycloneLv - 1) * 18;
      ctx.player.isCycloning = true;
      ctx.player.cycloneRadius = radius;

      if (this.cycloneTickTimer <= 0) {
        const tickInterval = Math.max(0.14, 0.24 / Math.sqrt(atkMult));
        this.cycloneTickTimer = tickInterval;
        const tickDmg = (13 + (cycloneLv - 1) * 5.5) * dmgMult;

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

    // 2. Mise à jour des salves différées de Rain of Arrows
    for (let i = this.pendingVolleys.length - 1; i >= 0; i--) {
      const volley = this.pendingVolleys[i];
      if (!volley) continue;
      volley.delay -= dt;
      if (volley.delay <= 0) {
        this.pendingVolleys.splice(i, 1);
        this.impactArrowVolley(volley, ctx);
      }
    }

    // 3. Décompte des temps de recharge et auto-cast des 5 sorts
    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level <= 0) continue;

      // Ne décrémente pas le cooldown de Cyclone pendant qu'il tourne déjà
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
        const levelCd = [0.78, 0.74, 0.7, 0.58, 0.5][level - 1] ?? 0.5;
        nextCd = levelCd / atkMult;
      } else if (id === 'cyclone') {
        fired = this.castCyclone(level, ctx);
        const levelCd = [4.6, 4.1, 3.2, 2.5, 1.5][level - 1] ?? 1.5;
        nextCd = Math.max(0.6, levelCd / atkMult);
      } else if (id === 'rain_of_arrows') {
        fired = this.castRainOfArrows(level, dmgMult, ctx);
        const levelCd = [2.9, 2.75, 2.6, 2.15, 1.9][level - 1] ?? 1.9;
        nextCd = levelCd / atkMult;
      } else if (id === 'contagion') {
        fired = this.castContagion(level, dmgMult, ctx);
        const levelCd = [3.1, 2.9, 2.65, 2.4, 2.05][level - 1] ?? 2.05;
        nextCd = levelCd / atkMult;
      } else if (id === 'arc') {
        fired = this.castArc(level, dmgMult, ctx);
        const levelCd = [2.0, 1.9, 1.55, 1.4, 1.15][level - 1] ?? 1.15;
        nextCd = levelCd / atkMult;
      }

      if (fired) {
        this.cooldowns.set(id, nextCd);
        this.maxCooldowns.set(id, nextCd);
      } else {
        // Aucun monstre à portée : réessayer brièvement
        this.cooldowns.set(id, 0.2);
      }
    }
  }

  public handleContagionSpread(deadEnemy: Enemy, ctx: SkillExecutionContext): void {
    const c = deadEnemy.contagion;
    if (!c || c.remaining <= 0) return;

    // Onde de choc violette Chaos visible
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
      // Propage Contagion avec durée rafraîchie !
      target.applyContagion(c.dps, c.duration, c.spreadRadius, c.spreadBurst);
      if (c.spreadBurst > 0) {
        ctx.damageEnemy(target, c.spreadBurst, '#e599f7');
      }
    }
  }

  private castFireball(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    let targetAngle = Math.atan2(ctx.aimWorld.y - ctx.player.y, ctx.aimWorld.x - ctx.player.x);

    if (ctx.settings.aimMode === 'auto') {
      const nearest = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 560);
      if (!nearest) return false;
      targetAngle = Math.atan2(nearest.y - ctx.player.y, nearest.x - ctx.player.x);
    }

    const count = [1, 2, 3, 4, 5][level - 1] ?? 5;
    const baseDmg = [24, 30, 34, 44, 54][level - 1] ?? 54;
    const splash = [38, 42, 56, 62, 78][level - 1] ?? 78;
    const spreadStep = 0.16;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const angle = targetAngle + offset;
      ctx.projectiles.push(
        new Projectile(
          ctx.player.x + Math.cos(angle) * 20,
          ctx.player.y - 6 + Math.sin(angle) * 20,
          angle,
          490,
          baseDmg * dmgMult,
          splash
        )
      );
    }

    ctx.audio.playFireball(ctx.settings);
    return true;
  }

  private castCyclone(level: number, ctx: SkillExecutionContext): boolean {
    const duration = [2.2, 2.7, 2.9, 3.3, 4.0][level - 1] ?? 4.0;
    this.cycloneActiveTimer = duration;
    this.cycloneTickTimer = 0;
    ctx.audio.playCyclone(ctx.settings);
    return true;
  }

  private castRainOfArrows(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    const nearest = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 500);
    if (!nearest) return false;

    const radius = [74, 92, 96, 115, 132][level - 1] ?? 132;
    const volleys = [1, 1, 2, 2, 3][level - 1] ?? 3;
    const damage = ([36, 48, 52, 64, 78][level - 1] ?? 78) * dmgMult;

    for (let v = 0; v < volleys; v++) {
      const jitterX = v === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const jitterY = v === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const tx = nearest.x + jitterX;
      const ty = nearest.y + jitterY;

      // Zone de marquage au sol + volée visuelle de flèches tombant du ciel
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
    const dps = ([14, 20, 24, 30, 40][level - 1] ?? 40) * dmgMult;
    const duration = [4.5, 5.0, 5.2, 6.0, 6.8][level - 1] ?? 6.8;
    const spreadRadius = [105, 130, 145, 175, 210][level - 1] ?? 210;
    const spreadBurst = ([0, 8, 16, 24, 36][level - 1] ?? 36) * dmgMult;

    const chosen = new Set<Enemy>();
    for (let t = 0; t < targetCount; t++) {
      // Préférer un monstre pas encore maudit, sinon le plus proche
      let target = ctx.enemyHash.findNearest(
        ctx.player.x,
        ctx.player.y,
        460,
        (e) => !chosen.has(e) && !e.contagion
      );
      if (!target) {
        target = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 460, (e) => !chosen.has(e));
      }
      if (!target) break;

      chosen.add(target);
      target.applyContagion(dps, duration, spreadRadius, spreadBurst);
      ctx.effects.spawnRing(target.x, target.y, 8, 36, '#d05ce3', 0.25, 'rgba(174, 62, 201, 0.2)');
      ctx.effects.spawnBurst(target.x, target.y, '#e599f7', 6, 25, 85, 3, 0.3);
    }

    if (chosen.size === 0) return false;
    ctx.audio.playContagion(ctx.settings);
    return true;
  }

  private castArc(level: number, dmgMult: number, ctx: SkillExecutionContext): boolean {
    const first = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 440);
    if (!first) return false;

    const maxChains = [3, 5, 6, 8, 10][level - 1] ?? 10;
    const bounceRange = [185, 200, 235, 255, 290][level - 1] ?? 290;
    const baseDmg = ([26, 33, 38, 49, 60][level - 1] ?? 60) * dmgMult;

    const visited = new Set<Enemy>();
    const chainPoints: Vec2[] = [{ x: ctx.player.x, y: ctx.player.y - 12 }];

    let current: Enemy | null = first;
    for (let step = 0; step < maxChains && current; step++) {
      visited.add(current);
      chainPoints.push({ x: current.x, y: current.y - 10 });

      const stepDmg = baseDmg * Math.max(0.65, 1 - step * 0.04);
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
}
