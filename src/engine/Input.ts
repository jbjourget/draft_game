import type { Vec2 } from './types';

export class Input {
  private readonly keysDown = new Set<string>();
  private readonly mousePos: Vec2 = { x: 0, y: 0 };
  private leftMouseDown = false;
  private leftMouseJustPressed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  public getMoveVector(): Vec2 {
    let dx = 0;
    let dy = 0;

    if (this.isUp()) dy -= 1;
    if (this.isDown()) dy += 1;
    if (this.isLeft()) dx -= 1;
    if (this.isRight()) dx += 1;

    if (dx !== 0 && dy !== 0) {
      const length = Math.hypot(dx, dy);
      dx /= length;
      dy /= length;
    }

    return { x: dx, y: dy };
  }

  public getMouseScreenPosition(): Vec2 {
    return { x: this.mousePos.x, y: this.mousePos.y };
  }

  public isFiring(): boolean {
    return this.leftMouseDown || this.leftMouseJustPressed;
  }

  public endFrame(): void {
    this.leftMouseJustPressed = false;
  }

  public reset(): void {
    this.keysDown.clear();
    this.leftMouseDown = false;
    this.leftMouseJustPressed = false;
  }

  private isUp(): boolean {
    return this.keysDown.has('z') || this.keysDown.has('w') || this.keysDown.has('arrowup');
  }

  private isDown(): boolean {
    return this.keysDown.has('s') || this.keysDown.has('arrowdown');
  }

  private isLeft(): boolean {
    return this.keysDown.has('q') || this.keysDown.has('a') || this.keysDown.has('arrowleft');
  }

  private isRight(): boolean {
    return this.keysDown.has('d') || this.keysDown.has('arrowright');
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.keysDown.add(event.key.toLowerCase());
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keysDown.delete(event.key.toLowerCase());
  };

  private readonly onBlur = (): void => {
    this.reset();
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.mousePos.x = event.clientX - rect.left;
    this.mousePos.y = event.clientY - rect.top;
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    window.focus();
    if (event.button === 0) {
      const rect = this.canvas.getBoundingClientRect();
      this.mousePos.x = event.clientX - rect.left;
      this.mousePos.y = event.clientY - rect.top;
      this.leftMouseDown = true;
      this.leftMouseJustPressed = true;
    }
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (event.button === 0) {
      this.leftMouseDown = false;
    }
  };
}
