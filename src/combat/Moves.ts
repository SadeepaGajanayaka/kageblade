import { JointPose, MoveDefinition, MoveId, WeaponType } from '../types';
import { DEFAULT_POSE } from '../graphics/FighterRig';

export function clonePose(base: JointPose, overrides?: Partial<JointPose>): JointPose {
  return overrides ? { ...base, ...overrides } : { ...base };
}

export function lerpPose(a: JointPose, b: JointPose, t: number): JointPose {
  const s = Math.max(0, Math.min(1, t));
  return {
    hipY: a.hipY + (b.hipY - a.hipY) * s,
    hipZ: (a.hipZ ?? 0) + ((b.hipZ ?? 0) - (a.hipZ ?? 0)) * s,
    torsoPitch: a.torsoPitch + (b.torsoPitch - a.torsoPitch) * s,
    torsoYaw: a.torsoYaw + (b.torsoYaw - a.torsoYaw) * s,
    torsoRoll: a.torsoRoll + (b.torsoRoll - a.torsoRoll) * s,
    headPitch: a.headPitch + (b.headPitch - a.headPitch) * s,
    headYaw: a.headYaw + (b.headYaw - a.headYaw) * s,
    lShoulderX: a.lShoulderX + (b.lShoulderX - a.lShoulderX) * s,
    lShoulderY: a.lShoulderY + (b.lShoulderY - a.lShoulderY) * s,
    lShoulderZ: a.lShoulderZ + (b.lShoulderZ - a.lShoulderZ) * s,
    lElbowX: a.lElbowX + (b.lElbowX - a.lElbowX) * s,
    rShoulderX: a.rShoulderX + (b.rShoulderX - a.rShoulderX) * s,
    rShoulderY: a.rShoulderY + (b.rShoulderY - a.rShoulderY) * s,
    rShoulderZ: a.rShoulderZ + (b.rShoulderZ - a.rShoulderZ) * s,
    rElbowX: a.rElbowX + (b.rElbowX - a.rElbowX) * s,
    weaponPitch: a.weaponPitch + (b.weaponPitch - a.weaponPitch) * s,
    weaponRoll: a.weaponRoll + (b.weaponRoll - a.weaponRoll) * s,
    weaponYaw: a.weaponYaw + (b.weaponYaw - a.weaponYaw) * s,
    offhandPitch: (a.offhandPitch ?? 0) + ((b.offhandPitch ?? 0) - (a.offhandPitch ?? 0)) * s,
    offhandRoll: (a.offhandRoll ?? 0) + ((b.offhandRoll ?? 0) - (a.offhandRoll ?? 0)) * s,
    offhandYaw: (a.offhandYaw ?? 0) + ((b.offhandYaw ?? 0) - (a.offhandYaw ?? 0)) * s,
    lHipX: a.lHipX + (b.lHipX - a.lHipX) * s,
    lHipZ: a.lHipZ + (b.lHipZ - a.lHipZ) * s,
    lKneeX: a.lKneeX + (b.lKneeX - a.lKneeX) * s,
    rHipX: a.rHipX + (b.rHipX - a.rHipX) * s,
    rHipZ: a.rHipZ + (b.rHipZ - a.rHipZ) * s,
    rKneeX: a.rKneeX + (b.rKneeX - a.rKneeX) * s
  };
}

export function sampleMovePose(move: MoveDefinition, progress: number): JointPose {
  const t = Math.max(0, Math.min(1, progress));
  const frames = move.keyframes;
  if (frames.length === 0) return { ...DEFAULT_POSE };

  let prev = frames[0];
  let next = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (t >= frames[i].t && t <= frames[i + 1].t) {
      prev = frames[i];
      next = frames[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.t - prev.t);
  const raw = Math.max(0, Math.min(1, (t - prev.t) / span));
  // Smoothstep easing for crisp organic martial acceleration
  const eased = raw * raw * (3 - 2 * raw);
  return lerpPose(clonePose(DEFAULT_POSE, prev.pose), clonePose(DEFAULT_POSE, next.pose), eased);
}

export const MOVES: Record<MoveId, MoveDefinition> = {
  light1: {
    id: 'light1',
    name: 'Swift Slash',
    duration: 0.42,
    activeStart: 0.28,
    activeEnd: 0.54,
    cancelStart: 0.46,
    nextCombo: 'light2',
    damage: 9,
    chipDamage: 1.5,
    guardDamage: 12,
    range: 2.18,
    heightMin: 0.35,
    heightMax: 1.9,
    hitstun: 0.23,
    blockstun: 0.16,
    knockback: 3.8,
    hitStop: 0.045,
    lungeSpeed: 3.1,
    lungeStart: 0.14,
    lungeEnd: 0.42,
    shadowGainHit: 10,
    shadowGainBlock: 5,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.92,
          torsoPitch: 0.16,
          torsoYaw: -0.65,
          rShoulderX: -0.95,
          rShoulderY: -0.75,
          rShoulderZ: -0.45,
          rElbowX: -1.1,
          weaponPitch: 0.45,
          weaponRoll: -0.8,
          lShoulderX: -0.35,
          lElbowX: -1.25
        }
      },
      {
        t: 0.42,
        pose: {
          hipY: 0.88,
          torsoPitch: 0.24,
          torsoYaw: 0.88,
          headYaw: -0.6,
          rShoulderX: -1.35,
          rShoulderY: 0.85,
          rShoulderZ: -0.15,
          rElbowX: -0.15,
          weaponPitch: 0.25,
          weaponRoll: 1.05,
          lShoulderX: 0.45,
          lElbowX: -0.7,
          lHipX: -0.5,
          lKneeX: 0.65,
          rHipX: 0.46,
          rKneeX: 0.32
        }
      },
      {
        t: 1.0,
        pose: {
          hipY: 0.94,
          torsoPitch: 0.1,
          torsoYaw: 0.42,
          rShoulderX: -0.62,
          rShoulderY: 0.2,
          rElbowX: -0.75,
          weaponPitch: 0.3,
          weaponRoll: 0.25
        }
      }
    ]
  },

  light2: {
    id: 'light2',
    name: 'Rising Fang',
    duration: 0.46,
    activeStart: 0.26,
    activeEnd: 0.56,
    cancelStart: 0.48,
    nextCombo: 'light3',
    damage: 11,
    chipDamage: 2,
    guardDamage: 15,
    range: 2.26,
    heightMin: 0.25,
    heightMax: 2.1,
    hitstun: 0.26,
    blockstun: 0.18,
    knockback: 4.4,
    hitStop: 0.052,
    lungeSpeed: 3.5,
    lungeStart: 0.12,
    lungeEnd: 0.44,
    shadowGainHit: 11,
    shadowGainBlock: 5,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.84,
          torsoPitch: 0.28,
          torsoYaw: 0.85,
          rShoulderX: -0.25,
          rShoulderY: 0.65,
          rShoulderZ: -0.2,
          rElbowX: -0.45,
          weaponPitch: 0.95,
          weaponRoll: 1.25
        }
      },
      {
        t: 0.44,
        pose: {
          hipY: 0.97,
          torsoPitch: -0.05,
          torsoYaw: -0.68,
          headYaw: 0.48,
          rShoulderX: -2.05,
          rShoulderY: -0.45,
          rShoulderZ: -0.30,
          rElbowX: -0.22,
          weaponPitch: -0.20,
          weaponRoll: -0.85,
          lShoulderX: 0.35,
          lShoulderZ: 0.38,
          lElbowX: -0.42,
          lHipX: 0.32,
          rHipX: -0.38,
          rKneeX: 0.48
        }
      },
      {
        t: 1.0,
        pose: {
          hipY: 0.95,
          torsoYaw: 0.2,
          rShoulderX: -0.8,
          rElbowX: -0.85
        }
      }
    ]
  },

  light3: {
    id: 'light3',
    name: 'Crescent Finisher',
    duration: 0.58,
    activeStart: 0.34,
    activeEnd: 0.62,
    cancelStart: 0.99,
    damage: 16,
    chipDamage: 3.5,
    guardDamage: 22,
    range: 2.45,
    heightMin: 0.2,
    heightMax: 2.05,
    hitstun: 0.36,
    blockstun: 0.24,
    knockback: 8.6,
    hitStop: 0.082,
    lungeSpeed: 4.8,
    lungeStart: 0.16,
    lungeEnd: 0.48,
    isHeavy: true,
    shadowGainHit: 15,
    shadowGainBlock: 8,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.86,
          torsoPitch: 0.22,
          torsoYaw: -1.25,
          rShoulderX: -1.5,
          rShoulderY: -0.85,
          rShoulderZ: -0.7,
          rElbowX: -0.45,
          weaponPitch: 0.15,
          weaponRoll: -1.3
        }
      },
      {
        t: 0.45,
        pose: {
          hipY: 0.82,
          torsoPitch: 0.34,
          torsoYaw: 1.35,
          headYaw: -0.85,
          rShoulderX: -1.45,
          rShoulderY: 1.1,
          rShoulderZ: -0.2,
          rElbowX: -0.08,
          weaponPitch: 0.3,
          weaponRoll: 1.4,
          lShoulderX: 0.7,
          lShoulderZ: 0.65,
          lHipX: -0.68,
          lKneeX: 0.82,
          rHipX: 0.62,
          rKneeX: 0.28
        }
      },
      {
        t: 0.75,
        pose: {
          hipY: 0.86,
          torsoPitch: 0.26,
          torsoYaw: 1.1,
          rShoulderX: -1.0,
          rShoulderY: 0.8,
          rElbowX: -0.25,
          weaponPitch: 0.45
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  heavy: {
    id: 'heavy',
    name: 'Heaven Splitter',
    duration: 0.72,
    activeStart: 0.42,
    activeEnd: 0.66,
    cancelStart: 0.99,
    damage: 22,
    chipDamage: 5,
    guardDamage: 38,
    range: 2.52,
    heightMin: 0.1,
    heightMax: 2.3,
    hitstun: 0.38,
    blockstun: 0.26,
    knockback: 9.2,
    hitStop: 0.095,
    lungeSpeed: 4.9,
    lungeStart: 0.28,
    lungeEnd: 0.52,
    isHeavy: true,
    shadowGainHit: 17,
    shadowGainBlock: 10,
    trailColor: 0xfbbf24,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.94,
          torsoPitch: -0.10,
          torsoYaw: -0.45,
          rShoulderX: -2.15,
          rShoulderY: -0.25,
          rShoulderZ: -0.22,
          rElbowX: -0.55,
          // Off-hand counterbalances cleanly down & forward instead of awkwardly mirroring overhead!
          lShoulderX: -0.35,
          lShoulderY: 0.2,
          lShoulderZ: 0.35,
          lElbowX: -0.55,
          weaponPitch: -0.25
        }
      },
      {
        t: 0.32,
        pose: {
          hipY: 0.99,
          torsoPitch: -0.16,
          torsoYaw: -0.55,
          rShoulderX: -2.45,
          rShoulderY: -0.15,
          rElbowX: -0.42,
          lShoulderX: -0.42,
          lShoulderZ: 0.42,
          lElbowX: -0.5,
          weaponPitch: -0.40,
          lHipX: -0.2,
          rHipX: 0.3
        }
      },
      {
        t: 0.54,
        pose: {
          hipY: 0.78,
          torsoPitch: 0.46,
          torsoYaw: 0.58,
          headPitch: -0.18,
          rShoulderX: -0.55,
          rShoulderY: 0.35,
          rElbowX: -0.14,
          lShoulderX: 0.52,
          lShoulderZ: 0.45,
          lElbowX: -0.35,
          weaponPitch: 0.95,
          lHipX: -0.68,
          lKneeX: 0.85,
          rHipX: 0.65,
          rKneeX: 0.25
        }
      },
      {
        t: 0.78,
        pose: {
          hipY: 0.78,
          torsoPitch: 0.42,
          torsoYaw: 0.42,
          rShoulderX: -0.45,
          rElbowX: -0.22,
          weaponPitch: 1.12
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  kick: {
    id: 'kick',
    name: 'Shadow Sweep Kick',
    duration: 0.46,
    activeStart: 0.26,
    activeEnd: 0.54,
    cancelStart: 0.52,
    nextCombo: 'light2',
    damage: 10,
    chipDamage: 1.5,
    guardDamage: 18,
    range: 1.96,
    heightMin: 0.0,
    heightMax: 1.35,
    hitstun: 0.25,
    blockstun: 0.18,
    knockback: 6.2,
    hitStop: 0.055,
    lungeSpeed: 3.4,
    lungeStart: 0.14,
    lungeEnd: 0.40,
    isLow: true,
    usesKick: true,
    shadowGainHit: 12,
    shadowGainBlock: 5,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.88,
          torsoPitch: -0.12,
          torsoYaw: -0.55,
          rHipX: -1.15,
          rKneeX: 1.55,
          lHipX: 0.15,
          lKneeX: 0.32,
          rShoulderX: -0.45,
          lShoulderX: -0.65
        }
      },
      {
        t: 0.42,
        pose: {
          hipY: 0.94,
          torsoPitch: -0.34,
          torsoYaw: 0.65,
          torsoRoll: -0.28,
          headPitch: 0.24,
          rHipX: -1.62,
          rHipZ: -0.18,
          rKneeX: 0.06,
          lHipX: 0.14,
          lKneeX: 0.24,
          rShoulderX: 0.55,
          rElbowX: -0.6,
          lShoulderX: -0.85,
          lElbowX: -1.1,
          weaponPitch: 0.7
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  'air-slash': {
    id: 'air-slash',
    name: 'Falling Moon',
    duration: 0.42,
    activeStart: 0.24,
    activeEnd: 0.72,
    cancelStart: 0.99,
    damage: 15,
    chipDamage: 3,
    guardDamage: 20,
    range: 2.35,
    heightMin: 0.1,
    heightMax: 2.6,
    hitstun: 0.44,
    blockstun: 0.26,
    knockback: 4.2,
    hitStop: 0.068,
    lungeSpeed: 3.4,
    lungeStart: 0.1,
    lungeEnd: 0.6,
    shadowGainHit: 14,
    shadowGainBlock: 6,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.95,
          torsoPitch: -0.18,
          rShoulderX: -2.6,
          rElbowX: -0.4,
          lHipX: -0.85,
          lKneeX: 1.25,
          rHipX: -0.55,
          rKneeX: 1.1
        }
      },
      {
        t: 0.46,
        pose: {
          hipY: 0.92,
          torsoPitch: 0.45,
          torsoYaw: 0.7,
          rShoulderX: -0.75,
          rShoulderY: 0.55,
          rElbowX: -0.12,
          weaponPitch: 0.85,
          lHipX: -0.65,
          lKneeX: 0.95,
          rHipX: 0.35,
          rKneeX: 0.5
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  'shadow-strike': {
    id: 'shadow-strike',
    name: 'KAGE BLINK SLASH',
    duration: 0.62,
    activeStart: 0.26,
    activeEnd: 0.64,
    cancelStart: 0.99,
    damage: 34,
    chipDamage: 12,
    guardDamage: 65,
    range: 3.05,
    heightMin: 0.0,
    heightMax: 2.4,
    hitstun: 0.72,
    blockstun: 0.42,
    knockback: 9.2,
    hitStop: 0.145,
    lungeSpeed: 13.8,
    lungeStart: 0.16,
    lungeEnd: 0.48,
    isHeavy: true,
    isShadow: true,
    shadowGainHit: 0,
    shadowGainBlock: 0,
    trailColor: 0x38bdf8,
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.68,
          torsoPitch: 0.58,
          torsoYaw: -0.95,
          rShoulderX: -0.3,
          rShoulderY: -0.95,
          rElbowX: -1.45,
          weaponPitch: 0.4,
          weaponRoll: -1.35,
          lHipX: -0.85,
          lKneeX: 1.2,
          rHipX: 0.85,
          rKneeX: 0.35
        }
      },
      {
        t: 0.36,
        pose: {
          hipY: 0.78,
          torsoPitch: 0.48,
          torsoYaw: 1.45,
          headYaw: -0.8,
          rShoulderX: -1.45,
          rShoulderY: 1.25,
          rElbowX: -0.05,
          weaponPitch: 0.2,
          weaponRoll: 1.45,
          lShoulderX: 0.75,
          lShoulderZ: 0.55,
          lHipX: -0.7,
          lKneeX: 0.85,
          rHipX: 0.75,
          rKneeX: 0.22
        }
      },
      {
        t: 0.74,
        pose: {
          hipY: 0.82,
          torsoPitch: 0.3,
          torsoYaw: 1.15,
          rShoulderX: -1.05,
          rShoulderY: 0.9,
          rElbowX: -0.18,
          weaponPitch: 0.35
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  }
};

// Authentic Two-Handed Dual-Wield Choreography for Eclipse Twin Kodachi!
// Alternates Left-Hand reverse slashes, Right-Hand rising cuts, synchronized Dual-Arm X-Scissor finishers,
// and Dual-Blade Overhead Guillotine & Phantom Eclipse strikes with per-hand glowing blade trails.
export const TWINBLADE_MOVES: Record<MoveId, MoveDefinition> = {
  light1: {
    ...MOVES.light1,
    name: 'Shadow Left Fang',
    activeHands: 'left',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.90,
          torsoPitch: 0.16,
          torsoYaw: 0.62,
          headYaw: -0.35,
          // Left hand coils wide & back for a blinding off-hand opener
          lShoulderX: -0.78,
          lShoulderY: 0.68,
          lShoulderZ: 0.52,
          lElbowX: -1.12,
          offhandPitch: 0.42,
          offhandRoll: 0.72,
          // Right hand stays poised in shinobi guard
          rShoulderX: -0.60,
          rShoulderY: -0.22,
          rShoulderZ: -0.28,
          rElbowX: -0.82,
          weaponPitch: 0.15
        }
      },
      {
        t: 0.42,
        pose: {
          hipY: 0.86,
          torsoPitch: 0.24,
          torsoYaw: -0.86,
          headYaw: 0.56,
          // Left arm slashes cleanly across the front
          lShoulderX: -1.46,
          lShoulderY: -0.92,
          lShoulderZ: 0.16,
          lElbowX: -0.14,
          offhandPitch: -0.35,
          offhandRoll: -0.95,
          // Right blade pulls back cleanly as agile counterbalance
          rShoulderX: 0.24,
          rShoulderY: -0.36,
          rShoulderZ: -0.36,
          rElbowX: -0.70,
          weaponPitch: 0.35,
          lHipX: 0.46,
          lKneeX: 0.34,
          rHipX: -0.50,
          rKneeX: 0.65
        }
      },
      {
        t: 1.0,
        pose: {
          hipY: 0.92,
          torsoPitch: 0.12,
          torsoYaw: -0.25,
          lShoulderX: -0.68,
          lShoulderY: -0.18,
          lShoulderZ: 0.28,
          lElbowX: -0.72,
          rShoulderX: -0.58,
          rShoulderY: -0.18,
          rShoulderZ: -0.28,
          rElbowX: -0.76
        }
      }
    ]
  },

  light2: {
    ...MOVES.light2,
    name: 'Crimson Right Fang',
    activeHands: 'right',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.84,
          torsoPitch: 0.24,
          torsoYaw: -0.78,
          headYaw: 0.42,
          // Right hand coils low for a snappy rising counter-slash
          rShoulderX: -0.34,
          rShoulderY: -0.65,
          rShoulderZ: -0.38,
          rElbowX: -0.68,
          weaponPitch: 0.82,
          weaponRoll: -0.88,
          // Left hand flows seamlessly out of light1
          lShoulderX: -1.12,
          lShoulderY: -0.52,
          lShoulderZ: 0.22,
          lElbowX: -0.45,
          offhandPitch: -0.20
        }
      },
      {
        t: 0.44,
        pose: {
          hipY: 0.95,
          torsoPitch: -0.02,
          torsoYaw: 0.82,
          headYaw: -0.52,
          // Right blade whips high & across
          rShoulderX: -1.88,
          rShoulderY: 0.72,
          rShoulderZ: -0.22,
          rElbowX: -0.15,
          weaponPitch: -0.25,
          weaponRoll: 0.95,
          // Left blade snaps back into coiled shinobi ready stance
          lShoulderX: -0.48,
          lShoulderY: 0.38,
          lShoulderZ: 0.44,
          lElbowX: -0.92,
          offhandPitch: 0.25,
          lHipX: -0.42,
          lKneeX: 0.56,
          rHipX: 0.36,
          rKneeX: 0.32
        }
      },
      {
        t: 1.0,
        pose: {
          hipY: 0.92,
          torsoYaw: 0.16,
          rShoulderX: -0.62,
          rShoulderZ: -0.28,
          rElbowX: -0.78,
          lShoulderX: -0.64,
          lShoulderZ: 0.30,
          lElbowX: -0.70
        }
      }
    ]
  },

  light3: {
    ...MOVES.light3,
    name: 'Twin Scissor Eclipse',
    activeHands: 'both',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.84,
          torsoPitch: 0.20,
          torsoYaw: 0,
          // BOTH arms flare wide open like razor wings
          rShoulderX: -1.18,
          rShoulderY: -0.76,
          rShoulderZ: -0.92,
          rElbowX: -0.30,
          weaponPitch: 0.12,
          weaponRoll: -0.95,
          lShoulderX: -1.18,
          lShoulderY: 0.76,
          lShoulderZ: 0.92,
          lElbowX: -0.30,
          offhandPitch: 0.12,
          offhandRoll: 0.95,
          lHipX: -0.35,
          lKneeX: 0.58,
          rHipX: 0.35,
          rKneeX: 0.52
        }
      },
      {
        t: 0.44,
        pose: {
          hipY: 0.80,
          torsoPitch: 0.34,
          torsoYaw: 0.04,
          headPitch: -0.12,
          // BOTH blades slam inward in a devastating X-Scissor cross!
          rShoulderX: -1.44,
          rShoulderY: 0.86,
          rShoulderZ: -0.12,
          rElbowX: -0.14,
          weaponPitch: 0.26,
          weaponRoll: 1.05,
          lShoulderX: -1.44,
          lShoulderY: -0.86,
          lShoulderZ: 0.12,
          lElbowX: -0.14,
          offhandPitch: -0.26,
          offhandRoll: -1.05,
          lHipX: -0.66,
          lKneeX: 0.82,
          rHipX: 0.62,
          rKneeX: 0.28
        }
      },
      {
        t: 0.74,
        pose: {
          hipY: 0.86,
          torsoPitch: 0.22,
          torsoYaw: 0,
          rShoulderX: -1.05,
          rShoulderY: 0.42,
          rShoulderZ: -0.32,
          rElbowX: -0.35,
          lShoulderX: -1.05,
          lShoulderY: -0.42,
          lShoulderZ: 0.32,
          lElbowX: -0.35
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  heavy: {
    ...MOVES.heavy,
    name: 'Dual Eclipse Guillotine',
    activeHands: 'both',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.94,
          torsoPitch: -0.10,
          torsoYaw: 0,
          // BOTH blades coil upward overhead in unison
          rShoulderX: -2.05,
          rShoulderY: -0.24,
          rShoulderZ: -0.34,
          rElbowX: -0.50,
          weaponPitch: -0.25,
          lShoulderX: -2.05,
          lShoulderY: 0.24,
          lShoulderZ: 0.34,
          lElbowX: -0.50,
          offhandPitch: -0.25
        }
      },
      {
        t: 0.32,
        pose: {
          hipY: 0.99,
          torsoPitch: -0.18,
          torsoYaw: 0,
          headPitch: -0.10,
          rShoulderX: -2.38,
          rShoulderY: -0.18,
          rShoulderZ: -0.30,
          rElbowX: -0.38,
          weaponPitch: -0.40,
          lShoulderX: -2.38,
          lShoulderY: 0.18,
          lShoulderZ: 0.30,
          lElbowX: -0.38,
          offhandPitch: -0.40,
          lHipX: -0.22,
          rHipX: 0.28
        }
      },
      {
        t: 0.54,
        pose: {
          hipY: 0.76,
          torsoPitch: 0.46,
          torsoYaw: 0,
          headPitch: -0.18,
          // BOTH arms cleave straight down & outward like twin executioner axes!
          rShoulderX: -0.46,
          rShoulderY: 0.38,
          rShoulderZ: -0.38,
          rElbowX: -0.14,
          weaponPitch: 0.92,
          weaponRoll: 0.45,
          lShoulderX: -0.46,
          lShoulderY: -0.38,
          lShoulderZ: 0.38,
          lElbowX: -0.14,
          offhandPitch: 0.92,
          offhandRoll: -0.45,
          lHipX: -0.68,
          lKneeX: 0.85,
          rHipX: 0.65,
          rKneeX: 0.26
        }
      },
      {
        t: 0.78,
        pose: {
          hipY: 0.78,
          torsoPitch: 0.40,
          torsoYaw: 0,
          rShoulderX: -0.42,
          rShoulderZ: -0.34,
          rElbowX: -0.22,
          weaponPitch: 1.05,
          lShoulderX: -0.42,
          lShoulderZ: 0.34,
          lElbowX: -0.22,
          offhandPitch: 1.05
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  kick: {
    ...MOVES.kick,
    name: 'Twin-Blade Sweep',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.88,
          torsoPitch: -0.12,
          torsoYaw: -0.55,
          rHipX: -1.15,
          rKneeX: 1.55,
          lHipX: 0.15,
          lKneeX: 0.32,
          rShoulderX: -0.48,
          rShoulderZ: -0.42,
          rElbowX: -0.78,
          lShoulderX: -0.68,
          lShoulderZ: 0.42,
          lElbowX: -0.78
        }
      },
      {
        t: 0.42,
        pose: {
          hipY: 0.94,
          torsoPitch: -0.34,
          torsoYaw: 0.65,
          torsoRoll: -0.28,
          headPitch: 0.24,
          rHipX: -1.62,
          rHipZ: -0.18,
          rKneeX: 0.06,
          lHipX: 0.14,
          lKneeX: 0.24,
          // Both twin blades flared cleanly for shinobi kick balance
          rShoulderX: 0.48,
          rShoulderZ: -0.58,
          rElbowX: -0.52,
          weaponPitch: 0.55,
          lShoulderX: -0.82,
          lShoulderZ: 0.54,
          lElbowX: -0.68,
          offhandPitch: 0.45
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  'air-slash': {
    ...MOVES['air-slash'],
    name: 'Falling Twin Cross',
    activeHands: 'both',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.95,
          torsoPitch: -0.18,
          rShoulderX: -2.42,
          rShoulderZ: -0.54,
          rElbowX: -0.38,
          lShoulderX: -2.42,
          lShoulderZ: 0.54,
          lElbowX: -0.38,
          lHipX: -0.85,
          lKneeX: 1.25,
          rHipX: -0.55,
          rKneeX: 1.10
        }
      },
      {
        t: 0.46,
        pose: {
          hipY: 0.92,
          torsoPitch: 0.44,
          torsoYaw: 0,
          rShoulderX: -0.74,
          rShoulderY: 0.68,
          rShoulderZ: -0.16,
          rElbowX: -0.14,
          weaponPitch: 0.80,
          lShoulderX: -0.74,
          lShoulderY: -0.68,
          lShoulderZ: 0.16,
          lElbowX: -0.14,
          offhandPitch: 0.80,
          lHipX: -0.65,
          lKneeX: 0.95,
          rHipX: 0.35,
          rKneeX: 0.50
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  },

  'shadow-strike': {
    ...MOVES['shadow-strike'],
    name: 'PHANTOM TWIN ECLIPSE',
    activeHands: 'both',
    keyframes: [
      {
        t: 0,
        pose: {
          hipY: 0.68,
          torsoPitch: 0.56,
          torsoYaw: 0,
          // Crossed assassin coil before the shadow blink-through
          rShoulderX: -0.52,
          rShoulderY: 0.72,
          rShoulderZ: -0.22,
          rElbowX: -1.18,
          weaponPitch: 0.35,
          weaponRoll: 0.85,
          lShoulderX: -0.52,
          lShoulderY: -0.72,
          lShoulderZ: 0.22,
          lElbowX: -1.18,
          offhandPitch: 0.35,
          offhandRoll: -0.85,
          lHipX: -0.85,
          lKneeX: 1.20,
          rHipX: 0.85,
          rKneeX: 0.35
        }
      },
      {
        t: 0.36,
        pose: {
          hipY: 0.78,
          torsoPitch: 0.42,
          torsoYaw: 0,
          headPitch: -0.14,
          // Explosive double crescent slash flinging BOTH blades wide!
          rShoulderX: -1.42,
          rShoulderY: -0.68,
          rShoulderZ: -0.96,
          rElbowX: -0.08,
          weaponPitch: 0.20,
          weaponRoll: -1.15,
          lShoulderX: -1.42,
          lShoulderY: 0.68,
          lShoulderZ: 0.96,
          lElbowX: -0.08,
          offhandPitch: 0.20,
          offhandRoll: 1.15,
          lHipX: -0.70,
          lKneeX: 0.85,
          rHipX: 0.75,
          rKneeX: 0.22
        }
      },
      {
        t: 0.74,
        pose: {
          hipY: 0.84,
          torsoPitch: 0.26,
          torsoYaw: 0,
          rShoulderX: -1.05,
          rShoulderY: -0.45,
          rShoulderZ: -0.62,
          rElbowX: -0.22,
          lShoulderX: -1.05,
          lShoulderY: 0.45,
          lShoulderZ: 0.62,
          lElbowX: -0.22
        }
      },
      {
        t: 1.0,
        pose: DEFAULT_POSE
      }
    ]
  }
};

export function getMoveForWeapon(moveId: MoveId, weapon: WeaponType): MoveDefinition {
  return weapon === 'twinblades' ? TWINBLADE_MOVES[moveId] : MOVES[moveId];
}

