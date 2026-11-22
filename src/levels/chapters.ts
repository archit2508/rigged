import { GRID_ROWS, Tile, type RoomData, type RoomEvent } from '../engine/types.ts';
import type { LevelPack } from '../services/types.ts';
import { BOOTCAMP_ROOMS, parseAsciiRoom } from './bootcamp.ts';

function makeLevel(
  id: string,
  name: string,
  subtitle: string,
  rows: readonly string[],
  extra?: {
    events?: readonly RoomEvent[];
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
    isFreeTeaser: extra?.isFreeTeaser,
    teaserClearRate: extra?.teaserClearRate,
  };
}

/**
 * Chapter 2 — Double-Cross (Levels 07-12, Free)
 * Wide 26-30 col scrolling stages with 1 True Checkpoint introducing Widening Pits,
 * Kaizo Pop-Up Walls, Record-Scratch Fake Exits, Continuous Wall Darts, and Control Flips.
 */
export const CHAPTER_2_ROOMS: readonly RoomData[] = [
  makeLevel(
    'ch2-1',
    'LEVEL 07',
    'Just a little jump.',
    [
      '##########################',
      '#........................#',
      '#........................#',
      '#........................#',
      '#........................#',
      '#........................#',
      '#S.............C........E#',
      '#####..###..######GG##D###',
      '#####^^###^^^^####^^######',
    ],
    {
      events: [
        {
          id: 'ch2-1-widen',
          trigger: { type: 'on_jump', minCol: 8, maxCol: 10 },
          action: {
            type: 'shift_rect',
            col: 12,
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
    '#........................#',
    '#S............C.........E#',
    '#####..###..##############',
    '#####^^###^^##############',
  ]),
  makeLevel('ch2-3', 'LEVEL 09', 'Green means go.', [
    '############################',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#S........F...C.......R....#',
    '#####..##########GG#########',
    '#####^^###^######^^#########',
  ]),
  makeLevel('ch2-4', 'LEVEL 10', 'Watch the walls.', [
    '############################',
    '#..........................#',
    '#..........................#',
    '#..........................#',
    '#...........B............E.#',
    '#...#########...........####',
    '#S............C...........B#',
    '###################DD#######',
    '############################',
  ]),
  makeLevel('ch2-5', 'LEVEL 11', 'Left is right.', [
    '############################',
    '#....................###...#',
    '#....................###...#',
    '#....................#A#...#',
    '#..........................#',
    '#..........................#',
    '#S.....X......C..X........E#',
    '####..####..################',
    '####^^####^^################',
  ]),
  makeLevel('ch2-6', 'LEVEL 12', 'Safe harbor.', [
    '##############################',
    '#............................#',
    '#............................#',
    '#............................#',
    '#..................P.........#',
    '#..........................E.#',
    '#S...^^.T.....C...........##B#',
    '################..############',
    '################^^############',
  ]),
];

/**
 * Chapter 3 — The Gauntlet (Levels 13-18, Free)
 * Wide 32-42 col scrolling stages (~12-22s runs) with 1-2 True Checkpoints,
 * Moon Boots, Shrinking Islands, Moving Wall Compactors, and Gravity Corridors.
 */
export const CHAPTER_3_ROOMS: readonly RoomData[] = [
  makeLevel(
    'ch3-1',
    'LEVEL 13',
    'Light feet.',
    [
      '################################',
      '#....^^^^^^^..................E#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#.......................V......#',
      '#S.....^....^...C..............#',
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
      '#................................#',
      '#........................P.......#',
      '#................................#',
      '#S..............C...............E#',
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
      '#................................#',
      '#................................#',
      '#................................#',
      '##.............................E.#',
      '##............................####',
      '##.S.............C..............B#',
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
    '#...............................R..#',
    '#..................................#',
    '#.............V....................#',
    '#..................................#',
    '#....V.................V...........#',
    '#S................C................#',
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
      '#.................................####',
      '#S........F...C...X.......C.....F....#',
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
      '#........................................#',
      '#S.............C..........^^.T..C....R...#',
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
 * Chapter 4 — Devil Pack (Levels 19-24, Paid Pro 🔒 — Level 19 is FREE TEASER!)
 * Epic 44-56 col (~20-30s) multi-checkpoint master troll gauntlets.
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
      '#.............................P..........E.#',
      '#.......................................####',
      '#S.............^..C...^^.T......C....F.....#',
      '#####..###..###############..###############',
      '#####^^###^^^##############^^########^######',
    ],
    {
      isFreeTeaser: true,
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
      '#.....................####...................#',
      '#.....................####...................#',
      '#.....................#A##...................#',
      '#.....P..........P.....................B...E.#',
      '#...................................##########',
      '#S..............C...............C...........B#',
      '####GG#####..######GG#####..#######GG#########',
      '####^^#####^^######^^#####^^#######^^#########',
    ],
    { teaserClearRate: '4.1%' },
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
      '##.............................................#',
      '##.S.............C................C...........E#',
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
      ],
    },
  ),
  makeLevel(
    'ch4-4',
    'LEVEL 22',
    'Mirror mirror.',
    [
      '##################DD############################',
      '#..............................................#',
      '#..............................................#',
      '#........................V.....................#',
      '#............................................E.#',
      '#...............V...........................####',
      '#S....X.........C...........X.....C...........B#',
      '########..#####################..###############',
      '########^^#####################^^###############',
    ],
    { teaserClearRate: '2.9%' },
  ),
  makeLevel(
    'ch4-5',
    'LEVEL 23',
    'False summit.',
    [
      '####################################################',
      '#..................................................#',
      '#..................................................#',
      '#..................................................#',
      '#..................................................#',
      '#..................................................#',
      '#S..........F...C.............C...........C....F..E#',
      '#####..###..#######..###..######GG###..#############',
      '#####^^###^^#^#####^^###^^######^^###^^########^####',
    ],
    {
      teaserClearRate: '2.1%',
      events: [
        {
          id: 'ch4-5-island',
          trigger: { type: 'enter_zone', minCol: 20, maxCol: 22 },
          action: {
            type: 'shift_rect',
            col: 25,
            row: 7,
            w: 2,
            h: 1,
            dxCols: 1,
            durationTicks: 18,
          },
        },
        {
          id: 'ch4-5-tp',
          trigger: { type: 'enter_zone', minCol: 46, maxCol: 48 },
          action: {
            type: 'teleport_exit',
            fromCol: 50,
            fromRow: 6,
            toCol: 44,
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
      '#...............####..............^^^^^................#',
      '#...............####...................................#',
      '#...............#A##...................................#',
      '##......P..............................................#',
      '##.....................................................#',
      '##.S..........C......^^.T.....C.....X.......C.....R....#',
      '######..###..#####GG#############..#####GG###DD#########',
      '######^^###^^^####^^#############^^#####^^##############',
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
          trigger: { type: 'enter_zone', minCol: 32, maxCol: 34 },
          action: {
            type: 'mod_physics',
            jumpScale: 1.44,
            durationTicks: 140,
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
    accent: '#38bdf8',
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
    accent: '#a855f7',
    version: 2,
    isActive: true,
    sortOrder: 2,
    rooms: CHAPTER_3_ROOMS.map((r) => ({ ...r, tiles: [...r.tiles] })),
  },
  {
    slug: 'devil-pack',
    title: 'Devil Pack',
    subtitle: 'Extreme 20–30s gauntlets',
    tier: 'pro',
    accent: '#f59e0b',
    version: 2,
    isActive: true,
    sortOrder: 3,
    rooms: CHAPTER_4_ROOMS.map((r) => ({ ...r, tiles: [...r.tiles] })),
  },
];
