import { ArenaConfig, ArenaId } from '../types';

export const ARENAS: Record<ArenaId, ArenaConfig> = {
  'bamboo-village': {
    id: 'bamboo-village',
    name: 'Misty Bamboo Village',
    subtitle: 'Shadowed emerald grove framed by weathered dojo huts',
    isDaylight: true,
    skyTop: 0x16241d,
    skyMid: 0x2c4235,
    skyBottom: 0x5c7560,
    fogColor: 0x1e2f23,
    fogDensity: 0.022,
    moonColor: 0xe6f4e0,
    moonGlow: 0x86efac,
    keyLightColor: 0xfff0d4,
    keyLightIntensity: 2.15,
    rimLightColor: 0x86efac,
    rimLightIntensity: 1.85,
    lanternColor: 0xffa94d,
    petalColor: 0xb7d982,
    floorColor: 0x221d14,
    floorAccent: 0x3b3122
  },
  'moonlit-dojo': {
    id: 'moonlit-dojo',
    name: 'Moonlit Bamboo Bridge',
    subtitle: 'Midnight sanctuary beneath a pale harvest moon',
    isDaylight: false,
    skyTop: 0x050914,
    skyMid: 0x0f1c36,
    skyBottom: 0x1e3554,
    fogColor: 0x0d182b,
    fogDensity: 0.028,
    moonColor: 0xeef6ff,
    moonGlow: 0x7dd3fc,
    keyLightColor: 0xcfe8ff,
    keyLightIntensity: 2.4,
    rimLightColor: 0x60a5fa,
    rimLightIntensity: 3.1,
    lanternColor: 0xff9b42,
    petalColor: 0xffd1e6,
    floorColor: 0x161d29,
    floorAccent: 0x2a364c
  },
  'crimson-shrine': {
    id: 'crimson-shrine',
    name: 'Crimson Torii Courtyard',
    subtitle: 'Sacred mountain shrine bathed in dusk fire',
    isDaylight: false,
    skyTop: 0x14070e,
    skyMid: 0x451220,
    skyBottom: 0xb8412b,
    fogColor: 0x2a1018,
    fogDensity: 0.026,
    moonColor: 0xffd29d,
    moonGlow: 0xf97316,
    keyLightColor: 0xffb982,
    keyLightIntensity: 2.6,
    rimLightColor: 0xf97316,
    rimLightIntensity: 3.2,
    lanternColor: 0xffae42,
    petalColor: 0xff6b4a,
    floorColor: 0x1d161a,
    floorAccent: 0x3b262a
  }
};

export const ARENA_LIST: ArenaConfig[] = [
  ARENAS['bamboo-village'],
  ARENAS['moonlit-dojo'],
  ARENAS['crimson-shrine']
];
