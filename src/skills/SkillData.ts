import type { SkillId, SkillTag, SpiritBuffId, SupportGemId } from '../engine/types';

export const MAX_SKILL_LEVEL = 5;

export interface SkillDefinition {
  id: SkillId;
  name: string;
  shortDesc: string;
  ailmentNote: string;
  tags: readonly SkillTag[];
  accentColor: string;
  baseCooldown: number;
  levelNotes: readonly [string, string, string, string, string];
}

export interface SupportGemDefinition {
  id: SupportGemId;
  name: string;
  requiredTags: readonly SkillTag[];
  description: string;
  effectText: string;
  color: string;
}

export interface SpiritBuffDefinition {
  id: SpiritBuffId;
  name: string;
  description: string;
  effectText: string;
  color: string;
}

export const ALL_SKILL_IDS: readonly SkillId[] = [
  'fireball',
  'cyclone',
  'rain_of_arrows',
  'contagion',
  'arc',
];

export const ALL_SUPPORT_IDS: readonly SupportGemId[] = [
  'scattershot',
  'fork',
  'chain_support',
  'concentrated_effect',
  'magnified_effect',
  'arcane_tempo',
  'unbound_ailments',
];

export const ALL_SPIRIT_IDS: readonly SpiritBuffId[] = [
  'herald_of_ash',
  'blasphemy',
  'herald_of_thunder',
];

export const SKILL_DEFINITIONS: Record<SkillId, SkillDefinition> = {
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    shortDesc: 'Lance des boules de feu explosives qui embrasent (Ignite) leurs cibles.',
    ailmentNote: 'Applique Ignite (brûlure 3s)',
    tags: ['projectile', 'aoe', 'fire'],
    accentColor: '#f76707',
    baseCooldown: 0.76,
    levelNotes: [
      '1 boule de feu (26 dégâts, splash 40px) + Ignite',
      '2 projectiles en éventail, 33 dégâts, splash 46px',
      '3 projectiles, 38 dégâts, splash 58px',
      '4 projectiles, 49 dégâts, cadence accélérée (0.56s)',
      '5 projectiles infernaux, 62 dégâts, splash massif 80px',
    ],
  },
  cyclone: {
    id: 'cyclone',
    name: 'Cyclone',
    shortDesc: 'Tourbillon d’acier continu autour de l’Exilé (+8% vitesse pendant la canalisation).',
    ailmentNote: 'Repousse les ennemis en mêlée',
    tags: ['aoe', 'melee', 'physical'],
    accentColor: '#cbd5e1',
    baseCooldown: 4.4,
    levelNotes: [
      'Tourbillon 2.3s (15 dmg/tick, rayon 82px)',
      'Durée 2.8s, 21.5 dmg/tick, rayon 100px',
      'Durée 3.0s, recharge 3.1s, rayon 118px',
      'Durée 3.4s, 34.5 dmg/tick, rayon 136px',
      'Durée 4.1s, recharge 1.4s, rayon massif 154px',
    ],
  },
  rain_of_arrows: {
    id: 'rain_of_arrows',
    name: 'Rain of Arrows',
    shortDesc: 'Déclenche une pluie de flèches qui cloue (Pin) les ennemis au sol.',
    ailmentNote: 'Applique Pin (immobilisation 1.1s)',
    tags: ['aoe', 'physical', 'projectile'],
    accentColor: '#38d9a9',
    baseCooldown: 2.8,
    levelNotes: [
      '1 salve (42 dégâts, rayon 78px) + Pin 1.1s',
      '1 salve (54 dégâts, rayon 96px)',
      '2 salves successives (60 dégâts, rayon 100px)',
      '2 salves (74 dégâts, rayon 120px, CD 2.05s)',
      '3 salves dévastatrices (92 dégâts, rayon 138px)',
    ],
  },
  contagion: {
    id: 'contagion',
    name: 'Contagion',
    shortDesc: 'Malédiction du Chaos (DoT). À la mort, elle explose et se propage avec Ignite.',
    ailmentNote: 'Propage Chaos & Ignite à la mort',
    tags: ['chaos', 'aoe'],
    accentColor: '#c084fc',
    baseCooldown: 2.3,
    levelNotes: [
      '1 cible : 14 impact + 19 DPS (4.8s), propage 115px (+8 burst)',
      '1 cible : 18 impact + 27 DPS (5.2s), propage 140px (+14 burst)',
      '2 cibles : 22 impact + 34 DPS (5.6s), propage 155px (+22 burst)',
      '2 cibles : 28 impact + 44 DPS (6.2s), propage 185px (+32 burst)',
      '3 cibles : 36 impact + 58 DPS (7.0s), propage 220px (+46 burst)',
    ],
  },
  arc: {
    id: 'arc',
    name: 'Arc',
    shortDesc: 'Éclair en chaîne instantané qui applique Shock (+20% dégâts subis).',
    ailmentNote: 'Applique Shock (+20% dégâts subis 3.5s)',
    tags: ['chaining', 'lightning'],
    accentColor: '#38bdf8',
    baseCooldown: 1.55,
    levelNotes: [
      '3 rebonds (28 dégâts, portée 190px) + Shock',
      '5 rebonds (36 dégâts, portée 210px)',
      '6 rebonds (44 dégâts, portée 240px, CD 1.25s)',
      '8 rebonds (56 dégâts, portée 260px)',
      '10 rebonds foudroyants (70 dégâts, portée 295px)',
    ],
  },
};

export const SUPPORT_GEM_DEFINITIONS: Record<SupportGemId, SupportGemDefinition> = {
  scattershot: {
    id: 'scattershot',
    name: 'Scattershot',
    requiredTags: ['projectile'],
    description: 'Ajoute des projectiles supplémentaires au prix de dégâts unitaires réduits.',
    effectText: '+2 Projectiles / +1 Salve • -15% Dégâts',
    color: '#34d399',
  },
  fork: {
    id: 'fork',
    name: 'Fork',
    requiredTags: ['projectile'],
    description: 'Les projectiles se scindent en 2 éclats divergents à l’impact.',
    effectText: 'Divise en 2 projectiles à l’impact (65% dmg)',
    color: '#4ade80',
  },
  chain_support: {
    id: 'chain_support',
    name: 'Chain',
    requiredTags: ['projectile', 'chaining'],
    description: 'Les éclairs et projectiles ricochent sur des cibles supplémentaires.',
    effectText: '+2 Rebonds (Arc) / Ricochet (Fireball)',
    color: '#38bdf8',
  },
  concentrated_effect: {
    id: 'concentrated_effect',
    name: 'Concentrated Effect',
    requiredTags: ['aoe'],
    description: 'Concentre la zone d’effet pour infliger des dégâts massifs.',
    effectText: '-25% Rayon AoE • +35% Dégâts',
    color: '#f87171',
  },
  magnified_effect: {
    id: 'magnified_effect',
    name: 'Magnified Effect',
    requiredTags: ['aoe'],
    description: 'Élargit considérablement la portée des explosions et zones.',
    effectText: '+35% Rayon AoE • +10% Dégâts',
    color: '#fbbf24',
  },
  arcane_tempo: {
    id: 'arcane_tempo',
    name: 'Arcane Tempo',
    requiredTags: ['projectile', 'aoe', 'chaos', 'chaining', 'melee'],
    description: 'Accélère la récupération et la cadence du sort lié.',
    effectText: '+25% Vitesse d’incantation / attaque',
    color: '#60a5fa',
  },
  unbound_ailments: {
    id: 'unbound_ailments',
    name: 'Unbound Ailments',
    requiredTags: ['fire', 'lightning', 'chaos', 'aoe'],
    description: 'Amplifie les altérations (Ignite, Shock, Pin, Contagion).',
    effectText: '+40% Durée & Puissance des altérations',
    color: '#c084fc',
  },
};

export const SPIRIT_BUFF_DEFINITIONS: Record<SpiritBuffId, SpiritBuffDefinition> = {
  herald_of_ash: {
    id: 'herald_of_ash',
    name: 'Herald of Ash',
    description: 'Réserve d’Esprit : les ennemis tués explosent en une nova ardente.',
    effectText: 'Explosion de feu à la mort + Ignite en zone',
    color: '#f97316',
  },
  blasphemy: {
    id: 'blasphemy',
    name: 'Blasphemy',
    description: 'Réserve d’Esprit : aura de malédiction permanente autour de l’Exilé.',
    effectText: 'Aura 155px : -35% vitesse & +15% dégâts subis',
    color: '#c084fc',
  },
  herald_of_thunder: {
    id: 'herald_of_thunder',
    name: 'Herald of Thunder',
    description: 'Réserve d’Esprit : appelle régulièrement la foudre sur les ennemis proches.',
    effectText: 'Éclair automatique périodique + Shock',
    color: '#38bdf8',
  },
};
