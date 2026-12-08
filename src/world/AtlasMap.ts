import type { Camera } from '../engine/Camera';
import type {
  BiomeType,
  Renderable,
  ShopItem,
  StructureKind,
  StructureStatus,
  Vec2,
} from '../engine/types';
import { drawSprite } from '../graphics/PixelArt';
import type { SpriteBank } from '../graphics/Sprites';

export interface WorldProp {
  kind:
    | 'treeGreen'
    | 'treeAutumn'
    | 'tallGrass'
    | 'rock'
    | 'desertRock'
    | 'tower'
    | 'waypoint'
    | 'wallCopper'
    | 'wallIron'
    | 'obelisk';
  x: number;
  y: number;
  scale: number;
  colliderRadius: number;
  sortY: number;
}

export interface AtlasStructure {
  id: string;
  kind: StructureKind;
  name: string;
  bossName: string;
  x: number;
  y: number;
  courtyardRadius: number;
  triggerRadius: number;
  status: StructureStatus;
  tier: number; // Augmente avec la distance à l'origine
  shopItems: ShopItem[] | null;
}

interface TerrainChunk {
  key: string;
  cx: number;
  cy: number;
  canvas: HTMLCanvasElement;
  props: WorldProp[];
  solidProps: WorldProp[];
}

const BIOME_LABELS: Record<BiomeType, string> = {
  forest: 'Forêt Moussue',
  desert: 'Dunes Pâles',
  corrupted: 'Bosquet Corrompu',
  highlands: "Crêtes de l'Atlas",
};

const STRUCTURE_META: Record<StructureKind, { name: string; bossName: string }> = {
  citadel: {
    name: 'Citadelle de Fer',
    bossName: 'Gardien de la Citadelle de Fer',
  },
  fortress: {
    name: 'Forteresse Précurseur',
    bossName: 'Héraut du Monolithe',
  },
  dungeon: {
    name: 'Donjon Corrompu',
    bossName: 'Seigneur du Chaos',
  },
};

export class AtlasMap {
  private readonly chunkSize = 512;
  private readonly texelSize = 4;
  private readonly maxCachedChunks = 36;
  private readonly regionSize = 1750;

  // Map JavaScript préserve l'ordre d'insertion -> cache LRU natif O(1)
  private readonly chunkCache = new Map<string, TerrainChunk>();
  private readonly structures = new Map<string, AtlasStructure>();
  private worldSeed = 42071;

  constructor(private readonly sprites: SpriteBank) {
    this.reset();
  }

  public reset(newSeed?: number): void {
    this.worldSeed = newSeed ?? Math.floor(Math.random() * 100000) + 1000;
    this.chunkCache.clear();
    this.structures.clear();
    // Pré-enregistrer les régions proches du départ pour la boussole & minimap dès la frame 1
    this.ensureStructuresAround(0, 0, 1);
  }

  public getCenter(): Vec2 {
    return { x: 0, y: 0 };
  }

  public getBiomeAt(x: number, y: number): BiomeType {
    const originDist = Math.hypot(x, y);
    if (originDist < 540) {
      return 'forest';
    }

    const n1 = this.fbm(x * 0.00055 + 3.1, y * 0.00055 + 1.7);
    const n2 = this.fbm(x * 0.00062 + 14.4, y * 0.00062 + 8.2);

    if (n1 > 0.61) return 'desert';
    if (n1 < 0.37) return 'corrupted';
    if (n2 > 0.59) return 'highlands';
    return 'forest';
  }

  public getBiomeLabelAt(x: number, y: number): string {
    const struct = this.getStructureContaining(x, y);
    if (struct) return struct.name;
    return BIOME_LABELS[this.getBiomeAt(x, y)];
  }

  public getStructures(): AtlasStructure[] {
    return Array.from(this.structures.values());
  }

  public getStructureContaining(x: number, y: number): AtlasStructure | null {
    for (const s of this.structures.values()) {
      if (Math.hypot(x - s.x, y - s.y) <= s.courtyardRadius + 60) {
        return s;
      }
    }
    return null;
  }

  public findNearestUndiscoveredStructure(x: number, y: number): AtlasStructure | null {
    this.ensureStructuresAround(x, y, 1);
    let best: AtlasStructure | null = null;
    let bestDistSq = Infinity;
    for (const s of this.structures.values()) {
      if (s.status !== 'undiscovered') continue;
      const dx = s.x - x;
      const dy = s.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = s;
      }
    }
    return best;
  }

  public findNearbyClearedMerchant(x: number, y: number, radius = 92): AtlasStructure | null {
    for (const s of this.structures.values()) {
      if (s.status !== 'cleared') continue;
      if (Math.hypot(x - s.x, y - s.y) <= radius) {
        return s;
      }
    }
    return null;
  }

  public updateStreaming(camera: Camera, playerPos: Vec2): void {
    this.ensureStructuresAround(playerPos.x, playerPos.y, 1);

    const margin = this.chunkSize;
    const minCx = Math.floor((camera.x - camera.viewportWidth / 2 - margin) / this.chunkSize);
    const maxCx = Math.floor((camera.x + camera.viewportWidth / 2 + margin) / this.chunkSize);
    const minCy = Math.floor((camera.y - camera.viewportHeight / 2 - margin) / this.chunkSize);
    const maxCy = Math.floor((camera.y + camera.viewportHeight / 2 + margin) / this.chunkSize);

    // Génère les chunks visibles immédiatement et limite la pré-génération hors écran à 1 par frame
    let backgroundGenerated = 0;
    const visMinCx = Math.floor((camera.x - camera.viewportWidth / 2) / this.chunkSize);
    const visMaxCx = Math.floor((camera.x + camera.viewportWidth / 2) / this.chunkSize);
    const visMinCy = Math.floor((camera.y - camera.viewportHeight / 2) / this.chunkSize);
    const visMaxCy = Math.floor((camera.y + camera.viewportHeight / 2) / this.chunkSize);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cy}`;
        const existing = this.chunkCache.get(key);
        if (existing) {
          // Rafraîchit la position LRU
          this.chunkCache.delete(key);
          this.chunkCache.set(key, existing);
          continue;
        }

        const isVisible = cx >= visMinCx && cx <= visMaxCx && cy >= visMinCy && cy <= visMaxCy;
        if (isVisible || backgroundGenerated < 1) {
          this.generateChunk(cx, cy);
          if (!isVisible) backgroundGenerated += 1;
        }
      }
    }

    // Éviction LRU stricte pour éviter toute surcharge mémoire même après une longue exploration
    while (this.chunkCache.size > this.maxCachedChunks) {
      const oldestKey = this.chunkCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.chunkCache.delete(oldestKey);
    }
  }

  public resolveObstacles(pos: Vec2, radius: number): Vec2 {
    let x = pos.x;
    let y = pos.y;

    const minCx = Math.floor((x - radius - 40) / this.chunkSize);
    const maxCx = Math.floor((x + radius + 40) / this.chunkSize);
    const minCy = Math.floor((y - radius - 40) / this.chunkSize);
    const maxCy = Math.floor((y + radius + 40) / this.chunkSize);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = this.chunkCache.get(`${cx},${cy}`);
        if (!chunk) continue;

        for (let i = 0; i < chunk.solidProps.length; i++) {
          const prop = chunk.solidProps[i];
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
      }
    }

    return { x, y };
  }

  public getSpawnPositionAround(target: Vec2, minRadius: number, maxRadius: number): Vec2 {
    const angle = Math.random() * Math.PI * 2;
    const dist = minRadius + Math.random() * (maxRadius - minRadius);
    const candidate = {
      x: target.x + Math.cos(angle) * dist,
      y: target.y + Math.sin(angle) * dist,
    };
    return this.resolveObstacles(candidate, 18);
  }

  public renderTerrain(ctx: CanvasRenderingContext2D, camera: Camera): void {
    const minCx = Math.floor((camera.x - camera.viewportWidth / 2) / this.chunkSize);
    const maxCx = Math.floor((camera.x + camera.viewportWidth / 2) / this.chunkSize);
    const minCy = Math.floor((camera.y - camera.viewportHeight / 2) / this.chunkSize);
    const maxCy = Math.floor((camera.y + camera.viewportHeight / 2) / this.chunkSize);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = this.getOrCreateChunk(cx, cy);
        ctx.drawImage(
          chunk.canvas,
          cx * this.chunkSize,
          cy * this.chunkSize,
          this.chunkSize,
          this.chunkSize
        );
      }
    }

    // Repères visuels au sol des Citadelles / Forteresses / Donjons visibles
    for (const s of this.structures.values()) {
      if (!camera.isVisible(s.x, s.y, s.courtyardRadius + 140)) continue;
      this.renderStructureFloor(ctx, s);
    }

    ctx.restore();
  }

  public collectVisibleProps(camera: Camera, out: Renderable[]): void {
    const margin = 160;
    const minCx = Math.floor((camera.x - camera.viewportWidth / 2 - margin) / this.chunkSize);
    const maxCx = Math.floor((camera.x + camera.viewportWidth / 2 + margin) / this.chunkSize);
    const minCy = Math.floor((camera.y - camera.viewportHeight / 2 - margin) / this.chunkSize);
    const maxCy = Math.floor((camera.y + camera.viewportHeight / 2 + margin) / this.chunkSize);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = this.chunkCache.get(`${cx},${cy}`);
        if (!chunk) continue;

        for (let i = 0; i < chunk.props.length; i++) {
          const prop = chunk.props[i];
          if (!prop) continue;
          if (!camera.isVisible(prop.x, prop.y, 200)) continue;

          const sprite = this.sprites.props[prop.kind];
          out.push({
            sortY: prop.sortY,
            draw: (ctx) => {
              if (prop.kind !== 'tallGrass' && prop.kind !== 'waypoint') {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.beginPath();
                const rx =
                  prop.kind === 'tower'
                    ? 42
                    : prop.colliderRadius > 0
                      ? prop.colliderRadius * 1.25
                      : 22;
                const ry =
                  prop.kind === 'tower'
                    ? 18
                    : prop.colliderRadius > 0
                      ? prop.colliderRadius * 0.55
                      : 10;
                ctx.ellipse(Math.round(prop.x), Math.round(prop.y + 4), rx, ry, 0, 0, Math.PI * 2);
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
                prop.kind === 'waypoint' ? 0.55 : 0.92
              );
            },
          });
        }
      }
    }

    // Ajouter l'autel de Boss ou le Portail Marchand au centre des structures visibles
    for (const s of this.structures.values()) {
      if (!camera.isVisible(s.x, s.y, 220)) continue;
      const isCleared = s.status === 'cleared';
      const sprite = isCleared ? this.sprites.props.shopPortal : this.sprites.props.bossAltar;

      out.push({
        sortY: s.y - 12,
        draw: (ctx) => {
          // Halo au sol
          ctx.save();
          ctx.fillStyle = isCleared ? 'rgba(56, 189, 248, 0.22)' : 'rgba(234, 88, 12, 0.2)';
          ctx.beginPath();
          ctx.ellipse(Math.round(s.x), Math.round(s.y + 2), 42, 20, 0, 0, Math.PI * 2);
          ctx.fill();

          drawSprite(ctx, sprite, s.x, s.y + 4, 3.2, false, 0.5, 0.72);

          // Étiquette lisible PoE 2 au-dessus du socle
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#090b10';
          const label = isCleared
            ? `${s.name} — Marchand (E)`
            : s.status === 'active'
              ? `${s.name} (Combat !)`
              : s.name;
          ctx.strokeText(label, Math.round(s.x), Math.round(s.y - 34));
          ctx.fillStyle = isCleared ? '#7dd3fc' : '#fde68a';
          ctx.fillText(label, Math.round(s.x), Math.round(s.y - 34));
          ctx.restore();
        },
      });
    }
  }

  public getCachedChunkCount(): number {
    return this.chunkCache.size;
  }

  private renderStructureFloor(ctx: CanvasRenderingContext2D, s: AtlasStructure): void {
    ctx.save();
    const r = s.courtyardRadius;

    if (s.kind === 'citadel') {
      // Cour circulaire pavée sombre façon The Iron Citadel
      ctx.fillStyle = 'rgba(28, 33, 45, 0.85)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.status === 'cleared' ? '#38bdf8' : '#b89456';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r - 12, 0, Math.PI * 2);
      ctx.stroke();

      // Dallage radial discret
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 2;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(a) * 32, s.y + Math.sin(a) * 32);
        ctx.lineTo(s.x + Math.cos(a) * (r - 14), s.y + Math.sin(a) * (r - 14));
        ctx.stroke();
      }
    } else if (s.kind === 'fortress') {
      // Bastion carré de pierre cuivrée façon Burning Monolith / Precursor Fortress
      ctx.fillStyle = 'rgba(54, 42, 34, 0.84)';
      ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);

      ctx.strokeStyle = s.status === 'cleared' ? '#38bdf8' : '#d49a6a';
      ctx.lineWidth = 3;
      ctx.strokeRect(s.x - r + 10, s.y - r + 10, (r - 10) * 2, (r - 10) * 2);
    } else {
      // Donjon Corrompu : sol obsidienne et cercle runique cramoisi
      ctx.fillStyle = 'rgba(34, 18, 30, 0.86)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.status === 'cleared' ? '#38bdf8' : '#c92a4a';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r - 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Zone de déclenchement discrète si pas encore nettoyée
    if (s.status === 'undiscovered') {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.triggerRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private ensureStructuresAround(x: number, y: number, ring: number): void {
    const rxCenter = Math.floor((x + this.regionSize / 2) / this.regionSize);
    const ryCenter = Math.floor((y + this.regionSize / 2) / this.regionSize);

    for (let ry = ryCenter - ring; ry <= ryCenter + ring; ry++) {
      for (let rx = rxCenter - ring; rx <= rxCenter + ring; rx++) {
        // Région (0, 0) : zone de départ sûre, pas de Citadelle directement sur le spawn
        if (rx === 0 && ry === 0) continue;

        const id = `struct_${rx}_${ry}`;
        if (this.structures.has(id)) continue;

        // Déterministe par région
        const h1 = this.hash2D(rx * 31 + this.worldSeed, ry * 17 + 91);
        const h2 = this.hash2D(rx * 53 + 13, ry * 29 + this.worldSeed);
        const h3 = this.hash2D(rx * 19 + 7, ry * 43 + 19);

        // Garantir la première Citadelle assez proche en (1, 0) pour un premier combat excitant
        let sx: number;
        let sy: number;
        let kind: StructureKind;
        if (rx === 1 && ry === 0) {
          sx = 1080;
          sy = -160;
          kind = 'citadel';
        } else {
          sx = rx * this.regionSize + (h1 - 0.5) * (this.regionSize * 0.45);
          sy = ry * this.regionSize + (h2 - 0.5) * (this.regionSize * 0.45);
          kind = h3 < 0.35 ? 'citadel' : h3 < 0.7 ? 'fortress' : 'dungeon';
        }

        const distRegions = Math.max(1, Math.round(Math.hypot(sx, sy) / this.regionSize));
        const meta = STRUCTURE_META[kind];

        this.structures.set(id, {
          id,
          kind,
          name: meta.name,
          bossName: meta.bossName,
          x: Math.round(sx),
          y: Math.round(sy),
          courtyardRadius: kind === 'fortress' ? 235 : 220,
          triggerRadius: 195,
          status: 'undiscovered',
          tier: distRegions,
          shopItems: null,
        });
      }
    }
  }

  private getOrCreateChunk(cx: number, cy: number): TerrainChunk {
    const key = `${cx},${cy}`;
    const existing = this.chunkCache.get(key);
    if (existing) return existing;
    return this.generateChunk(cx, cy);
  }

  private generateChunk(cx: number, cy: number): TerrainChunk {
    const key = `${cx},${cy}`;
    const grid = this.chunkSize / this.texelSize; // 128x128 texels
    const canvas = document.createElement('canvas');
    canvas.width = grid;
    canvas.height = grid;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Impossible de créer un chunk de terrain');
    }
    ctx.imageSmoothingEnabled = false;

    const baseX = cx * this.chunkSize;
    const baseY = cy * this.chunkSize;

    for (let ty = 0; ty < grid; ty++) {
      const wy = baseY + ty * this.texelSize;
      for (let tx = 0; tx < grid; tx++) {
        const wx = baseX + tx * this.texelSize;
        ctx.fillStyle = this.sampleTerrainColor(wx, wy, cx * grid + tx, cy * grid + ty);
        ctx.fillRect(tx, ty, 1, 1);
      }
    }

    const props: WorldProp[] = [];
    const solidProps: WorldProp[] = [];
    this.populateChunkProps(cx, cy, baseX, baseY, props, solidProps);

    const chunk: TerrainChunk = { key, cx, cy, canvas, props, solidProps };
    this.chunkCache.set(key, chunk);
    return chunk;
  }

  private populateChunkProps(
    cx: number,
    cy: number,
    baseX: number,
    baseY: number,
    props: WorldProp[],
    solidProps: WorldProp[]
  ): void {
    const addProp = (prop: WorldProp): void => {
      props.push(prop);
      if (prop.colliderRadius > 0) {
        solidProps.push(prop);
      }
    };

    // 1. Vérifier si des murailles / tours de Citadelles, Forteresses ou Donjons tombent dans ce chunk
    this.ensureStructuresAround(baseX + this.chunkSize / 2, baseY + this.chunkSize / 2, 1);

    const inThisChunk = (px: number, py: number): boolean =>
      px >= baseX && px < baseX + this.chunkSize && py >= baseY && py < baseY + this.chunkSize;

    for (const s of this.structures.values()) {
      // Test englobant rapide
      if (
        s.x + s.courtyardRadius + 100 < baseX ||
        s.x - s.courtyardRadius - 100 > baseX + this.chunkSize ||
        s.y + s.courtyardRadius + 100 < baseY ||
        s.y - s.courtyardRadius - 100 > baseY + this.chunkSize
      ) {
        continue;
      }

      if (s.kind === 'citadel') {
        // Anneau de murailles de fer avec 4 larges portes ouvertes (N, S, E, O)
        const wallCount = 24;
        const r = s.courtyardRadius;
        for (let i = 0; i < wallCount; i++) {
          // Laisser 4 portes bien larges pour ne jamais se coincer
          if (i === 0 || i === 6 || i === 12 || i === 18) continue;
          const angle = (i / wallCount) * Math.PI * 2;
          const wx = s.x + Math.cos(angle) * r;
          const wy = s.y + Math.sin(angle) * r;
          if (!inThisChunk(wx, wy)) continue;
          const isCornerTower = i === 3 || i === 9 || i === 15 || i === 21;
          addProp({
            kind: isCornerTower ? 'tower' : 'wallIron',
            x: wx,
            y: wy,
            scale: isCornerTower ? 2.6 : 3.2,
            colliderRadius: isCornerTower ? 28 : 22,
            sortY: wy,
          });
        }
      } else if (s.kind === 'fortress') {
        // Bastion carré de pierre cuivrée avec 4 grandes Tours Précurseur aux coins et 4 portes ouvertes
        const r = s.courtyardRadius;
        const corners: Array<[number, number]> = [
          [s.x - r, s.y - r],
          [s.x + r, s.y - r],
          [s.x - r, s.y + r],
          [s.x + r, s.y + r],
        ];
        for (const [tx, ty] of corners) {
          if (inThisChunk(tx, ty)) {
            addProp({
              kind: 'tower',
              x: tx,
              y: ty,
              scale: 3.1,
              colliderRadius: 32,
              sortY: ty,
            });
          }
        }

        const steps = 7;
        for (let i = 1; i < steps; i++) {
          if (i === 3 || i === 4) continue; // Large porte centrale sur chaque face
          const t = -r + (i / steps) * (r * 2);
          const pts: Array<[number, number]> = [
            [s.x + t, s.y - r],
            [s.x + t, s.y + r],
            [s.x - r, s.y + t],
            [s.x + r, s.y + t],
          ];
          for (const [wx, wy] of pts) {
            if (!inThisChunk(wx, wy)) continue;
            addProp({
              kind: 'wallCopper',
              x: wx,
              y: wy,
              scale: 3.2,
              colliderRadius: 22,
              sortY: wy,
            });
          }
        }
      } else {
        // Donjon Corrompu : cercle de 8 obélisques sombres
        const r = s.courtyardRadius - 10;
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const ox = s.x + Math.cos(angle) * r;
          const oy = s.y + Math.sin(angle) * r;
          if (!inThisChunk(ox, oy)) continue;
          addProp({
            kind: 'obelisk',
            x: ox,
            y: oy,
            scale: 3.2,
            colliderRadius: 18,
            sortY: oy,
          });
        }
      }
    }

    // 2. Tour Précurseur monumentale garantie près du départ (visuelle dès les premières secondes)
    if (inThisChunk(340, -240)) {
      addProp({
        kind: 'tower',
        x: 340,
        y: -240,
        scale: 3.3,
        colliderRadius: 32,
        sortY: -240,
      });
    }
    if (inThisChunk(0, 0)) {
      addProp({
        kind: 'waypoint',
        x: 0,
        y: 0,
        scale: 3,
        colliderRadius: 0,
        sortY: -40,
      });
    }

    // 3. Semis déterministe naturel (arbres, rochers, hautes herbes, tours isolées)
    let seed = ((cx * 73856093) ^ (cy * 19349663) ^ this.worldSeed) >>> 0;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    // Occasionnellement une grande Tour Précurseur isolée sur l'Atlas
    if ((cx !== 0 || cy !== 0) && rand() < 0.14) {
      const tx = baseX + 110 + rand() * (this.chunkSize - 220);
      const ty = baseY + 110 + rand() * (this.chunkSize - 220);
      if (this.isClearForNaturalProp(tx, ty, solidProps)) {
        addProp({
          kind: 'tower',
          x: tx,
          y: ty,
          scale: 3.2,
          colliderRadius: 32,
          sortY: ty,
        });
      }
    }

    const attempts = 9;
    for (let i = 0; i < attempts; i++) {
      const px = baseX + 42 + rand() * (this.chunkSize - 84);
      const py = baseY + 42 + rand() * (this.chunkSize - 84);

      if (!this.isClearForNaturalProp(px, py, solidProps)) continue;

      const biome = this.getBiomeAt(px, py);
      const roll = rand();

      if (biome === 'forest') {
        if (roll < 0.54) {
          addProp({ kind: 'treeGreen', x: px, y: py, scale: 3, colliderRadius: 18, sortY: py });
        } else {
          addProp({ kind: 'tallGrass', x: px, y: py, scale: 3, colliderRadius: 0, sortY: py - 4 });
        }
      } else if (biome === 'corrupted') {
        const isTree = roll < 0.65;
        addProp({
          kind: isTree ? 'treeAutumn' : 'rock',
          x: px,
          y: py,
          scale: 3,
          colliderRadius: isTree ? 18 : 20,
          sortY: py,
        });
      } else if (biome === 'desert') {
        if (roll < 0.45) {
          addProp({ kind: 'desertRock', x: px, y: py, scale: 3, colliderRadius: 19, sortY: py });
        }
      } else {
        if (roll < 0.58) {
          addProp({ kind: 'rock', x: px, y: py, scale: 3, colliderRadius: 21, sortY: py });
        }
      }
    }
  }

  private isClearForNaturalProp(x: number, y: number, localSolids: WorldProp[]): boolean {
    // Zone de spawn centrale dégagée
    if (Math.hypot(x, y) < 200) return false;

    // Ne jamais encombrer l'intérieur ni les portes des Citadelles / Forteresses / Donjons
    for (const s of this.structures.values()) {
      if (Math.hypot(x - s.x, y - s.y) < s.courtyardRadius + 105) {
        return false;
      }
    }

    // Espacement généreux entre obstacles pour un kiting fluide
    for (let i = 0; i < localSolids.length; i++) {
      const sp = localSolids[i];
      if (!sp) continue;
      if (Math.hypot(x - sp.x, y - sp.y) < 115) return false;
    }
    return true;
  }

  private sampleTerrainColor(wx: number, wy: number, gx: number, gy: number): string {
    const warpX =
      (this.fbm(wx * 0.0028 + 2.3, wy * 0.0028 + 5.7) - 0.5) * 140 +
      (this.hash2D(gx, gy) - 0.5) * 26;
    const warpY =
      (this.fbm(wx * 0.0028 + 9.1, wy * 0.0028 + 1.4) - 0.5) * 140 +
      (this.hash2D(gy, gx) - 0.5) * 26;
    const biome = this.getBiomeAt(wx + warpX, wy + warpY);

    const h = this.hash2D(gx, gy);
    const patch = this.fbm(wx * 0.0052, wy * 0.0052);
    const roadWave = Math.abs(
      Math.sin(wx * 0.002 + Math.cos(wy * 0.0018) * 1.4) +
        Math.cos(wy * 0.0022 - Math.sin(wx * 0.0017) * 1.2)
    );
    const isDirtPath = roadWave < 0.2 + (h - 0.5) * 0.05;

    if (biome === 'forest') {
      if (isDirtPath) {
        if (h > 0.86) return '#6b4d32';
        if (h < 0.16) return '#4f3723';
        return '#5e432b';
      }
      if (h > 0.9965) return '#f7e07c';
      if (h > 0.994) return '#e8f4f8';
      if (patch > 0.58) return h > 0.52 ? '#2f6a34' : '#37783b';
      if (patch < 0.38) return h > 0.52 ? '#26592d' : '#2c6332';
      return h > 0.68 ? '#3b7f3e' : '#316e36';
    }

    if (biome === 'desert') {
      if (isDirtPath) {
        return h > 0.55 ? '#9c8665' : '#8d7859';
      }
      if (h > 0.994) return '#e2d7b8';
      if (h < 0.035) return '#9c8765';
      if (patch > 0.56) return h > 0.5 ? '#c9b690' : '#c0ac86';
      return h > 0.5 ? '#b6a17a' : '#ac9670';
    }

    if (biome === 'corrupted') {
      if (isDirtPath) {
        return h > 0.6 ? '#5e2329' : '#4a1b20';
      }
      if (h > 0.994) return '#c93847';
      if (patch > 0.55) return h > 0.5 ? '#3d242b' : '#472a32';
      return h > 0.5 ? '#2e1d24' : '#36212a';
    }

    // highlands
    if (isDirtPath) {
      return h > 0.5 ? '#545b69' : '#484f5c';
    }
    if (h > 0.994) return '#7c879b';
    if (patch > 0.54) return h > 0.5 ? '#3e4652' : '#464f5c';
    return h > 0.5 ? '#333a45' : '#39414d';
  }

  private hash2D(x: number, y: number): number {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.worldSeed, 1442695041);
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
