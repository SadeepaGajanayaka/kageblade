import { FighterId, FighterProfile } from '../types';

export const FIGHTERS: Record<FighterId, FighterProfile> = {
  kuro: {
    id: 'kuro',
    name: 'KURO',
    title: 'Iron Shogun',
    weapon: 'katana',
    weaponName: 'Kurogane Katana',
    description: 'Armored samurai warlord in crimson-laced lamellar steel with razor-sharp iaido slashes and crushing parries.',
    modelUrl: './models/KuroShogun.glb',
    modelFormat: 'glb',
    headgear: 'kabuto',
    stats: { power: 9, speed: 8, reach: 8 },
    palette: {
      cloth: 0x121824,
      armor: 0x1f2838,
      accent: 0xd9a84e,
      scarf: 0xdc2626,
      bladeGlow: 0x7dd3fc,
      shadowGlow: 0x38bdf8,
      skin: 0xdcb89b
    },
    maxHpDisplay: 3480,
    moveSpeed: 4.9,
    damageScale: 1.05,
    reachScale: 1.0,
    speedScale: 1.0
  },
  akane: {
    id: 'akane',
    name: 'AKANE',
    title: 'Azure Kasa Ronin',
    weapon: 'glaive',
    weaponName: 'Tempest Energy Glaive',
    description: 'Agile ronin beneath a ribbed bamboo kasa hat wielding a twin-tipped cyan energy glaive with sweeping reach.',
    modelUrl: './models/AkaneKasa.glb',
    modelFormat: 'glb',
    headgear: 'kasa',
    stats: { power: 8, speed: 9, reach: 10 },
    palette: {
      cloth: 0x143354,
      armor: 0x1e4a76,
      accent: 0xf0b85a,
      scarf: 0x38bdf8,
      bladeGlow: 0x38e8ff,
      shadowGlow: 0x22d3ee,
      skin: 0xe4c2a8
    },
    maxHpDisplay: 3320,
    moveSpeed: 5.2,
    damageScale: 1.0,
    reachScale: 1.15,
    speedScale: 1.05
  },
  kage: {
    id: 'kage',
    name: 'KAGE',
    title: 'Midnight Shinobi',
    weapon: 'twinblades',
    weaponName: 'Eclipse Twin Kodachi',
    description: 'Stealth shadow assassin with blinding twin-blade pressure, swift low sweeps, and phantom dashes.',
    modelUrl: './models/KageShinobi.glb',
    modelFormat: 'glb',
    headgear: 'shinobi',
    stats: { power: 7, speed: 10, reach: 7 },
    palette: {
      cloth: 0x10131a,
      armor: 0x1f2636,
      accent: 0x2dd4bf,
      scarf: 0x8b5cf6,
      bladeGlow: 0x5eead4,
      shadowGlow: 0xa78bfa,
      skin: 0xd5af91
    },
    maxHpDisplay: 3120,
    moveSpeed: 5.55,
    damageScale: 0.94,
    reachScale: 0.92,
    speedScale: 1.15
  },
  raijin: {
    id: 'raijin',
    name: 'RAIJIN',
    title: 'Storm Oni',
    weapon: 'odachi',
    weaponName: 'Raikiri War Odachi',
    description: 'Imposing horned Oni berserker swinging a massive thunder-forged Odachi greatsword that shatters guards.',
    modelUrl: './models/RaijinOni.glb',
    modelFormat: 'glb',
    headgear: 'kabuto',
    stats: { power: 10, speed: 7, reach: 10 },
    palette: {
      cloth: 0x1d1212,
      armor: 0x321c18,
      accent: 0xd97706,
      scarf: 0xb91c1c,
      bladeGlow: 0xfbbf24,
      shadowGlow: 0xf97316,
      skin: 0xc2957b
    },
    maxHpDisplay: 3760,
    moveSpeed: 4.5,
    damageScale: 1.16,
    reachScale: 1.16,
    speedScale: 0.90
  },
  kenshin: {
    id: 'kenshin',
    name: 'KENSHIN',
    title: 'Temple Monk',
    weapon: 'naginata',
    weaponName: 'Golden Dragon Naginata',
    description: 'Disciplined saffron-robed warrior monk commanding space with fluid long-arc polearm strikes and iron guard.',
    modelUrl: './models/KenshinMonk.glb',
    modelFormat: 'glb',
    headgear: 'kasa',
    stats: { power: 8, speed: 8, reach: 10 },
    palette: {
      cloth: 0xb45309,
      armor: 0xd97706,
      accent: 0xfacc15,
      scarf: 0xf59e0b,
      bladeGlow: 0xfde047,
      shadowGlow: 0xfbbf24,
      skin: 0xd9ae8f
    },
    maxHpDisplay: 3420,
    moveSpeed: 5.0,
    damageScale: 1.03,
    reachScale: 1.18,
    speedScale: 0.98
  },
  yuki: {
    id: 'yuki',
    name: 'YUKI',
    title: 'Frost Kitsune',
    weapon: 'twinblades',
    weaponName: 'Frostfang Twin Sai',
    description: 'Deadly fox-masked shrine assassin weaving glacial twin-blade flurries and agile counter-strikes.',
    modelUrl: './models/YukiKitsune.glb',
    modelFormat: 'glb',
    headgear: 'shinobi',
    stats: { power: 8, speed: 10, reach: 8 },
    palette: {
      cloth: 0xe2e8f0,
      armor: 0x94a3b8,
      accent: 0x38bdf8,
      scarf: 0xe11d48,
      bladeGlow: 0x7dd3fc,
      shadowGlow: 0x67e8f9,
      skin: 0xecd5c5
    },
    maxHpDisplay: 3180,
    moveSpeed: 5.45,
    damageScale: 0.97,
    reachScale: 0.95,
    speedScale: 1.12
  }
};

export const FIGHTER_LIST: FighterProfile[] = [
  FIGHTERS.kuro,
  FIGHTERS.akane,
  FIGHTERS.kage,
  FIGHTERS.raijin,
  FIGHTERS.kenshin,
  FIGHTERS.yuki
];
