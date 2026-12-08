import type { Vec2 } from '../engine/types';

export class Arena {
  public readonly width: number;
  public readonly height: number;
  private readonly gridSize = 64;

  constructor(width = 1400, height = 1000) {
    this.width = width;
    this.height = height;
  }

  public getCenter(): Vec2 {
    return {
      x: this.width / 2,
      y: this.height / 2,
    };
  }

  public clampPosition(pos: Vec2, radius: number): Vec2 {
    return {
      x: Math.max(radius, Math.min(this.width - radius, pos.x)),
      y: Math.max(radius, Math.min(this.height - radius, pos.y)),
    };
  }

  public containsPoint(pos: Vec2, margin = 0): boolean {
    return (
      pos.x >= -margin &&
      pos.x <= this.width + margin &&
      pos.y >= -margin &&
      pos.y <= this.height + margin
    );
  }

  public getRandomEdgePosition(inset = 18): Vec2 {
    const perimeter = 2 * (this.width + this.height);
    const dist = Math.random() * perimeter;

    if (dist < this.width) {
      // Bord supérieur
      return { x: dist, y: inset };
    }
    if (dist < this.width + this.height) {
      // Bord droit
      return { x: this.width - inset, y: dist - this.width };
    }
    if (dist < 2 * this.width + this.height) {
      // Bord inférieur
      return { x: dist - (this.width + this.height), y: this.height - inset };
    }
    // Bord gauche
    return { x: inset, y: dist - (2 * this.width + this.height) };
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Sol de l'arène
    ctx.fillStyle = '#1b2230';
    ctx.fillRect(0, 0, this.width, this.height);

    // Grille géométrique pour bien percevoir le mouvement de la caméra
    ctx.strokeStyle = '#263042';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = this.gridSize; x < this.width; x += this.gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = this.gridSize; y < this.height; y += this.gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();

    // Repère central discret
    const cx = this.width / 2;
    const cy = this.height / 2;
    ctx.strokeStyle = '#33415c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();

    // Bordure nette à fort contraste
    ctx.strokeStyle = '#6b82a8';
    ctx.lineWidth = 6;
    ctx.strokeRect(0, 0, this.width, this.height);
  }
}
