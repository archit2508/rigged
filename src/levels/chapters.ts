import {
  GRID_ROWS,
  Tile,
  type CloakTileDef,
  type CrackedFloorDef,
  type CurlingBlockDef,
  type HyperBumperDef,
  type IceTileDef,
  type JumpTokenDef,
  type RoomData,
  type RoomEvent,
  type ShadowCloneDef,
  type SizeRayDef,
  type TetherAnchorDef,
  type TetherScissorsDef,
  type WindFanDef,
} from '../engine/types.ts';
import type { LevelPack } from '../services/types.ts';
import { BOOTCAMP_ROOMS, parseAsciiRoom } from './bootcamp.ts';

function makeLevel(
  id: string,
  name: string,
  subtitle: string,
  rows: readonly string[],
  extra?: {
    events?: readonly RoomEvent[];
    cloaks?: readonly CloakTileDef[];
    tethers?: readonly TetherAnchorDef[];
    scissors?: readonly TetherScissorsDef[];
    bumpers?: readonly HyperBumperDef[];
    sizeRays?: readonly SizeRayDef[];
    windFans?: readonly WindFanDef[];
    crackedFloors?: readonly CrackedFloorDef[];
    jumpBudget?: number;
    jumpTokens?: readonly JumpTokenDef[];
    checkpointJumpRefills?: Readonly<Record<string, number>>;
    shadowClones?: readonly ShadowCloneDef[];
    iceTiles?: readonly IceTileDef[];
    curlingBlocks?: readonly CurlingBlockDef[];
    isFreeTeaser?: boolean;
    teaserClearRate?: string;
  },
): RoomData {
  return {
    id,
    name,
    subtitle,
    cols: rows[0].length,
    rows: GRID_ROWS,
    tiles: parseAsciiRoom(rows),
    events: extra?.events,
    cloaks: extra?.cloaks,
    tethers: extra?.tethers,
    scissors: extra?.scissors,
    bumpers: extra?.bumpers,
    sizeRays: extra?.sizeRays,
    windFans: extra?.windFans,
    crackedFloors: extra?.crackedFloors,
    jumpBudget: extra?.jumpBudget,
    jumpTokens: extra?.jumpTokens,
    checkpointJumpRefills: extra?.checkpointJumpRefills,
    shadowClones: extra?.shadowClones,
    iceTiles: extra?.iceTiles,
    curlingBlocks: extra?.curlingBlocks,
    isFreeTeaser: extra?.isFreeTeaser,
    teaserClearRate: extra?.teaserClearRate,
  };
}

/**
 * Dedicated 28x9 playtest showcase stage for Frictionless Ice Slide + Flash-Freeze Wave + Curling Ice Block.
 * Beat 1: Start (1,6) -> disguised Black Ice on cols 5-7 ("SLIPPERY!!") right before spike pit (8-9) ->
 *         gleaming icy runway (10-16) under floating Checkpoint C (13,4) with horizontal wall spikes at (16,5-6) ("NO BRAKES!!").
 * Beat 2: Drop past C onto dry bricks (18-25) -> stepping into col 19 fires Flash-Freeze ("FLASH FREEZE!!") across 18-25
 *         AND spawns a smug Curling Ice Block at (25,6) rocketing LEFT at 295 px/s ("STRIKE!!") -> hop over to raised GOAL (26,5)!
 * Accessible via `?level=showcase-ice` or `window.__RIGGED_APP__.playShowcaseIce()`.
 */
export const ICE_SHOWCASE_ROOM: RoomData = makeLevel(
  'showcase-ice',
  'ICE SLIDE SHOWCASE',
  'Friction is optional.',
  [
    '############################',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#............C.............#',
    '#...........###.^#........E#',
    '#S..............^#........##',
    '########..##################',
    '########^^##################',
  ],
  {
    iceTiles: [
      // Disguised Black Ice right before the first spike pit
      { col: 5, row: 7, disguised: true },
      { col: 6, row: 7, disguised: true },
      { col: 7, row: 7, disguised: true },
      // Gleaming icy runway beneath Checkpoint C leading into horizontal wall spikes
      { col: 10, row: 7, disguised: false },
      { col: 11, row: 7, disguised: false },
      { col: 12, row: 7, disguised: false },
      { col: 13, row: 7, disguised: false },
      { col: 14, row: 7, disguised: false },
      { col: 15, row: 7, disguised: false },
      { col: 16, row: 7, disguised: false },
    ],
    events: [
      {
        id: 'ice-no-brakes-callout',
        trigger: { type: 'enter_zone', minCol: 14, maxCol: 15, minRow: 6, maxRow: 6 },
        action: {
          type: 'spawn_tiles',
          cells: [],
          label: 'NO BRAKES!!',
        },
      },
      {
        id: 'ice-beat2-flash-freeze',
        trigger: { type: 'enter_zone', minCol: 19, maxCol: 20 },
        action: {
          type: 'flash_freeze',
          originCol: 19,
          originRow: 7,
          cells: [
            { col: 18, row: 7 },
            { col: 19, row: 7 },
            { col: 20, row: 7 },
            { col: 21, row: 7 },
            { col: 22, row: 7 },
            { col: 23, row: 7 },
            { col: 24, row: 7 },
            { col: 25, row: 7 },
          ],
          label: 'FLASH FREEZE!!',
        },
      },
      {
        id: 'ice-beat2-curling-strike',
        trigger: { type: 'enter_zone', minCol: 19, maxCol: 20 },
        action: {
          type: 'spawn_curling_block',
          col: 25,
          row: 6,
          dir: -1,
          speed: 295,
          label: 'STRIKE!!',
        },
      },
    ],
  },
);

/**
 * Chapter 2 — Double-Cross (Levels 07-12, Free)
 * Wide 26-30 col scrolling stages with >=2 elevation changes & 1 True Checkpoint introducing
 * Widening Pits, Kaizo Pop-Up Walls, Record-Scratch Fake Exits, Continuous Wall Darts, and Control Flips.
 */
export const CHAPTER_2_ROOMS: readonly RoomData[] = [
  makeLevel(
    'ch2-1',
    'LEVEL 07',
    'Just a little jump.',
    [
      '##########################',
      '#.................#####..#',
      '#.................#####..#',
      '#........................#',
      '#......................E.#',
      '#.........###.........####',
      '#S......####....C........#',
      '#####..#####..####GG#D####',
      '#####^^#####^^^^##^^######',
    ],
    {
      events: [
        {
          id: 'ch2-1-widen',
          trigger: { type: 'on_jump', minCol: 10, maxCol: 12 },
          action: {
            type: 'shift_rect',
            col: 14,
            row: 7,
            w: 2,
            h: 1,
            dxCols: 1,
            durationTicks: 16,
            label: 'WIDER!',
          },
        },
      ],
    },
  ),
  makeLevel('ch2-2', 'LEVEL 08', 'Empty air.', [
    '##########################',
    '#.................#####..#',
    '#.................#####..#',
    '#.................#A#A#..#',
    '#.....P....P.............#',
    '#.......................E#',
    '#S.....####....C......####',
    '#####..####..#############',
    '#####^^####^^#############',
  ]),
  makeLevel('ch2-3', 'LEVEL 09', 'Green means go.', [
    '############################',
    '#.............#######......#',
    '#.............#######......#',
    '#..........................#',
    '#............C.............#',
    '#...........######GG.......#',
    '#S.......F.#######....R....#',
    '#####..#############GG######',
    '#####^^##^##########^^######',
  ]),
  makeLevel('ch2-4', 'LEVEL 10', 'Watch the walls.', [
    '############################',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#...........B............E.#',
    '#...#########...........####',
    '#S...##.......C...........B#',
    '###################DD#######',
    '############################',
  ]),
  makeLevel('ch2-5', 'LEVEL 11', 'Left is right.', [
    '############################',
    '#....................###...#',
    '#....................###...#',
    '#....................#A#...#',
    '#..........................#',
    '#.............C..X.......E.#',
    '#S.....X.....######.....####',
    '####..####..################',
    '####^^####^^################',
  ]),
  makeLevel('ch2-6', 'LEVEL 12', 'Safe harbor.', [
    '##############################',
    '#............................#',
    '#............................#',
    '#............................#',
    '#................P...........#',
    '#.............C............E.#',
    '#S...^^.T.######..........B###',
    '################..############',
    '################^^############',
  ]),
];

/**
 * Chapter 3 — The Gauntlet (Levels 13-18, Free)
 * Wide 32-42 col scrolling stages (~12-22s runs) with vertical silhouettes, 1-2 True Checkpoints,
 * Moon Boots, Shrinking Islands, Moving Wall Compactors, and Gravity Corridors.
 */
export const CHAPTER_3_ROOMS: readonly RoomData[] = [
  makeLevel(
    'ch3-1',
    'LEVEL 13',
    'Light feet.',
    [
      '################################',
      '#....^^^^^^^......#####.......E#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#...............C.......V......#',
      '#S.....^....^..#####.....#######',
      '################################',
      '################################',
    ],
    {
      events: [
        {
          id: 'ch3-1-moon',
          trigger: { type: 'enter_zone', minCol: 3, maxCol: 5 },
          action: {
            type: 'mod_physics',
            jumpScale: 1.48,
            durationTicks: 210,
            label: 'MOON BOOTS!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch3-2',
    'LEVEL 14',
    'Three islands.',
    [
      '##################################',
      '#................................#',
      '#................................#',
      '#........................P.......#',
      '#................................#',
      '#................C..............E#',
      '#S..............####..###.......##',
      '####..###..###..####..###..###DD##',
      '####^^###^^###^^####^^###^^#######',
    ],
    {
      events: [
        {
          id: 'ch3-2-slide1',
          trigger: { type: 'enter_zone', minCol: 6, maxCol: 8 },
          action: {
            type: 'shift_rect',
            col: 11,
            row: 7,
            w: 3,
            h: 1,
            dxCols: 1,
            durationTicks: 18,
            label: 'SLIDE!',
          },
        },
        {
          id: 'ch3-2-shrink2',
          trigger: { type: 'on_jump', minCol: 21, maxCol: 24 },
          action: {
            type: 'erase_tiles',
            cells: [{ col: 27, row: 7 }],
            label: 'SHRUNK!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch3-3',
    'LEVEL 15',
    'Close quarters.',
    [
      '##################################',
      '#...............#########........#',
      '#...............#########........#',
      '#................................#',
      '##.............................E.#',
      '##................C...........####',
      '##.S.............####...........B#',
      '#####################GG###########',
      '#####################^^###########',
    ],
    {
      events: [
        {
          id: 'ch3-3-wall',
          trigger: { type: 'enter_zone', minCol: 4, maxCol: 6 },
          action: {
            type: 'shift_rect',
            col: 1,
            row: 4,
            w: 1,
            h: 3,
            dxCols: 11,
            durationTicks: 150,
            crushPlayer: true,
            label: 'RUN!!',
          },
        },
        {
          id: 'ch3-3-step',
          trigger: { type: 'after_event', eventId: 'ch3-3-wall', delayTicks: 24 },
          action: {
            type: 'spawn_tiles',
            cells: [
              { col: 13, row: 6, tile: Tile.SOLID },
              { col: 13, row: 5, tile: Tile.SOLID },
            ],
            label: 'VAULT!',
          },
        },
      ],
    },
  ),
  makeLevel('ch3-4', 'LEVEL 16', 'Upside down.', [
    '#######DD###########################',
    '#..............###..............R..#',
    '#..............###.................#',
    '#.............V###.................#',
    '#..................................#',
    '#....V.............C....V..........#',
    '#S................####....##########',
    '#########..#########################',
    '#########^^#########################',
  ]),
  makeLevel(
    'ch3-5',
    'LEVEL 17',
    'Deja vu.',
    [
      '######################################',
      '#....................................#',
      '#....................................#',
      '#....................................#',
      '#..................................E.#',
      '#.............C...X.......C.......####',
      '#S........F..#######.....####...F....#',
      '#####..##############GG###############',
      '#####^^###^##########^^#########^#####',
    ],
    {
      events: [
        {
          id: 'ch3-5-pull',
          trigger: { type: 'enter_zone', minCol: 29, maxCol: 31 },
          action: {
            type: 'erase_tiles',
            cells: [{ col: 32, row: 7 }],
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch3-6',
    'LEVEL 18',
    'Marathon.',
    [
      '##########################################',
      '#................#####...................#',
      '#................#####...................#',
      '#................#A#A#...................#',
      '#.........P..............................#',
      '#..............C..........^^.T..C........#',
      '#S............###........#########...R...#',
      '#####..###..#########GG###################',
      '#####^^###^^^########^^###################',
    ],
    {
      events: [
        {
          id: 'ch3-6-widen',
          trigger: { type: 'on_jump', minCol: 8, maxCol: 10 },
          action: {
            type: 'shift_rect',
            col: 12,
            row: 7,
            w: 2,
            h: 1,
            dxCols: 1,
            durationTicks: 18,
          },
        },
      ],
    },
  ),
];

/**
 * Chapter 4 — Devil Pack (Levels 19-24, Free for v1.0 launch!)
 * Epic 44-56 col (~20-30s) multi-checkpoint master troll gauntlets with >=2 Director events
 * and multi-tier vertical silhouettes in every stage.
 */
export const CHAPTER_4_ROOMS: readonly RoomData[] = [
  makeLevel(
    'ch4-1',
    'LEVEL 19',
    'First taste is free.',
    [
      '############################################',
      '#...........^^^^^..........................#',
      '#..........................................#',
      '#..........................................#',
      '#...........................P............E.#',
      '#.................C...^^.T..............####',
      '#S.............^..#########.....C....F.....#',
      '#####..###..###############..###############',
      '#####^^###^^^##############^^########^######',
    ],
    {
      teaserClearRate: '6.2%',
      events: [
        {
          id: 'ch4-1-widen',
          trigger: { type: 'on_jump', minCol: 8, maxCol: 10 },
          action: {
            type: 'shift_rect',
            col: 12,
            row: 7,
            w: 2,
            h: 1,
            dxCols: 1,
            durationTicks: 16,
            label: 'NOPE!',
          },
        },
        {
          id: 'ch4-1-moon',
          trigger: { type: 'enter_zone', minCol: 13, maxCol: 15 },
          action: {
            type: 'mod_physics',
            jumpScale: 1.45,
            durationTicks: 150,
            label: 'MOON BOOTS!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch4-2',
    'LEVEL 20',
    'Trust fall.',
    [
      '##############################################',
      '#..........#..........####...................#',
      '#.....P....#..........####...................#',
      '#S.........#..........#A##...................#',
      '###########................P...........B...E.#',
      '#...................................##########',
      '#..............C..............C.....##########',
      '###########GG#############..####....##########',
      '###########^^#############^^####^^^^##########',
    ],
    {
      teaserClearRate: '4.1%',
      events: [
        {
          id: 'ch4-2-trapdoor',
          trigger: { type: 'enter_zone', minCol: 8, maxCol: 10, minRow: 1, maxRow: 4 },
          action: {
            type: 'shift_rect',
            col: 8,
            row: 4,
            w: 3,
            h: 1,
            dxCols: 3,
            durationTicks: 14,
            label: 'TRAPDOOR!',
          },
        },
        {
          id: 'ch4-2-bridge-spawn',
          trigger: { type: 'enter_zone', minCol: 29, maxCol: 31 },
          action: {
            type: 'spawn_tiles',
            cells: [
              { col: 32, row: 6, tile: Tile.SOLID },
              { col: 33, row: 6, tile: Tile.SOLID },
              { col: 34, row: 6, tile: Tile.SOLID },
            ],
            label: 'BRIDGE!',
          },
        },
        {
          id: 'ch4-2-bridge-yank',
          trigger: { type: 'enter_zone', minCol: 33, maxCol: 34 },
          action: {
            type: 'erase_tiles',
            cells: [{ col: 34, row: 6 }],
            label: 'SIKE!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch4-3',
    'LEVEL 21',
    'No brakes.',
    [
      '################################################',
      '#..............................................#',
      '#..............................................#',
      '#..............................................#',
      '##.............................................#',
      '##...............C...............C............E#',
      '##.S............####............###..........###',
      '########..###..######..###..#########GG###DD####',
      '########^^###^^^#####^^###^^^########^^#########',
    ],
    {
      teaserClearRate: '3.4%',
      events: [
        {
          id: 'ch4-3-turbo',
          trigger: { type: 'enter_zone', minCol: 4, maxCol: 6 },
          action: {
            type: 'mod_physics',
            speedScale: 1.24,
            durationTicks: 320,
            label: 'TURBO!',
          },
        },
        {
          id: 'ch4-3-wall',
          trigger: { type: 'enter_zone', minCol: 5, maxCol: 7 },
          action: {
            type: 'shift_rect',
            col: 1,
            row: 4,
            w: 1,
            h: 3,
            dxCols: 14,
            durationTicks: 165,
            crushPlayer: true,
          },
        },
        {
          id: 'ch4-3-turbo2',
          trigger: { type: 'enter_zone', minCol: 35, maxCol: 36 },
          action: {
            type: 'mod_physics',
            speedScale: 1.24,
            durationTicks: 240,
            label: 'TURBO!!',
          },
        },
        {
          id: 'ch4-3-wall2',
          trigger: { type: 'enter_zone', minCol: 35, maxCol: 36 },
          action: {
            type: 'shift_rect',
            col: 34,
            row: 6,
            w: 1,
            h: 1,
            dxCols: 10,
            durationTicks: 115,
            crushPlayer: true,
            label: 'CRUSHER!!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch4-4',
    'LEVEL 22',
    'Mirror mirror.',
    [
      '##################DD############################',
      '#.....................##.......................#',
      '#..............................................#',
      '#........................V.....................#',
      '#............................................E.#',
      '#...............V.................C.........####',
      '#S....X.....###.C...........X....####.........B#',
      '########..########......#######..###############',
      '########^^########^^^^^^#######^^###############',
    ],
    {
      teaserClearRate: '2.9%',
      events: [
        {
          id: 'ch4-4-ceil-shift',
          trigger: { type: 'enter_zone', minCol: 20, maxCol: 21, minRow: 1, maxRow: 3 },
          action: {
            type: 'shift_rect',
            col: 22,
            row: 1,
            w: 2,
            h: 1,
            dxCols: 2,
            durationTicks: 16,
            label: 'SHIFT!',
          },
        },
        {
          id: 'ch4-4-hyper',
          trigger: { type: 'enter_zone', minCol: 36, maxCol: 38 },
          action: {
            type: 'mod_physics',
            jumpScale: 1.38,
            durationTicks: 200,
            label: 'MOON!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch4-5',
    'LEVEL 23',
    'False summit.',
    [
      '##############################################',
      '#............................................#',
      '#............................................#',
      '#............................................#',
      '#..........F.................................#',
      '#........#####..C.........C.........C........#',
      '#S....##.##.##.###.......###.......###..F...E#',
      '####..#####.######..###..###GG###..###########',
      '####^^#####^######^^###^^###^^###^^#####^#####',
    ],
    {
      teaserClearRate: '2.1%',
      events: [
        {
          id: 'ch4-5-island',
          trigger: { type: 'enter_zone', minCol: 16, maxCol: 18 },
          action: {
            type: 'shift_rect',
            col: 20,
            row: 7,
            w: 3,
            h: 1,
            dxCols: 1,
            durationTicks: 18,
            label: 'SLIDE!',
          },
        },
        {
          id: 'ch4-5-tp',
          trigger: { type: 'enter_zone', minCol: 41, maxCol: 42 },
          action: {
            type: 'teleport_exit',
            fromCol: 44,
            fromRow: 6,
            toCol: 38,
            toRow: 6,
            label: 'BACK HERE!',
          },
        },
      ],
    },
  ),
  makeLevel(
    'ch4-6',
    'LEVEL 24',
    "THE DEVIL'S FINAL.",
    [
      '########################################################',
      '#..###########..####.............^^^^^.................#',
      '#..###########..####...................................#',
      '#...............#A##...............X...................#',
      '##......P.......................#######................#',
      '##.......................^.T..C..........XC............#',
      '##.S..........C.......##########.........###.......R...#',
      '######..###..#######GG############.....#######GG#DD#####',
      '######^^###^^^######^^############^^^^^#######^^########',
    ],
    {
      teaserClearRate: '1.2%',
      events: [
        {
          id: 'ch4-6-wall',
          trigger: { type: 'enter_zone', minCol: 4, maxCol: 6 },
          action: {
            type: 'shift_rect',
            col: 1,
            row: 4,
            w: 1,
            h: 3,
            dxCols: 11,
            durationTicks: 150,
            crushPlayer: true,
            label: 'GO!!',
          },
        },
        {
          id: 'ch4-6-widen',
          trigger: { type: 'on_jump', minCol: 9, maxCol: 11 },
          action: {
            type: 'shift_rect',
            col: 13,
            row: 7,
            w: 2,
            h: 1,
            dxCols: 1,
            durationTicks: 16,
          },
        },
        {
          id: 'ch4-6-moon',
          trigger: { type: 'enter_zone', minCol: 29, maxCol: 31 },
          action: {
            type: 'mod_physics',
            jumpScale: 1.44,
            durationTicks: 200,
            label: 'MOON!',
          },
        },
      ],
    },
  ),
];

export const OFFICIAL_CHAPTERS: readonly LevelPack[] = [
  {
    slug: 'bootcamp',
    title: 'Warm-Up',
    subtitle: 'Classic 1-screen lies',
    tier: 'free',
    accent: '#f95738',
    version: 2,
    isActive: true,
    sortOrder: 0,
    rooms: BOOTCAMP_ROOMS.map((r, idx) => ({
      ...r,
      name: `LEVEL ${String(idx + 1).padStart(2, '0')}`,
      tiles: [...r.tiles],
    })),
  },
  {
    slug: 'double-cross',
    title: 'Double-Cross',
    subtitle: 'Wide scrolling • Checkpoints',
    tier: 'free',
    accent: '#0ea5e9',
    version: 2,
    isActive: true,
    sortOrder: 1,
    rooms: CHAPTER_2_ROOMS.map((r) => ({ ...r, tiles: [...r.tiles] })),
  },
  {
    slug: 'gauntlet',
    title: 'The Gauntlet',
    subtitle: 'Moving walls • Moon Boots',
    tier: 'free',
    accent: '#d946ef',
    version: 2,
    isActive: true,
    sortOrder: 2,
    rooms: CHAPTER_3_ROOMS.map((r) => ({ ...r, tiles: [...r.tiles] })),
  },
  {
    slug: 'devil-pack',
    title: 'Devil Pack',
    subtitle: 'Extreme 20–30s gauntlets',
    tier: 'free',
    accent: '#f59e0b',
    version: 2,
    isActive: true,
    sortOrder: 3,
    rooms: CHAPTER_4_ROOMS.map((r) => ({ ...r, tiles: [...r.tiles] })),
  },
];
