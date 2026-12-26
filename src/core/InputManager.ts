import { InputSnapshot } from '../types';

export function emptyInput(): InputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    light: false,
    heavy: false,
    kick: false,
    block: false,
    dash: false,
    shadow: false,
    lightPressed: false,
    heavyPressed: false,
    kickPressed: false,
    upPressed: false,
    dashPressed: false,
    shadowPressed: false,
    blockPressed: false
  };
}

export class InputManager {
  private keys = new Set<string>();
  private prevP1 = emptyInput();
  private prevP2 = emptyInput();

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const blocked = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    if (blocked.includes(e.code) && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
  };

  private down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  private mergeGamepad(slot: 1 | 2, snap: InputSnapshot): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[slot - 1];
    if (!pad) return;

    const axisX = pad.axes[0] ?? 0;
    const axisY = pad.axes[1] ?? 0;
    if (axisX < -0.35 || pad.buttons[14]?.pressed) snap.left = true;
    if (axisX > 0.35 || pad.buttons[15]?.pressed) snap.right = true;
    if (axisY < -0.55 || pad.buttons[12]?.pressed || pad.buttons[0]?.pressed) snap.up = true;
    if (axisY > 0.55 || pad.buttons[13]?.pressed) snap.down = true;

    // Standard Xbox/PS layout: X/Square = Light, Y/Triangle = Heavy, B/Circle = Kick, LB/L1 = Block, RB/R1 = Dash, LT+RT or View = Shadow
    if (pad.buttons[2]?.pressed) snap.light = true;
    if (pad.buttons[3]?.pressed) snap.heavy = true;
    if (pad.buttons[1]?.pressed) snap.kick = true;
    if (pad.buttons[4]?.pressed || pad.buttons[6]?.pressed) snap.block = true;
    if (pad.buttons[5]?.pressed) snap.dash = true;
    if (pad.buttons[7]?.pressed) snap.shadow = true;
  }

  public sample(slot: 1 | 2, allowArrowsForP1: boolean): InputSnapshot {
    const snap = emptyInput();

    if (slot === 1) {
      snap.left = this.down('KeyA') || (allowArrowsForP1 && this.down('ArrowLeft'));
      snap.right = this.down('KeyD') || (allowArrowsForP1 && this.down('ArrowRight'));
      snap.up = this.down('KeyW') || (allowArrowsForP1 && this.down('ArrowUp'));
      snap.down = this.down('KeyS') || (allowArrowsForP1 && this.down('ArrowDown'));
      snap.light = this.down('KeyJ', 'KeyF');
      snap.heavy = this.down('KeyK', 'KeyG');
      snap.kick = this.down('KeyL', 'KeyH');
      snap.block = this.down('KeyI', 'Space', 'ShiftLeft');
      snap.dash = this.down('KeyU', 'KeyE');
      snap.shadow = this.down('KeyO', 'KeyQ');
    } else {
      snap.left = this.down('ArrowLeft');
      snap.right = this.down('ArrowRight');
      snap.up = this.down('ArrowUp');
      snap.down = this.down('ArrowDown');
      snap.light = this.down('Numpad1', 'Comma');
      snap.heavy = this.down('Numpad2', 'Period');
      snap.kick = this.down('Numpad3', 'Slash');
      snap.block = this.down('Numpad0', 'ShiftRight');
      snap.dash = this.down('Numpad4', 'Semicolon');
      snap.shadow = this.down('Numpad5', 'Quote');
    }

    this.mergeGamepad(slot, snap);

    const prev = slot === 1 ? this.prevP1 : this.prevP2;
    snap.lightPressed = snap.light && !prev.light;
    snap.heavyPressed = snap.heavy && !prev.heavy;
    snap.kickPressed = snap.kick && !prev.kick;
    snap.upPressed = snap.up && !prev.up;
    snap.dashPressed = snap.dash && !prev.dash;
    snap.shadowPressed = snap.shadow && !prev.shadow;
    snap.blockPressed = snap.block && !prev.block;

    if (slot === 1) this.prevP1 = { ...snap };
    else this.prevP2 = { ...snap };

    return snap;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

