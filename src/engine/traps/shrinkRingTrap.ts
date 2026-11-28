import {
  TILE_SIZE,
  Tile,
  type CloakTileDef,
  type RoomEvent,
  type SimEvent,
  type TileType,
} from '../types.ts';

// ============================================================================
// 1. TRAP CODE — Shrinking / Rebounding Spike Ring
// ============================================================================

export interface ShrinkRingState {
  id: string;
  cx: number;
  cy: number;
  startRadius: number;
  radius: number;
  prevRadius: number;
  durationTicks: number;
  spikeDepth: number;
  killDelayTicks: number;
  rebound: boolean;
  ticks: number;
  phase: 'shrinking' | 'rebound_pause' | 'expanding' | 'done';
  phaseTicks: number;
  phasedPlayer: boolean;
  lastHeartbeatTick: number;
}

export function createShrinkRingState(params: {
  id: string;
  centerCol: number;
  centerRow: number;
  startRadiusPx: number;
  durationTicks: number;
  spikeDepthPx?: number;
  killDelayTicks?: number;
  rebound?: boolean;
}): ShrinkRingState {
  const cx = params.centerCol * TILE_SIZE + TILE_SIZE * 0.5;
  const cy = params.centerRow * TILE_SIZE + TILE_SIZE * 0.5;
  const startRadius = Math.max(48, params.startRadiusPx);
  return {
    id: params.id,
    cx,
    cy,
    startRadius,
    radius: startRadius,
    prevRadius: startRadius,
    durationTicks: Math.max(12, params.durationTicks),
    spikeDepth: params.spikeDepthPx ?? 18,
    killDelayTicks: params.killDelayTicks ?? 12,
    rebound: Boolean(params.rebound),
    ticks: 0,
    phase: 'shrinking',
    phaseTicks: 0,
    phasedPlayer: false,
    lastHeartbeatTick: 0,
  };
}

export function snapshotShrinkRings(rings: readonly ShrinkRingState[]): void {
  for (const sr of rings) {
    sr.prevRadius = sr.radius;
  }
}

export function stepShrinkRings(rings: ShrinkRingState[], events: SimEvent[]): void {
  for (const ring of rings) {
    if (ring.phase === 'done') continue;
    ring.ticks++;

    if (ring.phase === 'shrinking') {
      const ratio = Math.min(1, ring.ticks / ring.durationTicks);
      ring.radius = Math.max(0, ring.startRadius * (1 - ratio));

      if (ring.ticks >= ring.killDelayTicks && ring.radius > 14) {
        const interval = ratio < 0.45 ? 20 : ratio < 0.78 ? 12 : 7;
        if (ring.ticks - ring.lastHeartbeatTick >= interval) {
          ring.lastHeartbeatTick = ring.ticks;
          events.push({ type: 'ring_tick', cx: ring.cx, cy: ring.cy, urgency: ratio });
        }
      }

      if (ring.ticks >= ring.durationTicks) {
        ring.radius = 0;
        if (ring.rebound) {
          ring.phase = 'rebound_pause';
          ring.phaseTicks = 0;
        } else {
          ring.phase = 'done';
          events.push({ type: 'ring_dissolve', cx: ring.cx, cy: ring.cy });
        }
      }
    } else if (ring.phase === 'rebound_pause') {
      ring.phaseTicks++;
      if (ring.phaseTicks >= 12) {
        ring.phase = 'expanding';
        ring.phaseTicks = 0;
      }
    } else if (ring.phase === 'expanding') {
      ring.phaseTicks++;
      const progress = Math.min(1, ring.phaseTicks / 45);
      ring.radius = ring.startRadius * 0.75 * progress;
      if (ring.phaseTicks >= 45) {
        ring.phase = 'done';
        events.push({ type: 'ring_dissolve', cx: ring.cx, cy: ring.cy });
      }
    }
  }
}

export type ShrinkRingHazardResult = 'none' | 'kill' | 'phase';

export function evaluateShrinkRingHazard(
  rings: ShrinkRingState[],
  pcx: number,
  pcy: number,
  isCloaked: boolean,
  events: SimEvent[],
): ShrinkRingHazardResult {
  let phased = false;
  for (const ring of rings) {
    if (ring.phase === 'done' || ring.phase === 'rebound_pause') continue;
    const d = Math.hypot(pcx - ring.cx, pcy - ring.cy);
    if (ring.phase === 'shrinking' && ring.ticks >= ring.killDelayTicks && ring.radius > 6) {
      if (!isCloaked && d + 10 >= ring.radius - ring.spikeDepth) {
        return 'kill';
      }
      if (isCloaked && Math.abs(d - ring.radius) < 24 && !ring.phasedPlayer) {
        ring.phasedPlayer = true;
        phased = true;
        events.push({ type: 'ring_phase', x: pcx, y: pcy });
      }
    } else if (ring.phase === 'expanding' && ring.radius > 10) {
      if (!isCloaked && Math.abs(d - ring.radius) <= ring.spikeDepth * 0.55) {
        return 'kill';
      }
    }
  }
  return phased ? 'phase' : 'none';
}

// ============================================================================
// 2. CLOAK CODE & SINGLE-ACTIVE ORDERED LIFECYCLE
//    - Cloaks render strictly in `order` (0, 1, 2...).
//    - Strictly ONE cloak is visible/active at a time: when a new cloak appears,
//      any previously rendered cloak is automatically removed (`visible = false`).
//    - Encapsulates both Hidden Behavior (runaway move) and Hidden Traps (anti-camp drop).
// ============================================================================

const CLOAK_SCURRY_TICKS = 24;

export interface CloakTileState {
  id: string;
  order: number;
  activateOnEventId?: string;
  visible: boolean;
  originCol: number;
  originRow: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  // Hidden cloak movement behavior
  variant: 'normal' | 'runaway';
  triggerDistPx: number;
  runawayDir?: 1 | -1;
  runawayDistCols: number;
  runawayTargetCol?: number;
  runawayTargetRow?: number;
  phase: 'idle' | 'scurrying' | 'settled';
  ticks: number;
  // Hidden trap tied to this cloak (e.g. anti-camp floor drop after ring dissolves)
  hiddenTrap?: {
    type: 'drop_floor';
    afterEventId: string;
    delayTicks: number;
    label?: string;
    fired: boolean;
  };
}

/**
 * Initializes ordered cloak states from RoomData.cloaks.
 * Guarantees at most ONE cloak is visible at room start (the lowest-order cloak
 * without an `activateOnEventId`).
 */
export function createOrderedCloakStates(defs?: readonly CloakTileDef[]): CloakTileState[] {
  if (!defs || defs.length === 0) return [];
  const sorted = defs
    .map((def, idx) => ({ def, order: def.order ?? idx }))
    .sort((a, b) => a.order - b.order);

  let initialVisibleAssigned = false;
  return sorted.map(({ def, order }) => {
    const x = def.col * TILE_SIZE;
    const y = def.row * TILE_SIZE;
    const hb = def.hiddenBehavior;
    const isRunaway = hb?.type === 'runaway' || def.variant === 'runaway';
    const startsVisible = !def.activateOnEventId && !initialVisibleAssigned;
    if (startsVisible) initialVisibleAssigned = true;

    return {
      id: def.id,
      order,
      activateOnEventId: def.activateOnEventId,
      visible: startsVisible,
      originCol: def.col,
      originRow: def.row,
      x,
      y,
      prevX: x,
      prevY: y,
      startX: x,
      startY: y,
      targetX: x,
      targetY: y,
      facing: 1,
      variant: isRunaway ? 'runaway' : 'normal',
      triggerDistPx: hb?.triggerDistPx ?? 86,
      runawayDir: hb?.dir ?? def.runawayDir,
      runawayDistCols: Math.max(4, Math.min(6, hb?.distCols ?? def.runawayDistCols ?? 5)),
      runawayTargetCol: hb?.targetCol ?? def.runawayTargetCol,
      runawayTargetRow: hb?.targetRow ?? def.runawayTargetRow,
      phase: 'idle',
      ticks: 0,
      hiddenTrap: def.hiddenTrap
        ? {
            type: def.hiddenTrap.type,
            afterEventId: def.hiddenTrap.afterEventId,
            delayTicks: def.hiddenTrap.delayTicks,
            label: def.hiddenTrap.label,
            fired: false,
          }
        : undefined,
    };
  });
}

/**
 * Activates the cloak bound to `eventId` (if any) and removes every previously visible cloak
 * so strictly ONE cloak is visible at any moment.
 */
export function activateCloakForEvent(cloaks: CloakTileState[], eventId: string): boolean {
  const next = cloaks.find((c) => c.activateOnEventId === eventId);
  if (!next) return false;
  for (const c of cloaks) {
    c.visible = c.id === next.id;
  }
  return true;
}

export function snapshotCloakTiles(cloaks: readonly CloakTileState[]): void {
  for (const ct of cloaks) {
    ct.prevX = ct.x;
    ct.prevY = ct.y;
  }
}

export function stepCloakTilesAndHiddenTraps(params: {
  cloaks: CloakTileState[];
  pcx: number;
  pcy: number;
  cols: number;
  rows: number;
  tiles: TileType[];
  tick: number;
  firedEvents: ReadonlyMap<string, number>;
  events: SimEvent[];
  onTileMutated: () => void;
}): boolean {
  const { cloaks, pcx, pcy, cols, rows, tiles, tick, firedEvents, events, onTileMutated } = params;
  let touchingActiveCloak = false;

  for (const ct of cloaks) {
    // 1. Hidden trap tied to this cloak (e.g. anti-camp floor drop after ring finishes)
    if (ct.hiddenTrap && !ct.hiddenTrap.fired) {
      const evTick = firedEvents.get(ct.hiddenTrap.afterEventId);
      if (evTick !== undefined && tick - evTick >= ct.hiddenTrap.delayTicks) {
        ct.hiddenTrap.fired = true;
        if (ct.hiddenTrap.type === 'drop_floor') {
          const dropRow = ct.originRow + 1;
          if (ct.originCol >= 0 && ct.originCol < cols && dropRow >= 0 && dropRow < rows) {
            tiles[dropRow * cols + ct.originCol] = Tile.EMPTY;
            onTileMutated();
            events.push({
              type: 'director_shift',
              x: ct.originCol * TILE_SIZE + TILE_SIZE * 0.5,
              y: dropRow * TILE_SIZE + TILE_SIZE * 0.5,
              label: ct.hiddenTrap.label ?? 'MOVE!',
            });
          }
        }
      }
    }

    if (!ct.visible) continue;

    // 2. Hidden cloak movement behavior (Runaway Cloak bolts to target & becomes usable there)
    if (ct.variant === 'runaway' && ct.phase === 'idle') {
      const ccx = ct.x + TILE_SIZE * 0.5;
      const ccy = ct.y + TILE_SIZE * 0.5;
      const dist = Math.hypot(pcx - ccx, pcy - ccy);
      if (dist <= ct.triggerDistPx) {
        const awayDir: 1 | -1 = ct.runawayDir ?? (pcx <= ccx ? 1 : -1);
        let targetCol =
          ct.runawayTargetCol !== undefined
            ? ct.runawayTargetCol
            : ct.originCol + awayDir * ct.runawayDistCols;
        if (ct.runawayTargetCol === undefined && (targetCol < 1 || targetCol > cols - 2)) {
          targetCol = Math.max(1, Math.min(cols - 2, ct.originCol - awayDir * ct.runawayDistCols));
        }
        const targetRow =
          ct.runawayTargetRow !== undefined
            ? Math.max(1, Math.min(rows - 2, ct.runawayTargetRow))
            : ct.originRow;
        ct.startX = ct.x;
        ct.startY = ct.y;
        ct.targetX = targetCol * TILE_SIZE;
        ct.targetY = targetRow * TILE_SIZE;
        ct.facing = ct.targetX >= ct.startX ? 1 : -1;
        ct.phase = 'scurrying';
        ct.ticks = 0;
        events.push({
          type: 'cloak_runaway',
          fromX: ccx,
          fromY: ccy,
          toX: ct.targetX + TILE_SIZE * 0.5,
          toY: ct.targetY + TILE_SIZE * 0.5,
        });
      }
    } else if (ct.phase === 'scurrying') {
      ct.ticks++;
      const progress = Math.min(1, ct.ticks / CLOAK_SCURRY_TICKS);
      const eased =
        progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      ct.x = ct.startX + (ct.targetX - ct.startX) * eased;
      const baseY = ct.startY + (ct.targetY - ct.startY) * eased;
      const hop = Math.sin(progress * Math.PI) * 34 + Math.abs(Math.sin(progress * Math.PI * 3)) * 14;
      ct.y = baseY - hop;
      if (ct.ticks >= CLOAK_SCURRY_TICKS) {
        ct.x = ct.targetX;
        ct.y = ct.targetY;
        ct.phase = 'settled';
      }
    }

    // 3. Cloaking overlap check (only while visible & stationary)
    if (ct.phase === 'idle' || ct.phase === 'settled') {
      if (
        pcx >= ct.x - 2 &&
        pcx <= ct.x + TILE_SIZE + 2 &&
        pcy >= ct.y - 2 &&
        pcy <= ct.y + TILE_SIZE + 2
      ) {
        touchingActiveCloak = true;
      }
    }
  }

  return touchingActiveCloak;
}

// ============================================================================
// 3. REUSABLE LEVEL / BUILDER CONFIG HELPER
//    Bundles Trap (Ring) + Cloak + Order + Hidden Trap + Hidden Behavior cleanly.
// ============================================================================

export interface ShrinkRingBeatConfig {
  id: string;
  triggerMinCol: number;
  triggerMaxCol: number;
  ringCenterCol: number;
  ringCenterRow: number;
  startRadiusPx: number;
  durationTicks: number;
  spikeDepthPx?: number;
  killDelayTicks?: number;
  rebound?: boolean;
  cloakCol: number;
  cloakRow: number;
  hiddenTrap?: {
    type: 'drop_floor';
    delayAfterRingTicks: number;
    label?: string;
  };
  hiddenBehavior?: {
    type: 'runaway';
    triggerDistPx?: number;
    targetCol?: number;
    targetRow?: number;
    dir?: 1 | -1;
    distCols?: number;
  };
}

export function buildShrinkRingBeats(beats: readonly ShrinkRingBeatConfig[]): {
  events: RoomEvent[];
  cloaks: CloakTileDef[];
} {
  const events: RoomEvent[] = [];
  const cloaks: CloakTileDef[] = [];

  beats.forEach((b, idx) => {
    events.push({
      id: b.id,
      trigger: { type: 'enter_zone', minCol: b.triggerMinCol, maxCol: b.triggerMaxCol },
      action: {
        type: 'spawn_shrink_ring',
        centerCol: b.ringCenterCol,
        centerRow: b.ringCenterRow,
        startRadiusPx: b.startRadiusPx,
        durationTicks: b.durationTicks,
        spikeDepthPx: b.spikeDepthPx,
        killDelayTicks: b.killDelayTicks,
        rebound: b.rebound,
      },
    });

    cloaks.push({
      id: `${b.id}-cloak`,
      order: idx,
      activateOnEventId: b.id,
      col: b.cloakCol,
      row: b.cloakRow,
      variant: b.hiddenBehavior?.type === 'runaway' ? 'runaway' : 'normal',
      hiddenBehavior: b.hiddenBehavior,
      hiddenTrap: b.hiddenTrap
        ? {
            type: b.hiddenTrap.type,
            afterEventId: b.id,
            delayTicks: b.durationTicks + b.hiddenTrap.delayAfterRingTicks,
            label: b.hiddenTrap.label,
          }
        : undefined,
    });
  });

  return { events, cloaks };
}
