import type { EnemyArchetype, Vec2 } from '../engine/types';
import { Enemy } from '../entities/Enemy';
import type { AtlasMap } from './AtlasMap';

export class Spawner {
  private spawnTimer = 0;
  private eliteTimer = 45; // Premier Élite à 45s, puis toutes les 60s
  private elapsed = 0;

  private readonly maxEnemies = 190;

  public reset(): void {
    this.spawnTimer = 0.2;
    this.eliteTimer = 45;
    this.elapsed = 0;
  }

  public getElapsedSeconds(): number {
    return this.elapsed;
  }

  public getWaveNumber(): number {
    return Math.floor(this.elapsed / 30) + 1;
  }

  public getDifficultyMultiplier(): number {
    const minutes = this.elapsed / 60;
    return 1 + minutes * 0.45 + minutes * minutes * 0.08;
  }

  public update(
    dt: number,
    world: AtlasMap,
    playerPos: Vec2,
    enemies: Enemy[],
    onEliteSpawn?: (elite: Enemy) => void
  ): void {
    this.elapsed += dt;
    this.spawnTimer -= dt;
    this.eliteTimer -= dt;

    const diffMult = this.getDifficultyMultiplier();

    // Apparition périodique d'un Élite doré (garantit un drop de Relique + gros XP)
    if (this.eliteTimer <= 0) {
      this.eliteTimer = 60;
      const pos = world.getSpawnPositionAround(playerPos, 460, 560);
      const elite = new Enemy(pos.x, pos.y, 'elite', diffMult);
      enemies.push(elite);
      onEliteSpawn?.(elite);
    }

    if (this.spawnTimer > 0 || enemies.length >= this.maxEnemies) return;

    // Intervalle raccourci et taille des packs qui croît avec le temps
    const minutes = this.elapsed / 60;
    const interval = Math.max(0.32, 1.15 - minutes * 0.18);
    this.spawnTimer = interval;

    const packSize = Math.min(7, 1 + Math.floor(minutes * 1.15));
    const archetype = this.pickArchetype(this.elapsed);
    const anchor = world.getSpawnPositionAround(playerPos, 460, 620);

    for (let i = 0; i < packSize; i++) {
      if (enemies.length >= this.maxEnemies) break;
      const jitterX = i === 0 ? 0 : (Math.random() * 2 - 1) * 58;
      const jitterY = i === 0 ? 0 : (Math.random() * 2 - 1) * 58;
      const pos = world.resolveObstacles({ x: anchor.x + jitterX, y: anchor.y + jitterY }, 18);
      enemies.push(new Enemy(pos.x, pos.y, archetype, diffMult));
    }
  }

  private pickArchetype(elapsed: number): EnemyArchetype {
    const roll = Math.random();
    if (elapsed < 25) {
      return 'slime';
    }
    if (elapsed < 60) {
      return roll < 0.65 ? 'slime' : 'bat';
    }
    if (roll < 0.45) return 'slime';
    if (roll < 0.78) return 'bat';
    return 'golem';
  }
}
