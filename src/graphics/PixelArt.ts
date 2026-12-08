export type Palette = Record<string, string>;

export function bakeSprite(grid: readonly string[], palette: Palette, scale = 1): HTMLCanvasElement {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible de créer le contexte offscreen pour le sprite');
  }
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < height; y++) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (!ch || ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }

  return canvas;
}

export function bakeTintedSprite(
  source: HTMLCanvasElement,
  tintColor: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible de créer le contexte offscreen teinté');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = tintColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  scale: number,
  flipX = false,
  anchorX = 0.5,
  anchorY = 0.85
): void {
  const drawW = sprite.width * scale;
  const drawH = sprite.height * scale;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  if (flipX) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(
    sprite,
    Math.round(-drawW * anchorX),
    Math.round(-drawH * anchorY),
    drawW,
    drawH
  );
  ctx.restore();
}
