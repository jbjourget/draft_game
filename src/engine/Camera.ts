import type { Vec2 } from './types';

export class Camera {
  public x = 0;
  public y = 0;
  public viewportWidth = 800;
  public viewportHeight = 600;

  public resize(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  public centerOn(target: Vec2): void {
    this.x = target.x;
    this.y = target.y;
  }

  public applyTransform(ctx: CanvasRenderingContext2D): void {
    ctx.translate(this.viewportWidth / 2 - this.x, this.viewportHeight / 2 - this.y);
  }

  public screenToWorld(screenPos: Vec2): Vec2 {
    return {
      x: screenPos.x - this.viewportWidth / 2 + this.x,
      y: screenPos.y - this.viewportHeight / 2 + this.y,
    };
  }
}
