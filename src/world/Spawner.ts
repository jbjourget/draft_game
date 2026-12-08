import type { EnemyArchetype, Vec2 } from '../engine/types';
import { Enemy } from '../entities/Enemy';
import type { AtlasMap, AtlasStructure } from './AtlasMap';

export class Spawner {
  private spawnTimer = 0;
  private eliteTimer = 28; // Premier Élite rapide à 28s, puis de plus en plus fréquent !
  private elapsed = 0;

  private readonly maxEnemies = 200;

  public reset(): void {
    this.spawnTimer = 0.2;
    this.eliteTimer = 28;
    this.elapsed = 0;
  }

  public getElapsedSeconds(): number {
    return this.elapsed;
  }

  public getWaveNumber(): number {
    return Math.floor(this.elapsed / 30) + 1;
  }

  public getDifficultyMultiplier(playerPos?: Vec2): number {
    const minutes = this.elapsed / 60;
    // Scaling nettement plus soutenu : PV x2.2 à 1 min, x4.0 à 2 min, x6.4 à 3 min + bonus distance Atlas
    const timeScale = 1 + minutes * 0.9 + minutes * minutes * 0.32;
    const distanceBonus = playerPos ? Math.min(1.5, (Math.hypot(playerPos.x, playerPos.y) / 3000) * 0.35) : 0;
    return timeScale + distanceBonus;
  }

  public spawnStructureBoss(structure: AtlasStructure, playerPos: Vec2): Enemy {
    const baseDiff = this.getDifficultyMultiplier(playerPos);
    const tierScale = 1 + (structure.tier - 1) * 0.42;
    return new Enemy(structure.x, structure.y, 'boss', baseDiff * tierScale, {
      name: structure.bossName,
      structureId: structure.id,
    });
  }

  public update(
    dt: number,
    world: AtlasMap,
    playerPos: Vec2,
    enemies: Enemy[],
    onEliteSpawn?: (count: number) => void
  ): void {
    this.elapsed += dt;
    this.spawnTimer -= dt;
    this.eliteTimer -= dt;

    const diffMult = this.getDifficultyMultiplier(playerPos);
    const minutes = this.elapsed / 60;

    // Plus d'Élites : intervalles raccourcis (34s -> 18s) et packs de 2 à 3 Élites passé 2 minutes !
    if (this.eliteTimer <= 0) {
      this.eliteTimer = Math.max(18, 34 - minutes * 3.5);
      const eliteCount = minutes >= 4 ? 3 : minutes >= 1.75 ? 2 : 1;
      const anchor = world.getSpawnPositionAround(playerPos, 460, 560);

      for (let i = 0; i < eliteCount; i++) {
        const ox = i === 0 ? 0 : (Math.random() * 2 - 1) * 75;
        const oy = i === 0 ? 0 : (Math.random() * 2 - 1) * 75;
        const pos = world.resolveObstacles({ x: anchor.x + ox, y: anchor.y + oy }, 24);
        enemies.push(new Enemy(pos.x, pos.y, 'elite', diffMult));
      }
      onEliteSpawn?.(eliteCount);
    }

    if (this.spawnTimer > 0 || enemies.length >= this.maxEnemies) return;

    const interval = Math.max(0.28, 1.05 - minutes * 0.16);
    this.spawnTimer = interval;

    const packSize = Math.min(8, 2 + Math.floor(minutes * 1.25));
    const archetype = this.pickArchetype(this.elapsed);
    const anchor = world.getSpawnPositionAround(playerPos, 450, 620);

    for (let i = 0; i < packSize; i++) {
      if (enemies.length >= this.maxEnemies) break;
      const jitterX = i === 0 ? 0 : (Math.random() * 2 - 1) * 62;
      const jitterY = i === 0 ? 0 : (Math.random() * 2 - 1) * 62;
      const pos = world.resolveObstacles({ x: anchor.x + jitterX, y: anchor.y + jitterY }, 18);
      enemies.push(new Enemy(pos.x, pos.y, archetype, diffMult));
    }
  }

  private pickArchetype(elapsed: number): EnemyArchetype {
    const roll = Math.random();
    if (elapsed < 20) {
      return 'slime';
    }
    if (elapsed < 50) {
      return roll < 0.6 ? 'slime' : 'bat';
    }
    if (roll < 0.4) return 'slime';
    if (roll < 0.72) return 'bat';
    return 'golem';
  }
}
