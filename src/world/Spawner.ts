import type { EnemyArchetype, Vec2 } from '../engine/types';
import { Enemy } from '../entities/Enemy';
import type { AtlasMap, AtlasStructure } from './AtlasMap';

export interface AtlasSpawnerModifiers {
  densityMultiplier: number;
  eliteFrequencyMultiplier: number;
}

export class Spawner {
  private spawnTimer = 0;
  private eliteTimer = 24;
  private elapsed = 0;

  private readonly maxEnemies = 240;

  public reset(): void {
    this.spawnTimer = 0.2;
    this.eliteTimer = 24;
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
    // Montée en puissance franche : x2.67 à 1 min, x5.38 à 2 min, x9.13 à 3 min, x19.75 à 5 min
    const timeScale = 1 + minutes * 1.15 + minutes * minutes * 0.52;
    const distanceBonus = playerPos ? Math.min(2.2, (Math.hypot(playerPos.x, playerPos.y) / 2600) * 0.55) : 0;
    return timeScale + distanceBonus;
  }

  public spawnStructureBoss(structure: AtlasStructure, playerPos: Vec2, spawnPos?: Vec2): Enemy {
    const baseDiff = this.getDifficultyMultiplier(playerPos);
    const tierScale = 1 + (structure.tier - 1) * 0.45;
    const sx = spawnPos ? spawnPos.x : structure.x;
    const sy = spawnPos ? spawnPos.y : structure.y;
    return new Enemy(sx, sy, 'boss', baseDiff * tierScale, {
      name: structure.bossName,
      structureId: structure.id,
      bossVariant: structure.bossVariant,
      useSpawnIntro: true,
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
      if (enemies.length >= this.maxEnemies + 40) break;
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
          ? roll < 0.45
            ? 'bat'
            : roll < 0.78
              ? 'slime'
              : 'cultist'
          : roll < 0.35
            ? 'slime'
            : roll < 0.72
              ? 'cultist'
              : 'golem';

      enemies.push(
        new Enemy(pos.x, pos.y, archetype, diffMult * (kind === 'breach' ? 1.0 : 1.12), {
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

    // Packs d'Élites de plus en plus pressants (1 -> 2 -> 3 -> 4 Élites)
    if (this.eliteTimer <= 0) {
      const baseEliteInterval = Math.max(15, 30 - minutes * 3.8);
      this.eliteTimer = baseEliteInterval / Math.max(1, mods.eliteFrequencyMultiplier);
      const eliteCount = minutes >= 5.5 ? 4 : minutes >= 3.2 ? 3 : minutes >= 1.5 ? 2 : 1;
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

    const interval = Math.max(0.2, (0.95 - minutes * 0.18) / Math.max(1, mods.densityMultiplier));
    this.spawnTimer = interval;

    const packSize = Math.min(12, Math.round((3 + Math.floor(minutes * 1.6)) * mods.densityMultiplier));
    const archetype = this.pickArchetype(this.elapsed);
    const anchor = world.getSpawnPositionAround(playerPos, 450, 620);

    for (let i = 0; i < packSize; i++) {
      if (enemies.length >= this.maxEnemies) break;
      const jitterX = i === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const jitterY = i === 0 ? 0 : (Math.random() * 2 - 1) * 65;
      const pos = world.resolveObstacles({ x: anchor.x + jitterX, y: anchor.y + jitterY }, 18);
      enemies.push(new Enemy(pos.x, pos.y, archetype, diffMult));
    }
  }

  private pickArchetype(elapsed: number): EnemyArchetype {
    const roll = Math.random();
    if (elapsed < 15) {
      return 'slime';
    }
    if (elapsed < 38) {
      return roll < 0.55 ? 'slime' : 'bat';
    }
    if (elapsed < 70) {
      if (roll < 0.36) return 'slime';
      if (roll < 0.66) return 'bat';
      return 'cultist';
    }
    if (elapsed < 130) {
      if (roll < 0.25) return 'slime';
      if (roll < 0.5) return 'bat';
      if (roll < 0.76) return 'cultist';
      return 'golem';
    }
    // Late game : majorité de cultistes à distance et golems robustes
    if (roll < 0.16) return 'slime';
    if (roll < 0.38) return 'bat';
    if (roll < 0.68) return 'cultist';
    return 'golem';
  }
}
