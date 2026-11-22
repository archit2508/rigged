import { INPUT_JUMP, INPUT_LEFT, INPUT_RIGHT } from './types.ts';

export type TouchControlMode = 'classic' | 'onethumb';

/**
 * Unified keyboard + multi-touch Pointer Events input handler.
 * Tracks concurrent pointer IDs so holding Left/Right + tapping Jump works cleanly on iOS & Android.
 */
export class InputController {
  private keys = new Set<string>();
  private touchLeftPointers = new Set<number>();
  private touchRightPointers = new Set<number>();
  private touchJumpPointers = new Set<number>();
  private oneThumbBrakePointers = new Set<number>();
  private oneThumbJumpPointers = new Set<number>();

  touchMode: TouchControlMode = 'classic';
  oneThumbDir: 1 | -1 = 1;
  private oneThumbBrakeActive = false;

  onRestart?: () => void;
  onAnyGesture?: () => void;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;

  constructor() {
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => this.clearAll();

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
  }

  resetForNewRun(): void {
    this.oneThumbDir = 1;
    this.oneThumbBrakeActive = false;
  }

  clearAll(): void {
    this.keys.clear();
    this.touchLeftPointers.clear();
    this.touchRightPointers.clear();
    this.touchJumpPointers.clear();
    this.oneThumbBrakePointers.clear();
    this.oneThumbJumpPointers.clear();
    this.oneThumbBrakeActive = false;
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.isTypingInInput(e.target)) return;
    this.onAnyGesture?.();

    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (code === 'KeyR' && !e.repeat) {
      this.onRestart?.();
      return;
    }
    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  // Multi-touch bindings for Classic Pad buttons
  bindTouchButton(
    el: HTMLElement,
    action: 'left' | 'right' | 'jump' | 'brake' | 'onethumb_jump',
  ): void {
    const getSet = () => {
      switch (action) {
        case 'left':
          return this.touchLeftPointers;
        case 'right':
          return this.touchRightPointers;
        case 'jump':
          return this.touchJumpPointers;
        case 'brake':
          return this.oneThumbBrakePointers;
        case 'onethumb_jump':
          return this.oneThumbJumpPointers;
      }
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onAnyGesture?.();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      const set = getSet();
      const wasEmpty = set.size === 0;
      set.add(e.pointerId);
      el.classList.add('is-pressed');

      if (action === 'brake' && wasEmpty) {
        // Holding left edge brakes; releasing or tapping flips auto-run direction!
        this.oneThumbBrakeActive = true;
      }
    });

    const release = (e: PointerEvent) => {
      const set = getSet();
      const had = set.delete(e.pointerId);
      if (set.size === 0) {
        el.classList.remove('is-pressed');
        if (action === 'brake' && had) {
          // Flip direction on release so holding brakes and releasing reverses cleanly!
          this.oneThumbDir = this.oneThumbDir === 1 ? -1 : 1;
          this.oneThumbBrakeActive = false;
        }
      }
    };

    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }

  /**
   * Sample deterministic 3-bit input mask for the current 60Hz tick.
   */
  sampleMask(oneThumbEnabled: boolean): number {
    let left =
      this.keys.has('ArrowLeft') ||
      this.keys.has('KeyA') ||
      this.touchLeftPointers.size > 0;
    let right =
      this.keys.has('ArrowRight') ||
      this.keys.has('KeyD') ||
      this.touchRightPointers.size > 0;
    let jump =
      this.keys.has('Space') ||
      this.keys.has('ArrowUp') ||
      this.keys.has('KeyW') ||
      this.touchJumpPointers.size > 0 ||
      this.oneThumbJumpPointers.size > 0;

    if (oneThumbEnabled && this.touchMode === 'onethumb' && !left && !right) {
      if (!this.oneThumbBrakeActive && this.oneThumbBrakePointers.size === 0) {
        if (this.oneThumbDir === 1) right = true;
        else left = true;
      }
    }

    let mask = 0;
    if (left) mask |= INPUT_LEFT;
    if (right) mask |= INPUT_RIGHT;
    if (jump) mask |= INPUT_JUMP;
    return mask;
  }
}
