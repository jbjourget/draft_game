export interface Vec2 {
  x: number;
  y: number;
}

export type GameState = 'playing' | 'paused' | 'levelup' | 'gameover';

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

export type EnemyArchetype = 'slime' | 'bat' | 'golem' | 'elite';

export type RelicType = 'move_speed' | 'attack_speed' | 'attack_damage';

export type PickupKind = 'xp_small' | 'xp_medium' | 'xp_large' | 'health' | RelicType;

export type BiomeType = 'forest' | 'desert' | 'corrupted' | 'highlands';

export interface UpgradeChoice {
  id: string;
  kind: 'skill' | 'stat';
  skillId?: SkillId;
  statType?: 'damage' | 'attack_speed' | 'move_speed' | 'max_hp';
  title: string;
  description: string;
  effectText: string;
  badgeText: string;
  isNew: boolean;
  iconDataUrl: string;
}

export interface Renderable {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}
