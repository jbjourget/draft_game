export interface SpatialItem {
  x: number;
  y: number;
  alive: boolean;
}

export class SpatialHash<T extends SpatialItem> {
  private readonly cellSize: number;
  private readonly cells = new Map<number, T[]>();
  private readonly queryResult: T[] = [];

  constructor(cellSize = 96) {
    this.cellSize = cellSize;
  }

  public clear(): void {
    this.cells.clear();
  }

  public insert(item: T): void {
    const cx = Math.floor(item.x / this.cellSize);
    const cy = Math.floor(item.y / this.cellSize);
    const key = this.hashCoords(cx, cy);
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    bucket.push(item);
  }

  public queryRadius(x: number, y: number, radius: number): T[] {
    const out: T[] = [];
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);
    const rSq = radius * radius;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.cells.get(this.hashCoords(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item || !item.alive) continue;
          const dx = item.x - x;
          const dy = item.y - y;
          if (dx * dx + dy * dy <= rSq) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  public queryRadiusInto(x: number, y: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);
    const rSq = radius * radius;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.cells.get(this.hashCoords(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item || !item.alive) continue;
          const dx = item.x - x;
          const dy = item.y - y;
          if (dx * dx + dy * dy <= rSq) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  public findNearest(
    x: number,
    y: number,
    maxRadius: number,
    predicate?: (item: T) => boolean
  ): T | null {
    const candidates = this.queryRadiusInto(x, y, maxRadius, this.queryResult);
    let best: T | null = null;
    let bestDistSq = maxRadius * maxRadius;

    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i];
      if (!item || !item.alive) continue;
      if (predicate && !predicate(item)) continue;
      const dx = item.x - x;
      const dy = item.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item;
      }
    }
    return best;
  }

  private hashCoords(cx: number, cy: number): number {
    // Coordonnées positives/négatives packées sans allocation de string ni collision 16-bit
    return (((cx + 32768) & 0xffff) << 16) | ((cy + 32768) & 0xffff);
  }
}
