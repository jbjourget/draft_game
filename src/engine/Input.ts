import type { Vec2 } from './types';

export interface InputCallbacks {
  onTogglePause: () => void;
  onSelectCardSlot: (index: number) => void;
  onInteract: () => void;
  onDodgeRoll: () => void;
  onUseFlask: () => void;
  onRerollShop: () => void;
  onUserInteraction: () => void;
}

export class Input {
  private readonly keysDown = new Set<string>();
  private readonly mousePos: Vec2 = { x: 0, y: 0 };
  private hasMovedMouse = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: InputCallbacks
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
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
    if (!this.hasMovedMouse) {
      return { x: this.canvas.width / 2 + 120, y: this.canvas.height / 2 };
    }
    return { x: this.mousePos.x, y: this.mousePos.y };
  }

  public reset(): void {
    this.keysDown.clear();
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
    this.callbacks.onUserInteraction();
    const key = event.key.toLowerCase();

    if (
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright' ||
      key === ' '
    ) {
      event.preventDefault();
    }

    if (event.repeat) {
      this.keysDown.add(key);
      return;
    }

    if (key === 'escape' || key === 'p') {
      event.preventDefault();
      this.callbacks.onTogglePause();
      return;
    }

    if (key === ' ') {
      this.callbacks.onDodgeRoll();
      return;
    }

    if (key === 'f') {
      this.callbacks.onUseFlask();
    }

    if (key === 'e') {
      this.callbacks.onInteract();
    }

    if (key === 'r') {
      this.callbacks.onRerollShop();
    }

    if (key === '1' || key === '2' || key === '3' || key === '4' || key === '5') {
      this.callbacks.onSelectCardSlot(Number(key) - 1);
    }

    this.keysDown.add(key);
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
    this.hasMovedMouse = true;
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    window.focus();
    this.callbacks.onUserInteraction();
    const rect = this.canvas.getBoundingClientRect();
    this.mousePos.x = event.clientX - rect.left;
    this.mousePos.y = event.clientY - rect.top;
    this.hasMovedMouse = true;
  };
}
