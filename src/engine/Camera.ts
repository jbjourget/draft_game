import type { Vec2 } from './types';

export class Camera {
  public x = 0;
  public y = 0;
  public viewportWidth = 800;
  public viewportHeight = 600;

  private shakeMagnitude = 0;
  private shakeTimer = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  public resize(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  public centerOn(target: Vec2, worldWidth?: number, worldHeight?: number): void {
    let tx = target.x;
    let ty = target.y;

    if (worldWidth !== undefined && worldHeight !== undefined) {
      const halfW = this.viewportWidth / 2;
      const halfH = this.viewportHeight / 2;
      if (worldWidth > this.viewportWidth) {
        tx = Math.max(halfW - 40, Math.min(worldWidth - halfW + 40, tx));
      } else {
        tx = worldWidth / 2;
      }
      if (worldHeight > this.viewportHeight) {
        ty = Math.max(halfH - 40, Math.min(worldHeight - halfH + 40, ty));
      } else {
        ty = worldHeight / 2;
      }
    }

    this.x = Math.round(tx);
    this.y = Math.round(ty);
  }

  public triggerShake(magnitude: number, duration = 0.14): void {
    if (magnitude >= this.shakeMagnitude) {
      this.shakeMagnitude = magnitude;
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }
  }

  public update(dt: number, shakeEnabled: boolean): void {
    if (!shakeEnabled || this.shakeTimer <= 0) {
      this.shakeTimer = 0;
      this.shakeMagnitude = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      return;
    }

    this.shakeTimer -= dt;
    const strength = this.shakeMagnitude * Math.max(0, this.shakeTimer / 0.14);
    this.shakeOffsetX = Math.round((Math.random() * 2 - 1) * strength);
    this.shakeOffsetY = Math.round((Math.random() * 2 - 1) * strength);
  }

  public applyTransform(ctx: CanvasRenderingContext2D): void {
    const offsetX = Math.round(this.viewportWidth / 2 - this.x + this.shakeOffsetX);
    const offsetY = Math.round(this.viewportHeight / 2 - this.y + this.shakeOffsetY);
    ctx.translate(offsetX, offsetY);
  }

  public screenToWorld(screenPos: Vec2): Vec2 {
    return {
      x: screenPos.x - this.viewportWidth / 2 + this.x,
      y: screenPos.y - this.viewportHeight / 2 + this.y,
    };
  }

  public isVisible(x: number, y: number, margin = 80): boolean {
    const halfW = this.viewportWidth / 2 + margin;
    const halfH = this.viewportHeight / 2 + margin;
    return Math.abs(x - this.x) <= halfW && Math.abs(y - this.y) <= halfH;
  }
}
