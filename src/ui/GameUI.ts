export class GameUI {
  private readonly overlayEl: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly restartBtn: HTMLButtonElement;

  constructor(onRestart: () => void) {
    const overlay = document.getElementById('gameover-overlay');
    const stats = document.getElementById('gameover-stats');
    const button = document.getElementById('restart-btn');

    if (!overlay || !stats || !(button instanceof HTMLButtonElement)) {
      throw new Error('Éléments UI manquants dans index.html');
    }

    this.overlayEl = overlay;
    this.statsEl = stats;
    this.restartBtn = button;

    this.restartBtn.addEventListener('click', () => {
      onRestart();
    });
  }

  public showGameOver(kills: number): void {
    this.statsEl.textContent = `Ennemis éliminés : ${kills}`;
    this.overlayEl.classList.remove('hidden');
  }

  public hideGameOver(): void {
    this.overlayEl.classList.add('hidden');
  }

  public renderHud(ctx: CanvasRenderingContext2D, hp: number, maxHp: number, kills: number): void {
    ctx.save();

    const panelX = 20;
    const panelY = 20;
    const barWidth = 220;
    const barHeight = 24;
    const infoText = `Éliminations : ${kills}  •  ZQSD / WASD + Clic gauche`;

    ctx.font = '13px system-ui, sans-serif';
    const textWidth = ctx.measureText(infoText).width;
    const contentWidth = Math.max(barWidth, Math.ceil(textWidth));

    // Fond du panneau HUD
    ctx.fillStyle = 'rgba(13, 17, 23, 0.85)';
    ctx.strokeStyle = '#30363d';
    ctx.lineWidth = 2;
    ctx.fillRect(panelX - 10, panelY - 10, contentWidth + 20, 74);
    ctx.strokeRect(panelX - 10, panelY - 10, contentWidth + 20, 74);

    // Fond de la barre de PV
    ctx.fillStyle = '#2d1b20';
    ctx.fillRect(panelX, panelY, barWidth, barHeight);

    // Remplissage de la barre de PV
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    ctx.fillStyle = ratio > 0.4 ? '#2ea043' : '#e63946';
    ctx.fillRect(panelX, panelY, barWidth * ratio, barHeight);

    // Bordure de la barre
    ctx.strokeStyle = '#f0f6fc';
    ctx.lineWidth = 2;
    ctx.strokeRect(panelX, panelY, barWidth, barHeight);

    // Texte des PV
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`PV : ${hp} / ${maxHp}`, panelX + 10, panelY + barHeight / 2);

    // Compteur d'éliminations et rappel discret des contrôles
    ctx.fillStyle = '#c9d1d9';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(infoText, panelX, panelY + 44);

    ctx.restore();
  }
}
