import type { Camera } from '../engine/Camera';
import type { BiomeType, Renderable, Vec2 } from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';

export interface WorldProp {
  kind: 'treeGreen' | 'treeAutumn' | 'tallGrass' | 'rock' | 'desertRock' | 'tower' | 'waypoint';
  x: number;
  y: number;
  scale: number;
  colliderRadius: number; // 0 = purement décoratif (hautes herbes, balises)
  sortY: number;
}

const BIOME_LABELS: Record<BiomeType, string> = {
  forest: 'Forêt Moussue',
  desert: 'Dunes Pâles',
  corrupted: 'Bosquet Corrompu',
  highlands: 'Crêtes de l\'Atlas',
};

export class AtlasMap {
  public readonly width = 3200;
  public readonly height = 3200;
  public readonly props: WorldProp[] = [];
  public readonly solidProps: WorldProp[] = [];
  public readonly waypoints: Vec2[] = [];
  public readonly towers: Vec2[] = [];

  private readonly chunkSize = 800;
  private readonly chunksX = 4;
  private readonly chunksY = 4;
  private readonly chunks: HTMLCanvasElement[] = [];
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly borderMargin = 72;

  constructor(private readonly sprites: SpriteBank) {
    this.initLandmarks();
    this.bakeTerrainChunks();
    this.populateProps();
    this.minimapCanvas = this.bakeMinimapCanvas();
  }

  public getCenter(): Vec2 {
    return { x: this.width / 2, y: this.height / 2 };
  }

  public getBiomeAt(x: number, y: number): BiomeType {
    const nx = x / this.width;
    const ny = y / this.height;

    // Zone centrale de départ : Forêt Moussue accueillante façon Pokémon Survivor / Atlas vert
    const centerDist = Math.hypot(nx - 0.5, ny - 0.5);
    if (centerDist < 0.2) {
      return 'forest';
    }

    const n1 = this.fbm(x * 0.0012 + 3.1, y * 0.0012 + 1.7);
    const n2 = this.fbm(x * 0.0015 + 11.4, y * 0.0015 + 7.2);

    // Bosquet corrompu / automne au sud-est (inspiré de l'îlot rouge-orange de l'Atlas PoE 2)
    if (Math.hypot(nx - 0.68, ny - 0.68) < 0.23 + (n1 - 0.5) * 0.1) {
      return 'corrupted';
    }
    // Dunes pâles à l'est et au sud-ouest (comme sur la carte Atlas PoE 2)
    if (
      Math.hypot(nx - 0.22, ny - 0.74) < 0.24 + (n2 - 0.5) * 0.1 ||
      Math.hypot(nx - 0.8, ny - 0.34) < 0.22 + (n1 - 0.5) * 0.1
    ) {
      return 'desert';
    }
    // Crêtes rocheuses au nord-est / nord
    if (ny < 0.27 + (n1 - 0.5) * 0.14 && nx > 0.42) {
      return 'highlands';
    }

    return n2 > 0.66 ? 'highlands' : 'forest';
  }

  public getBiomeLabelAt(x: number, y: number): string {
    return BIOME_LABELS[this.getBiomeAt(x, y)];
  }

  public clampPosition(pos: Vec2, radius: number): Vec2 {
    const pad = this.borderMargin + radius;
    return {
      x: Math.max(pad, Math.min(this.width - pad, pos.x)),
      y: Math.max(pad, Math.min(this.height - pad, pos.y)),
    };
  }

  public resolveObstacles(pos: Vec2, radius: number): Vec2 {
    let { x, y } = this.clampPosition(pos, radius);

    for (let i = 0; i < this.solidProps.length; i++) {
      const prop = this.solidProps[i];
      if (!prop) continue;
      const dx = x - prop.x;
      const dy = y - prop.y;
      const minDist = radius + prop.colliderRadius;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        x += (dx / dist) * push;
        y += (dy / dist) * push;
      }
    }

    return this.clampPosition({ x, y }, radius);
  }

  public containsPoint(pos: Vec2, margin = 0): boolean {
    return (
      pos.x >= this.borderMargin - margin &&
      pos.x <= this.width - this.borderMargin + margin &&
      pos.y >= this.borderMargin - margin &&
      pos.y <= this.height - this.borderMargin + margin
    );
  }

  public getSpawnPositionAround(target: Vec2, minRadius: number, maxRadius: number): Vec2 {
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = minRadius + Math.random() * (maxRadius - minRadius);
      const candidate = {
        x: target.x + Math.cos(angle) * dist,
        y: target.y + Math.sin(angle) * dist,
      };
      if (this.containsPoint(candidate, -24)) {
        return this.resolveObstacles(candidate, 18);
      }
    }
    // Repli garanti à l'intérieur des limites
    const angle = Math.random() * Math.PI * 2;
    return this.clampPosition(
      {
        x: target.x + Math.cos(angle) * minRadius,
        y: target.y + Math.sin(angle) * minRadius,
      },
      24
    );
  }

  public renderTerrain(ctx: CanvasRenderingContext2D, camera: Camera): void {
    const left = camera.x - camera.viewportWidth / 2;
    const right = camera.x + camera.viewportWidth / 2;
    const top = camera.y - camera.viewportHeight / 2;
    const bottom = camera.y + camera.viewportHeight / 2;

    const minCx = Math.max(0, Math.floor(left / this.chunkSize));
    const maxCx = Math.min(this.chunksX - 1, Math.floor(right / this.chunkSize));
    const minCy = Math.max(0, Math.floor(top / this.chunkSize));
    const maxCy = Math.min(this.chunksY - 1, Math.floor(bottom / this.chunkSize));

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = this.chunks[cy * this.chunksX + cx];
        if (!chunk) continue;
        ctx.drawImage(
          chunk,
          cx * this.chunkSize,
          cy * this.chunkSize,
          this.chunkSize,
          this.chunkSize
        );
      }
    }

    // Lignes pointillées fines entre les balises / tours (clin d'œil à l'Atlas PoE 2)
    ctx.strokeStyle = 'rgba(232, 218, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    for (let i = 0; i < this.waypoints.length; i++) {
      const a = this.waypoints[i];
      const b = this.waypoints[(i + 1) % this.waypoints.length];
      if (!a || !b) continue;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  public collectVisibleProps(camera: Camera, out: Renderable[]): void {
    for (let i = 0; i < this.props.length; i++) {
      const prop = this.props[i];
      if (!prop) continue;
      if (!camera.isVisible(prop.x, prop.y, 140)) continue;

      const sprite = this.sprites.props[prop.kind];
      out.push({
        sortY: prop.sortY,
        draw: (ctx) => {
          // Ombre douce au pied des arbres/tours/rochers
          if (prop.kind !== 'tallGrass' && prop.kind !== 'waypoint') {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.beginPath();
            ctx.ellipse(
              Math.round(prop.x),
              Math.round(prop.y + 4),
              prop.colliderRadius > 0 ? prop.colliderRadius * 1.25 : 22,
              prop.colliderRadius > 0 ? prop.colliderRadius * 0.55 : 10,
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }

          drawSprite(
            ctx,
            sprite,
            prop.x,
            prop.y,
            prop.scale,
            false,
            0.5,
            prop.kind === 'waypoint' ? 0.55 : 0.9
          );
        },
      });
    }
  }

  public getMinimapCanvas(): HTMLCanvasElement {
    return this.minimapCanvas;
  }

  private initLandmarks(): void {
    // 5 Tours de l'Atlas réparties stratégiquement comme sur l'image PoE 2
    this.towers.push(
      { x: 960, y: 840 },
      { x: 2320, y: 780 },
      { x: 860, y: 2300 },
      { x: 2380, y: 2260 },
      { x: 1620, y: 620 }
    );

    // Balises / Waypoints lumineux reliés en réseau
    this.waypoints.push(
      { x: 1600, y: 1600 },
      { x: 1120, y: 1220 },
      { x: 2060, y: 1180 },
      { x: 2140, y: 1980 },
      { x: 1180, y: 2020 }
    );
  }

  private bakeTerrainChunks(): void {
    const texelSize = 4; // 1 pixel d'art = 4×4 px écran (très lisible façon Pokémon Survivor)
    const grid = this.chunkSize / texelSize; // 200×200 texels par chunk

    for (let cy = 0; cy < this.chunksY; cy++) {
      for (let cx = 0; cx < this.chunksX; cx++) {
        const canvas = document.createElement('canvas');
        canvas.width = grid;
        canvas.height = grid;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Impossible de générer les chunks de terrain');
        }
        ctx.imageSmoothingEnabled = false;

        const baseX = cx * this.chunkSize;
        const baseY = cy * this.chunkSize;

        for (let ty = 0; ty < grid; ty++) {
          const wy = baseY + ty * texelSize;
          for (let tx = 0; tx < grid; tx++) {
            const wx = baseX + tx * texelSize;
            ctx.fillStyle = this.sampleTerrainColor(wx, wy, tx + cx * grid, ty + cy * grid);
            ctx.fillRect(tx, ty, 1, 1);
          }
        }

        this.chunks.push(canvas);
      }
    }
  }

  private sampleTerrainColor(wx: number, wy: number, gx: number, gy: number): string {
    // Bordure naturelle de falaises / eau sombre sur le pourtour de l'Atlas
    const edgeDist = Math.min(wx, this.width - wx, wy, this.height - wy);
    const edgeNoise = this.fbm(wx * 0.008, wy * 0.008) * 32;
    if (edgeDist < this.borderMargin - 12 + edgeNoise) {
      if (edgeDist < this.borderMargin - 28 + edgeNoise) {
        return this.hash2D(gx, gy) > 0.78 ? '#1f3647' : '#172836'; // Eau profonde Atlas
      }
      return this.hash2D(gx, gy) > 0.52 ? '#3a3f4a' : '#2a2e38'; // Falaise côtière
    }

    // Déformation organique + léger dithering pixel art sur les frontières de biomes
    const warpX = (this.fbm(wx * 0.003 + 2.3, wy * 0.003 + 5.7) - 0.5) * 140 + (this.hash2D(gx, gy) - 0.5) * 28;
    const warpY = (this.fbm(wx * 0.003 + 9.1, wy * 0.003 + 1.4) - 0.5) * 140 + (this.hash2D(gy, gx) - 0.5) * 28;
    const biome = this.getBiomeAt(wx + warpX, wy + warpY);

    const h = this.hash2D(gx, gy);
    const patch = this.fbm(wx * 0.0052, wy * 0.0052);
    const roadWave = Math.abs(
      Math.sin(wx * 0.0022 + Math.cos(wy * 0.0019) * 1.4) +
      Math.cos(wy * 0.0024 - Math.sin(wx * 0.0018) * 1.2)
    );
    const isDirtPath = roadWave < 0.21 + (h - 0.5) * 0.05;

    if (biome === 'forest') {
      if (isDirtPath) {
        if (h > 0.86) return '#6b4d32';
        if (h < 0.16) return '#4f3723';
        return '#5e432b'; // Chemin de terre brun façon image_2
      }
      // Herbe verte pixel art avec rares fleurs et nuances organiques
      if (h > 0.9965) return '#f7e07c'; // Petite fleur jaune
      if (h > 0.994) return '#e8f4f8'; // Petite fleur blanche
      if (patch > 0.58) return h > 0.52 ? '#2f6a34' : '#37783b';
      if (patch < 0.38) return h > 0.52 ? '#26592d' : '#2c6332';
      return h > 0.68 ? '#3b7f3e' : '#316e36';
    }

    if (biome === 'desert') {
      if (isDirtPath) {
        return h > 0.55 ? '#9c8665' : '#8d7859';
      }
      if (h > 0.993) return '#e2d7b8'; // Rare galet clair
      if (h < 0.04) return '#9c8765'; // Petite ombre de dune
      if (patch > 0.56) return h > 0.5 ? '#c9b690' : '#c0ac86';
      return h > 0.5 ? '#b6a17a' : '#ac9670';
    }

    if (biome === 'corrupted') {
      if (isDirtPath) {
        return h > 0.6 ? '#5e2329' : '#4a1b20'; // Faille cramoisie
      }
      if (h > 0.994) return '#c93847'; // Braise / fleur corrompue
      if (patch > 0.55) return h > 0.5 ? '#3d242b' : '#472a32';
      return h > 0.5 ? '#2e1d24' : '#36212a';
    }

    // highlands (crêtes rocheuses sombres)
    if (isDirtPath) {
      return h > 0.5 ? '#545b69' : '#484f5c';
    }
    if (h > 0.994) return '#7c879b';
    if (patch > 0.54) return h > 0.5 ? '#3e4652' : '#464f5c';
    return h > 0.5 ? '#333a45' : '#39414d';
  }

  private populateProps(): void {
    const center = this.getCenter();

    // 1. Placer les balises (waypoints) — traversables
    for (const wp of this.waypoints) {
      this.props.push({
        kind: 'waypoint',
        x: wp.x,
        y: wp.y,
        scale: 3,
        colliderRadius: 0,
        sortY: wp.y - 40, // Toujours sous les personnages
      });
    }

    // 2. Placer les tours de l'Atlas — solides mais larges espaces autour
    for (const tower of this.towers) {
      const prop: WorldProp = {
        kind: 'tower',
        x: tower.x,
        y: tower.y,
        scale: 3,
        colliderRadius: 28,
        sortY: tower.y,
      };
      this.props.push(prop);
      this.solidProps.push(prop);
    }

    // 3. Semis déterministe d'arbres, rochers et hautes herbes par biome
    let seed = 133742;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const margin = this.borderMargin + 80;
    const attempts = 220;

    for (let i = 0; i < attempts; i++) {
      const x = margin + rand() * (this.width - margin * 2);
      const y = margin + rand() * (this.height - margin * 2);

      // Laisser la zone de spawn centrale bien dégagée
      if (Math.hypot(x - center.x, y - center.y) < 210) continue;

      // Éviter d'encombrer les tours et balises
      let tooClose = false;
      for (const wp of this.waypoints) {
        if (Math.hypot(x - wp.x, y - wp.y) < 120) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      for (const sp of this.solidProps) {
        if (Math.hypot(x - sp.x, y - sp.y) < 125) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const biome = this.getBiomeAt(x, y);
      const roll = rand();

      if (biome === 'forest') {
        if (roll < 0.56) {
          const prop: WorldProp = {
            kind: 'treeGreen',
            x,
            y,
            scale: 3,
            colliderRadius: 18,
            sortY: y,
          };
          this.props.push(prop);
          this.solidProps.push(prop);
        } else {
          this.props.push({
            kind: 'tallGrass',
            x,
            y,
            scale: 3,
            colliderRadius: 0,
            sortY: y - 4,
          });
        }
      } else if (biome === 'corrupted') {
        const isTree = roll < 0.68;
        const prop: WorldProp = {
          kind: isTree ? 'treeAutumn' : 'rock',
          x,
          y,
          scale: 3,
          colliderRadius: isTree ? 18 : 20,
          sortY: y,
        };
        this.props.push(prop);
        this.solidProps.push(prop);
      } else if (biome === 'desert') {
        if (roll < 0.52) {
          const prop: WorldProp = {
            kind: 'desertRock',
            x,
            y,
            scale: 3,
            colliderRadius: 19,
            sortY: y,
          };
          this.props.push(prop);
          this.solidProps.push(prop);
        }
      } else {
        // highlands
        if (roll < 0.65) {
          const prop: WorldProp = {
            kind: 'rock',
            x,
            y,
            scale: 3,
            colliderRadius: 21,
            sortY: y,
          };
          this.props.push(prop);
          this.solidProps.push(prop);
        }
      }
    }
  }

  private bakeMinimapCanvas(): HTMLCanvasElement {
    const size = 148;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.imageSmoothingEnabled = false;

    const chunkDraw = size / this.chunksX;
    for (let cy = 0; cy < this.chunksY; cy++) {
      for (let cx = 0; cx < this.chunksX; cx++) {
        const chunk = this.chunks[cy * this.chunksX + cx];
        if (!chunk) continue;
        ctx.drawImage(chunk, cx * chunkDraw, cy * chunkDraw, chunkDraw, chunkDraw);
      }
    }

    // Marquer les tours en doré et les waypoints en cyan sur la minimap
    for (const tower of this.towers) {
      const mx = (tower.x / this.width) * size;
      const my = (tower.y / this.height) * size;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(Math.round(mx - 2), Math.round(my - 2), 4, 4);
    }
    for (const wp of this.waypoints) {
      const mx = (wp.x / this.width) * size;
      const my = (wp.y / this.height) * size;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(Math.round(mx - 1.5), Math.round(my - 1.5), 3, 3);
    }

    return canvas;
  }

  private hash2D(x: number, y: number): number {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff;
  }

  private valueNoise(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = this.hash2D(ix, iy);
    const b = this.hash2D(ix + 1, iy);
    const c = this.hash2D(ix, iy + 1);
    const d = this.hash2D(ix + 1, iy + 1);

    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  private fbm(x: number, y: number): number {
    return (
      this.valueNoise(x, y) * 0.6 +
      this.valueNoise(x * 2.03 + 7.1, y * 2.03 + 3.4) * 0.28 +
      this.valueNoise(x * 4.07 + 1.9, y * 4.07 + 11.3) * 0.12
    );
  }
}
