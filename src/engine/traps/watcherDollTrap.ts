import type { SimEvent, WatcherDollConfig } from '../types.ts';

// ============================================================================
// THE PEEK-A-BOO DOLL — "RED LIGHT, GREEN LIGHT" (WATCHER_DOLL)
// - 6+ kid-friendly cartoon toy doll with glowing pink eyes & twin laser zaps
// - 100% deterministic 60Hz state machine, replay-safe, checkpoint-safe
// ============================================================================

export type WatcherDollPhase = 'closed' | 'opening' | 'open' | 'fake_blink' | 'reopen';

export interface WatcherDollState {
  phase: WatcherDollPhase;
  ticks: number;
  cycleCount: number;
  leftEyeOpen: number;
  rightEyeOpen: number;
  freezeX: number;
  freezeY: number;
  freezeLocked: boolean;
  peekingOneEye: boolean;
  laserTicks: number;
  laserTargetX: number;
  laserTargetY: number;
  active: boolean;
  // Resolved per-cycle timings
  closedTicks: number;
  warningTicks: number;
  openTicks: number;
  graceTicks: number;
  fakeBlinkOnCycles: number[];
  fakeBlinkTicks: number;
  fakeBlinkReopenTicks: number;
  // Optional one-shot overrides for Director `force_doll_open`
  overrideWarningTicks: number | null;
  overrideOpenTicks: number | null;
  overrideLabel: string | null;
}

export function createWatcherDollState(config?: WatcherDollConfig): WatcherDollState | null {
  if (!config) return null;
  return {
    phase: 'closed',
    ticks: 0,
    cycleCount: 0,
    leftEyeOpen: 0,
    rightEyeOpen: 0,
    freezeX: 0,
    freezeY: 0,
    freezeLocked: false,
    peekingOneEye: false,
    laserTicks: 0,
    laserTargetX: 0,
    laserTargetY: 0,
    active: true,
    closedTicks: Math.max(20, config.closedTicks ?? 110),
    warningTicks: Math.max(10, config.warningTicks ?? 30),
    openTicks: Math.max(20, config.openTicks ?? 85),
    graceTicks: Math.max(2, config.graceTicks ?? 6),
    fakeBlinkOnCycles: config.fakeBlinkOnCycles ? [...config.fakeBlinkOnCycles] : [],
    fakeBlinkTicks: Math.max(6, config.fakeBlinkTicks ?? 14),
    fakeBlinkReopenTicks: Math.max(16, config.fakeBlinkReopenTicks ?? 48),
    overrideWarningTicks: null,
    overrideOpenTicks: null,
    overrideLabel: null,
  };
}

/**
 * Director action: triggers a surprise warning -> open freeze (e.g., right on GOAL's doorstep!).
 */
export function forceWatcherDollOpen(
  doll: WatcherDollState,
  params: { warningTicks?: number; openTicks?: number; label?: string },
  events: SimEvent[],
): void {
  if (!doll.active) return;
  if (doll.phase === 'open' || doll.phase === 'reopen') return;
  doll.phase = 'opening';
  doll.ticks = 0;
  doll.freezeLocked = false;
  doll.peekingOneEye = false;
  doll.leftEyeOpen = 0.15;
  doll.rightEyeOpen = 0.15;
  doll.overrideWarningTicks = Math.max(10, params.warningTicks ?? 20);
  doll.overrideOpenTicks = Math.max(20, params.openTicks ?? 70);
  doll.overrideLabel = params.label ?? null;
  events.push({ type: 'doll_warning', label: params.label });
}

/**
 * Steps the Peek-a-Boo Doll state machine by 1 deterministic 60Hz tick.
 * Returns `true` if the player violated Red Light and must be zapped (`watcher_doll` death).
 */
export function stepWatcherDoll(params: {
  doll: WatcherDollState | null;
  hasMoved: boolean;
  inputMask: number;
  playerX: number;
  playerY: number;
  playerW: number;
  playerH: number;
  isCloaked: boolean;
  events: SimEvent[];
}): boolean {
  const { doll, hasMoved, inputMask, playerX, playerY, playerW, playerH, isCloaked, events } = params;
  if (!doll || !doll.active) return false;

  if (doll.laserTicks > 0) {
    doll.laserTicks--;
  }

  // Never tick or punish before player's first movement input!
  if (!hasMoved) {
    doll.leftEyeOpen = 0;
    doll.rightEyeOpen = 0;
    doll.freezeLocked = false;
    return false;
  }

  doll.ticks++;

  if (doll.phase === 'closed') {
    doll.leftEyeOpen = 0;
    doll.rightEyeOpen = 0;
    doll.freezeLocked = false;
    doll.peekingOneEye = false;
    if (doll.ticks >= doll.closedTicks) {
      doll.phase = 'opening';
      doll.ticks = 0;
      doll.leftEyeOpen = 0.15;
      doll.rightEyeOpen = 0.15;
      events.push({ type: 'doll_warning' });
    }
    return false;
  }

  if (doll.phase === 'opening') {
    doll.leftEyeOpen = 0.15;
    doll.rightEyeOpen = 0.15;
    doll.freezeLocked = false;
    const targetWarn = doll.overrideWarningTicks ?? doll.warningTicks;
    if (doll.ticks >= targetWarn) {
      doll.phase = 'open';
      doll.ticks = 0;
      doll.cycleCount++;
      doll.freezeLocked = false;
      doll.peekingOneEye = false;
      doll.leftEyeOpen = 1;
      doll.rightEyeOpen = 1;
      doll.overrideWarningTicks = null;
      events.push({ type: 'doll_open', label: doll.overrideLabel ?? undefined });
      doll.overrideLabel = null;
    }
    return false;
  }

  if (doll.phase === 'open' || doll.phase === 'reopen') {
    const isReopen = doll.phase === 'reopen';
    doll.leftEyeOpen = isReopen ? 0 : 1;
    doll.rightEyeOpen = 1;
    doll.peekingOneEye = isReopen;

    const grace = isReopen ? Math.min(5, doll.graceTicks) : doll.graceTicks;
    if (doll.ticks === grace) {
      doll.freezeX = playerX;
      doll.freezeY = playerY;
      doll.freezeLocked = true;
    }

    if (doll.freezeLocked) {
      const movedDist = Math.hypot(playerX - doll.freezeX, playerY - doll.freezeY);
      if ((inputMask !== 0 || movedDist > 4) && !isCloaked) {
        doll.laserTicks = 18;
        doll.laserTargetX = playerX + playerW * 0.5;
        doll.laserTargetY = playerY + playerH * 0.5;
        events.push({
          type: 'doll_zap',
          toX: doll.laserTargetX,
          toY: doll.laserTargetY,
          oneEye: doll.peekingOneEye,
        });
        return true;
      }
    }

    const dur = isReopen
      ? doll.fakeBlinkReopenTicks
      : (doll.overrideOpenTicks ?? doll.openTicks);
    if (doll.ticks >= dur) {
      doll.overrideOpenTicks = null;
      doll.freezeLocked = false;
      if (!isReopen && doll.fakeBlinkOnCycles.includes(doll.cycleCount)) {
        doll.phase = 'fake_blink';
        doll.ticks = 0;
        doll.leftEyeOpen = 0;
        doll.rightEyeOpen = 0;
        doll.peekingOneEye = false;
        events.push({ type: 'doll_fake_blink' });
      } else {
        doll.phase = 'closed';
        doll.ticks = 0;
        doll.leftEyeOpen = 0;
        doll.rightEyeOpen = 0;
        doll.peekingOneEye = false;
        events.push({ type: 'doll_close' });
      }
    }
    return false;
  }

  if (doll.phase === 'fake_blink') {
    doll.leftEyeOpen = 0;
    doll.rightEyeOpen = 0;
    doll.freezeLocked = false;
    doll.peekingOneEye = false;
    if (doll.ticks >= doll.fakeBlinkTicks) {
      doll.phase = 'reopen';
      doll.ticks = 0;
      doll.leftEyeOpen = 0;
      doll.rightEyeOpen = 1;
      doll.peekingOneEye = true;
      doll.freezeLocked = false;
      events.push({ type: 'doll_reopen' });
    }
    return false;
  }

  return false;
}
