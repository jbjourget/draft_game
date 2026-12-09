export interface Vec2 {
  x: number;
  y: number;
}

export type GameState =
  | 'class_select'
  | 'playing'
  | 'paused'
  | 'levelup'
  | 'shop'
  | 'tablet_select'
  | 'victory'
  | 'gameover';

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

export type ClassId = 'sorceress' | 'monk' | 'witch' | 'ranger' | 'warrior';

export type SkillId = 'fireball' | 'cyclone' | 'rain_of_arrows' | 'contagion' | 'arc';

export type SkillTag =
  | 'projectile'
  | 'aoe'
  | 'chaos'
  | 'chaining'
  | 'melee'
  | 'fire'
  | 'lightning'
  | 'physical';

export type SupportGemId =
  | 'scattershot'
  | 'fork'
  | 'chain_support'
  | 'concentrated_effect'
  | 'magnified_effect'
  | 'arcane_tempo'
  | 'unbound_ailments';

export type SpiritBuffId = 'herald_of_ash' | 'blasphemy' | 'herald_of_thunder';

export const MAX_UNLOCKED_SKILLS = 3;
export const MAX_SUPPORTS_PER_SKILL = 2;

export type EnemyArchetype = 'slime' | 'bat' | 'cultist' | 'golem' | 'elite' | 'boss';

export type BossVariant = 'iron_warden' | 'monolith_herald' | 'chaos_lord' | 'arbiter_of_ash';

export type RelicType = 'move_speed' | 'attack_speed' | 'attack_damage';

export type CrisisFragmentKind = 'iron' | 'copper' | 'corrupted';

export type PickupKind =
  | 'xp_small'
  | 'xp_medium'
  | 'xp_large'
  | 'health'
  | 'xp_magnet'
  | 'chaos_orb'
  | 'fragment_iron'
  | 'fragment_copper'
  | 'fragment_corrupted'
  | RelicType;

export type BiomeType = 'forest' | 'desert' | 'corrupted' | 'highlands';

export type StructureKind = 'citadel' | 'fortress' | 'dungeon' | 'monolith';

export type StructureStatus = 'undiscovered' | 'active' | 'cleared';

export type AtlasModifierId = 'density_xp' | 'chaos_wealth' | 'elite_relics';

export interface AtlasModifierChoice {
  id: AtlasModifierId;
  title: string;
  description: string;
  effectText: string;
  accentColor: string;
}

export interface ClassDefinition {
  id: ClassId;
  name: string;
  title: string;
  starterSkill: SkillId;
  description: string;
  bonusText: string;
  accentColor: string;
  capeColor: string;
  capeHighlight: string;
  bonusMaxHp: number;
  bonusDamage: number;
  bonusAttackSpeed: number;
  bonusMoveSpeed: number;
  bonusAoe: number;
  bonusMagnet: number;
}

export interface UpgradeChoice {
  id: string;
  kind: 'skill' | 'support' | 'spirit' | 'stat';
  skillId?: SkillId;
  supportGemId?: SupportGemId;
  spiritBuffId?: SpiritBuffId;
  statType?: 'damage' | 'attack_speed' | 'move_speed' | 'max_hp' | 'magnet';
  title: string;
  description: string;
  effectText: string;
  badgeText: string;
  isNew: boolean;
  accentColor?: string;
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
  kind:
    | 'relic_speed'
    | 'relic_atk_speed'
    | 'relic_damage'
    | 'magnet_range'
    | 'heal_max_hp'
    | 'skill_level'
    | 'support_gem'
    | 'spirit_buff';
  skillId?: SkillId;
  supportGemId?: SupportGemId;
  spiritBuffId?: SpiritBuffId;
}

export interface RunRecord {
  bestTimeSeconds: number;
  bestKills: number;
  victories: number;
  fastestVictorySeconds: number | null;
}

export interface Renderable {
  sortY: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}
