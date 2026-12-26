import { FighterProfile, WeaponType } from '../types';

export interface WeaponSpec {
  id: WeaponType;
  name: string;
  shortName: string;
  category: string;
  description: string;
  powerDelta: number;   // added to base 1..10 stat
  speedDelta: number;
  reachDelta: number;
  shadowDelta: number;
  damageMult: number;
  reachMult: number;
  speedMult: number;
  iconSvg: string;
}

export const WEAPONS: Record<WeaponType, WeaponSpec> = {
  katana: {
    id: 'katana',
    name: 'Kurogane Katana',
    shortName: 'Katana',
    category: 'Precision Blade',
    description: 'Razor-curved iaido steel balancing lethal cuts, crisp speed, and clean parries.',
    powerDelta: 1,
    speedDelta: 1,
    reachDelta: 0,
    shadowDelta: 0,
    damageMult: 1.04,
    reachMult: 1.02,
    speedMult: 1.03,
    iconSvg:
      '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none"><path d="M8 32L14 26M12 24L16 28M15 25C21 19 27 13 33 6C30 14 25 20 17 27" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  glaive: {
    id: 'glaive',
    name: 'Tempest Energy Glaive',
    shortName: 'Energy Glaive',
    category: 'Twin-Tipped Pole',
    description: 'High-velocity twin-bladed energy glaive engineered for wide sweeping arcs.',
    powerDelta: 0,
    speedDelta: 1,
    reachDelta: 2,
    shadowDelta: 1,
    damageMult: 1.0,
    reachMult: 1.16,
    speedMult: 1.05,
    iconSvg:
      '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none"><path d="M7 33L33 7M29 5L35 5L35 11L30 12L28 10L29 5ZM5 29L11 35L6 35L5 29Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  twinblades: {
    id: 'twinblades',
    name: 'Eclipse Twin Kodachi',
    shortName: 'Twin Kodachi',
    category: 'Dual Assassin Blades',
    description: 'Lightning dual short blades built for relentless combos and rapid Shadow charge.',
    powerDelta: -1,
    speedDelta: 2,
    reachDelta: -1,
    shadowDelta: 2,
    damageMult: 0.94,
    reachMult: 0.90,
    speedMult: 1.16,
    iconSvg:
      '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none"><path d="M10 30L28 10M11 24L15 28M30 30L12 10M29 24L25 28" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  odachi: {
    id: 'odachi',
    name: 'Raikiri War Odachi',
    shortName: 'War Odachi',
    category: 'Heavy Greatsword',
    description: 'Colossal thunder-forged greatsword with crushing guard-shattering blows.',
    powerDelta: 2,
    speedDelta: -2,
    reachDelta: 2,
    shadowDelta: 0,
    damageMult: 1.18,
    reachMult: 1.15,
    speedMult: 0.89,
    iconSvg:
      '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none"><path d="M5 35L13 27M10 24L16 30M14 26C21 19 28 11 35 4C33 14 26 22 17 29" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  naginata: {
    id: 'naginata',
    name: 'Golden Dragon Naginata',
    shortName: 'Dragon Naginata',
    category: 'Imperial Polearm',
    description: 'Long-shafted curved temple blade commanding maximum spacing and aerial control.',
    powerDelta: 1,
    speedDelta: -1,
    reachDelta: 3,
    shadowDelta: 1,
    damageMult: 1.05,
    reachMult: 1.22,
    speedMult: 0.96,
    iconSvg:
      '<svg aria-hidden="true" viewBox="0 0 40 40" fill="none"><path d="M6 34L26 14M25 15C28 11 32 8 35 5C35 10 32 14 27 17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  }
};

export const WEAPON_LIST: WeaponSpec[] = [
  WEAPONS.katana,
  WEAPONS.glaive,
  WEAPONS.twinblades,
  WEAPONS.odachi,
  WEAPONS.naginata
];

const clampStat = (v: number): number => Math.max(3, Math.min(10, Math.round(v)));

/**
 * Merges a warrior's base profile with any player-selected weapon so both 3D visuals
 * and actual combat damage/reach/speed reflect the chosen loadout.
 */
export function buildLoadoutProfile(base: FighterProfile, weaponId: WeaponType): FighterProfile {
  const w = WEAPONS[weaponId];
  const baseShadow = base.stats.shadow ?? Math.min(10, Math.round((base.stats.speed + base.stats.power) * 0.48));
  const isSignature = weaponId === base.weapon;

  return {
    ...base,
    weapon: weaponId,
    weaponName: isSignature ? base.weaponName : w.name,
    stats: {
      power: clampStat(base.stats.power + (isSignature ? 0 : w.powerDelta)),
      speed: clampStat(base.stats.speed + (isSignature ? 0 : w.speedDelta)),
      reach: clampStat(base.stats.reach + (isSignature ? 0 : w.reachDelta)),
      shadow: clampStat(baseShadow + (isSignature ? 0 : w.shadowDelta))
    },
    damageScale: Number((base.damageScale * (isSignature ? 1 : w.damageMult)).toFixed(3)),
    reachScale: Number((base.reachScale * (isSignature ? 1 : w.reachMult)).toFixed(3)),
    speedScale: Number((base.speedScale * (isSignature ? 1 : w.speedMult)).toFixed(3))
  };
}

