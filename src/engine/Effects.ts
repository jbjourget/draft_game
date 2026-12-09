import type { Camera } from './Camera';
import type { BiomeType, Vec2 } from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  additive: boolean;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  additive: boolean;
}

interface DamageNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface LightningBolt {
  points: Vec2[];
  life: number;
  maxLife: number;
  color: string;
}

interface ShockwaveRing {
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  color: string;
  fillColor?: string;
  life: number;
  maxLife: number;
  additive: boolean;
}

interface FallingArrow {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  progress: number;
  speed: number;
}

interface LootFlashBeam {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export class EffectsSystem {
  private particles: Particle[] = [];
  private ambientMotes: AmbientMote[] = [];
  private damageNumbers: DamageNumber[] = [];
  private lightningBolts: LightningBolt[] = [];
  private rings: ShockwaveRing[] = [];
  private fallingArrows: FallingArrow[] = [];
  private lootFlashes: LootFlashBeam[] = [];
  private ambientSpawnTimer = 0;

  private readonly maxParticles = 320;
  private readonly maxAmbient = 48;

  public reset(): void {
    this.particles = [];
    this.ambientMotes = [];
    this.damageNumbers = [];
    this.lightningBolts = [];
    this.rings = [];
    this.fallingArrows = [];
    this.lootFlashes = [];
    this.ambientSpawnTimer = 0;
  }

  public spawnBurst(
    x: number,
    y: number,
    color: string,
    count = 6,
    speedMin = 40,
    speedMax = 140,
    size = 4,
    life = 0.32,
    additive = false
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size,
        color,
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life,
        gravity: 0,
        additive,
      });
    }
  }

  public spawnLootFlash(x: number, y: number, color: string): void {
    this.lootFlashes.push({
      x,
      y,
      color,
      life: 0.55,
      maxLife: 0.55,
    });
  }

  public spawnDamageNumber(x: number, y: number, amount: number, color = '#ffffff', big = false): void {
    if (this.damageNumbers.length > 95) {
      this.damageNumbers.shift();
    }
    this.damageNumbers.push({
      x: x + (Math.random() * 14 - 7),
      y: y - 16,
      vy: -38,
      text: `${Math.max(1, Math.round(amount))}`,
      color,
      life: 0.65,
      maxLife: 0.65,
      scale: big ? 1.25 : 1,
    });
  }

  public spawnTextPop(x: number, y: number, text: string, color: string): void {
    this.damageNumbers.push({
      x,
      y: y - 24,
      vy: -34,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
      scale: 1.15,
    });
  }

  public spawnLightningChain(points: Vec2[], color = '#38bdf8'): void {
    if (points.length < 2) return;
    this.lightningBolts.push({
      points,
      life: 0.24,
      maxLife: 0.24,
      color,
    });
  }

  public spawnRing(
    x: number,
    y: number,
    startRadius: number,
    endRadius: number,
    color: string,
    duration = 0.3,
    fillColor?: string,
    additive = false
  ): void {
    this.rings.push({
      x,
      y,
      startRadius,
      endRadius,
      color,
      fillColor,
      life: duration,
      maxLife: duration,
      additive,
    });
  }

  public spawnArrowVolley(centerX: number, centerY: number, radius: number, arrowCount = 14): void {
    for (let i = 0; i < arrowCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radius;
      const tx = centerX + Math.cos(angle) * dist;
      const ty = centerY + Math.sin(angle) * dist;
      this.fallingArrows.push({
        targetX: tx,
        targetY: ty,
        startX: tx + 36,
        startY: ty - 165 - Math.random() * 45,
        progress: -Math.random() * 0.28,
        speed: 4.8 + Math.random() * 1.4,
      });
    }
  }

  public update(dt: number, camera?: Camera, biome?: BiomeType): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }

    for (let i = this.ambientMotes.length - 1; i >= 0; i--) {
      const m = this.ambientMotes[i];
      if (!m) continue;
      m.life -= dt;
      if (m.life <= 0) {
        this.ambientMotes.splice(i, 1);
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }

    if (camera && biome) {
      this.ambientSpawnTimer -= dt;
      if (this.ambientSpawnTimer <= 0 && this.ambientMotes.length < this.maxAmbient) {
        this.ambientSpawnTimer = 0.08;
        this.spawnBiomeAmbientMote(camera, biome);
      }
    }

    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const d = this.damageNumbers[i];
      if (!d) continue;
      d.life -= dt;
      if (d.life <= 0) {
        this.damageNumbers.splice(i, 1);
        continue;
      }
      d.y += d.vy * dt;
      d.vy *= 0.94;
    }

    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const b = this.lightningBolts[i];
      if (!b) continue;
      b.life -= dt;
      if (b.life <= 0) {
        this.lightningBolts.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r) continue;
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.fallingArrows.length - 1; i >= 0; i--) {
      const a = this.fallingArrows[i];
      if (!a) continue;
      a.progress += a.speed * dt;
      if (a.progress >= 1.15) {
        this.fallingArrows.splice(i, 1);
      }
    }

    for (let i = this.lootFlashes.length - 1; i >= 0; i--) {
      const f = this.lootFlashes[i];
      if (!f) continue;
      f.life -= dt;
      if (f.life <= 0) {
        this.lootFlashes.splice(i, 1);
      }
    }
  }

  public renderGroundEffects(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const t = 1 - r.life / r.maxLife;
      const radius = r.startRadius + (r.endRadius - r.startRadius) * t;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      if (r.additive) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = alpha;
      if (r.fillColor) {
        ctx.fillStyle = r.fillColor;
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  public renderTopEffects(ctx: CanvasRenderingContext2D, showDamageNumbers: boolean): void {
    // Particules d'ambiance par biome
    for (const m of this.ambientMotes) {
      const progress = 1 - m.life / m.maxLife;
      const fade = progress < 0.2 ? progress / 0.2 : Math.max(0, (1 - progress) / 0.8);
      ctx.save();
      if (m.additive) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = m.alpha * fade;
      ctx.fillStyle = m.color;
      const s = Math.max(2, Math.round(m.size));
      ctx.fillRect(Math.round(m.x), Math.round(m.y), s, s);
      ctx.restore();
    }

    // Flash lumineux de loot (Loot Filter PoE)
    for (const f of this.lootFlashes) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.85;
      const w = 10 + (1 - alpha) * 24;
      const grad = ctx.createLinearGradient(f.x, f.y, f.x, f.y - 240);
      grad.addColorStop(0, f.color);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.round(f.x - w / 2), Math.round(f.y - 240), Math.round(w), 240);
      ctx.restore();
    }

    // Particules pixelisées carrées (normal + additif)
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      if (p.additive) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const s = Math.max(2, Math.round(p.size));
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      ctx.restore();
    }

    // Flèches de Rain of Arrows
    for (const a of this.fallingArrows) {
      if (a.progress < 0) continue;
      const clamped = Math.min(1, a.progress);
      const x = a.startX + (a.targetX - a.startX) * clamped;
      const y = a.startY + (a.targetY - a.startY) * clamped;
      const alpha = a.progress > 1 ? Math.max(0, 1 - (a.progress - 1) / 0.15) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#d6e8ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 4, y - 16);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = '#7dffb3';
      ctx.fillRect(Math.round(x - 2), Math.round(y - 2), 4, 4);
      ctx.restore();
    }

    // Éclairs d'Arc & Herald of Thunder (rendu additif lumineux)
    for (const bolt of this.lightningBolts) {
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;

      ctx.strokeStyle = bolt.color;
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      this.traceJaggedPath(ctx, bolt.points);
      ctx.stroke();

      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 2.2;
      this.traceJaggedPath(ctx, bolt.points);
      ctx.stroke();
      ctx.restore();
    }

    // Nombres de dégâts flottants
    if (showDamageNumbers) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const d of this.damageNumbers) {
        const alpha = Math.min(1, (d.life / d.maxLife) * 1.6);
        ctx.globalAlpha = Math.max(0, alpha);
        const fontSize = Math.round(13 * d.scale);
        ctx.font = `900 ${fontSize}px system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#090b10';
        ctx.strokeText(d.text, Math.round(d.x), Math.round(d.y));
        ctx.fillStyle = d.color;
        ctx.fillText(d.text, Math.round(d.x), Math.round(d.y));
      }
      ctx.restore();
    }
  }

  private spawnBiomeAmbientMote(camera: Camera, biome: BiomeType): void {
    const x = camera.x + (Math.random() - 0.5) * (camera.viewportWidth + 120);
    const y = camera.y + (Math.random() - 0.5) * (camera.viewportHeight + 120);

    if (biome === 'forest') {
      // Spores lumineuses vertes / dorées qui flottent doucement
      this.ambientMotes.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 14,
        vy: -12 - Math.random() * 14,
        size: 3,
        color: Math.random() < 0.65 ? '#a3e635' : '#fde047',
        alpha: 0.45,
        life: 2.8,
        maxLife: 2.8,
        additive: true,
      });
    } else if (biome === 'desert') {
      // Grains de sable balayés par le vent
      this.ambientMotes.push({
        x: camera.x - camera.viewportWidth * 0.55,
        y,
        vx: 95 + Math.random() * 65,
        vy: 14 + Math.random() * 16,
        size: 2.5,
        color: '#e6d3a7',
        alpha: 0.35,
        life: 2.2,
        maxLife: 2.2,
        additive: false,
      });
    } else if (biome === 'corrupted') {
      // Braises cramoisies ascendantes
      this.ambientMotes.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 20,
        vy: -28 - Math.random() * 24,
        size: 3,
        color: Math.random() < 0.5 ? '#fb7185' : '#f97316',
        alpha: 0.65,
        life: 2.2,
        maxLife: 2.2,
        additive: true,
      });
    } else {
      // Cendres / flocons pâles des Crêtes
      this.ambientMotes.push({
        x,
        y: camera.y - camera.viewportHeight * 0.55,
        vx: -18 - Math.random() * 16,
        vy: 28 + Math.random() * 22,
        size: 2.5,
        color: '#cbd5e1',
        alpha: 0.38,
        life: 3.0,
        maxLife: 3.0,
        additive: false,
      });
    }
  }

  private traceJaggedPath(ctx: CanvasRenderingContext2D, points: Vec2[]): void {
    ctx.beginPath();
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (!a || !b) continue;
      if (i === 0) ctx.moveTo(a.x, a.y);

      const segments = 4;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      for (let s = 1; s < segments; s++) {
        const t = s / segments;
        const jitter = Math.sin(i * 19 + s * 37 + Math.random() * 6) * 8;
        ctx.lineTo(a.x + dx * t + nx * jitter, a.y + dy * t + ny * jitter);
      }
      ctx.lineTo(b.x, b.y);
    }
  }
}
