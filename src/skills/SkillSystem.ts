import type { SoundEngine } from '../engine/Audio';
import type { EffectsSystem } from '../engine/Effects';
import type { SpatialHash } from '../engine/SpatialHash';
import {
  MAX_SUPPORTS_PER_SKILL,
  MAX_UNLOCKED_SKILLS,
  type GameSettings,
  type ShopItem,
  type SkillId,
  type SupportGemId,
  type UpgradeChoice,
  type Vec2,
} from '../engine/types';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import type { SpriteBank } from '../graphics/Sprites';
import {
  ALL_SKILL_IDS,
  ALL_SPIRIT_IDS,
  ALL_SUPPORT_IDS,
  MAX_SKILL_LEVEL,
  SKILL_DEFINITIONS,
  SPIRIT_BUFF_DEFINITIONS,
  SUPPORT_GEM_DEFINITIONS,
} from './SkillData';

interface PendingArrowVolley {
  x: number;
  y: number;
  radius: number;
  damage: number;
  ailmentMult: number;
  delay: number;
}

export interface SkillHudSlot {
  id: SkillId;
  name: string;
  level: number;
  cooldownRatio: number;
  active: boolean;
  supports: SupportGemId[];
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

interface SkillComputedMods {
  dmgMult: number;
  aoeMult: number;
  speedMult: number;
  extraProjectiles: number;
  canFork: boolean;
  extraChains: number;
  ailmentMult: number;
}

export class SkillSystem {
  private readonly levels = new Map<SkillId, number>();
  private readonly cooldowns = new Map<SkillId, number>();
  private readonly maxCooldowns = new Map<SkillId, number>();
  private readonly supports = new Map<SkillId, SupportGemId[]>();

  private cycloneActiveTimer = 0;
  private cycloneTickTimer = 0;
  private blasphemyTickTimer = 0;
  private heraldThunderTimer = 0;
  private inDeathExplosion = false;
  private pendingVolleys: PendingArrowVolley[] = [];
  private readonly scratchEnemies: Enemy[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.levels.clear();
    this.cooldowns.clear();
    this.maxCooldowns.clear();
    this.supports.clear();
    this.cycloneActiveTimer = 0;
    this.cycloneTickTimer = 0;
    this.blasphemyTickTimer = 0;
    this.heraldThunderTimer = 0;
    this.inDeathExplosion = false;
    this.pendingVolleys = [];
  }

  public startWithSkill(id: SkillId): void {
    this.reset();
    this.unlockOrUpgrade(id);
  }

  public getSkillLevel(id: SkillId): number {
    return this.levels.get(id) ?? 0;
  }

  public getSupportsForSkill(id: SkillId): SupportGemId[] {
    return this.supports.get(id) ?? [];
  }

  public canAttachSupport(skillId: SkillId, supportId: SupportGemId): boolean {
    if (this.getSkillLevel(skillId) <= 0) return false;
    const list = this.supports.get(skillId) ?? [];
    if (list.length >= MAX_SUPPORTS_PER_SKILL || list.includes(supportId)) return false;

    const skillTags = SKILL_DEFINITIONS[skillId].tags;
    const reqTags = SUPPORT_GEM_DEFINITIONS[supportId].requiredTags;
    return reqTags.some((t) => skillTags.includes(t));
  }

  public attachSupportGem(skillId: SkillId, supportId: SupportGemId): boolean {
    if (!this.canAttachSupport(skillId, supportId)) return false;
    const list = this.supports.get(skillId) ?? [];
    list.push(supportId);
    this.supports.set(skillId, list);
    return true;
  }

  public getUnlockedCount(): number {
    let count = 0;
    for (const lv of this.levels.values()) {
      if (lv > 0) count += 1;
    }
    return count;
  }

  public getUnlockedSkills(): Array<{
    id: SkillId;
    level: number;
    name: string;
    supports: SupportGemId[];
  }> {
    const list: Array<{ id: SkillId; level: number; name: string; supports: SupportGemId[] }> = [];
    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level > 0) {
        list.push({
          id,
          level,
          name: SKILL_DEFINITIONS[id].name,
          supports: [...this.getSupportsForSkill(id)],
        });
      }
    }
    return list;
  }

  public unlockOrUpgrade(id: SkillId): number {
    const current = this.levels.get(id) ?? 0;
    if (current === 0 && this.getUnlockedCount() >= MAX_UNLOCKED_SKILLS) {
      return 0;
    }
    if (current >= MAX_SKILL_LEVEL) {
      return current;
    }
    const next = Math.min(MAX_SKILL_LEVEL, current + 1);
    this.levels.set(id, next);
    if (current === 0) {
      this.cooldowns.set(id, 0.2);
      this.maxCooldowns.set(id, SKILL_DEFINITIONS[id].baseCooldown);
    }
    return next;
  }

  public generateLevelUpChoices(sprites: SpriteBank, player: Player): UpgradeChoice[] {
    const skillCandidates: UpgradeChoice[] = [];
    const atSkillCap = this.getUnlockedCount() >= MAX_UNLOCKED_SKILLS;

    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level >= MAX_SKILL_LEVEL) continue;
      if (level === 0 && atSkillCap) continue;

      const def = SKILL_DEFINITIONS[id];
      const nextLevel = level + 1;
      const isNew = level === 0;
      const note = def.levelNotes[nextLevel - 1] ?? def.levelNotes[4];

      skillCandidates.push({
        id: `skill_${id}`,
        kind: 'skill',
        skillId: id,
        title: def.name,
        description: def.shortDesc,
        effectText: note,
        badgeText: isNew
          ? `NOUVEAU (${this.getUnlockedCount() + 1}/${MAX_UNLOCKED_SKILLS})`
          : `Niv. ${level} → ${nextLevel}`,
        isNew,
        accentColor: def.accentColor,
        iconDataUrl: sprites.skillIconUrls[id],
      });
    }

    const supportCandidates = this.buildSupportCandidates(sprites);
    const spiritCandidates = this.buildSpiritCandidates(sprites, player);

    this.shuffleInPlace(skillCandidates);
    this.shuffleInPlace(supportCandidates);
    this.shuffleInPlace(spiritCandidates);

    const picked: UpgradeChoice[] = [];

    // Proposer au moins 1 gemme de support dès qu'un emplacement est libre
    if (supportCandidates.length > 0 && (player.level >= 2 || atSkillCap)) {
      const sup = supportCandidates.shift();
      if (sup) picked.push(sup);
    }

    // Proposer un Spirit Buff si l'Exilé n'en a pas encore à partir du niveau 3
    if (!player.spiritBuff && player.level >= 3 && spiritCandidates.length > 0 && Math.random() < 0.65) {
      const sp = spiritCandidates.shift();
      if (sp) picked.push(sp);
    }

    // Compléter avec les sorts actifs
    for (const sc of skillCandidates) {
      if (picked.length >= 3) break;
      picked.push(sc);
    }

    // Puis d'autres gemmes de support si encore de la place
    for (const sup of supportCandidates) {
      if (picked.length >= 3) break;
      picked.push(sup);
    }

    const fallbackStats = this.buildStatFallbackChoices(sprites);
    this.shuffleInPlace(fallbackStats);
    for (const statChoice of fallbackStats) {
      if (picked.length >= 3) break;
      picked.push(statChoice);
    }

    return picked;
  }

  public generateRitualRewards(sprites: SpriteBank, player: Player): UpgradeChoice[] {
    const picked: UpgradeChoice[] = [];

    const supportCandidates = this.buildSupportCandidates(sprites);
    this.shuffleInPlace(supportCandidates);
    if (supportCandidates[0]) picked.push(supportCandidates[0]);

    const spiritCandidates = this.buildSpiritCandidates(sprites, player);
    this.shuffleInPlace(spiritCandidates);
    if (spiritCandidates[0]) picked.push(spiritCandidates[0]);

    const stats = this.buildStatFallbackChoices(sprites);
    this.shuffleInPlace(stats);
    for (const st of stats) {
      if (picked.length >= 3) break;
      picked.push(st);
    }

    return picked.slice(0, 3);
  }

  public generateShopStock(sprites: SpriteBank, structureTier: number, player: Player): ShopItem[] {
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
        description: "Accroît durablement la vitesse de course de l'Exilé.",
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
        description: 'Restaure toute votre vie, remplit vos fioles et renforce vos PV max.',
        effectText: '+30 PV Max • Soin & Fioles pleines',
        cost: 1 + costScale,
        iconDataUrl: sprites.statIconUrls.max_hp,
        purchased: false,
      },
    ];

    // Offre "+1 Niveau" uniquement pour les sorts non-maxés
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

    // Offre Gemme de Support compatible
    const supportChoices = this.buildSupportCandidates(sprites);
    if (supportChoices.length > 0) {
      const sup = supportChoices[Math.floor(Math.random() * supportChoices.length)];
      if (sup && sup.skillId && sup.supportGemId) {
        pool.push({
          id: `shop_sup_${sup.skillId}_${sup.supportGemId}`,
          kind: 'support_gem',
          skillId: sup.skillId,
          supportGemId: sup.supportGemId,
          title: sup.title,
          description: sup.description,
          effectText: sup.effectText,
          cost: 2 + costScale,
          iconDataUrl: sprites.supportIconUrl,
          purchased: false,
        });
      }
    }

    // Offre Spirit Buff si disponible
    const spirits = ALL_SPIRIT_IDS.filter((id) => id !== player.spiritBuff);
    if (spirits.length > 0) {
      const chosenSpirit = spirits[Math.floor(Math.random() * spirits.length)];
      if (chosenSpirit) {
        const def = SPIRIT_BUFF_DEFINITIONS[chosenSpirit];
        pool.push({
          id: `shop_spirit_${chosenSpirit}`,
          kind: 'spirit_buff',
          spiritBuffId: chosenSpirit,
          title: `Esprit : ${def.name}`,
          description: def.description,
          effectText: def.effectText,
          cost: 3 + costScale,
          iconDataUrl: sprites.spiritIconUrl,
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
        supports: [...this.getSupportsForSkill(id)],
      });
    }
    return slots;
  }

  public update(dt: number, ctx: SkillExecutionContext): void {
    const atkMult = ctx.player.getAttackSpeedMultiplier();
    const dmgMult = ctx.player.getDamageMultiplier();
    const aoeBase = ctx.player.getAoeMultiplier();

    // 1. Spirit Buffs actifs (Blasphemy / Herald of Thunder)
    this.updateSpiritBuffs(dt, atkMult, dmgMult, ctx);

    // 2. Cyclone canalisé
    const cycloneLv = this.getSkillLevel('cyclone');
    if (this.cycloneActiveTimer > 0 && cycloneLv > 0) {
      const mods = this.getSkillModifiers('cyclone', aoeBase);
      this.cycloneActiveTimer -= dt;
      this.cycloneTickTimer -= dt;

      const radius = (82 + (cycloneLv - 1) * 18) * mods.aoeMult;
      ctx.player.isCycloning = true;
      ctx.player.cycloneRadius = radius;

      if (this.cycloneTickTimer <= 0) {
        const tickInterval = Math.max(0.12, 0.24 / Math.sqrt(atkMult * mods.speedMult));
        this.cycloneTickTimer = tickInterval;
        const tickDmg = (15 + (cycloneLv - 1) * 6.5) * dmgMult * mods.dmgMult;

        const targets = ctx.enemyHash.queryRadiusInto(
          ctx.player.x,
          ctx.player.y,
          radius + 16,
          this.scratchEnemies
        );
        const knockForce = 215 + (cycloneLv - 1) * 24;
        for (let i = 0; i < targets.length; i++) {
          const enemy = targets[i];
          if (!enemy || !enemy.alive) continue;
          const dx = enemy.x - ctx.player.x;
          const dy = enemy.y - ctx.player.y;
          const dist = Math.hypot(dx, dy) || 1;
          ctx.damageEnemy(
            enemy,
            tickDmg,
            '#cbd5e1',
            (dx / dist) * knockForce,
            (dy / dist) * knockForce
          );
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

    // 3. Salves de Rain of Arrows en attente
    for (let i = this.pendingVolleys.length - 1; i >= 0; i--) {
      const volley = this.pendingVolleys[i];
      if (!volley) continue;
      volley.delay -= dt;
      if (volley.delay <= 0) {
        this.pendingVolleys.splice(i, 1);
        this.impactArrowVolley(volley, ctx);
      }
    }

    // 4. Boucle sur les 3 sorts actifs max
    for (const id of ALL_SKILL_IDS) {
      const level = this.getSkillLevel(id);
      if (level <= 0) continue;

      if (id === 'cyclone' && this.cycloneActiveTimer > 0) continue;

      const currentCd = (this.cooldowns.get(id) ?? 0) - dt;
      if (currentCd > 0) {
        this.cooldowns.set(id, currentCd);
        continue;
      }

      const mods = this.getSkillModifiers(id, aoeBase);
      const effectiveSpeed = atkMult * mods.speedMult;
      let fired = false;
      let nextCd = SKILL_DEFINITIONS[id].baseCooldown;

      if (id === 'fireball') {
        fired = this.castFireball(level, dmgMult, mods, ctx);
        const levelCd = [0.76, 0.72, 0.68, 0.56, 0.48][level - 1] ?? 0.48;
        nextCd = levelCd / effectiveSpeed;
      } else if (id === 'cyclone') {
        fired = this.castCyclone(level, ctx);
        const levelCd = [4.4, 3.9, 3.1, 2.4, 1.4][level - 1] ?? 1.4;
        nextCd = Math.max(0.55, levelCd / effectiveSpeed);
      } else if (id === 'rain_of_arrows') {
        fired = this.castRainOfArrows(level, dmgMult, mods, ctx);
        const levelCd = [2.8, 2.6, 2.45, 2.05, 1.8][level - 1] ?? 1.8;
        nextCd = levelCd / effectiveSpeed;
      } else if (id === 'contagion') {
        fired = this.castContagion(level, dmgMult, mods, ctx);
        const levelCd = [2.8, 2.6, 2.4, 2.2, 1.95][level - 1] ?? 1.95;
        nextCd = levelCd / effectiveSpeed;
      } else if (id === 'arc') {
        fired = this.castArc(level, dmgMult, mods, ctx);
        const levelCd = [1.55, 1.45, 1.25, 1.15, 0.95][level - 1] ?? 0.95;
        nextCd = levelCd / effectiveSpeed;
      }

      if (fired) {
        this.cooldowns.set(id, nextCd);
        this.maxCooldowns.set(id, nextCd);
      } else {
        this.cooldowns.set(id, 0.18);
      }
    }
  }

  public handleEnemyKilled(deadEnemy: Enemy, ctx: SkillExecutionContext): void {
    // 1. Propagation pure de Contagion (DoT Chaos + Ignite, sans dégâts burst cumulés à la mort)
    if (deadEnemy.contagion && deadEnemy.contagion.remaining > 0) {
      this.handleContagionSpread(deadEnemy, ctx);
    }

    // 2. Spirit Buff : Herald of Ash (explosion de feu sans récursion infinie)
    if (ctx.player.spiritBuff === 'herald_of_ash' && !this.inDeathExplosion) {
      this.inDeathExplosion = true;
      try {
        const dmgMult = ctx.player.getDamageMultiplier();
        const radius = 84 * ctx.player.getAoeMultiplier();
        const explosionDmg = Math.min(deadEnemy.maxHp * 0.35, 34 * dmgMult) + 10 * dmgMult;

        ctx.effects.spawnRing(
          deadEnemy.x,
          deadEnemy.y,
          12,
          radius,
          '#f97316',
          0.26,
          'rgba(249, 115, 22, 0.16)',
          true
        );
        ctx.effects.spawnBurst(deadEnemy.x, deadEnemy.y, '#fb923c', 7, 45, 140, 4, 0.28, true);

        const nearby = ctx.enemyHash.queryRadius(deadEnemy.x, deadEnemy.y, radius);
        for (let i = 0; i < nearby.length; i++) {
          const target = nearby[i];
          if (!target || target === deadEnemy || !target.alive) continue;
          target.applyIgnite(explosionDmg * 0.3, 2.5);
          ctx.damageEnemy(target, explosionDmg, '#fb923c');
        }
      } finally {
        this.inDeathExplosion = false;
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
      0.32,
      'rgba(174, 62, 201, 0.14)',
      true
    );
    ctx.effects.spawnBurst(deadEnemy.x, deadEnemy.y, '#e599f7', 7, 40, 125, 3, 0.32, true);

    const spreadIgnite = deadEnemy.igniteTimer > 0 && deadEnemy.igniteDps > 0;
    const nearby = ctx.enemyHash.queryRadius(deadEnemy.x, deadEnemy.y, c.spreadRadius);
    for (let i = 0; i < nearby.length; i++) {
      const target = nearby[i];
      if (!target || target === deadEnemy || !target.alive) continue;
      // Propagation pure du DoT sans burst instantané à la mort pour éviter les réactions en chaîne infinies
      target.applyContagion(c.dps, c.duration, c.spreadRadius, 0);
      if (spreadIgnite) {
        target.applyIgnite(deadEnemy.igniteDps, 2.4);
      }
    }
  }

  private updateSpiritBuffs(
    dt: number,
    atkMult: number,
    dmgMult: number,
    ctx: SkillExecutionContext
  ): void {
    const spirit = ctx.player.spiritBuff;
    if (!spirit) return;

    if (spirit === 'blasphemy') {
      this.blasphemyTickTimer -= dt;
      if (this.blasphemyTickTimer <= 0) {
        this.blasphemyTickTimer = 0.2;
        const targets = ctx.enemyHash.queryRadiusInto(
          ctx.player.x,
          ctx.player.y,
          155,
          this.scratchEnemies
        );
        for (let i = 0; i < targets.length; i++) {
          const e = targets[i];
          if (e && e.alive) {
            e.applyCurse(0.45);
          }
        }
      }
    } else if (spirit === 'herald_of_thunder') {
      this.heraldThunderTimer -= dt;
      if (this.heraldThunderTimer <= 0) {
        const target = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 380);
        if (target) {
          this.heraldThunderTimer = Math.max(0.45, 1.35 / atkMult);
          const boltDmg = 40 * dmgMult;
          target.applyShock(3.2, 0.22);
          ctx.damageEnemy(target, boltDmg, '#7dd3fc', 0, 0, true);
          ctx.effects.spawnLightningChain(
            [
              { x: target.x + (Math.random() * 24 - 12), y: target.y - 180 },
              { x: target.x, y: target.y - 8 },
            ],
            '#38bdf8'
          );
          ctx.effects.spawnBurst(target.x, target.y, '#7dd3fc', 6, 40, 120, 3, 0.24, true);
          ctx.audio.playArc(ctx.settings);
        } else {
          this.heraldThunderTimer = 0.25;
        }
      }
    }
  }

  private getSkillModifiers(id: SkillId, playerAoeMult: number): SkillComputedMods {
    const list = this.getSupportsForSkill(id);
    let dmgMult = 1;
    let aoeMult = playerAoeMult;
    let speedMult = 1;
    let extraProjectiles = 0;
    let canFork = false;
    let extraChains = 0;
    let ailmentMult = 1;

    for (const sup of list) {
      if (sup === 'scattershot') {
        extraProjectiles += 2;
        dmgMult *= 0.85;
      } else if (sup === 'fork') {
        canFork = true;
      } else if (sup === 'chain_support') {
        extraChains += 2;
      } else if (sup === 'concentrated_effect') {
        aoeMult *= 0.75;
        dmgMult *= 1.35;
      } else if (sup === 'magnified_effect') {
        aoeMult *= 1.35;
        dmgMult *= 1.1;
      } else if (sup === 'arcane_tempo') {
        speedMult *= 1.25;
      } else if (sup === 'unbound_ailments') {
        ailmentMult *= 1.4;
      }
    }

    return { dmgMult, aoeMult, speedMult, extraProjectiles, canFork, extraChains, ailmentMult };
  }

  private castFireball(
    level: number,
    dmgMult: number,
    mods: SkillComputedMods,
    ctx: SkillExecutionContext
  ): boolean {
    let targetAngle = Math.atan2(ctx.aimWorld.y - ctx.player.y, ctx.aimWorld.x - ctx.player.x);

    if (ctx.settings.aimMode === 'auto') {
      const nearest = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 580);
      if (!nearest) return false;
      targetAngle = Math.atan2(nearest.y - ctx.player.y, nearest.x - ctx.player.x);
    }

    const baseCount = [1, 2, 3, 4, 5][level - 1] ?? 5;
    const count = baseCount + mods.extraProjectiles;
    const baseDmg = ([26, 33, 38, 49, 62][level - 1] ?? 62) * dmgMult * mods.dmgMult;
    const splash = ([40, 46, 58, 66, 80][level - 1] ?? 80) * mods.aoeMult;
    const spreadStep = count > 5 ? 0.12 : 0.16;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const angle = targetAngle + offset;
      ctx.projectiles.push(
        new Projectile(
          ctx.player.x + Math.cos(angle) * 20,
          ctx.player.y - 6 + Math.sin(angle) * 20,
          angle,
          510,
          baseDmg,
          splash,
          {
            canFork: mods.canFork,
            remainingChains: mods.extraChains > 0 ? 1 : 0,
            ailmentMult: mods.ailmentMult,
          }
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

  private castRainOfArrows(
    level: number,
    dmgMult: number,
    mods: SkillComputedMods,
    ctx: SkillExecutionContext
  ): boolean {
    const nearest = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 540);
    if (!nearest) return false;

    const radius = ([78, 96, 100, 120, 138][level - 1] ?? 138) * mods.aoeMult;
    const baseVolleys = [1, 1, 2, 2, 3][level - 1] ?? 3;
    const volleys = baseVolleys + (mods.extraProjectiles > 0 ? 1 : 0);
    const damage = ([42, 54, 60, 74, 92][level - 1] ?? 92) * dmgMult * mods.dmgMult;

    for (let v = 0; v < volleys; v++) {
      const jitterX = v === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const jitterY = v === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const tx = nearest.x + jitterX;
      const ty = nearest.y + jitterY;

      ctx.effects.spawnRing(
        tx,
        ty,
        radius * 0.9,
        radius,
        '#38d9a9',
        0.35 + v * 0.22,
        'rgba(56, 217, 169, 0.12)'
      );
      ctx.effects.spawnArrowVolley(tx, ty, radius, 12 + level * 2);

      this.pendingVolleys.push({
        x: tx,
        y: ty,
        radius,
        damage,
        ailmentMult: mods.ailmentMult,
        delay: 0.24 + v * 0.22,
      });
    }

    ctx.audio.playArrows(ctx.settings);
    return true;
  }

  private impactArrowVolley(volley: PendingArrowVolley, ctx: SkillExecutionContext): void {
    ctx.effects.spawnBurst(volley.x, volley.y, '#7dffb3', 10, 30, 110, 4, 0.28, true);
    const hits = ctx.enemyHash.queryRadius(volley.x, volley.y, volley.radius + 14);
    for (let i = 0; i < hits.length; i++) {
      const enemy = hits[i];
      if (!enemy || !enemy.alive) continue;
      // Pin (immobilise brièvement façon PoE 2 Ranger) + léger ralentissement résiduel
      enemy.applyPin(1.1 * volley.ailmentMult);
      enemy.applySlow(1.8 * volley.ailmentMult);
      ctx.damageEnemy(enemy, volley.damage, '#7dffb3', 0, 0, true);
    }
  }

  private castContagion(
    level: number,
    dmgMult: number,
    mods: SkillComputedMods,
    ctx: SkillExecutionContext
  ): boolean {
    const targetCount = [1, 1, 2, 2, 3][level - 1] ?? 3;
    const dps = ([13, 18, 24, 31, 40][level - 1] ?? 40) * dmgMult * mods.dmgMult * mods.ailmentMult;
    const initialHit = ([8, 11, 14, 18, 24][level - 1] ?? 24) * dmgMult * mods.dmgMult;
    const duration = ([4.2, 4.6, 5.0, 5.5, 6.0][level - 1] ?? 6.0) * mods.ailmentMult;
    const spreadRadius = ([95, 115, 130, 150, 175][level - 1] ?? 175) * mods.aoeMult;
    const spreadBurst = 0;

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
      ctx.effects.spawnRing(target.x, target.y, 8, 38, '#d05ce3', 0.25, 'rgba(174, 62, 201, 0.2)', true);
      ctx.effects.spawnBurst(target.x, target.y, '#e599f7', 6, 25, 85, 3, 0.3, true);
    }

    if (chosen.size === 0) return false;
    ctx.audio.playContagion(ctx.settings);
    return true;
  }

  private castArc(
    level: number,
    dmgMult: number,
    mods: SkillComputedMods,
    ctx: SkillExecutionContext
  ): boolean {
    const first = ctx.enemyHash.findNearest(ctx.player.x, ctx.player.y, 470);
    if (!first) return false;

    const maxChains = ([3, 5, 6, 8, 10][level - 1] ?? 10) + mods.extraChains;
    const bounceRange = [190, 210, 240, 260, 295][level - 1] ?? 295;
    const baseDmg = ([28, 36, 44, 56, 70][level - 1] ?? 70) * dmgMult * mods.dmgMult;

    const visited = new Set<Enemy>();
    const chainPoints: Vec2[] = [{ x: ctx.player.x, y: ctx.player.y - 12 }];

    let current: Enemy | null = first;
    for (let step = 0; step < maxChains && current; step++) {
      visited.add(current);
      chainPoints.push({ x: current.x, y: current.y - 10 });

      const stepDmg = baseDmg * Math.max(0.68, 1 - step * 0.04);
      // Applique Shock (+20% dégâts subis, amplifié par Unbound Ailments)
      current.applyShock(3.5 * mods.ailmentMult, 0.2 * mods.ailmentMult);
      ctx.damageEnemy(current, stepDmg, '#7dd3fc', 0, 0, step === 0);
      ctx.effects.spawnBurst(current.x, current.y - 8, '#38bdf8', 4, 40, 120, 3, 0.22, true);

      const nextTarget = ctx.enemyHash.findNearest(
        current.x,
        current.y,
        bounceRange,
        (candidate) => !visited.has(candidate)
      );
      current = nextTarget;
    }

    ctx.effects.spawnLightningChain(chainPoints, '#38bdf8');
    ctx.audio.playArc(ctx.settings);
    return true;
  }

  private buildSupportCandidates(sprites: SpriteBank): UpgradeChoice[] {
    const out: UpgradeChoice[] = [];
    const unlocked = this.getUnlockedSkills();

    for (const s of unlocked) {
      if (s.supports.length >= MAX_SUPPORTS_PER_SKILL) continue;
      for (const supId of ALL_SUPPORT_IDS) {
        if (!this.canAttachSupport(s.id, supId)) continue;
        const sup = SUPPORT_GEM_DEFINITIONS[supId];
        out.push({
          id: `support_${s.id}_${supId}`,
          kind: 'support',
          skillId: s.id,
          supportGemId: supId,
          title: `${sup.name} → ${s.name}`,
          description: sup.description,
          effectText: sup.effectText,
          badgeText: `SUPPORT (${s.supports.length + 1}/${MAX_SUPPORTS_PER_SKILL})`,
          isNew: true,
          accentColor: sup.color,
          iconDataUrl: sprites.supportIconUrl,
        });
      }
    }
    return out;
  }

  private buildSpiritCandidates(sprites: SpriteBank, player: Player): UpgradeChoice[] {
    const out: UpgradeChoice[] = [];
    for (const spId of ALL_SPIRIT_IDS) {
      if (player.spiritBuff === spId) continue;
      const def = SPIRIT_BUFF_DEFINITIONS[spId];
      out.push({
        id: `spirit_${spId}`,
        kind: 'spirit',
        spiritBuffId: spId,
        title: def.name,
        description: def.description,
        effectText: def.effectText,
        badgeText: player.spiritBuff ? 'ESPRIT (REMPLACER)' : 'RÉSERVE D’ESPRIT',
        isNew: true,
        accentColor: def.color,
        iconDataUrl: sprites.spiritIconUrl,
      });
    }
    return out;
  }

  private buildStatFallbackChoices(sprites: SpriteBank): UpgradeChoice[] {
    return [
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
        title: "Foulée de l'Exilé",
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
      {
        id: 'stat_magnet',
        kind: 'stat',
        statType: 'magnet',
        title: 'Attraction Runique',
        description: "Élargit votre rayon d'aspiration d'XP et de butin.",
        effectText: "+30% Rayon d'aimant XP",
        badgeText: 'PASSIF',
        isNew: false,
        iconDataUrl: sprites.statIconUrls.magnet,
      },
    ];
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
