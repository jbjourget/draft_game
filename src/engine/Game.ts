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
import { AtlasMap } from '../world/AtlasMap';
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
  private pendingLevelUpChoices: UpgradeChoice[] = [];
  private queuedLevelUps = 0;

  private state: GameState = 'playing';
  private kills = 0;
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
      onSelectLevelUpSlot: (index) => {
        if (this.state === 'levelup') {
          this.chooseUpgrade(index);
        }
      },
      onUserInteraction: () => this.audio.unlock(),
    });

    this.ui = new GameUI(this.sprites, this.settings, {
      onRestart: () => this.restart(),
      onResume: () => this.resume(),
      onTogglePause: () => this.togglePause(),
      onChooseUpgrade: (index) => this.chooseUpgrade(index),
      onSettingsChanged: (next) => this.updateSettings(next),
    });

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.camera.centerOn({ x: this.player.x, y: this.player.y }, this.world.width, this.world.height);
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  public restart(): void {
    const center = this.world.getCenter();
    this.player.reset(center.x, center.y);
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.pendingLevelUpChoices = [];
    this.queuedLevelUps = 0;
    this.spawner.reset();
    this.skills.reset();
    this.effects.reset();
    this.input.reset();
    this.kills = 0;
    this.state = 'playing';
    this.camera.centerOn(center, this.world.width, this.world.height);
    this.ui.hideAllModals();
  }

  private togglePause(): void {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.input.reset();
      this.ui.showPause(
        this.player,
        this.skills.getUnlockedSkills(),
        this.spawner.getElapsedSeconds(),
        this.kills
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
    // 1. Déplacement du Corgi + caméra
    const moveVec = this.input.getMoveVector();
    this.player.update(dt, moveVec, this.world);
    this.camera.centerOn({ x: this.player.x, y: this.player.y }, this.world.width, this.world.height);
    this.camera.update(dt, this.settings.screenShake);

    // 2. Spawner progressif (packs + Élites dorées périodiques)
    this.spawner.update(
      dt,
      this.world,
      { x: this.player.x, y: this.player.y },
      this.enemies,
      () => {
        this.ui.showToast(
          'CHAMPION ÉLITE EN APPROCHE !',
          'Éliminez-le pour une Relique garantie',
          '#facc15',
          3.0
        );
      }
    );

    // 3. Indexation spatiale O(n) pour collisions, ciblage et séparation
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

    // 4. Exécution automatique des sorts PoE
    this.skills.update(dt, skillCtx);

    // 5. Mise à jour des Fireballs et collisions AoE
    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      if (!proj || !proj.alive) continue;

      proj.update(dt, this.world, (tx, ty) => {
        this.effects.spawnBurst(tx, ty, '#f76707', 1, 10, 35, 3, 0.16);
      });
      if (!proj.alive) continue;

      const hitEnemy = this.enemyHash.findNearest(proj.x, proj.y, proj.radius + 24, (e) => {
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

    // 6. Mise à jour des ennemis (mouvement, DoT Contagion, dégâts au contact)
    const playerPos = { x: this.player.x, y: this.player.y };
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;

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
              this.kills
            );
            return;
          }
        }
      }
    }

    // 7. Mise à jour et ramassage des gemmes XP, reliques et soins
    for (let i = 0; i < this.pickups.length; i++) {
      const pickup = this.pickups[i];
      if (!pickup || !pickup.alive) continue;

      const collected = pickup.update(dt, playerPos, this.player.pickupRadius);
      if (!collected) continue;

      const relicType = pickup.getRelicType();
      if (relicType) {
        const info = this.player.applyRelic(relicType);
        this.audio.playLoot(this.settings);
        this.effects.spawnTextPop(this.player.x, this.player.y, info.detail, '#fde047');
        this.ui.showToast(`RELIQUE : ${info.title.toUpperCase()}`, info.detail, '#fde047', 2.8);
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
        this.audio.playXp(this.settings);
        if (this.player.addXp(pickup.value)) {
          this.queuedLevelUps += 1;
        }
      }
    }

    // 8. Effets & UI
    this.effects.update(dt);
    this.ui.update(dt);

    // Nettoyage des entités mortes
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemies = this.enemies.filter((e) => e.alive);
    this.pickups = this.pickups.filter((p) => p.alive);

    // Limiter les gemmes XP au sol si très longue partie (fusion douce)
    if (this.pickups.length > 260) {
      const excess = this.pickups.shift();
      if (excess && !excess.isRelic() && excess.kind !== 'health') {
        this.player.addXp(excess.value);
      }
    }

    // Déclencher l'écran Level-Up si un niveau a été gagné
    if (this.queuedLevelUps > 0 && this.state === 'playing') {
      this.openNextLevelUp();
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
      this.effects.spawnBurst(enemy.x, enemy.y - 6, enemy.isElite ? '#facc15' : '#e63946', 8, 40, 140, 4, 0.32);

      // Propagation de Contagion si le monstre est tué pendant la malédiction !
      if (enemy.contagion && enemy.contagion.remaining > 0) {
        this.skills.handleContagionSpread(enemy, skillCtx);
      }

      this.spawnLootForEnemy(enemy);
    }
  }

  private spawnLootForEnemy(enemy: Enemy): void {
    // 1. Gemme d'XP systématique
    const xpKind: PickupKind =
      enemy.isElite ? 'xp_large' : enemy.archetype === 'golem' ? 'xp_medium' : 'xp_small';
    this.pickups.push(new Pickup(enemy.x, enemy.y, xpKind, enemy.xpValue));

    // 2. Drop rare d'une Relique PoE (100% sur Élite, ~4.5% sur monstres normaux/golems)
    const relicChance = enemy.isElite ? 1.0 : enemy.archetype === 'golem' ? 0.085 : 0.038;
    if (Math.random() < relicChance) {
      const types: readonly RelicType[] = ['move_speed', 'attack_speed', 'attack_damage'];
      const chosen = types[Math.floor(Math.random() * types.length)] ?? 'attack_damage';
      this.pickups.push(
        new Pickup(
          enemy.x + (Math.random() * 24 - 12),
          enemy.y + (Math.random() * 24 - 12),
          chosen
        )
      );
      return;
    }

    // 3. Drop rare d'un orbe de soin (+25 PV)
    if (Math.random() < 0.025) {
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

    // 1. Sol multi-biomes Atlas pré-rendu en chunks offscreen
    this.world.renderTerrain(this.ctx, this.camera);

    // 2. Effets au sol (cercles Rain of Arrows, ondes Contagion, explosions Fireball)
    this.effects.renderGroundEffects(this.ctx);

    // 3. Pickups au sol (XP, Reliques avec faisceau PoE, Soins)
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p || !p.alive) continue;
      if (!this.camera.isVisible(p.x, p.y, 90)) continue;
      p.render(this.ctx, this.sprites);
    }

    // 4. Tri en Y (Y-sorting 3/4 façon Pokémon Survivor) : arbres, tours, ennemis, Corgi
    this.renderables.length = 0;
    this.world.collectVisibleProps(this.camera, this.renderables);

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (!enemy || !enemy.alive) continue;
      if (!this.camera.isVisible(enemy.x, enemy.y, 80)) continue;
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

    // 5. Projectiles & effets aériens (Arc, flèches, particules, dégâts flottants)
    for (let i = 0; i < this.projectiles.length; i++) {
      const proj = this.projectiles[i];
      if (!proj || !proj.alive) continue;
      if (!this.camera.isVisible(proj.x, proj.y, 50)) continue;
      proj.render(this.ctx);
    }

    this.effects.renderTopEffects(this.ctx, this.settings.showDamageNumbers);
    this.ctx.restore();

    // 6. HUD écran (PV, XP, timer, biome, minimap, hotbar 5 sorts, toasts)
    this.ui.renderHud(this.ctx, {
      player: this.player,
      kills: this.kills,
      elapsedSeconds: this.spawner.getElapsedSeconds(),
      wave: this.spawner.getWaveNumber(),
      biomeLabel: this.world.getBiomeLabelAt(this.player.x, this.player.y),
      skillSlots: this.skills.getHudSlots(),
      world: this.world,
      enemies: this.enemies,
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
