import * as THREE from 'three';
import {
  ArenaId,
  FighterHudData,
  FighterProfile,
  FighterState,
  InputSnapshot,
  JointPose,
  MoveDefinition,
  MoveId
} from '../types';
import { DEFAULT_POSE, FighterRig } from '../graphics/FighterRig';
import { clonePose, getMoveForWeapon, lerpPose, sampleMovePose } from './Moves';
import { VfxManager } from '../graphics/VfxManager';
import { SoundEngine } from '../audio/SoundEngine';

export const ARENA_HALF_WIDTH = 7.2;
const GRAVITY = -28.5;
const JUMP_VELOCITY = 10.6;
const PARRY_WINDOW = 0.21;
const SHADOW_DURATION = 9.5;

export interface CombatEvents {
  onHitStop: (seconds: number) => void;
  onCameraShake: (amount: number) => void;
  onCameraPunch: (zoomDelta: number, targetX: number) => void;
  onShadowFlash: () => void;
}

export class FighterController {
  public readonly slot: 1 | 2;
  public profile: FighterProfile;
  public readonly rig: FighterRig;

  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  public state: FighterState = 'idle';
  public stateTimer = 0;
  public stateDuration = 0;

  public hp = 100;
  public readonly maxHp = 100;
  public trailHp = 100;
  public guard = 100;
  public shadow = 0;
  public shadowActive = false;
  public shadowTimer = 0;

  public roundsWon = 0;
  public combo = 0;
  public comboResetTimer = 0;

  public callout = '';
  public calloutTone: 'gold' | 'cyan' | 'crimson' = 'gold';
  public calloutTimer = 0;

  public currentMove: MoveDefinition | null = null;
  public moveProgress = 0;
  public moveHasHit = false;
  public bufferedMove: MoveId | null = null;
  private bufferedAction: 'light' | 'heavy' | 'kick' | 'dash' | 'shadow' | 'jump' | null = null;
  private bufferedActionTimer = 0;
  private footstepTimer = 0;

  // Anti-stunlock & Shadow Fight natural back-block support
  private consecutiveHitsTaken = 0;
  private hitDecayTimer = 0;
  private recoveryInvulnTimer = 0;
  private walkingBack = false;

  public blockHoldTime = 0;
  private hitFlash = 0;
  private wispTimer = 0;
  private afterimageTimer = 0;
  private currentPose: JointPose = { ...DEFAULT_POSE };

  constructor(slot: 1 | 2, profile: FighterProfile, scene: THREE.Scene, customModelUrl?: string) {
    this.slot = slot;
    this.profile = profile;
    this.rig = new FighterRig(profile, scene, customModelUrl);
  }

  public resetForRound(startX: number, facing: 1 | -1, keepShadow = false): void {
    this.x = startX;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.trailHp = this.maxHp;
    this.guard = 100;
    if (!keepShadow) {
      this.shadow = 0;
    }
    this.shadowActive = false;
    this.shadowTimer = 0;
    this.state = 'idle';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.currentMove = null;
    this.moveProgress = 0;
    this.moveHasHit = false;
    this.bufferedMove = null;
    this.bufferedAction = null;
    this.bufferedActionTimer = 0;
    this.consecutiveHitsTaken = 0;
    this.hitDecayTimer = 0;
    this.recoveryInvulnTimer = 0;
    this.walkingBack = false;
    this.combo = 0;
    this.comboResetTimer = 0;
    this.callout = '';
    this.calloutTimer = 0;
    this.blockHoldTime = 0;
    this.hitFlash = 0;
    this.currentPose = { ...DEFAULT_POSE };
    this.rig.mainTrail.clear();
    this.rig.offhandTrail?.clear();
    this.rig.applyPose(this.currentPose);
    this.rig.resetScarf(startX, 0, facing);
  }

  public setCallout(text: string, tone: 'gold' | 'cyan' | 'crimson' = 'gold', duration = 1.15): void {
    this.callout = text;
    this.calloutTone = tone;
    this.calloutTimer = duration;
  }

  public isGrounded(): boolean {
    return this.y <= 0.001;
  }

  public isInvulnerable(): boolean {
    if (this.recoveryInvulnTimer > 0) return true;
    if (this.state === 'shadow-activate') return true;
    if ((this.state === 'dash-forward' || this.state === 'dash-back') && this.stateTimer < 0.22) {
      return true;
    }
    return false;
  }

  public isBlocking(): boolean {
    return this.state === 'block' || (this.walkingBack && this.canAct());
  }

  public isInParryWindow(): boolean {
    return this.state === 'block' && this.blockHoldTime <= PARRY_WINDOW;
  }

  public canAct(): boolean {
    return (
      this.state === 'idle' ||
      this.state === 'walk-forward' ||
      this.state === 'walk-back' ||
      this.state === 'crouch' ||
      this.state === 'block'
    );
  }

  public update(
    dt: number,
    elapsed: number,
    input: InputSnapshot,
    opponent: FighterController,
    canFight: boolean,
    practiceInfiniteHp: boolean,
    vfx: VfxManager,
    sound: SoundEngine,
    events: CombatEvents,
    arenaId: ArenaId = 'bamboo-village'
  ): void {
    // Smooth delayed damage bar
    if (this.trailHp > this.hp) {
      this.trailHp = Math.max(this.hp, this.trailHp - dt * 32);
    } else {
      this.trailHp = this.hp;
    }

    if (practiceInfiniteHp && this.hp < this.maxHp && this.state !== 'hitstun') {
      this.hp = Math.min(this.maxHp, this.hp + dt * 28);
    }

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5.5);
    if (this.recoveryInvulnTimer > 0) this.recoveryInvulnTimer = Math.max(0, this.recoveryInvulnTimer - dt);
    if (this.hitDecayTimer > 0) {
      this.hitDecayTimer -= dt;
      if (this.hitDecayTimer <= 0) this.consecutiveHitsTaken = 0;
    }
    if (this.bufferedActionTimer > 0) {
      this.bufferedActionTimer -= dt;
      if (this.bufferedActionTimer <= 0) this.bufferedAction = null;
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = '';
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.combo = 0;
    }

    // Shadow Form countdown & aura wisps
    if (this.shadowActive) {
      this.shadowTimer -= dt;
      this.shadow = Math.max(0, (this.shadowTimer / SHADOW_DURATION) * 100);
      this.wispTimer -= dt;
      if (this.wispTimer <= 0) {
        this.wispTimer = 0.08;
        vfx.spawnShadowWisp(new THREE.Vector3(this.x, this.y, 0), this.profile.palette.shadowGlow);
      }
      if (this.shadowTimer <= 0) {
        this.shadowActive = false;
        this.shadow = 0;
      }
    }

    // Guard regeneration when not blocking or guard-broken
    if (this.state !== 'block' && this.state !== 'guard-break' && this.guard < 100) {
      this.guard = Math.min(100, this.guard + dt * 16);
    }

    // Auto-face opponent when grounded and idle/walking/blocking
    if (this.canAct() && Math.abs(opponent.x - this.x) > 0.2) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }

    this.stateTimer += dt;

    if (canFight && this.state !== 'ko' && this.state !== 'victory') {
      this.handleCombatInput(dt, input, opponent, vfx, sound, events);
    } else if (this.state !== 'ko' && this.state !== 'victory') {
      this.vx *= Math.pow(0.001, dt);
      if (this.state !== 'idle') {
        this.state = 'idle';
        this.currentMove = null;
      }
    }

    this.updateStateProgress(dt, opponent, vfx, sound, events);
    this.updatePhysics(dt, opponent, vfx, sound, arenaId);
    if ((this.state === 'walk-forward' || this.state === 'walk-back') && this.isGrounded()) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.30;
        sound.playFootstep(arenaId);
      }
    } else {
      this.footstepTimer = 0.08;
    }
    this.updatePoseAndVisuals(dt, elapsed);
  }

  private handleCombatInput(
    dt: number,
    input: InputSnapshot,
    opponent: FighterController,
    vfx: VfxManager,
    sound: SoundEngine,
    events: CombatEvents
  ): void {
    // Allow combo buffering + responsive late-recovery dash/block cancels during an attack
    if (this.state === 'attack' && this.currentMove) {
      if (input.lightPressed && this.currentMove.nextCombo) {
        this.bufferedMove = this.currentMove.nextCombo;
      } else if (input.heavyPressed && this.currentMove.id === 'light2') {
        this.bufferedMove = 'heavy';
      } else if (input.shadowPressed && this.shadowActive && this.currentMove.id !== 'shadow-strike') {
        this.bufferedMove = 'shadow-strike';
      }
      if (this.bufferedMove && this.moveProgress >= this.currentMove.cancelStart) {
        const nextId = this.bufferedMove;
        this.bufferedMove = null;
        this.startMove(nextId, sound);
        return;
      }
      // Late-recovery dash cancel so you can dodge out smoothly after swinging
      if (input.dashPressed && this.moveProgress >= 0.68) {
        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const isBack = moveDir !== 0 && moveDir !== this.facing;
        this.currentMove = null;
        this.bufferedMove = null;
        this.state = isBack ? 'dash-back' : 'dash-forward';
        this.stateTimer = 0;
        this.stateDuration = 0.26;
        this.vx = (isBack ? -this.facing : this.facing) * (this.shadowActive ? 13.5 : 11.2);
        this.afterimageTimer = 0;
        this.walkingBack = false;
        sound.playDash(this.shadowActive);
        vfx.spawnDust(new THREE.Vector3(this.x, 0, 0), 6);
        return;
      }
      // Late-recovery guard cancel
      if (input.block && this.moveProgress >= 0.74) {
        this.currentMove = null;
        this.bufferedMove = null;
        this.state = 'block';
        this.blockHoldTime = 0;
        return;
      }
      return;
    }

    // Airborne attack
    if (this.state === 'jump') {
      if (input.lightPressed || input.heavyPressed || input.kickPressed) {
        this.startMove('air-slash', sound);
      }
      return;
    }

    // Buffer player inputs pressed near the end of hitstun/recovery so controls always feel responsive!
    if (!this.canAct()) {
      if (input.dashPressed) {
        this.bufferedAction = 'dash';
        this.bufferedActionTimer = 0.2;
      } else if (input.shadowPressed) {
        this.bufferedAction = 'shadow';
        this.bufferedActionTimer = 0.2;
      } else if (input.lightPressed) {
        this.bufferedAction = 'light';
        this.bufferedActionTimer = 0.16;
      } else if (input.heavyPressed) {
        this.bufferedAction = 'heavy';
        this.bufferedActionTimer = 0.16;
      } else if (input.kickPressed) {
        this.bufferedAction = 'kick';
        this.bufferedActionTimer = 0.16;
      } else if (input.upPressed) {
        this.bufferedAction = 'jump';
        this.bufferedActionTimer = 0.16;
      }
      return;
    }

    // Consume buffered action on the first actionable frame
    const wantShadow = input.shadowPressed || this.bufferedAction === 'shadow';
    const wantHeavy = input.heavyPressed || this.bufferedAction === 'heavy';
    const wantKick = input.kickPressed || this.bufferedAction === 'kick';
    const wantLight = input.lightPressed || this.bufferedAction === 'light';
    const wantDash = input.dashPressed || this.bufferedAction === 'dash';
    const wantJump = input.upPressed || this.bufferedAction === 'jump';
    this.bufferedAction = null;
    this.bufferedActionTimer = 0;

    // Shadow Form Activation or Shadow Blink Strike!
    if (wantShadow) {
      if (!this.shadowActive && this.shadow >= 100) {
        this.activateShadowForm(vfx, sound, events);
        return;
      }
      if (this.shadowActive && this.shadow >= 30) {
        this.shadowTimer = Math.max(0.2, this.shadowTimer - 2.6);
        this.startMove('shadow-strike', sound);
        vfx.spawnShockwave(new THREE.Vector3(this.x, this.y + 1.0, 0), this.profile.palette.shadowGlow, 2.2, 0.3);
        return;
      }
    }

    // Attacks
    if (wantHeavy) {
      this.startMove('heavy', sound);
      return;
    }
    if (wantKick) {
      this.startMove('kick', sound);
      return;
    }
    if (wantLight) {
      this.startMove('light1', sound);
      return;
    }

    // Shadow Dash / Evasive Roll
    if (wantDash) {
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const isBack = moveDir !== 0 && moveDir !== this.facing;
      this.state = isBack ? 'dash-back' : 'dash-forward';
      this.stateTimer = 0;
      this.stateDuration = 0.28;
      this.vx = (isBack ? -this.facing : this.facing) * (this.shadowActive ? 13.5 : 11.2);
      this.afterimageTimer = 0;
      this.walkingBack = false;
      sound.playDash(this.shadowActive);
      vfx.spawnDust(new THREE.Vector3(this.x, 0, 0), 7);
      return;
    }

    // Jump
    if (wantJump && this.isGrounded()) {
      this.state = 'jump';
      this.stateTimer = 0;
      this.vy = JUMP_VELOCITY;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.vx = moveDir * this.profile.moveSpeed * 0.92;
      this.walkingBack = false;
      vfx.spawnDust(new THREE.Vector3(this.x, 0, 0), 6);
      sound.playJump();
      return;
    }

    // Block / Parry
    if (input.block) {
      this.walkingBack = false;
      if (this.state !== 'block') {
        this.state = 'block';
        this.blockHoldTime = 0;
      } else {
        this.blockHoldTime += dt;
      }
      this.vx *= Math.pow(0.0005, dt);
      return;
    }

    // Crouch
    if (input.down && this.isGrounded()) {
      this.walkingBack = false;
      this.state = 'crouch';
      this.vx *= Math.pow(0.0005, dt);
      return;
    }

    // Smooth Martial Footwork (walking away also engages Shadow Fight auto-guard!)
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      const forward = moveDir === this.facing;
      const spd = this.profile.moveSpeed * (this.shadowActive ? 1.18 : 1.0) * (forward ? 1.0 : 0.84);
      this.vx = moveDir * spd;
      this.state = forward ? 'walk-forward' : 'walk-back';
      this.walkingBack = !forward;
    } else {
      this.vx *= Math.pow(0.0002, dt);
      if (Math.abs(this.vx) < 0.05) this.vx = 0;
      this.state = 'idle';
      this.walkingBack = false;
    }
    void opponent;
  }

  private activateShadowForm(vfx: VfxManager, sound: SoundEngine, events: CombatEvents): void {
    this.shadowActive = true;
    this.shadowTimer = SHADOW_DURATION;
    this.state = 'shadow-activate';
    this.stateTimer = 0;
    this.stateDuration = 0.42;
    this.vx = 0;
    this.setCallout('SHADOW FORM', 'cyan', 1.45);
    sound.playShadowActivate();
    vfx.spawnShockwave(new THREE.Vector3(this.x, this.y + 1.0, 0), this.profile.palette.shadowGlow, 3.8, 0.48);
    vfx.spawnHitSparks(new THREE.Vector3(this.x, this.y + 1.0, 0), this.profile.palette.shadowGlow, 24, 9.5);
    events.onHitStop(0.09);
    events.onCameraShake(0.32);
    events.onCameraPunch(1.1, this.x);
    events.onShadowFlash();
  }

  public startMove(moveId: MoveId, sound: SoundEngine): void {
    const move = getMoveForWeapon(moveId, this.profile.weapon);
    this.state = 'attack';
    this.currentMove = move;
    this.moveProgress = 0;
    this.moveHasHit = false;
    this.bufferedMove = null;
    this.stateTimer = 0;
    const speedFactor = this.profile.speedScale * (this.shadowActive ? 1.12 : 1.0);
    this.stateDuration = move.duration / speedFactor;
    const hands = move.activeHands ?? (this.profile.weapon === 'twinblades' ? 'both' : 'right');
    sound.playSwing(this.profile.weapon, Boolean(move.isHeavy), hands, Boolean(move.usesKick));
  }

  private updateStateProgress(
    dt: number,
    opponent: FighterController,
    vfx: VfxManager,
    sound: SoundEngine,
    events: CombatEvents
  ): void {
    if (this.state === 'attack' && this.currentMove) {
      this.moveProgress = Math.min(1, this.stateTimer / this.stateDuration);
      const m = this.currentMove;

      // Forward lunge momentum during attack swing
      if (this.moveProgress >= m.lungeStart && this.moveProgress <= m.lungeEnd) {
        this.vx = this.facing * m.lungeSpeed * (this.shadowActive ? 1.18 : 1.0);
      } else {
        this.vx *= Math.pow(0.002, dt);
      }

      // Shadow strike afterimage trail
      if (m.isShadow) {
        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 0.045;
          vfx.spawnAfterimage(this.x, this.y, this.profile.palette.shadowGlow);
        }
      }

      // Hitbox check during active frames
      if (!this.moveHasHit && this.moveProgress >= m.activeStart && this.moveProgress <= m.activeEnd) {
        this.checkHit(m, opponent, vfx, sound, events);
      }

      if (this.moveProgress >= 1) {
        this.currentMove = null;
        this.state = this.isGrounded() ? 'idle' : 'jump';
        this.stateTimer = 0;
      }
      return;
    }

    if (this.state === 'dash-forward' || this.state === 'dash-back') {
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.06;
        vfx.spawnAfterimage(this.x, this.y, this.shadowActive ? this.profile.palette.shadowGlow : this.profile.palette.scarf);
      }
      this.vx *= Math.pow(0.08, dt);
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'idle';
        this.vx = 0;
      }
      return;
    }

    if (
      this.state === 'hitstun' ||
      this.state === 'guard-break' ||
      this.state === 'parry-stun' ||
      this.state === 'parry-success' ||
      this.state === 'shadow-activate'
    ) {
      this.vx *= Math.pow(0.006, dt);
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'idle';
      }
      return;
    }

    // Plant the victor's feet cleanly right where they struck (zero forward lunge drag!)
    if (this.state === 'victory') {
      this.currentMove = null;
      this.vx *= Math.pow(0.00005, dt);
      if (Math.abs(this.vx) < 0.06) this.vx = 0;
      return;
    }

    // Natural knockback tumble + ground friction on KO so the defeated warrior lands cleanly
    if (this.state === 'ko') {
      this.currentMove = null;
      this.vx *= Math.pow(this.isGrounded() ? 0.012 : 0.45, dt);
      if (Math.abs(this.vx) < 0.06) this.vx = 0;
    }
  }

  private checkHit(
    move: MoveDefinition,
    opponent: FighterController,
    vfx: VfxManager,
    sound: SoundEngine,
    events: CombatEvents
  ): void {
    if (opponent.state === 'ko' || opponent.isInvulnerable()) return;

    const dx = (opponent.x - this.x) * this.facing;
    const effectiveRange = move.range * this.profile.reachScale;
    if (dx < -0.35 || dx > effectiveRange) return;

    // Vertical overlap check
    const oppBottom = opponent.y;
    const oppTop = opponent.y + (opponent.state === 'crouch' ? 1.15 : 1.85);
    const hitBottom = this.y + move.heightMin;
    const hitTop = this.y + move.heightMax;
    if (oppTop < hitBottom || oppBottom > hitTop) return;

    this.moveHasHit = true;

    const impactPos = new THREE.Vector3(
      (this.x + opponent.x) * 0.5 + this.facing * 0.25,
      Math.max(0.55, (this.y + opponent.y) * 0.5 + (move.usesKick ? 0.65 : 1.15)),
      0.15
    );

    // Check if opponent is blocking (must be facing attacker)
    const oppFacingAttacker = (this.x - opponent.x) * opponent.facing >= -0.15;
    if (opponent.isBlocking() && oppFacingAttacker && !move.isUnblockable) {
      // PERFECT PARRY!
      if (opponent.isInParryWindow() && !move.isShadow) {
        sound.playBlock(true, opponent.profile.weapon);
        vfx.spawnShockwave(impactPos, 0xfbbf24, 3.1, 0.38);
        vfx.spawnHitSparks(impactPos, 0xfef08a, 24, 10.5);

        opponent.state = 'parry-success';
        opponent.stateTimer = 0;
        opponent.stateDuration = 0.22;
        opponent.gainShadow(24);
        opponent.guard = Math.min(100, opponent.guard + 25);
        opponent.setCallout('PERFECT PARRY!', 'gold', 1.25);

        this.state = 'parry-stun';
        this.stateTimer = 0;
        this.stateDuration = 0.42;
        this.currentMove = null;
        this.vx = -this.facing * 4.8;

        events.onHitStop(0.11);
        events.onCameraShake(0.28);
        events.onCameraPunch(0.95, impactPos.x);
        return;
      }

      // Standard Guard Block (snaps into visible guard stance cleanly!)
      const chip = move.chipDamage * (this.shadowActive ? 1.25 : 1.0);
      opponent.hp = Math.max(1, opponent.hp - chip);
      opponent.guard = Math.max(0, opponent.guard - move.guardDamage);
      opponent.vx = this.facing * Math.max(4.0, move.knockback * 0.72);
      this.vx = -this.facing * 2.2; // crisp steel recoil on attacker too!
      this.gainShadow(move.shadowGainBlock);
      opponent.gainShadow(7);

      sound.playBlock(false, opponent.profile.weapon);
      vfx.spawnHitSparks(impactPos, 0x93c5fd, 12, 7.0);
      events.onHitStop(move.hitStop * 0.65);
      events.onCameraShake(0.1);

      if (opponent.guard <= 0) {
        opponent.state = 'guard-break';
        opponent.stateTimer = 0;
        opponent.stateDuration = 0.44;
        opponent.guard = 55;
        opponent.setCallout('GUARD BREAK!', 'crimson', 1.25);
        sound.playGuardBreak();
        vfx.spawnShockwave(impactPos, 0xf43f5e, 2.5, 0.35);
        events.onHitStop(0.1);
        events.onCameraShake(0.32);
      } else {
        opponent.state = 'block';
        opponent.stateTimer = 0;
      }
      return;
    }

    // CLEAN HIT!
    const dmgScale = this.profile.damageScale * (this.shadowActive ? 1.28 : 1.0);
    const dmg = Math.round(move.damage * dmgScale);
    opponent.hp = Math.max(0, opponent.hp - dmg);
    opponent.hitFlash = 1;
    opponent.currentMove = null;
    opponent.bufferedMove = null;
    opponent.consecutiveHitsTaken += 1;
    opponent.hitDecayTimer = 1.25;

    // Anti-stunlock combo breaker: 3rd hit or heavy finisher blasts opponent cleanly to neutral with brief recovery grace!
    const triggerBreakaway = opponent.consecutiveHitsTaken >= 3 || Boolean(move.isHeavy) || Boolean(move.isShadow);
    const appliedKnockback = triggerBreakaway ? Math.max(8.4, move.knockback) : move.knockback;
    opponent.vx = this.facing * appliedKnockback;

    this.combo += 1;
    this.comboResetTimer = 1.65;
    this.gainShadow(move.shadowGainHit);
    opponent.gainShadow(Math.round(dmg * 0.7));

    if (move.isShadow) {
      this.setCallout('SHADOW STRIKE!', 'cyan', 1.3);
    } else if (this.combo >= 3) {
      this.setCallout(`${this.combo} HIT COMBO`, 'gold', 1.1);
    }

    const sparkCol = this.shadowActive
      ? this.profile.palette.shadowGlow
      : move.isHeavy
        ? 0xfbbf24
        : this.profile.palette.bladeGlow;

    const hands = move.activeHands ?? (this.profile.weapon === 'twinblades' ? 'both' : 'right');
    sound.playHit(
      Boolean(move.isHeavy),
      Boolean(move.usesKick),
      this.profile.weapon,
      Boolean(move.isShadow),
      hands
    );
    vfx.spawnHitSparks(impactPos, sparkCol, move.isHeavy ? 24 : 15, move.isHeavy ? 9.5 : 7.2);
    if (!move.usesKick) {
      vfx.spawnSlashFlash(impactPos, sparkCol, Boolean(move.isHeavy));
    }
    if (move.isHeavy || move.isShadow) {
      vfx.spawnShockwave(impactPos, sparkCol, move.isShadow ? 3.2 : 2.1, 0.32);
    }

    if (opponent.hp <= 0) {
      opponent.state = 'ko';
      opponent.stateTimer = 0;
      opponent.vy = 4.6;
      opponent.vx = this.facing * Math.max(6.0, move.knockback * 1.15);
      events.onHitStop(0.16);
      events.onCameraShake(0.45);
      events.onCameraPunch(1.35, impactPos.x);
    } else {
      opponent.state = 'hitstun';
      opponent.stateTimer = 0;
      opponent.stateDuration = move.hitstun;
      if (triggerBreakaway) {
        opponent.consecutiveHitsTaken = 0;
        opponent.recoveryInvulnTimer = move.hitstun + 0.34;
      }
      events.onHitStop(move.hitStop);
      events.onCameraShake(move.isHeavy ? 0.28 : 0.14);
      if (move.isHeavy || move.isShadow) {
        events.onCameraPunch(0.75, impactPos.x);
      }
    }
  }

  public gainShadow(amount: number): void {
    if (this.shadowActive) return;
    this.shadow = Math.min(100, this.shadow + amount);
  }

  private updatePhysics(
    dt: number,
    opponent: FighterController,
    vfx: VfxManager,
    sound: SoundEngine,
    arenaId: ArenaId
  ): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.y > 0) {
      this.vy += GRAVITY * dt;
    }
    if (this.y <= 0 && this.vy < 0) {
      const hardLanding = this.vy < -6;
      this.y = 0;
      this.vy = 0;
      if (hardLanding) {
        vfx.spawnDust(new THREE.Vector3(this.x, 0, 0), 6);
        sound.playLand(arenaId);
      }
      if (this.state === 'jump') {
        this.state = 'idle';
        this.vx *= 0.4;
      }
    }

    // Clamp to bridge deck bounds
    this.x = Math.max(-ARENA_HALF_WIDTH, Math.min(ARENA_HALF_WIDTH, this.x));

    // Soft fighter body separation (allows dash-through during shadow-strike or forward dash!)
    const ghosting =
      this.state === 'dash-forward' ||
      (this.state === 'attack' && this.currentMove?.isShadow);
    if (!ghosting && this.state !== 'ko' && opponent.state !== 'ko' && Math.abs(this.y - opponent.y) < 1.1) {
      const minDist = 0.88;
      const dist = this.x - opponent.x;
      if (Math.abs(dist) < minDist) {
        const push = (minDist - Math.abs(dist)) * 0.5;
        const sign = dist === 0 ? (this.slot === 1 ? -1 : 1) : Math.sign(dist);
        this.x = Math.max(-ARENA_HALF_WIDTH, Math.min(ARENA_HALF_WIDTH, this.x + sign * push));
        opponent.x = Math.max(-ARENA_HALF_WIDTH, Math.min(ARENA_HALF_WIDTH, opponent.x - sign * push));
      }
    }
  }

  private computeTargetPose(elapsed: number): JointPose {
    if (this.state === 'attack' && this.currentMove) {
      return sampleMovePose(this.currentMove, this.moveProgress);
    }

    switch (this.state) {
      case 'walk-forward':
      case 'walk-back': {
        const dir = this.state === 'walk-forward' ? 1 : -1;
        const cycle = elapsed * 9.5 * dir;
        const s = Math.sin(cycle);
        const c = Math.cos(cycle);
        if (this.profile.weapon === 'twinblades') {
          return clonePose(DEFAULT_POSE, {
            hipY: 0.91 + Math.abs(c) * 0.04,
            torsoPitch: dir === 1 ? 0.20 : 0.06,
            torsoYaw: 0.14 + s * 0.14,
            lHipX: s * 0.56 - 0.12,
            lKneeX: Math.max(0.14, -c * 0.55 + 0.35),
            rHipX: -s * 0.56 - 0.12,
            rKneeX: Math.max(0.14, c * 0.55 + 0.35),
            lShoulderX: -0.58 - s * 0.22,
            lShoulderZ: 0.32,
            lElbowX: -0.68,
            rShoulderX: -0.54 + s * 0.22,
            rShoulderZ: -0.32,
            rElbowX: -0.72
          });
        }
        return clonePose(DEFAULT_POSE, {
          hipY: 0.93 + Math.abs(c) * 0.04,
          torsoPitch: dir === 1 ? 0.16 : 0.02,
          torsoYaw: 0.3 + s * 0.14,
          lHipX: s * 0.56 - 0.12,
          lKneeX: Math.max(0.14, -c * 0.55 + 0.35),
          rHipX: -s * 0.56 - 0.12,
          rKneeX: Math.max(0.14, c * 0.55 + 0.35),
          lShoulderX: -0.45 - s * 0.22,
          rShoulderX: -0.58 + s * 0.15
        });
      }

      case 'jump':
        return clonePose(DEFAULT_POSE, {
          hipY: 0.96,
          torsoPitch: 0.18,
          lHipX: -0.78,
          lKneeX: 1.25,
          rHipX: -0.35,
          rKneeX: 0.95,
          lShoulderX: -0.9,
          rShoulderX: -1.1,
          rElbowX: -0.75
        });

      case 'crouch':
        return clonePose(DEFAULT_POSE, {
          hipY: 0.62,
          torsoPitch: 0.34,
          lHipX: -1.05,
          lKneeX: 1.55,
          rHipX: -0.55,
          rKneeX: 1.35,
          rShoulderX: -0.65,
          rElbowX: -1.1
        });

      case 'block':
        if (this.profile.weapon === 'twinblades') {
          // Iconic Shinobi Dual-Kodachi Crossed X-Guard catching blows between BOTH blades!
          return clonePose(DEFAULT_POSE, {
            hipY: 0.87,
            torsoPitch: 0.16,
            torsoYaw: 0.04,
            headYaw: -0.04,
            rShoulderX: -1.12,
            rShoulderY: 0.56,
            rShoulderZ: -0.18,
            rElbowX: -0.82,
            lShoulderX: -1.12,
            lShoulderY: -0.56,
            lShoulderZ: 0.18,
            lElbowX: -0.82,
            weaponPitch: -0.35,
            weaponRoll: 0.65,
            offhandPitch: -0.35,
            offhandRoll: -0.65,
            lHipX: -0.40,
            lKneeX: 0.56,
            rHipX: 0.36,
            rKneeX: 0.44
          });
        }
        return clonePose(DEFAULT_POSE, {
          hipY: 0.89,
          torsoPitch: 0.14,
          torsoYaw: 0.18,
          headYaw: -0.14,
          rShoulderX: -1.05,
          rShoulderY: 0.48,
          rShoulderZ: -0.16,
          rElbowX: -0.78,
          lShoulderX: -0.35,
          lShoulderY: 0.15,
          lShoulderZ: 0.28,
          lElbowX: -0.58,
          weaponPitch: -0.45,
          weaponRoll: 0.95,
          lHipX: -0.38,
          lKneeX: 0.54,
          rHipX: 0.34,
          rKneeX: 0.42
        });

      case 'parry-success':
        if (this.profile.weapon === 'twinblades') {
          return clonePose(DEFAULT_POSE, {
            hipY: 0.92,
            torsoPitch: -0.06,
            torsoYaw: 0,
            rShoulderX: -1.42,
            rShoulderY: -0.45,
            rShoulderZ: -0.78,
            rElbowX: -0.25,
            lShoulderX: -1.42,
            lShoulderY: 0.45,
            lShoulderZ: 0.78,
            lElbowX: -0.25,
            weaponPitch: -0.35,
            offhandPitch: -0.35
          });
        }
        return clonePose(DEFAULT_POSE, {
          hipY: 0.94,
          torsoPitch: -0.08,
          torsoYaw: -0.45,
          rShoulderX: -1.85,
          rShoulderY: -0.35,
          rElbowX: -0.3,
          weaponPitch: -0.5,
          weaponRoll: -0.55
        });

      case 'dash-forward':
        if (this.profile.weapon === 'twinblades') {
          // Low Naruto/shinobi twin-blade dash sweeping BOTH blades swept cleanly back!
          return clonePose(DEFAULT_POSE, {
            hipY: 0.72,
            torsoPitch: 0.62,
            torsoYaw: 0.06,
            rShoulderX: 0.58,
            rShoulderZ: -0.42,
            rElbowX: -0.35,
            lShoulderX: 0.58,
            lShoulderZ: 0.42,
            lElbowX: -0.35,
            lHipX: -0.82,
            lKneeX: 1.05,
            rHipX: 0.82,
            rKneeX: 0.55
          });
        }
        return clonePose(DEFAULT_POSE, {
          hipY: 0.72,
          torsoPitch: 0.65,
          torsoYaw: 0.35,
          rShoulderX: 0.45,
          rElbowX: -0.55,
          lShoulderX: -0.55,
          lHipX: -0.82,
          lKneeX: 1.05,
          rHipX: 0.82,
          rKneeX: 0.55
        });

      case 'dash-back':
        return clonePose(DEFAULT_POSE, {
          hipY: 0.8,
          torsoPitch: -0.22,
          lHipX: -0.65,
          lKneeX: 0.9,
          rHipX: 0.55,
          rKneeX: 0.45,
          rShoulderX: -0.95
        });

      case 'hitstun':
        return clonePose(DEFAULT_POSE, {
          hipY: 0.88,
          torsoPitch: -0.42,
          torsoYaw: -0.35,
          headPitch: -0.38,
          rShoulderX: -0.25,
          rShoulderZ: -0.65,
          lShoulderX: -0.2,
          lShoulderZ: 0.65,
          lHipX: 0.25,
          lKneeX: 0.42,
          rHipX: -0.15
        });

      case 'guard-break':
      case 'parry-stun':
        return clonePose(DEFAULT_POSE, {
          hipY: 0.84,
          torsoPitch: -0.28,
          torsoYaw: -0.65,
          headPitch: 0.15,
          rShoulderX: -0.4,
          rShoulderZ: -0.95,
          rElbowX: -0.3,
          lShoulderX: -0.3,
          lShoulderZ: 0.92,
          lHipX: -0.38,
          lKneeX: 0.65
        });

      case 'shadow-activate':
        return clonePose(DEFAULT_POSE, {
          hipY: 0.82,
          torsoPitch: -0.22,
          torsoYaw: 0,
          headPitch: -0.28,
          rShoulderX: -0.5,
          rShoulderZ: -0.85,
          rElbowX: -0.4,
          lShoulderX: -0.5,
          lShoulderZ: 0.85,
          lElbowX: -0.4,
          lHipX: -0.45,
          lKneeX: 0.72,
          rHipX: 0.45,
          rKneeX: 0.72
        });

      case 'ko': {
        const t = Math.min(1, this.stateTimer * 2.4);
        return clonePose(DEFAULT_POSE, {
          hipY: 0.94 - t * 0.74,
          torsoPitch: -t * 1.48,
          torsoYaw: t * 0.4,
          headPitch: -t * 0.35,
          rShoulderX: -0.3 - t * 0.8,
          rShoulderZ: -0.3 - t * 0.6,
          lShoulderX: -0.3 - t * 0.6,
          lShoulderZ: 0.3 + t * 0.6,
          lHipX: t * 0.35,
          lKneeX: 0.25,
          rHipX: t * 0.15,
          rKneeX: 0.35
        });
      }

      case 'victory': {
        const breath = Math.sin(elapsed * 2.4) * 0.03;
        if (this.profile.weapon === 'twinblades') {
          return clonePose(DEFAULT_POSE, {
            hipY: 0.97 + breath,
            torsoPitch: -0.04,
            torsoYaw: 0.06,
            rShoulderX: -1.35,
            rShoulderY: -0.35,
            rShoulderZ: -0.62,
            rElbowX: -0.45,
            lShoulderX: -1.35,
            lShoulderY: 0.35,
            lShoulderZ: 0.62,
            lElbowX: -0.45,
            weaponPitch: -0.2,
            offhandPitch: -0.2,
            lHipX: -0.18,
            lKneeX: 0.24,
            rHipX: 0.18,
            rKneeX: 0.24
          });
        }
        return clonePose(DEFAULT_POSE, {
          hipY: 0.98 + breath,
          torsoPitch: -0.05,
          torsoYaw: 0.18,
          rShoulderX: -2.05,
          rShoulderY: 0.1,
          rElbowX: -0.32,
          weaponPitch: -0.25,
          lShoulderX: -0.22,
          lElbowX: -0.9,
          lHipX: -0.15,
          lKneeX: 0.2,
          rHipX: 0.15,
          rKneeX: 0.2
        });
      }

      case 'idle':
      default: {
        const b = Math.sin(elapsed * 3.1 + this.slot);
        if (this.profile.weapon === 'twinblades') {
          return clonePose(DEFAULT_POSE, {
            hipY: 0.92 + b * 0.024,
            torsoPitch: 0.12 + b * 0.025,
            torsoYaw: 0.16 + b * 0.04,
            headYaw: -0.14,
            rShoulderX: -0.54 + b * 0.05,
            rShoulderY: -0.18,
            rShoulderZ: -0.28,
            rElbowX: -0.72,
            lShoulderX: -0.64 - b * 0.05,
            lShoulderY: 0.22,
            lShoulderZ: 0.30,
            lElbowX: -0.64,
            lKneeX: 0.48 - b * 0.04,
            rKneeX: 0.42 - b * 0.04
          });
        }
        return clonePose(DEFAULT_POSE, {
          hipY: 0.95 + b * 0.024,
          torsoPitch: 0.08 + b * 0.025,
          torsoYaw: 0.34 + b * 0.03,
          rShoulderX: -0.56 + b * 0.04,
          lShoulderX: -0.45 - b * 0.035,
          lKneeX: 0.42 - b * 0.04,
          rKneeX: 0.34 - b * 0.04
        });
      }
    }
  }

  private updatePoseAndVisuals(dt: number, elapsed: number): void {
    const clipKey = this.state === 'attack' && this.currentMove ? this.currentMove.id : this.state;
    const usingMocap = this.rig.syncAnimationClip(clipKey, dt);
    if (!usingMocap) {
      const targetPose = this.computeTargetPose(elapsed);
      const blendSpeed = this.state === 'attack' ? 28 : 15;
      this.currentPose = lerpPose(this.currentPose, targetPose, Math.min(1, dt * blendSpeed));
      this.rig.applyPose(this.currentPose);
    }

    const attackWindow =
      this.state === 'attack' &&
      this.currentMove !== null &&
      !this.currentMove.usesKick &&
      this.moveProgress >= this.currentMove.activeStart - 0.12 &&
      this.moveProgress <= this.currentMove.activeEnd + 0.1;

    const hands = this.currentMove?.activeHands ?? (this.profile.weapon === 'twinblades' ? 'both' : 'right');
    const mainTrailActive = attackWindow && (hands === 'right' || hands === 'both');
    const offhandTrailActive = attackWindow && (hands === 'left' || hands === 'both');

    const mood =
      this.state === 'attack'
        ? 'attack'
        : this.state === 'hitstun' || this.state === 'ko'
          ? 'hit'
          : this.state === 'victory'
            ? 'victory'
            : 'neutral';

    this.rig.updateVisuals(
      dt,
      elapsed,
      this.x,
      this.y,
      this.facing,
      this.shadowActive,
      mainTrailActive,
      this.currentMove?.trailColor,
      this.hitFlash,
      mood,
      offhandTrailActive
    );
  }

  public getHudData(): FighterHudData {
    const ratio = Math.max(0, this.hp / this.maxHp);
    return {
      id: this.profile.id,
      name: this.profile.name,
      title: this.profile.title,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      hpDisplay: Math.round(ratio * this.profile.maxHpDisplay),
      maxHpDisplay: this.profile.maxHpDisplay,
      trailHp: this.trailHp,
      shadow: Math.round(this.shadow),
      shadowActive: this.shadowActive,
      guard: Math.round(this.guard),
      roundsWon: this.roundsWon,
      combo: this.combo,
      callout: this.callout,
      calloutTone: this.calloutTone,
      calloutTimer: this.calloutTimer
    };
  }
}

