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
import { Enemy, type ArenaCollisionContext } from '../entities/Enemy';
import { Pickup } from '../entities/Pickup';
import { Player } from '../entities/Player';
import { EnemyProjectile, Projectile, type GroundHazard } from '../entities/Projectile';
import { drawSprite } from '../graphics/PixelArt';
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

interface BossArenaInstance {
  structure: AtlasStructure;
  x: number;
  y: number;
  radius: number;
  pillars: Array<{ x: number; y: number; radius: number }>;
  returnX: number;
  returnY: number;
  bossDefeated: boolean;
  savedEnemies: Enemy[];
  savedPickups: Pickup[];
}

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

  // Instance d'arène 1v1 isolée pour les combats de Boss
  private activeArena: BossArenaInstance | null = null;
  private activeBoss: Enemy | null = null;
  private activeEncounter: AtlasEncounter | null = null;
  private nearbyAltar: AtlasStructure | null = null;
  private nearbyMerchant: AtlasStructure | null = null;
  private nearReturnPortal = false;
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
      onInteract: () => this.handleContextInteract(),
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
      onOpenShop: () => this.handleContextInteract(),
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
    this.activeArena = null;
    this.activeBoss = null;
    this.activeEncounter = null;
    this.nearbyAltar = null;
    this.nearbyMerchant = null;
    this.nearReturnPortal = false;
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

  private handleContextInteract(): void {
    if (this.state === 'shop') {
      this.closeMerchantShop();
      return;
    }
    if (this.state !== 'playing') return;

    if (this.activeArena) {
      if (this.activeArena.bossDefeated && this.nearReturnPortal) {
        this.exitBossArena();
      }
      return;
    }

    if (this.nearbyAltar) {
      this.enterBossArena(this.nearbyAltar);
      return;
    }

    if (this.nearbyMerchant) {
      this.openMerchantShop(this.nearbyMerchant);
    }
  }

  private enterBossArena(structure: AtlasStructure): void {
    const radius =
      structure.kind === 'monolith' ? 410 : structure.kind === 'fortress' ? 360 : 350;

    // Piliers tactiques dans la Citadelle de Fer (permettent d'étourdir le Gardien lors de sa charge !)
    const pillars: Array<{ x: number; y: number; radius: number }> =
      structure.kind === 'citadel'
        ? [
            { x: -145, y: -120, radius: 22 },
            { x: 145, y: -120, radius: 22 },
            { x: -145, y: 120, radius: 22 },
            { x: 145, y: 120, radius: 22 },
          ]
        : [];

    // Sauvegarder l'état du monde ouvert : aucun trash mob ne suit le joueur dans l'instance 1v1 !
    const savedEnemies = this.enemies;
    const savedPickups = this.pickups;

    this.activeArena = {
      structure,
      x: 0,
      y: 0,
      radius,
      pillars,
      returnX: this.player.x,
      returnY: this.player.y,
      bossDefeated: false,
      savedEnemies,
      savedPickups,
    };

    structure.status = 'active';
    this.nearbyAltar = null;
    this.nearbyMerchant = null;
    this.nearReturnPortal = false;
    this.ui.setActionPrompt(null);

    this.enemies = [];
    this.pickups = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.groundHazards = [];
    this.effects.reset();

    // Téléporter l'Exilé au sud de l'arène et invoquer le Boss tout au nord (opposé, 1.8s d'éveil inoffensif)
    this.player.x = 0;
    this.player.y = Math.round(radius * 0.64);

    const bossSpawn = { x: 0, y: -Math.round(radius * 0.44) };
    const boss = this.spawner.spawnStructureBoss(
      structure,
      { x: structure.x, y: structure.y },
      bossSpawn
    );
    this.enemies.push(boss);
    this.activeBoss = boss;

    this.camera.centerOn({ x: this.player.x, y: this.player.y });
    this.camera.triggerShake(8, 0.25);
    this.audio.playBossAwaken(this.settings);
    this.effects.spawnRing(this.player.x, this.player.y, 10, 88, '#38bdf8', 0.42, 'rgba(56, 189, 248, 0.22)', true);
    this.effects.spawnRing(boss.x, boss.y, 18, 175, structure.beamColor, 0.65, `${structure.beamColor}33`, true);

    const tip =
      structure.kind === 'citadel'
        ? 'Astuce : faites percuter un pilier ou le mur au Gardien pour l’étourdir !'
        : structure.kind === 'monolith'
          ? 'Épreuve ultime en 2 phases — esquivez ses Slams et couloirs de feu !'
          : 'Arène 1v1 isolée — lisez les télégraphies au sol et utilisez Espace !';

    this.ui.showToast(
      `ARÈNE : ${structure.name.toUpperCase()} — ${structure.bossName.toUpperCase()}`,
      tip,
      structure.beamColor,
      4.2
    );
  }

  private exitBossArena(): void {
    const arena = this.activeArena;
    if (!arena) return;

    arena.structure.status = 'cleared';
    this.player.x = arena.returnX;
    this.player.y = arena.returnY;

    // Restaurer les pickups de l'Atlas et purger les mobs trop proches du point de retour
    this.pickups = arena.savedPickups;
    this.enemies = arena.savedEnemies.filter(
      (e) => e.alive && Math.hypot(e.x - this.player.x, e.y - this.player.y) > 540
    );
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.groundHazards = [];
    this.activeBoss = null;
    this.activeArena = null;
    this.nearReturnPortal = false;
    this.ui.setActionPrompt(null);

    this.camera.centerOn({ x: this.player.x, y: this.player.y });
    this.world.updateStreaming(this.camera, { x: this.player.x, y: this.player.y });
    this.ui.invalidateMinimapCache();
    this.audio.playTowerActivate(this.settings);
    this.effects.spawnRing(this.player.x, this.player.y, 14, 110, '#38bdf8', 0.45, 'rgba(56, 189, 248, 0.2)', true);
    this.ui.showToast(
      `RETOUR SUR L'ATLAS — ${arena.structure.name.toUpperCase()} LIBÉRÉE`,
      'Le Marchand du Chaos de cette Citadelle est ouvert (E) !',
      '#38bdf8',
      3.8
    );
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
      'Approchez d’une Citadelle et appuyez sur E pour entrer dans son Arène 1v1 !',
      cls.accentColor,
      4.0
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
    if (this.activeArena) {
      this.exitBossArena();
    }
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
    this.ui.setActionPrompt(null);
    this.ui.showShop(structure, structure.shopItems, this.player.chaosOrbs);
  }

  private refreshShopEligibility(structure: AtlasStructure): void {
    if (!structure.shopItems) return;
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
    const arenaCtx: ArenaCollisionContext | null = this.activeArena
      ? {
          x: this.activeArena.x,
          y: this.activeArena.y,
          radius: this.activeArena.radius,
          pillars: this.activeArena.pillars,
        }
      : null;

    const ritualConfinement =
      !arenaCtx &&
      this.activeEncounter &&
      this.activeEncounter.kind === 'ritual' &&
      this.activeEncounter.status === 'active'
        ? {
            x: this.activeEncounter.x,
            y: this.activeEncounter.y,
            radius: this.activeEncounter.maxRadius,
          }
        : null;

    // 1. Déplacement de l'Exilé + caméra
    const moveVec = this.input.getMoveVector();
    this.player.update(dt, moveVec, this.world, ritualConfinement, arenaCtx);
    const playerPos = { x: this.player.x, y: this.player.y };

    this.camera.centerOn(playerPos);
    this.camera.update(dt, this.settings.screenShake);

    if (this.activeArena) {
      // Dans l'instance 1v1 : vérifier proximité avec le Portail de Retour une fois le Boss vaincu
      if (this.activeArena.bossDefeated) {
        const near = Math.hypot(playerPos.x - this.activeArena.x, playerPos.y - this.activeArena.y) <= 125;
        this.nearReturnPortal = near;
        this.ui.setActionPrompt(near ? "Retourner sur l'Atlas (E)" : null);
      } else {
        this.nearReturnPortal = false;
        this.ui.setActionPrompt(null);
      }
    } else {
      // Sur l'Atlas ouvert : streaming, structures, Tours, rencontres & Spawner mondial
      this.world.updateStreaming(this.camera, playerPos);
      this.checkStructureEvents(playerPos);
      this.updatePrecursorTowers(dt, playerPos);
      if (this.state !== 'playing') return;
      this.updateLeagueEncounters(dt, playerPos);
      if (this.state !== 'playing') return;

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
    }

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

    // 7. Projectiles ennemis & Télégraphies au sol (Slams, Lightning, Beams, Pools, Flame Lanes)
    if (this.updateEnemyProjectilesAndHazards(dt)) {
      return;
    }

    // 8. Mise à jour des ennemis (et adds d'arène invoqués par les Boss)
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;

      if (!arenaCtx) {
        const distToPlayer = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
        if (!enemy.isBoss && distToPlayer > 1450) {
          enemy.alive = false;
          continue;
        }
      }

      enemy.update(
        dt,
        playerPos,
        this.world,
        this.enemyHash,
        this.neighborScratch,
        {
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
          onSummonAdds: (x, y, archetype, count) => {
            this.summonArenaBossAdds(x, y, archetype, count);
          },
          onBossStunned: (boss) => {
            this.camera.triggerShake(10, 0.25);
            this.audio.playExplosion(this.settings);
            this.effects.spawnRing(boss.x, boss.y, 12, 95, '#fde047', 0.35, 'rgba(253, 224, 71, 0.2)', true);
            this.effects.spawnTextPop(boss.x, boss.y - 20, 'ÉTOURDI !', '#fde047');
          },
          onBossPhaseTwo: (boss) => {
            this.camera.triggerShake(12, 0.35);
            this.audio.playBossAwaken(this.settings);
            this.effects.spawnRing(boss.x, boss.y, 18, 280, '#fde047', 0.6, 'rgba(249, 115, 22, 0.22)', true);
            this.effects.spawnBurst(boss.x, boss.y, '#fb923c', 26, 70, 220, 5, 0.5, true);
            // Onde de choc sans dégâts qui repousse doucement le joueur à distance sûre
            const pdx = this.player.x - boss.x;
            const pdy = this.player.y - boss.y;
            const pd = Math.hypot(pdx, pdy) || 1;
            if (pd < 220) {
              this.player.x = boss.x + (pdx / pd) * 220;
              this.player.y = boss.y + (pdy / pd) * 220;
            }
            this.ui.showToast(
              'ARBITER OF DIVINITY — PHASE II !',
              'Colère Divine : couloirs de feu & double Slams !',
              '#fde047',
              3.8
            );
          },
        },
        arenaCtx
      );

      if (!enemy.alive) continue;

      const dist = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (!enemy.isHarmlessToTouch() && dist <= this.player.radius + enemy.collisionRadius) {
        if (this.damagePlayer(enemy.contactDamage, false)) {
          return;
        }
      }
    }

    // 9. Pickups
    this.updatePickups(dt, playerPos);

    // 10. Effets visuels & particules d'ambiance
    const ambientBiome = this.activeArena
      ? this.activeArena.structure.kind === 'dungeon' || this.activeArena.structure.kind === 'monolith'
        ? 'corrupted'
        : this.activeArena.structure.kind === 'fortress'
          ? 'desert'
          : 'highlands'
      : this.world.getBiomeAt(playerPos.x, playerPos.y);
    this.effects.update(dt, this.camera, ambientBiome);
    this.ui.update(dt);

    // Nettoyage
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemyProjectiles = this.enemyProjectiles.filter((p) => p.alive);
    this.groundHazards = this.groundHazards.filter((h) => h.alive);
    this.enemies = this.enemies.filter((e) => e.alive);
    this.pickups = this.pickups.filter((p) => p.alive);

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

  private summonArenaBossAdds(x: number, y: number, archetype: 'cultist' | 'bat', count: number): void {
    const arena = this.activeArena;
    if (!arena) return;

    // Plafonner à 4 adds simultanés dans l'arène 1v1 pour garder le combat lisible
    let liveAdds = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e && e.alive && !e.isBoss) liveAdds += 1;
    }
    const toSpawn = Math.max(0, Math.min(count, 4 - liveAdds));
    if (toSpawn <= 0) return;

    const diff = this.spawner.getDifficultyMultiplier({ x: arena.structure.x, y: arena.structure.y });
    for (let i = 0; i < toSpawn; i++) {
      const angle = (i / toSpawn) * Math.PI * 2 + Math.random() * 0.8;
      const sx = Math.max(-arena.radius * 0.72, Math.min(arena.radius * 0.72, x + Math.cos(angle) * 110));
      const sy = Math.max(-arena.radius * 0.72, Math.min(arena.radius * 0.72, y + Math.sin(angle) * 110));
      this.enemies.push(new Enemy(sx, sy, archetype, diff * 0.78));
      this.effects.spawnRing(sx, sy, 8, 42, '#c084fc', 0.35, 'rgba(192, 132, 252, 0.2)', true);
    }
    this.audio.playBreachOpen(this.settings);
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

      const hitEnemy = this.enemyHash.findNearest(proj.x, proj.y, proj.radius + 36, (e) => {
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
          } else if (h.kind === 'lane' && h.x2 !== undefined && h.y2 !== undefined) {
            this.camera.triggerShake(6, 0.2);
            this.audio.playExplosion(this.settings);
            if (
              this.pointNearSegment(
                this.player.x,
                this.player.y,
                h.x,
                h.y,
                h.x2,
                h.y2,
                (h.beamWidth ?? 48) * 0.48 + this.player.radius * 0.5
              )
            ) {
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
        } else if (h.kind === 'pool') {
          h.beamTickAccum = (h.beamTickAccum ?? 0) + dt;
          if (h.beamTickAccum >= 0.45) {
            h.beamTickAccum = 0;
            const d = Math.hypot(this.player.x - h.x, this.player.y - h.y);
            if (d <= h.radius) {
              if (this.damagePlayer(h.damage, false)) return true;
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

      if (
        !this.activeArena &&
        pickup.isXpGem() &&
        Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y) > 1900
      ) {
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
      const spawnOrigin = this.activeArena
        ? { x: this.activeArena.returnX, y: this.activeArena.returnY }
        : { x: this.player.x, y: this.player.y };
      const monolith = this.world.spawnBurningMonolithNear(spawnOrigin);
      this.camera.triggerShake(11, 0.35);
      this.ui.invalidateMinimapCache();
      this.ui.showToast(
        'BURNING MONOLITH RÉVÉLÉ !',
        `Retournez sur l'Atlas et suivez la boussole dorée vers ${monolith.name} (Arbiter of Divinity) !`,
        '#fde047',
        5.2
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
    // Plus de spawn surprise du Boss ! Interaction volontaire sur E près de l'Autel
    const altar = this.world.findNearbyUndiscoveredAltar(playerPos.x, playerPos.y, 130);
    const merchant = this.world.findNearbyClearedMerchant(playerPos.x, playerPos.y, 98);
    this.nearbyAltar = altar;
    this.nearbyMerchant = merchant;

    if (altar) {
      this.ui.setActionPrompt(`Entrer dans l'Arène : ${altar.name} (E)`);
    } else if (merchant) {
      this.ui.setActionPrompt(`Marchand : ${merchant.name} (E)`);
    } else {
      this.ui.setActionPrompt(null);
    }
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
          this.spawner.spawnEncounterWave(
            this.world,
            enc,
            enc.maxRadius,
            enc.kind === 'breach' ? 7 : 6,
            enc.kind,
            this.enemies
          );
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
            this.spawnRarePickup(enc.x, enc.y, 'chaos_orb', 1);
            this.ui.showToast('BRÈCHE REFERMÉE !', '+1 Orbe de Chaos bonus au centre', '#d8b4fe', 2.8);
          } else {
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
    if (finalDamage <= 0) return;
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

    // Nettoyer les adds restants et hazards de l'arène dès la mort du Boss
    if (this.activeArena) {
      this.activeArena.bossDefeated = true;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e && !e.isBoss) e.alive = false;
      }
      this.enemyProjectiles = [];
      this.groundHazards = [];
    }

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

    const struct =
      this.activeArena?.structure ??
      (boss.structureId ? this.world.getStructures().find((s) => s.id === boss.structureId) : null);

    if (struct) {
      struct.status = 'cleared';
      this.effects.spawnRing(0, 0, 16, 170, '#38bdf8', 0.55, 'rgba(56, 189, 248, 0.2)', true);

      // Si c'est le Boss final (Arbiter of Divinity du Burning Monolith) -> VICTOIRE !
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

      // Lâcher le Crisis Fragment de ce type de Citadelle si pas encore possédé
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
        `${boss.bossName?.toUpperCase() ?? 'BOSS'} VAINCU !`,
        "Ramassez votre butin puis empruntez le Portail au centre (E) pour revenir sur l'Atlas",
        '#38bdf8',
        4.6
      );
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

    // Les adds invoqués par un Boss en arène ne lâchent pas de loot rare infini
    if (this.activeArena) return;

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

    const magnetChance = enemy.isElite ? 0.06 : 0.003;
    if (Math.random() < magnetChance) {
      this.pickups.push(new Pickup(enemy.x - 10, enemy.y + 8, 'xp_magnet'));
      return;
    }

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

  private renderBossArenaFloor(ctx: CanvasRenderingContext2D, arena: BossArenaInstance): void {
    const { x, y, radius, structure } = arena;
    const kind = structure.kind;

    ctx.save();
    // Halo extérieur d'ambiance autour de l'arène flottante
    const outerGlow = ctx.createRadialGradient(x, y, radius * 0.65, x, y, radius + 160);
    if (kind === 'monolith') {
      outerGlow.addColorStop(0, 'rgba(234, 88, 12, 0.28)');
      outerGlow.addColorStop(1, 'rgba(18, 10, 8, 0)');
    } else if (kind === 'citadel') {
      outerGlow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      outerGlow.addColorStop(1, 'rgba(7, 12, 20, 0)');
    } else if (kind === 'fortress') {
      outerGlow.addColorStop(0, 'rgba(251, 146, 60, 0.22)');
      outerGlow.addColorStop(1, 'rgba(16, 11, 7, 0)');
    } else {
      outerGlow.addColorStop(0, 'rgba(244, 63, 94, 0.24)');
      outerGlow.addColorStop(1, 'rgba(16, 6, 12, 0)');
    }
    ctx.fillStyle = outerGlow;
    ctx.beginPath();
    ctx.arc(x, y, radius + 160, 0, Math.PI * 2);
    ctx.fill();

    // Sol principal du colisée
    const floorGrad = ctx.createRadialGradient(x, y, 20, x, y, radius);
    if (kind === 'citadel') {
      floorGrad.addColorStop(0, '#1e2836');
      floorGrad.addColorStop(1, '#101620');
    } else if (kind === 'fortress') {
      floorGrad.addColorStop(0, '#362920');
      floorGrad.addColorStop(1, '#1b140f');
    } else if (kind === 'dungeon') {
      floorGrad.addColorStop(0, '#2a1520');
      floorGrad.addColorStop(1, '#14090f');
    } else {
      // Burning Monolith : sanctuaire solaire en pierre brûlée dorée
      floorGrad.addColorStop(0, '#3a2417');
      floorGrad.addColorStop(0.65, '#251711');
      floorGrad.addColorStop(1, '#160d0a');
    }
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Dallage radial & cercles runiques gravés
    ctx.strokeStyle = 'rgba(255, 235, 200, 0.08)';
    ctx.lineWidth = 2;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 48, y + Math.sin(a) * 48);
      ctx.lineTo(x + Math.cos(a) * (radius - 12), y + Math.sin(a) * (radius - 12));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    // Barrière runique lumineuse sur le périmètre de l'arène 1v1
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = arena.bossDefeated ? '#38bdf8' : structure.beamColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private collectBossArenaProps(arena: BossArenaInstance, out: Renderable[]): void {
    const { x, y, radius, structure, pillars } = arena;

    // Colonnes monumentales autour du bord extérieur (style sanctuaire de l'Arbiter of Divinity !)
    const rimCount = structure.kind === 'monolith' ? 12 : 8;
    const rimProp =
      structure.kind === 'dungeon'
        ? this.sprites.props.obelisk
        : this.sprites.props.tower;
    const rimScale = structure.kind === 'monolith' ? 3.4 : 2.7;

    for (let i = 0; i < rimCount; i++) {
      const a = (i / rimCount) * Math.PI * 2 + Math.PI / rimCount;
      const cx = x + Math.cos(a) * (radius + 26);
      const cy = y + Math.sin(a) * (radius + 26);
      out.push({
        sortY: cy,
        draw: (c) => {
          drawSprite(c, rimProp, cx, cy, rimScale, false, 0.5, 0.92);
        },
      });
    }

    // Piliers tactiques intérieurs (Citadelle de Fer)
    for (let i = 0; i < pillars.length; i++) {
      const pil = pillars[i];
      if (!pil) continue;
      out.push({
        sortY: pil.y,
        draw: (c) => {
          c.fillStyle = 'rgba(0, 0, 0, 0.38)';
          c.beginPath();
          c.ellipse(Math.round(pil.x), Math.round(pil.y + 4), pil.radius * 1.25, pil.radius * 0.55, 0, 0, Math.PI * 2);
          c.fill();
          drawSprite(c, this.sprites.props.wallIron, pil.x, pil.y, 3.2, false, 0.5, 0.9);
        },
      });
    }

    // Portail de Retour vers l'Atlas au centre une fois le Boss vaincu !
    if (arena.bossDefeated) {
      out.push({
        sortY: y - 10,
        draw: (c) => {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = 'rgba(56, 189, 248, 0.28)';
          c.beginPath();
          c.ellipse(x, y + 2, 48, 22, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();

          drawSprite(c, this.sprites.props.shopPortal, x, y + 6, 3.6, false, 0.5, 0.72);

          c.save();
          c.font = 'bold 13px system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'bottom';
          c.lineWidth = 3.5;
          c.strokeStyle = '#090b10';
          const txt = "Portail de Retour vers l'Atlas (E)";
          c.strokeText(txt, x, y - 42);
          c.fillStyle = '#7dd3fc';
          c.fillText(txt, x, y - 42);
          c.restore();
        },
      });
    }
  }

  private renderGroundHazards(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.groundHazards.length; i++) {
      const h = this.groundHazards[i];
      if (!h || !h.alive) continue;

      ctx.save();
      if (h.kind === 'slam' || h.kind === 'lightning') {
        const progress = h.windup > 0 ? 1 - h.windup / h.maxWindup : 1;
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

        if (h.ignoresDodge && h.windup > 0) {
          ctx.font = '900 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fef08a';
          ctx.fillText('SLAM !', h.x, h.y);
        }
      } else if (h.kind === 'pool') {
        const alpha = h.windup > 0 ? 0.45 : Math.min(1, h.activeTimer * 0.8);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = h.windup > 0 ? 'rgba(225, 29, 72, 0.16)' : 'rgba(190, 18, 60, 0.36)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = h.windup > 0 ? 1.6 : 2.6;
        ctx.setLineDash(h.windup > 0 ? [6, 5] : []);
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (h.kind === 'lane' && h.x2 !== undefined && h.y2 !== undefined) {
        const bw = h.beamWidth ?? 48;
        if (h.windup > 0) {
          const progress = 1 - h.windup / h.maxWindup;
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.24)';
          ctx.lineWidth = bw;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(h.x2, h.y2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(253, 224, 71, 0.6)';
          ctx.lineWidth = bw * progress;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(h.x2, h.y2);
          ctx.stroke();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = bw;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(h.x2, h.y2);
          ctx.stroke();

          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = bw * 0.35;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(h.x2, h.y2);
          ctx.stroke();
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

    const bgColor = this.activeArena
      ? this.activeArena.structure.kind === 'monolith'
        ? '#120a07'
        : this.activeArena.structure.kind === 'dungeon'
          ? '#10060b'
          : this.activeArena.structure.kind === 'fortress'
            ? '#100b07'
            : '#070c14'
      : '#090d14';
    this.ctx.fillStyle = bgColor;
    this.ctx.fillRect(0, 0, width, height);

    this.ctx.save();
    this.camera.applyTransform(this.ctx);

    if (this.activeArena) {
      this.renderBossArenaFloor(this.ctx, this.activeArena);
    } else {
      this.world.renderTerrain(this.ctx, this.camera);
    }

    this.renderGroundHazards(this.ctx);
    this.effects.renderGroundEffects(this.ctx);

    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p || !p.alive) continue;
      if (!this.camera.isVisible(p.x, p.y, 140)) continue;
      p.render(this.ctx, this.sprites);
    }

    // Y-sorting 3/4
    this.renderables.length = 0;
    if (this.activeArena) {
      this.collectBossArenaProps(this.activeArena, this.renderables);
    } else {
      this.world.collectVisibleProps(this.camera, this.renderables);
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;
      if (!this.camera.isVisible(enemy.x, enemy.y, 160)) continue;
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

    if (!this.activeArena) {
      this.world.renderVerticalBeams(this.ctx, this.camera);
    }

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

    const missingFragments = new Set<CrisisFragmentKind>();
    const allFrags: readonly CrisisFragmentKind[] = ['iron', 'copper', 'corrupted'];
    for (const f of allFrags) {
      if (!this.player.crisisFragments.has(f)) missingFragments.add(f);
    }
    const nearestStructure = this.activeArena
      ? null
      : this.world.findNearestUndiscoveredStructure(
          this.player.x,
          this.player.y,
          missingFragments.size > 0 ? missingFragments : undefined
        );

    const biomeLabel = this.activeArena
      ? `Arène 1v1 — ${this.activeArena.structure.name}`
      : this.world.getBiomeLabelAt(this.player.x, this.player.y);

    this.ui.renderHud(this.ctx, {
      player: this.player,
      kills: this.kills,
      bossesDefeated: this.bossesDefeated,
      elapsedSeconds: this.spawner.getElapsedSeconds(),
      wave: this.spawner.getWaveNumber(),
      biomeLabel,
      skillSlots: this.skills.getHudSlots(),
      world: this.world,
      enemies: this.enemies,
      activeBoss: this.activeBoss,
      activeEncounter: this.activeArena ? null : this.activeEncounter,
      nearestStructure,
      pickups: this.pickups,
      settings: this.settings,
      inBossArena: Boolean(this.activeArena),
    });
  }

  private readonly handleResize = (): void => {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.camera.resize(this.canvas.width, this.canvas.height);
  };
}
