import type { GameSettings, SkillId, UpgradeChoice } from '../engine/types';
import type { Enemy } from '../entities/Enemy';
import type { Pickup } from '../entities/Pickup';
import type { Player } from '../entities/Player';
import type { SpriteBank } from '../graphics/Sprites';
import type { SkillHudSlot } from '../skills/SkillSystem';
import type { AtlasMap } from '../world/AtlasMap';

export interface HudSnapshot {
  player: Player;
  kills: number;
  elapsedSeconds: number;
  wave: number;
  biomeLabel: string;
  skillSlots: SkillHudSlot[];
  world: AtlasMap;
  enemies: Enemy[];
  pickups: Pickup[];
  settings: GameSettings;
}

export interface GameUICallbacks {
  onRestart: () => void;
  onResume: () => void;
  onTogglePause: () => void;
  onChooseUpgrade: (index: number) => void;
  onSettingsChanged: (settings: GameSettings) => void;
}

interface ToastMessage {
  title: string;
  subtitle: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export class GameUI {
  private readonly pauseTriggerBtn: HTMLButtonElement;
  private readonly levelUpOverlay: HTMLElement;
  private readonly levelUpTitle: HTMLElement;
  private readonly levelUpCards: HTMLElement;

  private readonly pauseOverlay: HTMLElement;
  private readonly pauseStatsEl: HTMLElement;
  private readonly pauseSkillsEl: HTMLElement;
  private readonly resumeBtn: HTMLButtonElement;
  private readonly pauseRestartBtn: HTMLButtonElement;

  private readonly aimModeSelect: HTMLSelectElement;
  private readonly sfxCheckbox: HTMLInputElement;
  private readonly volumeRange: HTMLInputElement;
  private readonly dmgNumsCheckbox: HTMLInputElement;
  private readonly shakeCheckbox: HTMLInputElement;
  private readonly minimapCheckbox: HTMLInputElement;

  private readonly gameOverOverlay: HTMLElement;
  private readonly gameOverStatsEl: HTMLElement;
  private readonly gameOverBuildEl: HTMLElement;
  private readonly restartBtn: HTMLButtonElement;

  private toast: ToastMessage | null = null;

  constructor(
    private readonly sprites: SpriteBank,
    initialSettings: GameSettings,
    private readonly callbacks: GameUICallbacks
  ) {
    this.pauseTriggerBtn = this.requireElement<HTMLButtonElement>('pause-trigger-btn');
    this.levelUpOverlay = this.requireElement<HTMLElement>('levelup-overlay');
    this.levelUpTitle = this.requireElement<HTMLElement>('levelup-title');
    this.levelUpCards = this.requireElement<HTMLElement>('levelup-cards');

    this.pauseOverlay = this.requireElement<HTMLElement>('pause-overlay');
    this.pauseStatsEl = this.requireElement<HTMLElement>('pause-stats');
    this.pauseSkillsEl = this.requireElement<HTMLElement>('pause-skills');
    this.resumeBtn = this.requireElement<HTMLButtonElement>('resume-btn');
    this.pauseRestartBtn = this.requireElement<HTMLButtonElement>('pause-restart-btn');

    this.aimModeSelect = this.requireElement<HTMLSelectElement>('setting-aim-mode');
    this.sfxCheckbox = this.requireElement<HTMLInputElement>('setting-sfx');
    this.volumeRange = this.requireElement<HTMLInputElement>('setting-volume');
    this.dmgNumsCheckbox = this.requireElement<HTMLInputElement>('setting-damage-numbers');
    this.shakeCheckbox = this.requireElement<HTMLInputElement>('setting-screen-shake');
    this.minimapCheckbox = this.requireElement<HTMLInputElement>('setting-minimap');

    this.gameOverOverlay = this.requireElement<HTMLElement>('gameover-overlay');
    this.gameOverStatsEl = this.requireElement<HTMLElement>('gameover-stats');
    this.gameOverBuildEl = this.requireElement<HTMLElement>('gameover-build');
    this.restartBtn = this.requireElement<HTMLButtonElement>('restart-btn');

    this.syncSettingsControls(initialSettings);
    this.bindEvents();
  }

  public showToast(title: string, subtitle: string, color = '#f6d38b', duration = 2.6): void {
    this.toast = {
      title,
      subtitle,
      color,
      timer: duration,
      maxTimer: duration,
    };
  }

  public update(dt: number): void {
    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) {
        this.toast = null;
      }
    }
  }

  public showLevelUp(level: number, choices: UpgradeChoice[]): void {
    this.levelUpTitle.textContent = `Niveau ${level} atteint`;
    this.levelUpCards.innerHTML = '';

    choices.forEach((choice, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `upgrade-card${choice.isNew ? ' is-new' : ''}`;
      card.addEventListener('click', () => this.callbacks.onChooseUpgrade(index));

      const hotkey = document.createElement('span');
      hotkey.className = 'card-hotkey';
      hotkey.textContent = `${index + 1}`;

      const tag = document.createElement('span');
      tag.className = `card-tag${choice.isNew ? ' tag-new' : ''}`;
      tag.textContent = choice.badgeText;

      const icon = document.createElement('img');
      icon.className = 'card-icon';
      icon.src = choice.iconDataUrl;
      icon.alt = choice.title;

      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = choice.title;

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = choice.description;

      const effect = document.createElement('div');
      effect.className = 'card-effect';
      effect.textContent = choice.effectText;

      card.append(hotkey, tag, icon, title, desc, effect);
      this.levelUpCards.appendChild(card);
    });

    this.levelUpOverlay.classList.remove('hidden');
  }

  public hideLevelUp(): void {
    this.levelUpOverlay.classList.add('hidden');
  }

  public showPause(
    player: Player,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string }>,
    elapsedSeconds: number,
    kills: number
  ): void {
    this.pauseStatsEl.innerHTML = '';
    const rows: Array<[string, string]> = [
      ['Niveau', `${player.level}`],
      ['Points de vie', `${Math.ceil(player.hp)} / ${player.maxHp}`],
      ['Temps survécu', this.formatTime(elapsedSeconds)],
      ['Monstres vaincus', `${kills}`],
      ['Dégâts d\'attaque', `${Math.round(player.getDamageMultiplier() * 100)}%`],
      ['Vitesse d\'attaque', `${Math.round(player.getAttackSpeedMultiplier() * 100)}%`],
      ['Vitesse de déplacement', `${Math.round((1 + player.moveSpeedBonus) * 100)}%`],
      [
        'Reliques trouvées',
        `${player.relics.move_speed + player.relics.attack_speed + player.relics.attack_damage}`,
      ],
    ];

    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.className = 'stat-row';
      const span = document.createElement('span');
      span.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = value;
      row.append(span, strong);
      this.pauseStatsEl.appendChild(row);
    }

    this.renderSkillPills(this.pauseSkillsEl, unlockedSkills);
    this.pauseOverlay.classList.remove('hidden');
  }

  public hidePause(): void {
    this.pauseOverlay.classList.add('hidden');
  }

  public showGameOver(
    player: Player,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string }>,
    elapsedSeconds: number,
    kills: number
  ): void {
    this.hideLevelUp();
    this.hidePause();
    this.gameOverStatsEl.innerHTML = '';

    const cards: Array<[string, string]> = [
      ['Temps survécu', this.formatTime(elapsedSeconds)],
      ['Niveau atteint', `Niv. ${player.level}`],
      ['Ennemis éliminés', `${kills}`],
      [
        'Reliques ramassées',
        `${player.relics.move_speed + player.relics.attack_speed + player.relics.attack_damage}`,
      ],
    ];

    for (const [label, val] of cards) {
      const box = document.createElement('div');
      box.className = 'gameover-stat-card';
      const s = document.createElement('span');
      s.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = val;
      box.append(s, strong);
      this.gameOverStatsEl.appendChild(box);
    }

    this.renderSkillPills(this.gameOverBuildEl, unlockedSkills);
    this.gameOverOverlay.classList.remove('hidden');
  }

  public hideAllModals(): void {
    this.levelUpOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameOverOverlay.classList.add('hidden');
  }

  public renderHud(ctx: CanvasRenderingContext2D, snap: HudSnapshot): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    this.renderTopLeftPanel(ctx, snap.player);
    this.renderTopCenterTimer(ctx, w, snap.elapsedSeconds, snap.biomeLabel, snap.wave, snap.kills);
    if (snap.settings.showMinimap && w >= 520) {
      this.renderMinimap(ctx, w, snap);
    }
    this.renderSkillHotbar(ctx, w, h, snap.skillSlots);

    if (this.toast) {
      this.renderToast(ctx, w, this.toast);
    }

    ctx.restore();
  }

  private renderTopLeftPanel(ctx: CanvasRenderingContext2D, player: Player): void {
    const x = 14;
    const y = 14;
    const barW = 196;

    // Cadre sombre inspiré PoE + lisibilité Pokémon Survivor
    ctx.fillStyle = 'rgba(13, 17, 23, 0.84)';
    ctx.strokeStyle = '#6b563a';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, barW + 20, 88);
    ctx.strokeRect(x, y, barW + 20, 88);

    // Nom & Niveau
    ctx.fillStyle = '#f6ead2';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(`Corgi`, x + 10, y + 7);

    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'right';
    ctx.fillText(`Niv. ${player.level}`, x + barW + 10, y + 7);
    ctx.textAlign = 'left';

    // Barre de PV
    const hpY = y + 26;
    const hpH = 16;
    const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));
    ctx.fillStyle = '#2d151b';
    ctx.fillRect(x + 10, hpY, barW, hpH);
    ctx.fillStyle = hpRatio > 0.35 ? '#e03e52' : '#ff1e38';
    ctx.fillRect(x + 10, hpY, Math.round(barW * hpRatio), hpH);
    ctx.strokeStyle = '#141115';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 10, hpY, barW, hpH);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.ceil(player.hp)} / ${player.maxHp}`, x + 10 + barW / 2, hpY + hpH / 2 + 0.5);

    // Barre d'XP
    const xpY = hpY + 21;
    const xpH = 10;
    const xpRatio = Math.max(0, Math.min(1, player.xp / player.xpToNext));
    ctx.fillStyle = '#152232';
    ctx.fillRect(x + 10, xpY, barW, xpH);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + 10, xpY, Math.round(barW * xpRatio), xpH);
    ctx.strokeStyle = '#0f172a';
    ctx.strokeRect(x + 10, xpY, barW, xpH);

    // Ligne des bonus de reliques cumulés
    const relY = xpY + 15;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 11px system-ui, sans-serif';
    const spdPct = Math.round(player.moveSpeedBonus * 100);
    const atkPct = Math.round(player.attackSpeedBonus * 100);
    const dmgPct = Math.round(player.damageBonus * 100);

    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`VIT +${spdPct}%`, x + 10, relY);
    ctx.fillStyle = '#5eead4';
    ctx.fillText(`CAD +${atkPct}%`, x + 76, relY);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`DÉG +${dmgPct}%`, x + 144, relY);
  }

  private renderTopCenterTimer(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    elapsedSeconds: number,
    biomeLabel: string,
    wave: number,
    kills: number
  ): void {
    const cx = Math.round(canvasWidth / 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Chrono principal façon image_2
    const timeText = this.formatTime(elapsedSeconds);
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.9)';
    ctx.strokeText(timeText, cx, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(timeText, cx, 12);

    // Sous-titre Zone • Vague • Éliminations
    const sub = `${biomeLabel.toUpperCase()}  •  VAGUE ${wave}  •  ${kills} TUÉS`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeText(sub, cx, 40);
    ctx.fillStyle = '#d4c8ae';
    ctx.fillText(sub, cx, 40);
  }

  private renderMinimap(ctx: CanvasRenderingContext2D, canvasWidth: number, snap: HudSnapshot): void {
    const mapCanvas = snap.world.getMinimapCanvas();
    const size = 128;
    const mx = canvasWidth - size - 16;
    const my = 52;

    ctx.fillStyle = 'rgba(10, 13, 18, 0.86)';
    ctx.fillRect(mx - 3, my - 3, size + 6, size + 6);
    ctx.drawImage(mapCanvas, mx, my, size, size);

    ctx.strokeStyle = '#755c3c';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx - 2, my - 2, size + 4, size + 4);

    const scaleX = size / snap.world.width;
    const scaleY = size / snap.world.height;

    // Reliques rares au sol (points brillants cyan/doré)
    for (let i = 0; i < snap.pickups.length; i++) {
      const p = snap.pickups[i];
      if (!p || !p.alive || !p.isRelic()) continue;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(Math.round(mx + p.x * scaleX - 2), Math.round(my + p.y * scaleY - 2), 4, 4);
    }

    // Ennemis (points rouges discrets, Élites en doré plus gros)
    for (let i = 0; i < snap.enemies.length; i++) {
      const e = snap.enemies[i];
      if (!e || !e.alive) continue;
      if (e.isElite) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(Math.round(mx + e.x * scaleX - 2.5), Math.round(my + e.y * scaleY - 2.5), 5, 5);
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.fillRect(Math.round(mx + e.x * scaleX - 1), Math.round(my + e.y * scaleY - 1), 2, 2);
      }
    }

    // Position du Corgi (point blanc bien visible)
    const px = Math.round(mx + snap.player.x * scaleX);
    const py = Math.round(my + snap.player.y * scaleY);
    ctx.fillStyle = '#090b10';
    ctx.fillRect(px - 3, py - 3, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 2, py - 2, 4, 4);
  }

  private renderSkillHotbar(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    slots: SkillHudSlot[]
  ): void {
    const slotCount = 5;
    const slotSize = 46;
    const gap = 8;
    const totalW = slotCount * slotSize + (slotCount - 1) * gap;
    const startX = Math.round((canvasWidth - totalW) / 2);
    const y = canvasHeight - slotSize - 14;

    for (let i = 0; i < slotCount; i++) {
      const sx = startX + i * (slotSize + gap);
      const slot = slots[i];

      ctx.fillStyle = 'rgba(13, 17, 23, 0.86)';
      ctx.fillRect(sx, y, slotSize, slotSize);

      if (slot) {
        const icon = this.sprites.skillIcons[slot.id];
        ctx.drawImage(icon, sx + 5, y + 5, slotSize - 10, slotSize - 10);

        // Balayage vertical de recharge
        if (!slot.active && slot.cooldownRatio > 0.02) {
          const coverH = Math.round((slotSize - 4) * slot.cooldownRatio);
          ctx.fillStyle = 'rgba(8, 11, 16, 0.65)';
          ctx.fillRect(sx + 2, y + 2 + (slotSize - 4 - coverH), slotSize - 4, coverH);
        }

        // Bordure dorée / active
        ctx.strokeStyle = slot.active ? '#38bdf8' : '#b89456';
        ctx.lineWidth = slot.active ? 2.5 : 2;
        ctx.strokeRect(sx, y, slotSize, slotSize);

        // Pastille niveau en bas à droite
        ctx.fillStyle = 'rgba(10, 13, 18, 0.92)';
        ctx.fillRect(sx + slotSize - 18, y + slotSize - 14, 16, 12);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`N${slot.level}`, sx + slotSize - 10, y + slotSize - 8);
      } else {
        ctx.strokeStyle = '#333c4a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx, y, slotSize, slotSize);
      }
    }
  }

  private renderToast(ctx: CanvasRenderingContext2D, canvasWidth: number, toast: ToastMessage): void {
    const alpha = Math.min(1, toast.timer * 2.5, (toast.maxTimer - toast.timer + 0.15) * 4);
    const cx = Math.round(canvasWidth / 2);
    const y = 66;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = 'rgba(15, 19, 27, 0.92)';
    ctx.strokeStyle = toast.color;
    ctx.lineWidth = 2;
    const boxW = 300;
    const boxH = 44;
    ctx.fillRect(cx - boxW / 2, y, boxW, boxH);
    ctx.strokeRect(cx - boxW / 2, y, boxW, boxH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = toast.color;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(toast.title, cx, y + 6);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(toast.subtitle, cx, y + 24);
    ctx.restore();
  }

  private renderSkillPills(
    container: HTMLElement,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string }>
  ): void {
    container.innerHTML = '';
    for (const s of unlockedSkills) {
      const pill = document.createElement('div');
      pill.className = 'skill-pill';
      const img = document.createElement('img');
      img.src = this.sprites.skillIconUrls[s.id];
      img.alt = s.name;
      const text = document.createElement('span');
      text.textContent = `${s.name} Niv.${s.level}`;
      pill.append(img, text);
      container.appendChild(pill);
    }
  }

  private bindEvents(): void {
    this.pauseTriggerBtn.addEventListener('click', () => this.callbacks.onTogglePause());
    this.resumeBtn.addEventListener('click', () => this.callbacks.onResume());
    this.pauseRestartBtn.addEventListener('click', () => this.callbacks.onRestart());
    this.restartBtn.addEventListener('click', () => this.callbacks.onRestart());

    const emitSettings = (): void => {
      const next: GameSettings = {
        aimMode: this.aimModeSelect.value === 'auto' ? 'auto' : 'mouse',
        sfxEnabled: this.sfxCheckbox.checked,
        sfxVolume: Number(this.volumeRange.value) / 100,
        showDamageNumbers: this.dmgNumsCheckbox.checked,
        screenShake: this.shakeCheckbox.checked,
        showMinimap: this.minimapCheckbox.checked,
      };
      this.callbacks.onSettingsChanged(next);
    };

    this.aimModeSelect.addEventListener('change', emitSettings);
    this.sfxCheckbox.addEventListener('change', emitSettings);
    this.volumeRange.addEventListener('input', emitSettings);
    this.dmgNumsCheckbox.addEventListener('change', emitSettings);
    this.shakeCheckbox.addEventListener('change', emitSettings);
    this.minimapCheckbox.addEventListener('change', emitSettings);
  }

  private syncSettingsControls(settings: GameSettings): void {
    this.aimModeSelect.value = settings.aimMode;
    this.sfxCheckbox.checked = settings.sfxEnabled;
    this.volumeRange.value = String(Math.round(settings.sfxVolume * 100));
    this.dmgNumsCheckbox.checked = settings.showDamageNumbers;
    this.shakeCheckbox.checked = settings.screenShake;
    this.minimapCheckbox.checked = settings.showMinimap;
  }

  private formatTime(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  private requireElement<T extends HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Élément UI #${id} manquant dans index.html`);
    }
    return el as T;
  }
}
