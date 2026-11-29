import {
  FIXED_DT,
  TILE_SIZE,
  Tile,
  type CurlingBlockDef,
  type IceTileDef,
  type SimEvent,
  type TileType,
} from '../types.ts';

// ============================================================================
// FRICTIONLESS ICE SLIDE (ICE_SLIDE) + FLASH-FREEZE WAVE + CURLING ICE BLOCK
// - 100% deterministic 60Hz simulation, replay-safe, checkpoint-safe
// ============================================================================

export const ICE_GROUND_ACCEL = 720;
export const ICE_GROUND_TURN_ACCEL = 260;
export const ICE_GROUND_DECEL = 55;
export const ICE_AIR_DECEL = 180; // Preserves realistic horizontal momentum when jumping off ice
export const ICE_MAX_RUN_SPEED = 340; // 1.30x normal 262

export interface IceTileState {
  col: number;
  row: number;
  disguised: boolean;
  revealed: boolean;
  freezeAnimTicks: number;
}

export interface CurlingBlockState {
  id: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  h: number;
  vx: number;
  dir: -1 | 1;
  speed: number;
  active: boolean;
  lethal: boolean;
  smugFace: boolean;
}

export function createIceTileStates(defs?: readonly IceTileDef[]): IceTileState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    col: d.col,
    row: d.row,
    disguised: Boolean(d.disguised),
    revealed: !d.disguised,
    freezeAnimTicks: 0,
  }));
}

export function createCurlingBlockState(def: CurlingBlockDef): CurlingBlockState {
  const x = def.col * TILE_SIZE;
  const y = def.row * TILE_SIZE;
  const speed = def.speed ?? 290;
  return {
    id: def.id,
    x,
    y,
    prevX: x,
    prevY: y,
    w: TILE_SIZE,
    h: TILE_SIZE,
    vx: def.dir * speed,
    dir: def.dir,
    speed,
    active: true,
    lethal: def.lethal !== false,
    smugFace: def.smugFace !== false,
  };
}

export function createCurlingBlockStates(defs?: readonly CurlingBlockDef[]): CurlingBlockState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => createCurlingBlockState(d));
}

export function snapshotCurlingBlocks(blocks: readonly CurlingBlockState[]): void {
  for (const b of blocks) {
    b.prevX = b.x;
    b.prevY = b.y;
  }
}

/**
 * Checks whether the player is currently standing on an Ice tile, and if it is
 * disguised Black Ice, reveals it + connected ice neighbors within 3 tiles!
 */
export function evaluatePlayerOnIce(params: {
  iceTiles: IceTileState[];
  px: number;
  py: number;
  pw: number;
  ph: number;
  gravityDir: 1 | -1;
  onGround: boolean;
  events: SimEvent[];
}): boolean {
  const { iceTiles, px, py, pw, ph, gravityDir, onGround, events } = params;

  for (const it of iceTiles) {
    if (it.freezeAnimTicks > 0) it.freezeAnimTicks--;
  }

  if (!onGround || iceTiles.length === 0) return false;

  const probeY = gravityDir === 1 ? py + ph + 2 : py - 2;
  const footRow = Math.floor(probeY / TILE_SIZE);
  const minCol = Math.floor((px + 3) / TILE_SIZE);
  const maxCol = Math.floor((px + pw - 3) / TILE_SIZE);

  let standingOnIce: IceTileState | null = null;
  for (const it of iceTiles) {
    if (it.row === footRow && it.col >= minCol && it.col <= maxCol) {
      standingOnIce = it;
      break;
    }
  }
  if (!standingOnIce) return false;

  // Reveal disguised Black Ice + adjacent connected ice neighbors within 3 tiles!
  if (standingOnIce.disguised && !standingOnIce.revealed) {
    const originCol = standingOnIce.col;
    const originRow = standingOnIce.row;
    for (const it of iceTiles) {
      if (it.row === originRow && Math.abs(it.col - originCol) <= 3 && !it.revealed) {
        it.revealed = true;
        it.freezeAnimTicks = 16;
      }
    }
    events.push({
      type: 'ice_reveal',
      x: originCol * TILE_SIZE + TILE_SIZE * 0.5,
      y: originRow * TILE_SIZE,
    });
  }

  return true;
}

/**
 * Applies a Director `flash_freeze` wave: converts every listed cell into a revealed IceTileState.
 */
export function applyFlashFreeze(params: {
  iceTiles: IceTileState[];
  cells: readonly { col: number; row: number }[];
  originCol: number;
  originRow: number;
  label?: string;
  events: SimEvent[];
}): void {
  const { iceTiles, cells, originCol, originRow, label, events } = params;
  for (const cell of cells) {
    const existing = iceTiles.find((it) => it.col === cell.col && it.row === cell.row);
    if (existing) {
      existing.revealed = true;
      existing.disguised = false;
      existing.freezeAnimTicks = 18;
    } else {
      iceTiles.push({
        col: cell.col,
        row: cell.row,
        disguised: false,
        revealed: true,
        freezeAnimTicks: 18,
      });
    }
  }
  events.push({
    type: 'flash_freeze',
    x: originCol * TILE_SIZE + TILE_SIZE * 0.5,
    y: originRow * TILE_SIZE + TILE_SIZE * 0.5,
    label: label ?? 'FLASH FREEZE!!',
  });
}

function isBlockSolidWall(t: TileType): boolean {
  return (
    t === Tile.SOLID ||
    t === Tile.DELAYED_SPIKE ||
    t === Tile.CEILING_SLAM ||
    t === Tile.SIDE_SPIKE
  );
}

/**
 * Slides all active Curling Ice Blocks at constant `dir * speed`, shattering on solid walls.
 */
export function stepCurlingBlocks(params: {
  blocks: CurlingBlockState[];
  tiles: readonly TileType[];
  cols: number;
  rows: number;
  worldWidth: number;
  events: SimEvent[];
}): void {
  const { blocks, tiles, cols, rows, worldWidth, events } = params;
  for (const b of blocks) {
    if (!b.active) continue;
    b.vx = b.dir * b.speed;
    b.x += b.vx * FIXED_DT;

    // Check wall collision at leading edge
    const leadX = b.dir === 1 ? b.x + b.w : b.x;
    const leadCol = Math.floor(leadX / TILE_SIZE);
    const midRow = Math.floor((b.y + b.h * 0.5) / TILE_SIZE);
    const outOfBounds = b.x < 0 || b.x + b.w > worldWidth;
    const hitWall =
      outOfBounds ||
      (leadCol >= 0 &&
        leadCol < cols &&
        midRow >= 0 &&
        midRow < rows &&
        isBlockSolidWall(tiles[midRow * cols + leadCol]));

    if (hitWall) {
      b.active = false;
      b.vx = 0;
      events.push({
        type: 'curling_shatter',
        x: Math.max(24, Math.min(worldWidth - 24, b.x + b.w * 0.5)),
        y: b.y + b.h * 0.5,
      });
    }
  }
}
