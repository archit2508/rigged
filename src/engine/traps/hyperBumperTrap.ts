import {
  TILE_SIZE,
  type BumperThrowDir,
  type HyperBumperDef,
  type SimEvent,
} from '../types.ts';

// ============================================================================
// PINBALL CORNER BUMPER (HYPER_BUMPER)
// - 100% deterministic 60Hz arcade ricochet physics
// - Builder-ready 8-way `throwDir` (with clockwise rotation helper + preview vector)
// - Also supports exact `aimTarget` bank-shots, custom `aimAngleDeg`, and radial bounce
// ============================================================================

export const BUMPER_THROW_DIRS: readonly BumperThrowDir[] = [
  'up',
  'up-right',
  'right',
  'down-right',
  'down',
  'down-left',
  'left',
  'up-left',
] as const;

const INV_SQRT2 = Math.SQRT1_2;

export function getBumperThrowVector(dir: BumperThrowDir): { ux: number; uy: number } {
  switch (dir) {
    case 'up':
      return { ux: 0, uy: -1 };
    case 'up-right':
      return { ux: INV_SQRT2, uy: -INV_SQRT2 };
    case 'right':
      return { ux: 1, uy: 0 };
    case 'down-right':
      return { ux: INV_SQRT2, uy: INV_SQRT2 };
    case 'down':
      return { ux: 0, uy: 1 };
    case 'down-left':
      return { ux: -INV_SQRT2, uy: INV_SQRT2 };
    case 'left':
      return { ux: -1, uy: 0 };
    case 'up-left':
      return { ux: -INV_SQRT2, uy: -INV_SQRT2 };
  }
}

/** Rotates a bumper's launch direction clockwise (for 1-tap Builder rotation). */
export function cycleBumperThrowDir(current: BumperThrowDir = 'up-left'): BumperThrowDir {
  const idx = BUMPER_THROW_DIRS.indexOf(current);
  return BUMPER_THROW_DIRS[(idx + 1) % BUMPER_THROW_DIRS.length];
}

export interface HyperBumperState {
  id: string;
  col: number;
  row: number;
  x: number; // World center X
  y: number; // World center Y
  throwDir?: BumperThrowDir;
  radiusPx: number;
  launchSpeed: number;
  disguised: boolean;
  revealed: boolean;
  glanceTicks: number; // Quick-glance visibility timer on hit (~0.36s), then hides again!
  smugFace: boolean;
  aimTarget?: { col: number; row: number };
  aimAngleDeg?: number;
  cooldownTicks: number;
  pulseTicks: number;
  hitCount: number;
}

export interface PinballTrailDot {
  x: number;
  y: number;
  life: number;
}

export interface PinballPlayerView {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  controlLockTicks: number;
  springLaunchTicks: number;
  panic: boolean;
  panicTicks: number;
  pinballCombo: number;
  pinballFloatTicks: number;
  pinballTrail: PinballTrailDot[];
}

const ARCADE_POINTS = [100, 250, 500, 1000] as const;

export function createHyperBumperStates(defs?: readonly HyperBumperDef[]): HyperBumperState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    id: d.id,
    col: d.col,
    row: d.row,
    x: d.col * TILE_SIZE + TILE_SIZE * 0.5,
    y: d.row * TILE_SIZE + TILE_SIZE * 0.5,
    throwDir: d.throwDir,
    radiusPx: d.radiusPx ?? 24,
    launchSpeed: d.launchSpeed ?? 740,
    disguised: d.disguised !== false, // Hidden by default — flashes at a glance on hit, then hides again!
    revealed: d.disguised === false,
    glanceTicks: 0,
    smugFace: Boolean(d.smugFace),
    aimTarget: d.aimTarget ? { col: d.aimTarget.col, row: d.aimTarget.row } : undefined,
    aimAngleDeg: d.aimAngleDeg,
    cooldownTicks: 0,
    pulseTicks: 0,
    hitCount: 0,
  }));
}

/**
 * Steps all Hyper Bumpers, player pinball float/combo/trail state, and 60Hz deterministic
 * circle-vs-AABB + disguised-brick doorstep collision & launch physics.
 */
export function stepHyperBumpers(params: {
  bumpers: HyperBumperState[];
  p: PinballPlayerView;
  events: SimEvent[];
}): void {
  const { bumpers, p, events } = params;

  // Decay visual trail dots & emit new dots while in pinball float
  for (let i = p.pinballTrail.length - 1; i >= 0; i--) {
    p.pinballTrail[i].life--;
    if (p.pinballTrail[i].life <= 0) {
      p.pinballTrail.splice(i, 1);
    }
  }
  if (p.pinballFloatTicks > 0) {
    p.pinballTrail.push({
      x: p.x + p.w * 0.5,
      y: p.y + p.h * 0.5,
      life: 14,
    });
    p.pinballFloatTicks--;
  }
  if (p.onGround && p.pinballFloatTicks === 0 && p.pinballCombo > 0) {
    p.pinballCombo = 0;
  }

  if (bumpers.length === 0) return;

  const pcx = p.x + p.w * 0.5;
  const pcy = p.y + p.h * 0.5;

  for (const b of bumpers) {
    if (b.cooldownTicks > 0) b.cooldownTicks--;
    if (b.pulseTicks > 0) b.pulseTicks--;
    if (b.glanceTicks > 0) {
      b.glanceTicks--;
      if (b.glanceTicks === 0 && b.disguised) {
        b.revealed = false;
      }
    }
    if (b.cooldownTicks > 0) continue;

    // Circle-vs-AABB overlap between bumper circle (bx, by, radiusPx + 2) and player hitbox
    const closestX = Math.max(p.x, Math.min(b.x, p.x + p.w));
    const closestY = Math.max(p.y, Math.min(b.y, p.y + p.h));
    const dx = closestX - b.x;
    const dy = closestY - b.y;
    const hitR = b.radiusPx + 2;
    const hit = dx * dx + dy * dy <= hitR * hitR;

    if (!hit) continue;

    const disguisedReveal = b.disguised && !b.revealed;
    b.revealed = true;
    b.glanceTicks = 22; // Quick 0.36s glance on hit, then hides back into stealth!

    p.pinballCombo++;
    const speed = Math.min(880, b.launchSpeed + (p.pinballCombo - 1) * 60);

    let ux = 0;
    let uy = -1;
    let isRadial = false;

    if (b.aimTarget) {
      const tx = b.aimTarget.col * TILE_SIZE + TILE_SIZE * 0.5;
      const ty = b.aimTarget.row * TILE_SIZE + TILE_SIZE * 0.5 - 18; // Slight upward gravity lead
      const adx = tx - pcx;
      const ady = ty - pcy;
      const adist = Math.hypot(adx, ady);
      if (adist > 1) {
        ux = adx / adist;
        uy = ady / adist;
      }
    } else if (b.throwDir) {
      const vec = getBumperThrowVector(b.throwDir);
      ux = vec.ux;
      uy = vec.uy;
    } else if (b.aimAngleDeg !== undefined) {
      const rad = (b.aimAngleDeg * Math.PI) / 180;
      ux = Math.cos(rad);
      uy = Math.sin(rad);
    } else {
      isRadial = true;
      const rdx = pcx - b.x;
      const rdy = pcy - b.y;
      const rdist = Math.hypot(rdx, rdy);
      if (rdist >= 1) {
        ux = rdx / rdist;
        uy = rdy / rdist;
      } else {
        ux = -p.facing * 0.7;
        uy = -0.71;
      }
    }

    p.vx = ux * speed;
    p.vy = uy * speed;

    if (isRadial) {
      const pushDist = b.radiusPx + 16;
      p.x = b.x + ux * pushDist - p.w * 0.5;
      p.y = b.y + uy * pushDist - p.h * 0.5;
    } else if (disguisedReveal && uy < 0) {
      // Lift cleanly off the doorstep brick so vertical collision never eats the launch!
      p.y = Math.min(p.y, b.row * TILE_SIZE - p.h - 2);
    }

    p.onGround = false;
    p.coyoteTimer = 0;
    p.controlLockTicks = b.aimTarget ? 18 : 12;
    p.springLaunchTicks = 22;
    p.pinballFloatTicks = 12;
    p.panic = true;
    p.panicTicks = Math.max(p.panicTicks, 20);

    b.cooldownTicks = 14;
    b.pulseTicks = 18;
    b.hitCount++;

    const points = ARCADE_POINTS[Math.min(3, p.pinballCombo - 1)];
    events.push({
      type: 'pinball_bump',
      x: b.x,
      y: b.y,
      combo: p.pinballCombo,
      points,
      disguisedReveal,
    });
    break; // Process at most one bumper hit per tick for clean deterministic chaining
  }
}
