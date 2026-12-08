import type { SkillId } from '../engine/types';

export const MAX_SKILL_LEVEL = 5;

export interface SkillDefinition {
  id: SkillId;
  name: string;
  shortDesc: string;
  accentColor: string;
  baseCooldown: number;
  levelNotes: readonly [string, string, string, string, string];
}

export const ALL_SKILL_IDS: readonly SkillId[] = [
  'fireball',
  'cyclone',
  'rain_of_arrows',
  'contagion',
  'arc',
];

export const SKILL_DEFINITIONS: Record<SkillId, SkillDefinition> = {
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    shortDesc: 'Lance des boules de feu explosives vers votre cible.',
    accentColor: '#f76707',
    baseCooldown: 0.78,
    levelNotes: [
      '1 boule de feu explosive (24 dégâts)',
      '+1 projectile en éventail, +25% dégâts',
      '3 projectiles, zone d\'explosion élargie',
      '4 projectiles, cadence +18% et +30% dégâts',
      '5 projectiles infernaux, explosion massive',
    ],
  },
  cyclone: {
    id: 'cyclone',
    name: 'Cyclone',
    shortDesc: 'Le Corgi tournoie sur lui-même et tranche tous les ennemis autour de lui.',
    accentColor: '#94a3b8',
    baseCooldown: 5.0,
    levelNotes: [
      'Tourbillon 2.2s autour du Corgi (dégâts en zone)',
      '+20% rayon, +0.5s durée et +30% dégâts',
      'Temps de recharge réduit, +20% rayon',
      'Tourbillon 3.3s, gros dégâts et recul accru',
      'Quasi-permanent (4.0s), rayon massif et tranchant ultime',
    ],
  },
  rain_of_arrows: {
    id: 'rain_of_arrows',
    name: 'Rain of Arrows',
    shortDesc: 'Déclenche une pluie de flèches en zone sur l\'ennemi le plus proche.',
    accentColor: '#38d9a9',
    baseCooldown: 2.9,
    levelNotes: [
      'Pluie de flèches en zone + léger ralentissement',
      '+22% rayon et +30% dégâts de volée',
      'Déclenche 2 salves successives',
      'Temps de recharge réduit, rayon élargi',
      '3 salves dévastatrices sur une large zone',
    ],
  },
  contagion: {
    id: 'contagion',
    name: 'Contagion',
    shortDesc: 'Maudit un ennemi (DoT). S\'il meurt à temps, la malédiction se propage aux voisins !',
    accentColor: '#ae3ec9',
    baseCooldown: 3.1,
    levelNotes: [
      'Malédiction Chaos 4.5s (14 DPS) qui se propage à la mort',
      '+40% DPS Chaos et rayon de propagation élargi',
      'Cible 2 monstres + explosion de dégâts à la propagation',
      'Durée 6.0s, très large propagation en chaîne',
      'Cible 3 monstres, DPS massif et réaction en chaîne géante',
    ],
  },
  arc: {
    id: 'arc',
    name: 'Arc',
    shortDesc: 'Sort de foudre qui rebondit instantanément d\'ennemi en ennemi.',
    accentColor: '#38bdf8',
    baseCooldown: 2.0,
    levelNotes: [
      'Éclair en chaîne sur 3 ennemis (26 dégâts)',
      '5 rebonds et +25% dégâts électriques',
      '6 rebonds, portée de chaîne +25%, recharge plus rapide',
      '8 rebonds et +30% dégâts',
      '10 rebonds foudroyants à haute fréquence',
    ],
  },
};
