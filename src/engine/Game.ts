import { SoundEngine } from './Audio';
import { Camera } from './Camera';
import { EffectsSystem } from './Effects';
import { Input } from './Input';
import { SpatialHash } from './SpatialHash';
import {
  DEFAULT_SETTINGS,
  type GameSettings,
  type GameState,
  type PickupKind,
  type RelicType,
  type Renderable,
  type UpgradeChoice,
} from './types';
import type { Enemy } from '../entities/Enemy';
import { Pickup } from '../entities/Pickup';
import { Player } from '../entities/Player';
import type { Projectile } from '../entities/Projectile';
import { getSpriteBank, type SpriteBank } from '../graphics/Sprites';
import { SkillSystem, type SkillExecutionContext } from '../skills/SkillSystem';
import { GameUI } from '../ui/GameUI';
import { AtlasMap, type AtlasStructure } from '../world/AtlasMap';
import { Spawner } from '../world/Spawner';

const SETTINGS_STORAGE_KEY = 'corgi_atlas_survivor_settings_v1';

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
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];

  private starterChoices: UpgradeChoice[] = [];
  private pendingLevelUpChoices: UpgradeChoice[] = [];
  private queuedLevelUps = 0;

  private activeBoss: Enemy | null = null;
  private nearbyMerchant: AtlasStructure | null = null;
  private openShopStructure: AtlasStructure | null = null;

  private state: GameState = 'starter_select';
  private kills = 0;
  private bossesDefeated = 0;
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
    this.sprites = getSpriteBank();
    this.world = new AtlasMap(this.sprites);
    const center = this.world.getCenter();

    this.player = new Player(center.x, center.y);
    this.camera = new Camera();
    this.audio = new SoundEngine();
    this.effects = new EffectsSystem();
    this.spawner = new Spawner();
    this.skills = new SkillSystem();

    this.input = new Input(this.canvas, {
      onTogglePause: () => this.togglePause(),
      onSelectCardSlot: (index) => {
        if (this.state === 'starter_select') {
          this.selectStarterSkill(index);
        } else if (this.state === 'levelup') {
          this.chooseUpgrade(index);
        }
      },
      onInteract: () => {
        if (this.state === 'playing' && this.nearbyMerchant) {
          this.openMerchantShop(this.nearbyMerchant);
        } else if (this.state === 'shop') {
          this.closeMerchantShop();
        }
      },
      onUserInteraction: () => this.audio.unlock(),
    });

    this.ui = new GameUI(this.sprites, this.settings, {
      onRestart: () => this.restart(),
      onResume: () => this.resume(),
      onTogglePause: () => this.togglePause(),
      onSelectStarter: (index) => this.selectStarterSkill(index),
      onChooseUpgrade: (index) => this.chooseUpgrade(index),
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

    this.openStarterSelection();
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  public restart(): void {
    this.world.reset();
    const center = this.world.getCenter();
    this.player.reset(center.x, center.y);
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.pendingLevelUpChoices = [];
    this.queuedLevelUps = 0;
    this.activeBoss = null;
    this.nearbyMerchant = null;
    this.openShopStructure = null;
    this.spawner.reset();
    this.skills.reset();
    this.effects.reset();
    this.input.reset();
    this.kills = 0;
    this.bossesDefeated = 0;
    this.camera.centerOn(center);
    this.world.updateStreaming(this.camera, center);
    this.openStarterSelection();
  }

  private openStarterSelection(): void {
    this.state = 'starter_select';
    this.input.reset();
    this.starterChoices = this.skills.generateStarterChoices(this.sprites);
    this.ui.showStarterSelect(this.starterChoices);
  }

  private selectStarterSkill(index: number): void {
    const choice = this.starterChoices[index];
    if (!choice || !choice.skillId) return;

    this.skills.startWithSkill(choice.skillId);
    this.starterChoices = [];
    this.ui.hideStarterSelect();
    this.state = 'playing';
    this.lastTimestamp = performance.now();
    this.ui.showToast(
      `EXPÉDITION LANCÉE — ${choice.title.toUpperCase()}`,
      'Suivez la boussole dorée vers votre première Citadelle !',
      '#f6d38b',
      3.2
    );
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
        this.bossesDefeated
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

  private openMerchantShop(structure: AtlasStructure): void {
    if (!structure.shopItems) {
      structure.shopItems = this.skills.generateShopStock(this.sprites, structure.tier);
    }
    this.openShopStructure = structure;
    this.state = 'shop';
    this.input.reset();
    this.ui.setShopPromptVisible(false);
    this.ui.showShop(structure, structure.shopItems, this.player.chaosOrbs);
  }

  private buyShopItem(index: number): void {
    const struct = this.openShopStructure;
    if (!struct || !struct.shopItems) return;
    const item = struct.shopItems[index];
    if (!item || item.purchased || this.player.chaosOrbs < item.cost) return;

    this.player.chaosOrbs -= item.cost;
    item.purchased = true;

    if (item.kind === 'relic_damage') {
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
    } else if (item.kind === 'skill_level' && item.skillId) {
      this.skills.unlockOrUpgrade(item.skillId);
    }

    this.audio.playLoot(this.settings);
    this.ui.showShop(struct, struct.shopItems, this.player.chaosOrbs);
  }

  private rerollShop(): void {
    const struct = this.openShopStructure;
    if (!struct || this.player.chaosOrbs < 1) return;

    this.player.chaosOrbs -= 1;
    struct.shopItems = this.skills.generateShopStock(this.sprites, struct.tier);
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

  private updateSettings(next: GameSettings): void {
    this.settings = next;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore si localStorage est indisponible
    }
  }

  private loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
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
    // 1. Déplacement du Corgi + caméra infinie + streaming LRU des chunks
    const moveVec = this.input.getMoveVector();
    this.player.update(dt, moveVec, this.world);
    const playerPos = { x: this.player.x, y: this.player.y };

    this.camera.centerOn(playerPos);
    this.camera.update(dt, this.settings.screenShake);
    this.world.updateStreaming(this.camera, playerPos);

    // 2. Déclenchement d'une Citadelle / Forteresse / Donjon quand le joueur entre dans son enceinte
    this.checkStructureEvents(playerPos);

    // 3. Spawner progressif (PV renforcés + davantage d'Élites)
    this.spawner.update(dt, this.world, playerPos, this.enemies, (eliteCount) => {
      this.ui.showToast(
        eliteCount > 1 ? `MEUTE DE ${eliteCount} ÉLITES !` : 'CHAMPION ÉLITE EN APPROCHE !',
        'Forte chance de lâcher un Orbe de Chaos',
        '#facc15',
        2.8
      );
    });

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

    // 5. Exécution automatique des 3 sorts maximum
    this.skills.update(dt, skillCtx);

    // 6. Mise à jour des projectiles (Fireball)
    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      if (!proj || !proj.alive) continue;

      proj.update(dt, (tx, ty) => {
        this.effects.spawnBurst(tx, ty, '#f76707', 1, 10, 35, 3, 0.16);
      });
      if (!proj.alive) continue;

      const hitEnemy = this.enemyHash.findNearest(proj.x, proj.y, proj.radius + 32, (e) => {
        const dist = Math.hypot(proj.x - e.x, proj.y - e.y);
        return dist <= proj.radius + e.collisionRadius;
      });

      if (hitEnemy) {
        proj.alive = false;
        this.effects.spawnRing(
          proj.x,
          proj.y,
          8,
          proj.splashRadius,
          '#f76707',
          0.22,
          'rgba(247, 103, 7, 0.2)'
        );
        this.effects.spawnBurst(proj.x, proj.y, '#ffd43b', 7, 45, 130, 4, 0.26);

        const splashTargets = this.enemyHash.queryRadius(proj.x, proj.y, proj.splashRadius);
        for (let s = 0; s < splashTargets.length; s++) {
          const target = splashTargets[s];
          if (!target || !target.alive) continue;
          const dx = target.x - proj.x;
          const dy = target.y - proj.y;
          const d = Math.hypot(dx, dy) || 1;
          const mult = target === hitEnemy ? 1 : 0.72;
          this.applyEnemyDamage(
            target,
            proj.damage * mult,
            '#ffb74d',
            (dx / d) * 110,
            (dy / d) * 110,
            target === hitEnemy,
            skillCtx
          );
        }
      }
    }

    // 7. Mise à jour des ennemis + recyclage des monstres trop éloignés (monde infini)
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;

      const distToPlayer = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (!enemy.isBoss && distToPlayer > 1450) {
        enemy.alive = false;
        continue;
      }

      enemy.update(dt, playerPos, this.world, this.enemyHash, this.neighborScratch, (target, dmg) => {
        this.applyEnemyDamage(target, dmg, '#e599f7', 0, 0, false, skillCtx);
      });

      if (!enemy.alive) continue;

      const dist = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (dist <= this.player.radius + enemy.collisionRadius) {
        if (this.player.takeDamage(enemy.contactDamage)) {
          this.audio.playPlayerHit(this.settings);
          this.camera.triggerShake(6, 0.16);
          this.effects.spawnBurst(this.player.x, this.player.y, '#ef4444', 8, 50, 140, 4, 0.3);
          this.effects.spawnDamageNumber(
            this.player.x,
            this.player.y - 12,
            enemy.contactDamage,
            '#ff5252',
            true
          );

          if (this.player.isDead()) {
            this.state = 'gameover';
            this.input.reset();
            this.ui.showGameOver(
              this.player,
              this.skills.getUnlockedSkills(),
              this.spawner.getElapsedSeconds(),
              this.kills,
              this.bossesDefeated
            );
            return;
          }
        }
      }
    }

    // 8. Pickups : XP, Aimant à XP, Orbes de Chaos, Reliques rares, Soins
    const pickupRadius = this.player.getPickupRadius();
    for (let i = 0; i < this.pickups.length; i++) {
      const pickup = this.pickups[i];
      if (!pickup || !pickup.alive) continue;

      // Nettoyer les vieilles gemmes XP très loin derrière en monde infini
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
      } else {
        const relicType = pickup.getRelicType();
        if (relicType) {
          const info = this.player.applyRelic(relicType);
          this.audio.playLoot(this.settings);
          this.effects.spawnTextPop(this.player.x, this.player.y, info.detail, '#fde047');
          this.ui.showToast(`RELIQUE : ${info.title.toUpperCase()}`, info.detail, '#fde047', 2.8);
        } else {
          this.audio.playXp(this.settings);
          if (this.player.addXp(pickup.value)) {
            this.queuedLevelUps += 1;
          }
        }
      }
    }

    // 9. Effets & UI
    this.effects.update(dt);
    this.ui.update(dt);

    // Nettoyage
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemies = this.enemies.filter((e) => e.alive);
    this.pickups = this.pickups.filter((p) => p.alive);

    if (this.activeBoss && !this.activeBoss.alive) {
      this.activeBoss = null;
    }

    // Plafond de sécurité sur les gemmes XP au sol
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

  private checkStructureEvents(playerPos: { x: number; y: number }): void {
    // 1. Déclencher le Boss en entrant dans une Citadelle / Forteresse / Donjon
    if (!this.activeBoss) {
      for (const s of this.world.getStructures()) {
        if (s.status !== 'undiscovered') continue;
        if (Math.hypot(playerPos.x - s.x, playerPos.y - s.y) <= s.triggerRadius) {
          s.status = 'active';
          const boss = this.spawner.spawnStructureBoss(s, playerPos);
          this.enemies.push(boss);
          this.activeBoss = boss;
          this.camera.triggerShake(9, 0.25);
          this.effects.spawnRing(s.x, s.y, 18, 170, '#ef4444', 0.5, 'rgba(239, 68, 68, 0.2)');
          this.audio.playPlayerHit(this.settings);
          this.ui.showToast(
            `${s.name.toUpperCase()} — BOSS !`,
            `${s.bossName} s'éveille ! Battez-le pour ouvrir le Marchand`,
            '#f87171',
            3.6
          );
          break;
        }
      }
    }

    // 2. Afficher le prompt d'ouverture du Marchand près d'un portail nettoyé
    const merchant = this.world.findNearbyClearedMerchant(playerPos.x, playerPos.y, 96);
    this.nearbyMerchant = merchant;
    this.ui.setShopPromptVisible(Boolean(merchant), merchant?.name);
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
    this.effects.spawnRing(this.player.x, this.player.y, 16, 260, '#38bdf8', 0.45, 'rgba(56, 189, 248, 0.14)');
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

    const died = enemy.applyDamage(damage, knockX, knockY);
    this.effects.spawnDamageNumber(enemy.x, enemy.y, damage, color, big);
    this.audio.playEnemyHit(this.settings);

    if (died) {
      this.kills += 1;
      this.effects.spawnBurst(
        enemy.x,
        enemy.y - 6,
        enemy.isBoss ? '#f97316' : enemy.isElite ? '#facc15' : '#e63946',
        enemy.isBoss ? 20 : 8,
        40,
        160,
        enemy.isBoss ? 5 : 4,
        0.38
      );

      if (enemy.contagion && enemy.contagion.remaining > 0) {
        this.skills.handleContagionSpread(enemy, skillCtx);
      }

      if (enemy.isBoss) {
        this.handleBossDefeated(enemy);
      } else {
        this.spawnLootForEnemy(enemy);
      }
    }
  }

  private handleBossDefeated(boss: Enemy): void {
    this.bossesDefeated += 1;
    this.activeBoss = null;
    this.camera.triggerShake(10, 0.28);
    this.audio.playLevelUp(this.settings);

    // Grosse pluie de récompenses : 3 à 5 Orbes de Chaos + grosse XP + 1 Relique
    const chaosCount = 3 + Math.min(3, Math.floor(this.bossesDefeated / 2));
    for (let i = 0; i < chaosCount; i++) {
      const a = (i / chaosCount) * Math.PI * 2;
      this.pickups.push(
        new Pickup(boss.x + Math.cos(a) * 34, boss.y + Math.sin(a) * 34, 'chaos_orb', 1)
      );
    }
    this.pickups.push(new Pickup(boss.x, boss.y, 'xp_large', boss.xpValue));

    const relicTypes: readonly RelicType[] = ['move_speed', 'attack_speed', 'attack_damage'];
    const chosenRelic = relicTypes[Math.floor(Math.random() * relicTypes.length)] ?? 'attack_damage';
    this.pickups.push(new Pickup(boss.x + 22, boss.y - 18, chosenRelic));

    // Débloquer le Marchand de cette Citadelle / Forteresse / Donjon
    if (boss.structureId) {
      const struct = this.world.getStructures().find((s) => s.id === boss.structureId);
      if (struct) {
        struct.status = 'cleared';
        this.effects.spawnRing(struct.x, struct.y, 16, 150, '#38bdf8', 0.55, 'rgba(56, 189, 248, 0.2)');
        this.ui.showToast(
          `${struct.name.toUpperCase()} LIBÉRÉE !`,
          `+${chaosCount} Orbes de Chaos ! Approchez du portail et appuyez sur E pour le Marchand`,
          '#38bdf8',
          4.2
        );
      }
    }
  }

  private spawnLootForEnemy(enemy: Enemy): void {
    // 1. Gemme d'XP systématique
    const xpKind: PickupKind =
      enemy.isElite ? 'xp_large' : enemy.archetype === 'golem' ? 'xp_medium' : 'xp_small';
    this.pickups.push(new Pickup(enemy.x, enemy.y, xpKind, enemy.xpValue));

    // 2. Orbe de Chaos (monnaie rare du Shop)
    const chaosChance = enemy.isElite ? 0.65 : enemy.archetype === 'golem' ? 0.025 : 0.008;
    if (Math.random() < chaosChance) {
      this.pickups.push(
        new Pickup(
          enemy.x + (Math.random() * 20 - 10),
          enemy.y + (Math.random() * 20 - 10),
          'chaos_orb',
          1
        )
      );
      return;
    }

    // 3. Reliques de stats (taux de drop nettement réduit pour rester rare et excitant)
    const relicChance = enemy.isElite ? 0.25 : enemy.archetype === 'golem' ? 0.022 : 0.009;
    if (Math.random() < relicChance) {
      const types: readonly RelicType[] = ['move_speed', 'attack_speed', 'attack_damage'];
      const chosen = types[Math.floor(Math.random() * types.length)] ?? 'attack_damage';
      this.pickups.push(
        new Pickup(
          enemy.x + (Math.random() * 22 - 11),
          enemy.y + (Math.random() * 22 - 11),
          chosen
        )
      );
      return;
    }

    // 4. Aimant à XP (drop rare aspirant toute l'XP de la zone)
    const magnetChance = enemy.isElite ? 0.14 : 0.008;
    if (Math.random() < magnetChance) {
      this.pickups.push(new Pickup(enemy.x - 10, enemy.y + 8, 'xp_magnet'));
      return;
    }

    // 5. Orbe de soin rare (+25 PV)
    if (Math.random() < 0.02) {
      this.pickups.push(new Pickup(enemy.x + 10, enemy.y - 6, 'health', 25));
    }
  }

  private openNextLevelUp(): void {
    this.queuedLevelUps = Math.max(0, this.queuedLevelUps - 1);
    this.pendingLevelUpChoices = this.skills.generateLevelUpChoices(this.sprites);
    this.state = 'levelup';
    this.input.reset();
    this.audio.playLevelUp(this.settings);
    this.ui.showLevelUp(this.player.level, this.pendingLevelUpChoices);
  }

  private chooseUpgrade(index: number): void {
    const choice = this.pendingLevelUpChoices[index];
    if (!choice) return;

    if (choice.kind === 'skill' && choice.skillId) {
      this.skills.unlockOrUpgrade(choice.skillId);
      this.effects.spawnRing(this.player.x, this.player.y, 14, 90, '#f6d38b', 0.35);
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

  private render(): void {
    const { width, height } = this.canvas;
    this.ctx.imageSmoothingEnabled = false;

    this.ctx.fillStyle = '#0d151e';
    this.ctx.fillRect(0, 0, width, height);

    this.ctx.save();
    this.camera.applyTransform(this.ctx);

    this.world.renderTerrain(this.ctx, this.camera);
    this.effects.renderGroundEffects(this.ctx);

    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p || !p.alive) continue;
      if (!this.camera.isVisible(p.x, p.y, 100)) continue;
      p.render(this.ctx, this.sprites);
    }

    // Tri en Y (Y-sorting 3/4) : grandes tours, murailles, arbres, boss, ennemis, Corgi
    this.renderables.length = 0;
    this.world.collectVisibleProps(this.camera, this.renderables);

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;
      if (!this.camera.isVisible(enemy.x, enemy.y, 100)) continue;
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

    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      if (!proj || !proj.alive) continue;
      if (!this.camera.isVisible(proj.x, proj.y, 50)) continue;
      proj.render(this.ctx);
    }

    this.effects.renderTopEffects(this.ctx, this.settings.showDamageNumbers);
    this.ctx.restore();

    const nearestStructure = this.world.findNearestUndiscoveredStructure(this.player.x, this.player.y);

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
