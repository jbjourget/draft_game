import type { Vec2 } from './types';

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
}

interface FallingArrow {
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  progress: number;
  speed: number;
}

export class EffectsSystem {
  private particles: Particle[] = [];
  private damageNumbers: DamageNumber[] = [];
  private lightningBolts: LightningBolt[] = [];
  private rings: ShockwaveRing[] = [];
  private fallingArrows: FallingArrow[] = [];

  private readonly maxParticles = 260;

  public reset(): void {
    this.particles = [];
    this.damageNumbers = [];
    this.lightningBolts = [];
    this.rings = [];
    this.fallingArrows = [];
  }

  public spawnBurst(
    x: number,
    y: number,
    color: string,
    count = 6,
    speedMin = 40,
    speedMax = 140,
    size = 4,
    life = 0.32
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
      });
    }
  }

  public spawnDamageNumber(x: number, y: number, amount: number, color = '#ffffff', big = false): void {
    if (this.damageNumbers.length > 90) {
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
      vy: -32,
      text,
      color,
      life: 1.0,
      maxLife: 1.0,
      scale: 1.15,
    });
  }

  public spawnLightningChain(points: Vec2[]): void {
    if (points.length < 2) return;
    this.lightningBolts.push({
      points,
      life: 0.22,
      maxLife: 0.22,
    });
  }

  public spawnRing(
    x: number,
    y: number,
    startRadius: number,
    endRadius: number,
    color: string,
    duration = 0.3,
    fillColor?: string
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

  public update(dt: number): void {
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
  }

  public renderGroundEffects(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const t = 1 - r.life / r.maxLife;
      const radius = r.startRadius + (r.endRadius - r.startRadius) * t;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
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
    // Particules pixelisées carrées
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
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

      // Pointe verte/émeraude PoE Ranger
      ctx.fillStyle = '#7dffb3';
      ctx.fillRect(Math.round(x - 2), Math.round(y - 2), 4, 4);
      ctx.restore();
    }

    // Éclairs d'Arc (chaîne de foudre)
    for (const bolt of this.lightningBolts) {
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;

      // Halo cyan externe
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      this.traceJaggedPath(ctx, bolt.points);
      ctx.stroke();

      // Cœur blanc électrique
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 2;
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
        const jitter = (Math.sin(i * 19 + s * 37 + Math.random() * 6) * 8);
        ctx.lineTo(a.x + dx * t + nx * jitter, a.y + dy * t + ny * jitter);
      }
      ctx.lineTo(b.x, b.y);
    }
  }
}
