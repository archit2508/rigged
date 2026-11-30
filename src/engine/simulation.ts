import {
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type CheckpointSnapshot,
  type DeathCause,
  type HudSlot,
  type PlayerSizeMode,
  type RoomData,
  type RoomEvent,
  type ShiftEasing,
  type ShiftLoopMode,
  type SimEvent,
  type SpikeDir,
  type TileType,
} from './types.ts';

import {
  activateCloakForEvent,
  createOrderedCloakStates,
  createShrinkRingState,
  evaluateShrinkRingHazard,
  snapshotCloakTiles,
  snapshotShrinkRings,
  stepCloakTilesAndHiddenTraps,
  stepShrinkRings,
  type CloakTileState,
  type ShrinkRingState,
} from './traps/shrinkRingTrap.ts';

import {
  applyTetherElasticPhysics,
  attachTetherById,
  createTetherAnchorStates,
  createTetherScissorsStates,
  snapshotTetherAnchors,
  stepTetherEntities,
  type TetherAnchorState,
  type TetherScissorsState,
} from './traps/bungeeTetherTrap.ts';

import {
  createHyperBumperStates,
  stepHyperBumpers,
  type HyperBumperState,
  type PinballTrailDot,
} from './traps/hyperBumperTrap.ts';

import {
  PLAYER_SIZE_TABLE,
  createCrackedFloorStates,
  createSizeRayStates,
  createWindFanStates,
  stepCrackedFloors,
  stepSizeRays,
  stepWindFans,
  type CrackedFloorState,
  type SizeRayState,
  type WindFanState,
} from './traps/sizeRayTrap.ts';

import {
  createJumpTokenStates,
  stepJumpTokens,
  type JumpTokenState,
} from './traps/jumpTaxTrap.ts';

import {
  createShadowCloneState,
  createShadowCloneStates,
  snapshotShadowClones,
  stepShadowClones,
  type PlayerPoseSnapshot,
  type ShadowCloneState,
} from './traps/shadowCloneTrap.ts';

import {
  ICE_AIR_DECEL,
  ICE_GROUND_ACCEL,
  ICE_GROUND_DECEL,
  ICE_GROUND_TURN_ACCEL,
  ICE_MAX_RUN_SPEED,
  applyFlashFreeze,
  createCurlingBlockState,
  createCurlingBlockStates,
  createIceTileStates,
  evaluatePlayerOnIce,
  snapshotCurlingBlocks,
  stepCurlingBlocks,
  type CurlingBlockState,
  type IceTileState,
} from './traps/iceSlideTrap.ts';

import {
  createWatcherDollState,
  forceWatcherDollOpen,
  stepWatcherDoll,
  type WatcherDollState,
} from './traps/watcherDollTrap.ts';

import {
  createDecoySpikeStates,
  hasSquishedDecoySpike,
  stepDecoySpikes,
  type DecoySpikeState,
} from './traps/decoySpikeTrap.ts';

import {
  createHudBlockState,
  getHudKillCallout,
  snapshotHudBlocks,
  stepHudBlocks,
  type HudBlockState,
} from './traps/hudDropTrap.ts';

export type { CheckpointSnapshot } from './types.ts';
export type { CloakTileState, ShrinkRingState } from './traps/shrinkRingTrap.ts';
export type { TetherAnchorState, TetherScissorsState } from './traps/bungeeTetherTrap.ts';
export type { HyperBumperState, PinballTrailDot } from './traps/hyperBumperTrap.ts';
export type {
  CrackedFloorState,
  SizeRayState,
  WindFanState,
} from './traps/sizeRayTrap.ts';
export type { JumpTokenState } from './traps/jumpTaxTrap.ts';
export type { PlayerPoseSnapshot, ShadowCloneState } from './traps/shadowCloneTrap.ts';
export type { CurlingBlockState, IceTileState } from './traps/iceSlideTrap.ts';
export type { WatcherDollState } from './traps/watcherDollTrap.ts';
export type { DecoySpikeState } from './traps/decoySpikeTrap.ts';
export type { HudBlockState } from './traps/hudDropTrap.ts';

// Precision rage-platformer physics (Super Meat Boy / Level Devil feel):
// - Peak jump height: 656^2 / (2 * 1950) = 110.3px = 2.30 tiles
// - Falling gravity is 1.55x heavier than rising gravity (zero floatiness)
// - Ultra-snappy horizontal stop/turn acceleration
export const PLAYER_W = 24;
export const PLAYER_H = 28;
const MAX_RUN_SPEED = 262;
const GROUND_ACCEL = 3600;
const GROUND_TURN_ACCEL = 5400;
const GROUND_DECEL = 4200;
const AIR_ACCEL = 2450;
const AIR_TURN_ACCEL = 3400;
const AIR_DECEL = 1400;
const RISE_GRAVITY = 1950;
const FALL_GRAVITY = RISE_GRAVITY * 1.55; // 3022.5 px/s^2
const RELEASE_GRAVITY = RISE_GRAVITY * 2.55; // Crisp variable short-hops
const MAX_FALL_SPEED = 780;
const JUMP_SPEED = 672; // Exact ~2.30 tile peak jump height at 60Hz
const COYOTE_TIME = 0.09; // 90ms coyote time
const JUMP_BUFFER_TIME = 0.1; // 100ms jump buffering

// Lie trigger timings (exact ticks at 60Hz)
const GHOST_SHAKE_TICKS = 5; // ~83ms shake
const GHOST_VANISH_TICKS = 7; // ~117ms (~120ms) vanish
const DELAYED_SPIKE_GLINT_TICKS = 6; // 100ms glint before pop
const RUNNING_DOOR_SCURRY_TICKS = 24; // ~0.40s snappy bouncy sprint/hop
const ANVIL_TELL_TICKS = 8; // ~133ms (~130ms) crisp wind-up rattle before slam
const ANVIL_GRAVITY = 3800;
const ANVIL_MAX_FALL = 1020;
const GRAVITY_FLIP_COOLDOWN = 24;
const REVERSE_CONTROLS_COOLDOWN = 36;
const SPRING_CONTROL_LOCK_TICKS = 14;
const FAKE_EXIT_TEASE_TICKS = 9; // ~0.15s brief fake victory chime before record scratch!
const SIDE_SPIKE_GLINT_TICKS = 8; // ~0.133s red wall glint tell before dart launch
const SIDE_SPIKE_FIRE_INTERVAL_TICKS = 64; // ~1.07s cooldown -> continuous dart every ~1.20s
const DART_SPEED = 470;

export interface PlayerState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  gravityDir: 1 | -1; // 1 = normal down, -1 = inverted up
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  prevJumpHeld: boolean;
  controlLockTicks: number;
  springLaunchTicks: number;
  controlsReversed: boolean;
  jumpScale: number;
  speedScale: number;
  physicsModTicks: number;
  jumpCount: number;
  scaleX: number;
  scaleY: number;
  runCycle: number;
  panic: boolean;
  panicTicks: number;
  isCloaked: boolean;
  cloakGraceTicks: number;
  smugTicks: number;
  pinballCombo: number;
  pinballFloatTicks: number;
  pinballTrail: PinballTrailDot[];
  sizeMode: PlayerSizeMode;
  doorRejectCooldown: number;
  sizeAnimScale: number;
  jumpsRemaining: number | null;
  jumpShrugTicks: number;
  jumpShrugCooldown: number;
  onIce: boolean;
  skidding: boolean;
  skidScrambling: boolean;
  skidTicks: number;
  iceJumpCarry: boolean;
  statueFrozen: boolean;
  alive: boolean;
  won: boolean;
  deathCause?: DeathCause;
}

export interface GhostFloorState {
  col: number;
  row: number;
  phase: 'idle' | 'shaking' | 'gone';
  ticks: number;
}

export interface RunningDoorState {
  id: number;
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
  hopHeight: number;
  facing: 1 | -1;
  ceilingMounted: boolean;
  phase: 'disguised' | 'scurrying' | 'settled';
  ticks: number;
}

export interface CeilingSlamState {
  col: number;
  row: number;
  x: number;
  y: number;
  prevY: number;
  vy: number;
  phase: 'idle' | 'telling' | 'falling' | 'landed';
  ticks: number;
}

export interface DelayedSpikeState {
  col: number;
  row: number;
  dir: 'up' | 'down'; // floor brick shoots UP, ceiling brick shoots DOWN!
  phase: 'idle' | 'glinting' | 'extended';
  ticks: number;
}

export interface GravityFlipState {
  col: number;
  row: number;
  cooldown: number;
  pulseTicks: number;
  occupied: boolean;
}

export interface TrollSpringState {
  col: number;
  row: number;
  triggered: boolean;
  bounceTicks: number;
  launchDir: 1 | -1;
}

export interface CheckpointState {
  col: number;
  row: number;
  activated: boolean;
  pulseTicks: number;
}

export interface PopWallState {
  col: number;
  row: number;
  popped: boolean;
  popTicks: number;
}

export interface FakeExitState {
  col: number;
  row: number;
  ceilingMounted: boolean;
  phase: 'disguised' | 'teasing' | 'betrayed';
  ticks: number;
}

export interface SideSpikeState {
  col: number;
  row: number;
  fireDir: 1 | -1;
  phase: 'idle' | 'glinting' | 'cooldown';
  ticks: number;
}

export interface DartProjectile {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  dir: 1 | -1;
  active: boolean;
  originCol: number;
  originRow: number;
}

export interface ReverseZoneState {
  col: number;
  row: number;
  cooldown: number;
  pulseTicks: number;
  occupied: boolean;
}

export interface MovingChunkTile {
  dx: number;
  dy: number;
  tile: TileType;
  spikeDir?: SpikeDir;
}

export interface MovingChunkSegment {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  durationTicks: number;
  pauseTicks: number;
}

export interface MovingChunkState {
  id: string;
  tiles: MovingChunkTile[];
  w: number;
  h: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  targetX: number;
  targetY: number;
  ticks: number;
  durationTicks: number;
  easing: ShiftEasing;
  loop: ShiftLoopMode;
  segments: MovingChunkSegment[];
  segmentIndex: number;
  segmentDir: 1 | -1;
  pauseRemaining: number;
  done: boolean;
  crushPlayer: boolean;
}

export interface SimulationOptions {
  checkpointSpawn?: { col: number; row: number } | null;
  checkpointSnapshot?: CheckpointSnapshot | null;
  activatedCheckpoints?: ReadonlySet<string>;
}

export type SimStatus = 'playing' | 'dead' | 'won';

export function tileIndex(col: number, row: number, cols = GRID_COLS): number {
  return row * cols + col;
}

export function isInBounds(
  col: number,
  row: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): boolean {
  return col >= 0 && col < cols && row >= 0 && row < rows;
}

/**
 * Determine 4-way spike orientation ('up' | 'down' | 'left' | 'right') from adjacent solid surfaces.
 * Used when lifting SPIKE tiles into movingChunks ("Running Spikes" & moving spike walls).
 */
export function getSpikeDir4(
  tiles: readonly TileType[],
  col: number,
  row: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): SpikeDir {
  const isSolidSurface = (c: number, r: number): boolean => {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
    const t = tiles[tileIndex(c, r, cols)];
    return (
      t === Tile.SOLID ||
      t === Tile.GHOST_FLOOR ||
      t === Tile.DELAYED_SPIKE ||
      t === Tile.SIDE_SPIKE ||
      t === Tile.CEILING_SLAM ||
      t === Tile.POP_WALL
    );
  };
  const solidBelow = isSolidSurface(col, row + 1);
  const solidAbove = isSolidSurface(col, row - 1);
  const solidLeft = isSolidSurface(col - 1, row);
  const solidRight = isSolidSurface(col + 1, row);
  const spikeAbove = row > 0 && tiles[tileIndex(col, row - 1, cols)] === Tile.SPIKE;
  const spikeBelow = row + 1 < rows && tiles[tileIndex(col, row + 1, cols)] === Tile.SPIKE;

  // Vertical wall-spike column (e.g. 2+ stacked wall spikes touching a floor)
  if (solidRight && !solidLeft && (spikeAbove || spikeBelow)) return 'left';
  if (solidLeft && !solidRight && (spikeAbove || spikeBelow)) return 'right';

  if (solidBelow && !solidAbove) return 'up';
  if (solidAbove && !solidBelow) return 'down';
  if (!solidBelow && !solidAbove) {
    if (solidLeft && !solidRight) return 'right';
    if (solidRight && !solidLeft) return 'left';
  }
  if (solidBelow) return 'up';
  if (solidAbove) return 'down';
  if (solidLeft) return 'right';
  if (solidRight) return 'left';
  return 'up';
}

function applyShiftEasing(progress: number, easing: ShiftEasing): number {
  if (easing === 'linear') return progress;
  if (easing === 'easeIn') return progress * progress * progress;
  return 1 - Math.pow(1 - progress, 3);
}

/**
 * Determine whether a static spike points UP (floor-mounted) or DOWN (ceiling-mounted).
 */
export function getStaticSpikeDir(
  tiles: readonly TileType[],
  col: number,
  row: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): 'up' | 'down' {
  const below = row + 1 < rows ? tiles[tileIndex(col, row + 1, cols)] : Tile.SOLID;
  const above = row - 1 >= 0 ? tiles[tileIndex(col, row - 1, cols)] : Tile.EMPTY;
  const solidBelow =
    below === Tile.SOLID ||
    below === Tile.GHOST_FLOOR ||
    below === Tile.DELAYED_SPIKE ||
    below === Tile.SIDE_SPIKE;
  const solidAbove =
    above === Tile.SOLID ||
    above === Tile.CEILING_SLAM ||
    above === Tile.GHOST_FLOOR ||
    above === Tile.DELAYED_SPIKE ||
    above === Tile.SIDE_SPIKE;
  if (!solidBelow && solidAbove) return 'down';
  return 'up';
}

/**
 * Determine whether a Delayed Spike brick pops spikes UP (floor brick) or DOWN (ceiling brick).
 */
export function getDelayedSpikeDir(
  tiles: readonly TileType[],
  col: number,
  row: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): 'up' | 'down' {
  const aboveIsAir =
    row - 1 >= 0 &&
    tiles[tileIndex(col, row - 1, cols)] !== Tile.SOLID &&
    tiles[tileIndex(col, row - 1, cols)] !== Tile.DELAYED_SPIKE &&
    tiles[tileIndex(col, row - 1, cols)] !== Tile.CEILING_SLAM &&
    tiles[tileIndex(col, row - 1, cols)] !== Tile.SIDE_SPIKE;
  const belowIsAir =
    row + 1 < rows &&
    tiles[tileIndex(col, row + 1, cols)] !== Tile.SOLID &&
    tiles[tileIndex(col, row + 1, cols)] !== Tile.DELAYED_SPIKE &&
    tiles[tileIndex(col, row + 1, cols)] !== Tile.GHOST_FLOOR &&
    tiles[tileIndex(col, row + 1, cols)] !== Tile.SIDE_SPIKE;
  if (!aboveIsAir && belowIsAir) return 'down';
  return 'up';
}

/**
 * Determine whether a door at (col, row) is mounted upside-down on a ceiling.
 */
export function isDoorCeilingMounted(
  tiles: readonly TileType[],
  col: number,
  row: number,
  cols = GRID_COLS,
  rows = GRID_ROWS,
): boolean {
  const aboveSolid =
    row - 1 >= 0 &&
    (tiles[tileIndex(col, row - 1, cols)] === Tile.SOLID ||
      tiles[tileIndex(col, row - 1, cols)] === Tile.DELAYED_SPIKE ||
      tiles[tileIndex(col, row - 1, cols)] === Tile.CEILING_SLAM ||
      tiles[tileIndex(col, row - 1, cols)] === Tile.SIDE_SPIKE);
  const belowSolid =
    row + 1 < rows &&
    (tiles[tileIndex(col, row + 1, cols)] === Tile.SOLID ||
      tiles[tileIndex(col, row + 1, cols)] === Tile.GHOST_FLOOR ||
      tiles[tileIndex(col, row + 1, cols)] === Tile.DELAYED_SPIKE ||
      tiles[tileIndex(col, row + 1, cols)] === Tile.SIDE_SPIKE);
  return aboveSolid && !belowSolid;
}

export class Simulation {
  readonly room: RoomData;
  readonly cols: number;
  readonly rows: number;
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly tiles: TileType[];

  tick = 0;
  activeTicks = 0; // Starts incrementing on player's FIRST movement input!
  hasMoved = false;
  status: SimStatus = 'playing';
  player: PlayerState;
  tileMutationVersion = 0;
  activeCheckpoint: { col: number; row: number } | null = null;
  activeCheckpointSnapshot: CheckpointSnapshot | null = null;

  ghostFloors: GhostFloorState[] = [];
  runningDoors: RunningDoorState[] = [];
  ceilingSlams: CeilingSlamState[] = [];
  delayedSpikes: DelayedSpikeState[] = [];
  gravityFlips: GravityFlipState[] = [];
  trollSprings: TrollSpringState[] = [];
  checkpoints: CheckpointState[] = [];
  popWalls: PopWallState[] = [];
  fakeExits: FakeExitState[] = [];
  sideSpikes: SideSpikeState[] = [];
  darts: DartProjectile[] = [];
  reverseZones: ReverseZoneState[] = [];
  movingChunks: MovingChunkState[] = [];
  cloakTiles: CloakTileState[] = [];
  shrinkRings: ShrinkRingState[] = [];
  tetherAnchors: TetherAnchorState[] = [];
  tetherScissors: TetherScissorsState[] = [];
  hyperBumpers: HyperBumperState[] = [];
  sizeRays: SizeRayState[] = [];
  windFans: WindFanState[] = [];
  crackedFloors: CrackedFloorState[] = [];
  jumpTokens: JumpTokenState[] = [];
  playerHistory: PlayerPoseSnapshot[] = [];
  shadowClones: ShadowCloneState[] = [];
  iceTiles: IceTileState[] = [];
  curlingBlocks: CurlingBlockState[] = [];
  watcherDoll: WatcherDollState | null = null;
  decoySpikes: DecoySpikeState[] = [];
  smugRealSpikes: Array<{ col: number; row: number }> = [];
  hudBlocks: HudBlockState[] = [];
  detachedHudSlots = new Set<HudSlot>();

  private ghostMap = new Map<number, GhostFloorState>();
  private delayedSpikeMap = new Map<number, DelayedSpikeState>();
  private ceilingSlamOriginMap = new Map<number, CeilingSlamState>();
  private popWallMap = new Map<number, PopWallState>();
  private firedEvents = new Map<string, number>();
  private initialCheckpointSpawn: { col: number; row: number } | null;
  private initialCheckpointSnapshot: CheckpointSnapshot | null;
  private preActivatedCheckpoints: ReadonlySet<string>;

  constructor(room: RoomData, opts?: SimulationOptions) {
    this.room = room;
    this.rows = room.rows ?? GRID_ROWS;
    this.cols = room.cols ?? Math.max(GRID_COLS, Math.round(room.tiles.length / this.rows));
    this.worldWidth = this.cols * TILE_SIZE;
    this.worldHeight = this.rows * TILE_SIZE;
    this.tiles = [...room.tiles];
    this.initialCheckpointSnapshot = opts?.checkpointSnapshot ? { ...opts.checkpointSnapshot } : null;
    this.initialCheckpointSpawn =
      opts?.checkpointSpawn ??
      (this.initialCheckpointSnapshot
        ? { col: this.initialCheckpointSnapshot.col, row: this.initialCheckpointSnapshot.row }
        : null);
    this.activeCheckpoint = this.initialCheckpointSpawn ? { ...this.initialCheckpointSpawn } : null;
    this.activeCheckpointSnapshot = this.initialCheckpointSnapshot
      ? { ...this.initialCheckpointSnapshot }
      : null;
    this.preActivatedCheckpoints = opts?.activatedCheckpoints ?? new Set();
    this.player = this.createInitialPlayer();
    this.initEntities();
  }

  private findSpawnPoint(): { x: number; y: number } {
    if (this.initialCheckpointSpawn) {
      const inverted = this.initialCheckpointSnapshot?.gravityDir === -1;
      return {
        x: this.initialCheckpointSpawn.col * TILE_SIZE + (TILE_SIZE - PLAYER_W) * 0.5,
        y: inverted
          ? this.initialCheckpointSpawn.row * TILE_SIZE
          : (this.initialCheckpointSpawn.row + 1) * TILE_SIZE - PLAYER_H,
      };
    }
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        if (this.tiles[tileIndex(col, row, this.cols)] === Tile.START) {
          return {
            x: col * TILE_SIZE + (TILE_SIZE - PLAYER_W) * 0.5,
            y: (row + 1) * TILE_SIZE - PLAYER_H,
          };
        }
      }
    }
    return {
      x: TILE_SIZE + (TILE_SIZE - PLAYER_W) * 0.5,
      y: (this.rows - 2) * TILE_SIZE - PLAYER_H,
    };
  }

  private createInitialPlayer(): PlayerState {
    const spawn = this.findSpawnPoint();
    const snap = this.initialCheckpointSnapshot;
    const sizeMode: PlayerSizeMode = snap?.sizeMode ?? 'normal';
    const spec = PLAYER_SIZE_TABLE[sizeMode];
    const gravityDir: 1 | -1 = snap?.gravityDir ?? 1;
    const spawnCx = spawn.x + PLAYER_W * 0.5;
    const spawnX = spawnCx - spec.w * 0.5;
    const spawnY = gravityDir === 1 ? spawn.y + PLAYER_H - spec.h : spawn.y;
    const cpKey = this.initialCheckpointSpawn
      ? `${this.initialCheckpointSpawn.col},${this.initialCheckpointSpawn.row}`
      : null;
    const cpRefill = cpKey ? this.room.checkpointJumpRefills?.[cpKey] : undefined;
    const jumpsRemaining: number | null =
      snap?.jumpsRemaining !== undefined
        ? snap.jumpsRemaining
        : cpRefill !== undefined
          ? cpRefill
          : (this.room.jumpBudget ?? null);
    return {
      x: spawnX,
      y: spawnY,
      prevX: spawnX,
      prevY: spawnY,
      vx: 0,
      vy: 0,
      w: spec.w,
      h: spec.h,
      facing: 1,
      gravityDir,
      onGround: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      prevJumpHeld: false,
      controlLockTicks: 0,
      springLaunchTicks: 0,
      controlsReversed: snap?.controlsReversed ?? false,
      jumpScale: snap?.jumpScale ?? 1,
      speedScale: snap?.speedScale ?? 1,
      physicsModTicks: snap?.physicsModTicks ?? 0,
      jumpCount: 0,
      scaleX: 1,
      scaleY: 1,
      runCycle: 0,
      panic: false,
      panicTicks: 0,
      isCloaked: false,
      cloakGraceTicks: 0,
      smugTicks: 0,
      pinballCombo: 0,
      pinballFloatTicks: 0,
      pinballTrail: [],
      sizeMode,
      doorRejectCooldown: 0,
      sizeAnimScale: spec.visualScale,
      jumpsRemaining,
      jumpShrugTicks: 0,
      jumpShrugCooldown: 0,
      onIce: false,
      skidding: false,
      skidScrambling: false,
      skidTicks: 0,
      iceJumpCarry: false,
      statueFrozen: false,
      alive: true,
      won: false,
    };
  }

  private initEntities(): void {
    this.ghostFloors = [];
    this.runningDoors = [];
    this.ceilingSlams = [];
    this.delayedSpikes = [];
    this.gravityFlips = [];
    this.trollSprings = [];
    this.checkpoints = [];
    this.popWalls = [];
    this.fakeExits = [];
    this.sideSpikes = [];
    this.darts = [];
    this.reverseZones = [];
    this.movingChunks = [];
    this.cloakTiles = createOrderedCloakStates(this.room.cloaks);
    this.shrinkRings = [];
    this.tetherAnchors = createTetherAnchorStates(this.room.tethers);
    this.tetherScissors = createTetherScissorsStates(this.room.scissors);
    this.hyperBumpers = createHyperBumperStates(this.room.bumpers);
    this.sizeRays = createSizeRayStates(this.room.sizeRays);
    this.windFans = createWindFanStates(this.room.windFans);
    this.crackedFloors = createCrackedFloorStates(this.room.crackedFloors);
    this.jumpTokens = createJumpTokenStates(this.room.jumpTokens);
    this.playerHistory = [];
    this.shadowClones = createShadowCloneStates(this.room.shadowClones);
    this.iceTiles = createIceTileStates(this.room.iceTiles);
    this.curlingBlocks = createCurlingBlockStates(this.room.curlingBlocks);
    this.watcherDoll = createWatcherDollState(this.room.watcherDoll);
    this.decoySpikes = createDecoySpikeStates(this.room.decoySpikes, (c, r) =>
      getSpikeDir4(this.tiles, c, r, this.cols, this.rows),
    );
    this.smugRealSpikes = [];
    this.hudBlocks = [];
    this.detachedHudSlots.clear();
    this.ghostMap.clear();
    this.delayedSpikeMap.clear();
    this.ceilingSlamOriginMap.clear();
    this.popWallMap.clear();
    this.firedEvents.clear();

    let doorId = 0;
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const idx = tileIndex(col, row, this.cols);
        const t = this.tiles[idx];
        if (t === Tile.GHOST_FLOOR) {
          const gf: GhostFloorState = { col, row, phase: 'idle', ticks: 0 };
          this.ghostFloors.push(gf);
          this.ghostMap.set(idx, gf);
        } else if (t === Tile.RUNNING_EXIT) {
          const x = col * TILE_SIZE;
          const y = row * TILE_SIZE;
          this.runningDoors.push({
            id: doorId++,
            originCol: col,
            originRow: row,
            x,
            y,
            prevX: x,
            prevY: y,
            startX: x,
            startY: y,
            targetX: x,
            targetY: y,
            hopHeight: 0,
            facing: 1,
            ceilingMounted: isDoorCeilingMounted(this.tiles, col, row, this.cols, this.rows),
            phase: 'disguised',
            ticks: 0,
          });
        } else if (t === Tile.CEILING_SLAM) {
          const cs: CeilingSlamState = {
            col,
            row,
            x: col * TILE_SIZE,
            y: row * TILE_SIZE,
            prevY: row * TILE_SIZE,
            vy: 0,
            phase: 'idle',
            ticks: 0,
          };
          this.ceilingSlams.push(cs);
          this.ceilingSlamOriginMap.set(idx, cs);
        } else if (t === Tile.DELAYED_SPIKE) {
          const ds: DelayedSpikeState = {
            col,
            row,
            dir: getDelayedSpikeDir(this.tiles, col, row, this.cols, this.rows),
            phase: 'idle',
            ticks: 0,
          };
          this.delayedSpikes.push(ds);
          this.delayedSpikeMap.set(idx, ds);
        } else if (t === Tile.GRAVITY_FLIP) {
          this.gravityFlips.push({ col, row, cooldown: 0, pulseTicks: 0, occupied: false });
        } else if (t === Tile.TROLL_SPRING) {
          this.trollSprings.push({
            col,
            row,
            triggered: false,
            bounceTicks: 0,
            launchDir: -1,
          });
        } else if (t === Tile.CHECKPOINT) {
          const key = `${col},${row}`;
          this.checkpoints.push({
            col,
            row,
            activated: this.preActivatedCheckpoints.has(key),
            pulseTicks: 0,
          });
        } else if (t === Tile.POP_WALL) {
          const pw: PopWallState = { col, row, popped: false, popTicks: 0 };
          this.popWalls.push(pw);
          this.popWallMap.set(idx, pw);
        } else if (t === Tile.FAKE_EXIT) {
          this.fakeExits.push({
            col,
            row,
            ceilingMounted: isDoorCeilingMounted(this.tiles, col, row, this.cols, this.rows),
            phase: 'disguised',
            ticks: 0,
          });
        } else if (t === Tile.SIDE_SPIKE) {
          const leftAir = col - 1 >= 0 && this.tiles[tileIndex(col - 1, row, this.cols)] === Tile.EMPTY;
          const rightAir = col + 1 < this.cols && this.tiles[tileIndex(col + 1, row, this.cols)] === Tile.EMPTY;
          const fireDir: 1 | -1 = leftAir && !rightAir ? -1 : rightAir && !leftAir ? 1 : -1;
          this.sideSpikes.push({ col, row, fireDir, phase: 'idle', ticks: 0 });
        } else if (t === Tile.REVERSE_CONTROLS) {
          this.reverseZones.push({ col, row, cooldown: 0, pulseTicks: 0, occupied: false });
        }
      }
    }
  }

  isCellSolid(col: number, row: number): boolean {
    if (col < 0 || col >= this.cols) return true;
    if (row < 0) return false;
    if (row >= this.rows) return false;
    const idx = tileIndex(col, row, this.cols);
    const t = this.tiles[idx];
    if (t === Tile.SOLID || t === Tile.DELAYED_SPIKE || t === Tile.SIDE_SPIKE) return true;
    if (t === Tile.GHOST_FLOOR) {
      const gf = this.ghostMap.get(idx);
      return gf ? gf.phase !== 'gone' : true;
    }
    if (t === Tile.CEILING_SLAM) {
      const cs = this.ceilingSlamOriginMap.get(idx);
      return cs ? cs.phase === 'idle' || cs.phase === 'telling' : false;
    }
    if (t === Tile.POP_WALL) {
      const pw = this.popWallMap.get(idx);
      return pw ? pw.popped : false;
    }
    return false;
  }

  private isChunkTileSolid(t: TileType): boolean {
    return (
      t === Tile.SOLID ||
      t === Tile.DELAYED_SPIKE ||
      t === Tile.GHOST_FLOOR ||
      t === Tile.SIDE_SPIKE ||
      t === Tile.POP_WALL
    );
  }

  private getLandedAnvilBoxes(): CeilingSlamState[] {
    return this.ceilingSlams.filter((a) => a.phase === 'landed');
  }

  step(inputMask: number): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.status !== 'playing') return events;

    const p = this.player;
    // Snapshot previous tick positions for silky sub-frame render interpolation
    p.prevX = p.x;
    p.prevY = p.y;
    for (const cs of this.ceilingSlams) cs.prevY = cs.y;
    for (const rd of this.runningDoors) {
      rd.prevX = rd.x;
      rd.prevY = rd.y;
    }
    for (const ch of this.movingChunks) {
      ch.prevX = ch.x;
      ch.prevY = ch.y;
    }
    for (const d of this.darts) {
      d.prevX = d.x;
      d.prevY = d.y;
    }
    snapshotCloakTiles(this.cloakTiles);
    snapshotCurlingBlocks(this.curlingBlocks);
    snapshotHudBlocks(this.hudBlocks);
    snapshotShrinkRings(this.shrinkRings);
    snapshotTetherAnchors(this.tetherAnchors);
    snapshotShadowClones(this.shadowClones);

    this.tick++;
    if (!this.hasMoved && inputMask !== 0) {
      this.hasMoved = true;
    }
    if (this.hasMoved) {
      this.activeTicks++;
    }

    // Advance morphing/moving geometry chunks before player motion
    if (this.updateMovingChunks(events)) {
      p.panic = true;
      p.panicTicks = 20;
      return events;
    }

    const left = (inputMask & INPUT_LEFT) !== 0;
    const right = (inputMask & INPUT_RIGHT) !== 0;
    const jumpHeld = (inputMask & INPUT_JUMP) !== 0;
    const jumpJustPressed = jumpHeld && !p.prevJumpHeld;
    p.prevJumpHeld = jumpHeld;

    // 1. Update squash & stretch spring recovery
    p.scaleX += (1 - p.scaleX) * 0.3;
    p.scaleY += (1 - p.scaleY) * 0.3;

    // 2. Coyote & Jump Buffer timers
    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - FIXED_DT);
    }

    if (jumpJustPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - FIXED_DT);
    }

    if (p.controlLockTicks > 0) p.controlLockTicks--;
    if (p.springLaunchTicks > 0) p.springLaunchTicks--;
    if (p.panicTicks > 0) p.panicTicks--;
    if (p.smugTicks > 0) p.smugTicks--;
    if (p.physicsModTicks > 0) {
      p.physicsModTicks--;
      if (p.physicsModTicks === 0) {
        p.jumpScale = 1;
        p.speedScale = 1;
      }
    }

    if (p.doorRejectCooldown > 0) p.doorRejectCooldown--;
    if (p.jumpShrugTicks > 0) p.jumpShrugTicks--;
    if (p.jumpShrugCooldown > 0) p.jumpShrugCooldown--;
    const sizeSpec = PLAYER_SIZE_TABLE[p.sizeMode];
    p.sizeAnimScale += (sizeSpec.visualScale - p.sizeAnimScale) * 0.25;

    // 3. Snappy horizontal acceleration / turn / stop (respects Reverse Controls, Speed Scale, Size & Frictionless Ice!)
    p.onIce = evaluatePlayerOnIce({
      iceTiles: this.iceTiles,
      px: p.x,
      py: p.y,
      pw: p.w,
      ph: p.h,
      gravityDir: p.gravityDir,
      onGround: p.onGround,
      events,
    });
    const rawMoveDir = (right ? 1 : 0) - (left ? 1 : 0);
    const moveDir =
      p.controlLockTicks > 0 ? 0 : p.controlsReversed ? -rawMoveDir : rawMoveDir;
    if (p.onGround && !p.onIce) {
      p.iceJumpCarry = false;
    }
    const useIceSpeedCap = (p.onGround && p.onIce) || (!p.onGround && p.iceJumpCarry);
    const baseMaxSpeed = useIceSpeedCap ? ICE_MAX_RUN_SPEED : MAX_RUN_SPEED;
    const maxRunSpeed = baseMaxSpeed * p.speedScale * sizeSpec.speedMult;
    const groundAccel = p.onIce ? ICE_GROUND_ACCEL : GROUND_ACCEL;
    const groundTurnAccel = p.onIce
      ? Math.abs(p.vx) > 200
        ? ICE_GROUND_TURN_ACCEL * 0.72
        : ICE_GROUND_TURN_ACCEL
      : GROUND_TURN_ACCEL;
    const groundDecel = p.onIce ? ICE_GROUND_DECEL : GROUND_DECEL;
    if (moveDir !== 0) {
      p.facing = moveDir as 1 | -1;
      const reversing = p.vx !== 0 && Math.sign(p.vx) !== moveDir;
      const accel = p.onGround
        ? reversing
          ? groundTurnAccel
          : groundAccel
        : reversing
          ? AIR_TURN_ACCEL
          : AIR_ACCEL;
      p.vx += moveDir * accel * FIXED_DT;
      if (Math.abs(p.vx) > maxRunSpeed && p.springLaunchTicks === 0) {
        p.vx = Math.sign(p.vx) * maxRunSpeed;
      }
    } else if (p.controlLockTicks === 0) {
      const decel = p.onGround ? groundDecel : p.iceJumpCarry ? ICE_AIR_DECEL : AIR_DECEL;
      const stepDecel = decel * FIXED_DT;
      if (Math.abs(p.vx) <= stepDecel) {
        p.vx = 0;
      } else {
        p.vx -= Math.sign(p.vx) * stepDecel;
      }
    }
    p.skidding =
      p.onGround &&
      p.onIce &&
      Math.abs(p.vx) > 90 &&
      (moveDir === 0 || Math.sign(p.vx) !== moveDir);
    p.skidScrambling =
      p.onGround &&
      p.onIce &&
      Math.abs(p.vx) > 45 &&
      moveDir !== 0 &&
      Math.sign(p.vx) !== moveDir;
    if (p.skidding || p.skidScrambling) {
      p.skidTicks++;
      if (p.skidTicks % 3 === 1) {
        events.push({
          type: 'ice_skid',
          x: p.x + p.w * 0.5,
          y: p.gravityDir === 1 ? p.y + p.h : p.y,
          dir: (Math.sign(p.vx) || 1) as 1 | -1,
        });
      }
      if (p.skidScrambling || Math.abs(p.vx) > 220) {
        p.panic = true;
        p.panicTicks = Math.max(p.panicTicks, 12);
      }
    } else {
      p.skidTicks = 0;
    }

    // 3b. Bungee Tether 2-Phase Deterministic Elastic Physics (continuous reel-back + YOINK!! snap)
    applyTetherElasticPhysics(this.tetherAnchors, p, this.tick, events, moveDir);

    // 3c. Wall Wind Fan gusts (blasts tiny hero backward, gently nudges normal, ignored by giant/mega!)
    stepWindFans({
      fans: this.windFans,
      p,
      tick: this.tick,
      events,
    });

    // 4. Execute buffered jump (or trigger comedic Empty-Jump Shrug at <= 0 jumps!)
    const justPressedJump = jumpHeld && !p.prevJumpHeld;
    let jumpedThisTick = false;
    if (
      p.jumpsRemaining !== null &&
      p.jumpsRemaining <= 0 &&
      p.controlLockTicks === 0 &&
      (justPressedJump || p.jumpBufferTimer > 0)
    ) {
      p.jumpBufferTimer = 0;
      if (p.jumpShrugCooldown === 0) {
        p.jumpShrugTicks = 28;
        p.jumpShrugCooldown = 20;
        p.scaleX = 1.2;
        p.scaleY = 0.84;
        events.push({
          type: 'jump_empty',
          x: p.x + p.w * 0.5,
          y: p.y,
          inDebt: p.jumpsRemaining < 0,
        });
      }
    } else if (
      p.jumpBufferTimer > 0 &&
      p.coyoteTimer > 0 &&
      p.controlLockTicks === 0 &&
      (p.jumpsRemaining === null || p.jumpsRemaining > 0)
    ) {
      p.vy = -JUMP_SPEED * p.jumpScale * sizeSpec.jumpMult * p.gravityDir;
      p.iceJumpCarry = p.onIce;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.jumpCount++;
      jumpedThisTick = true;
      p.scaleX = 0.72;
      p.scaleY = 1.34;
      if (p.jumpsRemaining !== null) {
        p.jumpsRemaining--;
        events.push({
          type: 'jump_tax_spent',
          x: p.x + p.w * 0.5,
          y: p.y,
          remaining: p.jumpsRemaining,
        });
      }
      events.push({
        type: 'jump',
        x: p.x + p.w * 0.5,
        y: p.gravityDir === 1 ? p.y + p.h : p.y,
        flipped: p.gravityDir === -1,
      });
    }

    // 5. Asymmetric gravity: 1.55x heavier falling gravity than rising gravity!
    const movingAgainstGravity = p.vy * p.gravityDir < 0;
    let grav = FALL_GRAVITY;
    if (movingAgainstGravity) {
      grav = !jumpHeld && p.springLaunchTicks === 0 ? RELEASE_GRAVITY : RISE_GRAVITY;
    }
    if (p.pinballFloatTicks > 0) {
      grav *= 0.35; // Crisp arcade low-gravity pinball float trajectory!
    }
    p.vy += grav * p.gravityDir * FIXED_DT;
    if (p.gravityDir === 1 && p.vy > MAX_FALL_SPEED) p.vy = MAX_FALL_SPEED;
    if (p.gravityDir === -1 && p.vy < -MAX_FALL_SPEED) p.vy = -MAX_FALL_SPEED;

    // 6. Move & collide X
    const prevOnGround = p.onGround;
    p.x += p.vx * FIXED_DT;
    this.resolveHorizontalCollisions();

    // 7. Move & collide Y
    p.y += p.vy * FIXED_DT;
    p.onGround = false;
    this.resolveVerticalCollisions(prevOnGround, events);

    // 7b. Realistic Ice Landing Slide: landing on slippery ice with horizontal momentum carries into a slide!
    if (!prevOnGround && p.onGround) {
      const landedOnIce = evaluatePlayerOnIce({
        iceTiles: this.iceTiles,
        px: p.x,
        py: p.y,
        pw: p.w,
        ph: p.h,
        gravityDir: p.gravityDir,
        onGround: true,
        events,
      });
      p.onIce = landedOnIce;
      if (landedOnIce && Math.abs(p.vx) > 30) {
        const cap = ICE_MAX_RUN_SPEED * p.speedScale * sizeSpec.speedMult;
        const carrySpeed = Math.min(cap, Math.max(Math.abs(p.vx) * 1.12, 135));
        p.vx = Math.sign(p.vx) * carrySpeed;
        p.skidding = true;
        events.push({
          type: 'ice_skid',
          x: p.x + p.w * 0.5,
          y: p.gravityDir === 1 ? p.y + p.h : p.y,
          dir: (Math.sign(p.vx) || 1) as 1 | -1,
        });
      }
      if (!landedOnIce) {
        p.iceJumpCarry = false;
      }
    }

    if (p.onGround && Math.abs(p.vx) > 25) {
      p.runCycle += Math.abs(p.vx) * FIXED_DT * 0.09;
    } else {
      p.runCycle = 0;
    }

    // 8. Update all Lie Triggers, Checkpoints & Evil Director Room Events
    this.updateCheckpoints(events);
    this.updateGhostFloors(events);
    this.updateDelayedSpikes(events);
    this.updateCeilingSlams(events);
    this.updateRunningDoors(events);
    this.updateGravityFlips(events);
    this.updateTrollSprings(events);
    this.updatePopWalls(events);
    this.updateFakeExits(events);
    this.updateSideSpikesAndDarts(events);
    this.updateReverseZones(events);
    this.updateDirectorEvents(jumpedThisTick, events);
    this.updateCloakTiles(events);
    this.updateShrinkRings(events);
    stepTetherEntities({
      anchors: this.tetherAnchors,
      scissors: this.tetherScissors,
      p,
      tick: this.tick,
      events,
    });
    stepHyperBumpers({
      bumpers: this.hyperBumpers,
      p,
      events,
    });
    stepCrackedFloors({
      floors: this.crackedFloors,
      tiles: this.tiles,
      cols: this.cols,
      p,
      events,
      onTileMutated: () => {
        this.tileMutationVersion++;
      },
    });
    stepSizeRays({
      rays: this.sizeRays,
      p,
      applySize: (target, isSike, rx, ry) => {
        this.applyPlayerSize(target, isSike, rx, ry, events);
      },
    });
    stepJumpTokens({
      tokens: this.jumpTokens,
      p,
      events,
    });
    stepCurlingBlocks({
      blocks: this.curlingBlocks,
      tiles: this.tiles,
      cols: this.cols,
      rows: this.rows,
      worldWidth: this.worldWidth,
      events,
    });
    stepDecoySpikes({
      decoys: this.decoySpikes,
      hasMoved: this.hasMoved,
      px: p.x,
      py: p.y,
      pw: p.w,
      ph: p.h,
      events,
    });
    stepHudBlocks({
      blocks: this.hudBlocks,
      cols: this.cols,
      rows: this.rows,
      isCellSolid: (c, r) => this.isCellSolid(c, r),
      events,
    });
    const dollZapped = stepWatcherDoll({
      doll: this.watcherDoll,
      hasMoved: this.hasMoved,
      inputMask,
      playerX: p.x,
      playerY: p.y,
      playerW: p.w,
      playerH: p.h,
      isCloaked: p.isCloaked,
      events,
    });
    if (dollZapped) {
      p.statueFrozen = false;
      this.killPlayer('watcher_doll', events);
      p.panic = true;
      p.panicTicks = 22;
      return events;
    }
    p.statueFrozen = Boolean(
      this.watcherDoll?.freezeLocked && inputMask === 0 && p.alive && !p.won,
    );
    if (this.hasMoved) {
      const currentPose: PlayerPoseSnapshot = {
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        facing: p.facing,
        gravityDir: p.gravityDir,
        scaleX: p.scaleX,
        scaleY: p.scaleY,
      };
      this.playerHistory.push(currentPose);
      stepShadowClones({
        clones: this.shadowClones,
        playerHistory: this.playerHistory,
        playerPose: currentPose,
        inputMask,
        tiles: this.tiles,
        cols: this.cols,
        rows: this.rows,
        worldWidth: this.worldWidth,
        worldHeight: this.worldHeight,
        events,
      });
    }
    if (!p.alive) return events;

    // Trigger split-second O_O panic expression whenever ANY nearby trap activates!
    this.triggerPanicFromEvents(events);

    // 9. Check hazards & death
    if (this.checkHazards(events)) {
      p.panic = true;
      p.panicTicks = 20;
      return events;
    }

    // 10. Check Victory
    if (this.checkVictory(events)) {
      return events;
    }

    // 11. Compute live O_O panic state
    p.panic = p.panicTicks > 0 || this.computePanicState();

    return events;
  }

  private triggerPanicFromEvents(events: SimEvent[]): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    const panicRange = TILE_SIZE * 3.4;

    for (const ev of events) {
      let ex = pcx;
      let ey = pcy;
      let isTrap = false;
      if (ev.type === 'ghost_shake' || ev.type === 'ghost_vanish' || ev.type === 'spike_glint' || ev.type === 'spike_pop') {
        ex = ev.col * TILE_SIZE + TILE_SIZE * 0.5;
        ey = ev.row * TILE_SIZE + TILE_SIZE * 0.5;
        isTrap = true;
      } else if (
        ev.type === 'anvil_drop' ||
        ev.type === 'gravity_flip' ||
        ev.type === 'spring_boing' ||
        ev.type === 'pop_wall' ||
        ev.type === 'fake_exit_betray' ||
        ev.type === 'dart_fire' ||
        ev.type === 'controls_flip' ||
        ev.type === 'director_shift'
      ) {
        ex = ev.x;
        ey = ev.y;
        isTrap = true;
      } else if (ev.type === 'ring_spawn') {
        ex = ev.cx;
        ey = ev.cy;
        isTrap = true;
      } else if (ev.type === 'cloak_runaway' || ev.type === 'tether_runaway') {
        ex = ev.fromX;
        ey = ev.fromY;
        isTrap = true;
      } else if (ev.type === 'tether_snap' || ev.type === 'tether_dull') {
        ex = ev.x;
        ey = ev.y;
        isTrap = true;
      } else if (ev.type === 'door_scurry') {
        ex = ev.fromX;
        ey = ev.fromY;
        isTrap = true;
      }
      if (isTrap && Math.hypot(pcx - ex, pcy - ey) <= panicRange) {
        p.panicTicks = Math.max(p.panicTicks, 18);
      }
    }
  }

  private resolveHorizontalCollisions(): void {
    const p = this.player;
    const minRow = Math.floor((p.y + 1) / TILE_SIZE);
    const maxRow = Math.floor((p.y + p.h - 1) / TILE_SIZE);

    if (p.vx > 0) {
      const rightCol = Math.floor((p.x + p.w) / TILE_SIZE);
      for (let row = minRow; row <= maxRow; row++) {
        if (this.isCellSolid(rightCol, row)) {
          p.x = rightCol * TILE_SIZE - p.w;
          p.vx = 0;
          break;
        }
      }
    } else if (p.vx < 0) {
      const leftCol = Math.floor(p.x / TILE_SIZE);
      for (let row = minRow; row <= maxRow; row++) {
        if (this.isCellSolid(leftCol, row)) {
          p.x = (leftCol + 1) * TILE_SIZE;
          p.vx = 0;
          break;
        }
      }
    }

    for (const anvil of this.getLandedAnvilBoxes()) {
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, anvil.x, anvil.y, TILE_SIZE, TILE_SIZE)) {
        if (p.vx > 0) {
          p.x = anvil.x - p.w;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = anvil.x + TILE_SIZE;
          p.vx = 0;
        }
      }
    }

    for (const hb of this.hudBlocks) {
      if (hb.phase !== 'landed') continue;
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, hb.x, hb.y, hb.w, hb.h)) {
        if (p.vx > 0) {
          p.x = hb.x - p.w;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = hb.x + hb.w;
          p.vx = 0;
        }
      }
    }

    for (const ch of this.movingChunks) {
      for (const ct of ch.tiles) {
        if (!this.isChunkTileSolid(ct.tile)) continue;
        const bx = ch.x + ct.dx * TILE_SIZE;
        const by = ch.y + ct.dy * TILE_SIZE;
        if (this.rectsOverlap(p.x, p.y, p.w, p.h, bx, by, TILE_SIZE, TILE_SIZE)) {
          if (p.vx > 0) {
            p.x = bx - p.w;
            p.vx = 0;
          } else if (p.vx < 0) {
            p.x = bx + TILE_SIZE;
            p.vx = 0;
          }
        }
      }
    }

    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    } else if (p.x + p.w > this.worldWidth) {
      p.x = this.worldWidth - p.w;
      p.vx = 0;
    }
  }

  private resolveVerticalCollisions(prevOnGround: boolean, events: SimEvent[]): void {
    const p = this.player;
    const minCol = Math.floor((p.x + 1) / TILE_SIZE);
    const maxCol = Math.floor((p.x + p.w - 1) / TILE_SIZE);

    if (p.vy > 0) {
      const bottomRow = Math.floor((p.y + p.h) / TILE_SIZE);
      for (let col = minCol; col <= maxCol; col++) {
        if (this.isCellSolid(col, bottomRow)) {
          p.y = bottomRow * TILE_SIZE - p.h;
          const impactSpeed = Math.abs(p.vy);
          p.vy = 0;
          if (p.gravityDir === 1) {
            p.onGround = true;
            if (!prevOnGround && impactSpeed > 150) {
              p.scaleX = 1.3;
              p.scaleY = 0.72;
              events.push({ type: 'land', x: p.x + p.w * 0.5, y: p.y + p.h, flipped: false });
            }
          }
          break;
        }
      }
    } else if (p.vy < 0) {
      const topRow = Math.floor(p.y / TILE_SIZE);
      for (let col = minCol; col <= maxCol; col++) {
        if (this.isCellSolid(col, topRow)) {
          if (p.gravityDir === 1 && minCol !== maxCol) {
            const leftSolid = this.isCellSolid(minCol, topRow);
            const rightSolid = this.isCellSolid(maxCol, topRow);
            if (leftSolid && !rightSolid) {
              const overlap = (minCol + 1) * TILE_SIZE - p.x;
              if (overlap <= 6) {
                p.x += overlap;
                break;
              }
            } else if (rightSolid && !leftSolid) {
              const overlap = p.x + p.w - maxCol * TILE_SIZE;
              if (overlap <= 6) {
                p.x -= overlap;
                break;
              }
            }
          }
          p.y = (topRow + 1) * TILE_SIZE;
          const impactSpeed = Math.abs(p.vy);
          p.vy = 0;
          if (p.gravityDir === -1) {
            p.onGround = true;
            if (!prevOnGround && impactSpeed > 150) {
              p.scaleX = 1.3;
              p.scaleY = 0.72;
              events.push({ type: 'land', x: p.x + p.w * 0.5, y: p.y, flipped: true });
            }
          }
          break;
        }
      }
    }

    for (const anvil of this.getLandedAnvilBoxes()) {
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, anvil.x, anvil.y, TILE_SIZE, TILE_SIZE)) {
        if (p.vy > 0) {
          p.y = anvil.y - p.h;
          p.vy = 0;
          if (p.gravityDir === 1) p.onGround = true;
        } else if (p.vy < 0) {
          p.y = anvil.y + TILE_SIZE;
          p.vy = 0;
          if (p.gravityDir === -1) p.onGround = true;
        }
      }
    }

    for (const hb of this.hudBlocks) {
      if (hb.phase !== 'landed') continue;
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, hb.x, hb.y, hb.w, hb.h)) {
        if (p.vy >= 0) {
          p.y = hb.y - p.h;
          p.vy = 0;
          if (p.gravityDir === 1) p.onGround = true;
        } else if (p.vy < 0) {
          p.y = hb.y + hb.h;
          p.vy = 0;
          if (p.gravityDir === -1) p.onGround = true;
        }
      }
    }

    for (const ch of this.movingChunks) {
      for (const ct of ch.tiles) {
        if (!this.isChunkTileSolid(ct.tile)) continue;
        const bx = ch.x + ct.dx * TILE_SIZE;
        const by = ch.y + ct.dy * TILE_SIZE;
        if (this.rectsOverlap(p.x, p.y, p.w, p.h, bx, by, TILE_SIZE, TILE_SIZE)) {
          if (p.vy >= 0) {
            p.y = by - p.h;
            p.vy = 0;
            if (p.gravityDir === 1) p.onGround = true;
          } else {
            p.y = by + TILE_SIZE;
            p.vy = 0;
            if (p.gravityDir === -1) p.onGround = true;
          }
        }
      }
    }
  }

  private updateGhostFloors(events: SimEvent[]): void {
    if (!this.hasMoved) return;
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    for (const gf of this.ghostFloors) {
      if (gf.phase === 'gone') continue;

      if (gf.phase === 'idle') {
        const tx = gf.col * TILE_SIZE;
        const ty = gf.row * TILE_SIZE;
        const tcx = tx + TILE_SIZE * 0.5;
        const tcy = ty + TILE_SIZE * 0.5;

        const standingOn =
          p.x + p.w > tx + 2 &&
          p.x < tx + TILE_SIZE - 2 &&
          ((p.gravityDir === 1 && Math.abs(p.y + p.h - ty) <= 3) ||
            (p.gravityDir === -1 && Math.abs(p.y - (ty + TILE_SIZE)) <= 3));

        const approaching =
          Math.abs(pcx - tcx) <= TILE_SIZE * 0.92 && Math.abs(pcy - tcy) <= TILE_SIZE * 1.1;

        if (standingOn || approaching) {
          gf.phase = 'shaking';
          gf.ticks = 0;
          events.push({ type: 'ghost_shake', col: gf.col, row: gf.row });
        }
      } else if (gf.phase === 'shaking') {
        gf.ticks++;
        if (gf.ticks >= GHOST_VANISH_TICKS) {
          gf.phase = 'gone';
          events.push({ type: 'ghost_vanish', col: gf.col, row: gf.row });
        }
      }
    }
  }

  private updateDelayedSpikes(events: SimEvent[]): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;

    for (const ds of this.delayedSpikes) {
      if (ds.phase === 'extended') continue;

      if (ds.phase === 'idle') {
        const tx = ds.col * TILE_SIZE;
        const ty = ds.row * TILE_SIZE;
        const tcx = tx + TILE_SIZE * 0.5;

        let triggered = false;
        if (ds.dir === 'up') {
          const standingOn =
            p.x + p.w > tx + 2 &&
            p.x < tx + TILE_SIZE - 2 &&
            Math.abs(p.y + p.h - ty) <= 4;

          const nearAbove =
            Math.abs(pcx - tcx) <= TILE_SIZE * 0.9 &&
            p.y + p.h <= ty + 8 &&
            p.y + p.h >= ty - TILE_SIZE * 1.1;

          triggered = standingOn || nearAbove;
        } else {
          // Ceiling-mounted disguised delayed spike! Triggers as player approaches underneath/upward!
          const ceilingTouch =
            p.x + p.w > tx + 2 &&
            p.x < tx + TILE_SIZE - 2 &&
            Math.abs(p.y - (ty + TILE_SIZE)) <= 4;

          const risingUnder =
            Math.abs(pcx - tcx) <= TILE_SIZE * 1.1 &&
            p.y >= ty + TILE_SIZE - 6 &&
            p.y <= ty + TILE_SIZE * 3.8 &&
            (p.gravityDir === -1 || p.vy < -80);

          triggered = ceilingTouch || risingUnder;
        }

        if (triggered) {
          ds.phase = 'glinting';
          ds.ticks = 0;
          events.push({ type: 'spike_glint', col: ds.col, row: ds.row });
        }
      } else if (ds.phase === 'glinting') {
        ds.ticks++;
        if (ds.ticks >= DELAYED_SPIKE_GLINT_TICKS) {
          ds.phase = 'extended';
          events.push({ type: 'spike_pop', col: ds.col, row: ds.row });
        }
      }
    }
  }

  private updateCeilingSlams(events: SimEvent[]): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    for (const cs of this.ceilingSlams) {
      if (cs.phase === 'landed') continue;

      if (cs.phase === 'idle') {
        const acx = cs.x + TILE_SIZE * 0.5;
        const acy = cs.y + TILE_SIZE * 0.5;
        // 1.28-tile horizontal trigger paired with ~133ms wind-up catches rushers unless baited!
        if (Math.abs(pcx - acx) <= TILE_SIZE * 1.28 && pcy > acy) {
          const playerRow = Math.min(this.rows - 1, Math.floor(pcy / TILE_SIZE));
          let blocked = false;
          for (let r = cs.row + 1; r < playerRow; r++) {
            if (this.isCellSolid(cs.col, r)) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            cs.phase = 'telling';
            cs.ticks = 0;
            events.push({ type: 'anvil_drop', x: acx, y: acy });
          }
        }
      } else if (cs.phase === 'telling') {
        cs.ticks++;
        if (cs.ticks >= ANVIL_TELL_TICKS) {
          cs.phase = 'falling';
          cs.vy = 260;
        }
      } else if (cs.phase === 'falling') {
        cs.vy = Math.min(ANVIL_MAX_FALL, cs.vy + ANVIL_GRAVITY * FIXED_DT);
        cs.y += cs.vy * FIXED_DT;

        const bottomRow = Math.floor((cs.y + TILE_SIZE) / TILE_SIZE);
        if (bottomRow >= this.rows) {
          cs.y = (this.rows - 1) * TILE_SIZE;
          cs.vy = 0;
          cs.phase = 'landed';
          events.push({
            type: 'anvil_bonk',
            x: cs.x + TILE_SIZE * 0.5,
            y: cs.y + TILE_SIZE,
          });
        } else if (bottomRow > cs.row && this.isCellSolid(cs.col, bottomRow)) {
          cs.y = bottomRow * TILE_SIZE - TILE_SIZE;
          cs.vy = 0;
          cs.phase = 'landed';
          events.push({
            type: 'anvil_bonk',
            x: cs.x + TILE_SIZE * 0.5,
            y: cs.y + TILE_SIZE,
          });
        }
      }
    }
  }

  private findRunningDoorTarget(door: RunningDoorState, playerCenterX: number): {
    col: number;
    row: number;
    hopHeight: number;
  } {
    const startCol = door.originCol;
    const row = door.originRow;
    const playerOnLeft = playerCenterX <= door.x + TILE_SIZE * 0.5;
    const awayDir = playerOnLeft ? 1 : -1;
    const overDir = -awayDir;

    if (door.ceilingMounted) {
      const isSafeCeiling = (c: number): boolean => {
        if (c < 1 || c > this.cols - 2) return false;
        const t = this.tiles[tileIndex(c, row, this.cols)];
        if (t !== Tile.EMPTY && t !== Tile.START) return false;
        const above = this.tiles[tileIndex(c, row - 1, this.cols)];
        return above === Tile.SOLID || above === Tile.DELAYED_SPIKE;
      };
      for (const delta of [1, 2, -1, -2]) {
        const c = startCol + awayDir * delta;
        if (isSafeCeiling(c)) {
          return { col: c, row, hopHeight: -22 };
        }
      }
      return { col: startCol, row, hopHeight: -18 };
    }

    // Strictly require solid ground underneath (NEVER settle on a Ghost Floor!)
    const isSafeLanding = (c: number, r: number): boolean => {
      if (c < 1 || c > this.cols - 2 || r < 1 || r > this.rows - 2) return false;
      const t = this.tiles[tileIndex(c, r, this.cols)];
      if (t !== Tile.EMPTY && t !== Tile.START && t !== Tile.GRAVITY_FLIP) return false;
      const below = this.tiles[tileIndex(c, r + 1, this.cols)];
      return below === Tile.SOLID || below === Tile.DELAYED_SPIKE;
    };

    // 1. Try sprinting 3-4 tiles away in open space
    for (const dist of [4, 3]) {
      const c = startCol + awayDir * dist;
      if (isSafeLanding(c, row)) {
        return { col: c, row, hopHeight: 34 };
      }
    }

    // 2. Cornered! Bolt dramatically PAST the player into a solid far corner
    for (const dist of [8, 7, 6, 5, 4, 3]) {
      const c = startCol + overDir * dist;
      if (isSafeLanding(c, row)) {
        return { col: c, row, hopHeight: 68 };
      }
    }

    // 3. Fallback: 2 tiles or 1 tile
    for (const dist of [2, 1]) {
      if (isSafeLanding(startCol + awayDir * dist, row)) {
        return { col: startCol + awayDir * dist, row, hopHeight: 26 };
      }
      if (isSafeLanding(startCol + overDir * dist, row)) {
        return { col: startCol + overDir * dist, row, hopHeight: 56 };
      }
    }
    return { col: startCol, row, hopHeight: 46 };
  }

  private updateRunningDoors(events: SimEvent[]): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    for (const door of this.runningDoors) {
      if (door.phase === 'disguised') {
        const dcx = door.x + TILE_SIZE * 0.5;
        const dcy = door.y + TILE_SIZE * 0.5;
        const dist = Math.hypot(pcx - dcx, pcy - dcy);
        if (dist <= TILE_SIZE * 1.85) {
          const target = this.findRunningDoorTarget(door, pcx);
          door.startX = door.x;
          door.startY = door.y;
          door.targetX = target.col * TILE_SIZE;
          door.targetY = target.row * TILE_SIZE;
          door.hopHeight = target.hopHeight;
          door.facing = door.targetX >= door.startX ? 1 : -1;
          door.phase = 'scurrying';
          door.ticks = 0;
          events.push({
            type: 'door_scurry',
            fromX: dcx,
            fromY: dcy,
            toX: door.targetX + TILE_SIZE * 0.5,
            toY: door.targetY + TILE_SIZE * 0.5,
          });
        }
      } else if (door.phase === 'scurrying') {
        door.ticks++;
        const progress = Math.min(1, door.ticks / RUNNING_DOOR_SCURRY_TICKS);
        const eased =
          progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        door.x = door.startX + (door.targetX - door.startX) * eased;

        const baseY = door.startY + (door.targetY - door.startY) * eased;
        if (door.ceilingMounted) {
          const arc = Math.sin(progress * Math.PI) * door.hopHeight;
          door.y = baseY - arc;
        } else {
          // Cheeky bouncy multi-hop sprint with an extra springy vault when crossing a spike pit!
          const curCol = Math.max(
            0,
            Math.min(this.cols - 1, Math.floor((door.x + TILE_SIZE * 0.5) / TILE_SIZE)),
          );
          const curRow = door.originRow;
          const overPit =
            curRow + 1 < this.rows &&
            this.tiles[tileIndex(curCol, curRow + 1, this.cols)] === Tile.EMPTY;
          const overObstacle = this.tiles[tileIndex(curCol, curRow, this.cols)] === Tile.SOLID;
          const mainArc = Math.sin(progress * Math.PI) * (door.hopHeight * 0.58);
          const scurryBounce = Math.abs(Math.sin(progress * Math.PI * 3)) * (overPit || overObstacle ? 34 : 18);
          door.y = baseY - (mainArc + scurryBounce);
        }

        if (door.ticks >= RUNNING_DOOR_SCURRY_TICKS) {
          door.x = door.targetX;
          door.y = door.targetY;
          door.phase = 'settled';
        }
      }
    }
  }

  private updateGravityFlips(events: SimEvent[]): void {
    const p = this.player;
    for (const gf of this.gravityFlips) {
      if (gf.cooldown > 0) gf.cooldown--;
      if (gf.pulseTicks > 0) gf.pulseTicks--;

      const tx = gf.col * TILE_SIZE + 5;
      const ty = gf.row * TILE_SIZE + 5;
      const tw = TILE_SIZE - 10;
      const th = TILE_SIZE - 10;

      const overlapping = this.rectsOverlap(p.x, p.y, p.w, p.h, tx, ty, tw, th);
      if (overlapping) {
        if (!gf.occupied && gf.cooldown === 0) {
          gf.occupied = true;
          p.gravityDir = p.gravityDir === 1 ? -1 : 1;
          p.vy = p.gravityDir * 240; // Punchy instant gravity yank!
          p.onGround = false;
          p.coyoteTimer = 0;
          p.scaleX = 0.7;
          p.scaleY = 1.32;
          gf.cooldown = GRAVITY_FLIP_COOLDOWN;
          gf.pulseTicks = 24;
          events.push({
            type: 'gravity_flip',
            x: gf.col * TILE_SIZE + TILE_SIZE * 0.5,
            y: gf.row * TILE_SIZE + TILE_SIZE * 0.5,
            toInverted: p.gravityDir === -1,
          });
        }
      } else {
        gf.occupied = false;
      }
    }
  }

  private updateTrollSprings(events: SimEvent[]): void {
    const p = this.player;
    for (const ts of this.trollSprings) {
      if (ts.bounceTicks > 0) ts.bounceTicks--;

      const tx = ts.col * TILE_SIZE + 6;
      const ty = ts.row * TILE_SIZE + 10;
      const tw = TILE_SIZE - 12;
      const th = TILE_SIZE - 10;

      if (ts.bounceTicks === 0 && this.rectsOverlap(p.x, p.y, p.w, p.h, tx, ty, tw, th)) {
        const approachDir: 1 | -1 =
          Math.abs(p.vx) > 20 ? (p.vx > 0 ? 1 : -1) : p.facing;
        const launchDir = (-approachDir) as 1 | -1;

        ts.triggered = true;
        ts.bounceTicks = 22;
        ts.launchDir = launchDir;

        // Tuned for heavier 1.55x fall gravity: flings player cleanly 2-3 tiles backward!
        p.vx = launchDir * 440;
        p.vy = -370 * p.gravityDir;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.controlLockTicks = SPRING_CONTROL_LOCK_TICKS;
        p.springLaunchTicks = 20;
        p.scaleX = 0.64;
        p.scaleY = 1.42;

        events.push({
          type: 'spring_boing',
          x: ts.col * TILE_SIZE + TILE_SIZE * 0.5,
          y: ts.row * TILE_SIZE + TILE_SIZE * 0.6,
          dir: launchDir,
        });
      }
    }
  }

  private updateMovingChunks(events: SimEvent[]): boolean {
    const p = this.player;
    for (const ch of this.movingChunks) {
      if (ch.done) continue;

      if (ch.pauseRemaining > 0) {
        ch.pauseRemaining--;
        continue;
      }

      const seg = ch.segments[ch.segmentIndex];
      if (!seg) {
        ch.done = true;
        continue;
      }

      const segFromX = ch.segmentDir === 1 ? seg.fromX : seg.toX;
      const segFromY = ch.segmentDir === 1 ? seg.fromY : seg.toY;
      const segToX = ch.segmentDir === 1 ? seg.toX : seg.fromX;
      const segToY = ch.segmentDir === 1 ? seg.toY : seg.fromY;

      ch.ticks++;
      const progress = Math.min(1, ch.ticks / Math.max(1, seg.durationTicks));
      const eased = applyShiftEasing(progress, ch.easing);
      ch.x = segFromX + (segToX - segFromX) * eased;
      ch.y = segFromY + (segToY - segFromY) * eased;

      if (ch.ticks >= seg.durationTicks) {
        ch.x = segToX;
        ch.y = segToY;
        ch.ticks = 0;

        if (ch.segmentDir === 1) {
          if (ch.segmentIndex < ch.segments.length - 1) {
            ch.pauseRemaining = seg.pauseTicks;
            ch.segmentIndex++;
          } else if (ch.loop === 'pingpong') {
            ch.pauseRemaining = seg.pauseTicks;
            ch.segmentDir = -1;
          } else {
            ch.done = true;
          }
        } else {
          if (ch.segmentIndex > 0) {
            ch.pauseRemaining = ch.segments[ch.segmentIndex - 1].pauseTicks;
            ch.segmentIndex--;
          } else {
            ch.pauseRemaining = ch.segments[0].pauseTicks;
            ch.segmentDir = 1;
          }
        }
      }

      const deltaX = ch.x - ch.prevX;
      const deltaY = ch.y - ch.prevY;

      // Carry player if standing on top of any solid tile in the chunk
      let carried = false;
      for (const ct of ch.tiles) {
        if (!this.isChunkTileSolid(ct.tile)) continue;
        const prevBx = ch.prevX + ct.dx * TILE_SIZE;
        const prevBy = ch.prevY + ct.dy * TILE_SIZE;
        const standingOn =
          p.x + p.w > prevBx + 2 &&
          p.x < prevBx + TILE_SIZE - 2 &&
          ((p.gravityDir === 1 && Math.abs(p.y + p.h - prevBy) <= 3.5) ||
            (p.gravityDir === -1 && Math.abs(p.y - (prevBy + TILE_SIZE)) <= 3.5));
        if (standingOn) {
          if (deltaX !== 0) {
            p.x += deltaX;
            const minRow = Math.floor((p.y + 1) / TILE_SIZE);
            const maxRow = Math.floor((p.y + p.h - 1) / TILE_SIZE);
            if (deltaX > 0) {
              const rightCol = Math.floor((p.x + p.w) / TILE_SIZE);
              for (let r = minRow; r <= maxRow; r++) {
                if (this.isCellSolid(rightCol, r)) {
                  p.x = rightCol * TILE_SIZE - p.w;
                  break;
                }
              }
            } else {
              const leftCol = Math.floor(p.x / TILE_SIZE);
              for (let r = minRow; r <= maxRow; r++) {
                if (this.isCellSolid(leftCol, r)) {
                  p.x = (leftCol + 1) * TILE_SIZE;
                  break;
                }
              }
            }
          }
          if (deltaY !== 0) {
            p.y += deltaY;
            const minCol = Math.floor((p.x + 1) / TILE_SIZE);
            const maxCol = Math.floor((p.x + p.w - 1) / TILE_SIZE);
            if (deltaY > 0) {
              const bottomRow = Math.floor((p.y + p.h) / TILE_SIZE);
              for (let c = minCol; c <= maxCol; c++) {
                if (this.isCellSolid(c, bottomRow)) {
                  p.y = bottomRow * TILE_SIZE - p.h;
                  break;
                }
              }
            } else {
              const topRow = Math.floor(p.y / TILE_SIZE);
              for (let c = minCol; c <= maxCol; c++) {
                if (this.isCellSolid(c, topRow)) {
                  p.y = (topRow + 1) * TILE_SIZE;
                  break;
                }
              }
            }
          }
          carried = true;
          break;
        }
      }

      // Push player if moving wall/ceiling slides into them; crush if squeezed into static solid!
      if (!carried) {
        for (const ct of ch.tiles) {
          if (!this.isChunkTileSolid(ct.tile)) continue;
          const bx = ch.x + ct.dx * TILE_SIZE;
          const by = ch.y + ct.dy * TILE_SIZE;
          if (this.rectsOverlap(p.x, p.y, p.w, p.h, bx, by, TILE_SIZE, TILE_SIZE)) {
            if (Math.abs(deltaX) >= Math.abs(deltaY)) {
              p.x = deltaX >= 0 ? bx + TILE_SIZE : bx - p.w;
            } else {
              p.y = deltaY >= 0 ? by + TILE_SIZE : by - p.h;
            }
            if (ch.crushPlayer && this.isPlayerInsideSolidOrOtherChunk(ch.id)) {
              this.killPlayer('crush', events);
              return true;
            }
          }
        }
      }
    }
    return false;
  }

  private isPlayerInsideSolidOrOtherChunk(excludeChunkId?: string): boolean {
    const p = this.player;
    const minCol = Math.floor((p.x + 3) / TILE_SIZE);
    const maxCol = Math.floor((p.x + p.w - 3) / TILE_SIZE);
    const minRow = Math.floor((p.y + 3) / TILE_SIZE);
    const maxRow = Math.floor((p.y + p.h - 3) / TILE_SIZE);
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (this.isCellSolid(c, r)) return true;
      }
    }
    for (const other of this.movingChunks) {
      if (excludeChunkId !== undefined && other.id === excludeChunkId) continue;
      for (const oct of other.tiles) {
        if (!this.isChunkTileSolid(oct.tile)) continue;
        const obx = other.x + oct.dx * TILE_SIZE;
        const oby = other.y + oct.dy * TILE_SIZE;
        if (
          this.rectsOverlap(
            p.x + 3,
            p.y + 3,
            p.w - 6,
            p.h - 6,
            obx,
            oby,
            TILE_SIZE,
            TILE_SIZE,
          )
        ) {
          return true;
        }
      }
    }
    return false;
  }

  private updateCheckpoints(events: SimEvent[]): void {
    const p = this.player;
    for (const cp of this.checkpoints) {
      if (cp.pulseTicks > 0) cp.pulseTicks--;
      if (cp.activated) continue;
      const tx = cp.col * TILE_SIZE + 6;
      const ty = cp.row * TILE_SIZE + 6;
      if (this.rectsOverlap(p.x, p.y, p.w, p.h, tx, ty, TILE_SIZE - 12, TILE_SIZE - 6)) {
        cp.activated = true;
        cp.pulseTicks = 28;
        const cpRefill = this.room.checkpointJumpRefills?.[`${cp.col},${cp.row}`];
        if (cpRefill !== undefined) {
          // Never take away saved jumps! Guarantee at least cpRefill jumps for the next section.
          p.jumpsRemaining =
            p.jumpsRemaining === null ? cpRefill : Math.max(p.jumpsRemaining, cpRefill);
        }
        const snapshot: CheckpointSnapshot = {
          col: cp.col,
          row: cp.row,
          controlsReversed: p.controlsReversed,
          gravityDir: p.gravityDir,
          jumpScale: p.jumpScale,
          speedScale: p.speedScale,
          physicsModTicks: p.physicsModTicks,
          sizeMode: p.sizeMode,
          jumpsRemaining: p.jumpsRemaining,
        };
        this.activeCheckpoint = { col: cp.col, row: cp.row };
        this.activeCheckpointSnapshot = snapshot;
        events.push({
          type: 'checkpoint',
          col: cp.col,
          row: cp.row,
          x: cp.col * TILE_SIZE + TILE_SIZE * 0.5,
          y: cp.row * TILE_SIZE + TILE_SIZE * 0.4,
          snapshot,
        });
      }
    }
  }

  private updatePopWalls(events: SimEvent[]): void {
    if (!this.hasMoved) return;
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    for (const pw of this.popWalls) {
      if (pw.popped) {
        if (pw.popTicks < 30) pw.popTicks++;
        continue;
      }
      const bx = pw.col * TILE_SIZE;
      const by = pw.row * TILE_SIZE;
      // Never pop while the player is already overlapping inside the brick!
      if (this.rectsOverlap(p.x + 1, p.y + 1, p.w - 2, p.h - 2, bx, by, TILE_SIZE, TILE_SIZE)) {
        continue;
      }

      const bcx = bx + TILE_SIZE * 0.5;
      const bcy = by + TILE_SIZE * 0.5;
      const dx = Math.abs(pcx - bcx);
      const dy = pcy - bcy;

      // Bonk mid-air jumpers rising under it OR surprise runners approaching right in front of it!
      const risingUnder =
        !p.onGround &&
        p.vy * p.gravityDir < 0 &&
        dx <= TILE_SIZE * 0.85 &&
        Math.abs(dy) <= TILE_SIZE * 1.45;
      const closeApproach =
        dx <= TILE_SIZE * 1.15 && Math.abs(dy) <= TILE_SIZE * 0.65;

      if (risingUnder || closeApproach) {
        pw.popped = true;
        pw.popTicks = 0;
        this.tileMutationVersion++;
        events.push({
          type: 'pop_wall',
          col: pw.col,
          row: pw.row,
          x: bcx,
          y: bcy,
        });
      }
    }
  }

  private updateFakeExits(events: SimEvent[]): void {
    const p = this.player;
    for (const fe of this.fakeExits) {
      const dx = fe.col * TILE_SIZE + 8;
      const dy = fe.row * TILE_SIZE + 4;
      if (fe.phase === 'disguised') {
        if (this.rectsOverlap(p.x, p.y, p.w, p.h, dx, dy, TILE_SIZE - 16, TILE_SIZE - 4)) {
          fe.phase = 'teasing';
          fe.ticks = 0;
          events.push({
            type: 'fake_exit_tease',
            x: fe.col * TILE_SIZE + TILE_SIZE * 0.5,
            y: fe.row * TILE_SIZE + TILE_SIZE * 0.5,
          });
        }
      } else if (fe.phase === 'teasing') {
        fe.ticks++;
        if (fe.ticks >= FAKE_EXIT_TEASE_TICKS) {
          fe.phase = 'betrayed';
          fe.ticks = 0;
          // Drop the floor directly beneath the fake exit if it's solid/ghost!
          const belowRow = fe.row + 1;
          if (belowRow < this.rows) {
            const belowIdx = tileIndex(fe.col, belowRow, this.cols);
            const belowTile = this.tiles[belowIdx];
            if (belowTile === Tile.SOLID || belowTile === Tile.GHOST_FLOOR) {
              this.tiles[belowIdx] = Tile.EMPTY;
              this.tileMutationVersion++;
            }
          }
          events.push({
            type: 'fake_exit_betray',
            col: fe.col,
            row: fe.row,
            x: fe.col * TILE_SIZE + TILE_SIZE * 0.5,
            y: fe.row * TILE_SIZE + TILE_SIZE * 0.5,
          });
        }
      } else {
        fe.ticks++;
      }
    }
  }

  private updateSideSpikesAndDarts(events: SimEvent[]): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    for (const ss of this.sideSpikes) {
      const scx = ss.col * TILE_SIZE + TILE_SIZE * 0.5;
      const scy = ss.row * TILE_SIZE + TILE_SIZE * 0.5;
      if (ss.phase === 'idle') {
        if (!this.hasMoved) continue;
        const leftOpen = ss.col - 1 >= 0 && !this.isCellSolid(ss.col - 1, ss.row);
        const rightOpen = ss.col + 1 < this.cols && !this.isCellSolid(ss.col + 1, ss.row);
        if (!leftOpen && !rightOpen) continue;

        const dirToPlayer: 1 | -1 = pcx >= scx ? 1 : -1;
        const canShootPlayer = dirToPlayer === 1 ? rightOpen : leftOpen;
        if (
          canShootPlayer &&
          Math.abs(pcy - scy) <= TILE_SIZE * 0.85 &&
          Math.abs(pcx - scx) <= TILE_SIZE * 11
        ) {
          ss.fireDir = dirToPlayer;
          ss.phase = 'glinting';
          ss.ticks = 0;
          events.push({ type: 'dart_glint', col: ss.col, row: ss.row });
        }
      } else if (ss.phase === 'glinting') {
        ss.ticks++;
        if (ss.ticks >= SIDE_SPIKE_GLINT_TICKS) {
          ss.phase = 'cooldown';
          ss.ticks = 0;
          const startX = ss.fireDir === 1 ? (ss.col + 1) * TILE_SIZE : ss.col * TILE_SIZE - 26;
          const startY = ss.row * TILE_SIZE + TILE_SIZE * 0.5 - 7;
          this.darts.push({
            x: startX,
            y: startY,
            prevX: startX,
            prevY: startY,
            vx: ss.fireDir * DART_SPEED,
            dir: ss.fireDir,
            active: true,
            originCol: ss.col,
            originRow: ss.row,
          });
          if (this.darts.length > 24) {
            this.darts = this.darts.filter((d) => d.active);
          }
          events.push({
            type: 'dart_fire',
            x: startX + 13,
            y: startY + 7,
            dir: ss.fireDir,
          });
        }
      } else if (ss.phase === 'cooldown') {
        ss.ticks++;
        if (ss.ticks >= SIDE_SPIKE_FIRE_INTERVAL_TICKS) {
          ss.phase = 'glinting';
          ss.ticks = 0;
          events.push({ type: 'dart_glint', col: ss.col, row: ss.row });
        }
      }
    }

    for (const d of this.darts) {
      if (!d.active) continue;
      d.x += d.vx * FIXED_DT;
      const tipX = d.dir === 1 ? d.x + 26 : d.x;
      const tipCol = Math.floor(tipX / TILE_SIZE);
      const tipRow = Math.floor((d.y + 7) / TILE_SIZE);
      if (tipCol < 0 || tipCol >= this.cols || this.isCellSolid(tipCol, tipRow)) {
        d.active = false;
      }
    }
  }

  private updateReverseZones(events: SimEvent[]): void {
    const p = this.player;
    for (const rz of this.reverseZones) {
      if (rz.cooldown > 0) rz.cooldown--;
      if (rz.pulseTicks > 0) rz.pulseTicks--;

      const tx = rz.col * TILE_SIZE + 5;
      const ty = rz.row * TILE_SIZE + 5;
      const overlapping = this.rectsOverlap(
        p.x,
        p.y,
        p.w,
        p.h,
        tx,
        ty,
        TILE_SIZE - 10,
        TILE_SIZE - 10,
      );
      if (overlapping) {
        if (!rz.occupied && rz.cooldown === 0) {
          rz.occupied = true;
          p.controlsReversed = !p.controlsReversed;
          rz.cooldown = REVERSE_CONTROLS_COOLDOWN;
          rz.pulseTicks = 26;
          events.push({
            type: 'controls_flip',
            x: rz.col * TILE_SIZE + TILE_SIZE * 0.5,
            y: rz.row * TILE_SIZE + TILE_SIZE * 0.5,
            reversed: p.controlsReversed,
          });
        }
      } else {
        rz.occupied = false;
      }
    }
  }

  private updateDirectorEvents(jumpedThisTick: boolean, events: SimEvent[]): void {
    const roomEvents = this.room.events;
    if (!roomEvents || roomEvents.length === 0) return;

    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    const pCol = Math.floor(pcx / TILE_SIZE);

    for (const ev of roomEvents) {
      if (this.firedEvents.has(ev.id)) continue;

      let triggered = false;
      const tr = ev.trigger;
      if (tr.type === 'enter_zone') {
        const minX = tr.minCol * TILE_SIZE;
        const maxX = (tr.maxCol + 1) * TILE_SIZE;
        const minY = (tr.minRow ?? 0) * TILE_SIZE;
        const maxY = ((tr.maxRow ?? this.rows - 1) + 1) * TILE_SIZE;
        triggered = pcx >= minX && pcx <= maxX && pcy >= minY && pcy <= maxY;
      } else if (tr.type === 'on_jump') {
        if (jumpedThisTick) {
          const countOk = tr.count === undefined || p.jumpCount >= tr.count;
          const minOk = tr.minCol === undefined || pCol >= tr.minCol;
          const maxOk = tr.maxCol === undefined || pCol <= tr.maxCol;
          triggered = countOk && minOk && maxOk;
        }
      } else if (tr.type === 'after_event') {
        const prevTick = this.firedEvents.get(tr.eventId);
        if (prevTick !== undefined && this.tick - prevTick >= tr.delayTicks) {
          triggered = true;
        }
      }

      if (triggered) {
        this.firedEvents.set(ev.id, this.tick);
        this.applyRoomEventAction(ev, events);
      }
    }
  }

  private applyRoomEventAction(ev: RoomEvent, events: SimEvent[]): void {
    const act = ev.action;
    const p = this.player;
    if (act.type === 'shift_rect') {
      const captured: MovingChunkTile[] = [];
      const toClear: number[] = [];
      // Pass 1: Read all tiles & capture oriented spike directions BEFORE clearing any cells!
      for (let dy = 0; dy < act.h; dy++) {
        for (let dx = 0; dx < act.w; dx++) {
          const c = act.col + dx;
          const r = act.row + dy;
          if (!isInBounds(c, r, this.cols, this.rows)) continue;
          const idx = tileIndex(c, r, this.cols);
          const t = this.tiles[idx];
          if (t !== Tile.EMPTY) {
            const spikeDir =
              t === Tile.SPIKE
                ? getSpikeDir4(this.tiles, c, r, this.cols, this.rows)
                : undefined;
            captured.push({ dx, dy, tile: t, spikeDir });
            toClear.push(idx);
          }
        }
      }
      // Pass 2: Clear captured cells from static grid
      for (const idx of toClear) {
        this.tiles[idx] = Tile.EMPTY;
      }
      if (captured.length > 0) {
        const startX = act.col * TILE_SIZE;
        const startY = act.row * TILE_SIZE;
        const segments: MovingChunkSegment[] = [];
        if (act.waypoints && act.waypoints.length > 0) {
          let prevX = startX;
          let prevY = startY;
          for (const wp of act.waypoints) {
            const nextX = (act.col + wp.dxCols) * TILE_SIZE;
            const nextY = (act.row + (wp.dyRows ?? 0)) * TILE_SIZE;
            segments.push({
              fromX: prevX,
              fromY: prevY,
              toX: nextX,
              toY: nextY,
              durationTicks: Math.max(1, wp.durationTicks),
              pauseTicks: Math.max(0, wp.pauseTicks ?? 0),
            });
            prevX = nextX;
            prevY = nextY;
          }
        } else {
          segments.push({
            fromX: startX,
            fromY: startY,
            toX: (act.col + act.dxCols) * TILE_SIZE,
            toY: (act.row + (act.dyRows ?? 0)) * TILE_SIZE,
            durationTicks: Math.max(1, act.durationTicks),
            pauseTicks: 0,
          });
        }
        const finalSeg = segments[segments.length - 1];
        this.movingChunks.push({
          id: ev.id,
          tiles: captured,
          w: act.w,
          h: act.h,
          startX,
          startY,
          x: startX,
          y: startY,
          prevX: startX,
          prevY: startY,
          targetX: finalSeg.toX,
          targetY: finalSeg.toY,
          ticks: 0,
          durationTicks: segments[0].durationTicks,
          easing: act.easing ?? 'easeOut',
          loop: act.loop ?? 'once',
          segments,
          segmentIndex: 0,
          segmentDir: 1,
          pauseRemaining: 0,
          done: false,
          crushPlayer: Boolean(act.crushPlayer),
        });
        this.tileMutationVersion++;
        events.push({
          type: 'director_shift',
          x: startX + act.w * TILE_SIZE * 0.5,
          y: startY + act.h * TILE_SIZE * 0.5,
          label: act.label,
        });
      }
    } else if (act.type === 'spawn_tiles') {
      let cx = p.x + p.w * 0.5;
      let cy = p.y + p.h * 0.5;
      for (const cell of act.cells) {
        if (!isInBounds(cell.col, cell.row, this.cols, this.rows)) continue;
        const idx = tileIndex(cell.col, cell.row, this.cols);
        this.tiles[idx] = cell.tile;
        cx = cell.col * TILE_SIZE + TILE_SIZE * 0.5;
        cy = cell.row * TILE_SIZE + TILE_SIZE * 0.5;
      }
      this.tileMutationVersion++;
      events.push({ type: 'director_shift', x: cx, y: cy, label: act.label });
    } else if (act.type === 'erase_tiles') {
      let cx = p.x + p.w * 0.5;
      let cy = p.y + p.h * 0.5;
      for (const cell of act.cells) {
        if (!isInBounds(cell.col, cell.row, this.cols, this.rows)) continue;
        const idx = tileIndex(cell.col, cell.row, this.cols);
        this.tiles[idx] = Tile.EMPTY;
        cx = cell.col * TILE_SIZE + TILE_SIZE * 0.5;
        cy = cell.row * TILE_SIZE + TILE_SIZE * 0.5;
      }
      this.tileMutationVersion++;
      events.push({ type: 'director_shift', x: cx, y: cy, label: act.label });
    } else if (act.type === 'mod_physics') {
      if (act.jumpScale !== undefined) p.jumpScale = act.jumpScale;
      if (act.speedScale !== undefined) p.speedScale = act.speedScale;
      if (act.reverseControls !== undefined) {
        p.controlsReversed = act.reverseControls;
        events.push({
          type: 'controls_flip',
          x: p.x + p.w * 0.5,
          y: p.y + p.h * 0.5,
          reversed: p.controlsReversed,
        });
      }
      if (act.durationTicks && act.durationTicks > 0) {
        p.physicsModTicks = act.durationTicks;
      }
      if (act.label) {
        events.push({
          type: 'physics_mod',
          x: p.x + p.w * 0.5,
          y: p.y,
          label: act.label,
        });
      }
    } else if (act.type === 'teleport_exit') {
      if (isInBounds(act.fromCol, act.fromRow, this.cols, this.rows)) {
        const fromIdx = tileIndex(act.fromCol, act.fromRow, this.cols);
        if (this.tiles[fromIdx] === Tile.EXIT || this.tiles[fromIdx] === Tile.FAKE_EXIT) {
          this.tiles[fromIdx] = Tile.EMPTY;
        }
      }
      if (isInBounds(act.toCol, act.toRow, this.cols, this.rows)) {
        this.tiles[tileIndex(act.toCol, act.toRow, this.cols)] = Tile.EXIT;
      }
      this.tileMutationVersion++;
      events.push({
        type: 'director_shift',
        x: act.toCol * TILE_SIZE + TILE_SIZE * 0.5,
        y: act.toRow * TILE_SIZE + TILE_SIZE * 0.5,
        label: act.label ?? 'OVER HERE!',
      });
    } else if (act.type === 'spawn_shrink_ring') {
      const ring = createShrinkRingState({
        id: ev.id,
        centerCol: act.centerCol,
        centerRow: act.centerRow,
        startRadiusPx: act.startRadiusPx,
        durationTicks: act.durationTicks,
        spikeDepthPx: act.spikeDepthPx,
        killDelayTicks: act.killDelayTicks,
        rebound: act.rebound,
      });
      this.shrinkRings.push(ring);
      // Automatically activate the ordered cloak for this ring & remove any previous cloak!
      activateCloakForEvent(this.cloakTiles, ev.id);
      events.push({
        type: 'ring_spawn',
        cx: ring.cx,
        cy: ring.cy,
        startRadius: ring.startRadius,
        label: act.label,
      });
    } else if (act.type === 'attach_tether') {
      attachTetherById(this.tetherAnchors, act.anchorId, events);
    } else if (act.type === 'jump_tax_delta') {
      const p = this.player;
      p.jumpsRemaining = (p.jumpsRemaining ?? 0) + act.delta;
      events.push({
        type: 'jump_tax_toll',
        x: p.x + p.w * 0.5,
        y: p.y,
        delta: act.delta,
        remaining: p.jumpsRemaining,
        label: act.label ?? `TOLL PAID! ${act.delta}`,
      });
    } else if (act.type === 'spawn_shadow') {
      const clone = createShadowCloneState(
        {
          id: act.id ?? `shadow-${this.shadowClones.length + 1}`,
          mode: act.mode,
          delayTicks: act.delayTicks,
          spawnCol: act.spawnCol,
          spawnRow: act.spawnRow,
          axisCol: act.axisCol,
          minEscapeDistPx: act.minEscapeDistPx,
          label: act.label,
        },
        this.playerHistory.length,
      );
      this.shadowClones.push(clone);
      if (clone.mode === 'mirror') {
        events.push({
          type: 'shadow_spawn',
          mode: 'mirror',
          x: clone.x + clone.w * 0.5,
          y: clone.y + clone.h * 0.5,
          label: clone.label ?? 'MIRROR MATCH!!',
        });
      }
    } else if (act.type === 'flash_freeze') {
      applyFlashFreeze({
        iceTiles: this.iceTiles,
        cells: act.cells,
        originCol: act.originCol,
        originRow: act.originRow,
        label: act.label,
        events,
      });
    } else if (act.type === 'spawn_curling_block') {
      const block = createCurlingBlockState({
        id: `${ev.id}_${this.curlingBlocks.length}`,
        col: act.col,
        row: act.row,
        dir: act.dir,
        speed: act.speed,
        lethal: true,
        smugFace: true,
      });
      this.curlingBlocks.push(block);
      events.push({
        type: 'curling_spawn',
        x: block.x + block.w * 0.5,
        y: block.y + block.h * 0.5,
        label: act.label ?? 'STRIKE!!',
      });
    } else if (act.type === 'force_doll_open') {
      if (this.watcherDoll) {
        forceWatcherDollOpen(
          this.watcherDoll,
          {
            warningTicks: act.warningTicks,
            openTicks: act.openTicks,
            label: act.label,
          },
          events,
        );
      }
    } else if (act.type === 'hud_drop') {
      this.detachedHudSlots.add(act.slot);
      const block = createHudBlockState({
        id: `${ev.id}_${this.hudBlocks.length}`,
        slot: act.slot,
        dropCol: act.dropCol,
        widthTiles: act.widthTiles,
        heightPx: act.heightPx,
        warningTicks: act.warningTicks,
        stackable: act.stackable,
      });
      this.hudBlocks.push(block);
      events.push({
        type: 'hud_detach',
        slot: act.slot,
        x: block.x + block.w * 0.5,
        y: 24,
        label: act.label ?? 'INCOMING HUD!!',
      });
    }
  }

  private updateCloakTiles(events: SimEvent[]): void {
    const p = this.player;
    const touchingActiveCloak = stepCloakTilesAndHiddenTraps({
      cloaks: this.cloakTiles,
      pcx: p.x + p.w * 0.5,
      pcy: p.y + p.h * 0.5,
      cols: this.cols,
      rows: this.rows,
      tiles: this.tiles,
      tick: this.tick,
      firedEvents: this.firedEvents,
      events,
      onTileMutated: () => {
        this.tileMutationVersion++;
      },
    });

    if (touchingActiveCloak) {
      p.isCloaked = true;
      p.cloakGraceTicks = 3; // 3-tick coyote grace so 1-2px stopping momentum never feels unfair
    } else if (p.cloakGraceTicks > 0) {
      p.cloakGraceTicks--;
      p.isCloaked = true;
    } else {
      p.isCloaked = false;
    }
  }

  private updateShrinkRings(events: SimEvent[]): void {
    stepShrinkRings(this.shrinkRings, events);
  }

  private checkHazards(events: SimEvent[]): boolean {
    const p = this.player;

    if (p.y > this.worldHeight + 16 || p.y + p.h < -36) {
      this.killPlayer(p.y > this.worldHeight ? 'pit' : 'void', events);
      return true;
    }

    const minCol = Math.max(0, Math.floor(p.x / TILE_SIZE));
    const maxCol = Math.min(this.cols - 1, Math.floor((p.x + p.w) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor(p.y / TILE_SIZE));
    const maxRow = Math.min(this.rows - 1, Math.floor((p.y + p.h) / TILE_SIZE));

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        if (this.tiles[tileIndex(col, row, this.cols)] === Tile.SPIKE) {
          const dir = getSpikeDir4(this.tiles, col, row, this.cols, this.rows);
          let sx: number;
          let sy: number;
          let sw: number;
          let sh: number;
          if (dir === 'up') {
            sx = col * TILE_SIZE + 8;
            sy = (row + 1) * TILE_SIZE - 20;
            sw = TILE_SIZE - 16;
            sh = 20;
          } else if (dir === 'down') {
            sx = col * TILE_SIZE + 8;
            sy = row * TILE_SIZE;
            sw = TILE_SIZE - 16;
            sh = 20;
          } else if (dir === 'left') {
            sx = (col + 1) * TILE_SIZE - 20;
            sy = row * TILE_SIZE + 8;
            sw = 20;
            sh = TILE_SIZE - 16;
          } else {
            sx = col * TILE_SIZE;
            sy = row * TILE_SIZE + 8;
            sw = 20;
            sh = TILE_SIZE - 16;
          }
          if (this.rectsOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 4, sx, sy, sw, sh)) {
            this.killPlayer('spike', events, col, row);
            return true;
          }
        }
      }
    }

    // Rearmed Devil-Pack Decoy Spikes become lethal like real spikes!
    for (const ds of this.decoySpikes) {
      if (ds.phase !== 'rearmed') continue;
      let sx: number;
      let sy: number;
      let sw: number;
      let sh: number;
      if (ds.dir === 'up') {
        sx = ds.col * TILE_SIZE + 8;
        sy = (ds.row + 1) * TILE_SIZE - 20;
        sw = TILE_SIZE - 16;
        sh = 20;
      } else if (ds.dir === 'down') {
        sx = ds.col * TILE_SIZE + 8;
        sy = ds.row * TILE_SIZE;
        sw = TILE_SIZE - 16;
        sh = 20;
      } else if (ds.dir === 'left') {
        sx = (ds.col + 1) * TILE_SIZE - 20;
        sy = ds.row * TILE_SIZE + 8;
        sw = 20;
        sh = TILE_SIZE - 16;
      } else {
        sx = ds.col * TILE_SIZE;
        sy = ds.row * TILE_SIZE + 8;
        sw = 20;
        sh = TILE_SIZE - 16;
      }
      if (this.rectsOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 4, sx, sy, sw, sh)) {
        this.killPlayer('spike', events, ds.col, ds.row);
        return true;
      }
    }

    for (const ds of this.delayedSpikes) {
      if (ds.phase !== 'extended') continue;
      const sx = ds.col * TILE_SIZE + 7;
      const sw = TILE_SIZE - 14;
      const sh = 22;
      const sy = ds.dir === 'up' ? ds.row * TILE_SIZE - 20 : (ds.row + 1) * TILE_SIZE - 2;
      if (this.rectsOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 4, sx, sy, sw, sh)) {
        this.killPlayer('delayed_spike', events, ds.col, ds.row);
        return true;
      }
    }

    for (const cs of this.ceilingSlams) {
      if (cs.phase !== 'falling') continue;
      if (
        this.rectsOverlap(
          p.x + 2,
          p.y + 2,
          p.w - 4,
          p.h - 4,
          cs.x + 4,
          cs.y + 4,
          TILE_SIZE - 8,
          TILE_SIZE - 4,
        )
      ) {
        this.killPlayer('anvil', events, cs.col, cs.row);
        return true;
      }
    }

    // Active horizontal wall darts
    for (const d of this.darts) {
      if (!d.active) continue;
      if (this.rectsOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 4, d.x + 2, d.y + 2, 22, 10)) {
        d.active = false;
        this.killPlayer('dart', events, d.originCol, d.originRow);
        return true;
      }
    }

    // Betrayed Fake Exit doors become lethal spiky traps if you linger inside them!
    for (const fe of this.fakeExits) {
      if (fe.phase !== 'betrayed' || fe.ticks < 3) continue;
      if (
        this.rectsOverlap(
          p.x + 3,
          p.y + 3,
          p.w - 6,
          p.h - 6,
          fe.col * TILE_SIZE + 8,
          fe.row * TILE_SIZE + 6,
          TILE_SIZE - 16,
          TILE_SIZE - 6,
        )
      ) {
        this.killPlayer('fake_exit', events, fe.col, fe.row);
        return true;
      }
    }

    // Spikes inside Moving Chunks (oriented pixel-accurate hitboxes for floor, ceiling & wall spikes!)
    for (const ch of this.movingChunks) {
      for (const ct of ch.tiles) {
        if (ct.tile !== Tile.SPIKE) continue;
        const dir: SpikeDir = ct.spikeDir ?? 'up';
        const tx = ch.x + ct.dx * TILE_SIZE;
        const ty = ch.y + ct.dy * TILE_SIZE;
        let sx: number;
        let sy: number;
        let sw: number;
        let sh: number;
        if (dir === 'up') {
          sx = tx + 8;
          sy = ty + TILE_SIZE - 20;
          sw = TILE_SIZE - 16;
          sh = 20;
        } else if (dir === 'down') {
          sx = tx + 8;
          sy = ty;
          sw = TILE_SIZE - 16;
          sh = 20;
        } else if (dir === 'right') {
          sx = tx;
          sy = ty + 8;
          sw = 20;
          sh = TILE_SIZE - 16;
        } else {
          // 'left'
          sx = tx + TILE_SIZE - 20;
          sy = ty + 8;
          sw = 20;
          sh = TILE_SIZE - 16;
        }
        if (this.rectsOverlap(p.x + 2, p.y + 2, p.w - 4, p.h - 4, sx, sy, sw, sh)) {
          this.killPlayer('spike', events);
          return true;
        }
      }
    }

    // Active Shrinking / Rebounding Spike Rings
    const ringOutcome = evaluateShrinkRingHazard(
      this.shrinkRings,
      p.x + p.w * 0.5,
      p.y + p.h * 0.5,
      p.isCloaked,
      events,
    );
    if (ringOutcome === 'kill') {
      this.killPlayer('shrink_ring', events);
      return true;
    }
    if (ringOutcome === 'phase') {
      p.smugTicks = 36;
    }

    // Active Shadow Clones (forgiving 4px inner hitbox after initial spawn telegraph)
    for (const c of this.shadowClones) {
      if (!c.active || !c.alive || c.spawnAnimTicks > 4) continue;
      if (
        this.rectsOverlap(
          p.x + 4,
          p.y + 4,
          Math.max(4, p.w - 8),
          Math.max(4, p.h - 8),
          c.x + 4,
          c.y + 4,
          Math.max(4, c.w - 8),
          Math.max(4, c.h - 8),
        )
      ) {
        events.push({
          type: 'shadow_kill',
          mode: c.mode,
          x: p.x + p.w * 0.5,
          y: p.y + p.h * 0.5,
        });
        this.killPlayer('shadow', events);
        return true;
      }
    }

    // Active Curling Ice Blocks (forgiving 4px inset hitbox)
    for (const b of this.curlingBlocks) {
      if (!b.active || !b.lethal) continue;
      if (
        this.rectsOverlap(
          p.x + 4,
          p.y + 4,
          Math.max(4, p.w - 8),
          Math.max(4, p.h - 8),
          b.x + 4,
          b.y + 4,
          Math.max(8, b.w - 8),
          Math.max(8, b.h - 8),
        )
      ) {
        this.killPlayer('curling_block', events);
        return true;
      }
    }

    // Falling HUD Blocks (crushes player on impact!)
    for (const hb of this.hudBlocks) {
      if (hb.phase !== 'falling') continue;
      if (
        this.rectsOverlap(
          p.x + 2,
          p.y + 2,
          p.w - 4,
          p.h - 4,
          hb.x + 4,
          hb.y + 4,
          Math.max(8, hb.w - 8),
          Math.max(8, hb.h - 4),
        )
      ) {
        hb.killedPlayer = true;
        events.push({
          type: 'hud_crush',
          slot: hb.slot,
          x: p.x + p.w * 0.5,
          y: p.y + p.h * 0.5,
          label: getHudKillCallout(hb.slot),
        });
        this.killPlayer('hud_drop', events);
        return true;
      }
    }

    return false;
  }

  private finishVictory(doorX: number, doorY: number, ceilingMounted: boolean, events: SimEvent[]): boolean {
    const p = this.player;
    p.won = true;
    p.panic = false;
    p.panicTicks = 0;
    p.vx = 0;
    p.vy = 0;
    p.onGround = true;
    p.scaleX = 1;
    p.scaleY = 1;
    p.x = doorX + (TILE_SIZE - p.w) * 0.5;
    p.y = ceilingMounted || p.gravityDir === -1 ? doorY : doorY + TILE_SIZE - p.h;
    p.prevX = p.x;
    p.prevY = p.y;
    for (const cs of this.ceilingSlams) cs.prevY = cs.y;
    for (const rd of this.runningDoors) {
      rd.prevX = rd.x;
      rd.prevY = rd.y;
    }
    for (const ch of this.movingChunks) {
      ch.prevX = ch.x;
      ch.prevY = ch.y;
    }
    this.status = 'won';
    events.push({
      type: 'win',
      x: doorX + TILE_SIZE * 0.5,
      y: doorY + TILE_SIZE * 0.5,
      ticks: this.activeTicks || this.tick,
    });
    return true;
  }

  private isPlayerInsideStaticSolid(): boolean {
    const p = this.player;
    const minCol = Math.floor((p.x + 1) / TILE_SIZE);
    const maxCol = Math.floor((p.x + p.w - 1) / TILE_SIZE);
    const minRow = Math.floor((p.y + 1) / TILE_SIZE);
    const maxRow = Math.floor((p.y + p.h - 1) / TILE_SIZE);
    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        if (!isInBounds(col, row, this.cols, this.rows)) return true;
        if (this.isChunkTileSolid(this.tiles[tileIndex(col, row, this.cols)])) return true;
      }
    }
    return false;
  }

  private applyPlayerSize(
    targetMode: PlayerSizeMode,
    isSike: boolean,
    rayX: number,
    rayY: number,
    events: SimEvent[],
  ): void {
    const p = this.player;
    const prevMode = p.sizeMode;
    const spec = PLAYER_SIZE_TABLE[targetMode];
    const cx = p.x + p.w * 0.5;
    const bottom = p.y + p.h;
    const top = p.y;

    p.sizeMode = targetMode;
    p.w = spec.w;
    p.h = spec.h;
    p.x = cx - p.w * 0.5;
    p.y = p.gravityDir === 1 ? bottom - p.h : top;

    // Clamp within room bounds
    p.x = Math.max(0, Math.min(this.worldWidth - p.w, p.x));
    p.y = Math.max(0, Math.min(this.worldHeight - p.h, p.y));

    // Safe nudge out of any overlapping static solid (up to 24px horiz, 32px vert)
    if (this.isPlayerInsideStaticSolid()) {
      const baseX = p.x;
      const baseY = p.y;
      let resolved = false;
      for (let d = 2; d <= 24 && !resolved; d += 2) {
        p.x = Math.max(0, Math.min(this.worldWidth - p.w, baseX - d));
        if (!this.isPlayerInsideStaticSolid()) {
          resolved = true;
          break;
        }
        p.x = Math.max(0, Math.min(this.worldWidth - p.w, baseX + d));
        if (!this.isPlayerInsideStaticSolid()) {
          resolved = true;
          break;
        }
      }
      if (!resolved) {
        p.x = baseX;
        for (let d = 2; d <= 32 && !resolved; d += 2) {
          p.y = Math.max(0, Math.min(this.worldHeight - p.h, baseY - d));
          if (!this.isPlayerInsideStaticSolid()) {
            resolved = true;
            break;
          }
          p.y = Math.max(0, Math.min(this.worldHeight - p.h, baseY + d));
          if (!this.isPlayerInsideStaticSolid()) {
            resolved = true;
            break;
          }
        }
        if (!resolved) p.y = baseY;
      }
    }

    p.prevX = p.x;
    p.prevY = p.y;

    events.push({
      type: 'size_change',
      x: rayX,
      y: rayY,
      from: prevMode,
      to: targetMode,
      isSike,
    });

    if (this.isPlayerInsideStaticSolid()) {
      this.killPlayer('size_crush', events);
    }
  }

  private tryRejectTooBigDoor(
    doorX: number,
    doorY: number,
    events: SimEvent[],
  ): boolean {
    const p = this.player;
    const doorCenterX = doorX + TILE_SIZE * 0.5;
    const doorCenterY = doorY + TILE_SIZE * 0.5;

    // Debt-Collector Exit Check: cannot win while in Jump Debt!
    if (p.jumpsRemaining !== null && p.jumpsRemaining < 0) {
      if (p.doorRejectCooldown === 0) {
        p.vx = -p.facing * 180;
        p.vy = -120 * p.gravityDir;
        p.onGround = false;
        p.doorRejectCooldown = 26;
        p.panic = true;
        p.panicTicks = Math.max(p.panicTicks, 24);
        events.push({
          type: 'door_in_debt',
          x: doorCenterX,
          y: doorCenterY,
          remaining: p.jumpsRemaining,
        });
      }
      return true;
    }

    if (p.w < 40 && p.h < 46) return false;
    if (p.doorRejectCooldown === 0) {
      const pushDir = p.x + p.w * 0.5 < doorCenterX ? -1 : 1;
      p.vx = pushDir * 190;
      p.vy = -140 * p.gravityDir;
      p.onGround = false;
      p.doorRejectCooldown = 20;
      p.panic = true;
      p.panicTicks = Math.max(p.panicTicks, 24);
      events.push({ type: 'door_too_big', x: doorCenterX, y: doorCenterY });
    }
    return true;
  }

  private checkVictory(events: SimEvent[]): boolean {
    const p = this.player;
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        if (this.tiles[tileIndex(col, row, this.cols)] === Tile.EXIT) {
          const dx = col * TILE_SIZE + 8;
          const dy = row * TILE_SIZE + 4;
          if (this.rectsOverlap(p.x, p.y, p.w, p.h, dx, dy, TILE_SIZE - 16, TILE_SIZE - 4)) {
            if (this.tryRejectTooBigDoor(col * TILE_SIZE, row * TILE_SIZE, events)) {
              return false;
            }
            return this.finishVictory(
              col * TILE_SIZE,
              row * TILE_SIZE,
              isDoorCeilingMounted(this.tiles, col, row, this.cols, this.rows),
              events,
            );
          }
        }
      }
    }

    for (const door of this.runningDoors) {
      if (door.phase !== 'settled') continue;
      if (
        this.rectsOverlap(
          p.x,
          p.y,
          p.w,
          p.h,
          door.x + 8,
          door.y + 4,
          TILE_SIZE - 16,
          TILE_SIZE - 4,
        )
      ) {
        if (this.tryRejectTooBigDoor(door.x, door.y, events)) {
          return false;
        }
        return this.finishVictory(door.x, door.y, door.ceilingMounted, events);
      }
    }
    return false;
  }

  private killPlayer(
    cause: DeathCause,
    events: SimEvent[],
    killerCol?: number,
    killerRow?: number,
  ): void {
    const p = this.player;
    p.alive = false;
    p.deathCause = cause;
    this.status = 'dead';
    if (
      cause === 'spike' &&
      killerCol !== undefined &&
      killerRow !== undefined &&
      hasSquishedDecoySpike(this.decoySpikes)
    ) {
      this.smugRealSpikes.push({ col: killerCol, row: killerRow });
      events.push({
        type: 'real_spike_smug',
        col: killerCol,
        row: killerRow,
        x: killerCol * TILE_SIZE + TILE_SIZE * 0.5,
        y: killerRow * TILE_SIZE + TILE_SIZE * 0.5,
      });
    }
    events.push({
      type: 'death',
      x: Math.max(12, Math.min(this.worldWidth - 12, p.x + p.w * 0.5)),
      y: Math.max(12, Math.min(this.worldHeight - 12, p.y + p.h * 0.5)),
      cause,
      killerCol,
      killerRow,
    });
  }

  private computePanicState(): boolean {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    if (p.controlLockTicks > 0 || p.springLaunchTicks > 8) return true;
    if (p.gravityDir === 1 && p.vy > 380 && p.y > TILE_SIZE * 5.6) return true;
    if (p.gravityDir === -1 && p.vy < -380 && p.y < TILE_SIZE * 1.6) return true;

    for (const gf of this.ghostFloors) {
      if (gf.phase === 'shaking') {
        const gcx = gf.col * TILE_SIZE + TILE_SIZE * 0.5;
        const gcy = gf.row * TILE_SIZE + TILE_SIZE * 0.5;
        if (Math.hypot(pcx - gcx, pcy - gcy) < TILE_SIZE * 1.4) return true;
      }
    }

    for (const cs of this.ceilingSlams) {
      if (cs.phase === 'telling' || cs.phase === 'falling') {
        const acx = cs.x + TILE_SIZE * 0.5;
        if (Math.abs(pcx - acx) < TILE_SIZE * 1.15 && pcy > cs.y) return true;
      }
    }

    for (const ds of this.delayedSpikes) {
      if (ds.phase === 'glinting' || ds.phase === 'extended') {
        const scx = ds.col * TILE_SIZE + TILE_SIZE * 0.5;
        const scy = ds.dir === 'up' ? ds.row * TILE_SIZE : (ds.row + 1) * TILE_SIZE;
        if (Math.hypot(pcx - scx, pcy - scy) < TILE_SIZE * 1.2) return true;
      }
    }

    for (const ring of this.shrinkRings) {
      if (ring.phase === 'shrinking' && ring.ticks >= ring.killDelayTicks && ring.radius > 6 && !p.isCloaked) {
        const d = Math.hypot(pcx - ring.cx, pcy - ring.cy);
        if (ring.radius - d < 96) return true;
      }
    }

    return false;
  }

  private rectsOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number,
  ): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
}

export const GHOST_SHAKE_DURATION_TICKS = GHOST_SHAKE_TICKS;
