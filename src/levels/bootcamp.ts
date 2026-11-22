import { GRID_COLS, GRID_ROWS, Tile, type RoomData, type TileType } from '../engine/types.ts';

const CHAR_MAP: Record<string, TileType> = {
  '.': Tile.EMPTY,
  '#': Tile.SOLID,
  S: Tile.START,
  E: Tile.EXIT,
  '^': Tile.SPIKE,
  G: Tile.GHOST_FLOOR,
  R: Tile.RUNNING_EXIT,
  A: Tile.CEILING_SLAM,
  D: Tile.DELAYED_SPIKE,
  V: Tile.GRAVITY_FLIP,
  T: Tile.TROLL_SPRING,
  C: Tile.CHECKPOINT,
  P: Tile.POP_WALL,
  F: Tile.FAKE_EXIT,
  B: Tile.SIDE_SPIKE,
  X: Tile.REVERSE_CONTROLS,
};

export function parseAsciiRoom(rows: readonly string[]): TileType[] {
  if (rows.length !== GRID_ROWS) {
    throw new Error(`Expected ${GRID_ROWS} rows, got ${rows.length}`);
  }
  const cols = rows[0]?.length ?? GRID_COLS;
  if (cols < GRID_COLS) {
    throw new Error(`Expected at least ${GRID_COLS} cols, got ${cols}`);
  }
  const tiles: TileType[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    const line = rows[r];
    if (line.length !== cols) {
      throw new Error(`Row ${r} expected ${cols} cols, got ${line.length}`);
    }
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      const tile = CHAR_MAP[ch];
      if (tile === undefined) {
        throw new Error(`Unknown tile char "${ch}" at (${c},${r})`);
      }
      tiles.push(tile);
    }
  }
  return tiles;
}

/**
 * 6 redesigned 14x9 Bootcamp rooms with 1-tile outer borders, varied vertical geometry,
 * deadpan spoiler-free labels, and 2-beat "Double-Cross" troll combos!
 */
export const BOOTCAMP_ROOMS: readonly RoomData[] = [
  {
    // Double-Cross: Concealed Ghost Floor pit (cols 5-6) -> jumping over it lands on
    // Delayed Pop-Up Spikes (cols 8-9) right before the elevated Exit ledge!
    id: 'bootcamp-1',
    name: 'ROOM 01',
    subtitle: 'Just walk right.',
    tiles: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#..........E.#',
      '#S..#.....####',
      '#####GG#DD####',
      '#####^^#######',
    ]),
  },
  {
    // Double-Cross: Running Exit Door (col 9) bolts LEFT past the player into the far corner
    // while a low disguised Ceiling Slam (cols 8-9, row 2) drops violently onto the old door spot!
    id: 'bootcamp-2',
    name: 'ROOM 02',
    subtitle: 'Easy money.',
    tiles: parseAsciiRoom([
      '##############',
      '#.......######',
      '#.......#AA###',
      '#..........###',
      '#..........###',
      '#..........###',
      '#..S...#.R.###',
      '##G##..#######',
      '##^##^^#######',
    ]),
  },
  {
    // Double-Cross: Narrow platform hops where the 2nd stepping platform (cols 7-8) vanishes
    // mid-jump + low disguised Ceiling Slam (col 11, row 3) right before the goal at col 12!
    id: 'bootcamp-3',
    name: 'ROOM 03',
    subtitle: 'Mind the gap.',
    tiles: parseAsciiRoom([
      '##############',
      '#.........####',
      '#.........####',
      '#.........#A##',
      '#............#',
      '#.......G...E#',
      '#S..##....####',
      '###..........#',
      '###^^^^^^^^^^#',
    ]),
  },
  {
    // Double-Cross: Hidden mid-jump Gravity Flip (col 4, row 4) launches normal jumpers into
    // disguised ceiling Delayed Spikes (cols 4-5, row 0). Clearing it requires a low tap-hop
    // across the pit, hitting the safe Gravity Flip (col 7, row 4), and chasing a ceiling
    // door (col 10, row 1) that scoots 1 tile right!
    id: 'bootcamp-4',
    name: 'ROOM 04',
    subtitle: 'Normal physics.',
    tiles: parseAsciiRoom([
      '####DD########',
      '#.........R..#',
      '#............#',
      '#............#',
      '#...V..V.....#',
      '#............#',
      '#S...........#',
      '####..########',
      '####^^########',
    ]),
  },
  {
    // Double-Cross: Running past cols 3-4 triggers Delayed Spikes behind you; touching the
    // Fake Checkpoint flag (col 6) flings you backward straight into the newly-popped spikes!
    // Real path: jump OVER the checkpoint flag onto the elevated exit!
    id: 'bootcamp-5',
    name: 'ROOM 05',
    subtitle: 'Take a breather.',
    tiles: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#..........E.#',
      '#.........####',
      '#S....T......#',
      '###DD###G#####',
      '########^#####',
    ]),
  },
  {
    // Finale ("Trust Nothing"): Fast 4-beat gauntlet:
    // Ghost Floor (cols 4-5) -> Running Door (col 7 bolts right to col 11)
    // -> Ceiling Slam (col 9) -> Delayed Spike (col 10) right at the finish line!
    id: 'bootcamp-6',
    name: 'ROOM 06',
    subtitle: 'Trust nothing.',
    tiles: parseAsciiRoom([
      '##############',
      '#.......#A####',
      '#............#',
      '#............#',
      '#............#',
      '#S...........#',
      '###....R.....#',
      '####GG###D####',
      '####^^########',
    ]),
  },
];

export interface BuilderStarterTemplate {
  name: string;
  tiles: readonly TileType[];
}

export const BUILDER_STARTERS: readonly BuilderStarterTemplate[] = [
  {
    name: 'Flat Pit Corridor',
    tiles: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]),
  },
  {
    name: 'Gap Bridge',
    tiles: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#...........E#',
      '#S..##..##.###',
      '###..........#',
      '###^^^^^^^^^^#',
    ]),
  },
  {
    name: 'Low-Ceiling Gauntlet',
    tiles: parseAsciiRoom([
      '##############',
      '#......#######',
      '#......#######',
      '#............#',
      '#............#',
      '#S..........E#',
      '###..#########',
      '###..#########',
      '###^^#########',
    ]),
  },
];

export function createBuilderStarterTiles(index = 0): TileType[] {
  const tpl = BUILDER_STARTERS[((index % BUILDER_STARTERS.length) + BUILDER_STARTERS.length) % BUILDER_STARTERS.length];
  return [...tpl.tiles];
}
