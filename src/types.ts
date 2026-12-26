export type GameMode = 'ai' | 'versus' | 'practice';
export type Difficulty = 'apprentice' | 'ronin' | 'master';
export type ArenaId = 'bamboo-village' | 'moonlit-dojo' | 'crimson-shrine';
export type FighterId = 'kuro' | 'akane' | 'kage' | 'raijin' | 'kenshin' | 'yuki';
export type WeaponType = 'katana' | 'glaive' | 'twinblades' | 'odachi' | 'naginata';

export type MatchPhase =
  | 'title'
  | 'intro'
  | 'fighting'
  | 'round-over'
  | 'match-over';

export type FighterState =
  | 'idle'
  | 'walk-forward'
  | 'walk-back'
  | 'jump'
  | 'crouch'
  | 'block'
  | 'dash-forward'
  | 'dash-back'
  | 'attack'
  | 'hitstun'
  | 'guard-break'
  | 'parry-stun'
  | 'parry-success'
  | 'shadow-activate'
  | 'knockdown'
  | 'ko'
  | 'victory';

export type MoveId =
  | 'light1'
  | 'light2'
  | 'light3'
  | 'heavy'
  | 'kick'
  | 'air-slash'
  | 'shadow-strike';

export interface FighterProfile {
  id: FighterId;
  name: string;
  title: string;
  weapon: WeaponType;
  weaponName: string;
  description: string;
  modelUrl: string;
  modelFormat: 'vrm' | 'glb';
  headgear: 'kasa' | 'kabuto' | 'shinobi';
  stats: {
    power: number;     // 1-10
    speed: number;     // 1-10
    reach: number;     // 1-10
    shadow?: number;   // 1-10
  };
  palette: {
    cloth: number;
    armor: number;
    accent: number;
    scarf: number;
    bladeGlow: number;
    shadowGlow: number;
    skin: number;
  };
  maxHpDisplay: number; // Shadow Fight style numeric display (e.g. 3200)
  moveSpeed: number;
  damageScale: number;
  reachScale: number;
  speedScale: number;
}

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  subtitle: string;
  isDaylight?: boolean;
  skyTop: number;
  skyMid: number;
  skyBottom: number;
  fogColor: number;
  fogDensity: number;
  moonColor: number;
  moonGlow: number;
  keyLightColor: number;
  keyLightIntensity: number;
  rimLightColor: number;
  rimLightIntensity: number;
  lanternColor: number;
  petalColor: number;
  floorColor: number;
  floorAccent: number;
}

export interface JointPose {
  hipY: number;
  hipZ?: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  lShoulderX: number;
  lShoulderY: number;
  lShoulderZ: number;
  lElbowX: number;
  rShoulderX: number;
  rShoulderY: number;
  rShoulderZ: number;
  rElbowX: number;
  weaponPitch: number;
  weaponRoll: number;
  weaponYaw: number;
  offhandPitch?: number;
  offhandRoll?: number;
  offhandYaw?: number;
  lHipX: number;
  lHipZ: number;
  lKneeX: number;
  rHipX: number;
  rHipZ: number;
  rKneeX: number;
}

export interface MoveKeyframe {
  t: number;
  pose: Partial<JointPose>;
}

export interface MoveDefinition {
  id: MoveId;
  name: string;
  duration: number;
  activeStart: number;
  activeEnd: number;
  cancelStart: number;
  nextCombo?: MoveId;
  damage: number;
  chipDamage: number;
  guardDamage: number;
  range: number;
  heightMin: number;
  heightMax: number;
  hitstun: number;
  blockstun: number;
  knockback: number;
  hitStop: number;
  lungeSpeed: number;
  lungeStart: number;
  lungeEnd: number;
  isLow?: boolean;
  isUnblockable?: boolean;
  isHeavy?: boolean;
  isShadow?: boolean;
  shadowGainHit: number;
  shadowGainBlock: number;
  usesKick?: boolean;
  activeHands?: 'right' | 'left' | 'both';
  trailColor?: number;
  keyframes: MoveKeyframe[];
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  light: boolean;
  heavy: boolean;
  kick: boolean;
  block: boolean;
  dash: boolean;
  shadow: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  kickPressed: boolean;
  upPressed: boolean;
  dashPressed: boolean;
  shadowPressed: boolean;
  blockPressed: boolean;
}

export interface LoadingHudData {
  previewReady: boolean;
  previewProgress: number;
  previewName: string;
  previewError: boolean;
  duelReady: boolean;
  duelProgress: number;
}

export interface HudState {
  phase: MatchPhase;
  round: number;
  timer: number;
  p1: FighterHudData;
  p2: FighterHudData;
  bannerText: string;
  bannerSubtext: string;
  bannerTone: 'gold' | 'crimson' | 'shadow' | 'neutral';
  winnerSlot: 1 | 2 | null;
  loading: LoadingHudData;
}

export interface FighterHudData {
  id: FighterId;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  hpDisplay: number;
  maxHpDisplay: number;
  trailHp: number;
  shadow: number;
  shadowActive: boolean;
  guard: number;
  roundsWon: number;
  combo: number;
  callout: string;
  calloutTone: 'gold' | 'cyan' | 'crimson';
  calloutTimer: number;
}
