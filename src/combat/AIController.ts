import { Difficulty, InputSnapshot } from '../types';
import { FighterController } from './FighterController';
import { emptyInput } from '../core/InputManager';

interface AiConfig {
  thinkInterval: number;
  blockChance: number;
  parryChance: number;
  evadeChance: number;
  comboChance: number;
  aggression: number;
  shadowUseChance: number;
  attackCooldown: number;
}

const AI_PRESETS: Record<Difficulty, AiConfig> = {
  apprentice: {
    thinkInterval: 0.36,
    blockChance: 0.18,
    parryChance: 0.03,
    evadeChance: 0.08,
    comboChance: 0.30,
    aggression: 0.48,
    shadowUseChance: 0.45,
    attackCooldown: 0.85
  },
  ronin: {
    thinkInterval: 0.24,
    blockChance: 0.30,
    parryChance: 0.07,
    evadeChance: 0.12,
    comboChance: 0.58,
    aggression: 0.64,
    shadowUseChance: 0.75,
    attackCooldown: 0.58
  },
  master: {
    thinkInterval: 0.16,
    blockChance: 0.44,
    parryChance: 0.14,
    evadeChance: 0.15,
    comboChance: 0.80,
    aggression: 0.80,
    shadowUseChance: 0.92,
    attackCooldown: 0.38
  }
};

export class AIController {
  private thinkTimer = 0.25;
  private holdBlockTimer = 0;
  private attackCooldown = 0;
  private strafeDir: -1 | 0 | 1 = 0;
  private comboPending = false;
  private comboStepDelay = 0;
  // Ensures AI rolls defensive reaction ONCE per opponent swing (not 60 times/sec!)
  private reactedToCurrentAttack = false;

  public compute(
    dt: number,
    self: FighterController,
    target: FighterController,
    difficulty: Difficulty,
    attractMode = false
  ): InputSnapshot {
    const inp = emptyInput();
    const cfg = attractMode
      ? { ...AI_PRESETS.ronin, aggression: 0.55, parryChance: 0.08, blockChance: 0.28, attackCooldown: 0.62 }
      : AI_PRESETS[difficulty];

    const dx = target.x - self.x;
    const dist = Math.abs(dx);
    const dirToTarget: 1 | -1 = dx >= 0 ? 1 : -1;
    const idealRange = 2.05 * self.profile.reachScale;

    if (this.attackCooldown > 0) this.attackCooldown -= dt;

    // Reset single-reaction latch as soon as opponent is no longer attacking
    if (target.state !== 'attack' || target.moveProgress < 0.06) {
      this.reactedToCurrentAttack = false;
    }

    // Chain combo smoothly when attacking
    if (this.comboPending && self.state === 'attack') {
      this.comboStepDelay -= dt;
      if (this.comboStepDelay <= 0) {
        this.comboPending = false;
        inp.light = true;
        inp.lightPressed = true;
        return inp;
      }
    }

    // Active defensive block hold
    if (this.holdBlockTimer > 0) {
      this.holdBlockTimer -= dt;
      inp.block = true;
      return inp;
    }

    // Fair ONCE-per-attack defensive reaction when opponent swings in range
    if (
      !this.reactedToCurrentAttack &&
      target.state === 'attack' &&
      target.moveProgress >= 0.1 &&
      target.moveProgress <= 0.36 &&
      dist < 2.95 &&
      self.canAct()
    ) {
      this.reactedToCurrentAttack = true;
      const r = Math.random();
      if (r < cfg.parryChance) {
        inp.block = true;
        inp.blockPressed = true;
        this.holdBlockTimer = 0.18;
        return inp;
      }
      if (r < cfg.parryChance + cfg.blockChance) {
        inp.block = true;
        inp.blockPressed = true;
        this.holdBlockTimer = 0.28;
        return inp;
      }
      if (r < cfg.parryChance + cfg.blockChance + cfg.evadeChance && dist < 2.3) {
        if (dirToTarget === 1) inp.left = true;
        else inp.right = true;
        inp.dash = true;
        inp.dashPressed = true;
        return inp;
      }
      // Otherwise AI does not block this swing and can be cleanly hit or trade blows!
    }

    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = cfg.thinkInterval * (0.8 + Math.random() * 0.5);

      // Activate Shadow Form dramatically when full
      if (!self.shadowActive && self.shadow >= 100 && Math.random() < cfg.shadowUseChance) {
        inp.shadow = true;
        inp.shadowPressed = true;
        return inp;
      }

      // Shadow Blink Strike when in Shadow Form
      if (self.shadowActive && self.shadow >= 34 && dist < 3.4 && this.attackCooldown <= 0 && Math.random() < 0.42) {
        inp.shadow = true;
        inp.shadowPressed = true;
        this.attackCooldown = 0.78;
        return inp;
      }

      // Punish staggered/guard-broken opponent
      if ((target.state === 'parry-stun' || target.state === 'guard-break') && dist < idealRange + 0.7) {
        inp.heavy = true;
        inp.heavyPressed = true;
        this.attackCooldown = cfg.attackCooldown;
        return inp;
      }

      // Close-range combat with natural martial-arts rhythm
      if (dist <= idealRange + 0.22) {
        const roll = Math.random();
        if (this.attackCooldown <= 0 && roll < cfg.aggression) {
          this.attackCooldown = cfg.attackCooldown * (0.85 + Math.random() * 0.35);
          if (target.isBlocking() && Math.random() < 0.5) {
            inp.heavy = true;
            inp.heavyPressed = true;
          } else if (dist < 1.65 && Math.random() < 0.32) {
            inp.kick = true;
            inp.kickPressed = true;
          } else if (Math.random() < 0.24) {
            inp.heavy = true;
            inp.heavyPressed = true;
          } else {
            inp.light = true;
            inp.lightPressed = true;
            if (Math.random() < cfg.comboChance) {
              this.comboPending = true;
              this.comboStepDelay = 0.24;
            }
          }
          return inp;
        } else {
          // Footwork step back / reset spacing
          this.strafeDir = Math.random() < 0.6 ? (-dirToTarget as -1 | 1) : 0;
        }
      } else if (dist < 4.5) {
        if (this.attackCooldown <= 0 && Math.random() < 0.16 * cfg.aggression) {
          if (dirToTarget === 1) inp.right = true;
          else inp.left = true;
          inp.dash = true;
          inp.dashPressed = true;
          return inp;
        }
        this.strafeDir = dirToTarget;
      } else {
        this.strafeDir = dirToTarget;
      }
    }

    if (this.strafeDir === -1) inp.left = true;
    if (this.strafeDir === 1) inp.right = true;
    return inp;
  }
}
