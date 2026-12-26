// Studio-grade procedural Web Audio engine for KAGEBLADE.
// 100% original synthesized Japanese soundtrack (MusicComposer) + weapon-specific combat Foley,
// dojo convolution reverb, master bus compression, metallic steel clashes, plasma glaive hums,
// footsteps, ceremonial Hyoshigi/Taiko round calls, and resonant Temple Bronze Gong K.O.s.

import { ArenaId, WeaponType } from '../types';
import { MusicComposer, MusicScene } from './MusicComposer';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private composer = new MusicComposer();
  private muted = false;
  private musicMuted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Master bus limiter/compressor so heavy impacts + Taiko drums hit hard without ever clipping!
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 14;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.82;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.92;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicMuted ? 0 : 0.44;

      // Algorithmic Stereo Dojo / Shrine Convolution Reverb (1.45s warm dark-wood tail)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createDojoImpulseResponse(1.45);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.34;

      this.sfxBus.connect(this.compressor);
      this.musicBus.connect(this.compressor);
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(this.compressor);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.createNoiseBuffer();

      // Dedicated gated music reverb send so muting BGM also mutes its reverb tail cleanly
      const musicWetGate = this.ctx.createGain();
      musicWetGate.gain.value = this.musicMuted ? 0 : 0.40;
      musicWetGate.connect(this.reverbNode);
      this.musicWetGate = musicWetGate;

      this.composer.attach(this.ctx, this.musicBus, musicWetGate, this.noiseBuffer!);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private musicWetGate: GainNode | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.82, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setMusicMuted(mute: boolean): void {
    this.musicMuted = mute;
    this.composer.setEnabled(!mute);
    if (this.ctx && this.musicBus && this.musicWetGate) {
      this.musicBus.gain.setTargetAtTime(mute ? 0 : 0.44, this.ctx.currentTime, 0.06);
      this.musicWetGate.gain.setTargetAtTime(mute ? 0 : 0.40, this.ctx.currentTime, 0.06);
    }
  }

  public toggleMusicMute(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }

  /** Switch active original soundtrack suite (Armory theme or per-arena battle theme) */
  public setMusicScene(scene: MusicScene): void {
    this.composer.setScene(scene);
  }

  public setArenaMusic(arenaId: ArenaId): void {
    this.composer.setArenaCombatScene(arenaId);
  }

  /** Drive live adaptive music scheduling + Shadow Form / Low-HP climax intensity */
  public tickMusic(inShadow: boolean, lowHpClimax = false): void {
    if (this.muted || this.musicMuted) return;
    this.composer.setIntensity({ inShadow, lowHpClimax });
    this.composer.tick();
  }

  // Keep backwards compatibility if called anywhere
  public tickAmbient(_dt: number, inShadow: boolean): void {
    this.tickMusic(inShadow, false);
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 2.0;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  /** Synthesize a stereo Japanese wooden Dojo / Shrine reverb impulse response */
  private createDojoImpulseResponse(durationSec: number): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const ir = ctx.createBuffer(2, length, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lpState = 0;
      for (let i = 0; i < length; i++) {
        const t = i / sr;
        // Exponential decay with warm wooden high-frequency rolloff
        const env = Math.pow(1 - t / durationSec, 2.6) * Math.exp(-t * 2.1);
        const white = Math.random() * 2 - 1;
        // Simple 1-pole low-pass to absorb harsh highs like cedar dojo beams
        lpState = lpState * 0.72 + white * 0.28;
        data[i] = lpState * env * 0.55;
      }
      // Subtle early wall reflections (14ms, 27ms, 43ms)
      const taps = ch === 0 ? [0.014, 0.029, 0.047] : [0.017, 0.033, 0.052];
      taps.forEach((sec, idx) => {
        const pos = Math.floor(sec * sr);
        if (pos < length) data[pos] += (0.28 / (idx + 1)) * (ch === 0 ? 1 : -1);
      });
    }
    return ir;
  }

  private randPitch(spread = 0.08): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  /** Crisp metallic sword-draw / weapon equip sound for the Armory! */
  public playWeaponEquip(weapon: WeaponType): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    if (weapon === 'glaive') {
      // Energized plasma polearm ignition hum + metallic lock
      const hum = this.ctx.createOscillator();
      const hGain = this.ctx.createGain();
      hum.type = 'sawtooth';
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(1480, now + 0.16);
      bp.Q.value = 4.5;
      hum.frequency.setValueAtTime(160, now);
      hum.frequency.exponentialRampToValueAtTime(420, now + 0.18);
      hGain.gain.setValueAtTime(0.001, now);
      hGain.gain.linearRampToValueAtTime(0.22, now + 0.04);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      hum.connect(bp);
      bp.connect(hGain);
      hGain.connect(this.sfxBus);
      hGain.connect(this.reverbNode);
      hum.start(now);
      hum.stop(now + 0.36);
      this.playSwing(weapon, false);
      return;
    }

    // Authentic steel-on-habaki *SHING!* unsheathing ring
    const base = weapon === 'odachi' ? 920 : weapon === 'twinblades' ? 1680 : weapon === 'naginata' ? 1120 : 1340;
    const count = weapon === 'twinblades' ? 2 : 1;

    for (let c = 0; c < count; c++) {
      const t = now + c * 0.085;
      // Friction scrape
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(base * 1.4, t);
      bp.frequency.exponentialRampToValueAtTime(base * 3.1, t + 0.16);
      bp.Q.value = 6.5;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(0.20, t + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxBus);
      nGain.connect(this.reverbNode);
      src.start(t);
      src.stop(t + 0.24);

      // Singing steel harmonic chime
      [1, 1.58, 2.41].forEach((ratio, idx) => {
        if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * ratio * (1 + c * 0.08), t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.09 / (1 + idx * 0.7), t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.42 - idx * 0.08);
        osc.connect(g);
        g.connect(this.sfxBus);
        g.connect(this.reverbNode);
        osc.start(t);
        osc.stop(t + 0.46);
      });
    }
  }

  /** Weapon-specific air-cutting swing SFX (supports twin-blade double-whoosh & plasma glaive hum!) */
  public playSwing(
    weapon: WeaponType | boolean = 'katana',
    heavy = false,
    activeHands: 'right' | 'left' | 'both' = 'right',
    isKick = false
  ): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    // Backwards-compatible overload: playSwing(true) -> heavy katana
    let w: WeaponType = 'katana';
    let isHeavy = heavy;
    if (typeof weapon === 'boolean') {
      isHeavy = weapon;
    } else {
      w = weapon;
    }

    const now = this.ctx.currentTime;
    const p = this.randPitch(0.08);

    if (isKick) {
      // Snappy martial arts gi-cloth whip whoosh
      this.spawnWhoosh(now, 720 * p, 240 * p, 0.14, 0.24, 2.2);
      return;
    }

    if (w === 'twinblades') {
      // Razor-fast twin kodachi zip! Double-staggered slash when both hands attack together!
      const passes = activeHands === 'both' ? 2 : 1;
      for (let i = 0; i < passes; i++) {
        const t = now + i * 0.065;
        const p2 = this.randPitch(0.09);
        this.spawnWhoosh(t, (isHeavy ? 1750 : 2250) * p2, 460 * p2, isHeavy ? 0.18 : 0.12, isHeavy ? 0.28 : 0.20, 4.2);
        this.spawnBladeWhistle(t, (isHeavy ? 1320 : 1840) * p2, 680 * p2, 0.13, 0.05);
      }
      return;
    }

    if (w === 'odachi') {
      // Deep, massive broadsword air tear
      this.spawnWhoosh(now, (isHeavy ? 480 : 680) * p, 125 * p, isHeavy ? 0.30 : 0.21, isHeavy ? 0.40 : 0.28, 1.8);
      this.spawnBladeWhistle(now, 520 * p, 210 * p, 0.22, 0.065);
      return;
    }

    if (w === 'glaive') {
      // Whirling polearm + resonant cyan plasma energy sweep!
      this.spawnWhoosh(now, (isHeavy ? 820 : 1120) * p, 240 * p, isHeavy ? 0.25 : 0.17, isHeavy ? 0.32 : 0.24, 2.8);
      const plasma = this.ctx.createOscillator();
      plasma.type = 'sawtooth';
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isHeavy ? 960 : 1280) * p, now);
      bp.frequency.exponentialRampToValueAtTime(340 * p, now + (isHeavy ? 0.25 : 0.16));
      bp.Q.value = 5.0;
      plasma.frequency.setValueAtTime((isHeavy ? 240 : 320) * p, now);
      plasma.frequency.exponentialRampToValueAtTime(115 * p, now + (isHeavy ? 0.25 : 0.16));
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(isHeavy ? 0.14 : 0.095, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.27 : 0.18));
      plasma.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      plasma.start(now);
      plasma.stop(now + 0.3);
      return;
    }

    if (w === 'naginata') {
      // Long sweeping polearm wind rush + high curved blade slice
      this.spawnWhoosh(now, (isHeavy ? 620 : 940) * p, 175 * p, isHeavy ? 0.27 : 0.18, isHeavy ? 0.34 : 0.25, 2.3);
      this.spawnBladeWhistle(now, 1460 * p, 520 * p, 0.16, 0.048);
      return;
    }

    // Kurogane Katana: razor-clean high-velocity steel air-cut + harmonic sing
    this.spawnWhoosh(now, (isHeavy ? 880 : 1480) * p, (isHeavy ? 210 : 390) * p, isHeavy ? 0.24 : 0.15, isHeavy ? 0.34 : 0.24, 3.3);
    this.spawnBladeWhistle(now, (isHeavy ? 1180 : 1620) * p, 540 * p, isHeavy ? 0.18 : 0.12, 0.052);
  }

  private spawnWhoosh(
    t: number,
    fStart: number,
    fEnd: number,
    dur: number,
    amp: number,
    q: number
  ): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(fStart, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(amp, t + Math.min(0.035, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.03);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private spawnBladeWhistle(
    t: number,
    fStart: number,
    fEnd: number,
    dur: number,
    amp: number
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Layered weapon-specific impact SFX (blade slice, Odachi cleave, plasma zap, twin double-cut, kick thump, Shadow shatter!) */
  public playHit(
    heavy = false,
    isKick = false,
    weapon: WeaponType = 'katana',
    isShadow = false,
    activeHands: 'right' | 'left' | 'both' = 'right'
  ): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const p = this.randPitch(0.07);

    // 1. Sub-bass impact punch (heavier for Odachi, Heavy, and Shadow Strikes!)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    const subStart = isShadow ? 130 : weapon === 'odachi' ? 135 : heavy ? 155 : isKick ? 168 : 195;
    const subDur = isShadow ? 0.34 : heavy || weapon === 'odachi' ? 0.24 : 0.14;
    sub.frequency.setValueAtTime(subStart * p, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + subDur);
    subGain.gain.setValueAtTime(isShadow ? 0.72 : heavy ? 0.62 : 0.44, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + subDur + 0.03);
    sub.connect(subGain);
    subGain.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + subDur + 0.05);

    // 2. Martial transient crack (cloth/leather thump for kicks vs razor slash transient for blades)
    const hitPasses = !isKick && weapon === 'twinblades' && activeHands === 'both' ? 2 : 1;
    for (let pass = 0; pass < hitPasses; pass++) {
      const t = now + pass * 0.055;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      if (isKick) {
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(680 * p, t);
        filt.Q.value = 1.3;
      } else {
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(weapon === 'odachi' ? 1100 : 1850, t);
      }
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(heavy ? 0.46 : 0.32, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.17 : 0.10));
      noise.connect(filt);
      filt.connect(nGain);
      nGain.connect(this.sfxBus);
      noise.start(t);
      noise.stop(t + 0.19);

      // 3. Weapon-specific signature timbre!
      if (!isKick) {
        if (weapon === 'glaive') {
          // Electric plasma arc crack-zap!
          const zap = this.ctx.createOscillator();
          zap.type = 'sawtooth';
          zap.frequency.setValueAtTime(1920 * p, t);
          zap.frequency.exponentialRampToValueAtTime(240 * p, t + 0.16);
          const zBp = this.ctx.createBiquadFilter();
          zBp.type = 'bandpass';
          zBp.frequency.value = 2400;
          zBp.Q.value = 2.6;
          const zGain = this.ctx.createGain();
          zGain.gain.setValueAtTime(0.22, t);
          zGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          zap.connect(zBp);
          zBp.connect(zGain);
          zGain.connect(this.sfxBus);
          zGain.connect(this.reverbNode);
          zap.start(t);
          zap.stop(t + 0.2);
        } else {
          // Razor steel bite harmonic (deeper armor cleave for Odachi, sharper whistle for Katana/Kodachi)
          const ring = this.ctx.createOscillator();
          const rGain = this.ctx.createGain();
          ring.type = 'sawtooth';
          const rStart = weapon === 'odachi' ? 1680 : weapon === 'twinblades' ? 3750 : 2950;
          ring.frequency.setValueAtTime(rStart * p, t);
          ring.frequency.exponentialRampToValueAtTime(rStart * 0.28, t + (heavy ? 0.16 : 0.11));
          rGain.gain.setValueAtTime(heavy ? 0.13 : 0.09, t);
          rGain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.18 : 0.12));
          ring.connect(rGain);
          rGain.connect(this.sfxBus);
          if (heavy || isShadow) rGain.connect(this.reverbNode);
          ring.start(t);
          ring.stop(t + 0.2);
        }
      }
    }

    // 4. Shadow Strike dimensional shatter shimmer!
    if (isShadow) {
      [1180, 1790, 2640].forEach((f, idx) => {
        if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.45);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.14 / (1 + idx * 0.5), now);
        g.gain.exponentialRampToValueAtTime(0.0006, now + 0.48);
        osc.connect(g);
        g.connect(this.sfxBus);
        g.connect(this.reverbNode);
        osc.start(now);
        osc.stop(now + 0.5);
      });
    }
  }

  /** Metallic steel-on-steel blade block & iconic crystalline Sekiro/Shadow-Fight Perfect Parry! */
  public playBlock(perfectParry = false, weapon: WeaponType = 'katana'): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const p = this.randPitch(0.05);

    const base =
      (weapon === 'odachi' ? 680 : weapon === 'twinblades' ? 1120 : weapon === 'glaive' ? 980 : 880) *
      (perfectParry ? 1.32 : 1.0) *
      p;
    const ratios = perfectParry ? [1, 1.41, 2.13, 2.86, 4.18, 5.32] : [1, 1.52, 2.37, 3.41];
    const dur = perfectParry ? 0.92 : 0.28;

    ratios.forEach((r, idx) => {
      if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(base * r, now);
      osc.frequency.exponentialRampToValueAtTime(base * r * 0.965, now + dur);

      const amp = (perfectParry ? 0.25 : 0.16) / (1 + idx * 0.52);
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + dur * (1 - idx * 0.08));

      osc.connect(gain);
      gain.connect(this.sfxBus);
      gain.connect(this.reverbNode);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    });

    // Spark-burst metal impact transient
    const spark = this.ctx.createBufferSource();
    spark.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = perfectParry ? 3200 : 2200;
    const spGain = this.ctx.createGain();
    spGain.gain.setValueAtTime(perfectParry ? 0.34 : 0.20, now);
    spGain.gain.exponentialRampToValueAtTime(0.001, now + (perfectParry ? 0.12 : 0.065));
    spark.connect(hp);
    hp.connect(spGain);
    spGain.connect(this.sfxBus);
    spark.start(now);
    spark.stop(now + 0.14);

    if (perfectParry) {
      // Dramatic chest-hitting parry sub-punch
      const sub = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(240, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 0.38);
      sGain.gain.setValueAtTime(0.48, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      sub.connect(sGain);
      sGain.connect(this.sfxBus);
      sub.start(now);
      sub.stop(now + 0.45);
    }
  }

  /** Posture shatter + stun ring when an opponent's guard breaks! */
  public playGuardBreak(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Deep armor shatter boom
    const sub = this.ctx.createOscillator();
    sub.type = 'sawtooth';
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 0.42);
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.42);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.50, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sub.connect(lp);
    lp.connect(sGain);
    sGain.connect(this.sfxBus);
    sGain.connect(this.reverbNode);
    sub.start(now);
    sub.stop(now + 0.48);

    // Brittle posture crack burst
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 1.8;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.42, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    crack.connect(bp);
    bp.connect(cGain);
    cGain.connect(this.sfxBus);
    cGain.connect(this.reverbNode);
    crack.start(now);
    crack.stop(now + 0.18);
  }

  /** Subtle surface-matched footsteps synced to fighter movement */
  public playFootstep(arenaId: ArenaId = 'bamboo-village'): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const p = this.randPitch(0.14);

    if (arenaId === 'moonlit-dojo') {
      // Hollow cedar tatami/wood dojo board tap
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140 * p, now);
      osc.frequency.exponentialRampToValueAtTime(62 * p, now + 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.10, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.075);
    } else {
      // Bamboo moss/gravel or stone shrine light crunch
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (arenaId === 'crimson-shrine' ? 1250 : 880) * p;
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(now);
      src.stop(now + 0.065);
    }
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    this.spawnWhoosh(now, 320, 960, 0.13, 0.16, 1.8);
  }

  public playLand(arenaId: ArenaId = 'bamboo-village'): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(arenaId === 'moonlit-dojo' ? 125 : 105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.12);
    this.playFootstep(arenaId);
  }

  public playDash(inShadow = false): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = inShadow ? 3.2 : 1.7;
    filter.frequency.setValueAtTime(inShadow ? 620 : 420, now);
    filter.frequency.exponentialRampToValueAtTime(inShadow ? 2200 : 1600, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(inShadow ? 0.28 : 0.22, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    if (inShadow && this.reverbNode) gain.connect(this.reverbNode);
    src.start(now);
    src.stop(now + 0.26);
  }

  public playShadowActivate(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const now = this.ctx.currentTime;

    // Cinematic dark bass drop + ethereal shadow swell echoing through the dojo
    const bass = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    bass.type = 'sawtooth';
    const bFilter = this.ctx.createBiquadFilter();
    bFilter.type = 'lowpass';
    bFilter.frequency.setValueAtTime(640, now);
    bFilter.frequency.exponentialRampToValueAtTime(75, now + 0.88);

    bass.frequency.setValueAtTime(142, now);
    bass.frequency.exponentialRampToValueAtTime(32, now + 0.88);

    bGain.gain.setValueAtTime(0.52, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.94);

    bass.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(this.sfxBus);
    bGain.connect(this.reverbNode);
    bass.start(now);
    bass.stop(now + 0.96);

    // Rising ethereal shadow shimmer chord
    [440, 587.33].forEach((f, idx) => {
      if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
      const shimmer = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(f, now);
      shimmer.frequency.exponentialRampToValueAtTime(f * 2.5, now + 0.6);
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.14 / (1 + idx * 0.5), now + 0.18);
      sGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.78);
      shimmer.connect(sGain);
      sGain.connect(this.sfxBus);
      sGain.connect(this.reverbNode);
      shimmer.start(now);
      shimmer.stop(now + 0.82);
    });
  }

  /** Ceremonial ROUND 1 / 2 / 3 call: Hyoshigi wooden clappers + Taiko strike! */
  public playRoundCall(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    this.composer.playHyoshigi(now, 0.24);
    this.composer.playHyoshigi(now + 0.14, 0.28);
    this.playTaiko(false);
  }

  /** Dramatic FIGHT! call: thunderous O-daiko + crisp Katana unsheathe SHING! */
  public playFightCall(): void {
    if (!this.ctx || !this.sfxBus) return;
    this.playTaiko(true);
    this.playWeaponEquip('katana');
  }

  /** Cinematic Slow-Mo K.O. impact drop + Giant Temple Bronze Gong! */
  public playKO(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    this.playTaiko(true);
    this.composer.playTempleGong(now + 0.04, 0.42);
  }

  /** Ceremonial Japanese Victory / Match-Over musical fanfare */
  public playVictoryStinger(victory = true): void {
    this.composer.playMatchStinger(victory);
  }

  public playTaiko(strong = false): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(strong ? 128 : 152, now);
    osc.frequency.exponentialRampToValueAtTime(strong ? 40 : 54, now + (strong ? 0.62 : 0.36));

    gain.gain.setValueAtTime(strong ? 0.68 : 0.44, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (strong ? 0.68 : 0.38));

    osc.connect(gain);
    gain.connect(this.sfxBus);
    gain.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.72);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(strong ? 0.28 : 0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxBus);
      src.start(now);
      src.stop(now + 0.07);
    }
  }

  /** Tactile Japanese wooden shoji/tansu UI click */
  public playUiClick(): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.04);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Warm resonant Koto chime when switching warriors in the Armory */
  public playWarriorSelect(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 329.63, 349.23, 440.0, 466.16, 587.33]; // D Hirajoshi
    const f = notes[Math.floor(Math.random() * notes.length)];
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
    osc.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.48);
  }
}
