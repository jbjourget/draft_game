import { SoundEngine } from './Audio';
import { Camera } from './Camera';
import { EffectsSystem } from './Effects';
import { Input } from './Input';
import { SpatialHash } from './SpatialHash';
import {
  DEFAULT_SETTINGS,
  type AtlasModifierId,
  type ClassId,
  type CrisisFragmentKind,
  type GameSettings,
  type GameState,
  type PickupKind,
  type RelicType,
  type Renderable,
  type RunRecord,
  type UpgradeChoice,
} from './types';
import { ALL_CLASS_IDS, ATLAS_TABLET_CHOICES, CLASS_DEFINITIONS } from '../entities/Classes';
import type { Enemy } from '../entities/Enemy';
import { Pickup } from '../entities/Pickup';
import { Player } from '../entities/Player';
import { EnemyProjectile, Projectile, type GroundHazard } from '../entities/Projectile';
import { getSpriteBank, type SpriteBank } from '../graphics/Sprites';
import { MAX_SKILL_LEVEL, SPIRIT_BUFF_DEFINITIONS, SUPPORT_GEM_DEFINITIONS } from '../skills/SkillData';
import { SkillSystem, type SkillExecutionContext } from '../skills/SkillSystem';
import { GameUI } from '../ui/GameUI';
import {
  AtlasMap,
  type AtlasEncounter,
  type AtlasStructure,
} from '../world/AtlasMap';
import { Spawner } from '../world/Spawner';

const SETTINGS_STORAGE_KEY = 'exile_atlas_survivor_settings_v2';
const RECORDS_STORAGE_KEY = 'exile_atlas_survivor_records_v1';

export class Game {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites: SpriteBank;
  private readonly world: AtlasMap;
  private readonly camera: Camera;
  private readonly input: Input;
  private readonly audio: SoundEngine;
  private readonly effects: EffectsSystem;
  private readonly spawner: Spawner;
  private readonly skills: SkillSystem;
  private readonly player: Player;
  private readonly ui: GameUI;
  private readonly enemyHash = new SpatialHash<Enemy>(96);

  private settings: GameSettings;
  private records: RunRecord;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private enemyProjectiles: EnemyProjectile[] = [];
  private groundHazards: GroundHazard[] = [];
  private pickups: Pickup[] = [];

  private pendingLevelUpChoices: UpgradeChoice[] = [];
  private levelUpModalHeading = '';
  private queuedLevelUps = 0;

  // Modificateurs cumulés via Tablettes Précurseur (Tours)
  private atlasDensityMult = 1;
  private atlasXpMult = 1;
  private atlasChaosMult = 1;
  private atlasRelicMult = 1;
  private atlasEliteFreqMult = 1;
  private towersActivated = 0;

  private activeBoss: Enemy | null = null;
  private activeEncounter: AtlasEncounter | null = null;
  private nearbyMerchant: AtlasStructure | null = null;
  private openShopStructure: AtlasStructure | null = null;

  private state: GameState = 'class_select';
  private kills = 0;
  private bossesDefeated = 0;
  private victoryAchieved = false;
  private lastTimestamp = 0;

  private readonly neighborScratch: Enemy[] = [];
  private readonly renderables: Renderable[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error("Impossible d'initialiser le contexte Canvas 2D");
    }
    this.ctx = context;

    this.settings = this.loadSettings();
    this.records = this.loadRecords();
    this.sprites = getSpriteBank();
    this.world = new AtlasMap(this.sprites);
    const center = this.world.getCenter();

    this.player = new Player(center.x, center.y, 'sorceress');
    this.camera = new Camera();
    this.audio = new SoundEngine();
    this.effects = new EffectsSystem();
    this.spawner = new Spawner();
    this.skills = new SkillSystem();

    this.input = new Input(this.canvas, {
      onTogglePause: () => this.togglePause(),
      onSelectCardSlot: (index) => {
        if (this.state === 'class_select') {
          const cid = ALL_CLASS_IDS[index];
          if (cid) this.selectClass(cid);
        } else if (this.state === 'levelup') {
          this.chooseUpgrade(index);
        } else if (this.state === 'tablet_select') {
          const mod = ATLAS_TABLET_CHOICES[index];
          if (mod) this.chooseAtlasTablet(mod.id);
        } else if (this.state === 'shop') {
          this.buyShopItem(index);
        } else if (this.state === 'playing' && index === 0) {
          this.triggerLifeFlask();
        }
      },
      onInteract: () => {
        if (this.state === 'playing' && this.nearbyMerchant) {
          this.openMerchantShop(this.nearbyMerchant);
        } else if (this.state === 'shop') {
          this.closeMerchantShop();
        }
      },
      onDodgeRoll: () => {
        if (this.state === 'playing') {
          this.triggerDodgeRoll();
        }
      },
      onUseFlask: () => {
        if (this.state === 'playing') {
          this.triggerLifeFlask();
        }
      },
      onRerollShop: () => {
        if (this.state === 'shop') {
          this.rerollShop();
        }
      },
      onUserInteraction: () => this.audio.unlock(),
    });

    this.ui = new GameUI(this.sprites, this.settings, {
      onRestart: () => this.restart(),
      onResume: () => this.resume(),
      onContinueEndless: () => this.continueEndlessAfterVictory(),
      onTogglePause: () => this.togglePause(),
      onSelectClass: (classId) => this.selectClass(classId),
      onChooseUpgrade: (index) => this.chooseUpgrade(index),
      onChooseTablet: (modId) => this.chooseAtlasTablet(modId),
      onOpenShop: () => {
        if (this.state === 'playing' && this.nearbyMerchant) {
          this.openMerchantShop(this.nearbyMerchant);
        }
      },
      onBuyShopItem: (index) => this.buyShopItem(index),
      onRerollShop: () => this.rerollShop(),
      onCloseShop: () => this.closeMerchantShop(),
      onSettingsChanged: (next) => this.updateSettings(next),
    });

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.camera.centerOn({ x: this.player.x, y: this.player.y });
    this.world.updateStreaming(this.camera, { x: this.player.x, y: this.player.y });

    this.openClassSelection();
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  public restart(): void {
    this.world.reset();
    const center = this.world.getCenter();
    this.player.reset(center.x, center.y, this.player.classId);
    this.enemies = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.groundHazards = [];
    this.pickups = [];
    this.pendingLevelUpChoices = [];
    this.queuedLevelUps = 0;
    this.atlasDensityMult = 1;
    this.atlasXpMult = 1;
    this.atlasChaosMult = 1;
    this.atlasRelicMult = 1;
    this.atlasEliteFreqMult = 1;
    this.towersActivated = 0;
    this.activeBoss = null;
    this.activeEncounter = null;
    this.nearbyMerchant = null;
    this.openShopStructure = null;
    this.spawner.reset();
    this.skills.reset();
    this.effects.reset();
    this.input.reset();
    this.kills = 0;
    this.bossesDefeated = 0;
    this.victoryAchieved = false;
    this.camera.centerOn(center);
    this.world.updateStreaming(this.camera, center);
    this.ui.invalidateMinimapCache();
    this.openClassSelection();
  }

  private openClassSelection(): void {
    this.state = 'class_select';
    this.input.reset();
    this.ui.showClassSelect(
      ALL_CLASS_IDS.map((id) => CLASS_DEFINITIONS[id]),
      this.records
    );
  }

  private selectClass(classId: ClassId): void {
    const cls = CLASS_DEFINITIONS[classId];
    const center = this.world.getCenter();
    this.player.reset(center.x, center.y, classId);
    this.skills.startWithSkill(cls.starterSkill);
    this.ui.hideClassSelect();
    this.state = 'playing';
    this.lastTimestamp = performance.now();
    this.audio.playLevelUp(this.settings);
    this.ui.showToast(
      `${cls.name.toUpperCase()} — ${cls.title.toUpperCase()}`,
      'Réunissez les 3 Crisis Fragments des Citadelles pour invoquer le Burning Monolith !',
      cls.accentColor,
      3.8
    );
  }

  private triggerDodgeRoll(): void {
    const moveVec = this.input.getMoveVector();
    if (this.player.startDodgeRoll(moveVec)) {
      this.audio.playDodgeRoll(this.settings);
      this.effects.spawnBurst(this.player.x, this.player.y + 2, '#cbd5e1', 7, 25, 95, 4, 0.28);
    }
  }

  private triggerLifeFlask(): void {
    const healed = this.player.useLifeFlask();
    if (healed > 0) {
      this.audio.playFlask(this.settings);
      this.effects.spawnRing(
        this.player.x,
        this.player.y,
        10,
        62,
        '#f43f5e',
        0.32,
        'rgba(244, 63, 94, 0.2)',
        true
      );
      this.effects.spawnTextPop(this.player.x, this.player.y, `+${healed} PV (Flacon)`, '#fb7185');
    }
  }

  private togglePause(): void {
    if (this.state === 'shop') {
      this.closeMerchantShop();
      return;
    }
    if (this.state === 'playing') {
      this.state = 'paused';
      this.input.reset();
      this.ui.showPause(
        this.player,
        this.skills.getUnlockedSkills(),
        this.spawner.getElapsedSeconds(),
        this.kills,
        this.bossesDefeated,
        this.towersActivated
      );
    } else if (this.state === 'paused') {
      this.resume();
    }
  }

  private resume(): void {
    if (this.state !== 'paused') return;
    this.ui.hidePause();
    this.state = 'playing';
    this.lastTimestamp = performance.now();
  }

  private continueEndlessAfterVictory(): void {
    if (this.state !== 'victory') return;
    this.ui.hideVictory();
    this.state = 'playing';
    this.lastTimestamp = performance.now();
    this.ui.showToast(
      'MODE INFINI ACTIVÉ',
      "L'Atlas continue de s'étendre — testez les limites de votre build !",
      '#fde047',
      3.4
    );
  }

  private openMerchantShop(structure: AtlasStructure): void {
    if (!structure.shopItems) {
      structure.shopItems = this.skills.generateShopStock(this.sprites, structure.tier, this.player);
    }
    this.refreshShopEligibility(structure);
    this.openShopStructure = structure;
    this.state = 'shop';
    this.input.reset();
    this.ui.setShopPromptVisible(false);
    this.ui.showShop(structure, structure.shopItems, this.player.chaosOrbs);
  }

  private refreshShopEligibility(structure: AtlasStructure): void {
    if (!structure.shopItems) return;
    // Empêcher l'achat d'une gemme déjà niveau 5 ou d'un support non attachable
    for (const item of structure.shopItems) {
      if (item.purchased) continue;
      if (item.kind === 'skill_level' && item.skillId) {
        if (this.skills.getSkillLevel(item.skillId) >= MAX_SKILL_LEVEL) {
          item.purchased = true;
          item.effectText = 'Niveau MAX atteint';
        }
      } else if (item.kind === 'support_gem' && item.skillId && item.supportGemId) {
        if (!this.skills.canAttachSupport(item.skillId, item.supportGemId)) {
          item.purchased = true;
          item.effectText = 'Emplacements pleins';
        }
      } else if (item.kind === 'spirit_buff' && item.spiritBuffId) {
        if (this.player.spiritBuff === item.spiritBuffId) {
          item.purchased = true;
          item.effectText = 'Déjà actif';
        }
      }
    }
  }

  private buyShopItem(index: number): void {
    const struct = this.openShopStructure;
    if (!struct || !struct.shopItems) return;
    this.refreshShopEligibility(struct);
    const item = struct.shopItems[index];
    if (!item || item.purchased || this.player.chaosOrbs < item.cost) return;

    if (item.kind === 'skill_level' && item.skillId) {
      if (this.skills.getSkillLevel(item.skillId) >= MAX_SKILL_LEVEL) return;
      this.skills.unlockOrUpgrade(item.skillId);
    } else if (item.kind === 'support_gem' && item.skillId && item.supportGemId) {
      if (!this.skills.attachSupportGem(item.skillId, item.supportGemId)) return;
    } else if (item.kind === 'spirit_buff' && item.spiritBuffId) {
      this.player.spiritBuff = item.spiritBuffId;
    } else if (item.kind === 'relic_damage') {
      this.player.applyRelic('attack_damage');
    } else if (item.kind === 'relic_atk_speed') {
      this.player.applyRelic('attack_speed');
    } else if (item.kind === 'relic_speed') {
      this.player.applyRelic('move_speed');
    } else if (item.kind === 'magnet_range') {
      this.player.magnetBonus += 0.3;
    } else if (item.kind === 'heal_max_hp') {
      this.player.maxHp += 30;
      this.player.hp = this.player.maxHp;
      this.player.flaskCharges = this.player.maxFlaskCharges;
    }

    this.player.chaosOrbs -= item.cost;
    item.purchased = true;
    this.refreshShopEligibility(struct);
    this.audio.playLoot(this.settings);
    this.ui.showShop(struct, struct.shopItems, this.player.chaosOrbs);
  }

  private rerollShop(): void {
    const struct = this.openShopStructure;
    if (!struct || this.player.chaosOrbs < 1) return;

    this.player.chaosOrbs -= 1;
    struct.shopItems = this.skills.generateShopStock(this.sprites, struct.tier, this.player);
    this.audio.playContagion(this.settings);
    this.ui.showShop(struct, struct.shopItems, this.player.chaosOrbs);
  }

  private closeMerchantShop(): void {
    if (this.state !== 'shop') return;
    this.openShopStructure = null;
    this.ui.hideShop();
    this.state = 'playing';
    this.lastTimestamp = performance.now();
  }

  private chooseAtlasTablet(modId: AtlasModifierId): void {
    if (this.state !== 'tablet_select') return;
    if (modId === 'density_xp') {
      this.atlasDensityMult += 0.3;
      this.atlasXpMult += 0.25;
    } else if (modId === 'chaos_wealth') {
      this.atlasChaosMult += 0.5;
    } else if (modId === 'elite_relics') {
      this.atlasRelicMult += 0.35;
      this.atlasEliteFreqMult += 0.25;
    }

    const chosen = ATLAS_TABLET_CHOICES.find((t) => t.id === modId);
    this.ui.hideTabletSelect();
    this.state = 'playing';
    this.lastTimestamp = performance.now();
    this.audio.playTowerActivate(this.settings);

    if (chosen) {
      this.ui.showToast(
        `TABLETTE ACTIVE : ${chosen.title.toUpperCase()}`,
        chosen.effectText,
        chosen.accentColor,
        3.2
      );
    }
  }

  private updateSettings(next: GameSettings): void {
    this.settings = next;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore si localStorage indisponible
    }
  }

  private loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private loadRecords(): RunRecord {
    try {
      const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
      if (!raw) {
        return { bestTimeSeconds: 0, bestKills: 0, victories: 0, fastestVictorySeconds: null };
      }
      const parsed = JSON.parse(raw) as Partial<RunRecord>;
      return {
        bestTimeSeconds: parsed.bestTimeSeconds ?? 0,
        bestKills: parsed.bestKills ?? 0,
        victories: parsed.victories ?? 0,
        fastestVictorySeconds: parsed.fastestVictorySeconds ?? null,
      };
    } catch {
      return { bestTimeSeconds: 0, bestKills: 0, victories: 0, fastestVictorySeconds: null };
    }
  }

  private saveRunRecords(isVictory: boolean): void {
    const elapsed = Math.floor(this.spawner.getElapsedSeconds());
    this.records.bestTimeSeconds = Math.max(this.records.bestTimeSeconds, elapsed);
    this.records.bestKills = Math.max(this.records.bestKills, this.kills);
    if (isVictory) {
      this.records.victories += 1;
      if (
        this.records.fastestVictorySeconds === null ||
        elapsed < this.records.fastestVictorySeconds
      ) {
        this.records.fastestVictorySeconds = elapsed;
      }
    }
    try {
      localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(this.records));
    } catch {
      // Ignore si localStorage indisponible
    }
  }

  private readonly loop = (timestamp: number): void => {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (this.state === 'playing') {
      this.update(dt);
    }
    this.render();

    requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    // Confinement si un Autel de Rituel est actif
    const ritualConfinement =
      this.activeEncounter && this.activeEncounter.kind === 'ritual' && this.activeEncounter.status === 'active'
        ? {
            x: this.activeEncounter.x,
            y: this.activeEncounter.y,
            radius: this.activeEncounter.maxRadius,
          }
        : null;

    // 1. Déplacement de l'Exilé + caméra + streaming LRU + brouillard de guerre
    const moveVec = this.input.getMoveVector();
    this.player.update(dt, moveVec, this.world, ritualConfinement);
    const playerPos = { x: this.player.x, y: this.player.y };

    this.camera.centerOn(playerPos);
    this.camera.update(dt, this.settings.screenShake);
    this.world.updateStreaming(this.camera, playerPos);

    // 2. Structures (Citadelles / Monolith), Tours Précurseur, et Rencontres (Breach / Ritual)
    this.checkStructureEvents(playerPos);
    this.updatePrecursorTowers(dt, playerPos);
    if (this.state !== 'playing') return;
    this.updateLeagueEncounters(dt, playerPos);
    if (this.state !== 'playing') return;

    // 3. Spawner progressif influencé par les Tablettes Précurseur
    this.spawner.update(
      dt,
      this.world,
      playerPos,
      this.enemies,
      {
        densityMultiplier: this.atlasDensityMult,
        eliteFrequencyMultiplier: this.atlasEliteFreqMult,
      },
      (eliteCount) => {
        this.ui.showToast(
          eliteCount > 1 ? `MEUTE DE ${eliteCount} ÉLITES !` : 'CHAMPION ÉLITE EN APPROCHE !',
          'Forte chance de lâcher un Orbe de Chaos',
          '#facc15',
          2.6
        );
      }
    );

    // 4. Indexation spatiale O(n)
    this.enemyHash.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e && e.alive) {
        this.enemyHash.insert(e);
      }
    }

    const aimWorld = this.camera.screenToWorld(this.input.getMouseScreenPosition());
    const skillCtx: SkillExecutionContext = {
      player: this.player,
      enemies: this.enemies,
      enemyHash: this.enemyHash,
      projectiles: this.projectiles,
      effects: this.effects,
      audio: this.audio,
      settings: this.settings,
      aimWorld,
      damageEnemy: (enemy, damage, color, knockX = 0, knockY = 0, big = false) => {
        this.applyEnemyDamage(enemy, damage, color, knockX, knockY, big, skillCtx);
      },
    };

    // 5. Exécution automatique des 3 sorts + Spirit Buffs
    this.skills.update(dt, skillCtx);

    // 6. Projectiles joueur (Fireball avec Fork, Chain & Ignite)
    this.updatePlayerProjectiles(dt, skillCtx);

    // 7. Projectiles ennemis & Télégraphies au sol (Boss Slams, Lightning, Beams)
    if (this.updateEnemyProjectilesAndHazards(dt)) {
      return;
    }

    // 8. Mise à jour des ennemis + leash des Boss abandonnés + contact joueur
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;

      const distToPlayer = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (!enemy.isBoss && distToPlayer > 1450) {
        enemy.alive = false;
        continue;
      }

      // Leash de Boss : si le joueur fuit très loin d'un Boss de Citadelle, le Boss se réinitialise
      if (enemy.isBoss) {
        const distFromHome = Math.hypot(enemy.x - enemy.homeX, enemy.y - enemy.homeY);
        if (distToPlayer > 1150 && distFromHome > 750) {
          this.leashAbandonedBoss(enemy);
          continue;
        }
      }

      enemy.update(dt, playerPos, this.world, this.enemyHash, this.neighborScratch, {
        onContagionTick: (target, dmg) => {
          this.applyEnemyDamage(target, dmg, '#e599f7', 0, 0, false, skillCtx);
        },
        onIgniteTick: (target, dmg) => {
          this.applyEnemyDamage(target, dmg, '#fb923c', 0, 0, false, skillCtx);
        },
        onSpawnEnemyProjectile: (x, y, angle, speed, damage, color, radius) => {
          this.enemyProjectiles.push(new EnemyProjectile(x, y, angle, speed, damage, color, radius));
        },
        onSpawnGroundHazard: (hazard) => {
          this.groundHazards.push(hazard);
        },
        onBossTelegraphSound: () => {
          this.audio.playBossTelegraph(this.settings);
        },
      });

      if (!enemy.alive) continue;

      const dist = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (dist <= this.player.radius + enemy.collisionRadius) {
        if (this.damagePlayer(enemy.contactDamage, false)) {
          return;
        }
      }
    }

    // 9. Pickups : XP, Aimant, Orbes de Chaos, Reliques, Crisis Fragments, Soins
    this.updatePickups(dt, playerPos);

    // 10. Effets visuels & particules d'ambiance par biome + UI
    const currentBiome = this.world.getBiomeAt(playerPos.x, playerPos.y);
    this.effects.update(dt, this.camera, currentBiome);
    this.ui.update(dt);

    // Nettoyage
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemyProjectiles = this.enemyProjectiles.filter((p) => p.alive);
    this.groundHazards = this.groundHazards.filter((h) => h.alive);
    this.enemies = this.enemies.filter((e) => e.alive);
    this.pickups = this.pickups.filter((p) => p.alive);

    // Sélectionner le Boss actif le plus proche pour la barre de Boss HUD
    this.activeBoss = this.findClosestActiveBoss(playerPos);

    if (this.pickups.length > 260) {
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (p && p.isXpGem()) {
          this.pickups.splice(i, 1);
          break;
        }
      }
    }

    if (this.queuedLevelUps > 0 && this.state === 'playing') {
      this.openNextLevelUp();
    }
  }

  private updatePlayerProjectiles(dt: number, skillCtx: SkillExecutionContext): void {
    const forkedToAdd: Projectile[] = [];

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      if (!proj || !proj.alive) continue;

      proj.update(dt, (tx, ty) => {
        this.effects.spawnBurst(tx, ty, '#f76707', 1, 10, 35, 3, 0.16, true);
      });
      if (!proj.alive) continue;

      const hitEnemy = this.enemyHash.findNearest(proj.x, proj.y, proj.radius + 32, (e) => {
        if (proj.hitEnemies.has(e)) return false;
        const dist = Math.hypot(proj.x - e.x, proj.y - e.y);
        return dist <= proj.radius + e.collisionRadius;
      });

      if (hitEnemy) {
        proj.hitEnemies.add(hitEnemy);
        this.effects.spawnRing(
          proj.x,
          proj.y,
          8,
          proj.splashRadius,
          '#f76707',
          0.22,
          'rgba(247, 103, 7, 0.22)',
          true
        );
        this.effects.spawnBurst(proj.x, proj.y, '#ffd43b', 7, 45, 130, 4, 0.26, true);

        const splashTargets = this.enemyHash.queryRadius(proj.x, proj.y, proj.splashRadius);
        for (let s = 0; s < splashTargets.length; s++) {
          const target = splashTargets[s];
          if (!target || !target.alive) continue;
          const dx = target.x - proj.x;
          const dy = target.y - proj.y;
          const d = Math.hypot(dx, dy) || 1;
          const mult = target === hitEnemy ? 1 : 0.72;
          const hitDmg = proj.damage * mult;

          // Fireball applique Ignite (brûlure 3s)
          target.applyIgnite(hitDmg * 0.35 * proj.ailmentMult, 3.0 * proj.ailmentMult);
          this.applyEnemyDamage(
            target,
            hitDmg,
            '#ffb74d',
            (dx / d) * 110,
            (dy / d) * 110,
            target === hitEnemy,
            skillCtx
          );
        }

        // Gemme de Support : Fork (se scinde en 2 projectiles divergents)
        if (proj.canFork) {
          const baseAngle = proj.getAngle();
          for (const delta of [-0.42, 0.42]) {
            forkedToAdd.push(
              new Projectile(
                proj.x,
                proj.y,
                baseAngle + delta,
                proj.speed * 0.95,
                proj.damage * 0.65,
                proj.splashRadius * 0.75,
                {
                  canFork: false,
                  remainingChains: 0,
                  ailmentMult: proj.ailmentMult,
                  ignoredEnemies: [hitEnemy],
                }
              )
            );
          }
        }

        // Gemme de Support : Chain (ricoche vers un ennemi proche non touché)
        if (proj.remainingChains > 0) {
          const nextTarget = this.enemyHash.findNearest(
            proj.x,
            proj.y,
            240,
            (e) => !proj.hitEnemies.has(e)
          );
          if (nextTarget) {
            proj.remainingChains -= 1;
            proj.redirectTo(Math.atan2(nextTarget.y - proj.y, nextTarget.x - proj.x));
            continue;
          }
        }

        proj.alive = false;
      }
    }

    for (let i = 0; i < forkedToAdd.length; i++) {
      const fp = forkedToAdd[i];
      if (fp) this.projectiles.push(fp);
    }
  }

  private updateEnemyProjectilesAndHazards(dt: number): boolean {
    // 1. Projectiles ennemis (esquivables par Dodge Roll)
    for (let i = 0; i < this.enemyProjectiles.length; i++) {
      const ep = this.enemyProjectiles[i];
      if (!ep || !ep.alive) continue;
      ep.update(dt);
      if (!ep.alive) continue;

      const dist = Math.hypot(ep.x - this.player.x, ep.y - this.player.y);
      if (dist <= ep.radius + this.player.radius - 2) {
        if (!this.player.isDodgeRolling()) {
          ep.alive = false;
          if (this.damagePlayer(ep.damage, false)) return true;
        }
      }
    }

    // 2. Télégraphies au sol (Boss Slams, Lightning Strikes, Rotating Beams)
    for (let i = 0; i < this.groundHazards.length; i++) {
      const h = this.groundHazards[i];
      if (!h || !h.alive) continue;

      if (h.owner) {
        if (!h.owner.alive) {
          h.alive = false;
          continue;
        }
        h.x = h.owner.x;
        h.y = h.owner.y;
      }

      if (h.windup > 0) {
        h.windup -= dt;
        if (h.windup <= 0) {
          h.triggered = true;
          h.activeTimer = h.activeDuration;
          if (h.kind === 'slam' || h.kind === 'lightning') {
            this.camera.triggerShake(h.kind === 'slam' ? 9 : 4, 0.22);
            this.audio.playExplosion(this.settings);
            this.effects.spawnRing(h.x, h.y, 12, h.radius, h.color, 0.34, `${h.color}33`, true);
            this.effects.spawnBurst(h.x, h.y, h.color, 16, 60, 190, 5, 0.36, true);

            const d = Math.hypot(this.player.x - h.x, this.player.y - h.y);
            if (d <= h.radius + this.player.radius * 0.4) {
              if (this.damagePlayer(h.damage, h.ignoresDodge)) return true;
            }
          }
        }
      } else {
        h.activeTimer -= dt;
        if (h.kind === 'beam' && h.angle !== undefined && h.length !== undefined) {
          h.angle += (h.angularSpeed ?? 0.8) * dt;
          h.beamTickAccum = (h.beamTickAccum ?? 0) + dt;
          if (h.beamTickAccum >= 0.12) {
            h.beamTickAccum = 0;
            if (
              this.pointNearSegment(
                this.player.x,
                this.player.y,
                h.x,
                h.y,
                h.x + Math.cos(h.angle) * h.length,
                h.y + Math.sin(h.angle) * h.length,
                (h.beamWidth ?? 20) * 0.55 + this.player.radius * 0.6
              )
            ) {
              if (this.damagePlayer(h.damage, h.ignoresDodge)) return true;
            }
          }
        }

        if (h.activeTimer <= 0) {
          h.alive = false;
        }
      }
    }

    return false;
  }

  private damagePlayer(amount: number, ignoresDodge: boolean): boolean {
    if (!this.player.takeDamage(amount, ignoresDodge)) {
      return false;
    }

    this.audio.playPlayerHit(this.settings);
    this.camera.triggerShake(ignoresDodge ? 9 : 6, 0.18);
    this.effects.spawnBurst(this.player.x, this.player.y, '#ef4444', 9, 50, 145, 4, 0.3, true);
    this.effects.spawnDamageNumber(
      this.player.x,
      this.player.y - 12,
      amount,
      ignoresDodge ? '#fb923c' : '#ff5252',
      true
    );

    if (this.player.isDead()) {
      this.saveRunRecords(false);
      this.state = 'gameover';
      this.input.reset();
      this.ui.showGameOver(
        this.player,
        this.skills.getUnlockedSkills(),
        this.spawner.getElapsedSeconds(),
        this.kills,
        this.bossesDefeated,
        this.records
      );
      return true;
    }
    return false;
  }

  private updatePickups(dt: number, playerPos: { x: number; y: number }): void {
    const pickupRadius = this.player.getPickupRadius();
    for (let i = 0; i < this.pickups.length; i++) {
      const pickup = this.pickups[i];
      if (!pickup || !pickup.alive) continue;

      if (pickup.isXpGem() && Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y) > 1900) {
        pickup.alive = false;
        continue;
      }

      const collected = pickup.update(dt, playerPos, pickupRadius);
      if (!collected) continue;

      if (pickup.kind === 'xp_magnet') {
        this.triggerGlobalXpMagnet();
      } else if (pickup.kind === 'chaos_orb') {
        this.player.chaosOrbs += pickup.value || 1;
        this.audio.playLoot(this.settings);
        this.effects.spawnTextPop(this.player.x, this.player.y, '+1 Orbe de Chaos', '#fde047');
      } else if (pickup.kind === 'health') {
        const healed = this.player.heal(pickup.value);
        this.audio.playLoot(this.settings);
        this.effects.spawnTextPop(
          this.player.x,
          this.player.y,
          healed > 0 ? `+${healed} PV` : 'PV MAX',
          '#4ade80'
        );
      } else if (pickup.isCrisisFragment()) {
        const frag = pickup.getCrisisFragmentKind();
        if (frag) {
          this.handleCrisisFragmentCollected(frag);
        }
      } else {
        const relicType = pickup.getRelicType();
        if (relicType) {
          const info = this.player.applyRelic(relicType);
          this.audio.playLoot(this.settings);
          this.effects.spawnTextPop(this.player.x, this.player.y, info.detail, '#fde047');
          this.ui.showToast(`RELIQUE : ${info.title.toUpperCase()}`, info.detail, '#fde047', 2.8);
        } else {
          this.audio.playXp(this.settings);
          const xpGain = Math.round(pickup.value * this.atlasXpMult);
          const levelsGained = this.player.addXp(xpGain);
          if (levelsGained > 0) {
            this.queuedLevelUps += levelsGained;
          }
        }
      }
    }
  }

  private handleCrisisFragmentCollected(kind: CrisisFragmentKind): void {
    const labelMap: Record<CrisisFragmentKind, { name: string; color: string }> = {
      iron: { name: 'Fragment de Fer', color: '#38bdf8' },
      copper: { name: 'Fragment Précurseur', color: '#fb923c' },
      corrupted: { name: 'Fragment Corrompu', color: '#f43f5e' },
    };
    const info = labelMap[kind];
    this.player.crisisFragments.add(kind);
    this.audio.playFragmentDrop(this.settings);
    this.effects.spawnTextPop(this.player.x, this.player.y, info.name, info.color);

    const count = this.player.crisisFragments.size;
    if (count >= 3) {
      const monolith = this.world.spawnBurningMonolithNear({ x: this.player.x, y: this.player.y });
      this.camera.triggerShake(11, 0.35);
      this.ui.invalidateMinimapCache();
      this.ui.showToast(
        'BURNING MONOLITH RÉVÉLÉ !',
        `Suivez la boussole dorée vers ${monolith.name} pour affronter l'Arbiter of Ash !`,
        '#fde047',
        5.0
      );
    } else {
      this.ui.showToast(
        `CRISIS FRAGMENT (${count}/3) — ${info.name.toUpperCase()}`,
        'Libérez les autres types de Citadelles pour ouvrir le Burning Monolith',
        info.color,
        3.5
      );
    }
  }

  private checkStructureEvents(playerPos: { x: number; y: number }): void {
    // Autorise l'activation d'une Citadelle même si un ancien Boss a été abandonné au loin
    const structures = this.world.getStructures();
    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      if (!s || s.status !== 'undiscovered') continue;
      if (Math.hypot(playerPos.x - s.x, playerPos.y - s.y) <= s.triggerRadius) {
        s.status = 'active';
        const boss = this.spawner.spawnStructureBoss(s, playerPos);
        this.enemies.push(boss);
        this.activeBoss = boss;
        this.camera.triggerShake(9, 0.25);
        this.effects.spawnRing(s.x, s.y, 18, 180, s.beamColor, 0.55, `${s.beamColor}33`, true);
        this.audio.playBossAwaken(this.settings);
        this.ui.showToast(
          `${s.name.toUpperCase()} — BOSS !`,
          `${s.bossName} s'éveille ! Esquivez ses attaques télégraphiées (Espace)`,
          s.beamColor,
          3.8
        );
        break;
      }
    }

    const merchant = this.world.findNearbyClearedMerchant(playerPos.x, playerPos.y, 98);
    this.nearbyMerchant = merchant;
    this.ui.setShopPromptVisible(Boolean(merchant), merchant?.name);
  }

  private updatePrecursorTowers(dt: number, playerPos: { x: number; y: number }): void {
    const towers = this.world.getTowers();
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      if (!t || t.activated) continue;
      const dist = Math.hypot(playerPos.x - t.x, playerPos.y - t.y);
      if (dist <= 95) {
        t.chargeProgress += dt;
        if (t.chargeProgress >= 3.0) {
          t.activated = true;
          t.chargeProgress = 3.0;
          this.towersActivated += 1;
          this.world.revealFogAround(t.x, t.y, 2400);
          this.ui.invalidateMinimapCache();
          this.effects.spawnRing(t.x, t.y, 18, 220, '#38bdf8', 0.55, 'rgba(56, 189, 248, 0.2)', true);
          this.audio.playTowerActivate(this.settings);
          this.state = 'tablet_select';
          this.input.reset();
          this.ui.showTabletSelect(ATLAS_TABLET_CHOICES);
          return;
        }
      } else if (t.chargeProgress > 0) {
        t.chargeProgress = Math.max(0, t.chargeProgress - dt * 0.7);
      }
    }
  }

  private updateLeagueEncounters(dt: number, playerPos: { x: number; y: number }): void {
    const encounters = this.world.getEncounters();
    for (let i = 0; i < encounters.length; i++) {
      const enc = encounters[i];
      if (!enc || enc.status === 'completed') continue;

      if (enc.status === 'idle') {
        const triggerDist = enc.kind === 'breach' ? 66 : 70;
        if (!this.activeEncounter && Math.hypot(playerPos.x - enc.x, playerPos.y - enc.y) <= triggerDist) {
          enc.status = 'active';
          enc.timer = enc.duration;
          enc.spawnAccum = 0;
          this.activeEncounter = enc;
          this.camera.triggerShake(7, 0.24);
          this.audio.playBreachOpen(this.settings);
          this.effects.spawnRing(
            enc.x,
            enc.y,
            16,
            enc.kind === 'breach' ? 180 : enc.maxRadius,
            enc.kind === 'breach' ? '#c084fc' : '#f43f5e',
            0.45,
            undefined,
            true
          );

          if (enc.kind === 'breach') {
            this.ui.showToast(
              'BRÈCHE OUVERTE (15s) !',
              'Éliminez les vagues rapides pour un pactole d’XP et d’Orbes de Chaos',
              '#d8b4fe',
              3.2
            );
          } else {
            this.ui.showToast(
              'RITUEL ACTIVÉ (12s) !',
              'Survivez dans le cercle runique pour recevoir une Faveur gratuite !',
              '#fda4af',
              3.2
            );
          }
          // Première vague immédiate
          this.spawner.spawnEncounterWave(this.world, enc, enc.maxRadius, enc.kind === 'breach' ? 7 : 6, enc.kind, this.enemies);
        }
      } else if (enc.status === 'active') {
        enc.timer -= dt;
        if (enc.kind === 'breach') {
          const progress = 1 - Math.max(0, enc.timer) / enc.duration;
          enc.currentRadius = 70 + (enc.maxRadius - 70) * Math.min(1, progress * 1.25);
          enc.spawnAccum += dt;
          if (enc.spawnAccum >= 1.35) {
            enc.spawnAccum = 0;
            this.spawner.spawnEncounterWave(this.world, enc, enc.currentRadius, 6, 'breach', this.enemies);
          }
        } else {
          enc.spawnAccum += dt;
          if (enc.spawnAccum >= 2.6) {
            enc.spawnAccum = 0;
            this.spawner.spawnEncounterWave(this.world, enc, enc.maxRadius, 5, 'ritual', this.enemies);
          }
        }

        if (enc.timer <= 0) {
          enc.status = 'completed';
          this.activeEncounter = null;
          if (enc.kind === 'breach') {
            // Bonus final de Brèche : 1 Orbe de Chaos garanti
            this.spawnRarePickup(enc.x, enc.y, 'chaos_orb', 1);
            this.ui.showToast('BRÈCHE REFERMÉE !', '+1 Orbe de Chaos bonus au centre', '#d8b4fe', 2.8);
          } else {
            // Récompense gratuite du Rituel : choix de 3 cartes (Support / Spirit / Passif)
            this.openRitualRewardModal();
            return;
          }
        }
      }
    }
  }

  private openRitualRewardModal(): void {
    this.pendingLevelUpChoices = this.skills.generateRitualRewards(this.sprites, this.player);
    this.levelUpModalHeading = 'Faveur de Rituel — Choisissez une récompense gratuite';
    this.state = 'levelup';
    this.input.reset();
    this.audio.playLevelUp(this.settings);
    this.ui.showLevelUp(this.player.level, this.pendingLevelUpChoices, this.levelUpModalHeading);
  }

  private leashAbandonedBoss(boss: Enemy): void {
    boss.alive = false;
    if (boss.structureId) {
      const struct = this.world.getStructures().find((s) => s.id === boss.structureId);
      if (struct && struct.status === 'active') {
        struct.status = 'undiscovered';
      }
    }
    if (this.activeBoss === boss) {
      this.activeBoss = null;
    }
    this.ui.showToast(
      'BOSS REPLIÉ',
      `${boss.bossName ?? 'Le Boss'} est retourné dans son sanctuaire.`,
      '#94a3b8',
      2.4
    );
  }

  private findClosestActiveBoss(playerPos: { x: number; y: number }): Enemy | null {
    let best: Enemy | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e || !e.alive || !e.isBoss) continue;
      const dx = e.x - playerPos.x;
      const dy = e.y - playerPos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private triggerGlobalXpMagnet(): void {
    let pulled = 0;
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (p && p.alive && p.isXpGem()) {
        p.forceMagnetize();
        pulled += 1;
      }
    }
    this.audio.playLevelUp(this.settings);
    this.effects.spawnRing(this.player.x, this.player.y, 16, 260, '#38bdf8', 0.45, 'rgba(56, 189, 248, 0.14)', true);
    this.effects.spawnTextPop(this.player.x, this.player.y, 'AIMANT XP !', '#7dd3fc');
    if (pulled > 0) {
      this.ui.showToast('AIMANT À XP ACTIVÉ !', `${pulled} gemmes d'XP aspirées`, '#38bdf8', 2.2);
    }
  }

  private applyEnemyDamage(
    enemy: Enemy,
    damage: number,
    color: string,
    knockX: number,
    knockY: number,
    big: boolean,
    skillCtx: SkillExecutionContext
  ): void {
    if (!enemy.alive) return;

    const { died, finalDamage } = enemy.applyDamage(damage, knockX, knockY);
    this.effects.spawnDamageNumber(enemy.x, enemy.y, finalDamage, color, big);
    this.audio.playEnemyHit(this.settings);

    if (died) {
      this.kills += 1;
      const flaskPoints = enemy.isBoss ? 24 : enemy.isElite ? 4 : 1;
      this.player.gainFlaskKillProgress(flaskPoints);

      this.effects.spawnBurst(
        enemy.x,
        enemy.y - 6,
        enemy.isBoss ? '#f97316' : enemy.isElite ? '#facc15' : '#e63946',
        enemy.isBoss ? 22 : 8,
        40,
        165,
        enemy.isBoss ? 5 : 4,
        0.38,
        enemy.isBoss || enemy.isElite
      );

      this.skills.handleEnemyKilled(enemy, skillCtx);

      if (enemy.isBoss) {
        this.handleBossDefeated(enemy);
      } else {
        this.spawnLootForEnemy(enemy);
      }
    }
  }

  private handleBossDefeated(boss: Enemy): void {
    this.bossesDefeated += 1;
    if (this.activeBoss === boss) this.activeBoss = null;
    this.camera.triggerShake(11, 0.3);
    this.audio.playLevelUp(this.settings);

    const chaosCount = 2 + Math.min(2, Math.floor(this.bossesDefeated / 2));
    for (let i = 0; i < chaosCount; i++) {
      const a = (i / chaosCount) * Math.PI * 2;
      this.spawnRarePickup(boss.x + Math.cos(a) * 38, boss.y + Math.sin(a) * 38, 'chaos_orb', 1);
    }
    this.pickups.push(new Pickup(boss.x, boss.y, 'xp_large', boss.xpValue));

    if (Math.random() < 0.55) {
      const relicTypes: readonly RelicType[] = ['move_speed', 'attack_speed', 'attack_damage'];
      const chosenRelic = relicTypes[Math.floor(Math.random() * relicTypes.length)] ?? 'attack_damage';
      this.spawnRarePickup(boss.x + 26, boss.y - 18, chosenRelic, 0);
    }

    if (boss.structureId) {
      const struct = this.world.getStructures().find((s) => s.id === boss.structureId);
      if (struct) {
        struct.status = 'cleared';
        this.effects.spawnRing(struct.x, struct.y, 16, 170, '#38bdf8', 0.55, 'rgba(56, 189, 248, 0.2)', true);

        // Si c'est le Boss final (Arbiter of Ash du Burning Monolith) -> VICTOIRE !
        if (struct.kind === 'monolith' && !this.victoryAchieved) {
          this.victoryAchieved = true;
          this.saveRunRecords(true);
          this.audio.playVictory(this.settings);
          this.state = 'victory';
          this.input.reset();
          this.ui.showVictory(
            this.player,
            this.skills.getUnlockedSkills(),
            this.spawner.getElapsedSeconds(),
            this.kills,
            this.bossesDefeated,
            this.records
          );
          return;
        }

        // Sinon lâcher le Crisis Fragment de ce type de Citadelle si pas encore possédé
        if (struct.fragmentKind && !this.player.crisisFragments.has(struct.fragmentKind)) {
          const fragPickup: PickupKind =
            struct.fragmentKind === 'iron'
              ? 'fragment_iron'
              : struct.fragmentKind === 'copper'
                ? 'fragment_copper'
                : 'fragment_corrupted';
          this.spawnRarePickup(boss.x - 24, boss.y - 16, fragPickup, 1);
        }

        this.ui.showToast(
          `${struct.name.toUpperCase()} LIBÉRÉE !`,
          `+${chaosCount} Orbes de Chaos ! Approchez du portail (E) pour le Marchand`,
          '#38bdf8',
          4.2
        );
      }
    }
  }

  private spawnRarePickup(x: number, y: number, kind: PickupKind, value = 0): void {
    this.pickups.push(new Pickup(x, y, kind, value));
    if (kind === 'chaos_orb') {
      this.audio.playChaosDrop(this.settings);
      this.effects.spawnLootFlash(x, y, '#fde047');
    } else if (kind === 'fragment_iron' || kind === 'fragment_copper' || kind === 'fragment_corrupted') {
      this.audio.playFragmentDrop(this.settings);
      const col =
        kind === 'fragment_iron' ? '#38bdf8' : kind === 'fragment_copper' ? '#fb923c' : '#f43f5e';
      this.effects.spawnLootFlash(x, y, col);
    } else if (kind === 'move_speed' || kind === 'attack_speed' || kind === 'attack_damage') {
      this.audio.playRelicDrop(this.settings);
      this.effects.spawnLootFlash(x, y, '#f59e0b');
    }
  }

  private spawnLootForEnemy(enemy: Enemy): void {
    // 1. Gemme d'XP : garantie sur Élites/Golems/Cultistes, 68% sur les petits monstres de masse
    const xpDropChance =
      enemy.isElite || enemy.archetype === 'golem' || enemy.archetype === 'cultist' ? 1.0 : 0.68;
    if (Math.random() < xpDropChance) {
      const xpKind: PickupKind =
        enemy.isElite ? 'xp_large' : enemy.archetype === 'golem' ? 'xp_medium' : 'xp_small';
      this.pickups.push(new Pickup(enemy.x, enemy.y, xpKind, enemy.xpValue));
    }

    // 2. Orbes de Chaos (taux réduit pour valoriser les Citadelles, Élites & Tablettes)
    const breachBoost = enemy.isBreachEnemy ? 1.6 : 1;
    const chaosChance =
      (enemy.isElite ? 0.32 : enemy.archetype === 'golem' ? 0.012 : 0.003) *
      this.atlasChaosMult *
      breachBoost;
    if (Math.random() < chaosChance) {
      this.spawnRarePickup(
        enemy.x + (Math.random() * 20 - 10),
        enemy.y + (Math.random() * 20 - 10),
        'chaos_orb',
        1
      );
      return;
    }

    // 3. Reliques rares (nettement moins fréquentes pour éviter le snowball gratuit)
    const relicChance =
      (enemy.isElite ? 0.1 : enemy.archetype === 'golem' ? 0.008 : 0.0025) * this.atlasRelicMult;
    if (Math.random() < relicChance) {
      const types: readonly RelicType[] = ['move_speed', 'attack_speed', 'attack_damage'];
      const chosen = types[Math.floor(Math.random() * types.length)] ?? 'attack_damage';
      this.spawnRarePickup(
        enemy.x + (Math.random() * 22 - 11),
        enemy.y + (Math.random() * 22 - 11),
        chosen,
        0
      );
      return;
    }

    // 4. Aimant à XP (rare)
    const magnetChance = enemy.isElite ? 0.06 : 0.003;
    if (Math.random() < magnetChance) {
      this.pickups.push(new Pickup(enemy.x - 10, enemy.y + 8, 'xp_magnet'));
      return;
    }

    // 5. Orbe de soin rare (le Flacon de Vie reste la source principale de soin)
    if (Math.random() < 0.008) {
      this.pickups.push(new Pickup(enemy.x + 10, enemy.y - 6, 'health', 25));
    }
  }

  private openNextLevelUp(): void {
    this.queuedLevelUps = Math.max(0, this.queuedLevelUps - 1);
    this.pendingLevelUpChoices = this.skills.generateLevelUpChoices(this.sprites, this.player);
    this.levelUpModalHeading = `Niveau ${this.player.level} atteint`;
    this.state = 'levelup';
    this.input.reset();
    this.audio.playLevelUp(this.settings);
    this.ui.showLevelUp(this.player.level, this.pendingLevelUpChoices, this.levelUpModalHeading);
  }

  private chooseUpgrade(index: number): void {
    const choice = this.pendingLevelUpChoices[index];
    if (!choice) return;

    if (choice.kind === 'skill' && choice.skillId) {
      this.skills.unlockOrUpgrade(choice.skillId);
      this.effects.spawnRing(this.player.x, this.player.y, 14, 90, '#f6d38b', 0.35, undefined, true);
    } else if (choice.kind === 'support' && choice.skillId && choice.supportGemId) {
      this.skills.attachSupportGem(choice.skillId, choice.supportGemId);
      const sup = SUPPORT_GEM_DEFINITIONS[choice.supportGemId];
      this.effects.spawnRing(this.player.x, this.player.y, 14, 95, sup.color, 0.36, undefined, true);
    } else if (choice.kind === 'spirit' && choice.spiritBuffId) {
      this.player.spiritBuff = choice.spiritBuffId;
      const sp = SPIRIT_BUFF_DEFINITIONS[choice.spiritBuffId];
      this.effects.spawnRing(this.player.x, this.player.y, 16, 110, sp.color, 0.4, undefined, true);
    } else if (choice.kind === 'stat' && choice.statType) {
      if (choice.statType === 'damage') this.player.damageBonus += 0.18;
      else if (choice.statType === 'attack_speed') this.player.attackSpeedBonus += 0.14;
      else if (choice.statType === 'move_speed') this.player.moveSpeedBonus += 0.12;
      else if (choice.statType === 'max_hp') {
        this.player.maxHp += 25;
        this.player.heal(35);
      } else if (choice.statType === 'magnet') {
        this.player.magnetBonus += 0.3;
      }
    }

    this.pendingLevelUpChoices = [];
    this.ui.hideLevelUp();

    if (this.queuedLevelUps > 0) {
      this.openNextLevelUp();
    } else {
      this.state = 'playing';
      this.lastTimestamp = performance.now();
    }
  }

  private renderGroundHazards(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.groundHazards.length; i++) {
      const h = this.groundHazards[i];
      if (!h || !h.alive) continue;

      ctx.save();
      if (h.kind === 'slam' || h.kind === 'lightning') {
        const progress = h.windup > 0 ? 1 - h.windup / h.maxWindup : 1;
        // Cercle runique télégraphié au sol qui se remplit
        ctx.fillStyle = h.ignoresDodge ? 'rgba(220, 38, 38, 0.18)' : 'rgba(56, 189, 248, 0.16)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = h.ignoresDodge ? 'rgba(249, 115, 22, 0.34)' : 'rgba(56, 189, 248, 0.32)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * Math.min(1, progress), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = h.color;
        ctx.lineWidth = h.ignoresDodge ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Symbole d'alerte pour les Slams non esquivables par i-frames
        if (h.ignoresDodge && h.windup > 0) {
          ctx.font = '900 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fef08a';
          ctx.fillText('SLAM !', h.x, h.y);
        }
      } else if (h.kind === 'beam' && h.angle !== undefined && h.length !== undefined) {
        const endX = h.x + Math.cos(h.angle) * h.length;
        const endY = h.y + Math.sin(h.angle) * h.length;
        if (h.windup > 0) {
          ctx.strokeStyle = `${h.color}99`;
          ctx.lineWidth = 4;
          ctx.setLineDash([10, 6]);
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(endX, endY);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = h.color;
          ctx.lineWidth = h.beamWidth ?? 20;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(endX, endY);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = (h.beamWidth ?? 20) * 0.35;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(endX, endY);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private pointNearSegment(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    threshold: number
  ): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.hypot(px - cx, py - cy) <= threshold;
  }

  private render(): void {
    const { width, height } = this.canvas;
    this.ctx.imageSmoothingEnabled = false;

    this.ctx.fillStyle = '#090d14';
    this.ctx.fillRect(0, 0, width, height);

    this.ctx.save();
    this.camera.applyTransform(this.ctx);

    this.world.renderTerrain(this.ctx, this.camera);
    this.renderGroundHazards(this.ctx);
    this.effects.renderGroundEffects(this.ctx);

    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p || !p.alive) continue;
      if (!this.camera.isVisible(p.x, p.y, 140)) continue;
      p.render(this.ctx, this.sprites);
    }

    // Y-sorting 3/4 : décors, autels, ennemis, Exilé
    this.renderables.length = 0;
    this.world.collectVisibleProps(this.camera, this.renderables);

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;
      if (!this.camera.isVisible(enemy.x, enemy.y, 120)) continue;
      this.renderables.push({
        sortY: enemy.y,
        draw: (c) => enemy.render(c, this.sprites),
      });
    }

    this.renderables.push({
      sortY: this.player.y,
      draw: (c) => this.player.render(c, this.sprites),
    });

    this.renderables.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < this.renderables.length; i++) {
      this.renderables[i]?.draw(this.ctx);
    }

    // Faisceaux verticaux colorés des Citadelles & Burning Monolith
    this.world.renderVerticalBeams(this.ctx, this.camera);

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      if (!proj || !proj.alive) continue;
      if (!this.camera.isVisible(proj.x, proj.y, 60)) continue;
      proj.render(this.ctx);
    }

    for (let i = 0; i < this.enemyProjectiles.length; i++) {
      const ep = this.enemyProjectiles[i];
      if (!ep || !ep.alive) continue;
      if (!this.camera.isVisible(ep.x, ep.y, 60)) continue;
      ep.render(this.ctx);
    }

    this.effects.renderTopEffects(this.ctx, this.settings.showDamageNumbers);
    this.ctx.restore();

    // Calcul des Crisis Fragments manquants pour orienter intelligemment la boussole
    const missingFragments = new Set<CrisisFragmentKind>();
    const allFrags: readonly CrisisFragmentKind[] = ['iron', 'copper', 'corrupted'];
    for (const f of allFrags) {
      if (!this.player.crisisFragments.has(f)) missingFragments.add(f);
    }
    const nearestStructure = this.world.findNearestUndiscoveredStructure(
      this.player.x,
      this.player.y,
      missingFragments.size > 0 ? missingFragments : undefined
    );

    this.ui.renderHud(this.ctx, {
      player: this.player,
      kills: this.kills,
      bossesDefeated: this.bossesDefeated,
      elapsedSeconds: this.spawner.getElapsedSeconds(),
      wave: this.spawner.getWaveNumber(),
      biomeLabel: this.world.getBiomeLabelAt(this.player.x, this.player.y),
      skillSlots: this.skills.getHudSlots(),
      world: this.world,
      enemies: this.enemies,
      activeBoss: this.activeBoss,
      activeEncounter: this.activeEncounter,
      nearestStructure,
      pickups: this.pickups,
      settings: this.settings,
    });
  }

  private readonly handleResize = (): void => {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.camera.resize(this.canvas.width, this.canvas.height);
  };
}
