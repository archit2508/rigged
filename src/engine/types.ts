export const GRID_COLS = 14;
export const GRID_ROWS = 9;
export const TILE_SIZE = 48;
export const WORLD_WIDTH = GRID_COLS * TILE_SIZE; // 672
export const WORLD_HEIGHT = GRID_ROWS * TILE_SIZE; // 432

export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const HIT_STOP_TICKS = 3; // ~45-50ms crunchy hit-stop freeze frame on death
export const RESPAWN_TICKS = 9; // 0.15s instant respawn after hit-stop

export const INPUT_LEFT = 1 << 0;
export const INPUT_RIGHT = 1 << 1;
export const INPUT_JUMP = 1 << 2;

export const Tile = {
  EMPTY: 0,
  SOLID: 1,
  START: 2,
  EXIT: 3,
  SPIKE: 4,
  GHOST_FLOOR: 5,
  RUNNING_EXIT: 6,
  CEILING_SLAM: 7,
  DELAYED_SPIKE: 8,
  GRAVITY_FLIP: 9,
  TROLL_SPRING: 10,
  CHECKPOINT: 11,
  POP_WALL: 12,
  FAKE_EXIT: 13,
  SIDE_SPIKE: 14,
  REVERSE_CONTROLS: 15,
} as const;

export type TileType = (typeof Tile)[keyof typeof Tile];

export interface TileMeta {
  id: TileType;
  name: string;
  shortName: string;
  hint: string;
  isLieTrigger: boolean;
  swatch: string;
  accent: string;
}

export const TILE_PALETTE: readonly TileMeta[] = [
  {
    id: Tile.SOLID,
    name: 'Solid Wall',
    shortName: 'Wall',
    hint: 'Normal solid stone brick',
    isLieTrigger: false,
    swatch: '#4c3d36',
    accent: '#786257',
  },
  {
    id: Tile.START,
    name: 'Start',
    shortName: 'Start',
    hint: 'Player spawn point (1 per room)',
    isLieTrigger: false,
    swatch: '#f95738',
    accent: '#fff3e2',
  },
  {
    id: Tile.EXIT,
    name: 'Exit Door',
    shortName: 'Exit',
    hint: 'Real glowing goal door',
    isLieTrigger: false,
    swatch: '#16a34a',
    accent: '#86efac',
  },
  {
    id: Tile.SPIKE,
    name: 'Static Spike',
    shortName: 'Spike',
    hint: 'Visible lethal spikes (auto-attaches to floor/ceiling)',
    isLieTrigger: false,
    swatch: '#dc2626',
    accent: '#e2e8f0',
  },
  {
    id: Tile.GHOST_FLOOR,
    name: 'Ghost Floor',
    shortName: 'Ghost',
    hint: 'LIE: Looks solid & hides spikes below — vanishes in 0.12s',
    isLieTrigger: true,
    swatch: '#4c3d36',
    accent: '#38bdf8',
  },
  {
    id: Tile.RUNNING_EXIT,
    name: 'Running Door',
    shortName: 'Run Door',
    hint: 'LIE: Sprouts stick legs & bolts away when approached',
    isLieTrigger: true,
    swatch: '#16a34a',
    accent: '#facc15',
  },
  {
    id: Tile.CEILING_SLAM,
    name: 'Ceiling Slam',
    shortName: 'Anvil',
    hint: 'LIE: Seamless ceiling brick that slams down violently',
    isLieTrigger: true,
    swatch: '#4c3d36',
    accent: '#f97316',
  },
  {
    id: Tile.DELAYED_SPIKE,
    name: 'Delayed Spike',
    shortName: 'Pop Spike',
    hint: 'LIE: Floor/ceiling brick — glints & pops spikes at 0.10s',
    isLieTrigger: true,
    swatch: '#4c3d36',
    accent: '#ef4444',
  },
  {
    id: Tile.GRAVITY_FLIP,
    name: 'Gravity Flip',
    shortName: 'Grav Flip',
    hint: 'LIE: Invisible mid-air trigger that flips gravity',
    isLieTrigger: true,
    swatch: '#0ea5e9',
    accent: '#bae6fd',
  },
  {
    id: Tile.TROLL_SPRING,
    name: 'Fake Checkpoint',
    shortName: 'Troll Flag',
    hint: 'LIE: Friendly checkpoint flag that flings player backward',
    isLieTrigger: true,
    swatch: '#eab308',
    accent: '#14b8a6',
  },
  {
    id: Tile.CHECKPOINT,
    name: 'True Checkpoint',
    shortName: 'Checkpoint',
    hint: 'Real checkpoint flag — saves respawn spot mid-level',
    isLieTrigger: false,
    swatch: '#10b981',
    accent: '#fde047',
  },
  {
    id: Tile.POP_WALL,
    name: 'Kaizo Wall',
    shortName: 'Pop Wall',
    hint: 'LIE: Invisible air that snaps into a smug solid brick mid-jump',
    isLieTrigger: true,
    swatch: '#4c3d36',
    accent: '#facc15',
  },
  {
    id: Tile.FAKE_EXIT,
    name: 'Fake Exit',
    shortName: 'Fake Door',
    hint: 'LIE: Looks like Exit — record-scratches & drops the floor!',
    isLieTrigger: true,
    swatch: '#16a34a',
    accent: '#ef4444',
  },
  {
    id: Tile.SIDE_SPIKE,
    name: 'Wall Dart',
    shortName: 'Wall Dart',
    hint: 'LIE: Seamless wall brick that fires a horizontal spike dart',
    isLieTrigger: true,
    swatch: '#4c3d36',
    accent: '#fb7185',
  },
  {
    id: Tile.REVERSE_CONTROLS,
    name: 'Control Flip',
    shortName: 'Swap ⇄',
    hint: 'LIE: Invisible mid-air zone that swaps Left and Right controls',
    isLieTrigger: true,
    swatch: '#06b6d4',
    accent: '#cffafe',
  },
  {
    id: Tile.EMPTY,
    name: 'Eraser',
    shortName: 'Erase',
    hint: 'Clear tile (or right-click)',
    isLieTrigger: false,
    swatch: '#f4ead8',
    accent: '#a89a8c',
  },
] as const;

export type DeathCause =
  | 'spike'
  | 'delayed_spike'
  | 'anvil'
  | 'dart'
  | 'crush'
  | 'fake_exit'
  | 'shrink_ring'
  | 'size_crush'
  | 'shadow'
  | 'curling_block'
  | 'watcher_doll'
  | 'hud_drop'
  | 'pit'
  | 'void';

export type RoomEventTrigger =
  | { type: 'enter_zone'; minCol: number; maxCol: number; minRow?: number; maxRow?: number }
  | { type: 'on_jump'; count?: number; minCol?: number; maxCol?: number }
  | { type: 'after_event'; eventId: string; delayTicks: number };

export type ShiftEasing = 'easeOut' | 'linear' | 'easeIn';
export type ShiftLoopMode = 'once' | 'pingpong';
export type SpikeDir = 'up' | 'down' | 'left' | 'right';

export interface ShiftWaypoint {
  dxCols: number;
  dyRows?: number;
  durationTicks: number;
  pauseTicks?: number;
}

export interface CloakHiddenBehavior {
  type: 'runaway';
  triggerDistPx?: number;
  dir?: 1 | -1;
  distCols?: number;
  targetCol?: number;
  targetRow?: number;
}

export interface CloakHiddenTrap {
  type: 'drop_floor';
  afterEventId: string;
  delayTicks: number;
  label?: string;
}

export interface CloakTileDef {
  id: string;
  col: number;
  row: number;
  order?: number;
  activateOnEventId?: string;
  variant?: 'normal' | 'runaway';
  runawayDir?: 1 | -1;
  runawayDistCols?: number;
  runawayTargetCol?: number;
  runawayTargetRow?: number;
  hiddenBehavior?: CloakHiddenBehavior;
  hiddenTrap?: CloakHiddenTrap;
}

export interface TetherAnchorDef {
  id: string;
  col: number;
  row: number;
  maxLenPx?: number; // Default 264 (5.5 tiles)
  snapSpeed?: number; // Default 620
  pullAccel?: number; // Continuous pull-back acceleration toward anchor (default 520 px/s^2)
  attachTriggerCol?: number; // Surprise attach when player reaches this col (mid-jump / near exit!)
  disguised?: boolean; // Default true (hidden until triggered!)
  mode?: 'static' | 'runaway';
  runawayTriggerCol?: number;
  runawayDxCols?: number; // Default -4
  runawayDurationTicks?: number; // Default 32
}

export interface TetherScissorsDef {
  id: string;
  col: number;
  row: number;
  anchorId?: string; // Stays hidden until this tether attaches (or any tether if omitted)
  revealAfterScissorsId?: string; // Optional: stays hidden until another (e.g. dull) scissors is triggered
  isDull?: boolean;
  shortenPx?: number; // Default 72
}

export type BumperThrowDir =
  | 'up'
  | 'up-right'
  | 'right'
  | 'down-right'
  | 'down'
  | 'down-left'
  | 'left'
  | 'up-left';

export interface HyperBumperDef {
  id: string;
  col: number;
  row: number;
  throwDir?: BumperThrowDir; // Builder-ready 8-way launch direction (tap-to-rotate in future Builder!)
  radiusPx?: number; // Default 24
  launchSpeed?: number; // Default 740
  disguised?: boolean; // Default true (hidden until hit, flashes at a glance)
  smugFace?: boolean;
  aimTarget?: { col: number; row: number }; // Optional exact cell bank-shot override for campaign chains
  aimAngleDeg?: number; // Optional custom launch angle in degrees (0=right, -90=up)
}

export type RoomEventAction =
  | {
    type: 'shift_rect';
    col: number;
    row: number;
    w: number;
    h: number;
    dxCols: number;
    dyRows?: number;
    durationTicks: number;
    easing?: ShiftEasing;
    waypoints?: readonly ShiftWaypoint[];
    loop?: ShiftLoopMode;
    crushPlayer?: boolean;
    label?: string;
  }
  | {
    type: 'spawn_tiles';
    cells: ReadonlyArray<{ col: number; row: number; tile: TileType }>;
    label?: string;
  }
  | {
    type: 'erase_tiles';
    cells: ReadonlyArray<{ col: number; row: number }>;
    label?: string;
  }
  | {
    type: 'mod_physics';
    jumpScale?: number;
    speedScale?: number;
    reverseControls?: boolean;
    durationTicks?: number;
    label?: string;
  }
  | {
    type: 'teleport_exit';
    fromCol: number;
    fromRow: number;
    toCol: number;
    toRow: number;
    label?: string;
  }
  | {
    type: 'spawn_shrink_ring';
    centerCol: number;
    centerRow: number;
    startRadiusPx: number;
    durationTicks: number;
    spikeDepthPx?: number;
    killDelayTicks?: number;
    rebound?: boolean;
    label?: string;
  }
  | {
    type: 'attach_tether';
    anchorId: string;
  }
  | {
    type: 'jump_tax_delta';
    delta: number;
    label?: string;
  }
  | {
    type: 'spawn_shadow';
    id?: string;
    mode: 'stalker' | 'mirror';
    delayTicks?: number;
    spawnCol?: number;
    spawnRow?: number;
    axisCol?: number;
    minEscapeDistPx?: number;
    label?: string;
  }
  | {
    type: 'flash_freeze';
    cells: ReadonlyArray<{ col: number; row: number }>;
    originCol: number;
    originRow: number;
    label?: string;
  }
  | {
    type: 'spawn_curling_block';
    id?: string;
    col: number;
    row: number;
    dir: -1 | 1;
    speed?: number;
    label?: string;
  }
  | {
    type: 'force_doll_open';
    warningTicks?: number;
    openTicks?: number;
    label?: string;
  }
  | {
    type: 'hud_drop';
    slot: HudSlot;
    dropCol: number;
    widthTiles?: number;
    heightPx?: number;
    warningTicks?: number;
    stackable?: boolean;
    label?: string;
  };

export type HudSlot = 'deaths' | 'timer' | 'pause' | 'level';

export interface RoomEvent {
  id: string;
  trigger: RoomEventTrigger;
  action: RoomEventAction;
}

export type PlayerSizeMode = 'tiny' | 'normal' | 'giant' | 'mega';

export interface SizeRayDef {
  id: string;
  col: number;
  topRow: number;
  bottomRow: number;
  mode: 'grow' | 'shrink' | 'normal' | 'lying_shrink';
  exactTarget?: PlayerSizeMode; // Optional direct target size (e.g. 'tiny' or 'normal')
  stealth?: boolean;
}

export interface WindFanDef {
  id: string;
  col: number;
  row: number;
  dir: -1 | 1; // -1 blows left, 1 blows right
  rangeCols?: number; // Default 8
  heightRows?: number; // Default 1
  strengthPx?: number; // Default 440
  pulseOnTicks?: number;
  pulseOffTicks?: number;
}

export interface CrackedFloorDef {
  col: number;
  row: number;
  disguised?: boolean;
}

export interface JumpTokenDef {
  id: string;
  col: number;
  row: number;
  amount?: number; // Default +1
  isTaxAudit?: boolean; // Disguised as "+1 JUMP" until touched -> "TAX AUDIT!! -2"
  auditPenalty?: number; // Default -2
}

export type ShadowCloneVariant = 'deja_vu' | 'mirror' | 'both';

export interface ShadowCloneDef {
  id: string;
  mode: 'stalker' | 'mirror';
  delayTicks?: number; // Default 55 (for 'stalker')
  spawnCol?: number; // For 'mirror'
  spawnRow?: number; // For 'mirror'
  axisCol?: number; // Mirror axis column (for 'mirror')
  minEscapeDistPx?: number; // Default 72 (anti-spawn-kill guard for 'stalker')
  label?: string;
}

export interface IceTileDef {
  col: number;
  row: number;
  disguised?: boolean; // Black Ice: looks 100% like normal brick until stepped on!
}

export interface CurlingBlockDef {
  id: string;
  col: number;
  row: number;
  dir: -1 | 1;
  speed?: number; // Default 290
  lethal?: boolean; // Default true
  smugFace?: boolean; // Default true
}

export interface WatcherDollConfig {
  closedTicks?: number; // Default 110
  warningTicks?: number; // Default 30
  openTicks?: number; // Default 85
  graceTicks?: number; // Default 6
  fakeBlinkOnCycles?: readonly number[]; // e.g. [2, 4]
  fakeBlinkTicks?: number; // Default 14
  fakeBlinkReopenTicks?: number; // Default 48
}

export interface DecoySpikeDef {
  id?: string;
  col: number;
  row: number;
  dir?: SpikeDir; // Optional explicit override; otherwise auto-detected via getSpikeDir4
  rearmTicks?: number; // Default 0 (stays flat & safe forever); > 0 pops back lethal ("TOO SLOW!")
}

export interface RoomData {
  id: string;
  name: string;
  subtitle?: string;
  code?: string;
  cols?: number; // Default GRID_COLS (14); wide scrolling levels can be 20..64+
  rows?: number; // Default GRID_ROWS (9)
  tiles: TileType[]; // length (cols ?? GRID_COLS) * (rows ?? GRID_ROWS)
  events?: readonly RoomEvent[]; // Optional Evil Director morphing-room events
  cloaks?: readonly CloakTileDef[]; // Optional translucent Cloak / Runaway Cloak tiles
  tethers?: readonly TetherAnchorDef[]; // Optional Bungee Tether anchors
  scissors?: readonly TetherScissorsDef[]; // Optional Tether Scissors (✂ CUT) pickups
  bumpers?: readonly HyperBumperDef[]; // Optional Pinball Corner Bumpers (HYPER_BUMPER)
  sizeRays?: readonly SizeRayDef[]; // Optional Giant / Tiny laser rays
  windFans?: readonly WindFanDef[]; // Optional wall-mounted wind fans
  crackedFloors?: readonly CrackedFloorDef[]; // Optional heavy-breakable floor bricks
  jumpBudget?: number; // Optional Jump Tax starting budget (undefined = unlimited)
  jumpTokens?: readonly JumpTokenDef[]; // Optional "+1 JUMP" & Tax Audit mimic coins
  checkpointJumpRefills?: Readonly<Record<string, number>>; // Optional "col,row" -> refillJumps on Checkpoint
  shadowClones?: readonly ShadowCloneDef[]; // Optional Delayed Stalker / Real-Time Mirror Twin clones
  iceTiles?: readonly IceTileDef[]; // Optional Frictionless Ice / Disguised Black Ice tiles
  curlingBlocks?: readonly CurlingBlockDef[]; // Optional sliding Curling Ice Blocks
  watcherDoll?: WatcherDollConfig; // Optional Peek-a-Boo Doll ("Red Light, Green Light")
  decoySpikes?: readonly DecoySpikeDef[]; // Optional Liar Spikes (DECOY_SPIKE)
  isFreeTeaser?: boolean; // Free playable preview level inside a Paid/Pro chapter
  teaserClearRate?: string; // Display clear rate for locked Pro curiosity (e.g. "2.4%")
  cardArtSvg?: string; // Optional OTA database SVG card art (rendered sandboxed via <img data:>)
  cardArtUrl?: string; // Optional OTA database HTTPS image URL for card art
  isCustom?: boolean;
  verified?: boolean;
}

export interface DeathSplat {
  x: number;
  y: number;
  color: string;
  radius: number;
  seed: number;
  surface?: 'floor' | 'ceiling' | 'spike' | 'anvil' | 'air';
  cellIdx?: number; // Grid cell index for pit-layer concealment under intact Ghost Floors
}

export interface RecordedRun {
  inputs: number[];
  startTick?: number; // Tick offset when runner spawns (staggered Fail-Reel)
  diedAtTick: number; // -1 if won or still running
  wonAtTick: number; // -1 if did not win
  deathX: number;
  deathY: number;
  deathCause?: DeathCause;
  color: string;
  label?: string;
}

export type InboxCategory = 'build' | 'challenge';

export interface InboxRoomRecord {
  code: string;
  name: string;
  payload: string;
  tiles: TileType[];
  createdAt: number;
  totalVictims: number;
  totalTrapped: number;
  lastFailReel: RecordedRun[];
  category?: InboxCategory; // Default 'build' for legacy records
  unread?: boolean;
  clearedByMe?: boolean;
  myBestDeaths?: number;
}

export interface CheckpointSnapshot {
  col: number;
  row: number;
  controlsReversed: boolean;
  gravityDir: 1 | -1;
  jumpScale: number;
  speedScale: number;
  physicsModTicks: number;
  sizeMode?: PlayerSizeMode;
  jumpsRemaining?: number | null;
}

export type SimEvent =
  | { type: 'jump'; x: number; y: number; flipped: boolean }
  | { type: 'land'; x: number; y: number; flipped: boolean }
  | { type: 'death'; x: number; y: number; cause: DeathCause; killerCol?: number; killerRow?: number }
  | { type: 'win'; x: number; y: number; ticks: number }
  | { type: 'ghost_shake'; col: number; row: number }
  | { type: 'ghost_vanish'; col: number; row: number }
  | { type: 'door_scurry'; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'anvil_drop'; x: number; y: number }
  | { type: 'anvil_bonk'; x: number; y: number }
  | { type: 'spike_glint'; col: number; row: number }
  | { type: 'spike_pop'; col: number; row: number }
  | { type: 'gravity_flip'; x: number; y: number; toInverted: boolean }
  | { type: 'spring_boing'; x: number; y: number; dir: number }
  | { type: 'checkpoint'; col: number; row: number; x: number; y: number; snapshot: CheckpointSnapshot }
  | { type: 'pop_wall'; col: number; row: number; x: number; y: number }
  | { type: 'fake_exit_tease'; x: number; y: number }
  | { type: 'fake_exit_betray'; col: number; row: number; x: number; y: number }
  | { type: 'dart_glint'; col: number; row: number }
  | { type: 'dart_fire'; x: number; y: number; dir: 1 | -1 }
  | { type: 'controls_flip'; x: number; y: number; reversed: boolean }
  | { type: 'director_shift'; x: number; y: number; label?: string }
  | { type: 'physics_mod'; x: number; y: number; label: string }
  | { type: 'ring_spawn'; cx: number; cy: number; startRadius: number; label?: string }
  | { type: 'ring_tick'; cx: number; cy: number; urgency: number }
  | { type: 'ring_phase'; x: number; y: number }
  | { type: 'ring_dissolve'; cx: number; cy: number }
  | { type: 'cloak_runaway'; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'tether_attach'; x: number; y: number; anchorId: string }
  | { type: 'tether_stretch'; x: number; y: number; tension: number }
  | { type: 'tether_snap'; x: number; y: number }
  | { type: 'tether_runaway'; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'tether_snip'; x: number; y: number; anchorX: number; anchorY: number }
  | { type: 'tether_dull'; x: number; y: number }
  | {
    type: 'pinball_bump';
    x: number;
    y: number;
    combo: number;
    points: number;
    disguisedReveal: boolean;
  }
  | {
    type: 'size_change';
    x: number;
    y: number;
    from: PlayerSizeMode;
    to: PlayerSizeMode;
    isSike: boolean;
  }
  | { type: 'door_too_big'; x: number; y: number }
  | { type: 'wind_gust'; x: number; y: number; dir: -1 | 1; tinyBlown: boolean }
  | { type: 'cracked_floor_break'; col: number; row: number; x: number; y: number }
  | { type: 'jump_empty'; x: number; y: number; inDebt: boolean }
  | { type: 'jump_tax_spent'; x: number; y: number; remaining: number }
  | { type: 'jump_token_collect'; x: number; y: number; amount: number; remaining: number }
  | { type: 'jump_tax_audit'; x: number; y: number; penalty: number; remaining: number }
  | { type: 'jump_tax_toll'; x: number; y: number; delta: number; remaining: number; label: string }
  | { type: 'door_in_debt'; x: number; y: number; remaining: number }
  | { type: 'shadow_spawn'; mode: 'stalker' | 'mirror'; x: number; y: number; label: string }
  | { type: 'shadow_baited'; x: number; y: number }
  | { type: 'shadow_kill'; mode: 'stalker' | 'mirror'; x: number; y: number }
  | { type: 'ice_reveal'; x: number; y: number }
  | { type: 'ice_skid'; x: number; y: number; dir: 1 | -1 }
  | { type: 'flash_freeze'; x: number; y: number; label: string }
  | { type: 'curling_spawn'; x: number; y: number; label: string }
  | { type: 'curling_shatter'; x: number; y: number }
  | { type: 'doll_warning'; label?: string }
  | { type: 'doll_open'; label?: string }
  | { type: 'doll_close' }
  | { type: 'doll_fake_blink' }
  | { type: 'doll_reopen' }
  | { type: 'doll_zap'; toX: number; toY: number; oneEye: boolean }
  | { type: 'decoy_squish'; col: number; row: number; x: number; y: number; isFirstInRoom: boolean }
  | { type: 'decoy_rearm'; col: number; row: number; x: number; y: number }
  | { type: 'real_spike_smug'; col: number; row: number; x: number; y: number }
  | { type: 'hud_detach'; slot: HudSlot; x: number; y: number; label: string }
  | { type: 'hud_ceiling_smash'; x: number; y: number }
  | { type: 'hud_land'; slot: HudSlot; x: number; y: number }
  | { type: 'hud_crush'; slot: HudSlot; x: number; y: number; label: string };
