import type { EnemyArchetype, Vec2 } from '../engine/types';
import { Enemy } from '../entities/Enemy';
import type { AtlasMap, AtlasStructure } from './AtlasMap';

export interface AtlasSpawnerModifiers {
  densityMultiplier: number;
  eliteFrequencyMultiplier: number;
}

export class Spawner {
  private spawnTimer = 0;
  private eliteTimer = 28;
  private elapsed = 0;

  private readonly maxEnemies = 210;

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
    const timeScale = 1 + minutes * 0.85 + minutes * minutes * 0.28;
    const distanceBonus = playerPos ? Math.min(1.5, (Math.hypot(playerPos.x, playerPos.y) / 3000) * 0.35) : 0;
    return timeScale + distanceBonus;
  }

  public spawnStructureBoss(structure: AtlasStructure, playerPos: Vec2): Enemy {
    const baseDiff = this.getDifficultyMultiplier(playerPos);
    const tierScale = 1 + (structure.tier - 1) * 0.38;
    return new Enemy(structure.x, structure.y, 'boss', baseDiff * tierScale, {
      name: structure.bossName,
      structureId: structure.id,
      bossVariant: structure.bossVariant,
    });
  }

  public spawnEncounterWave(
    world: AtlasMap,
    center: Vec2,
    radius: number,
    count: number,
    kind: 'breach' | 'ritual',
    enemies: Enemy[]
  ): void {
    const diffMult = this.getDifficultyMultiplier(center);
    for (let i = 0; i < count; i++) {
      if (enemies.length >= this.maxEnemies + 35) break;
      const angle = Math.random() * Math.PI * 2;
      const dist = kind === 'breach' ? Math.max(120, radius * (0.72 + Math.random() * 0.28)) : radius * 0.82;
      const pos = world.resolveObstacles(
        {
          x: center.x + Math.cos(angle) * dist,
          y: center.y + Math.sin(angle) * dist,
        },
        16
      );
      const roll = Math.random();
      const archetype: EnemyArchetype =
        kind === 'breach'
          ? roll < 0.5
            ? 'bat'
            : roll < 0.82
              ? 'slime'
              : 'cultist'
          : roll < 0.45
            ? 'slime'
            : roll < 0.78
              ? 'cultist'
              : 'golem';

      enemies.push(
        new Enemy(pos.x, pos.y, archetype, diffMult * (kind === 'breach' ? 0.92 : 1.05), {
          isBreachEnemy: kind === 'breach',
          isRitualEnemy: kind === 'ritual',
        })
      );
    }
  }

  public update(
    dt: number,
    world: AtlasMap,
    playerPos: Vec2,
    enemies: Enemy[],
    mods: AtlasSpawnerModifiers,
    onEliteSpawn?: (count: number) => void
  ): void {
    this.elapsed += dt;
    this.spawnTimer -= dt;
    this.eliteTimer -= dt;

    const diffMult = this.getDifficultyMultiplier(playerPos);
    const minutes = this.elapsed / 60;

    if (this.eliteTimer <= 0) {
      const baseEliteInterval = Math.max(18, 34 - minutes * 3.5);
      this.eliteTimer = baseEliteInterval / Math.max(1, mods.eliteFrequencyMultiplier);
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

    const interval = Math.max(0.24, (1.05 - minutes * 0.15) / Math.max(1, mods.densityMultiplier));
    this.spawnTimer = interval;

    const packSize = Math.min(10, Math.round((2 + Math.floor(minutes * 1.25)) * mods.densityMultiplier));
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
    if (elapsed < 18) {
      return 'slime';
    }
    if (elapsed < 42) {
      return roll < 0.58 ? 'slime' : 'bat';
    }
    if (elapsed < 75) {
      if (roll < 0.42) return 'slime';
      if (roll < 0.72) return 'bat';
      return 'cultist';
    }
    if (roll < 0.34) return 'slime';
    if (roll < 0.6) return 'bat';
    if (roll < 0.8) return 'cultist';
    return 'golem';
  }
}
