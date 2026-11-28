import {
  GRID_ROWS,
  Tile,
  type CloakTileDef,
  type HyperBumperDef,
  type RoomData,
  type RoomEvent,
  type TetherAnchorDef,
  type TetherScissorsDef,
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
    isFreeTeaser: extra?.isFreeTeaser,
    teaserClearRate: extra?.teaserClearRate,
  };
}

/**
 * Dedicated 26x9 playtest showcase stage for Pinball Corner Bumper (HYPER_BUMPER).
 * Beat 1: 3-Bumper Sniper Comedy Chain (COMBO x3!!) into one isolated spike at (10,7).
 * Beat 2: Disguised Doorstep Bumper at (22,7) ("BONUS ROUND!! +500") sniping back onto (14,7) spike!
 * Accessible via `?level=showcase-pinball` or `window.__RIGGED_APP__.playShowcasePinball()`.
 */
export const PINBALL_SHOWCASE_ROOM: RoomData = makeLevel(
  'showcase-pinball',
  'PINBALL SHOWCASE',
  'Watch your step.',
  [
    '##########################',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#........................#',
    '#S...........C.........E.#',
    '##########^###^#.###.#####',
    '##########################',
  ],
  {
    bumpers: [
      // Beat 1: 3-Bumper Sniper Comedy Chain -> (5,6) -> (7,2) -> (11,3) -> single spike at (10,7)!
      {
        id: 'pb-b1-1',
        col: 5,
        row: 6,
        radiusPx: 20,
        launchSpeed: 740,
        aimTarget: { col: 7, row: 2 },
      },
      {
        id: 'pb-b1-2',
        col: 7,
        row: 2,
        radiusPx: 24,
        launchSpeed: 740,
        aimTarget: { col: 11, row: 3 },
      },
      {
        id: 'pb-b1-3',
        col: 11,
        row: 3,
        radiusPx: 24,
        launchSpeed: 740,
        aimTarget: { col: 10, row: 7 },
        smugFace: true,
      },
      // Beat 2: 2 visible floor bumpers in shallow pits at (16,7) and (20,7) -> smugly hop over them!
      {
        id: 'pb-b2-pit1',
        col: 16,
        row: 7,
        radiusPx: 22,
        launchSpeed: 420,
        aimTarget: { col: 14, row: 5 },
      },
      {
        id: 'pb-b2-pit2',
        col: 20,
        row: 7,
        radiusPx: 22,
        launchSpeed: 740,
        aimTarget: { col: 16, row: 5 },
      },
      // Disguised Doorstep Bumper at (22,7) — looks 100% like a normal brick right before Exit (23,6)!
      {
        id: 'pb-b2-doorstep',
        col: 22,
        row: 7,
        radiusPx: 24,
        launchSpeed: 840,
        disguised: true,
        smugFace: true,
        aimTarget: { col: 16, row: 5 },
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
