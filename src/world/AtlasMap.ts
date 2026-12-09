import type { Camera } from '../engine/Camera';
import type {
  BiomeType,
  BossVariant,
  CrisisFragmentKind,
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
  bossVariant: BossVariant;
  fragmentKind: CrisisFragmentKind | null;
  beamColor: string;
  x: number;
  y: number;
  courtyardRadius: number;
  triggerRadius: number;
  status: StructureStatus;
  tier: number;
  shopItems: ShopItem[] | null;
}

export interface AtlasTower {
  id: string;
  x: number;
  y: number;
  activated: boolean;
  chargeProgress: number; // 0 to 3.0 seconds
}

export type EncounterKind = 'breach' | 'ritual';
export type EncounterStatus = 'idle' | 'active' | 'completed';

export interface AtlasEncounter {
  id: string;
  kind: EncounterKind;
  x: number;
  y: number;
  status: EncounterStatus;
  timer: number;
  duration: number;
  currentRadius: number;
  maxRadius: number;
  spawnAccum: number;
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

const STRUCTURE_META: Record<
  StructureKind,
  {
    name: string;
    bossName: string;
    bossVariant: BossVariant;
    fragmentKind: CrisisFragmentKind | null;
    beamColor: string;
  }
> = {
  citadel: {
    name: 'Citadelle de Fer',
    bossName: 'Gardien de Fer',
    bossVariant: 'iron_warden',
    fragmentKind: 'iron',
    beamColor: '#38bdf8',
  },
  fortress: {
    name: 'Forteresse Précurseur',
    bossName: 'Héraut du Monolithe',
    bossVariant: 'monolith_herald',
    fragmentKind: 'copper',
    beamColor: '#fb923c',
  },
  dungeon: {
    name: 'Donjon Corrompu',
    bossName: 'Seigneur du Chaos',
    bossVariant: 'chaos_lord',
    fragmentKind: 'corrupted',
    beamColor: '#f43f5e',
  },
  monolith: {
    name: 'Burning Monolith',
    bossName: 'Arbiter of Divinity',
    bossVariant: 'arbiter_of_ash',
    fragmentKind: null,
    beamColor: '#fde047',
  },
};

function hexToAbgr(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

// Palettes sombres et désaturées façon Path of Exile 2 (pour faire éclater les sorts lumineux)
const TERRAIN_COLORS = {
  // Forêt sombre moussue
  forestDirtHi: hexToAbgr('#4e3824'),
  forestDirtLo: hexToAbgr('#392819'),
  forestDirtMid: hexToAbgr('#44301f'),
  forestFlower1: hexToAbgr('#b8a454'),
  forestFlower2: hexToAbgr('#86a8a8'),
  forestPatchHi1: hexToAbgr('#1f4424'),
  forestPatchHi2: hexToAbgr('#254f2a'),
  forestPatchLo1: hexToAbgr('#18361c'),
  forestPatchLo2: hexToAbgr('#1c3e21'),
  forestMid1: hexToAbgr('#27532c'),
  forestMid2: hexToAbgr('#204825'),
  // Dunes sombres/poussiéreuses
  desertDirtHi: hexToAbgr('#726149'),
  desertDirtLo: hexToAbgr('#64543f'),
  desertSpeckHi: hexToAbgr('#9c8e73'),
  desertSpeckLo: hexToAbgr('#6b5b43'),
  desertPatchHi1: hexToAbgr('#8c7b5e'),
  desertPatchHi2: hexToAbgr('#847458'),
  desertMid1: hexToAbgr('#7c6c51'),
  desertMid2: hexToAbgr('#74644b'),
  // Bosquet corrompu sombre
  corruptDirtHi: hexToAbgr('#451a20'),
  corruptDirtLo: hexToAbgr('#351318'),
  corruptSpeck: hexToAbgr('#9b2c3b'),
  corruptPatchHi1: hexToAbgr('#2c191f'),
  corruptPatchHi2: hexToAbgr('#351e26'),
  corruptMid1: hexToAbgr('#22141a'),
  corruptMid2: hexToAbgr('#27171e'),
  // Crêtes d'ardoise sombre
  highDirtHi: hexToAbgr('#3b414c'),
  highDirtLo: hexToAbgr('#323742'),
  highSpeck: hexToAbgr('#5b6475'),
  highPatchHi1: hexToAbgr('#2c323c'),
  highPatchHi2: hexToAbgr('#333945'),
  highMid1: hexToAbgr('#242932'),
  highMid2: hexToAbgr('#282e38'),
} as const;

export class AtlasMap {
  private readonly chunkSize = 512;
  private readonly texelSize = 4;
  private readonly maxCachedChunks = 36;
  private readonly regionSize = 1750;
  private readonly fogCellSize = 280;

  private readonly chunkCache = new Map<string, TerrainChunk>();
  private readonly structures = new Map<string, AtlasStructure>();
  private readonly structuresList: AtlasStructure[] = [];
  private readonly towers = new Map<string, AtlasTower>();
  private readonly towersList: AtlasTower[] = [];
  private readonly encounters = new Map<string, AtlasEncounter>();
  private readonly encountersList: AtlasEncounter[] = [];
  private readonly revealedFogCells = new Set<string>();
  public fogVersion = 0;

  private worldSeed = 42071;

  constructor(private readonly sprites: SpriteBank) {
    this.reset();
  }

  public reset(newSeed?: number): void {
    this.worldSeed = newSeed ?? Math.floor(Math.random() * 100000) + 1000;
    this.chunkCache.clear();
    this.structures.clear();
    this.structuresList.length = 0;
    this.towers.clear();
    this.towersList.length = 0;
    this.encounters.clear();
    this.encountersList.length = 0;
    this.revealedFogCells.clear();
    this.fogVersion += 1;

    // Tour Précurseur interactive garantie près du départ
    this.registerTower('tower_origin', 340, -240);

    // Une Brèche et un Rituel proches pour rythmer les 2 premières minutes
    this.registerEncounter('enc_origin_breach', 'breach', -390, 250);
    this.registerEncounter('enc_origin_ritual', 'ritual', 460, 410);

    this.ensureStructuresAround(0, 0, 1);
    this.revealFogAround(0, 0, 820);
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

  public getStructures(): readonly AtlasStructure[] {
    return this.structuresList;
  }

  public getTowers(): readonly AtlasTower[] {
    return this.towersList;
  }

  public getEncounters(): readonly AtlasEncounter[] {
    return this.encountersList;
  }

  public isFogRevealedAt(wx: number, wy: number): boolean {
    const fx = Math.floor(wx / this.fogCellSize);
    const fy = Math.floor(wy / this.fogCellSize);
    return this.revealedFogCells.has(`${fx},${fy}`);
  }

  public revealFogAround(wx: number, wy: number, radius: number): void {
    const minFx = Math.floor((wx - radius) / this.fogCellSize);
    const maxFx = Math.floor((wx + radius) / this.fogCellSize);
    const minFy = Math.floor((wy - radius) / this.fogCellSize);
    const maxFy = Math.floor((wy + radius) / this.fogCellSize);
    const rSq = radius * radius;
    let changed = false;

    for (let fy = minFy; fy <= maxFy; fy++) {
      for (let fx = minFx; fx <= maxFx; fx++) {
        const cx = (fx + 0.5) * this.fogCellSize;
        const cy = (fy + 0.5) * this.fogCellSize;
        const dx = cx - wx;
        const dy = cy - wy;
        if (dx * dx + dy * dy <= rSq) {
          const key = `${fx},${fy}`;
          if (!this.revealedFogCells.has(key)) {
            this.revealedFogCells.add(key);
            changed = true;
          }
        }
      }
    }
    if (changed) {
      this.fogVersion += 1;
    }
  }

  public spawnBurningMonolithNear(playerPos: Vec2): AtlasStructure {
    const existing = this.structures.get('struct_burning_monolith');
    if (existing) return existing;

    const angle = Math.atan2(-playerPos.y, -playerPos.x) + 0.4;
    const dist = 680;
    const mx = Math.round(playerPos.x + Math.cos(angle) * dist);
    const my = Math.round(playerPos.y + Math.sin(angle) * dist);
    const meta = STRUCTURE_META.monolith;

    const monolith: AtlasStructure = {
      id: 'struct_burning_monolith',
      kind: 'monolith',
      name: meta.name,
      bossName: meta.bossName,
      bossVariant: meta.bossVariant,
      fragmentKind: null,
      beamColor: meta.beamColor,
      x: mx,
      y: my,
      courtyardRadius: 255,
      triggerRadius: 215,
      status: 'undiscovered',
      tier: 3,
      shopItems: null,
    };

    this.structures.set(monolith.id, monolith);
    this.structuresList.push(monolith);
    this.revealFogAround(mx, my, 900);
    return monolith;
  }

  public getStructureContaining(x: number, y: number): AtlasStructure | null {
    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s) continue;
      if (Math.hypot(x - s.x, y - s.y) <= s.courtyardRadius + 60) {
        return s;
      }
    }
    return null;
  }

  public findNearestUndiscoveredStructure(
    x: number,
    y: number,
    missingFragments?: ReadonlySet<CrisisFragmentKind>
  ): AtlasStructure | null {
    this.ensureStructuresAround(x, y, 1);

    // Priorité absolue au Burning Monolith s'il est apparu !
    const monolith = this.structures.get('struct_burning_monolith');
    if (monolith && monolith.status !== 'cleared') {
      return monolith;
    }

    // Sinon privilégier une structure dont le Crisis Fragment manque encore
    let bestMissing: AtlasStructure | null = null;
    let bestMissingDistSq = Infinity;
    let bestAny: AtlasStructure | null = null;
    let bestAnyDistSq = Infinity;

    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s || s.status !== 'undiscovered') continue;
      const dx = s.x - x;
      const dy = s.y - y;
      const dSq = dx * dx + dy * dy;

      if (dSq < bestAnyDistSq) {
        bestAnyDistSq = dSq;
        bestAny = s;
      }
      if (missingFragments && s.fragmentKind && missingFragments.has(s.fragmentKind)) {
        if (dSq < bestMissingDistSq) {
          bestMissingDistSq = dSq;
          bestMissing = s;
        }
      }
    }
    return bestMissing ?? bestAny;
  }

  public findNearbyClearedMerchant(x: number, y: number, radius = 96): AtlasStructure | null {
    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s || s.status !== 'cleared') continue;
      if (Math.hypot(x - s.x, y - s.y) <= radius) {
        return s;
      }
    }
    return null;
  }

  public findNearbyUndiscoveredAltar(x: number, y: number, radius = 128): AtlasStructure | null {
    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s || s.status !== 'undiscovered') continue;
      if (Math.hypot(x - s.x, y - s.y) <= radius) {
        return s;
      }
    }
    return null;
  }

  public updateStreaming(camera: Camera, playerPos: Vec2): void {
    this.ensureStructuresAround(playerPos.x, playerPos.y, 1);
    this.revealFogAround(playerPos.x, playerPos.y, 760);

    const margin = this.chunkSize;
    const minCx = Math.floor((camera.x - camera.viewportWidth / 2 - margin) / this.chunkSize);
    const maxCx = Math.floor((camera.x + camera.viewportWidth / 2 + margin) / this.chunkSize);
    const minCy = Math.floor((camera.y - camera.viewportHeight / 2 - margin) / this.chunkSize);
    const maxCy = Math.floor((camera.y + camera.viewportHeight / 2 + margin) / this.chunkSize);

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

    // Sols des structures (Citadelles, Forteresses, Donjons, Burning Monolith)
    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s) continue;
      if (!camera.isVisible(s.x, s.y, s.courtyardRadius + 160)) continue;
      this.renderStructureFloor(ctx, s);
    }

    // Cercles d'activation des Tours Précurseur
    for (let i = 0; i < this.towersList.length; i++) {
      const t = this.towersList[i];
      if (!t || !camera.isVisible(t.x, t.y, 140)) continue;
      this.renderTowerRing(ctx, t);
    }

    // Cercles au sol des événements Breach & Ritual
    for (let i = 0; i < this.encountersList.length; i++) {
      const enc = this.encountersList[i];
      if (!enc || !camera.isVisible(enc.x, enc.y, enc.maxRadius + 80)) continue;
      this.renderEncounterFloor(ctx, enc);
    }

    ctx.restore();
  }

  public renderVerticalBeams(ctx: CanvasRenderingContext2D, camera: Camera): void {
    // Grands faisceaux verticaux colorés repérables de loin pour les Citadelles & Monolith
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s || s.status === 'cleared') continue;
      if (!camera.isVisible(s.x, s.y, 460)) continue;

      const beamH = s.kind === 'monolith' ? 540 : 380;
      const beamW = s.kind === 'monolith' ? 46 : 30;
      const grad = ctx.createLinearGradient(s.x, s.y, s.x, s.y - beamH);
      grad.addColorStop(0, s.beamColor);
      grad.addColorStop(0.55, `${s.beamColor}55`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = s.kind === 'monolith' ? 0.65 : 0.42;
      ctx.fillStyle = grad;
      ctx.fillRect(Math.round(s.x - beamW / 2), Math.round(s.y - beamH), beamW, beamH);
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
                ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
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

    // Autels de Boss / Portails Marchands des structures visibles
    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (!s || !camera.isVisible(s.x, s.y, 240)) continue;
      const isCleared = s.status === 'cleared';
      const sprite = isCleared ? this.sprites.props.shopPortal : this.sprites.props.bossAltar;

      out.push({
        sortY: s.y - 12,
        draw: (ctx) => {
          ctx.save();
          ctx.fillStyle = isCleared ? 'rgba(56, 189, 248, 0.24)' : `${s.beamColor}38`;
          ctx.beginPath();
          ctx.ellipse(Math.round(s.x), Math.round(s.y + 2), 44, 21, 0, 0, Math.PI * 2);
          ctx.fill();

          drawSprite(ctx, sprite, s.x, s.y + 4, 3.2, false, 0.5, 0.72);

          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#090b10';
          const label = isCleared
            ? `${s.name} — Marchand (E)`
            : `${s.name} — Arène du Boss (E)`;
          ctx.strokeText(label, Math.round(s.x), Math.round(s.y - 36));
          ctx.fillStyle = isCleared ? '#7dd3fc' : s.beamColor;
          ctx.fillText(label, Math.round(s.x), Math.round(s.y - 36));
          ctx.restore();
        },
      });
    }

    // Props des rencontres Breach (main violette) & Ritual (autel cramoisi)
    for (let i = 0; i < this.encountersList.length; i++) {
      const enc = this.encountersList[i];
      if (!enc || enc.status === 'completed' || !camera.isVisible(enc.x, enc.y, 180)) continue;
      const sprite =
        enc.kind === 'breach' ? this.sprites.props.breachHand : this.sprites.props.ritualAltar;

      out.push({
        sortY: enc.y,
        draw: (ctx) => {
          ctx.save();
          drawSprite(ctx, sprite, enc.x, enc.y + 4, 3.1, false, 0.5, 0.88);
          if (enc.status === 'idle') {
            ctx.font = 'bold 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#090b10';
            const label = enc.kind === 'breach' ? 'Brèche (Toucher)' : 'Autel de Rituel';
            ctx.strokeText(label, Math.round(enc.x), Math.round(enc.y - 38));
            ctx.fillStyle = enc.kind === 'breach' ? '#d8b4fe' : '#fda4af';
            ctx.fillText(label, Math.round(enc.x), Math.round(enc.y - 38));
          }
          ctx.restore();
        },
      });
    }
  }

  public getCachedChunkCount(): number {
    return this.chunkCache.size;
  }

  private renderTowerRing(ctx: CanvasRenderingContext2D, tower: AtlasTower): void {
    const r = 92;
    ctx.save();
    ctx.strokeStyle = tower.activated ? 'rgba(56, 189, 248, 0.55)' : 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!tower.activated && tower.chargeProgress > 0.02) {
      const ratio = Math.min(1, tower.chargeProgress / 3.0);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath();
      ctx.arc(tower.x, tower.y, r * ratio, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(tower.x, tower.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
    }

    if (!tower.activated) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090b10';
      const txt =
        tower.chargeProgress > 0.05
          ? `Activation ${Math.round((tower.chargeProgress / 3.0) * 100)}%`
          : 'Tour Précurseur (3s)';
      ctx.strokeText(txt, tower.x, tower.y + 16);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(txt, tower.x, tower.y + 16);
    }
    ctx.restore();
  }

  private renderEncounterFloor(ctx: CanvasRenderingContext2D, enc: AtlasEncounter): void {
    if (enc.status === 'completed') return;
    ctx.save();

    if (enc.kind === 'breach') {
      const r = enc.status === 'active' ? enc.currentRadius : 58;
      ctx.fillStyle = enc.status === 'active' ? 'rgba(126, 34, 206, 0.16)' : 'rgba(147, 51, 234, 0.18)';
      ctx.beginPath();
      ctx.arc(enc.x, enc.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = enc.status === 'active' ? 4 : 2;
      ctx.beginPath();
      ctx.arc(enc.x, enc.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      const r = enc.status === 'active' ? enc.maxRadius : 66;
      ctx.fillStyle = enc.status === 'active' ? 'rgba(159, 18, 57, 0.16)' : 'rgba(190, 18, 60, 0.16)';
      ctx.beginPath();
      ctx.arc(enc.x, enc.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = enc.status === 'active' ? '#fb7185' : '#f43f5e';
      ctx.lineWidth = enc.status === 'active' ? 4 : 2;
      ctx.setLineDash(enc.status === 'active' ? [] : [8, 6]);
      ctx.beginPath();
      ctx.arc(enc.x, enc.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private renderStructureFloor(ctx: CanvasRenderingContext2D, s: AtlasStructure): void {
    ctx.save();
    const r = s.courtyardRadius;

    if (s.kind === 'citadel') {
      ctx.fillStyle = 'rgba(20, 26, 36, 0.88)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.status === 'cleared' ? '#38bdf8' : s.beamColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r - 12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 2;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(a) * 32, s.y + Math.sin(a) * 32);
        ctx.lineTo(s.x + Math.cos(a) * (r - 14), s.y + Math.sin(a) * (r - 14));
        ctx.stroke();
      }
    } else if (s.kind === 'fortress') {
      ctx.fillStyle = 'rgba(42, 31, 24, 0.88)';
      ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);

      ctx.strokeStyle = s.status === 'cleared' ? '#38bdf8' : s.beamColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(s.x - r + 10, s.y - r + 10, (r - 10) * 2, (r - 10) * 2);
    } else if (s.kind === 'dungeon') {
      ctx.fillStyle = 'rgba(28, 14, 24, 0.9)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.status === 'cleared' ? '#38bdf8' : s.beamColor;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r - 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Burning Monolith : arène d'obsidienne dorée et braises
      ctx.fillStyle = 'rgba(24, 15, 12, 0.92)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r - 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r - 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (s.status === 'undiscovered') {
      ctx.strokeStyle = `${s.beamColor}66`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.triggerRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private registerTower(id: string, x: number, y: number): void {
    if (this.towers.has(id)) return;
    const t: AtlasTower = { id, x, y, activated: false, chargeProgress: 0 };
    this.towers.set(id, t);
    this.towersList.push(t);
  }

  private registerEncounter(id: string, kind: EncounterKind, x: number, y: number): void {
    if (this.encounters.has(id)) return;
    const enc: AtlasEncounter = {
      id,
      kind,
      x,
      y,
      status: 'idle',
      timer: 0,
      duration: kind === 'breach' ? 15 : 12,
      currentRadius: kind === 'breach' ? 60 : 215,
      maxRadius: kind === 'breach' ? 360 : 215,
      spawnAccum: 0,
    };
    this.encounters.set(id, enc);
    this.encountersList.push(enc);
  }

  private ensureStructuresAround(x: number, y: number, ring: number): void {
    const rxCenter = Math.floor((x + this.regionSize / 2) / this.regionSize);
    const ryCenter = Math.floor((y + this.regionSize / 2) / this.regionSize);

    for (let ry = ryCenter - ring; ry <= ryCenter + ring; ry++) {
      for (let rx = rxCenter - ring; rx <= rxCenter + ring; rx++) {
        if (rx === 0 && ry === 0) continue;

        const id = `struct_${rx}_${ry}`;
        if (this.structures.has(id)) continue;

        const h1 = this.hash2D(rx * 31 + this.worldSeed, ry * 17 + 91);
        const h2 = this.hash2D(rx * 53 + 13, ry * 29 + this.worldSeed);
        const h3 = this.hash2D(rx * 19 + 7, ry * 43 + 19);

        let sx: number;
        let sy: number;
        let kind: StructureKind;

        // Garantir les 3 types de Citadelles autour du départ pour les 3 Crisis Fragments !
        if (rx === 1 && ry === 0) {
          sx = 1080;
          sy = -160;
          kind = 'citadel';
        } else if (rx === -1 && ry === 0) {
          sx = -1140;
          sy = 140;
          kind = 'fortress';
        } else if (rx === 0 && ry === -1) {
          sx = 120;
          sy = -1150;
          kind = 'dungeon';
        } else {
          sx = rx * this.regionSize + (h1 - 0.5) * (this.regionSize * 0.42);
          sy = ry * this.regionSize + (h2 - 0.5) * (this.regionSize * 0.42);
          kind = h3 < 0.34 ? 'citadel' : h3 < 0.67 ? 'fortress' : 'dungeon';
        }

        const distRegions = Math.max(1, Math.round(Math.hypot(sx, sy) / this.regionSize));
        const meta = STRUCTURE_META[kind];

        const struct: AtlasStructure = {
          id,
          kind,
          name: meta.name,
          bossName: meta.bossName,
          bossVariant: meta.bossVariant,
          fragmentKind: meta.fragmentKind,
          beamColor: meta.beamColor,
          x: Math.round(sx),
          y: Math.round(sy),
          courtyardRadius: kind === 'fortress' ? 235 : 220,
          triggerRadius: 195,
          status: 'undiscovered',
          tier: distRegions,
          shopItems: null,
        };

        this.structures.set(id, struct);
        this.structuresList.push(struct);

        // Placer 1 événement de ligue (Breach ou Ritual) par région loin du centre de la structure
        const encAngle = h1 * Math.PI * 2;
        const ex = Math.round(sx + Math.cos(encAngle) * 560);
        const ey = Math.round(sy + Math.sin(encAngle) * 560);
        const encKind: EncounterKind = h2 < 0.52 ? 'breach' : 'ritual';
        this.registerEncounter(`enc_${rx}_${ry}`, encKind, ex, ey);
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

    // Génération ultra-rapide via ImageData + Uint32Array (zéro fillRect par texel !)
    const imgData = ctx.createImageData(grid, grid);
    const pixels = new Uint32Array(imgData.data.buffer);
    const baseX = cx * this.chunkSize;
    const baseY = cy * this.chunkSize;
    const baseGx = cx * grid;
    const baseGy = cy * grid;

    let idx = 0;
    for (let ty = 0; ty < grid; ty++) {
      const wy = baseY + ty * this.texelSize;
      const gy = baseGy + ty;
      for (let tx = 0; tx < grid; tx++) {
        const wx = baseX + tx * this.texelSize;
        pixels[idx++] = this.sampleTerrainColorU32(wx, wy, baseGx + tx, gy);
      }
    }
    ctx.putImageData(imgData, 0, 0);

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

    this.ensureStructuresAround(baseX + this.chunkSize / 2, baseY + this.chunkSize / 2, 1);

    const inThisChunk = (px: number, py: number): boolean =>
      px >= baseX && px < baseX + this.chunkSize && py >= baseY && py < baseY + this.chunkSize;

    for (let sIdx = 0; sIdx < this.structuresList.length; sIdx++) {
      const s = this.structuresList[sIdx];
      if (!s) continue;
      if (
        s.x + s.courtyardRadius + 100 < baseX ||
        s.x - s.courtyardRadius - 100 > baseX + this.chunkSize ||
        s.y + s.courtyardRadius + 100 < baseY ||
        s.y - s.courtyardRadius - 100 > baseY + this.chunkSize
      ) {
        continue;
      }

      if (s.kind === 'citadel') {
        const wallCount = 24;
        const r = s.courtyardRadius;
        for (let i = 0; i < wallCount; i++) {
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
          if (i === 3 || i === 4) continue;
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
        const r = s.courtyardRadius - 10;
        const count = s.kind === 'monolith' ? 10 : 8;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + Math.PI / count;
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

    let seed = ((cx * 73856093) ^ (cy * 19349663) ^ this.worldSeed) >>> 0;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    // Tour Précurseur isolée interactive sur l'Atlas
    if ((cx !== 0 || cy !== 0) && rand() < 0.14) {
      const tx = Math.round(baseX + 110 + rand() * (this.chunkSize - 220));
      const ty = Math.round(baseY + 110 + rand() * (this.chunkSize - 220));
      if (this.isClearForNaturalProp(tx, ty, solidProps)) {
        addProp({
          kind: 'tower',
          x: tx,
          y: ty,
          scale: 3.2,
          colliderRadius: 32,
          sortY: ty,
        });
        this.registerTower(`tower_${cx}_${cy}`, tx, ty);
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
    if (Math.hypot(x, y) < 200) return false;

    for (let i = 0; i < this.structuresList.length; i++) {
      const s = this.structuresList[i];
      if (s && Math.hypot(x - s.x, y - s.y) < s.courtyardRadius + 105) {
        return false;
      }
    }

    for (let i = 0; i < this.encountersList.length; i++) {
      const e = this.encountersList[i];
      if (e && Math.hypot(x - e.x, y - e.y) < 120) {
        return false;
      }
    }

    for (let i = 0; i < localSolids.length; i++) {
      const sp = localSolids[i];
      if (!sp) continue;
      if (Math.hypot(x - sp.x, y - sp.y) < 115) return false;
    }
    return true;
  }

  private sampleTerrainColorU32(wx: number, wy: number, gx: number, gy: number): number {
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
        if (h > 0.86) return TERRAIN_COLORS.forestDirtHi;
        if (h < 0.16) return TERRAIN_COLORS.forestDirtLo;
        return TERRAIN_COLORS.forestDirtMid;
      }
      if (h > 0.9965) return TERRAIN_COLORS.forestFlower1;
      if (h > 0.994) return TERRAIN_COLORS.forestFlower2;
      if (patch > 0.58) return h > 0.52 ? TERRAIN_COLORS.forestPatchHi1 : TERRAIN_COLORS.forestPatchHi2;
      if (patch < 0.38) return h > 0.52 ? TERRAIN_COLORS.forestPatchLo1 : TERRAIN_COLORS.forestPatchLo2;
      return h > 0.68 ? TERRAIN_COLORS.forestMid1 : TERRAIN_COLORS.forestMid2;
    }

    if (biome === 'desert') {
      if (isDirtPath) {
        return h > 0.55 ? TERRAIN_COLORS.desertDirtHi : TERRAIN_COLORS.desertDirtLo;
      }
      if (h > 0.994) return TERRAIN_COLORS.desertSpeckHi;
      if (h < 0.035) return TERRAIN_COLORS.desertSpeckLo;
      if (patch > 0.56) return h > 0.5 ? TERRAIN_COLORS.desertPatchHi1 : TERRAIN_COLORS.desertPatchHi2;
      return h > 0.5 ? TERRAIN_COLORS.desertMid1 : TERRAIN_COLORS.desertMid2;
    }

    if (biome === 'corrupted') {
      if (isDirtPath) {
        return h > 0.6 ? TERRAIN_COLORS.corruptDirtHi : TERRAIN_COLORS.corruptDirtLo;
      }
      if (h > 0.994) return TERRAIN_COLORS.corruptSpeck;
      if (patch > 0.55) return h > 0.5 ? TERRAIN_COLORS.corruptPatchHi1 : TERRAIN_COLORS.corruptPatchHi2;
      return h > 0.5 ? TERRAIN_COLORS.corruptMid1 : TERRAIN_COLORS.corruptMid2;
    }

    if (isDirtPath) {
      return h > 0.5 ? TERRAIN_COLORS.highDirtHi : TERRAIN_COLORS.highDirtLo;
    }
    if (h > 0.994) return TERRAIN_COLORS.highSpeck;
    if (patch > 0.54) return h > 0.5 ? TERRAIN_COLORS.highPatchHi1 : TERRAIN_COLORS.highPatchHi2;
    return h > 0.5 ? TERRAIN_COLORS.highMid1 : TERRAIN_COLORS.highMid2;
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
