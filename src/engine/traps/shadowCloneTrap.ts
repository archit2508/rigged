import {
  FIXED_DT,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type RoomEvent,
  type ShadowCloneDef,
  type ShadowCloneVariant,
  type SimEvent,
  type TileType,
} from '../types.ts';

// ============================================================================
// SHADOW CLONE (SHADOW_CLONE: Delayed Stalker + Real-Time Mirror Twin)
// - 100% deterministic 60Hz simulation, replay-safe, checkpoint-safe
// - Supports 3 reusable Builder-ready variants: 'deja_vu' | 'mirror' | 'both'
// ============================================================================

export const SHADOW_CLONE_VARIANTS: readonly ShadowCloneVariant[] = [
  'deja_vu',
  'mirror',
  'both',
] as const;

export function cycleShadowCloneVariant(
  current: ShadowCloneVariant = 'deja_vu',
): ShadowCloneVariant {
  const idx = SHADOW_CLONE_VARIANTS.indexOf(current);
  return SHADOW_CLONE_VARIANTS[(idx + 1) % SHADOW_CLONE_VARIANTS.length];
}

export interface ShadowCloneVariantBundle {
  shadowClones: ShadowCloneDef[];
  events: RoomEvent[];
}

/**
 * Reusable preset factory for all 3 Shadow Clone variants ('deja_vu' | 'mirror' | 'both')
 * so campaign stages and future Builder rooms can pick any variant cleanly.
 */
export function buildShadowCloneVariant(
  variant: ShadowCloneVariant,
  opts: {
    id: string;
    // Deja Vu (Stalker) options
    delayTicks?: number;
    minEscapeDistPx?: number;
    stalkerLabel?: string;
    // Mirror Twin options
    mirrorSpawnCol?: number;
    mirrorSpawnRow?: number;
    mirrorAxisCol?: number;
    mirrorTriggerMinCol?: number;
    mirrorTriggerMaxCol?: number;
    mirrorLabel?: string;
  },
): ShadowCloneVariantBundle {
  const shadowClones: ShadowCloneDef[] = [];
  const events: RoomEvent[] = [];

  if (variant === 'deja_vu' || variant === 'both') {
    shadowClones.push({
      id: `${opts.id}-stalker`,
      mode: 'stalker',
      delayTicks: opts.delayTicks ?? 52,
      minEscapeDistPx: opts.minEscapeDistPx ?? 72,
      label: opts.stalkerLabel ?? 'DEJA VU!!',
    });
  }

  if (variant === 'mirror' || variant === 'both') {
    const mirrorDef: ShadowCloneDef = {
      id: `${opts.id}-mirror`,
      mode: 'mirror',
      spawnCol: opts.mirrorSpawnCol ?? 12,
      spawnRow: opts.mirrorSpawnRow ?? 6,
      axisCol: opts.mirrorAxisCol ?? 7,
      label: opts.mirrorLabel ?? 'MIRROR MATCH!!',
    };
    if (opts.mirrorTriggerMinCol !== undefined) {
      events.push({
        id: `${opts.id}-mirror-spawn`,
        trigger: {
          type: 'enter_zone',
          minCol: opts.mirrorTriggerMinCol,
          maxCol: opts.mirrorTriggerMaxCol ?? opts.mirrorTriggerMinCol + 2,
        },
        action: {
          type: 'spawn_shadow',
          id: mirrorDef.id,
          mode: 'mirror',
          spawnCol: mirrorDef.spawnCol,
          spawnRow: mirrorDef.spawnRow,
          axisCol: mirrorDef.axisCol,
          label: mirrorDef.label,
        },
      });
    } else {
      shadowClones.push(mirrorDef);
    }
  }

  return { shadowClones, events };
}

export interface PlayerPoseSnapshot {
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 1 | -1;
  gravityDir: 1 | -1;
  scaleX: number;
  scaleY: number;
}

export interface ShadowCloneState {
  id: string;
  mode: 'stalker' | 'mirror';
  active: boolean;
  alive: boolean;
  spawnAnimTicks: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  h: number;
  facing: 1 | -1;
  gravityDir: 1 | -1;
  scaleX: number;
  scaleY: number;
  label?: string;
  // Stalker fields
  delayTicks: number;
  startHistoryIdx: number;
  minEscapeDistPx: number;
  trail: Array<{ x: number; y: number }>;
  // Mirror fields
  vx: number;
  vy: number;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  prevJumpHeld: boolean;
  axisX: number;
}

const MIRROR_MAX_RUN = 262;
const MIRROR_GROUND_ACCEL = 3600;
const MIRROR_GROUND_TURN = 5400;
const MIRROR_GROUND_DECEL = 4200;
const MIRROR_AIR_ACCEL = 2450;
const MIRROR_AIR_TURN = 3400;
const MIRROR_AIR_DECEL = 1400;
const MIRROR_RISE_GRAV = 1950;
const MIRROR_FALL_GRAV = MIRROR_RISE_GRAV * 1.55;
const MIRROR_RELEASE_GRAV = MIRROR_RISE_GRAV * 2.55;
const MIRROR_MAX_FALL = 780;
const MIRROR_JUMP_SPEED = 672;
const MIRROR_COYOTE = 0.09;
const MIRROR_JUMP_BUF = 0.1;

export function createShadowCloneState(
  def: ShadowCloneDef,
  startHistoryIdx = 0,
): ShadowCloneState {
  const spawnX = (def.spawnCol ?? 1) * TILE_SIZE + (TILE_SIZE - 24) * 0.5;
  const spawnY = ((def.spawnRow ?? 6) + 1) * TILE_SIZE - 28;
  const isMirror = def.mode === 'mirror';
  return {
    id: def.id,
    mode: def.mode,
    active: isMirror,
    alive: true,
    spawnAnimTicks: isMirror ? 16 : 0,
    x: spawnX,
    y: spawnY,
    prevX: spawnX,
    prevY: spawnY,
    w: 24,
    h: 28,
    facing: isMirror ? -1 : 1,
    gravityDir: 1,
    scaleX: 1,
    scaleY: 1,
    label: def.label,
    delayTicks: def.delayTicks ?? 55,
    startHistoryIdx,
    minEscapeDistPx: def.minEscapeDistPx ?? 72,
    trail: [],
    vx: 0,
    vy: 0,
    onGround: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    prevJumpHeld: false,
    axisX: (def.axisCol ?? (def.spawnCol ?? 10)) * TILE_SIZE + TILE_SIZE * 0.5,
  };
}

export function createShadowCloneStates(defs?: readonly ShadowCloneDef[]): ShadowCloneState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => createShadowCloneState(d, 0));
}

export function snapshotShadowClones(clones: readonly ShadowCloneState[]): void {
  for (const c of clones) {
    c.prevX = c.x;
    c.prevY = c.y;
  }
}

function isMirrorSolidTile(t: TileType): boolean {
  return (
    t === Tile.SOLID ||
    t === Tile.DELAYED_SPIKE ||
    t === Tile.CEILING_SLAM ||
    t === Tile.SIDE_SPIKE ||
    t === Tile.GHOST_FLOOR
  );
}

/**
 * Steps all Shadow Clones (Delayed Stalker & Real-Time Mirror Twin) deterministically at 60Hz.
 */
export function stepShadowClones(params: {
  clones: ShadowCloneState[];
  playerHistory: readonly PlayerPoseSnapshot[];
  playerPose: PlayerPoseSnapshot;
  inputMask: number;
  tiles: readonly TileType[];
  cols: number;
  rows: number;
  worldWidth: number;
  worldHeight: number;
  events: SimEvent[];
}): void {
  const {
    clones,
    playerHistory,
    playerPose,
    inputMask,
    tiles,
    cols,
    rows,
    worldWidth,
    worldHeight,
    events,
  } = params;

  for (const c of clones) {
    if (!c.alive) continue;
    if (c.spawnAnimTicks > 0) c.spawnAnimTicks--;

    if (c.mode === 'stalker') {
      const historyIdx = playerHistory.length - 1 - c.delayTicks;
      if (historyIdx < c.startHistoryIdx || historyIdx < 0) continue;
      const pose = playerHistory[historyIdx];

      if (!c.active) {
        // Anti-spawn-kill guard: player must have moved at least minEscapeDistPx away from spawn pose!
        const dist = Math.hypot(playerPose.x - pose.x, playerPose.y - pose.y);
        if (dist < c.minEscapeDistPx) continue;

        c.active = true;
        c.spawnAnimTicks = 16;
        c.x = pose.x;
        c.y = pose.y;
        c.prevX = pose.x;
        c.prevY = pose.y;
        c.w = pose.w;
        c.h = pose.h;
        c.facing = pose.facing;
        c.gravityDir = pose.gravityDir;
        c.scaleX = pose.scaleX;
        c.scaleY = pose.scaleY;
        events.push({
          type: 'shadow_spawn',
          mode: 'stalker',
          x: pose.x + pose.w * 0.5,
          y: pose.y + pose.h * 0.5,
          label: c.label ?? 'DEJA VU!!',
        });
        continue;
      }

      c.x = pose.x;
      c.y = pose.y;
      c.w = pose.w;
      c.h = pose.h;
      c.facing = pose.facing;
      c.gravityDir = pose.gravityDir;
      c.scaleX = pose.scaleX;
      c.scaleY = pose.scaleY;

      c.trail.push({ x: c.x + c.w * 0.5, y: c.y + c.h * 0.5 });
      if (c.trail.length > 26) {
        c.trail.shift();
      }
    } else if (c.active) {
      // Real-Time Mirror Twin: invert horizontal bits of inputMask, keep jump bit!
      const mirrorMask =
        ((inputMask & INPUT_LEFT) !== 0 ? INPUT_RIGHT : 0) |
        ((inputMask & INPUT_RIGHT) !== 0 ? INPUT_LEFT : 0) |
        (inputMask & INPUT_JUMP);

      const left = (mirrorMask & INPUT_LEFT) !== 0;
      const right = (mirrorMask & INPUT_RIGHT) !== 0;
      const jumpHeld = (mirrorMask & INPUT_JUMP) !== 0;
      const moveDir = (right ? 1 : 0) - (left ? 1 : 0);

      if (c.onGround) {
        c.coyoteTimer = MIRROR_COYOTE;
      } else if (c.coyoteTimer > 0) {
        c.coyoteTimer = Math.max(0, c.coyoteTimer - FIXED_DT);
      }
      if (jumpHeld && !c.prevJumpHeld) {
        c.jumpBufferTimer = MIRROR_JUMP_BUF;
      } else if (c.jumpBufferTimer > 0) {
        c.jumpBufferTimer = Math.max(0, c.jumpBufferTimer - FIXED_DT);
      }

      if (moveDir !== 0) {
        c.facing = moveDir as 1 | -1;
        const rev = c.vx !== 0 && Math.sign(c.vx) !== moveDir;
        const accel = c.onGround
          ? rev
            ? MIRROR_GROUND_TURN
            : MIRROR_GROUND_ACCEL
          : rev
            ? MIRROR_AIR_TURN
            : MIRROR_AIR_ACCEL;
        c.vx += moveDir * accel * FIXED_DT;
        if (Math.abs(c.vx) > MIRROR_MAX_RUN) {
          c.vx = Math.sign(c.vx) * MIRROR_MAX_RUN;
        }
      } else {
        const decel = (c.onGround ? MIRROR_GROUND_DECEL : MIRROR_AIR_DECEL) * FIXED_DT;
        if (Math.abs(c.vx) <= decel) c.vx = 0;
        else c.vx -= Math.sign(c.vx) * decel;
      }

      if (c.jumpBufferTimer > 0 && c.coyoteTimer > 0) {
        c.vy = -MIRROR_JUMP_SPEED * c.gravityDir;
        c.onGround = false;
        c.coyoteTimer = 0;
        c.jumpBufferTimer = 0;
        c.scaleX = 0.75;
        c.scaleY = 1.3;
      }

      const movingAgainst = c.vy * c.gravityDir < 0;
      const grav = movingAgainst
        ? !jumpHeld
          ? MIRROR_RELEASE_GRAV
          : MIRROR_RISE_GRAV
        : MIRROR_FALL_GRAV;
      c.vy += grav * c.gravityDir * FIXED_DT;
      if (c.gravityDir === 1 && c.vy > MIRROR_MAX_FALL) c.vy = MIRROR_MAX_FALL;
      if (c.gravityDir === -1 && c.vy < -MIRROR_MAX_FALL) c.vy = -MIRROR_MAX_FALL;

      // Horizontal move & static solid collision
      c.x += c.vx * FIXED_DT;
      if (c.x < 0) {
        c.x = 0;
        c.vx = 0;
      } else if (c.x + c.w > worldWidth) {
        c.x = worldWidth - c.w;
        c.vx = 0;
      }
      const minRowX = Math.max(0, Math.floor((c.y + 1) / TILE_SIZE));
      const maxRowX = Math.min(rows - 1, Math.floor((c.y + c.h - 1) / TILE_SIZE));
      if (c.vx > 0) {
        const colR = Math.floor((c.x + c.w) / TILE_SIZE);
        if (colR >= 0 && colR < cols) {
          for (let r = minRowX; r <= maxRowX; r++) {
            if (isMirrorSolidTile(tiles[r * cols + colR])) {
              c.x = colR * TILE_SIZE - c.w;
              c.vx = 0;
              break;
            }
          }
        }
      } else if (c.vx < 0) {
        const colL = Math.floor(c.x / TILE_SIZE);
        if (colL >= 0 && colL < cols) {
          for (let r = minRowX; r <= maxRowX; r++) {
            if (isMirrorSolidTile(tiles[r * cols + colL])) {
              c.x = (colL + 1) * TILE_SIZE;
              c.vx = 0;
              break;
            }
          }
        }
      }

      // Vertical move & static solid collision
      c.y += c.vy * FIXED_DT;
      c.onGround = false;
      const minColY = Math.max(0, Math.floor((c.x + 1) / TILE_SIZE));
      const maxColY = Math.min(cols - 1, Math.floor((c.x + c.w - 1) / TILE_SIZE));
      if (c.vy > 0) {
        const rowB = Math.floor((c.y + c.h) / TILE_SIZE);
        if (rowB >= 0 && rowB < rows) {
          for (let col = minColY; col <= maxColY; col++) {
            if (isMirrorSolidTile(tiles[rowB * cols + col])) {
              c.y = rowB * TILE_SIZE - c.h;
              c.vy = 0;
              if (c.gravityDir === 1) c.onGround = true;
              break;
            }
          }
        }
      } else if (c.vy < 0) {
        const rowT = Math.floor(c.y / TILE_SIZE);
        if (rowT >= 0 && rowT < rows) {
          for (let col = minColY; col <= maxColY; col++) {
            if (isMirrorSolidTile(tiles[rowT * cols + col])) {
              c.y = (rowT + 1) * TILE_SIZE;
              c.vy = 0;
              if (c.gravityDir === -1) c.onGround = true;
              break;
            }
          }
        }
      }

      c.scaleX += (1 - c.scaleX) * 0.25;
      c.scaleY += (1 - c.scaleY) * 0.25;
      c.prevJumpHeld = jumpHeld;

      // Mirror hazard check: touching static SPIKE or falling into a pit baits & kills the twin!
      let baited = c.y > worldHeight + 16;
      if (!baited) {
        const sMinCol = Math.max(0, Math.floor(c.x / TILE_SIZE));
        const sMaxCol = Math.min(cols - 1, Math.floor((c.x + c.w) / TILE_SIZE));
        const sMinRow = Math.max(0, Math.floor(c.y / TILE_SIZE));
        const sMaxRow = Math.min(rows - 1, Math.floor((c.y + c.h) / TILE_SIZE));
        for (let r = sMinRow; r <= sMaxRow && !baited; r++) {
          for (let col = sMinCol; col <= sMaxCol; col++) {
            if (tiles[r * cols + col] === Tile.SPIKE) {
              const sx = col * TILE_SIZE + 8;
              const sy = r * TILE_SIZE + TILE_SIZE - 20;
              if (c.x < sx + (TILE_SIZE - 16) && c.x + c.w > sx && c.y < sy + 20 && c.y + c.h > sy) {
                baited = true;
                break;
              }
            }
          }
        }
      }

      if (baited) {
        c.alive = false;
        events.push({
          type: 'shadow_baited',
          x: Math.max(16, Math.min(worldWidth - 16, c.x + c.w * 0.5)),
          y: Math.max(16, Math.min(worldHeight - 16, c.y + c.h * 0.5)),
        });
      }
    }
  }
}
