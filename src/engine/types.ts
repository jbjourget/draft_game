export interface Vec2 {
  x: number;
  y: number;
}

export type GameState = 'starter_select' | 'playing' | 'paused' | 'levelup' | 'shop' | 'gameover';

export type AimMode = 'mouse' | 'auto';

export interface GameSettings {
  aimMode: AimMode;
  sfxEnabled: boolean;
  sfxVolume: number; // 0 to 1
  showDamageNumbers: boolean;
  screenShake: boolean;
  showMinimap: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  aimMode: 'mouse',
  sfxEnabled: true,
  sfxVolume: 0.35,
  showDamageNumbers: true,
  screenShake: true,
  showMinimap: true,
};

export type SkillId = 'fireball' | 'cyclone' | 'rain_of_arrows' | 'contagion' | 'arc';

export const STARTER_SKILL_IDS: readonly SkillId[] = ['fireball', 'arc', 'contagion'];
export const MAX_UNLOCKED_SKILLS = 3;

export type EnemyArchetype = 'slime' | 'bat' | 'golem' | 'elite' | 'boss';

export type RelicType = 'move_speed' | 'attack_speed' | 'attack_damage';

export type PickupKind =
  | 'xp_small'
  | 'xp_medium'
  | 'xp_large'
  | 'health'
  | 'xp_magnet'
  | 'chaos_orb'
  | RelicType;

export type BiomeType = 'forest' | 'desert' | 'corrupted' | 'highlands';

export type StructureKind = 'citadel' | 'fortress' | 'dungeon';

export type StructureStatus = 'undiscovered' | 'active' | 'cleared';

export interface UpgradeChoice {
  id: string;
  kind: 'skill' | 'stat';
  skillId?: SkillId;
  statType?: 'damage' | 'attack_speed' | 'move_speed' | 'max_hp' | 'magnet';
  title: string;
  description: string;
  effectText: string;
  badgeText: string;
  isNew: boolean;
  iconDataUrl: string;
}

export interface ShopItem {
  id: string;
  title: string;
  description: string;
  effectText: string;
  cost: number;
  iconDataUrl: string;
  purchased: boolean;
  kind: 'relic_speed' | 'relic_atk_speed' | 'relic_damage' | 'magnet_range' | 'heal_max_hp' | 'skill_level';
  skillId?: SkillId;
}

export interface Renderable {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}
