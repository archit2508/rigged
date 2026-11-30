import { FIXED_DT, TILE_SIZE, type HudSlot, type SimEvent } from '../types.ts';

// ============================================================================
// FALLING HUD TRAP (hud_drop / HUD_BLOCK)
// - Fourth-wall UI pills detach from the top DOM HUD bar & smash into the room!
// - Landed HUD pills become solid stackable platforms ("USE THE UI!!")
// - 100% deterministic 60Hz simulation, replay-safe, checkpoint-safe
// ============================================================================

export type HudBlockPhase = 'warning' | 'falling' | 'landed';

export interface HudBlockState {
  id: string;
  slot: HudSlot;
  x: number;
  y: number;
  prevY: number;
  w: number;
  h: number;
  vy: number;
  phase: HudBlockPhase;
  ticks: number;
  warningTicks: number;
  stackable: boolean;
  ceilingBroken: boolean;
  killedPlayer: boolean;
  squashTicks: number;
}

const DEFAULT_WIDTH_TILES: Record<HudSlot, number> = {
  deaths: 3,
  timer: 2.5,
  level: 2.5,
  pause: 1,
};

export function getHudKillCallout(slot: HudSlot): string {
  switch (slot) {
    case 'deaths':
      return 'CRUSHED BY YOUR STATS!!';
    case 'timer':
      return 'OUT OF TIME!!';
    case 'pause':
      return 'PAUSED FOREVER!!';
    case 'level':
      return 'LEVELED!!';
  }
}

export function createHudBlockState(params: {
  id: string;
  slot: HudSlot;
  dropCol: number;
  widthTiles?: number;
  heightPx?: number;
  warningTicks?: number;
  stackable?: boolean;
}): HudBlockState {
  const w = Math.round((params.widthTiles ?? DEFAULT_WIDTH_TILES[params.slot]) * TILE_SIZE);
  const h = Math.round(params.heightPx ?? 44);
  const x = params.dropCol * TILE_SIZE;
  const y = -h - 12;
  return {
    id: params.id,
    slot: params.slot,
    x,
    y,
    prevY: y,
    w,
    h,
    vy: 0,
    phase: 'warning',
    ticks: 0,
    warningTicks: Math.max(4, params.warningTicks ?? 14),
    stackable: params.stackable !== false,
    ceilingBroken: false,
    killedPlayer: false,
    squashTicks: 0,
  };
}

export function snapshotHudBlocks(blocks: readonly HudBlockState[]): void {
  for (const b of blocks) {
    b.prevY = b.y;
  }
}

/**
 * Steps all Falling HUD blocks by 1 deterministic 60Hz tick.
 * Supports landing on BOTH static solid tiles AND other landed HUD blocks (stacking!).
 */
export function stepHudBlocks(params: {
  blocks: HudBlockState[];
  cols: number;
  rows: number;
  isCellSolid: (col: number, row: number) => boolean;
  events: SimEvent[];
}): void {
  const { blocks, cols, rows, isCellSolid, events } = params;
  if (blocks.length === 0) return;

  for (const b of blocks) {
    if (b.squashTicks > 0) b.squashTicks--;

    if (b.phase === 'warning') {
      b.ticks++;
      if (b.ticks >= b.warningTicks) {
        b.phase = 'falling';
        b.ticks = 0;
        b.vy = 280;
        b.ceilingBroken = true;
        events.push({
          type: 'hud_ceiling_smash',
          x: b.x + b.w * 0.5,
          y: TILE_SIZE,
        });
      }
      continue;
    }

    if (b.phase === 'falling') {
      b.ticks++;
      b.vy = Math.min(960, b.vy + 3400 * FIXED_DT);
      const nextY = b.y + b.vy * FIXED_DT;

      // Scan columns spanned by [b.x + 4, b.x + b.w - 4] for lowest stopping surface
      const minCol = Math.max(0, Math.floor((b.x + 4) / TILE_SIZE));
      const maxCol = Math.min(cols - 1, Math.floor((b.x + b.w - 4) / TILE_SIZE));
      let landY = rows * TILE_SIZE;

      // 1. Check static solid tiles from current bottom row down through next bottom row (skip row 0 ceiling!)
      const startRow = Math.max(1, Math.floor((b.y + b.h) / TILE_SIZE));
      const endRow = Math.min(rows - 1, Math.floor((nextY + b.h) / TILE_SIZE));
      for (let r = startRow; r <= endRow; r++) {
        let hitSolid = false;
        for (let c = minCol; c <= maxCol; c++) {
          if (isCellSolid(c, r)) {
            hitSolid = true;
            break;
          }
        }
        if (hitSolid) {
          landY = Math.min(landY, r * TILE_SIZE);
          break;
        }
      }

      // 2. Check stacking onto other landed HUD blocks overlapping horizontally!
      if (b.stackable) {
        for (const other of blocks) {
          if (other === b || other.phase !== 'landed') continue;
          const horizOverlap = b.x + 4 < other.x + other.w - 4 && b.x + b.w - 4 > other.x + 4;
          if (horizOverlap && b.y + b.h <= other.y + 8) {
            landY = Math.min(landY, other.y);
          }
        }
      }

      if (nextY + b.h >= landY) {
        b.y = landY - b.h;
        b.vy = 0;
        b.phase = 'landed';
        b.squashTicks = 10;
        events.push({
          type: 'hud_land',
          slot: b.slot,
          x: b.x + b.w * 0.5,
          y: landY,
        });
      } else {
        b.y = nextY;
      }
    }
  }
}
