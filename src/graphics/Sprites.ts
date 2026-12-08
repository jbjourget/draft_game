import type { EnemyArchetype, PickupKind, SkillId } from '../engine/types';
import { bakeSprite, bakeTintedSprite, type Palette } from './PixelArt';

export interface AnimatedSprite {
  frames: HTMLCanvasElement[];
  flashFrames: HTMLCanvasElement[];
}

export interface SpriteBank {
  corgi: AnimatedSprite;
  enemies: Record<EnemyArchetype, AnimatedSprite>;
  pickups: Record<PickupKind, HTMLCanvasElement>;
  props: {
    treeGreen: HTMLCanvasElement;
    treeAutumn: HTMLCanvasElement;
    tallGrass: HTMLCanvasElement;
    rock: HTMLCanvasElement;
    desertRock: HTMLCanvasElement;
    tower: HTMLCanvasElement;
    waypoint: HTMLCanvasElement;
  };
  skillIcons: Record<SkillId, HTMLCanvasElement>;
  skillIconUrls: Record<SkillId, string>;
  statIconUrls: Record<'damage' | 'attack_speed' | 'move_speed' | 'max_hp', string>;
}

const CORGI_PALETTE: Palette = {
  K: '#161114', // Contour noir pixel art
  O: '#e57e25', // Pelage roux vif
  D: '#b85616', // Ombre rousse
  L: '#f59f45', // Reflet roux clair
  W: '#fff6e6', // Blanc crème (poitrail, museau, pattes)
  S: '#dfd0b8', // Ombre blanc crème
  P: '#f4a4a8', // Intérieur rose des oreilles
  E: '#191418', // Yeux / truffe
};

// Corgi 3/4 vue de côté/dessus orienté vers la droite (20x18)
const CORGI_FRAME_1: readonly string[] = [
  '.........KK...KK....',
  '........KOK..KOK....',
  '........KPK..KPK....',
  '.......KOPK.KOPK....',
  '.......KOOOKOOOK....',
  '......KLLLLLLLLKK...',
  '...KK.KLOOLWWLOEKK..',
  '..KWWKLOOOOWWOOOOK..',
  '.KWWKOOOOOOWWWWOEKK.',
  '.KWSKOOOOOOWWWWWWWK.',
  '..KKKOOOOOOOWWWSSK..',
  '..KDOOOOOOOOWWWKK...',
  '..KDDOOOOOODWWWK....',
  '...KKDDDDDDWWWWK....',
  '....KWWKK.KKWWK.....',
  '....KWWK...KWWK.....',
  '.....KK.....KK......',
  '....................',
];

const CORGI_FRAME_2: readonly string[] = [
  '....................',
  '.........KK...KK....',
  '........KOK..KOK....',
  '........KPK..KPK....',
  '.......KOPK.KOPK....',
  '.......KOOOKOOOK....',
  '......KLLLLLLLLKK...',
  '..KK..KLOOLWWLOEKK..',
  '.KWWKKLOOOOWWOOOOK..',
  '.KWSKOOOOOOWWWWOEKK.',
  '..KKKOOOOOOWWWWWWWK.',
  '..KDOOOOOOOOWWWSSK..',
  '..KDDOOOOOODWWWK....',
  '...KKDDDDDDWWWWK....',
  '...KWWK....KKWWK....',
  '...KWWK.....KWWK....',
  '....KK.......KK.....',
  '....................',
];

// Ennemi 1 : Slime / Imp Rouge (16x14)
const SLIME_PALETTE: Palette = {
  K: '#180c12',
  R: '#e63946',
  D: '#9d1b28',
  H: '#ff758f',
  Y: '#ffe066',
};

const SLIME_FRAME_1: readonly string[] = [
  '.....KKKKKK.....',
  '...KKRRRRRRKK...',
  '..KRRHHRRRRRRK..',
  '.KRRHHRRRRRRRRK.',
  '.KRRRRRRRRRRRRK.',
  'KRRRRKYKKYRRRRRK',
  'KRRRRKYKKYRRRRRK',
  'KRRRRRRRRRRRRRRK',
  'KDRRRRRRRRRRRRDK',
  'KDDDRRRRRRRRDRDK',
  '.KDDDDDDDDDDDDK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
];

const SLIME_FRAME_2: readonly string[] = [
  '................',
  '....KKKKKKKK....',
  '..KKRRRRRRRRKK..',
  '.KRRHHRRRRRRRRK.',
  'KRRHHRRRRRRRRRRK',
  'KRRRRKYKKYRRRRRK',
  'KRRRRKYKKYRRRRRK',
  'KDRRRRRRRRRRRRDK',
  'KDDDRRRRRRRRDRDK',
  'KDDDDDDDDDDDDDDK',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
  '................',
];

// Ennemi 2 : Chauve-souris / Spectre Rapide (16x14)
const BAT_PALETTE: Palette = {
  K: '#120d1a',
  V: '#7b4bb7',
  D: '#4a2978',
  L: '#b185e8',
  M: '#ff4d94',
};

const BAT_FRAME_1: readonly string[] = [
  '.KK..........KK.',
  'KVLK..KKKK..KLVK',
  'KVVLKKVVVVKKLVVK',
  '.KDDVVVVVVVVDDK.',
  '..KKVVKMKKMVVKK.',
  '...KVVVVVVVVVK..',
  '...KDDVVVVVDDK..',
  '....KKDDDDDKK...',
  '......KKKKK.....',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const BAT_FRAME_2: readonly string[] = [
  '................',
  '......KKKK......',
  '.....KVVVVK.....',
  '...KKVVVVVVKK...',
  '..KVVVKMKKMVVK..',
  '.KLVVVVVVVVVVLK.',
  'KVVDDVVVVVVDDVVK',
  'KDDK.KDDDDK.KDDK',
  '.KK...KKKK...KK.',
  '................',
  '................',
  '................',
  '................',
  '................',
];

// Ennemi 3 : Golem de Pierre / Brute (18x18)
const GOLEM_PALETTE: Palette = {
  K: '#14151a',
  G: '#6c7585',
  D: '#454c59',
  L: '#9aa4b5',
  F: '#ff6b35',
  Y: '#ffd166',
};

const GOLEM_FRAME_1: readonly string[] = [
  '.....KKKKKKKK.....',
  '....KLLLLGGGGK....',
  '...KLGGGGGGGGDK...',
  '..KGGGKFYKFYGGDK..',
  '..KGGGGGGGGGGGGK..',
  '.KKLLLGGGGGGDDDKK.',
  'KLLGGGGKFFKGGGGDDK',
  'KGGGGGGKYYKGGGGDDK',
  'KGGDGGGKFFKGGDGDDK',
  'KGGDKGGGGGGGGKDDDK',
  '.KKDKGDDDDDDGKDDK.',
  '...KKDDDDDDDDKK...',
  '...KGGGKKKKGGGK...',
  '...KGGDK..KDGGK...',
  '...KDDDK..KDDDK...',
  '...KKKK....KKKK...',
  '..................',
  '..................',
];

const GOLEM_FRAME_2: readonly string[] = [
  '..................',
  '.....KKKKKKKK.....',
  '....KLLLLGGGGK....',
  '...KLGGGGGGGGDK...',
  '..KGGGKFYKFYGGDK..',
  '..KGGGGGGGGGGGGK..',
  '.KKLLLGGGGGGDDDKK.',
  'KLLGGGGKFFKGGGGDDK',
  'KGGGGGGKYYKGGGGDDK',
  'KGGDGGGKFFKGGDGDDK',
  'KGGDKGGGGGGGGKDDDK',
  '.KKDKGDDDDDDGKDDK.',
  '..KKKDDDDDDDDKKK..',
  '..KGGDK....KDGGK..',
  '..KDDDK....KDDDK..',
  '..KKKK......KKKK..',
  '..................',
  '..................',
];

// Ennemi 4 : Élite Doré (20x20)
const ELITE_PALETTE: Palette = {
  K: '#150e12',
  G: '#f2b705',
  D: '#a86b00',
  H: '#fff099',
  A: '#3c2a4d',
  R: '#ff3b5c',
};

const ELITE_FRAME_1: readonly string[] = [
  '....KK...KK...KK....',
  '....KHK.KHHK.KHK....',
  '....KGGKGGGGKGGK....',
  '....KGGGGGGGGGGK....',
  '...KKAAAKKKKAAAKK...',
  '..KAAAAKRRRRKAAAAK..',
  '..KAAAKRKGGKRKAAAK..',
  '..KAAAAAAAAAAAAAAK..',
  '.KGGKAAKGGGGKAAKGGK.',
  'KGHGGKAKGHHGKAKGGHGK',
  'KGGGGKAAKGGKAAKGGGGK',
  'KDDDDKAAAAAAAAKDDDDK',
  '.KKKKKAAKKKKAAKKKKK.',
  '....KAAAAKKAAAAK....',
  '....KGGGGKKGGGGK....',
  '....KDDDDKKDDDDK....',
  '....KAAAK..KAAAK....',
  '....KGGGK..KGGGK....',
  '....KKKK....KKKK....',
  '....................',
];

const ELITE_FRAME_2: readonly string[] = [
  '....................',
  '....KK...KK...KK....',
  '....KHK.KHHK.KHK....',
  '....KGGKGGGGKGGK....',
  '....KGGGGGGGGGGK....',
  '...KKAAAKKKKAAAKK...',
  '..KAAAAKRRRRKAAAAK..',
  '..KAAAKRKGGKRKAAAK..',
  '..KAAAAAAAAAAAAAAK..',
  '.KGGKAAKGGGGKAAKGGK.',
  'KGHGGKAKGHHGKAKGGHGK',
  'KGGGGKAAKGGKAAKGGGGK',
  'KDDDDKAAAAAAAAKDDDDK',
  '.KKKKKAAKKKKAAKKKKK.',
  '...KAAAAK..KAAAAK...',
  '...KGGGGK..KGGGGK...',
  '...KDDDDK..KDDDDK...',
  '...KGGGK....KGGGK...',
  '...KKKK......KKKK...',
  '....................',
];

// Pickups (12x12)
const XP_SMALL_GRID: readonly string[] = [
  '.....KK.....',
  '....KHHK....',
  '...KHGGGK...',
  '..KHGDDGGK..',
  '..KGGGGDDK..',
  '...KGGDDK...',
  '....KDDK....',
  '.....KK.....',
];

const XP_MEDIUM_GRID: readonly string[] = [
  '....KKKK....',
  '...KHHHHK...',
  '..KHBBBBBK..',
  '.KHBBBBBDDK.',
  '.KBBBBBBDDK.',
  '..KBBBBDDK..',
  '...KBBDDK...',
  '....KKKK....',
];

const XP_LARGE_GRID: readonly string[] = [
  '....KKKK....',
  '..KKHHHHKK..',
  '.KHPPPPPPPK.',
  'KHPPGGGGPPDK',
  'KPPGGHHGGPDK',
  'KPPPGGGGPDDK',
  '.KPPPPPPDDK.',
  '..KKPDDDKK..',
  '....KKKK....',
];

const HEALTH_GRID: readonly string[] = [
  '....KKKK....',
  '...KWWWWK...',
  '....KKKK....',
  '..KKRRRRKK..',
  '.KRRHHRRRRK.',
  '.KRHHRRRRRK.',
  '.KRRRRRRRDK.',
  '.KRRRRRRDDK.',
  '..KDDDDDDK..',
  '...KKKKKK...',
];

const BOOTS_GRID: readonly string[] = [
  '......KKKK..',
  '.....KYYYYK.',
  '.....KCCCCK.',
  '.....KCCCCK.',
  '....KCCCCDK.',
  '..KKCCCCDDK.',
  '.KYYYYCCDDK.',
  '.KCCCCDDDDK.',
  '.KKKKKKKKKK.',
];

const SPEED_GEM_GRID: readonly string[] = [
  '....KKKK....',
  '...KHHHHK...',
  '..KHYCCYHK..',
  '.KHYCCCCYDK.',
  '.KCCCCCCDDK.',
  '.KHYCCCCYDK.',
  '..KYYCCYDK..',
  '...KDDDDK...',
  '....KKKK....',
];

const BLADE_GRID: readonly string[] = [
  '........KK..',
  '.......KHHK.',
  '......KHSSK.',
  '.....KHSSK..',
  '..KKKHSSK...',
  '..KGGSSK....',
  '...KGGK.....',
  '..KRRKK.....',
  '.KRRK.......',
  '.KKK........',
];

// Décors de l'Atlas PoE 2 en pixel art 3/4 (avec contours sombres nets)
const TREE_PALETTE_GREEN: Palette = {
  K: '#121a14',
  G: '#3f7d3a',
  H: '#65a84b',
  D: '#244d27',
  T: '#6e472b',
  B: '#4a2e1b',
};

const TREE_PALETTE_AUTUMN: Palette = {
  K: '#1c1012',
  G: '#c95026',
  H: '#eb8334',
  D: '#7d241b',
  T: '#593726',
  B: '#382118',
};

const TREE_GRID: readonly string[] = [
  '.......KKKKKKKK.......',
  '.....KKHHHHHHHHKK.....',
  '....KHHHGGGGGGHHHK....',
  '...KHHGGGGGGGGGGHHK...',
  '..KHHGGGGGGGGGGGGDDK..',
  '.KKHGGGGGGGGGGGGGGDKK.',
  'KHHGGGGGGGGGGGGGGGGDDK',
  'KHHGGGGGGGGGGGGGGGGDDK',
  'KHGGGGGGGGGGGGGGGGDDDK',
  'KGGDGGGGGGGGGGGGGGDDDK',
  'KGGDDGGGGGGGGGGGGDDDDK',
  '.KDDDDGGGGGGGGGGDDDDK.',
  '..KDDDDDDDDDDDDDDDDK..',
  '...KKDDDDDDDDDDDDKK...',
  '.....KKKKKKKKKKKK.....',
  '........KTTBBK........',
  '........KTTBBK........',
  '........KTTBBK........',
  '.......KTTTBBBK.......',
  '.......KKKKKKKK.......',
];

const TALL_GRASS_GRID: readonly string[] = [
  '..K....K....K...',
  '.KHK..KHK..KHK..',
  '.KGK..KGK..KGK..',
  'KHGKKKHGKKKHGKK.',
  'KGGDKGGGDKGGGDK.',
  'KDDDKDDDDKDDDDK.',
  '.KKKKKKKKKKKKK..',
];

const ROCK_GRID: readonly string[] = [
  '.....KKKKKK.....',
  '...KKLLLLGGKK...',
  '..KLLLGGGGGGGK..',
  '.KLLGGGGGGGDGGK.',
  'KLLGGGGGGGDDDDGK',
  'KGGGGGGGGGDDDDDK',
  'KDDDGGGGDDDDDDDK',
  '.KKKKKKKKKKKKKK.',
];

// Tour de guet emblématique de l'Atlas PoE 2 avec brasero doré + base émeraude
const TOWER_PALETTE: Palette = {
  K: '#121116',
  S: '#615966',
  D: '#3d3742',
  L: '#8c8294',
  F: '#ff922b',
  Y: '#ffe066',
  E: '#38d9a9',
  G: '#1f8a68',
};

const TOWER_GRID: readonly string[] = [
  '....KK....KK....',
  '...KFYK..KYFK...',
  '...KFFK..KFFK...',
  '..KKFFKKKKFFKK..',
  '..KLLLLLLLLLLK..',
  '..KSSDDDDDDSSK..',
  '...KLLSSSSDDK...',
  '...KSSSKKDDDK...',
  '...KSSSKKDDDK...',
  '...KLLSSSSDDK...',
  '...KSSDDDDDDK...',
  '...KSSSKKDDDK...',
  '...KSSSKKDDDK...',
  '...KLLSSSSDDK...',
  '...KSSDDDDDDK...',
  '...KLLSSSSDDK...',
  '..KKSSDDDDDDKK..',
  '..KLLSSSSSSDDK..',
  '.KGGKKKKKKKKGGK.',
  'KEEEGLLLLLLGEEEK',
  '.KGGGDDDDDDGGGK.',
  '..KKKKKKKKKKKK..',
];

// Waypoint / Balise lumineuse de l'Atlas PoE 2
const WAYPOINT_PALETTE: Palette = {
  K: '#131620',
  S: '#757e91',
  D: '#464d5c',
  C: '#4cc9f0',
  W: '#e0fbff',
  B: '#3a66d6',
};

const WAYPOINT_GRID: readonly string[] = [
  '....KKKKKKKK....',
  '..KKSSSSSSSSKK..',
  '.KSSBBBBBBBBSSK.',
  'KSSBCCCCCCCCBSSK',
  'KSBBCWWWWWWCBBSK',
  'KSSBCCCCCCCCBSSK',
  '.KDDDBBBBBBKDDK.',
  '..KKDDDDDDDDKK..',
  '....KKKKKKKK....',
];

// Icônes de sorts 16x16 (PoE style)
const ICON_FIREBALL: readonly string[] = [
  '................',
  '.........KK.....',
  '........KRRK....',
  '......KKROORK...',
  '.....KROOOYORK..',
  '....KROOYYYORK..',
  '...KROOYYWWYORK.',
  '...KROOYYWWYORK.',
  '..KRRROOYYYYORK.',
  '..KRRROOOOOORK..',
  '...KRRRRRRORK...',
  '..KRRKKRRRRK....',
  '.KRRK..KKKK.....',
  '.KKK............',
  '................',
  '................',
];

const ICON_CYCLONE: readonly string[] = [
  '................',
  '.....KKKKKK.....',
  '...KKCCCCCCKK...',
  '..KCCWWWWWWCCK..',
  '.KCCWKKKKKKWCCK.',
  '.KCWKKBBBBKKWCK.',
  'KCWK.KWWWWK.KWCK',
  'KCWK.KWBWWK.KWCK',
  'KCWK..KKKK..KWCK',
  '.KCWKK....KKWCK.',
  '.KCCWWKKKKWWCCK.',
  '..KCCWWWWWWCCK..',
  '...KKCCCCCCKK...',
  '.....KKKKKK.....',
  '................',
  '................',
];

const ICON_ARROWS: readonly string[] = [
  '................',
  '....KK...KK..KK.',
  '...KWWK.KWWKKWWK',
  '....KWK..KWK.KWK',
  '....KWK..KWK.KWK',
  '...KWK..KWK..KWK',
  '...KWK..KWK.KWK.',
  '..KGGK.KWK..KWK.',
  '..KGGKKGGK.KGGK.',
  '..KKK.KGGK.KGGK.',
  '......KKK..KKK..',
  '................',
  '..KKKKKKKKKKKK..',
  '.KGGGGGGGGGGGGK.',
  '..KKKKKKKKKKKK..',
  '................',
];

const ICON_CONTAGION: readonly string[] = [
  '................',
  '.....KKKKKK.....',
  '...KKPPPPPPKK...',
  '..KPPVVVVVVPPK..',
  '.KPVVVLLLLVVVPK.',
  '.KPVKLLKKLLKVPK.',
  '.KPVKLKPPKLKVPK.',
  '.KPVVVVVVVVVVPK.',
  '..KPVVKPPKVPPK..',
  '...KPPVKKVPPK...',
  '....KPVVVVPK....',
  '...KPPK..KPPK...',
  '..KPPK....KPPK..',
  '...KK......KK...',
  '................',
  '................',
];

const ICON_ARC: readonly string[] = [
  '................',
  '........KKKK....',
  '.......KCCCK....',
  '......KCCWWK....',
  '.....KCCWWK.....',
  '....KCCWWKKKK...',
  '...KCCWWWWCCCK..',
  '...KKKKKKWWCCK..',
  '.......KWWCCK...',
  '......KWWCCK....',
  '.....KWWCCK.....',
  '....KWWCCK......',
  '...KWWCCK.......',
  '...KCCCK........',
  '...KKKK.........',
  '................',
];

function makeAnimated(
  frames: ReadonlyArray<readonly string[]>,
  palette: Palette
): AnimatedSprite {
  const baked = frames.map((grid) => bakeSprite(grid, palette, 1));
  const flash = baked.map((sprite) => bakeTintedSprite(sprite, 'rgba(255, 255, 255, 0.85)'));
  return { frames: baked, flashFrames: flash };
}

let cachedBank: SpriteBank | null = null;

export function getSpriteBank(): SpriteBank {
  if (cachedBank) return cachedBank;

  const fireIcon = bakeSprite(ICON_FIREBALL, {
    K: '#1a0c0a',
    R: '#e03131',
    O: '#f76707',
    Y: '#ffd43b',
    W: '#fff9db',
  });

  const cycloneIcon = bakeSprite(ICON_CYCLONE, {
    K: '#0f172a',
    B: '#475569',
    C: '#94a3b8',
    W: '#f1f5f9',
  });

  const arrowsIcon = bakeSprite(ICON_ARROWS, {
    K: '#0d1b14',
    W: '#e2e8f0',
    G: '#38d9a9',
  });

  const contagionIcon = bakeSprite(ICON_CONTAGION, {
    K: '#180c24',
    P: '#7048e8',
    V: '#ae3ec9',
    L: '#e599f7',
  });

  const arcIcon = bakeSprite(ICON_ARC, {
    K: '#0b192c',
    C: '#38bdf8',
    W: '#f0f9ff',
  });

  const pickups: Record<PickupKind, HTMLCanvasElement> = {
    xp_small: bakeSprite(XP_SMALL_GRID, {
      K: '#0d261a',
      H: '#a7f3d0',
      G: '#34d399',
      D: '#059669',
    }),
    xp_medium: bakeSprite(XP_MEDIUM_GRID, {
      K: '#0c1c36',
      H: '#bae6fd',
      B: '#38bdf8',
      D: '#0284c7',
    }),
    xp_large: bakeSprite(XP_LARGE_GRID, {
      K: '#230d38',
      H: '#fef08a',
      G: '#facc15',
      P: '#c084fc',
      D: '#7e22ce',
    }),
    health: bakeSprite(HEALTH_GRID, {
      K: '#210a0f',
      W: '#cbd5e1',
      R: '#ef4444',
      H: '#fca5a5',
      D: '#991b1b',
    }),
    move_speed: bakeSprite(BOOTS_GRID, {
      K: '#0c1f2e',
      Y: '#fde047',
      C: '#38bdf8',
      D: '#0369a1',
    }),
    attack_speed: bakeSprite(SPEED_GEM_GRID, {
      K: '#0b241d',
      H: '#ecfdf5',
      Y: '#bef264',
      C: '#2dd4bf',
      D: '#0f766e',
    }),
    attack_damage: bakeSprite(BLADE_GRID, {
      K: '#240c0c',
      H: '#f8fafc',
      S: '#cbd5e1',
      G: '#f59e0b',
      R: '#dc2626',
    }),
  };

  const skillIcons: Record<SkillId, HTMLCanvasElement> = {
    fireball: fireIcon,
    cyclone: cycloneIcon,
    rain_of_arrows: arrowsIcon,
    contagion: contagionIcon,
    arc: arcIcon,
  };

  const toScaledDataUrl = (src: HTMLCanvasElement, scale = 3): string => {
    const out = document.createElement('canvas');
    out.width = src.width * scale;
    out.height = src.height * scale;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, 0, 0, out.width, out.height);
    }
    return out.toDataURL();
  };

  cachedBank = {
    corgi: makeAnimated([CORGI_FRAME_1, CORGI_FRAME_2], CORGI_PALETTE),
    enemies: {
      slime: makeAnimated([SLIME_FRAME_1, SLIME_FRAME_2], SLIME_PALETTE),
      bat: makeAnimated([BAT_FRAME_1, BAT_FRAME_2], BAT_PALETTE),
      golem: makeAnimated([GOLEM_FRAME_1, GOLEM_FRAME_2], GOLEM_PALETTE),
      elite: makeAnimated([ELITE_FRAME_1, ELITE_FRAME_2], ELITE_PALETTE),
    },
    pickups,
    props: {
      treeGreen: bakeSprite(TREE_GRID, TREE_PALETTE_GREEN),
      treeAutumn: bakeSprite(TREE_GRID, TREE_PALETTE_AUTUMN),
      tallGrass: bakeSprite(TALL_GRASS_GRID, {
        K: '#0e1d12',
        H: '#5da642',
        G: '#357331',
        D: '#1e4722',
      }),
      rock: bakeSprite(ROCK_GRID, {
        K: '#14171f',
        L: '#9aa4b5',
        G: '#646e80',
        D: '#3d4452',
      }),
      desertRock: bakeSprite(ROCK_GRID, {
        K: '#261e16',
        L: '#e6d5b8',
        G: '#baa07c',
        D: '#826b4e',
      }),
      tower: bakeSprite(TOWER_GRID, TOWER_PALETTE),
      waypoint: bakeSprite(WAYPOINT_GRID, WAYPOINT_PALETTE),
    },
    skillIcons,
    skillIconUrls: {
      fireball: toScaledDataUrl(fireIcon, 3),
      cyclone: toScaledDataUrl(cycloneIcon, 3),
      rain_of_arrows: toScaledDataUrl(arrowsIcon, 3),
      contagion: toScaledDataUrl(contagionIcon, 3),
      arc: toScaledDataUrl(arcIcon, 3),
    },
    statIconUrls: {
      damage: toScaledDataUrl(pickups.attack_damage, 4),
      attack_speed: toScaledDataUrl(pickups.attack_speed, 4),
      move_speed: toScaledDataUrl(pickups.move_speed, 4),
      max_hp: toScaledDataUrl(pickups.health, 4),
    },
  };

  return cachedBank;
}
