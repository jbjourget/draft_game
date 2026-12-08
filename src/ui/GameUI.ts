import {
  MAX_UNLOCKED_SKILLS,
  type GameSettings,
  type ShopItem,
  type SkillId,
  type UpgradeChoice,
} from '../engine/types';
import type { Enemy } from '../entities/Enemy';
import type { Pickup } from '../entities/Pickup';
import type { Player } from '../entities/Player';
import type { SpriteBank } from '../graphics/Sprites';
import type { SkillHudSlot } from '../skills/SkillSystem';
import type { AtlasMap, AtlasStructure } from '../world/AtlasMap';

export interface HudSnapshot {
  player: Player;
  kills: number;
  bossesDefeated: number;
  elapsedSeconds: number;
  wave: number;
  biomeLabel: string;
  skillSlots: SkillHudSlot[];
  world: AtlasMap;
  enemies: Enemy[];
  activeBoss: Enemy | null;
  nearestStructure: AtlasStructure | null;
  pickups: Pickup[];
  settings: GameSettings;
}

export interface GameUICallbacks {
  onRestart: () => void;
  onResume: () => void;
  onTogglePause: () => void;
  onSelectStarter: (index: number) => void;
  onChooseUpgrade: (index: number) => void;
  onOpenShop: () => void;
  onBuyShopItem: (index: number) => void;
  onRerollShop: () => void;
  onCloseShop: () => void;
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
  private readonly shopPromptBtn: HTMLButtonElement;

  private readonly starterOverlay: HTMLElement;
  private readonly starterCards: HTMLElement;

  private readonly levelUpOverlay: HTMLElement;
  private readonly levelUpTitle: HTMLElement;
  private readonly levelUpCards: HTMLElement;

  private readonly shopOverlay: HTMLElement;
  private readonly shopTitle: HTMLElement;
  private readonly shopChaosIcon: HTMLImageElement;
  private readonly shopChaosCount: HTMLElement;
  private readonly shopItemsEl: HTMLElement;
  private readonly shopRerollBtn: HTMLButtonElement;
  private readonly shopCloseBtn: HTMLButtonElement;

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
  private globeWavePhase = 0;

  constructor(
    private readonly sprites: SpriteBank,
    initialSettings: GameSettings,
    private readonly callbacks: GameUICallbacks
  ) {
    this.pauseTriggerBtn = this.requireElement<HTMLButtonElement>('pause-trigger-btn');
    this.shopPromptBtn = this.requireElement<HTMLButtonElement>('shop-prompt-btn');

    this.starterOverlay = this.requireElement<HTMLElement>('starter-overlay');
    this.starterCards = this.requireElement<HTMLElement>('starter-cards');

    this.levelUpOverlay = this.requireElement<HTMLElement>('levelup-overlay');
    this.levelUpTitle = this.requireElement<HTMLElement>('levelup-title');
    this.levelUpCards = this.requireElement<HTMLElement>('levelup-cards');

    this.shopOverlay = this.requireElement<HTMLElement>('shop-overlay');
    this.shopTitle = this.requireElement<HTMLElement>('shop-title');
    this.shopChaosIcon = this.requireElement<HTMLImageElement>('shop-chaos-icon');
    this.shopChaosCount = this.requireElement<HTMLElement>('shop-chaos-count');
    this.shopItemsEl = this.requireElement<HTMLElement>('shop-items');
    this.shopRerollBtn = this.requireElement<HTMLButtonElement>('shop-reroll-btn');
    this.shopCloseBtn = this.requireElement<HTMLButtonElement>('shop-close-btn');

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

    this.shopChaosIcon.src = this.sprites.chaosOrbUrl;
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

  public setShopPromptVisible(visible: boolean, structureName?: string): void {
    if (visible && structureName) {
      this.shopPromptBtn.textContent = `Marchand : ${structureName} (E)`;
      this.shopPromptBtn.classList.remove('hidden');
    } else {
      this.shopPromptBtn.classList.add('hidden');
    }
  }

  public update(dt: number): void {
    this.globeWavePhase += dt * 2.8;
    if (this.toast) {
      this.toast.timer -= dt;
      if (this.toast.timer <= 0) {
        this.toast = null;
      }
    }
  }

  public showStarterSelect(choices: UpgradeChoice[]): void {
    this.hideAllModals();
    this.renderChoiceCards(this.starterCards, choices, (i) => this.callbacks.onSelectStarter(i));
    this.starterOverlay.classList.remove('hidden');
  }

  public hideStarterSelect(): void {
    this.starterOverlay.classList.add('hidden');
  }

  public showLevelUp(level: number, choices: UpgradeChoice[]): void {
    this.levelUpTitle.textContent = `Niveau ${level} atteint`;
    this.renderChoiceCards(this.levelUpCards, choices, (i) => this.callbacks.onChooseUpgrade(i));
    this.levelUpOverlay.classList.remove('hidden');
  }

  public hideLevelUp(): void {
    this.levelUpOverlay.classList.add('hidden');
  }

  public showShop(structure: AtlasStructure, items: ShopItem[], chaosOrbs: number): void {
    this.shopTitle.textContent = `Marchand — ${structure.name}`;
    this.shopChaosCount.textContent = `${chaosOrbs}`;
    this.shopRerollBtn.disabled = chaosOrbs < 1;
    this.shopItemsEl.innerHTML = '';

    items.forEach((item, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      const canAfford = chaosOrbs >= item.cost && !item.purchased;
      card.className = `upgrade-card${item.purchased ? ' is-purchased' : ''}`;
      card.disabled = !canAfford;
      card.addEventListener('click', () => this.callbacks.onBuyShopItem(index));

      const costTag = document.createElement('span');
      costTag.className = 'card-tag tag-cost';
      costTag.textContent = item.purchased ? 'ACHETÉ' : `${item.cost} Chaos`;

      const icon = document.createElement('img');
      icon.className = 'card-icon';
      icon.src = item.iconDataUrl;
      icon.alt = item.title;

      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = item.title;

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = item.description;

      const effect = document.createElement('div');
      effect.className = 'card-effect';
      effect.textContent = item.effectText;

      card.append(costTag, icon, title, desc, effect);
      this.shopItemsEl.appendChild(card);
    });

    this.shopOverlay.classList.remove('hidden');
  }

  public hideShop(): void {
    this.shopOverlay.classList.add('hidden');
  }

  public showPause(
    player: Player,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string }>,
    elapsedSeconds: number,
    kills: number,
    bossesDefeated: number
  ): void {
    this.pauseStatsEl.innerHTML = '';
    const rows: Array<[string, string]> = [
      ['Niveau', `${player.level}`],
      ['Points de vie', `${Math.ceil(player.hp)} / ${player.maxHp}`],
      ['Orbes de Chaos', `${player.chaosOrbs}`],
      ['Temps survécu', this.formatTime(elapsedSeconds)],
      ['Monstres / Boss vaincus', `${kills} / ${bossesDefeated}`],
      ["Dégâts d'attaque", `${Math.round(player.getDamageMultiplier() * 100)}%`],
      ["Vitesse d'attaque", `${Math.round(player.getAttackSpeedMultiplier() * 100)}%`],
      ['Vitesse de déplacement', `${Math.round((1 + player.moveSpeedBonus) * 100)}%`],
      ['Rayon aimant XP', `${Math.round((1 + player.magnetBonus) * 100)}%`],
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
    kills: number,
    bossesDefeated: number
  ): void {
    this.hideAllModals();
    this.gameOverStatsEl.innerHTML = '';

    const cards: Array<[string, string]> = [
      ['Temps survécu', this.formatTime(elapsedSeconds)],
      ['Niveau atteint', `Niv. ${player.level}`],
      ['Ennemis éliminés', `${kills}`],
      ['Boss vaincus / Chaos', `${bossesDefeated} / ${player.chaosOrbs}`],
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
    this.starterOverlay.classList.add('hidden');
    this.levelUpOverlay.classList.add('hidden');
    this.shopOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameOverOverlay.classList.add('hidden');
    this.shopPromptBtn.classList.add('hidden');
  }

  public renderHud(ctx: CanvasRenderingContext2D, snap: HudSnapshot): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Chrono, zone & vague en haut au centre + Barre de Boss PoE si un Boss est actif
    this.renderTopCenterTimer(ctx, w, snap.elapsedSeconds, snap.biomeLabel, snap.wave, snap.kills);
    if (snap.activeBoss && snap.activeBoss.alive) {
      this.renderBossHealthBar(ctx, w, snap.activeBoss);
    }

    // 2. Boussole directionnelle vers la prochaine Citadelle / Forteresse / Donjon
    if (snap.nearestStructure && !snap.activeBoss) {
      this.renderStructureCompass(ctx, w, h, snap.player, snap.nearestStructure);
    }

    // 3. Minimap streaming centrée sur le joueur (haut droite)
    if (snap.settings.showMinimap && w >= 520) {
      this.renderStreamingMinimap(ctx, w, snap);
    }

    // 4. UX Path of Exile 2 en bas d'écran :
    //    - Globe de Vie cramoisi en bas à gauche
    //    - 3 slots de sorts au centre
    //    - Médaillon Orbes de Chaos + Reliques en bas à droite
    //    - Barre d'XP dorée segmentée PoE 2 tout en bas
    this.renderPoE2XpBar(ctx, w, h, snap.player);
    this.renderPoE2LifeGlobe(ctx, h, snap.player);
    this.renderPoE2SkillHotbar(ctx, w, h, snap.skillSlots);
    this.renderPoE2ChaosAndStats(ctx, w, h, snap.player);

    if (this.toast) {
      this.renderToast(ctx, w, this.toast, Boolean(snap.activeBoss));
    }

    ctx.restore();
  }

  private renderPoE2LifeGlobe(ctx: CanvasRenderingContext2D, canvasHeight: number, player: Player): void {
    const radius = 48;
    const cx = 66;
    const cy = canvasHeight - 74;
    const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));

    ctx.save();

    // Ombre extérieure
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, radius + 6, 0, Math.PI * 2);
    ctx.fill();

    // Fond sombre du globe de verre
    ctx.fillStyle = '#18090d';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Clip interne pour le liquide cramoisi animé façon PoE 2
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
    ctx.clip();

    const fillTop = cy + radius - hpRatio * (radius * 2);
    const liquidGrad = ctx.createLinearGradient(cx, fillTop, cx, cy + radius);
    liquidGrad.addColorStop(0, '#ef3b4a');
    liquidGrad.addColorStop(0.45, '#b81427');
    liquidGrad.addColorStop(1, '#590812');

    ctx.fillStyle = liquidGrad;
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy + radius);
    for (let x = -radius; x <= radius; x += 6) {
      const wave = hpRatio > 0.02 && hpRatio < 0.99 ? Math.sin(x * 0.08 + this.globeWavePhase) * 2.6 : 0;
      ctx.lineTo(cx + x, fillTop + wave);
    }
    ctx.lineTo(cx + radius, cy + radius);
    ctx.closePath();
    ctx.fill();

    // Ligne lumineuse à la surface du liquide
    if (hpRatio > 0.03 && hpRatio < 0.98) {
      ctx.strokeStyle = 'rgba(255, 180, 185, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = -radius; x <= radius; x += 6) {
        const wave = Math.sin(x * 0.08 + this.globeWavePhase) * 2.6;
        if (x === -radius) ctx.moveTo(cx + x, fillTop + wave);
        else ctx.lineTo(cx + x, fillTop + wave);
      }
      ctx.stroke();
    }

    // Reflet de verre brillant en haut à gauche
    const sheen = ctx.createRadialGradient(cx - 18, cy - 20, 4, cx - 14, cy - 14, 34);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();

    // Cadre ornemental bronze PoE 2
    ctx.strokeStyle = '#382a1a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#c59b52';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
    ctx.stroke();

    // Texte PV net au centre du globe
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(10, 6, 8, 0.92)';
    const hpText = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    ctx.strokeText(hpText, cx, cy);
    ctx.fillStyle = '#fff5f5';
    ctx.fillText(hpText, cx, cy);

    // Pastille Niveau PoE sur le rebord supérieur du globe
    ctx.fillStyle = '#181410';
    ctx.strokeStyle = '#d4a65a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 34, cy - 34, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.fillText(`${player.level}`, cx + 34, cy - 33.5);

    ctx.restore();
  }

  private renderPoE2XpBar(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    player: Player
  ): void {
    const marginX = 174;
    const barW = Math.max(220, canvasWidth - marginX * 2);
    const barH = 14;
    const x = Math.round((canvasWidth - barW) / 2);
    const y = canvasHeight - 20;
    const ratio = Math.max(0, Math.min(1, player.xp / player.xpToNext));

    ctx.save();
    // Fond de la barre d'XP PoE 2
    ctx.fillStyle = 'rgba(12, 14, 18, 0.94)';
    ctx.fillRect(x, y, barW, barH);

    // Remplissage doré / ambre lumineux
    const grad = ctx.createLinearGradient(x, y, x, y + barH);
    grad.addColorStop(0, '#f7d674');
    grad.addColorStop(0.5, '#d49a2a');
    grad.addColorStop(1, '#8c5e14');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 1, y + 1, Math.round((barW - 2) * ratio), barH - 2);

    // 10 segments verticaux iconiques de Path of Exile
    ctx.strokeStyle = 'rgba(15, 13, 10, 0.72)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 10; i++) {
      const sx = Math.round(x + (barW * i) / 10);
      ctx.beginPath();
      ctx.moveTo(sx, y + 1);
      ctx.lineTo(sx, y + barH - 1);
      ctx.stroke();
    }

    // Cadre bronze fin
    ctx.strokeStyle = '#9c7c48';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, barW, barH);

    // Libellé niveau & % centré
    const pct = Math.floor(ratio * 100);
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(10, 10, 12, 0.9)';
    const label = `NIVEAU ${player.level}  •  XP ${pct}%`;
    ctx.strokeText(label, x + barW / 2, y + barH / 2 + 0.5);
    ctx.fillStyle = '#fff9e6';
    ctx.fillText(label, x + barW / 2, y + barH / 2 + 0.5);
    ctx.restore();
  }

  private renderPoE2SkillHotbar(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    slots: SkillHudSlot[]
  ): void {
    const slotCount = MAX_UNLOCKED_SKILLS;
    const slotSize = 52;
    const gap = 10;
    const totalW = slotCount * slotSize + (slotCount - 1) * gap;
    const startX = Math.round((canvasWidth - totalW) / 2);
    const y = canvasHeight - slotSize - 30;

    // Socle sombre PoE sous les 3 compétences
    ctx.fillStyle = 'rgba(13, 16, 22, 0.88)';
    ctx.strokeStyle = '#6b563a';
    ctx.lineWidth = 2;
    ctx.fillRect(startX - 8, y - 6, totalW + 16, slotSize + 12);
    ctx.strokeRect(startX - 8, y - 6, totalW + 16, slotSize + 12);

    for (let i = 0; i < slotCount; i++) {
      const sx = startX + i * (slotSize + gap);
      const slot = slots[i];

      ctx.fillStyle = '#0c0f15';
      ctx.fillRect(sx, y, slotSize, slotSize);

      if (slot) {
        const icon = this.sprites.skillIcons[slot.id];
        ctx.drawImage(icon, sx + 5, y + 5, slotSize - 10, slotSize - 10);

        if (!slot.active && slot.cooldownRatio > 0.02) {
          const coverH = Math.round((slotSize - 4) * slot.cooldownRatio);
          ctx.fillStyle = 'rgba(8, 11, 16, 0.66)';
          ctx.fillRect(sx + 2, y + 2 + (slotSize - 4 - coverH), slotSize - 4, coverH);
        }

        ctx.strokeStyle = slot.active ? '#38bdf8' : '#c99c52';
        ctx.lineWidth = slot.active ? 2.5 : 2;
        ctx.strokeRect(sx, y, slotSize, slotSize);

        ctx.fillStyle = 'rgba(10, 13, 18, 0.94)';
        ctx.fillRect(sx + slotSize - 20, y + slotSize - 15, 18, 13);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`N${slot.level}`, sx + slotSize - 11, y + slotSize - 8.5);
      } else {
        ctx.strokeStyle = '#363f4e';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx, y, slotSize, slotSize);
      }
    }
  }

  private renderPoE2ChaosAndStats(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    player: Player
  ): void {
    const boxW = 148;
    const boxH = 82;
    const x = canvasWidth - boxW - 14;
    const y = canvasHeight - boxH - 28;

    ctx.save();
    ctx.fillStyle = 'rgba(14, 17, 23, 0.9)';
    ctx.strokeStyle = '#8c6d46';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, boxW, boxH);
    ctx.strokeRect(x, y, boxW, boxH);

    // Orbes de Chaos (icône pixel + compteur)
    const orbSprite = this.sprites.pickups.chaos_orb;
    ctx.drawImage(orbSprite, x + 10, y + 8, 28, 28);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText(`${player.chaosOrbs}`, x + 44, y + 8);
    ctx.fillStyle = '#a89b82';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('ORBES DE CHAOS', x + 44, y + 25);

    // Séparateur
    ctx.fillStyle = '#2d3442';
    ctx.fillRect(x + 8, y + 41, boxW - 16, 1);

    // Bonus stats
    const spdPct = Math.round(player.moveSpeedBonus * 100);
    const atkPct = Math.round(player.attackSpeedBonus * 100);
    const dmgPct = Math.round(player.damageBonus * 100);
    const magPct = Math.round(player.magnetBonus * 100);

    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`DÉG +${dmgPct}%`, x + 10, y + 48);
    ctx.fillStyle = '#5eead4';
    ctx.fillText(`CAD +${atkPct}%`, x + 78, y + 48);

    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`VIT +${spdPct}%`, x + 10, y + 64);
    ctx.fillStyle = '#c084fc';
    ctx.fillText(`MAG +${magPct}%`, x + 78, y + 64);

    ctx.restore();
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

    const timeText = this.formatTime(elapsedSeconds);
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.9)';
    ctx.strokeText(timeText, cx, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(timeText, cx, 10);

    const sub = `${biomeLabel.toUpperCase()}  •  VAGUE ${wave}  •  ${kills} TUÉS`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeText(sub, cx, 38);
    ctx.fillStyle = '#d4c8ae';
    ctx.fillText(sub, cx, 38);
  }

  private renderBossHealthBar(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    boss: Enemy
  ): void {
    const barW = Math.min(440, canvasWidth - 120);
    const barH = 18;
    const x = Math.round((canvasWidth - barW) / 2);
    const y = 68;
    const ratio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));

    ctx.save();
    // Nom du Boss style PoE 2
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#090b10';
    const title = boss.bossName ?? 'Gardien de la Citadelle';
    ctx.strokeText(title.toUpperCase(), canvasWidth / 2, y - 3);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(title.toUpperCase(), canvasWidth / 2, y - 3);

    // Barre de PV du Boss
    ctx.fillStyle = 'rgba(18, 9, 12, 0.94)';
    ctx.fillRect(x, y, barW, barH);

    const grad = ctx.createLinearGradient(x, y, x, y + barH);
    grad.addColorStop(0, '#f43f5e');
    grad.addColorStop(1, '#9f1239');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 2, y + 2, Math.round((barW - 4) * ratio), barH - 4);

    ctx.strokeStyle = '#d4a65a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.ceil(boss.hp)} / ${boss.maxHp}`, x + barW / 2, y + barH / 2 + 0.5);
    ctx.restore();
  }

  private renderStructureCompass(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    player: Player,
    structure: AtlasStructure
  ): void {
    const dx = structure.x - player.x;
    const dy = structure.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 320) return; // Déjà visible à l'écran

    const angle = Math.atan2(dy, dx);
    const padX = Math.min(canvasWidth * 0.36, 360);
    const padY = Math.min(canvasHeight * 0.32, 230);
    const ix = Math.round(canvasWidth / 2 + Math.cos(angle) * padX);
    const iy = Math.round(canvasHeight / 2 + Math.sin(angle) * padY);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(angle);

    // Flèche dorée PoE
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#14100c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#090b10';
    const meters = Math.round(dist / 12);
    const text = `${structure.name} (${meters}m)`;
    ctx.strokeText(text, ix, iy + 10);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(text, ix, iy + 10);
    ctx.restore();
  }

  private renderStreamingMinimap(ctx: CanvasRenderingContext2D, canvasWidth: number, snap: HudSnapshot): void {
    const size = 132;
    const mx = canvasWidth - size - 16;
    const my = 52;
    const worldRange = 2200; // Rayon visible autour du joueur sur la minimap
    const scale = (size / 2) / worldRange;
    const centerX = mx + size / 2;
    const centerY = my + size / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 20, 0.88)';
    ctx.fillRect(mx - 2, my - 2, size + 4, size + 4);

    // Clip dans le carré de minimap
    ctx.save();
    ctx.beginPath();
    ctx.rect(mx, my, size, size);
    ctx.clip();

    // Échantillonnage rapide par tuiles grossières de biomes autour du joueur (11x11 = 121 appels ultra rapides)
    const cells = 11;
    const cellPx = size / cells;
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const wx = snap.player.x + ((gx + 0.5) / cells - 0.5) * worldRange * 2;
        const wy = snap.player.y + ((gy + 0.5) / cells - 0.5) * worldRange * 2;
        const b = snap.world.getBiomeAt(wx, wy);
        ctx.fillStyle =
          b === 'forest'
            ? '#244d2a'
            : b === 'desert'
              ? '#8f7d5e'
              : b === 'corrupted'
                ? '#45202b'
                : '#353d4a';
        ctx.fillRect(mx + gx * cellPx, my + gy * cellPx, Math.ceil(cellPx), Math.ceil(cellPx));
      }
    }

    // Citadelles / Forteresses / Donjons
    for (const s of snap.world.getStructures()) {
      const sx = centerX + (s.x - snap.player.x) * scale;
      const sy = centerY + (s.y - snap.player.y) * scale;
      if (sx < mx - 6 || sx > mx + size + 6 || sy < my - 6 || sy > my + size + 6) continue;

      ctx.fillStyle =
        s.status === 'cleared' ? '#38bdf8' : s.status === 'active' ? '#ef4444' : '#facc15';
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 1.5;
      ctx.fillRect(Math.round(sx - 4), Math.round(sy - 4), 8, 8);
      ctx.strokeRect(Math.round(sx - 4), Math.round(sy - 4), 8, 8);
    }

    // Drops importants (Chaos Orbs, Reliques, Aimant)
    for (let i = 0; i < snap.pickups.length; i++) {
      const p = snap.pickups[i];
      if (!p || !p.alive || !p.isImportantDrop()) continue;
      const px = centerX + (p.x - snap.player.x) * scale;
      const py = centerY + (p.y - snap.player.y) * scale;
      if (px < mx || px > mx + size || py < my || py > my + size) continue;
      ctx.fillStyle = p.kind === 'xp_magnet' ? '#38bdf8' : '#fde047';
      ctx.fillRect(Math.round(px - 2), Math.round(py - 2), 4, 4);
    }

    // Ennemis (Élites / Boss mis en valeur)
    for (let i = 0; i < snap.enemies.length; i++) {
      const e = snap.enemies[i];
      if (!e || !e.alive) continue;
      const ex = centerX + (e.x - snap.player.x) * scale;
      const ey = centerY + (e.y - snap.player.y) * scale;
      if (ex < mx || ex > mx + size || ey < my || ey > my + size) continue;
      if (e.isBoss) {
        ctx.fillStyle = '#ff2a55';
        ctx.fillRect(Math.round(ex - 3), Math.round(ey - 3), 6, 6);
      } else if (e.isElite) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(Math.round(ex - 2), Math.round(ey - 2), 4, 4);
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.75)';
        ctx.fillRect(Math.round(ex - 1), Math.round(ey - 1), 2, 2);
      }
    }

    // Joueur toujours au centre
    ctx.fillStyle = '#090b10';
    ctx.fillRect(Math.round(centerX - 3), Math.round(centerY - 3), 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(centerX - 2), Math.round(centerY - 2), 4, 4);

    ctx.restore();

    // Cadre bronze PoE 2
    ctx.strokeStyle = '#8c6d46';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx - 1, my - 1, size + 2, size + 2);
    ctx.restore();
  }

  private renderToast(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    toast: ToastMessage,
    hasBossBar: boolean
  ): void {
    const alpha = Math.min(1, toast.timer * 2.5, (toast.maxTimer - toast.timer + 0.15) * 4);
    const cx = Math.round(canvasWidth / 2);
    const y = hasBossBar ? 98 : 66;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = 'rgba(15, 19, 27, 0.94)';
    ctx.strokeStyle = toast.color;
    ctx.lineWidth = 2;
    const boxW = 320;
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

  private renderChoiceCards(
    container: HTMLElement,
    choices: UpgradeChoice[],
    onSelect: (index: number) => void
  ): void {
    container.innerHTML = '';

    choices.forEach((choice, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `upgrade-card${choice.isNew ? ' is-new' : ''}`;
      card.addEventListener('click', () => onSelect(index));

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
      container.appendChild(card);
    });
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
    this.shopPromptBtn.addEventListener('click', () => this.callbacks.onOpenShop());
    this.shopRerollBtn.addEventListener('click', () => this.callbacks.onRerollShop());
    this.shopCloseBtn.addEventListener('click', () => this.callbacks.onCloseShop());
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
