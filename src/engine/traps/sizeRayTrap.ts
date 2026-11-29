import {
  FIXED_DT,
  TILE_SIZE,
  Tile,
  type CrackedFloorDef,
  type PlayerSizeMode,
  type SimEvent,
  type SizeRayDef,
  type TileType,
  type WindFanDef,
} from '../types.ts';

// ============================================================================
// GIANT / TINY RAY (SIZE_RAY) + WALL WIND FAN (WIND_FAN) + HEAVY-BREAKABLE FLOOR (CRACKED_FLOOR)
// - 100% deterministic 60Hz simulation helpers
// - Dynamic player sizing with safe bottom/top-center anchoring & squish detection
// ============================================================================

export interface PlayerSizeSpec {
  w: number;
  h: number;
  speedMult: number;
  jumpMult: number;
  windMult: number;
  visualScale: number;
}

export const PLAYER_SIZE_TABLE: Record<PlayerSizeMode, PlayerSizeSpec> = {
  tiny: { w: 12, h: 14, speedMult: 1.12, jumpMult: 0.78, windMult: 1.0, visualScale: 0.5 },
  normal: { w: 24, h: 28, speedMult: 1.0, jumpMult: 1.0, windMult: 0.18, visualScale: 1.0 },
  giant: { w: 48, h: 56, speedMult: 0.88, jumpMult: 0.88, windMult: 0.0, visualScale: 2.0 },
  mega: { w: 64, h: 74, speedMult: 0.72, jumpMult: 0.72, windMult: 0.0, visualScale: 2.66 },
};

export interface SizeRayState {
  id: string;
  col: number;
  topRow: number;
  bottomRow: number;
  mode: 'grow' | 'shrink' | 'normal' | 'lying_shrink';
  exactTarget?: PlayerSizeMode;
  stealth: boolean;
  triggered: boolean;
  cooldownTicks: number;
}

export interface WindFanState {
  id: string;
  col: number;
  row: number;
  dir: -1 | 1;
  rangeCols: number;
  heightRows: number;
  strengthPx: number;
  pulseOnTicks?: number;
  pulseOffTicks?: number;
  active: boolean;
  lastGustEventTick: number;
}

export interface CrackedFloorState {
  col: number;
  row: number;
  disguised: boolean;
  broken: boolean;
}

export interface SizePlayerView {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  gravityDir: 1 | -1;
  onGround: boolean;
  sizeMode: PlayerSizeMode;
  sizeAnimScale: number;
  doorRejectCooldown: number;
  panic: boolean;
  panicTicks: number;
}

export function createSizeRayStates(defs?: readonly SizeRayDef[]): SizeRayState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    id: d.id,
    col: d.col,
    topRow: d.topRow,
    bottomRow: d.bottomRow,
    mode: d.mode,
    exactTarget: d.exactTarget,
    stealth: Boolean(d.stealth),
    triggered: false,
    cooldownTicks: 0,
  }));
}

export function createWindFanStates(defs?: readonly WindFanDef[]): WindFanState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    id: d.id,
    col: d.col,
    row: d.row,
    dir: d.dir,
    rangeCols: d.rangeCols ?? 8,
    heightRows: d.heightRows ?? 1,
    strengthPx: d.strengthPx ?? 440,
    pulseOnTicks: d.pulseOnTicks,
    pulseOffTicks: d.pulseOffTicks,
    active: true,
    lastGustEventTick: -100,
  }));
}

export function createCrackedFloorStates(defs?: readonly CrackedFloorDef[]): CrackedFloorState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    col: d.col,
    row: d.row,
    disguised: Boolean(d.disguised),
    broken: false,
  }));
}

export function isWindFanActive(fan: WindFanState, tick: number): boolean {
  if (!fan.pulseOnTicks || !fan.pulseOffTicks) return true;
  const period = fan.pulseOnTicks + fan.pulseOffTicks;
  if (period <= 0) return true;
  return tick % period < fan.pulseOnTicks;
}

function resolveNextSizeForRay(ray: SizeRayState, current: PlayerSizeMode): PlayerSizeMode {
  if (ray.mode === 'lying_shrink') return 'mega';
  if (ray.exactTarget) return ray.exactTarget;
  if (ray.mode === 'normal') return 'normal';
  if (ray.mode === 'grow') {
    if (current === 'tiny') return 'normal';
    if (current === 'normal') return 'giant';
    return 'mega';
  }
  // 'shrink' steps down: mega -> giant -> normal -> tiny
  if (current === 'mega') return 'giant';
  if (current === 'giant') return 'normal';
  return 'tiny';
}

export function stepSizeRays(params: {
  rays: SizeRayState[];
  p: SizePlayerView;
  applySize: (target: PlayerSizeMode, isSike: boolean, x: number, y: number) => void;
}): void {
  const { rays, p, applySize } = params;
  for (const ray of rays) {
    if (ray.cooldownTicks > 0) ray.cooldownTicks--;
    if (ray.cooldownTicks > 0) continue;

    const bx = ray.col * TILE_SIZE + 14;
    const by = ray.topRow * TILE_SIZE;
    const bw = 20;
    const bh = (ray.bottomRow - ray.topRow + 1) * TILE_SIZE;

    const overlap = p.x < bx + bw && p.x + p.w > bx && p.y < by + bh && p.y + p.h > by;
    if (!overlap) continue;

    const isSike = ray.mode === 'lying_shrink';
    ray.triggered = true;
    ray.cooldownTicks = 28;
    const target = resolveNextSizeForRay(ray, p.sizeMode);
    applySize(target, isSike, bx + bw * 0.5, p.y + p.h * 0.5);
  }
}

export function stepWindFans(params: {
  fans: WindFanState[];
  p: SizePlayerView;
  tick: number;
  events: SimEvent[];
}): void {
  const { fans, p, tick, events } = params;
  const windMult = PLAYER_SIZE_TABLE[p.sizeMode].windMult;

  for (const fan of fans) {
    fan.active = isWindFanActive(fan, tick);
    if (!fan.active || windMult <= 0) continue;

    const corrX =
      fan.dir === -1
        ? (fan.col - fan.rangeCols) * TILE_SIZE
        : (fan.col + 1) * TILE_SIZE;
    const corrW = fan.rangeCols * TILE_SIZE;
    const corrY = fan.row * TILE_SIZE;
    const corrH = fan.heightRows * TILE_SIZE;

    const overlap =
      p.x < corrX + corrW &&
      p.x + p.w > corrX &&
      p.y < corrY + corrH &&
      p.y + p.h > corrY;
    if (!overlap) continue;

    // Apply horizontal wind acceleration scaled by player size windMult
    p.vx += fan.dir * fan.strengthPx * windMult * FIXED_DT;

    // For tiny players, overcome ground friction so the gust visibly blasts them backward!
    if (p.sizeMode === 'tiny') {
      const gustTargetSpeed = fan.strengthPx * 0.44;
      if (p.vx * fan.dir < gustTargetSpeed) {
        p.vx += fan.dir * Math.min(gustTargetSpeed - p.vx * fan.dir, fan.strengthPx * 0.35);
      }
      if (tick - fan.lastGustEventTick >= 42) {
        fan.lastGustEventTick = tick;
        p.panic = true;
        p.panicTicks = Math.max(p.panicTicks, 16);
        events.push({
          type: 'wind_gust',
          x: p.x + p.w * 0.5,
          y: p.y + p.h * 0.5,
          dir: fan.dir,
          tinyBlown: true,
        });
      }
    }
  }
}

export function stepCrackedFloors(params: {
  floors: CrackedFloorState[];
  tiles: TileType[];
  cols: number;
  p: SizePlayerView;
  events: SimEvent[];
  onTileMutated: () => void;
}): void {
  const { floors, tiles, cols, p, events, onTileMutated } = params;
  if (floors.length === 0) return;
  const isHeavy = p.sizeMode === 'giant' || p.sizeMode === 'mega';
  if (!isHeavy) return;

  const feetY = p.gravityDir === 1 ? p.y + p.h : p.y;
  let mutated = false;

  for (const cf of floors) {
    if (cf.broken) continue;
    const tx = cf.col * TILE_SIZE;
    const ty = cf.row * TILE_SIZE;
    const horizOverlap = p.x + p.w > tx + 3 && p.x < tx + TILE_SIZE - 3;
    if (!horizOverlap) continue;

    const touchingSurface =
      p.gravityDir === 1
        ? feetY >= ty - 2 && feetY <= ty + 14 && p.vy >= -40
        : feetY <= ty + TILE_SIZE + 2 && feetY >= ty + TILE_SIZE - 14 && p.vy <= 40;

    if (!touchingSurface) continue;

    cf.broken = true;
    const idx = cf.row * cols + cf.col;
    if (idx >= 0 && idx < tiles.length) {
      tiles[idx] = Tile.EMPTY;
    }
    mutated = true;
    p.onGround = false;
    events.push({
      type: 'cracked_floor_break',
      col: cf.col,
      row: cf.row,
      x: tx + TILE_SIZE * 0.5,
      y: ty + TILE_SIZE * 0.5,
    });
  }

  if (mutated) {
    onTileMutated();
  }
}
