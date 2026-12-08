import { Camera } from './Camera';
import { Input } from './Input';
import type { GameState } from './types';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { GameUI } from '../ui/GameUI';
import { Arena } from '../world/Arena';
import { Spawner } from '../world/Spawner';

export class Game {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input: Input;
  private readonly camera: Camera;
  private readonly arena: Arena;
  private readonly spawner: Spawner;
  private readonly player: Player;
  private readonly ui: GameUI;

  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private state: GameState = 'playing';
  private kills = 0;
  private lastTimestamp = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Impossible d\'initialiser le contexte Canvas 2D');
    }
    this.ctx = context;

    this.arena = new Arena(1400, 1000);
    const center = this.arena.getCenter();

    this.player = new Player(center.x, center.y);
    this.camera = new Camera();
    this.input = new Input(this.canvas);
    this.spawner = new Spawner();
    this.ui = new GameUI(() => this.restart());

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.camera.centerOn({ x: this.player.x, y: this.player.y });
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  public restart(): void {
    const center = this.arena.getCenter();
    this.player.reset(center.x, center.y);
    this.enemies = [];
    this.projectiles = [];
    this.spawner.reset();
    this.input.reset();
    this.kills = 0;
    this.state = 'playing';
    this.camera.centerOn(center);
    this.ui.hideGameOver();
  }

  private readonly loop = (timestamp: number): void => {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    // Plafonne dt pour éviter les sauts physiques si l'onglet était inactif
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (this.state === 'playing') {
      this.update(dt);
    }
    this.render();
    this.input.endFrame();

    requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    const moveVec = this.input.getMoveVector();
    const mouseWorld = this.camera.screenToWorld(this.input.getMouseScreenPosition());

    this.player.update(
      dt,
      moveVec,
      mouseWorld,
      this.input.isFiring(),
      this.arena,
      this.projectiles
    );

    // La caméra reste centrée sur le joueur
    this.camera.centerOn({ x: this.player.x, y: this.player.y });

    // Apparition des ennemis sur les bords de l'arène
    this.spawner.update(dt, this.arena, this.enemies);

    // Mise à jour des projectiles
    for (const projectile of this.projectiles) {
      projectile.update(dt, this.arena);
    }

    // Mise à jour des ennemis
    const playerPos = { x: this.player.x, y: this.player.y };
    for (const enemy of this.enemies) {
      enemy.update(dt, playerPos);
    }

    // Collisions projectiles <-> ennemis
    for (const projectile of this.projectiles) {
      if (!projectile.alive) continue;

      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;

        const dist = Math.hypot(projectile.x - enemy.x, projectile.y - enemy.y);
        if (dist <= projectile.radius + enemy.collisionRadius) {
          projectile.alive = false;
          enemy.alive = false;
          this.kills += 1;
          break;
        }
      }
    }

    // Collisions ennemis <-> joueur
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      const dist = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
      if (dist <= this.player.radius + enemy.collisionRadius) {
        const damaged = this.player.takeDamage(1);
        if (damaged) {
          enemy.alive = false;
        }
        if (this.player.isDead()) {
          this.state = 'gameover';
          this.ui.showGameOver(this.kills);
          break;
        }
      }
    }

    // Nettoyage des entités détruites
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.enemies = this.enemies.filter((e) => e.alive);
  }

  private render(): void {
    const { width, height } = this.canvas;

    // Effacement de l'écran (zone hors arène)
    this.ctx.fillStyle = '#0d1117';
    this.ctx.fillRect(0, 0, width, height);

    // Rendu de l'espace monde à travers la caméra centrée
    this.ctx.save();
    this.camera.applyTransform(this.ctx);

    this.arena.render(this.ctx);

    for (const projectile of this.projectiles) {
      projectile.render(this.ctx);
    }

    for (const enemy of this.enemies) {
      enemy.render(this.ctx);
    }

    this.player.render(this.ctx);
    this.ctx.restore();

    // Rendu de l'interface (espace écran)
    this.ui.renderHud(this.ctx, this.player.hp, this.player.maxHp, this.kills);
  }

  private readonly handleResize = (): void => {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.camera.resize(this.canvas.width, this.canvas.height);
  };
}
