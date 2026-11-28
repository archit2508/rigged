import {
  FIXED_DT,
  TILE_SIZE,
  type SimEvent,
  type TetherAnchorDef,
  type TetherScissorsDef,
} from '../types.ts';

// ============================================================================
// 1. BUNGEE TETHER ANCHOR CODE (Static & Runaway)
//    - 100% deterministic 60Hz 2-phase elastic physics
//    - Attachment within 48px (or via Director `attach_tether`)
//    - Runaway Anchor pops out of floor socket on stick legs & yanks player back!
// ============================================================================

export interface TetherAnchorState {
  id: string;
  originCol: number;
  originRow: number;
  x: number; // World center X of eyelet
  y: number; // World center Y of eyelet
  prevX: number;
  prevY: number;
  startX: number;
  startY: number;
  targetX: number;
  maxLenPx: number;
  snapSpeed: number;
  pullAccel: number;
  attachTriggerCol?: number;
  disguised: boolean;
  attached: boolean;
  severed: boolean;
  severedTicks: number; // Counts up after player snips/ditches the tether (powers sad-bolt animation)
  popTicks: number; // 0..10 snappy pop-up animation when surprising player
  recoilTicks: number;
  lastStretchTick: number;
  mode: 'static' | 'runaway';
  runawayTriggerCol?: number;
  runawayDxCols: number;
  runawayDurationTicks: number;
  runawayState: 'anchored' | 'running' | 'settled';
  runawayTicks: number;
  facing: 1 | -1;
}

export interface TetherScissorsState {
  id: string;
  col: number;
  row: number;
  anchorId?: string;
  revealAfterScissorsId?: string;
  visible: boolean;
  used: boolean;
  isDull: boolean;
  shortenPx: number;
  dullFlashTicks: number;
}

export interface TetherPlayerView {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  gravityDir: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  controlLockTicks: number;
  springLaunchTicks: number;
  panic: boolean;
  panicTicks: number;
}

export function createTetherAnchorStates(defs?: readonly TetherAnchorDef[]): TetherAnchorState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => {
    const x = d.col * TILE_SIZE + TILE_SIZE * 0.5;
    const y = d.row * TILE_SIZE + TILE_SIZE - 8; // Bolted eyelet near floor surface
    const dxCols = d.runawayDxCols ?? -4;
    return {
      id: d.id,
      originCol: d.col,
      originRow: d.row,
      x,
      y,
      prevX: x,
      prevY: y,
      startX: x,
      startY: y,
      targetX: x + dxCols * TILE_SIZE,
      maxLenPx: d.maxLenPx ?? 264,
      snapSpeed: d.snapSpeed ?? 620,
      pullAccel: d.pullAccel ?? 520,
      attachTriggerCol: d.attachTriggerCol,
      disguised: d.disguised !== false, // Surprise pop-up by default (hidden until triggered!)
      attached: false,
      severed: false,
      severedTicks: 0,
      popTicks: 0,
      recoilTicks: 0,
      lastStretchTick: 0,
      mode: d.mode ?? 'static',
      runawayTriggerCol: d.runawayTriggerCol,
      runawayDxCols: dxCols,
      runawayDurationTicks: Math.max(1, d.runawayDurationTicks ?? 32),
      runawayState: 'anchored',
      runawayTicks: 0,
      facing: dxCols >= 0 ? 1 : -1,
    };
  });
}

export function createTetherScissorsStates(defs?: readonly TetherScissorsDef[]): TetherScissorsState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    id: d.id,
    col: d.col,
    row: d.row,
    anchorId: d.anchorId,
    revealAfterScissorsId: d.revealAfterScissorsId,
    visible: false, // Never loads prematurely — pops in only when its tether grabs the player!
    used: false,
    isDull: Boolean(d.isDull),
    shortenPx: d.shortenPx ?? 72,
    dullFlashTicks: 0,
  }));
}

export type TetherVariantKind =
  | 'mid_air_yoink' // Option 1: Short leash ends mid-pit (impossible to cross tethered); back/high ✂ CUT forces bait & snip
  | 'false_safety' // Option 2: Grabs after crossing pit on the far ledge; far elevated ✂ CUT forces second jump against pull
  | 'dull_fakeout' // Option 3: Tempting Dull ✂ CUT in jump arc shrinks cord & YOINKs; real ✂ CUT reveals afterward
  | 'runaway_bolt'; // Runaway screw-bolt sprints away yelling "COME BACK!!" with razor-edge ✂ CUT

export interface TetherVariantBundle {
  tether: TetherAnchorDef;
  scissors: TetherScissorsDef[];
}

/**
 * Reusable preset factory for all 4 Bungee Tether trap archetypes so future campaign
 * levels can mix and match variants without repeating boilerplate.
 */
export function buildTetherVariant(
  kind: TetherVariantKind,
  opts: {
    id: string;
    anchorCol: number;
    anchorRow: number;
    attachTriggerCol: number;
    cutCol: number;
    cutRow: number;
    maxLenPx?: number;
    pullAccel?: number;
    snapSpeed?: number;
    // Option 3 (dull_fakeout) extra fake scissors position
    dullCutCol?: number;
    dullCutRow?: number;
    dullShortenPx?: number;
    // Runaway Bolt extras
    runawayTriggerCol?: number;
    runawayDxCols?: number;
    runawayDurationTicks?: number;
  },
): TetherVariantBundle {
  if (kind === 'mid_air_yoink') {
    return {
      tether: {
        id: opts.id,
        col: opts.anchorCol,
        row: opts.anchorRow,
        attachTriggerCol: opts.attachTriggerCol,
        maxLenPx: opts.maxLenPx ?? 196,
        snapSpeed: opts.snapSpeed ?? 660,
        pullAccel: opts.pullAccel ?? 540,
        mode: 'static',
      },
      scissors: [
        { id: `${opts.id}-cut`, col: opts.cutCol, row: opts.cutRow, anchorId: opts.id },
      ],
    };
  }
  if (kind === 'false_safety') {
    return {
      tether: {
        id: opts.id,
        col: opts.anchorCol,
        row: opts.anchorRow,
        attachTriggerCol: opts.attachTriggerCol,
        maxLenPx: opts.maxLenPx ?? 352,
        snapSpeed: opts.snapSpeed ?? 660,
        pullAccel: opts.pullAccel ?? 540,
        mode: 'static',
      },
      scissors: [
        { id: `${opts.id}-cut`, col: opts.cutCol, row: opts.cutRow, anchorId: opts.id },
      ],
    };
  }
  if (kind === 'dull_fakeout') {
    const dullId = `${opts.id}-dull`;
    return {
      tether: {
        id: opts.id,
        col: opts.anchorCol,
        row: opts.anchorRow,
        attachTriggerCol: opts.attachTriggerCol,
        maxLenPx: opts.maxLenPx ?? 352,
        snapSpeed: opts.snapSpeed ?? 660,
        pullAccel: opts.pullAccel ?? 520,
        mode: 'static',
      },
      scissors: [
        {
          id: dullId,
          col: opts.dullCutCol ?? opts.cutCol - 1,
          row: opts.dullCutRow ?? opts.cutRow,
          anchorId: opts.id,
          isDull: true,
          shortenPx: opts.dullShortenPx ?? 72,
        },
        {
          id: `${opts.id}-cut`,
          col: opts.cutCol,
          row: opts.cutRow,
          anchorId: opts.id,
          revealAfterScissorsId: dullId,
        },
      ],
    };
  }
  // 'runaway_bolt'
  return {
    tether: {
      id: opts.id,
      col: opts.anchorCol,
      row: opts.anchorRow,
      attachTriggerCol: opts.attachTriggerCol,
      maxLenPx: opts.maxLenPx ?? 462,
      snapSpeed: opts.snapSpeed ?? 660,
      pullAccel: opts.pullAccel ?? 560,
      mode: 'runaway',
      runawayTriggerCol: opts.runawayTriggerCol ?? opts.attachTriggerCol + 1.8,
      runawayDxCols: opts.runawayDxCols ?? -2,
      runawayDurationTicks: opts.runawayDurationTicks ?? 14,
    },
    scissors: [
      { id: `${opts.id}-cut`, col: opts.cutCol, row: opts.cutRow, anchorId: opts.id },
    ],
  };
}

export function snapshotTetherAnchors(anchors: readonly TetherAnchorState[]): void {
  for (const a of anchors) {
    a.prevX = a.x;
    a.prevY = a.y;
  }
}

/**
 * Reachability Invariant Helper:
 * Returns the ratio `dist(settledAnchor, scissorsPickupEdge) / maxLenPx`.
 * A value <= 0.92 guarantees that even AFTER a Runaway Anchor finishes sprinting
 * and settles at its farthest point, the player can still fight the cord and reach
 * `✂ CUT` without ever being mathematically soft-locked.
 */
export function getScissorsSettledTensionRatio(
  anchor: TetherAnchorDef,
  scissors: TetherScissorsDef,
): number {
  const dxCols = anchor.mode === 'runaway' ? (anchor.runawayDxCols ?? -4) : 0;
  const settledX = (anchor.col + dxCols) * TILE_SIZE + TILE_SIZE * 0.5;
  const settledY = anchor.row * TILE_SIZE + TILE_SIZE - 8;
  const scX = scissors.col * TILE_SIZE + TILE_SIZE * 0.5;
  const scY = scissors.row * TILE_SIZE + TILE_SIZE * 0.5;
  const maxLen = Math.max(48, anchor.maxLenPx ?? 264);
  // Player body (32x36) overlaps scissors hitbox (32x32) when centers are within 32px horizontally / 34px vertically
  const effectiveDist = Math.max(0, Math.hypot(scX - settledX, scY - settledY) - 32);
  return effectiveDist / maxLen;
}

export function attachTetherById(
  anchors: TetherAnchorState[],
  anchorId: string,
  events: SimEvent[],
): boolean {
  const target = anchors.find((a) => a.id === anchorId);
  if (!target || target.severed || target.attached) return false;
  // Detach any other currently attached anchor so only one cord pulls at a time
  for (const a of anchors) {
    if (a.id !== target.id) a.attached = false;
  }
  target.attached = true;
  target.popTicks = 10;
  events.push({ type: 'tether_attach', x: target.x, y: target.y, anchorId: target.id });
  return true;
}

/**
 * 2-Phase Deterministic Elastic Physics — runs inside Simulation.step()
 * right after normal movement acceleration, before velocity clamping.
 * Enforces a hard physical leash at `maxLenPx` so players can NEVER muscle past
 * the cord without cutting it with ✂ CUT!
 */
export function applyTetherElasticPhysics(
  anchors: TetherAnchorState[],
  p: TetherPlayerView,
  tick: number,
  events: SimEvent[],
  moveDir = 0,
): void {
  const pcx = p.x + p.w * 0.5;
  const pcy = p.y + p.h * 0.5;

  for (const a of anchors) {
    if (!a.attached || a.severed) continue;

    const dx = a.x - pcx;
    const dy = a.y - pcy;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) {
      if (a.recoilTicks > 0) a.recoilTicks--;
      continue;
    }

    const maxLen = Math.max(48, a.maxLenPx);
    const t = dist / maxLen;
    const ux = dx / dist;
    const uy = dy / dist;

    if (a.recoilTicks > 0) {
      a.recoilTicks--;
      // Even during recoil, enforce the hard leash so the player can NEVER slip past maxLenPx!
      if (dist > maxLen) {
        const pullBack = dist - maxLen;
        p.x += ux * pullBack;
        p.y += uy * pullBack;
        const velToward = p.vx * ux + p.vy * uy;
        if (velToward < 0) {
          p.vx -= ux * velToward;
          p.vy -= uy * velToward;
        }
      }
      continue;
    }

    if (t < 1.0) {
      // Continuous active elastic pull-back (never acts like a floppy loose rope!)
      if (dist > 26) {
        const tensionScale = 0.45 + 1.35 * t * t; // Steady pull early, intense tug near max stretch
        const pull = a.pullAccel * tensionScale * FIXED_DT;
        p.vx += ux * pull;
        if (Math.abs(uy) > 0.25) {
          p.vy += uy * pull * 0.45;
        }
        // Physically resist away-from-anchor movement as tension rises so the player truly feels the rope straining!
        if (Math.abs(ux) > 0.25) {
          const awaySpeed = -(p.vx * Math.sign(ux));
          if (awaySpeed > 0) {
            const resistRatio = Math.min(0.55, (a.pullAccel / 1200) * (0.15 + 0.85 * t * t));
            const maxAwaySpeed = 262 * (1 - resistRatio);
            if (awaySpeed > maxAwaySpeed) {
              p.vx = -Math.sign(ux) * maxAwaySpeed;
            }
          }
        }
        // Overcome ground friction when the player isn't actively fighting the cord:
        // actively reel the character backward across the floor toward the anchor!
        if (moveDir === 0 && Math.abs(ux) > 0.25) {
          const reelDir = Math.sign(ux);
          const minReelSpeed = Math.min(210, a.pullAccel * (0.32 + 0.58 * t));
          if (p.vx * reelDir < minReelSpeed) {
            p.vx = reelDir * minReelSpeed;
          }
        }
      }
      if (t >= 0.72) {
        p.panic = true;
        p.panicTicks = Math.max(p.panicTicks, 8);
      }
      if (t >= 0.75 && tick - a.lastStretchTick >= 9) {
        a.lastStretchTick = tick;
        events.push({ type: 'tether_stretch', x: pcx, y: pcy, tension: t });
      }
    } else {
      // Phase 2: HARD LEASH + VIOLENT SLINGSHOT SNAP BACK ("YOINK!!")
      const overshoot = dist - maxLen;
      if (overshoot > 0) {
        p.x += ux * overshoot;
        p.y += uy * overshoot;
      }
      p.vx = ux * a.snapSpeed;
      p.vy =
        p.gravityDir === 1
          ? Math.min(uy * a.snapSpeed, -280)
          : Math.max(uy * a.snapSpeed, 280);
      p.onGround = false;
      p.coyoteTimer = 0;
      p.controlLockTicks = 26; // Cannot fight out of the snap-back!
      p.springLaunchTicks = 28;
      p.panic = true;
      p.panicTicks = 28;
      a.recoilTicks = 18;
      events.push({ type: 'tether_snap', x: pcx, y: pcy });
    }
  }
}

/**
 * Updates proximity attachment, Runaway Anchor leg-sprint, and Tether Scissors pickups.
 */
export function stepTetherEntities(params: {
  anchors: TetherAnchorState[];
  scissors: TetherScissorsState[];
  p: TetherPlayerView;
  tick: number;
  events: SimEvent[];
}): void {
  const { anchors, scissors, p, tick, events } = params;
  const pcx = p.x + p.w * 0.5;
  const pcy = p.y + p.h * 0.5;
  const playerCol = pcx / TILE_SIZE;

  // 1. Proximity attachment & Runaway Anchor behavior
  for (const a of anchors) {
    if (a.popTicks > 0) a.popTicks--;
    if (a.severed) {
      a.severedTicks++;
      continue;
    }

    if (!a.attached) {
      const triggeredByCol =
        a.attachTriggerCol !== undefined &&
        playerCol >= a.attachTriggerCol &&
        playerCol <= a.attachTriggerCol + 2.0;
      const triggeredByProximity =
        a.attachTriggerCol === undefined && Math.hypot(pcx - a.x, pcy - a.y) <= TILE_SIZE;
      if (triggeredByCol || triggeredByProximity) {
        for (const other of anchors) {
          if (other.id !== a.id) other.attached = false;
        }
        a.attached = true;
        a.popTicks = 10;
        events.push({ type: 'tether_attach', x: a.x, y: a.y, anchorId: a.id });
      }
    }

    if (a.mode === 'runaway' && a.attached && a.runawayState === 'anchored') {
      if (a.runawayTriggerCol !== undefined && playerCol >= a.runawayTriggerCol) {
        a.runawayState = 'running';
        a.runawayTicks = 0;
        a.startX = a.x;
        a.targetX = a.startX + a.runawayDxCols * TILE_SIZE;
        a.facing = a.targetX >= a.startX ? 1 : -1;
        events.push({
          type: 'tether_runaway',
          fromX: a.x,
          fromY: a.y,
          toX: a.targetX,
          toY: a.y,
        });
      }
    } else if (a.runawayState === 'running') {
      a.runawayTicks++;
      const prog = Math.min(1, a.runawayTicks / a.runawayDurationTicks);
      a.x = a.startX + (a.targetX - a.startX) * prog;
      if (a.runawayTicks >= a.runawayDurationTicks) {
        a.x = a.targetX;
        a.runawayState = 'settled';
      }
    }
  }

  // 2. Tether Scissors (✂ CUT) pickups — stay hidden until their tether attaches!
  const attachedAnchor = anchors.find((a) => a.attached && !a.severed);
  for (const sc of scissors) {
    if (sc.dullFlashTicks > 0) sc.dullFlashTicks--;
    const matchesAttached =
      attachedAnchor !== undefined &&
      (sc.anchorId === undefined || sc.anchorId === attachedAnchor.id);
    const prerequisiteMet =
      sc.revealAfterScissorsId === undefined ||
      scissors.some((other) => other.id === sc.revealAfterScissorsId && other.used);
    sc.visible = !sc.used && matchesAttached && prerequisiteMet;
    if (!sc.visible || !attachedAnchor) continue;

    const sx = sc.col * TILE_SIZE + 8;
    const sy = sc.row * TILE_SIZE + 8;
    const overlap = p.x < sx + 32 && p.x + p.w > sx && p.y < sy + 32 && p.y + p.h > sy;
    if (!overlap) continue;

    if (!sc.isDull) {
      attachedAnchor.severed = true;
      attachedAnchor.attached = false;
      attachedAnchor.severedTicks = 0;
      if (attachedAnchor.runawayState === 'running') {
        attachedAnchor.runawayState = 'settled';
      }
      sc.used = true;
      events.push({
        type: 'tether_snip',
        x: sx + 16,
        y: sy + 16,
        anchorX: attachedAnchor.x,
        anchorY: attachedAnchor.y,
      });
    } else {
      // Rage-Bait Twist: DULL!! shrinks maxLenPx and immediately checks for YOINK!!
      sc.used = true;
      sc.dullFlashTicks = 24;
      attachedAnchor.maxLenPx = Math.max(120, attachedAnchor.maxLenPx - sc.shortenPx);
      events.push({ type: 'tether_dull', x: sx + 16, y: sy + 16 });

      const dist = Math.hypot(attachedAnchor.x - pcx, attachedAnchor.y - pcy);
      if (dist >= attachedAnchor.maxLenPx) {
        attachedAnchor.recoilTicks = 0;
        applyTetherElasticPhysics([attachedAnchor], p, tick, events);
      }
    }
  }
}
