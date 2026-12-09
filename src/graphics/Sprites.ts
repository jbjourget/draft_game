import chaosOrbAssetUrl from '../assets/chaos-orb.png';
import type { ClassId, EnemyArchetype, PickupKind, SkillId } from '../engine/types';
import { bakeSprite, bakeTintedSprite, type Palette } from './PixelArt';

export interface AnimatedSprite {
  frames: HTMLCanvasElement[];
  flashFrames: HTMLCanvasElement[];
}

export interface SpriteBank {
  classes: Record<ClassId, AnimatedSprite>;
  classIconUrls: Record<ClassId, string>;
  enemies: Record<EnemyArchetype, AnimatedSprite>;
  arbiter: AnimatedSprite;
  pickups: Record<PickupKind, HTMLCanvasElement>;
  props: {
    treeGreen: HTMLCanvasElement;
    treeAutumn: HTMLCanvasElement;
    tallGrass: HTMLCanvasElement;
    rock: HTMLCanvasElement;
    desertRock: HTMLCanvasElement;
    tower: HTMLCanvasElement;
    waypoint: HTMLCanvasElement;
    wallCopper: HTMLCanvasElement;
    wallIron: HTMLCanvasElement;
    obelisk: HTMLCanvasElement;
    bossAltar: HTMLCanvasElement;
    shopPortal: HTMLCanvasElement;
    breachHand: HTMLCanvasElement;
    ritualAltar: HTMLCanvasElement;
  };
  skillIcons: Record<SkillId, HTMLCanvasElement>;
  skillIconUrls: Record<SkillId, string>;
  statIconUrls: Record<'damage' | 'attack_speed' | 'move_speed' | 'max_hp' | 'magnet', string>;
  supportIconUrl: string;
  spiritIconUrl: string;
  lifeFlaskIcon: HTMLCanvasElement;
  chaosOrbUrl: string;
}

// --- 5 CLASSES DE PATH OF EXILE 2 (16x18 pixel art 3/4) ---

// 1. Sorceress (Robe azur/or + bâton de feu)
const SORCERESS_PALETTE: Palette = {
  K: '#12101a',
  H: '#fde68a',
  G: '#d4a65a',
  B: '#1d4ed8',
  L: '#60a5fa',
  D: '#1e293b',
  S: '#f1c29b',
  F: '#fb923c',
  W: '#fff7ed',
};

const SORCERESS_FRAME_1: readonly string[] = [
  '......KKKK......',
  '.....KBBBBK..KF.',
  '....KBLLLLBKFWK.',
  '....KBSSSSBKFFK.',
  '....KBKSKSBK.GK.',
  '.....KKGGKK..GK.',
  '....KBBGGBBK.GK.',
  '...KBLBGGGBLKGK.',
  '...KBBBGGBBBKGK.',
  '...KBBBBBBBBKGK.',
  '....KDBBBBDK.GK.',
  '....KDBGGDBK.GK.',
  '....KDBBBBDK....',
  '....KDDKKDDK....',
  '....KDDK.KDK....',
  '....KKKK.KKK....',
  '................',
  '................',
];

const SORCERESS_FRAME_2: readonly string[] = [
  '................',
  '......KKKK...KF.',
  '.....KBBBBK.FWK.',
  '....KBLLLLBKFFK.',
  '....KBSSSSBK.GK.',
  '....KBKSKSBK.GK.',
  '.....KKGGKK..GK.',
  '....KBBGGBBK.GK.',
  '...KBLBGGGBLKGK.',
  '...KBBBGGBBBKGK.',
  '...KBBBBBBBBKGK.',
  '....KDBGGDBK.GK.',
  '....KDBBBBDK....',
  '....KDDKKDDK....',
  '...KDDK...KDK...',
  '...KKKK...KKK...',
  '................',
  '................',
];

// 2. Monk (Tunique ivoire & cyan + bâton de foudre)
const MONK_PALETTE: Palette = {
  K: '#10151d',
  W: '#e2e8f0',
  S: '#eac096',
  C: '#0891b2',
  L: '#67e8f9',
  D: '#164e63',
  G: '#d97706',
  H: '#f8fafc',
};

const MONK_FRAME_1: readonly string[] = [
  '.....KKKKKK.....',
  '....KSSSSSSK.KL.',
  '....KSKSKSSKHLK.',
  '....KSSSSSSKCL..',
  '.....KWWWWK.GK..',
  '...KKWCCCCWK.GK.',
  '..KWWCLCCLCWK.G.',
  '..KWWCCCCCCWK.G.',
  '...KKGGGGGKK.GK.',
  '....KCDDDDCK.GK.',
  '....KCDCCDCK....',
  '....KDDKKDDK....',
  '....KDDK.KDDK...',
  '...KDDK...KDK...',
  '...KKKK...KKK...',
  '................',
  '................',
  '................',
];

const MONK_FRAME_2: readonly string[] = [
  '................',
  '.....KKKKKK..KL.',
  '....KSSSSSSKHLK.',
  '....KSKSKSSKCL..',
  '....KSSSSSSKGK..',
  '.....KWWWWK..GK.',
  '...KKWCCCCWK.GK.',
  '..KWWCLCCLCWK.G.',
  '..KWWCCCCCCWK.G.',
  '...KKGGGGGKK.GK.',
  '....KCDDDDCK....',
  '....KCDCCDCK....',
  '....KDDKKDDK....',
  '....KDDK.KDK....',
  '....KKKK.KKK....',
  '................',
  '................',
  '................',
];

// 3. Witch (Capuche occultiste pourpre + bâton du Chaos)
const WITCH_PALETTE: Palette = {
  K: '#120a18',
  P: '#6b21a8',
  L: '#c084fc',
  D: '#2e1065',
  S: '#e2d5e8',
  E: '#f0abfc',
  W: '#fdf4ff',
  G: '#7e22ce',
};

const WITCH_FRAME_1: readonly string[] = [
  '.....KKKKKK.....',
  '....KPPPPPPK.KW.',
  '...KPPDDDDPPKLEK',
  '...KPDKEKEDPKPPK',
  '...KPPDDDDPPK.DK',
  '....KKLLLLKK..DK',
  '...KPPPLPPPK..DK',
  '..KPLPPPLPPLK.DK',
  '..KPPDPPPDPPK.DK',
  '...KDDDDDDDK..DK',
  '...KDDPLPDDK....',
  '...KDDDDDDDK....',
  '...KDDKKKDDK....',
  '...KDDK..KDK....',
  '...KKKK..KKK....',
  '................',
  '................',
  '................',
];

const WITCH_FRAME_2: readonly string[] = [
  '................',
  '.....KKKKKK..KW.',
  '....KPPPPPPKLEK.',
  '...KPPDDDDPPKPPK',
  '...KPDKEKEDPK.DK',
  '...KPPDDDDPPK.DK',
  '....KKLLLLKK..DK',
  '...KPPPLPPPK..DK',
  '..KPLPPPLPPLK.DK',
  '..KPPDPPPDPPK.DK',
  '...KDDPLPDDK....',
  '...KDDDDDDDK....',
  '...KDDKKKDDK....',
  '..KDDK....KDK...',
  '..KKKK....KKK...',
  '................',
  '................',
  '................',
];

// 4. Ranger (Capuche émeraude + arc de Wraeclast)
const RANGER_PALETTE: Palette = {
  K: '#0c1812',
  G: '#059669',
  L: '#34d399',
  D: '#064e3b',
  S: '#f0c49a',
  B: '#78350f',
  W: '#fef3c7',
};

const RANGER_FRAME_1: readonly string[] = [
  '.....KKKKKK.....',
  '....KGGGGGGK.KB.',
  '...KGLLLLGGKBWK.',
  '...KGSSSSGGKBWK.',
  '...KGKSKSGGK.BK.',
  '....KKBBBBKK.BK.',
  '...KGGGBBGGK.BK.',
  '..KGLGGBBGGLKBK.',
  '..KGGGGBBGGGKBK.',
  '...KDBBBBBDK.KB.',
  '...KDDGGGDDK....',
  '...KDDKKKDDK....',
  '...KBBK..KBBK...',
  '..KBBK....KBBK..',
  '..KKKK....KKKK..',
  '................',
  '................',
  '................',
];

const RANGER_FRAME_2: readonly string[] = [
  '................',
  '.....KKKKKK..KB.',
  '....KGGGGGGKBWK.',
  '...KGLLLLGGKBWK.',
  '...KGSSSSGGK.BK.',
  '...KGKSKSGGK.BK.',
  '....KKBBBBKK.BK.',
  '...KGGGBBGGK.BK.',
  '..KGLGGBBGGLKBK.',
  '..KGGGGBBGGGKBK.',
  '...KDBBBBBDK.KB.',
  '...KDDGGGDDK....',
  '...KDDKKKDDK....',
  '...KBBK..KBBK...',
  '...KKKK..KKKK...',
  '................',
  '................',
  '................',
];

// 5. Warrior (Heaume à cornes, armure lourde fer/cramoisi + masse/hache)
const WARRIOR_PALETTE: Palette = {
  K: '#141013',
  M: '#94a3b8',
  H: '#e2e8f0',
  D: '#475569',
  R: '#b91c1c',
  L: '#ef4444',
  G: '#d97706',
  W: '#fef08a',
};

const WARRIOR_FRAME_1: readonly string[] = [
  '..KK..KKKK..KK..',
  '..KHK.KMMK.KHK..',
  '...KHKMMMMKHKHHK',
  '...KMMMMMMMMKMMK',
  '...KMDKWWKDMKGGK',
  '...KKRRRRRRKK.GK',
  '..KMMMRRRRMMK.GK',
  '.KHMMMRRRRMMHKGK',
  '.KMMMGRRRRMMMKGK',
  '..KDDDGGGGDDK.GK',
  '..KDDMMMMMDDK...',
  '..KDDMKKKMDDK...',
  '..KDDK...KDDK...',
  '..KMMK...KMMK...',
  '..KKKK...KKKK...',
  '................',
  '................',
  '................',
];

const WARRIOR_FRAME_2: readonly string[] = [
  '................',
  '..KK..KKKK..KK..',
  '..KHK.KMMK.KHKHK',
  '...KHKMMMMKHKMMK',
  '...KMMMMMMMMKGGK',
  '...KMDKWWKDMK.GK',
  '...KKRRRRRRKK.GK',
  '..KMMMRRRRMMK.GK',
  '.KHMMMRRRRMMHKGK',
  '.KMMMGRRRRMMMKGK',
  '..KDDDGGGGDDK.GK',
  '..KDDMMMMMDDK...',
  '..KDDMKKKMDDK...',
  '.KDDK.....KDDK..',
  '.KKKK.....KKKK..',
  '................',
  '................',
  '................',
];

// Cultiste à distance (16x16)
const CULTIST_PALETTE: Palette = {
  K: '#140a18',
  D: '#3b1548',
  P: '#7e22ce',
  L: '#d8b4fe',
  R: '#f43f5e',
  Y: '#fde047',
};

const CULTIST_FRAME_1: readonly string[] = [
  '.....KKKKKK.....',
  '....KPPPPPPK....',
  '...KPDDDDDDPK...',
  '...KDKRKKRKDK...',
  '...KPDDDDDDPK...',
  '....KKLLLLKK....',
  '...KPPDDDDPPK...',
  '..KPLPDDDDPLPK..',
  '..KPPPDDDDPPPK..',
  '...KDDDDDDDDK...',
  '...KDDPDDPDDK...',
  '...KDDDDDDDDK...',
  '....KDDKKDDK....',
  '....KKKKKKKK....',
  '................',
  '................',
];

const CULTIST_FRAME_2: readonly string[] = [
  '................',
  '.....KKKKKK.....',
  '....KPPPPPPK....',
  '...KPDDDDDDPK...',
  '...KDKYKKYKDK...',
  '...KPDDDDDDPK...',
  '....KKLLLLKK....',
  '...KPPDDDDPPK...',
  '..KPLPDDDDPLPK..',
  '..KPPPDDDDPPPK..',
  '...KDDDDDDDDK...',
  '...KDDPDDPDDK...',
  '....KDDKKDDK....',
  '...KKKK..KKKK...',
  '................',
  '................',
];

// Main de Brèche (Breach Hand, 16x18)
const BREACH_HAND_GRID: readonly string[] = [
  '....KK..KK......',
  '...KLLKKLLK.KK..',
  '..KPLPKPLPKKLLK.',
  '..KPPPKPPPKPLPK.',
  '..KPPPKPPPKPPPK.',
  '..KPPPPPPPPPPPK.',
  '...KPPPLLLPPPK..',
  '...KPPPLWLPPPK..',
  '...KPPPPPPPPPK..',
  '....KPPDDDPPK...',
  '....KPDDDDDPK...',
  '....KDDDDDDDK...',
  '...KDDPPPPDDK...',
  '..KDDPPPPPPDDK..',
  '.KKDDDDDDDDDDKK.',
  'KLLLLLLLLLLLLLLK',
  '.KKKKKKKKKKKKKK.',
  '................',
];

// Autel de Rituel (Ritual Altar, 16x18)
const RITUAL_ALTAR_GRID: readonly string[] = [
  '......KKKK......',
  '.....KRRRRK.....',
  '....KRRYYRRK....',
  '....KRRRRRRK....',
  '...KKDDDDDDKK...',
  '..KDDWDDDDWDDK..',
  '..KDDWWDDWWDDK..',
  '...KDDDDDDDDK...',
  '....KDDWWDDK....',
  '...KGGDDDDGGK...',
  '...KGGDRRDGGK...',
  '...KGGDRRDGGK...',
  '..KGGGDRRDGGGK..',
  '..KDDDDDDDDDDK..',
  '.KDDDRRRRRRDDDK.',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
];

// Crisis Fragment (14x14)
const FRAGMENT_GRID: readonly string[] = [
  '......KK......',
  '.....KWWK.....',
  '....KWHHWK....',
  '...KWHCCHWK...',
  '..KWHCCCCHWK..',
  '.KWHCCWWCCHWK.',
  '.KWHCWWWWCHWK.',
  '..KHCCWWCCHK..',
  '..KHHCCCCHHK..',
  '...KHDDDCHK...',
  '....KDDDDK....',
  '.....KDDK.....',
  '......KK......',
  '..............',
];

// Support Gem Icon (16x16)
const SUPPORT_GEM_GRID: readonly string[] = [
  '.....KKKKKK.....',
  '...KKGGGGGGKK...',
  '..KGHHHHHHHHGK..',
  '.KGHCCCCCCCCGHK.',
  '.KGCWWWWWWWWCGK.',
  'KGHCWWCCCCWWCHGK',
  'KGHCWCCWWCCWCHGK',
  'KGHCWCCWWCCWCHGK',
  'KGHCWWCCCCWWCHGK',
  '.KGCWWWWWWWWCGK.',
  '.KGHCCCCCCCCGHK.',
  '..KGDDDDDDDDGK..',
  '...KKGGGGGGKK...',
  '.....KKKKKK.....',
  '................',
  '................',
];

// Spirit Flame Icon (16x16)
const SPIRIT_ICON_GRID: readonly string[] = [
  '.......KK.......',
  '......KYYK......',
  '.....KYWWYK.....',
  '....KYWWWWYK....',
  '...KGGYWWYGGK...',
  '..KGGYYWWYYGGK..',
  '..KGYWWWWWYYGK..',
  '.KGGYWWWWWWYGGK.',
  '.KGGYYWWWWYYGGK.',
  '..KGGGYYYYGGGK..',
  '..KDDDDYYDDDDK..',
  '...KDDDDDDDDK...',
  '....KKDDDDKK....',
  '......KKKK......',
  '................',
  '................',
];

// Life Flask Icon (12x16)
const LIFE_FLASK_GRID: readonly string[] = [
  '....KKKK....',
  '....KGGK....',
  '....KDDK....',
  '...KKGGKK...',
  '..KGRRRRGK..',
  '.KGRHHRRRGK.',
  '.KGRHHRRRGK.',
  '.KGRRRRRRGK.',
  '.KGRRRRRRGK.',
  '.KGRDRRRDGK.',
  '.KGDRRRRDGK.',
  '..KDDDDDDK..',
  '...KKKKKK...',
  '............',
  '............',
  '............',
];

// Slime Rouge (16x14)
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

// Chauve-souris / Spectre Rapide (16x14)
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

// Golem de Pierre (18x18)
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

// Champion Élite Doré (20x20)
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

// Boss de Citadelle / Forteresse / Donjon (24x24)
const BOSS_PALETTE: Palette = {
  K: '#120a10',
  I: '#464d5e',
  L: '#7d88a1',
  D: '#282c38',
  G: '#e6a825',
  H: '#fff099',
  R: '#e03131',
  F: '#ff7b29',
};

const BOSS_FRAME_1: readonly string[] = [
  '..KK................KK..',
  '.KLLK...KK....KK...KLLK.',
  '.KIILK.KGHK..KHGK.KLIIK.',
  '..KIILKKGGKKKKGGKKLIIK..',
  '...KIIIGGGGGGGGGGIIIK...',
  '....KIIIDDDDDDDDIIIK....',
  '...KIIIDKRRKKRRKDIIIK...',
  '...KIIDDKRFKKFRKDDIIK...',
  '..KKIIDDDDDDDDDDDDIIKK..',
  '.KGGKIIKGGFFFFGGKIIKGGK.',
  'KGHGGKIKGHFHHFHGKIKGGHGK',
  'KGGGGKIIKGGFFGGKIIKGGGGK',
  'KDDDDKIIIDDDDDDIIIKDDDDK',
  '.KKKKKIIDDGGGGDDIIKKKKK.',
  '...KKIIDDDGHHGDDDIIKK...',
  '..KLLKIIIDDGGDDIIIKLLK..',
  '..KIIKIIIDDDDDDIIIKIIK..',
  '..KDDK.KIIKKKKIIK.KDDK..',
  '...KK..KIID..DIIK..KK...',
  '.......KGGD..DGGK.......',
  '.......KDDD..DDDK.......',
  '......KIIIK..KIIIK......',
  '......KKKK....KKKK......',
  '........................',
];

const BOSS_FRAME_2: readonly string[] = [
  '........................',
  '..KK................KK..',
  '.KLLK...KK....KK...KLLK.',
  '.KIILK.KGHK..KHGK.KLIIK.',
  '..KIILKKGGKKKKGGKKLIIK..',
  '...KIIIGGGGGGGGGGIIIK...',
  '....KIIIDDDDDDDDIIIK....',
  '...KIIIDKRRKKRRKDIIIK...',
  '...KIIDDKRFKKFRKDDIIK...',
  '..KKIIDDDDDDDDDDDDIIKK..',
  '.KGGKIIKGGFFFFGGKIIKGGK.',
  'KGHGGKIKGHFHHFHGKIKGGHGK',
  'KGGGGKIIKGGFFGGKIIKGGGGK',
  'KDDDDKIIIDDDDDDIIIKDDDDK',
  '.KKKKKIIDDGGGGDDIIKKKKK.',
  '...KKIIDDDGHHGDDDIIKK...',
  '..KLLKIIIDDGGDDIIIKLLK..',
  '..KDDK.KIIKKKKIIK.KDDK..',
  '...KK.KIID....DIIK.KK...',
  '......KGGD....DGGK......',
  '......KDDD....DDDK......',
  '.....KIIIK....KIIIK.....',
  '.....KKKK......KKKK.....',
  '........................',
];

// Pickups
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

// Aimant à XP (fer à cheval magnétique bleu/rouge lumineux)
const XP_MAGNET_GRID: readonly string[] = [
  '...KK....KK...',
  '..KRRK..KRRK..',
  '..KRRK..KRRK..',
  '..KWWK..KWWK..',
  '..KBBK..KBBK..',
  '..KBBK..KBBK..',
  '..KBBKKKKBBK..',
  '...KBBBBBBK...',
  '....KDDDDK....',
  '.....KKKK.....',
];

// Orbe de Chaos (PoE iconic gilded triple-face Chaos Orb, 14x14)
const CHAOS_ORB_GRID: readonly string[] = [
  '....KKKKKK....',
  '..KKHHGGGGKK..',
  '.KHHGGGGGDDDK.',
  '.KHGGKGGKGGDK.',
  'KHGKGGHHGGKGDK',
  'KGGKHKGGKHKGDK',
  'KGGGGGKKGGGGDK',
  'KGGKGGGGGGKGDK',
  'KGDDKGGGGKDDDK',
  '.KDDGGKKGGDDK.',
  '.KDDDDGGDDDDK.',
  '..KKDDDDDDKK..',
  '....KKKKKK....',
  '..............',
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

// Arbres & Décors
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

// Tour Précurseur PoE 2 REDESIGNÉE : beaucoup plus grande, cylindre/octogone 3/4, contreforts et socle doré (26x48)
const TOWER_PALETTE: Palette = {
  K: '#111015',
  L: '#8a8596', // Pierre éclairée à gauche (perspective 3/4)
  S: '#5e5a6b', // Pierre face centrale
  D: '#393642', // Pierre ombrée à droite
  B: '#25232c', // Ombre profonde / meurtrière
  F: '#ff8c24', // Flamme du brasero
  Y: '#ffe570', // Cœur doré de flamme
  G: '#e0a938', // Anneau doré du socle (comme PoE 2 image_2)
  H: '#fff0a6', // Reflet or
  E: '#38d9a9', // Lueur runique verte/dorée
};

const TOWER_GRID: readonly string[] = [
  '......KK........KK........',
  '.....KFYK......KYFK.......',
  '....KFFYK......KYFFK......',
  '....KFFFK..KK..KFFFK......',
  '...KKFFKKKKLLKKKKFFKK.....',
  '...KLLLLLSSSSSSDDDDDK.....',
  '...KLLKKLSSKKSSDDKKDK.....',
  '...KLLLLLSSSSSSDDDDDK.....',
  '....KKLLSSSSSSSSDDKK......',
  '.....KLLLSSSSSSDDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLLSSSSSSDDDK.......',
  '.....KLLSSSSSSSSDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLLSSSSSSDDDK.......',
  '....KKLLSSSSSSSSDDKK......',
  '....KLLLLSSSSSSDDDDK......',
  '.....KLLLSSSSSSDDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLLSSSSSSDDDK.......',
  '.....KLLSSSSSSSSDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLKSSBBSSKDDK.......',
  '.....KLLLSSSSSSDDDK.......',
  '....KKLLSSSSSSSSDDKK......',
  '....KLLLLSSSSSSDDDDK......',
  '....KLLKLSSSSSSLKDDK......',
  '....KLLKSSBBBBSSKDDK......',
  '....KLLKSSBBBBSSKDDK......',
  '....KLLKSSBBBBSSKDDK......',
  '...KKLLKSSBBBBSSKDDKK.....',
  '...KLLLLSSSSSSSSDDDDK.....',
  '...KLLLSSSSSSSSSSDDDK.....',
  '..KKLLLLSSSSSSSSDDDDKK....',
  '..KLLLLSSSSSSSSSSDDDDK....',
  '.KKGKKKKKKKKKKKKKKKKGKK...',
  'KHHGLLLLSSSSSSSSDDDDGHHK..',
  'KGGGKLLSSSSSSSSSSDDKGGGK..',
  '.KGGGKDDDDDDDDDDDDKGGGK...',
  '..KGGGGKKKKKKKKKKGGGGK....',
  '...KKGGGGHHHHHHGGGGKK.....',
  '.....KKKKKKKKKKKKKK.......',
];

// Muraille 3/4 de Forteresse Précurseur (cuivre/pierre brune comme image.png)
const WALL_COPPER_PALETTE: Palette = {
  K: '#1a110e',
  L: '#b8764f',
  M: '#8a5236',
  D: '#573120',
  T: '#d49a6a',
};

const WALL_IRON_PALETTE: Palette = {
  K: '#0f1218',
  L: '#78849b',
  M: '#4c5466',
  D: '#2a303d',
  T: '#9aa7bf',
};

const WALL_SEGMENT_GRID: readonly string[] = [
  'KKKK.KKKKKK.KKKK',
  'KTTK.KTTTTK.KTTK',
  'KLLKKKLLLLKKKLLK',
  'KLLLLLLLLLLLLLLK',
  'KMMKMMMMMMMMKMMK',
  'KMMMMMMMMMMMMMMK',
  'KMMLLMMMMMMLLMMK',
  'KMMMMMMMMMMMMMMK',
  'KDDKDDDDDDDDKDDK',
  'KDDDDDDDDDDDDDDK',
  'KDDMMDDDDDDMMDDK',
  'KDDDDDDDDDDDDDDK',
  'KDDDDDDDDDDDDDDK',
  'KKKKKKKKKKKKKKKK',
];

// Obélisque de Donjon Corrompu
const OBELISK_PALETTE: Palette = {
  K: '#120b18',
  S: '#4a3d5c',
  L: '#725f8a',
  D: '#2b2238',
  R: '#e03152',
  P: '#c084fc',
};

const OBELISK_GRID: readonly string[] = [
  '.....KK.....',
  '....KLLK....',
  '...KLSSDK...',
  '...KLSSDK...',
  '..KLSPRSDK..',
  '..KLSRPSDK..',
  '..KLSSDDDK..',
  '..KLSRPSDK..',
  '..KLSPRSDK..',
  '..KLSSDDDK..',
  '.KLLSSDDDDK.',
  '.KLLSSDDDDK.',
  'KLLLSSDDDDDK',
  'KDDDDDDDDDDK',
  'KKKKKKKKKKKK',
];

// Autel de Boss de Citadelle / Forteresse
const BOSS_ALTAR_GRID: readonly string[] = [
  '.....KKKKKKKK.....',
  '...KKGGGGGGGGKK...',
  '..KGGHHHHHHHHGGK..',
  '.KGHKRRRRRRRRKHGK.',
  'KGHKRRFFFFFFRRKHGK',
  'KGHRRFYYYYYYFRRHGK',
  'KGHKRRFFFFFFRRKHGK',
  '.KGDKRRRRRRRRKDGK.',
  '..KDDDDGGGGDDDDK..',
  '...KKKKKKKKKKKK...',
];

// Portail Marchand (Shop ouvert après victoire sur le Boss)
const SHOP_PORTAL_GRID: readonly string[] = [
  '.....KKKKKKKK.....',
  '...KKGGGGGGGGKK...',
  '..KGGHHHHHHHHGGK..',
  '.KGHKCCCCCCCCKHGK.',
  'KGHKCCWWWWWWCCKHGK',
  'KGHKCWWYYYYWWCKHGK',
  'KGHKCCWWWWWWCCKHGK',
  '.KGDKCCCCCCCCKDGK.',
  '..KDDDDGGGGDDDDK..',
  '...KKKKKKKKKKKK...',
];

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

// Icônes de sorts 16x16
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
    xp_magnet: bakeSprite(XP_MAGNET_GRID, {
      K: '#0c1528',
      R: '#ef4444',
      W: '#f1f5f9',
      B: '#38bdf8',
      D: '#0284c7',
    }),
    chaos_orb: (() => {
      const fallback = bakeSprite(CHAOS_ORB_GRID, {
        K: '#1a1106',
        H: '#fef3c7',
        G: '#d99b26',
        D: '#8a5a10',
      });
      const canvas = document.createElement('canvas');
      canvas.width = 26;
      canvas.height = 26;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fallback, 0, 0, 26, 26);
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, 26, 26);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, 26, 26);
        };
        img.src = chaosOrbAssetUrl;
      }
      return canvas;
    })(),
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
    fragment_iron: bakeSprite(FRAGMENT_GRID, {
      K: '#081a2e',
      W: '#f0f9ff',
      H: '#7dd3fc',
      C: '#38bdf8',
      D: '#0369a1',
    }),
    fragment_copper: bakeSprite(FRAGMENT_GRID, {
      K: '#291206',
      W: '#fff7ed',
      H: '#fdba74',
      C: '#fb923c',
      D: '#c2410c',
    }),
    fragment_corrupted: bakeSprite(FRAGMENT_GRID, {
      K: '#2a0812',
      W: '#fff1f2',
      H: '#fda4af',
      C: '#f43f5e',
      D: '#9f1239',
    }),
  };

  const skillIcons: Record<SkillId, HTMLCanvasElement> = {
    fireball: fireIcon,
    cyclone: cycloneIcon,
    rain_of_arrows: arrowsIcon,
    contagion: contagionIcon,
    arc: arcIcon,
  };

  const supportIcon = bakeSprite(SUPPORT_GEM_GRID, {
    K: '#0c1518',
    G: '#d4a65a',
    H: '#fef08a',
    C: '#34d399',
    W: '#ecfdf5',
    D: '#065f46',
  });

  const spiritIcon = bakeSprite(SPIRIT_ICON_GRID, {
    K: '#1a1106',
    Y: '#fde047',
    W: '#fffbeb',
    G: '#f59e0b',
    D: '#92400e',
  });

  const lifeFlaskIcon = bakeSprite(LIFE_FLASK_GRID, {
    K: '#140b0e',
    G: '#c59b52',
    D: '#590812',
    R: '#dc2626',
    H: '#fca5a5',
  });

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

  const classes: Record<ClassId, AnimatedSprite> = {
    sorceress: makeAnimated([SORCERESS_FRAME_1, SORCERESS_FRAME_2], SORCERESS_PALETTE),
    monk: makeAnimated([MONK_FRAME_1, MONK_FRAME_2], MONK_PALETTE),
    witch: makeAnimated([WITCH_FRAME_1, WITCH_FRAME_2], WITCH_PALETTE),
    ranger: makeAnimated([RANGER_FRAME_1, RANGER_FRAME_2], RANGER_PALETTE),
    warrior: makeAnimated([WARRIOR_FRAME_1, WARRIOR_FRAME_2], WARRIOR_PALETTE),
  };

  // Arbiter of Divinity (38x28) : grandes ailes de cendre et de feu doré, hallebarde cramoisie, heaume doré et cœur incandescent
  const ARBITER_PALETTE: Palette = {
    K: '#0e0a0c',
    B: '#4a3525', // Plumes de cendre sombre
    M: '#755438', // Plumes bronze/brun
    D: '#2a201b', // Ombre d'armure / jupe brûlée
    A: '#8b6838', // Armure bronze
    G: '#d4a13c', // Or chaud
    H: '#fde68a', // Or lumineux / flamme claire
    W: '#fffbeb', // Cœur incandescent blanc-doré
    F: '#f59e0b', // Braise ambrée
    O: '#ea580c', // Feu profond
    R: '#b91c1c', // Lame cramoisie de la hallebarde
    S: '#cbd5e1', // Pointe d'acier / mèches pâles
  };

  const ARBITER_FRAME_1: readonly string[] = [
    '..........K.........................K.',
    '.........KSK.......................KMK',
    '.........KSRK.....................KMBK',
    '........KSRRK......K.............KMMBK',
    '...K....KGRRKK....KGK...........KMBBBK',
    '..KHK...KGRKK....KGHGK.........KMBBBFK',
    '.KHFK....KAK....KGGAGGK........KMBBFHK',
    'KHFBMK...KAK...KSSKAKSSK......KMMBFHMK',
    'KHFBBMK..KAK...KSKAAAKSK.....KMMBBFHK.',
    'KWFBBBMK.KAK....KKGGGKK.....KMMBBBFHK.',
    'KWWFBBBMKKAK..KKGGHWWHGKK..KMMBBBFHHK.',
    '.KWWFBBBMKAKKKGAAWWWWWWAGKKMMBBBFHHWK.',
    '.KHOFBBBBMMKKGAAHWWWWWWHAGKMBBBBFHWWK.',
    '..KHOFBBBBMMKAAHFFWWWWWFFAKMBBBFFHWWK.',
    '..KHHFFBBBBMKKAAAGGGGGGGAAKMBBFFHWWK..',
    '...KHHFFBBBBMMKAAAGGAGGGAAKMBFFHWWK...',
    '....KWWFFBBBBBKAGGAADAGGAKKFFFHWWK....',
    '.....KWWFFFOOFKAGADDDADAGKFFHHWWK.....',
    '......KWWWWFKKKADDDDDDDDAKHHHHWK......',
    '.......KKKKKAK.KADDDGDDDAKKWWKK.......',
    '...........KAK.KADDDGDDDAK.KK.........',
    '...........KAK.KADDDDDDDAK............',
    '...........KAK.KADDKKGDDAK............',
    '...........KAK.KADK..KGDAK............',
    '...........KAK.KGGK..KGGAK............',
    '...........KAK.KDDK..KDDDK............',
    '...........KK..KKKK..KKKKK............',
    '......................................',
  ];

  const ARBITER_FRAME_2: readonly string[] = [
    '..........K........................K..',
    '.........KSK......................KFK.',
    '.........KSRK....................KMHK.',
    '........KSRRK......K............KMMBK.',
    '..K.....KGRRKK....KGK..........KMBBBK.',
    '.KHK....KGRKK....KGHGK........KMBBBFK.',
    'KHFK.....KAK....KGGAGGK.......KMBBFHMK',
    'KHFBK....KAK...KSSKAKSSK.....KMMBBFHMK',
    'KHFBBMK..KAK...KSKAAAKSK....KMMBBBFHK.',
    'KWFBBBMK.KAK....KKGGGKK....KMMBBBFHHK.',
    'KWWFBBBMKKAK..KKGGWWWHGKK.KMMBBBFHHWK.',
    '.KWWFBBBMKAKKKGAAWWWWWWAGKMMBBBFHWWWK.',
    '.KHOFBBBBMMKKGAAHWWWWWWFAGKMBBBFFHWWK.',
    '..KHOFBBBBMMKAAHFFWWWWFFAAKMBBFFHWWK..',
    '..KHHFFBBBBMKKAAAGGGGGGGAAKMBFFHWWK...',
    '...KHHFFBBBBMMKAAAGGAGGGAAKFFFHWWK....',
    '....KWWFFBBBBBKAGGAADAGGAKFFHHWWK.....',
    '.....KWWFFFOOFKAGADDDADAGKHHHHWK......',
    '......KWWWWFKKKADDDDDDDDAKKWWKK.......',
    '.......KKKKKAK.KADDDGDDDAK.KK.........',
    '...........KAK.KADDDGDDDAK............',
    '...........KAK.KADDDDDDDAK............',
    '...........KAK.KADDKKGDDAK............',
    '...........KAK.KADK..KGDAK............',
    '...........KAK.KGGK..KGGAK............',
    '...........KAK.KDDK..KDDDK............',
    '...........KK..KKKK..KKKKK............',
    '......................................',
  ];

  cachedBank = {
    classes,
    classIconUrls: {
      sorceress: toScaledDataUrl(classes.sorceress.frames[0]!, 4),
      monk: toScaledDataUrl(classes.monk.frames[0]!, 4),
      witch: toScaledDataUrl(classes.witch.frames[0]!, 4),
      ranger: toScaledDataUrl(classes.ranger.frames[0]!, 4),
      warrior: toScaledDataUrl(classes.warrior.frames[0]!, 4),
    },
    enemies: {
      slime: makeAnimated([SLIME_FRAME_1, SLIME_FRAME_2], SLIME_PALETTE),
      bat: makeAnimated([BAT_FRAME_1, BAT_FRAME_2], BAT_PALETTE),
      cultist: makeAnimated([CULTIST_FRAME_1, CULTIST_FRAME_2], CULTIST_PALETTE),
      golem: makeAnimated([GOLEM_FRAME_1, GOLEM_FRAME_2], GOLEM_PALETTE),
      elite: makeAnimated([ELITE_FRAME_1, ELITE_FRAME_2], ELITE_PALETTE),
      boss: makeAnimated([BOSS_FRAME_1, BOSS_FRAME_2], BOSS_PALETTE),
    },
    arbiter: makeAnimated([ARBITER_FRAME_1, ARBITER_FRAME_2], ARBITER_PALETTE),
    pickups,
    props: {
      treeGreen: bakeSprite(TREE_GRID, TREE_PALETTE_GREEN),
      treeAutumn: bakeSprite(TREE_GRID, TREE_PALETTE_AUTUMN),
      tallGrass: bakeSprite(TALL_GRASS_GRID, {
        K: '#0e1d12',
        H: '#4a8536',
        G: '#2a5a27',
        D: '#18381b',
      }),
      rock: bakeSprite(ROCK_GRID, {
        K: '#14171f',
        L: '#9aa4b5',
        G: '#646e80',
        D: '#3d4452',
      }),
      desertRock: bakeSprite(ROCK_GRID, {
        K: '#261e16',
        L: '#d4c3a3',
        G: '#a68d6c',
        D: '#705b42',
      }),
      tower: bakeSprite(TOWER_GRID, TOWER_PALETTE),
      waypoint: bakeSprite(WAYPOINT_GRID, WAYPOINT_PALETTE),
      wallCopper: bakeSprite(WALL_SEGMENT_GRID, WALL_COPPER_PALETTE),
      wallIron: bakeSprite(WALL_SEGMENT_GRID, WALL_IRON_PALETTE),
      obelisk: bakeSprite(OBELISK_GRID, OBELISK_PALETTE),
      bossAltar: bakeSprite(BOSS_ALTAR_GRID, {
        K: '#1a0c0e',
        G: '#c98a22',
        H: '#fde68a',
        D: '#6e4512',
        R: '#b91c1c',
        F: '#f97316',
        Y: '#fef08a',
      }),
      shopPortal: bakeSprite(SHOP_PORTAL_GRID, {
        K: '#0f172a',
        G: '#d4a65a',
        H: '#fef08a',
        D: '#755320',
        C: '#38bdf8',
        W: '#e0f2fe',
        Y: '#fef9c3',
      }),
      breachHand: bakeSprite(BREACH_HAND_GRID, {
        K: '#160824',
        P: '#9333ea',
        L: '#d8b4fe',
        W: '#faf5ff',
        D: '#4c1d95',
      }),
      ritualAltar: bakeSprite(RITUAL_ALTAR_GRID, {
        K: '#1a090d',
        R: '#e11d48',
        Y: '#fde047',
        D: '#44333a',
        W: '#f1f5f9',
        G: '#9ca3af',
      }),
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
      magnet: toScaledDataUrl(pickups.xp_magnet, 4),
    },
    supportIconUrl: toScaledDataUrl(supportIcon, 3),
    spiritIconUrl: toScaledDataUrl(spiritIcon, 3),
    lifeFlaskIcon,
    chaosOrbUrl: chaosOrbAssetUrl,
  };

  return cachedBank;
}
