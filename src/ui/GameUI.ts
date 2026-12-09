import {
  MAX_UNLOCKED_SKILLS,
  type AtlasModifierChoice,
  type AtlasModifierId,
  type ClassDefinition,
  type ClassId,
  type GameSettings,
  type RunRecord,
  type ShopItem,
  type SkillId,
  type SupportGemId,
  type UpgradeChoice,
} from '../engine/types';
import type { Enemy } from '../entities/Enemy';
import type { Pickup } from '../entities/Pickup';
import type { Player } from '../entities/Player';
import type { SpriteBank } from '../graphics/Sprites';
import {
  SKILL_DEFINITIONS,
  SPIRIT_BUFF_DEFINITIONS,
  SUPPORT_GEM_DEFINITIONS,
} from '../skills/SkillData';
import type { SkillHudSlot } from '../skills/SkillSystem';
import type { AtlasEncounter, AtlasMap, AtlasStructure } from '../world/AtlasMap';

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
  activeEncounter: AtlasEncounter | null;
  nearestStructure: AtlasStructure | null;
  pickups: Pickup[];
  settings: GameSettings;
  inBossArena: boolean;
}

export interface GameUICallbacks {
  onRestart: () => void;
  onResume: () => void;
  onContinueEndless: () => void;
  onTogglePause: () => void;
  onSelectClass: (classId: ClassId) => void;
  onChooseUpgrade: (index: number) => void;
  onChooseTablet: (modId: AtlasModifierId) => void;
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

  private readonly classOverlay: HTMLElement;
  private readonly classCards: HTMLElement;
  private readonly recordsBanner: HTMLElement;

  private readonly levelUpOverlay: HTMLElement;
  private readonly levelUpBadge: HTMLElement;
  private readonly levelUpTitle: HTMLElement;
  private readonly levelUpCards: HTMLElement;

  private readonly tabletOverlay: HTMLElement;
  private readonly tabletCards: HTMLElement;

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

  private readonly victoryOverlay: HTMLElement;
  private readonly victoryStatsEl: HTMLElement;
  private readonly victoryBuildEl: HTMLElement;
  private readonly victoryContinueBtn: HTMLButtonElement;
  private readonly victoryRestartBtn: HTMLButtonElement;

  private readonly gameOverOverlay: HTMLElement;
  private readonly gameOverTitle: HTMLElement;
  private readonly gameOverStatsEl: HTMLElement;
  private readonly gameOverBuildEl: HTMLElement;
  private readonly restartBtn: HTMLButtonElement;

  private toast: ToastMessage | null = null;
  private globeWavePhase = 0;

  // Cache offscreen du fond de minimap (évite 121 appels fbm à 60 FPS)
  private readonly minimapSize = 136;
  private readonly minimapBgCanvas: HTMLCanvasElement;
  private readonly minimapBgCtx: CanvasRenderingContext2D;
  private minimapCacheX = Number.NaN;
  private minimapCacheY = Number.NaN;
  private minimapCacheFogVersion = -1;

  constructor(
    private readonly sprites: SpriteBank,
    initialSettings: GameSettings,
    private readonly callbacks: GameUICallbacks
  ) {
    this.pauseTriggerBtn = this.requireElement<HTMLButtonElement>('pause-trigger-btn');
    this.shopPromptBtn = this.requireElement<HTMLButtonElement>('shop-prompt-btn');

    this.classOverlay = this.requireElement<HTMLElement>('class-overlay');
    this.classCards = this.requireElement<HTMLElement>('class-cards');
    this.recordsBanner = this.requireElement<HTMLElement>('records-banner');

    this.levelUpOverlay = this.requireElement<HTMLElement>('levelup-overlay');
    this.levelUpBadge = this.requireElement<HTMLElement>('levelup-badge');
    this.levelUpTitle = this.requireElement<HTMLElement>('levelup-title');
    this.levelUpCards = this.requireElement<HTMLElement>('levelup-cards');

    this.tabletOverlay = this.requireElement<HTMLElement>('tablet-overlay');
    this.tabletCards = this.requireElement<HTMLElement>('tablet-cards');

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

    this.victoryOverlay = this.requireElement<HTMLElement>('victory-overlay');
    this.victoryStatsEl = this.requireElement<HTMLElement>('victory-stats');
    this.victoryBuildEl = this.requireElement<HTMLElement>('victory-build');
    this.victoryContinueBtn = this.requireElement<HTMLButtonElement>('victory-continue-btn');
    this.victoryRestartBtn = this.requireElement<HTMLButtonElement>('victory-restart-btn');

    this.gameOverOverlay = this.requireElement<HTMLElement>('gameover-overlay');
    this.gameOverTitle = this.requireElement<HTMLElement>('gameover-title');
    this.gameOverStatsEl = this.requireElement<HTMLElement>('gameover-stats');
    this.gameOverBuildEl = this.requireElement<HTMLElement>('gameover-build');
    this.restartBtn = this.requireElement<HTMLButtonElement>('restart-btn');

    this.minimapBgCanvas = document.createElement('canvas');
    this.minimapBgCanvas.width = this.minimapSize;
    this.minimapBgCanvas.height = this.minimapSize;
    const mCtx = this.minimapBgCanvas.getContext('2d');
    if (!mCtx) throw new Error('Impossible de créer le cache de minimap');
    this.minimapBgCtx = mCtx;

    this.shopChaosIcon.src = this.sprites.chaosOrbUrl;
    this.syncSettingsControls(initialSettings);
    this.bindEvents();
  }

  public invalidateMinimapCache(): void {
    this.minimapCacheX = Number.NaN;
    this.minimapCacheY = Number.NaN;
    this.minimapCacheFogVersion = -1;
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

  public setActionPrompt(label: string | null): void {
    if (label) {
      this.shopPromptBtn.textContent = label;
      this.shopPromptBtn.classList.remove('hidden');
    } else {
      this.shopPromptBtn.classList.add('hidden');
    }
  }

  public setShopPromptVisible(visible: boolean, structureName?: string): void {
    this.setActionPrompt(visible && structureName ? `Marchand : ${structureName} (E)` : null);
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

  public showClassSelect(classes: readonly ClassDefinition[], records: RunRecord): void {
    this.hideAllModals();
    this.classCards.innerHTML = '';

    if (records.bestTimeSeconds > 0 || records.victories > 0) {
      this.recordsBanner.classList.remove('hidden');
      const vicStr =
        records.fastestVictorySeconds !== null
          ? `Victoires : <strong>${records.victories}</strong> (Record ${this.formatTime(records.fastestVictorySeconds)})`
          : `Victoires : <strong>${records.victories}</strong>`;
      this.recordsBanner.innerHTML = `<span>Meilleur temps : <strong>${this.formatTime(records.bestTimeSeconds)}</strong></span><span>Max tués : <strong>${records.bestKills}</strong></span><span>${vicStr}</span>`;
    } else {
      this.recordsBanner.classList.add('hidden');
    }

    classes.forEach((cls, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.style.borderColor = `${cls.accentColor}88`;
      card.addEventListener('click', () => this.callbacks.onSelectClass(cls.id));

      const hotkey = document.createElement('span');
      hotkey.className = 'card-hotkey';
      hotkey.textContent = `${index + 1}`;

      const icon = document.createElement('img');
      icon.className = 'card-icon';
      icon.src = this.sprites.classIconUrls[cls.id];
      icon.alt = cls.name;
      icon.style.borderColor = cls.accentColor;

      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = cls.name;

      const subtitle = document.createElement('div');
      subtitle.className = 'class-subtitle';
      subtitle.style.color = cls.accentColor;
      subtitle.textContent = cls.title;

      const skillRow = document.createElement('div');
      skillRow.className = 'class-skill-row';
      const sImg = document.createElement('img');
      sImg.src = this.sprites.skillIconUrls[cls.starterSkill];
      sImg.alt = SKILL_DEFINITIONS[cls.starterSkill].name;
      const sSpan = document.createElement('span');
      sSpan.textContent = SKILL_DEFINITIONS[cls.starterSkill].name;
      skillRow.append(sImg, sSpan);

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = cls.description;

      const effect = document.createElement('div');
      effect.className = 'card-effect';
      effect.textContent = cls.bonusText;

      card.append(hotkey, icon, title, subtitle, skillRow, desc, effect);
      this.classCards.appendChild(card);
    });

    this.classOverlay.classList.remove('hidden');
  }

  public hideClassSelect(): void {
    this.classOverlay.classList.add('hidden');
  }

  public showLevelUp(level: number, choices: UpgradeChoice[], customTitle?: string): void {
    const isRitual = Boolean(customTitle && customTitle.toLowerCase().includes('rituel'));
    this.levelUpBadge.textContent = isRitual ? 'FAVEUR DE RITUEL' : 'NIVEAU SUPÉRIEUR !';
    this.levelUpTitle.textContent = customTitle ?? `Niveau ${level} atteint`;
    this.renderChoiceCards(this.levelUpCards, choices, (i) => this.callbacks.onChooseUpgrade(i));
    this.levelUpOverlay.classList.remove('hidden');
  }

  public hideLevelUp(): void {
    this.levelUpOverlay.classList.add('hidden');
  }

  public showTabletSelect(tablets: readonly AtlasModifierChoice[]): void {
    this.tabletCards.innerHTML = '';
    tablets.forEach((tab, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card';
      card.style.borderColor = `${tab.accentColor}99`;
      card.addEventListener('click', () => this.callbacks.onChooseTablet(tab.id));

      const hotkey = document.createElement('span');
      hotkey.className = 'card-hotkey';
      hotkey.textContent = `${index + 1}`;

      const tag = document.createElement('span');
      tag.className = 'card-tag';
      tag.textContent = 'TABLETTE ATLAS';

      const icon = document.createElement('img');
      icon.className = 'card-icon';
      icon.src = this.sprites.spiritIconUrl;
      icon.alt = tab.title;

      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = tab.title;

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = tab.description;

      const effect = document.createElement('div');
      effect.className = 'card-effect';
      effect.textContent = tab.effectText;

      card.append(hotkey, tag, icon, title, desc, effect);
      this.tabletCards.appendChild(card);
    });
    this.tabletOverlay.classList.remove('hidden');
  }

  public hideTabletSelect(): void {
    this.tabletOverlay.classList.add('hidden');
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

      const hotkey = document.createElement('span');
      hotkey.className = 'card-hotkey';
      hotkey.textContent = `${index + 1}`;

      const costTag = document.createElement('span');
      costTag.className = 'card-tag tag-cost';
      costTag.textContent = item.purchased ? 'INDISPONIBLE' : `${item.cost} Chaos`;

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

      card.append(hotkey, costTag, icon, title, desc, effect);
      this.shopItemsEl.appendChild(card);
    });

    this.shopOverlay.classList.remove('hidden');
  }

  public hideShop(): void {
    this.shopOverlay.classList.add('hidden');
  }

  public showPause(
    player: Player,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string; supports: SupportGemId[] }>,
    elapsedSeconds: number,
    kills: number,
    bossesDefeated: number,
    towersActivated: number
  ): void {
    this.pauseStatsEl.innerHTML = '';
    const cls = player.getClassDef();
    const spiritLabel = player.spiritBuff ? SPIRIT_BUFF_DEFINITIONS[player.spiritBuff].name : 'Aucun';

    const rows: Array<[string, string]> = [
      ['Classe', `${cls.name} (${cls.title})`],
      ['Niveau', `${player.level}`],
      ['Points de vie', `${Math.ceil(player.hp)} / ${player.maxHp}`],
      ['Flacon de Vie', `${player.flaskCharges} / ${player.maxFlaskCharges}`],
      ['Réserve d’Esprit', spiritLabel],
      ['Crisis Fragments', `${player.crisisFragments.size} / 3`],
      ['Orbes de Chaos', `${player.chaosOrbs}`],
      ['Temps survécu', this.formatTime(elapsedSeconds)],
      ['Monstres / Boss / Tours', `${kills} / ${bossesDefeated} / ${towersActivated}`],
      ["Dégâts d'attaque", `${Math.round(player.getDamageMultiplier() * 100)}%`],
      ["Vitesse d'attaque", `${Math.round(player.getAttackSpeedMultiplier() * 100)}%`],
      ['Vitesse de déplacement', `${Math.round((1 + player.moveSpeedBonus) * 100)}%`],
      ['Zone d’effet (AoE)', `${Math.round(player.getAoeMultiplier() * 100)}%`],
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

  public showVictory(
    player: Player,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string; supports: SupportGemId[] }>,
    elapsedSeconds: number,
    kills: number,
    bossesDefeated: number,
    records: RunRecord
  ): void {
    this.hideAllModals();
    this.victoryStatsEl.innerHTML = '';

    const cards: Array<[string, string]> = [
      ['Classe', player.getClassDef().name],
      ['Temps de victoire', this.formatTime(elapsedSeconds)],
      ['Ennemis éliminés', `${kills}`],
      ['Boss vaincus / Victoires', `${bossesDefeated} / ${records.victories}`],
    ];

    for (const [label, val] of cards) {
      const box = document.createElement('div');
      box.className = 'gameover-stat-card';
      const s = document.createElement('span');
      s.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = val;
      box.append(s, strong);
      this.victoryStatsEl.appendChild(box);
    }

    this.renderSkillPills(this.victoryBuildEl, unlockedSkills);
    this.victoryOverlay.classList.remove('hidden');
  }

  public hideVictory(): void {
    this.victoryOverlay.classList.add('hidden');
  }

  public showGameOver(
    player: Player,
    unlockedSkills: Array<{ id: SkillId; level: number; name: string; supports: SupportGemId[] }>,
    elapsedSeconds: number,
    kills: number,
    bossesDefeated: number,
    records: RunRecord
  ): void {
    this.hideAllModals();
    this.gameOverTitle.textContent = `${player.getClassDef().name} est tombé !`;
    this.gameOverStatsEl.innerHTML = '';

    const cards: Array<[string, string]> = [
      ['Temps (Record)', `${this.formatTime(elapsedSeconds)} (${this.formatTime(records.bestTimeSeconds)})`],
      ['Niveau atteint', `Niv. ${player.level}`],
      ['Ennemis éliminés', `${kills}`],
      ['Boss / Fragments', `${bossesDefeated} / ${player.crisisFragments.size}/3`],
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
    this.classOverlay.classList.add('hidden');
    this.levelUpOverlay.classList.add('hidden');
    this.tabletOverlay.classList.add('hidden');
    this.shopOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.victoryOverlay.classList.add('hidden');
    this.gameOverOverlay.classList.add('hidden');
    this.shopPromptBtn.classList.add('hidden');
  }

  public renderHud(ctx: CanvasRenderingContext2D, snap: HudSnapshot): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 0. Légère vignette sombre Dark Fantasy sur les bords de l'écran
    this.renderDarkFantasyVignette(ctx, w, h);

    // 1. Chrono, zone & vague en haut + Barre de Boss ou compteur de Brèche/Rituel
    this.renderTopCenterTimer(ctx, w, snap.elapsedSeconds, snap.biomeLabel, snap.wave, snap.kills);
    if (snap.activeBoss && snap.activeBoss.alive) {
      this.renderBossHealthBar(ctx, w, snap.activeBoss);
    } else if (snap.activeEncounter && snap.activeEncounter.status === 'active') {
      this.renderEncounterBanner(ctx, w, snap.activeEncounter);
    }

    // 2. Boussole directionnelle colorée vers la prochaine Citadelle / Burning Monolith (Atlas uniquement)
    if (!snap.inBossArena && snap.nearestStructure && !snap.activeBoss) {
      this.renderStructureCompass(ctx, w, h, snap.player, snap.nearestStructure);
    }

    // 3. Minimap streaming mise en cache (Atlas uniquement)
    if (!snap.inBossArena && snap.settings.showMinimap && w >= 520) {
      this.renderStreamingMinimap(ctx, w, snap);
    }

    // 4. HUD Path of Exile 2 en bas d'écran :
    //    - Barre d'XP dorée segmentée PoE 2 tout en bas
    //    - Globe de Vie cramoisi + Flacon de Vie [F] + indicateur Roulade [Espace]
    //    - 3 slots de sorts (+ sockets Support Gems) + Slot Spirit + 3 Crisis Fragments
    //    - Médaillon Orbes de Chaos & stats en bas à droite
    this.renderPoE2XpBar(ctx, w, h, snap.player);
    this.renderPoE2LifeGlobe(ctx, h, snap.player);
    this.renderPoE2LifeFlask(ctx, h, snap.player);
    this.renderPoE2SkillHotbar(ctx, w, h, snap.skillSlots, snap.player);
    this.renderPoE2ChaosAndStats(ctx, w, h, snap.player);

    if (this.toast) {
      this.renderToast(ctx, w, this.toast, Boolean(snap.activeBoss || snap.activeEncounter));
    }

    ctx.restore();
  }

  private renderDarkFantasyVignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.48, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(4, 6, 10, 0.56)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private renderEncounterBanner(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    enc: AtlasEncounter
  ): void {
    const barW = 280;
    const barH = 14;
    const x = Math.round((canvasWidth - barW) / 2);
    const y = 68;
    const ratio = Math.max(0, Math.min(1, enc.timer / enc.duration));
    const color = enc.kind === 'breach' ? '#c084fc' : '#f43f5e';
    const label =
      enc.kind === 'breach'
        ? `BRÈCHE OUVERTE — ${Math.ceil(enc.timer)}s`
        : `RITUEL ACTIF — SURVIVEZ ${Math.ceil(enc.timer)}s`;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#090b10';
    ctx.strokeText(label, canvasWidth / 2, y - 3);
    ctx.fillStyle = color;
    ctx.fillText(label, canvasWidth / 2, y - 3);

    ctx.fillStyle = 'rgba(15, 12, 20, 0.92)';
    ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + 2, Math.round((barW - 4) * ratio), barH - 4);
    ctx.strokeStyle = '#a89060';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, barW, barH);
    ctx.restore();
  }

  private renderPoE2LifeGlobe(ctx: CanvasRenderingContext2D, canvasHeight: number, player: Player): void {
    const radius = 48;
    const cx = 66;
    const cy = canvasHeight - 74;
    const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxHp));

    ctx.save();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, radius + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#18090d';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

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

    const sheen = ctx.createRadialGradient(cx - 18, cy - 20, 4, cx - 14, cy - 14, 34);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();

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

  private renderPoE2LifeFlask(ctx: CanvasRenderingContext2D, canvasHeight: number, player: Player): void {
    const x = 124;
    const y = canvasHeight - 98;
    const w = 36;
    const h = 64;

    ctx.save();
    // Socle de la fiole de Vie PoE 2
    ctx.fillStyle = 'rgba(14, 15, 20, 0.92)';
    ctx.strokeStyle = player.flaskCharges > 0 ? '#c59b52' : '#475569';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // Remplissage liquide proportionnel aux 3 charges + progression de recharge
    const totalRatio =
      (player.flaskCharges + player.flaskChargeProgress / player.killsPerFlaskCharge) /
      player.maxFlaskCharges;
    const fillH = Math.round((h - 6) * Math.min(1, totalRatio));
    if (fillH > 0) {
      const grad = ctx.createLinearGradient(x, y + h - fillH, x, y + h);
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(1, '#881337');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 3, y + h - 3 - fillH, w - 6, fillH);
    }

    // 2 traits séparant les 3 charges
    ctx.strokeStyle = 'rgba(10, 8, 12, 0.78)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < player.maxFlaskCharges; i++) {
      const sy = Math.round(y + (h * i) / player.maxFlaskCharges);
      ctx.beginPath();
      ctx.moveTo(x + 2, sy);
      ctx.lineTo(x + w - 2, sy);
      ctx.stroke();
    }

    // Icône pixelisée de fiole centrée
    ctx.globalAlpha = player.flaskCharges > 0 ? 0.95 : 0.45;
    ctx.drawImage(this.sprites.lifeFlaskIcon, x + 6, y + 8, 24, 32);
    ctx.globalAlpha = 1;

    // Compteur & touche [F]
    ctx.fillStyle = 'rgba(10, 12, 16, 0.9)';
    ctx.fillRect(x + 2, y + h - 16, w - 4, 14);
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = player.flaskCharges > 0 ? '#fda4af' : '#94a3b8';
    ctx.fillText(`F (${player.flaskCharges})`, x + w / 2, y + h - 9);

    // Petit indicateur Roulade (Espace) juste au-dessus
    const rollCd = player.getDodgeCooldownRatio();
    const ry = y - 16;
    ctx.fillStyle = 'rgba(12, 16, 22, 0.85)';
    ctx.fillRect(x, ry, w, 12);
    ctx.fillStyle = rollCd <= 0.01 ? '#38bdf8' : '#475569';
    ctx.fillRect(x + 1, ry + 1, Math.round((w - 2) * (1 - rollCd)), 10);
    ctx.font = 'bold 8px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('ROLL', x + w / 2, ry + 6.5);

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
    ctx.fillStyle = 'rgba(12, 14, 18, 0.94)';
    ctx.fillRect(x, y, barW, barH);

    const grad = ctx.createLinearGradient(x, y, x, y + barH);
    grad.addColorStop(0, '#f7d674');
    grad.addColorStop(0.5, '#d49a2a');
    grad.addColorStop(1, '#8c5e14');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 1, y + 1, Math.round((barW - 2) * ratio), barH - 2);

    ctx.strokeStyle = 'rgba(15, 13, 10, 0.72)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 10; i++) {
      const sx = Math.round(x + (barW * i) / 10);
      ctx.beginPath();
      ctx.moveTo(sx, y + 1);
      ctx.lineTo(sx, y + barH - 1);
      ctx.stroke();
    }

    ctx.strokeStyle = '#9c7c48';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, barW, barH);

    const pct = Math.floor(ratio * 100);
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(10, 10, 12, 0.9)';
    const label = `${player.getClassDef().name.toUpperCase()}  •  NIV ${player.level}  •  XP ${pct}%`;
    ctx.strokeText(label, x + barW / 2, y + barH / 2 + 0.5);
    ctx.fillStyle = '#fff9e6';
    ctx.fillText(label, x + barW / 2, y + barH / 2 + 0.5);
    ctx.restore();
  }

  private renderPoE2SkillHotbar(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    slots: SkillHudSlot[],
    player: Player
  ): void {
    const slotCount = MAX_UNLOCKED_SKILLS;
    const slotSize = 52;
    const gap = 10;
    const totalW = slotCount * slotSize + (slotCount - 1) * gap;
    const startX = Math.round((canvasWidth - totalW) / 2);
    const y = canvasHeight - slotSize - 30;

    // 3 sockets de Crisis Fragments centrés juste au-dessus de la hotbar
    const fragY = y - 22;
    const fragOrder: Array<{ key: 'iron' | 'copper' | 'corrupted'; color: string; sprite: HTMLCanvasElement }> = [
      { key: 'iron', color: '#38bdf8', sprite: this.sprites.pickups.fragment_iron },
      { key: 'copper', color: '#fb923c', sprite: this.sprites.pickups.fragment_copper },
      { key: 'corrupted', color: '#f43f5e', sprite: this.sprites.pickups.fragment_corrupted },
    ];
    const fragStartX = Math.round(canvasWidth / 2 - 42);
    for (let i = 0; i < fragOrder.length; i++) {
      const f = fragOrder[i]!;
      const fx = fragStartX + i * 32;
      const owned = player.crisisFragments.has(f.key);
      ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
      ctx.strokeStyle = owned ? f.color : '#334155';
      ctx.lineWidth = owned ? 2 : 1.2;
      ctx.fillRect(fx, fragY, 20, 18);
      ctx.strokeRect(fx, fragY, 20, 18);
      if (owned) {
        ctx.drawImage(f.sprite, fx + 3, fragY + 2, 14, 14);
      }
    }

    // Socle sombre PoE sous les 3 compétences
    ctx.fillStyle = 'rgba(13, 16, 22, 0.88)';
    ctx.strokeStyle = '#6b563a';
    ctx.lineWidth = 2;
    ctx.fillRect(startX - 8, y - 6, totalW + 16, slotSize + 12);
    ctx.strokeRect(startX - 8, y - 6, totalW + 16, slotSize + 12);

    // Slot Spirit Buff à gauche de la hotbar (si débloqué)
    if (player.spiritBuff) {
      const spDef = SPIRIT_BUFF_DEFINITIONS[player.spiritBuff];
      const spX = startX - 58;
      const spY = y + 4;
      ctx.fillStyle = 'rgba(13, 16, 22, 0.92)';
      ctx.strokeStyle = spDef.color;
      ctx.lineWidth = 2;
      ctx.fillRect(spX, spY, 42, 44);
      ctx.strokeRect(spX, spY, 42, 44);

      ctx.fillStyle = spDef.color;
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SPIRIT', spX + 21, spY + 12);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 8px system-ui, sans-serif';
      const shortName =
        player.spiritBuff === 'herald_of_ash'
          ? 'ASH'
          : player.spiritBuff === 'blasphemy'
            ? 'CURSE'
            : 'THUNDER';
      ctx.fillText(shortName, spX + 21, spY + 30);
    }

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

        // Sockets de Gemmes de Support attachées (haut gauche de l'icône)
        for (let s = 0; s < 2; s++) {
          const supId = slot.supports[s];
          const px = sx + 6 + s * 10;
          const py = y + 6;
          ctx.fillStyle = supId ? SUPPORT_GEM_DEFINITIONS[supId].color : 'rgba(15, 23, 42, 0.85)';
          ctx.strokeStyle = '#090b10';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px, py, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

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

    ctx.fillStyle = '#2d3442';
    ctx.fillRect(x + 8, y + 41, boxW - 16, 1);

    const spdPct = Math.round(player.moveSpeedBonus * 100);
    const atkPct = Math.round(player.attackSpeedBonus * 100);
    const dmgPct = Math.round(player.damageBonus * 100);
    const aoePct = Math.round(player.aoeBonus * 100);

    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`DÉG +${dmgPct}%`, x + 10, y + 48);
    ctx.fillStyle = '#5eead4';
    ctx.fillText(`CAD +${atkPct}%`, x + 78, y + 48);

    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`VIT +${spdPct}%`, x + 10, y + 64);
    ctx.fillStyle = '#c084fc';
    ctx.fillText(`AOE +${aoePct}%`, x + 78, y + 64);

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
    const isFinalBoss = boss.bossVariant === 'arbiter_of_ash';
    const barW = Math.min(isFinalBoss ? 520 : 410, canvasWidth - 110);
    const barH = isFinalBoss ? 22 : 17;
    const x = Math.round((canvasWidth - barW) / 2);
    const y = 68;
    const ratio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = isFinalBoss ? '900 14px system-ui, sans-serif' : '800 12.5px system-ui, sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#090b10';
    const rawName = boss.bossName ?? 'Gardien de la Citadelle';
    const phaseTag = isFinalBoss && boss.bossPhase === 2 ? ' [PHASE II]' : '';
    const title = isFinalBoss
      ? `★ BOSS FINAL${phaseTag} — ${rawName} ★`
      : `GARDIEN DE FRAGMENT — ${rawName}`;
    ctx.strokeText(title.toUpperCase(), canvasWidth / 2, y - 3);
    ctx.fillStyle = isFinalBoss ? '#fde047' : '#e2e8f0';
    ctx.fillText(title.toUpperCase(), canvasWidth / 2, y - 3);

    ctx.fillStyle = 'rgba(18, 9, 12, 0.95)';
    ctx.fillRect(x, y, barW, barH);

    const grad = ctx.createLinearGradient(x, y, x, y + barH);
    if (isFinalBoss) {
      grad.addColorStop(0, '#fbbf24');
      grad.addColorStop(0.45, '#f97316');
      grad.addColorStop(1, '#991b1b');
    } else {
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(1, '#9f1239');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x + 2, y + 2, Math.round((barW - 4) * ratio), barH - 4);

    ctx.strokeStyle = isFinalBoss ? '#fde047' : '#d4a65a';
    ctx.lineWidth = isFinalBoss ? 2.6 : 2;
    ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const hpLabel =
      boss.spawnIntroTimer > 0
        ? 'INVOCATION EN COURS...'
        : boss.phaseTransitionTimer > 0
          ? 'TRANSITION PHASE II !'
          : `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
    ctx.fillText(hpLabel, x + barW / 2, y + barH / 2 + 0.5);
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
    if (dist < 320) return;

    const angle = Math.atan2(dy, dx);
    const padX = Math.min(canvasWidth * 0.36, 360);
    const padY = Math.min(canvasHeight * 0.32, 230);
    const ix = Math.round(canvasWidth / 2 + Math.cos(angle) * padX);
    const iy = Math.round(canvasHeight / 2 + Math.sin(angle) * padY);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(angle);

    ctx.fillStyle = structure.beamColor;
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
    ctx.fillStyle = structure.beamColor;
    ctx.fillText(text, ix, iy + 10);
    ctx.restore();
  }

  private updateMinimapBackgroundCache(snap: HudSnapshot, worldRange: number): void {
    const movedDist = Math.hypot(
      snap.player.x - this.minimapCacheX,
      snap.player.y - this.minimapCacheY
    );
    if (
      !Number.isNaN(movedDist) &&
      movedDist < 42 &&
      this.minimapCacheFogVersion === snap.world.fogVersion
    ) {
      return;
    }

    this.minimapCacheX = snap.player.x;
    this.minimapCacheY = snap.player.y;
    this.minimapCacheFogVersion = snap.world.fogVersion;

    const size = this.minimapSize;
    const mctx = this.minimapBgCtx;
    const cells = 12;
    const cellPx = size / cells;

    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const wx = snap.player.x + ((gx + 0.5) / cells - 0.5) * worldRange * 2;
        const wy = snap.player.y + ((gy + 0.5) / cells - 0.5) * worldRange * 2;
        const revealed = snap.world.isFogRevealedAt(wx, wy);

        if (!revealed) {
          mctx.fillStyle = '#0a0d13';
        } else {
          const b = snap.world.getBiomeAt(wx, wy);
          mctx.fillStyle =
            b === 'forest'
              ? '#1e4023'
              : b === 'desert'
                ? '#78684e'
                : b === 'corrupted'
                  ? '#3b1924'
                  : '#2b323e';
        }
        mctx.fillRect(
          Math.floor(gx * cellPx),
          Math.floor(gy * cellPx),
          Math.ceil(cellPx) + 1,
          Math.ceil(cellPx) + 1
        );
      }
    }
  }

  private renderStreamingMinimap(ctx: CanvasRenderingContext2D, canvasWidth: number, snap: HudSnapshot): void {
    const size = this.minimapSize;
    const mx = canvasWidth - size - 16;
    const my = 52;
    const worldRange = 2300;
    const scale = size / 2 / worldRange;
    const centerX = mx + size / 2;
    const centerY = my + size / 2;

    this.updateMinimapBackgroundCache(snap, worldRange);

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 20, 0.9)';
    ctx.fillRect(mx - 2, my - 2, size + 4, size + 4);

    ctx.save();
    ctx.beginPath();
    ctx.rect(mx, my, size, size);
    ctx.clip();

    // Fond de biomes & brouillard de guerre pré-rendu en cache
    ctx.drawImage(this.minimapBgCanvas, mx, my);

    // Tours Précurseur
    const towers = snap.world.getTowers();
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      if (!t) continue;
      const tx = centerX + (t.x - snap.player.x) * scale;
      const ty = centerY + (t.y - snap.player.y) * scale;
      if (tx < mx - 4 || tx > mx + size + 4 || ty < my - 4 || ty > my + size + 4) continue;
      ctx.fillStyle = t.activated ? '#38bdf8' : '#e2e8f0';
      ctx.fillRect(Math.round(tx - 2), Math.round(ty - 2), 5, 5);
    }

    // Rencontres Breach (violet) & Ritual (rose) révélées
    const encounters = snap.world.getEncounters();
    for (let i = 0; i < encounters.length; i++) {
      const enc = encounters[i];
      if (!enc || enc.status === 'completed') continue;
      if (!snap.world.isFogRevealedAt(enc.x, enc.y)) continue;
      const ex = centerX + (enc.x - snap.player.x) * scale;
      const ey = centerY + (enc.y - snap.player.y) * scale;
      if (ex < mx - 4 || ex > mx + size + 4 || ey < my - 4 || ey > my + size + 4) continue;
      ctx.fillStyle = enc.kind === 'breach' ? '#c084fc' : '#fb7185';
      ctx.beginPath();
      ctx.arc(Math.round(ex), Math.round(ey), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Citadelles / Forteresses / Donjons / Burning Monolith (toujours visibles grâce à leurs faisceaux)
    const structures = snap.world.getStructures();
    for (let i = 0; i < structures.length; i++) {
      const s = structures[i];
      if (!s) continue;
      const sx = centerX + (s.x - snap.player.x) * scale;
      const sy = centerY + (s.y - snap.player.y) * scale;
      if (sx < mx - 6 || sx > mx + size + 6 || sy < my - 6 || sy > my + size + 6) continue;

      ctx.fillStyle = s.status === 'cleared' ? '#64748b' : s.beamColor;
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 1.5;
      const sSize = s.kind === 'monolith' ? 10 : 8;
      ctx.fillRect(Math.round(sx - sSize / 2), Math.round(sy - sSize / 2), sSize, sSize);
      ctx.strokeRect(Math.round(sx - sSize / 2), Math.round(sy - sSize / 2), sSize, sSize);
    }

    // Drops importants
    for (let i = 0; i < snap.pickups.length; i++) {
      const p = snap.pickups[i];
      if (!p || !p.alive || !p.isImportantDrop()) continue;
      const px = centerX + (p.x - snap.player.x) * scale;
      const py = centerY + (p.y - snap.player.y) * scale;
      if (px < mx || px > mx + size || py < my || py > my + size) continue;
      ctx.fillStyle = p.kind === 'xp_magnet' ? '#38bdf8' : '#fde047';
      ctx.fillRect(Math.round(px - 2), Math.round(py - 2), 4, 4);
    }

    // Ennemis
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
        ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.fillRect(Math.round(ex - 1), Math.round(ey - 1), 2, 2);
      }
    }

    // Joueur toujours au centre
    ctx.fillStyle = '#090b10';
    ctx.fillRect(Math.round(centerX - 3), Math.round(centerY - 3), 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(centerX - 2), Math.round(centerY - 2), 4, 4);

    ctx.restore();

    ctx.strokeStyle = '#8c6d46';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx - 1, my - 1, size + 2, size + 2);
    ctx.restore();
  }

  private renderToast(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    toast: ToastMessage,
    hasTopBar: boolean
  ): void {
    const alpha = Math.min(1, toast.timer * 2.5, (toast.maxTimer - toast.timer + 0.15) * 4);
    const cx = Math.round(canvasWidth / 2);
    const y = hasTopBar ? 98 : 66;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = 'rgba(15, 19, 27, 0.94)';
    ctx.strokeStyle = toast.color;
    ctx.lineWidth = 2;
    const boxW = 360;
    const boxH = 44;
    ctx.fillRect(cx - boxW / 2, y, boxW, boxH);
    ctx.strokeRect(cx - boxW / 2, y, boxW, boxH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = toast.color;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(toast.title, cx, y + 6);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '11.5px system-ui, sans-serif';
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
      if (choice.accentColor) {
        card.style.borderColor = `${choice.accentColor}99`;
      }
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
    unlockedSkills: Array<{ id: SkillId; level: number; name: string; supports: SupportGemId[] }>
  ): void {
    container.innerHTML = '';
    for (const s of unlockedSkills) {
      const pill = document.createElement('div');
      pill.className = 'skill-pill';
      const img = document.createElement('img');
      img.src = this.sprites.skillIconUrls[s.id];
      img.alt = s.name;
      const supText =
        s.supports.length > 0
          ? ` [${s.supports.map((id) => SUPPORT_GEM_DEFINITIONS[id].name).join(', ')}]`
          : '';
      const text = document.createElement('span');
      text.textContent = `${s.name} Niv.${s.level}${supText}`;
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
    this.victoryContinueBtn.addEventListener('click', () => this.callbacks.onContinueEndless());
    this.victoryRestartBtn.addEventListener('click', () => this.callbacks.onRestart());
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
