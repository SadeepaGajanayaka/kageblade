// Original Procedural Japanese Martial Arts Soundtrack Composer for KAGEBLADE.
// 100% original compositions & physical-modeling synthesis (Karplus-Strong Koto/Shamisen,
// breathy Shakuhachi flute, multi-drum Taiko ensemble, Hyoshigi clappers, Temple Gong).

import { ArenaId } from '../types';

export type MusicScene = 'armory' | 'bamboo-village' | 'moonlit-dojo' | 'crimson-shrine' | 'silent';

export interface MusicIntensity {
  inShadow: boolean;
  lowHpClimax: boolean;
}

// MIDI note -> Hz helper
function midiHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Authentic Japanese Pentatonic Scales (offsets in semitones from root):
// Hirajoshi: 0, 2, 3, 7, 8   (noble, haunting, heroic samurai atmosphere)
// In-Sen:    0, 1, 5, 7, 10  (tense, fierce, dark shinobi battle energy)

interface TrackPattern {
  bpm: number;
  rootMidi: number;
  // 32-step (2-bar, 16th-note) patterns; null = rest, number = semitone offset from rootMidi
  shamisenA: (number | null)[];
  shamisenB: (number | null)[];
  kotoArp: (number | null)[];
  // 0 = rest, 1 = o-daiko bass, 2 = nagado mid, 3 = shime rim crack, 4 = hyoshigi clack, 5 = o-daiko + rim accent
  drumsA: number[];
  drumsB: number[];
  // Sparse soaring Shakuhachi melody (step -> { semi, durBeats, bendFromSemi? })
  flutePhraseA: Record<number, { semi: number; dur: number; bend?: number }>;
  flutePhraseB: Record<number, { semi: number; dur: number; bend?: number }>;
  bassRoots: (number | null)[]; // 8 steps (quarter notes over 2 bars)
}

const TRACKS: Record<Exclude<MusicScene, 'silent'>, TrackPattern> = {
  // "Blood Moon Rising" — Ceremonial Armory & Menu Theme (86 BPM, D Hirajoshi)
  armory: {
    bpm: 86,
    rootMidi: 50, // D3
    shamisenA: [
      0, null, null, null, null, null, 7, null,
      8, null, null, null, 7, null, 3, null,
      0, null, null, null, 2, null, 3, null,
      7, null, null, null, null, null, null, null
    ],
    shamisenB: [
      0, null, null, null, 7, null, null, null,
      12, null, null, null, 8, null, 7, null,
      3, null, null, null, 2, null, 0, null,
      -4, null, null, null, 0, null, null, null
    ],
    kotoArp: [
      12, null, 14, null, 15, null, 19, null,
      20, null, 19, null, 15, null, 14, null,
      12, null, 15, null, 19, null, 24, null,
      20, null, 19, null, 14, null, 12, null
    ],
    drumsA: [
      1, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 2, 0, 0, 0, 0, 0,
      1, 0, 0, 0, 0, 0, 4, 0,
      0, 0, 2, 0, 0, 0, 2, 0
    ],
    drumsB: [
      1, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 2, 0, 4, 0, 0, 0,
      1, 0, 0, 0, 0, 0, 2, 0,
      0, 0, 0, 0, 2, 0, 3, 0
    ],
    flutePhraseA: {
      0: { semi: 24, dur: 2.8, bend: 22 },
      12: { semi: 20, dur: 1.8, bend: 19 },
      18: { semi: 19, dur: 2.5 }
    },
    flutePhraseB: {
      2: { semi: 27, dur: 2.4, bend: 26 },
      12: { semi: 24, dur: 1.6 },
      20: { semi: 19, dur: 2.6, bend: 20 }
    },
    bassRoots: [0, null, null, null, -4, null, 3, null]
  },

  // "Blades in the Mist" — Bamboo Village Combat Theme (126 BPM, D In-Sen)
  'bamboo-village': {
    bpm: 126,
    rootMidi: 50, // D3
    shamisenA: [
      0, null, 0, 7, 10, null, 7, 5,
      0, null, 1, null, 5, 7, 10, null,
      12, null, 10, 7, 5, null, 1, 0,
      0, 0, 7, null, 5, null, 1, null
    ],
    shamisenB: [
      0, null, 7, 10, 12, null, 13, 12,
      10, null, 7, 5, 7, null, 10, null,
      12, 12, 10, null, 7, 5, 1, null,
      0, null, 5, 7, 10, 7, 5, 1
    ],
    kotoArp: [
      12, null, null, 19, null, null, 22, null,
      19, null, null, 17, null, null, 13, null,
      12, null, null, 17, null, null, 19, null,
      24, null, 22, null, 19, null, 17, null
    ],
    drumsA: [
      5, 0, 3, 0, 2, 0, 3, 2,
      1, 0, 3, 3, 4, 0, 2, 3,
      5, 0, 3, 0, 2, 2, 3, 0,
      1, 3, 2, 0, 4, 3, 2, 3
    ],
    drumsB: [
      5, 0, 3, 2, 1, 0, 3, 3,
      2, 0, 4, 0, 1, 2, 3, 2,
      5, 0, 3, 0, 2, 3, 2, 3,
      1, 2, 3, 2, 5, 3, 2, 2
    ],
    flutePhraseA: {
      0: { semi: 24, dur: 1.8, bend: 22 },
      8: { semi: 22, dur: 1.2 },
      14: { semi: 19, dur: 1.9, bend: 17 },
      24: { semi: 17, dur: 1.6 }
    },
    flutePhraseB: {
      0: { semi: 25, dur: 1.6, bend: 24 },
      8: { semi: 24, dur: 1.4 },
      16: { semi: 29, dur: 1.8, bend: 27 },
      24: { semi: 22, dur: 1.8 }
    },
    bassRoots: [0, null, 0, -2, 0, null, 5, 1]
  },

  // "Honor of Steel" — Moonlit Dojo Combat Theme (118 BPM, E Hirajoshi)
  'moonlit-dojo': {
    bpm: 118,
    rootMidi: 52, // E3
    shamisenA: [
      0, null, 7, null, 8, 7, 3, null,
      0, null, 2, 3, 7, null, 3, 2,
      0, null, 12, null, 8, null, 7, 3,
      2, null, 3, 7, 8, 7, 3, null
    ],
    shamisenB: [
      12, null, 12, 8, 7, null, 8, 12,
      14, null, 15, 14, 12, null, 8, 7,
      3, null, 7, 8, 12, null, 8, 7,
      3, 2, 0, null, 7, null, 2, null
    ],
    kotoArp: [
      12, null, 15, null, 19, null, 20, null,
      19, null, 15, null, 14, null, 12, null,
      15, null, 19, null, 24, null, 20, null,
      19, null, 14, null, 15, null, 12, null
    ],
    drumsA: [
      5, 0, 0, 2, 4, 0, 3, 0,
      1, 0, 2, 0, 3, 2, 0, 3,
      5, 0, 3, 0, 4, 0, 2, 2,
      1, 0, 3, 2, 4, 2, 3, 0
    ],
    drumsB: [
      5, 0, 2, 3, 4, 0, 2, 0,
      1, 2, 3, 0, 2, 0, 3, 2,
      5, 0, 2, 0, 1, 3, 2, 3,
      4, 0, 2, 3, 5, 2, 3, 3
    ],
    flutePhraseA: {
      0: { semi: 19, dur: 2.2, bend: 17 },
      12: { semi: 20, dur: 1.4 },
      18: { semi: 24, dur: 2.4, bend: 22 }
    },
    flutePhraseB: {
      0: { semi: 27, dur: 2.0, bend: 26 },
      10: { semi: 24, dur: 1.5 },
      18: { semi: 20, dur: 1.5, bend: 19 },
      24: { semi: 19, dur: 2.0 }
    },
    bassRoots: [0, null, -4, null, 0, null, 3, 2]
  },

  // "Eclipse of the Shogun" — Crimson Shrine Boss Combat Theme (136 BPM, C# In-Sen)
  'crimson-shrine': {
    bpm: 136,
    rootMidi: 49, // C#3
    shamisenA: [
      0, 0, 7, 0, 10, 7, 5, 1,
      0, 0, 12, 10, 7, 5, 1, 0,
      5, 5, 7, 10, 12, 13, 12, 10,
      7, 5, 1, 0, 7, 5, 1, 0
    ],
    shamisenB: [
      12, 12, 10, 12, 13, 12, 10, 7,
      5, 7, 10, 7, 5, 1, 0, 1,
      0, 7, 10, 12, 17, 13, 12, 10,
      7, 10, 7, 5, 1, 5, 1, 0
    ],
    kotoArp: [
      24, null, 22, null, 19, null, 17, null,
      13, null, 17, null, 19, null, 22, null,
      25, null, 24, null, 22, null, 19, null,
      17, null, 13, null, 12, null, 19, null
    ],
    drumsA: [
      5, 3, 2, 3, 1, 3, 4, 3,
      5, 2, 3, 3, 2, 3, 1, 3,
      5, 3, 2, 3, 4, 3, 2, 3,
      1, 2, 3, 2, 5, 3, 2, 3
    ],
    drumsB: [
      5, 3, 3, 2, 1, 3, 2, 3,
      4, 3, 2, 3, 5, 2, 3, 2,
      1, 3, 2, 3, 5, 3, 4, 3,
      2, 3, 2, 3, 5, 5, 3, 2
    ],
    flutePhraseA: {
      0: { semi: 25, dur: 1.5, bend: 24 },
      8: { semi: 24, dur: 1.4 },
      16: { semi: 22, dur: 1.6, bend: 19 },
      24: { semi: 19, dur: 1.6 }
    },
    flutePhraseB: {
      0: { semi: 29, dur: 1.5, bend: 27 },
      8: { semi: 25, dur: 1.4 },
      16: { semi: 24, dur: 1.6 },
      24: { semi: 22, dur: 1.8, bend: 24 }
    },
    bassRoots: [0, 0, 1, 0, 5, 0, 7, 1]
  }
};

export class MusicComposer {
  private ctx: AudioContext | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private scene: MusicScene = 'armory';
  private intensity: MusicIntensity = { inShadow: false, lowHpClimax: false };
  private enabled = true;
  private nextStepTime = 0;
  private currentStep = 0;
  private barCycle = 0;
  private isRunning = false;

  // Cache Karplus-Strong plucked string AudioBuffers keyed by rounded Hz + instrument type
  private pluckCache = new Map<string, AudioBuffer>();

  public attach(
    ctx: AudioContext,
    dryBus: GainNode,
    reverbBus: GainNode,
    noiseBuffer: AudioBuffer
  ): void {
    this.ctx = ctx;
    this.dryBus = dryBus;
    this.reverbBus = reverbBus;
    this.noiseBuffer = noiseBuffer;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.isRunning = true;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (on && this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setScene(next: MusicScene): void {
    if (this.scene === next) return;
    this.scene = next;
    this.currentStep = 0;
    this.barCycle = 0;
    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
    }
  }

  public setArenaCombatScene(arenaId: ArenaId): void {
    this.setScene(arenaId);
  }

  public setIntensity(intensity: MusicIntensity): void {
    this.intensity = intensity;
  }

  public tick(): void {
    if (!this.isRunning || !this.enabled || !this.ctx || !this.dryBus || !this.reverbBus) return;
    if (this.ctx.state !== 'running' || this.scene === 'silent') return;

    const pattern = TRACKS[this.scene];
    const now = this.ctx.currentTime;

    // Resync cleanly if tab was backgrounded or paused
    if (this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.05;
    }

    const effectiveBpm =
      pattern.bpm * (this.intensity.lowHpClimax && this.scene !== 'armory' ? 1.06 : 1.0);
    const stepDur = 60 / effectiveBpm / 4; // 16th-note duration

    // Lookahead window = 180ms for sample-accurate rhythmic lock!
    while (this.nextStepTime < now + 0.18) {
      this.scheduleStep(pattern, this.currentStep, this.barCycle, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.currentStep += 1;
      if (this.currentStep >= 32) {
        this.currentStep = 0;
        this.barCycle = (this.barCycle + 1) % 4;
      }
    }
  }

  private scheduleStep(
    p: TrackPattern,
    step: number,
    barCycle: number,
    t: number,
    stepDur: number
  ): void {
    const isArmory = this.scene === 'armory';
    const useB = barCycle % 2 === 1;
    const { inShadow, lowHpClimax } = this.intensity;

    // 1. Deep Temple Drone / Sub-Bass Pulse on quarter notes
    if (step % 4 === 0) {
      const rootIdx = Math.floor(step / 4);
      const semi = p.bassRoots[rootIdx];
      if (semi !== null) {
        const bassHz = midiHz(p.rootMidi - 12 + semi);
        this.playDroneBass(t, bassHz, stepDur * (isArmory ? 7.5 : 3.6), isArmory ? 0.13 : 0.17, inShadow);
      }
    }

    // 2. Tsugaru Shamisen Riff (sharp bachi plectrum twang!)
    const shamisenArr = useB ? p.shamisenB : p.shamisenA;
    const shamSemi = shamisenArr[step];
    if (shamSemi !== null) {
      const octaveBoost = lowHpClimax && !isArmory && barCycle >= 2 && step % 8 === 0 ? 12 : 0;
      const hz = midiHz(p.rootMidi + shamSemi + octaveBoost);
      const vel = (step % 4 === 0 ? 0.22 : 0.15) * (isArmory ? 0.72 : 1.0);
      this.playPluckString(t, hz, 'shamisen', vel, isArmory ? 1.15 : 0.55);
    }

    // 3. Koto Arpeggio Layer (plays gracefully in Armory, and enters on bars 2-3 or during Shadow Form in combat!)
    if (isArmory || barCycle >= 1 || inShadow) {
      const kotoSemi = p.kotoArp[step];
      if (kotoSemi !== null) {
        const hz = midiHz(p.rootMidi + kotoSemi + (inShadow ? 12 : 0));
        const vel = isArmory ? 0.13 : inShadow ? 0.11 : 0.08;
        this.playPluckString(t, hz, 'koto', vel, isArmory ? 1.85 : 0.95);
      }
    }

    // 4. Multi-Drum Taiko Ensemble + Hyoshigi Clappers
    const drumArr = useB ? p.drumsB : p.drumsA;
    const drumHit = drumArr[step];
    if (drumHit > 0) {
      const drumScale = isArmory ? 0.52 : 0.85;
      if (drumHit === 1) {
        this.playOdaiko(t, 0.42 * drumScale);
      } else if (drumHit === 2) {
        this.playNagado(t, 0.26 * drumScale, step % 2 === 0 ? 132 : 148);
      } else if (drumHit === 3) {
        this.playShimeRim(t, 0.20 * drumScale);
      } else if (drumHit === 4) {
        this.playHyoshigi(t, 0.14 * drumScale);
      } else if (drumHit === 5) {
        this.playOdaiko(t, 0.48 * drumScale);
        this.playShimeRim(t, 0.22 * drumScale);
      }
    }

    // Extra frantic Shime-daiko double-time battle rolls during Low-HP Climax or Shadow Form!
    if (!isArmory && (lowHpClimax || inShadow) && step % 2 === 1 && drumHit === 0) {
      if ((lowHpClimax && step >= 16) || (inShadow && step % 4 === 3)) {
        this.playShimeRim(t, 0.11);
      }
    }

    // 5. Haunting Shakuhachi Bamboo Flute Melody (enters on alternating cycles so it breathes naturally!)
    if (barCycle === 0 || barCycle === 2 || inShadow) {
      const fluteMap = barCycle >= 2 ? p.flutePhraseB : p.flutePhraseA;
      const fNote = fluteMap[step];
      if (fNote) {
        const hz = midiHz(p.rootMidi + fNote.semi);
        const bendHz = fNote.bend !== undefined ? midiHz(p.rootMidi + fNote.bend) : undefined;
        const beatDur = stepDur * 4;
        this.playShakuhachi(t, hz, fNote.dur * beatDur, isArmory ? 0.13 : 0.11, bendHz);
      }
    }

    // 6. Distant Bronze Shrine Bell (Rin) on Bar 1 Downbeat (Armory or Shadow Form)
    if (step === 0 && (isArmory ? barCycle % 2 === 0 : inShadow && barCycle === 0)) {
      this.playShrineBell(t, midiHz(p.rootMidi + 24), isArmory ? 0.055 : 0.07);
    }
  }

  /** Ceremonial Japanese Victory or Defeat musical stinger! */
  public playMatchStinger(victory: boolean): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus || !this.enabled) return;
    const now = this.ctx.currentTime + 0.03;

    if (victory) {
      // Resonant Temple Gong + heroic ascending D Hirajoshi Koto cascade + soaring Shakuhachi resolve!
      this.playTempleGong(now, 0.36);
      this.playOdaiko(now, 0.45);
      const arp = [62, 64, 65, 69, 70, 74, 76, 81]; // D4 -> A5
      arp.forEach((m, i) => {
        this.playPluckString(now + i * 0.085, midiHz(m), 'koto', 0.18, 2.2);
      });
      this.playShakuhachi(now + 0.42, midiHz(74), 2.1, 0.15, midiHz(72));
    } else {
      // Solemn low bronze bell + descending koto cadence
      this.playTempleGong(now, 0.30);
      const desc = [69, 65, 64, 62];
      desc.forEach((m, i) => {
        this.playPluckString(now + i * 0.22, midiHz(m), 'koto', 0.14, 1.8);
      });
    }
  }

  /** Physically-modeled Karplus-Strong Koto & Tsugaru Shamisen plucked string synthesis! */
  private getOrBuildPluckBuffer(hz: number, kind: 'koto' | 'shamisen'): AudioBuffer {
    const key = `${kind}_${Math.round(hz * 2)}`;
    const existing = this.pluckCache.get(key);
    if (existing) return existing;

    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const durSec = kind === 'koto' ? 1.8 : 0.95;
    const totalSamples = Math.floor(sr * durSec);
    const buf = ctx.createBuffer(1, totalSamples, sr);
    const out = buf.getChannelData(0);

    const period = Math.max(8, Math.round(sr / hz));
    const ring = new Float32Array(period);

    // Initial excitation burst: Shamisen has snappy bright bachi slap, Koto has warm silk pick
    let prev = 0;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      // Shape pluck position harmonic color
      const posEnv = Math.sin((i / period) * Math.PI * (kind === 'shamisen' ? 2.5 : 1.0));
      const smooth = kind === 'koto' ? 0.55 * white + 0.45 * prev : 0.82 * white + 0.18 * prev;
      ring[i] = smooth * (0.65 + 0.35 * Math.abs(posEnv));
      prev = smooth;
    }

    const damping = kind === 'koto' ? 0.9962 : 0.9925;
    const brightness = kind === 'shamisen' ? 0.62 : 0.46;
    let idx = 0;
    for (let i = 0; i < totalSamples; i++) {
      const cur = ring[idx];
      const next = ring[(idx + 1) % period];
      // Shamisen slight buzz ("sawari" sympathetic drone richness)
      const buzz = kind === 'shamisen' && i < sr * 0.04 ? (Math.random() * 2 - 1) * 0.08 * (1 - i / (sr * 0.04)) : 0;
      out[i] = cur + buzz;
      ring[idx] = damping * (brightness * cur + (1 - brightness) * next);
      idx = (idx + 1) % period;
    }

    // Normalize peak cleanly
    let maxAbs = 0.001;
    for (let i = 0; i < Math.min(totalSamples, 4000); i++) {
      maxAbs = Math.max(maxAbs, Math.abs(out[i]));
    }
    const norm = 0.9 / maxAbs;
    for (let i = 0; i < totalSamples; i++) out[i] *= norm;

    // Keep cache bounded
    if (this.pluckCache.size > 120) this.pluckCache.clear();
    this.pluckCache.set(key, buf);
    return buf;
  }

  private playPluckString(
    t: number,
    hz: number,
    kind: 'koto' | 'shamisen',
    gainAmt: number,
    maxDur: number
  ): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const buf = this.getOrBuildPluckBuffer(hz, kind);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    // Body resonance EQ filter (Shamisen crisp midrange wood skin vs Koto lush warmth)
    const body = this.ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = kind === 'shamisen' ? 1150 : 620;
    body.Q.value = 1.6;
    body.gain.value = kind === 'shamisen' ? 4.5 : 3.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + maxDur);

    const revSend = this.ctx.createGain();
    revSend.gain.value = kind === 'koto' ? 0.52 : 0.24;

    src.connect(body);
    body.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(revSend);
    revSend.connect(this.reverbBus);

    src.start(t);
    src.stop(t + maxDur + 0.05);
  }

  /** Breathy, expressive Shakuhachi Japanese Bamboo Flute with grace-note pitch bend & vibrato */
  private playShakuhachi(
    t: number,
    hz: number,
    dur: number,
    gainAmt: number,
    bendFromHz?: number
  ): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;

    const osc = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    osc.type = 'triangle';
    oscHarm.type = 'sine';

    if (bendFromHz) {
      osc.frequency.setValueAtTime(bendFromHz, t);
      osc.frequency.exponentialRampToValueAtTime(hz, t + 0.14);
      oscHarm.frequency.setValueAtTime(bendFromHz * 2, t);
      oscHarm.frequency.exponentialRampToValueAtTime(hz * 2, t + 0.14);
    } else {
      osc.frequency.setValueAtTime(hz, t);
      oscHarm.frequency.setValueAtTime(hz * 2, t);
    }

    // Natural delayed flute vibrato ("yuri")
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 5.1;
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.linearRampToValueAtTime(hz * 0.014, t + Math.min(0.45, dur * 0.45));
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Breathy bamboo edge air noise
    const breath = this.ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    breath.loop = true;
    const breathBp = this.ctx.createBiquadFilter();
    breathBp.type = 'bandpass';
    breathBp.frequency.setValueAtTime(hz * 2.1, t);
    breathBp.Q.value = 4.2;
    const breathGain = this.ctx.createGain();
    breathGain.gain.setValueAtTime(0.001, t);
    breathGain.gain.linearRampToValueAtTime(gainAmt * 0.38, t + 0.12);
    breathGain.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    const toneFilter = this.ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(hz * 3.4, t);
    toneFilter.Q.value = 1.2;

    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.22;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0005, t);
    env.gain.linearRampToValueAtTime(gainAmt, t + 0.16);
    env.gain.setValueAtTime(gainAmt * 0.92, t + Math.max(0.2, dur - 0.35));
    env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

    const revSend = this.ctx.createGain();
    revSend.gain.value = 0.72;

    osc.connect(toneFilter);
    oscHarm.connect(harmGain);
    harmGain.connect(toneFilter);
    toneFilter.connect(env);
    env.connect(this.dryBus);
    env.connect(revSend);
    revSend.connect(this.reverbBus);

    breath.connect(breathBp);
    breathBp.connect(breathGain);
    breathGain.connect(this.dryBus);
    breathGain.connect(this.reverbBus);

    osc.start(t);
    oscHarm.start(t);
    lfo.start(t);
    breath.start(t);
    osc.stop(t + dur + 0.06);
    oscHarm.stop(t + dur + 0.06);
    lfo.stop(t + dur + 0.06);
    breath.stop(t + dur + 0.06);
  }

  private playDroneBass(t: number, hz: number, dur: number, gainAmt: number, inShadow: boolean): void {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc.type = inShadow ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(hz, t);
    osc2.frequency.setValueAtTime(hz * 0.5, t);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(inShadow ? 320 : 210, t);
    lp.frequency.exponentialRampToValueAtTime(95, t + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(gainAmt, t + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(env);
    env.connect(this.dryBus);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
  }

  /** Giant O-Daiko war drum bass thunder */
  public playOdaiko(t: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.34);

    const bodyEnv = this.ctx.createGain();
    bodyEnv.gain.setValueAtTime(gainAmt, t);
    bodyEnv.gain.exponentialRampToValueAtTime(0.001, t + 0.56);

    const revSend = this.ctx.createGain();
    revSend.gain.value = 0.36;

    osc.connect(bodyEnv);
    bodyEnv.connect(this.dryBus);
    bodyEnv.connect(revSend);
    revSend.connect(this.reverbBus);
    osc.start(t);
    osc.stop(t + 0.6);

    // Drumhead skin beater thwack
    const slap = this.ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 1.4;
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(gainAmt * 0.45, t);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    slap.connect(bp);
    bp.connect(sGain);
    sGain.connect(this.dryBus);
    slap.start(t);
    slap.stop(t + 0.085);
  }

  /** Mid-pitched Nagado-daiko rolling war tom */
  private playNagado(t: number, gainAmt: number, pitchHz: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitchHz, t);
    osc.frequency.exponentialRampToValueAtTime(pitchHz * 0.58, t + 0.18);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gainAmt, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

    const revSend = this.ctx.createGain();
    revSend.gain.value = 0.25;

    osc.connect(env);
    env.connect(this.dryBus);
    env.connect(revSend);
    revSend.connect(this.reverbBus);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  /** Crisp high-tension Shime-daiko / wooden bachi rimshot crack */
  private playShimeRim(t: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850 + Math.random() * 220;
    bp.Q.value = 2.8;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gainAmt, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.dryBus);
    src.start(t);
    src.stop(t + 0.065);
  }

  /** Traditional Kabuki / Dojo Hyoshigi hardwood clappers */
  public playHyoshigi(t: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const freqs = [1640, 2680, 4120];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(gainAmt / (1 + i * 0.7), t);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
      osc.connect(env);
      env.connect(this.dryBus);
      env.connect(this.reverbBus);
      osc.start(t);
      osc.stop(t + 0.075);
    });
  }

  /** Shimmering Rin Bronze Shrine Bell */
  private playShrineBell(t: number, baseHz: number, gainAmt: number): void {
    if (!this.ctx || !this.reverbBus || !this.dryBus) return;
    const partials = [1, 2.756, 5.404];
    partials.forEach((ratio, idx) => {
      if (!this.ctx || !this.reverbBus || !this.dryBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * ratio, t);
      const env = this.ctx.createGain();
      const dur = 2.4 / (1 + idx * 0.65);
      env.gain.setValueAtTime(gainAmt / (1 + idx * 1.4), t);
      env.gain.exponentialRampToValueAtTime(0.0004, t + dur);
      osc.connect(env);
      env.connect(this.dryBus);
      env.connect(this.reverbBus);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }

  /** Giant resonant Temple Bronze Gong (Dora) for K.O. & Victory! */
  public playTempleGong(t: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const partials = [92, 138, 194, 276, 415, 622, 910];
    partials.forEach((f, i) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = i < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.01), t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.985, t + 2.8);

      const env = this.ctx.createGain();
      const peak = gainAmt / (1 + i * 0.65);
      const dur = 3.2 - i * 0.28;
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.03 + i * 0.008);
      env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

      osc.connect(env);
      env.connect(this.dryBus);
      env.connect(this.reverbBus);
      osc.start(t);
      osc.stop(t + dur + 0.06);
    });

    // Metallic mallet shimmer burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 1.2;
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(gainAmt * 0.45, t);
    nEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
    src.connect(bp);
    bp.connect(nEnv);
    nEnv.connect(this.reverbBus);
    src.start(t);
    src.stop(t + 0.45);
  }
}
