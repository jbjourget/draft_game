import { Enemy } from '../entities/Enemy';
import type { Arena } from './Arena';

export class Spawner {
  private timer = 0;
  private elapsed = 0;
  private readonly initialInterval = 1.0;
  private readonly minInterval = 0.35;

  public reset(): void {
    this.timer = 0;
    this.elapsed = 0;
  }

  public update(dt: number, arena: Arena, enemies: Enemy[]): void {
    this.elapsed += dt;
    this.timer += dt;

    const currentInterval = Math.max(this.minInterval, this.initialInterval - this.elapsed * 0.01);

    while (this.timer >= currentInterval) {
      this.timer -= currentInterval;
      const spawnPos = arena.getRandomEdgePosition(18);
      enemies.push(new Enemy(spawnPos.x, spawnPos.y));
    }
  }
}
