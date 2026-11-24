import {
  GRID_COLS,
  GRID_ROWS,
  TILE_PALETTE,
  Tile,
  type RoomData,
  type TileType,
} from '../engine/types.ts';
import { tileIndex } from '../engine/simulation.ts';
import {
  BUILDER_STARTERS,
  type BuilderStarterTemplate,
} from '../levels/bootcamp.ts';

const VALID_TRAP_TILES: ReadonlySet<TileType> = new Set([
  Tile.SPIKE,
  ...TILE_PALETTE.filter((item) => item.isLieTrigger).map((item) => item.id),
]);

export class RoomEditorState {
  tiles: TileType[];
  selectedTile: TileType = Tile.GHOST_FLOOR;
  roomName = 'My Evil Trap';
  hover: { col: number; row: number } | null = null;
  starterIndex = 0;
  private undoStack: TileType[][] = [];
  private getStarters: () => readonly BuilderStarterTemplate[];

  constructor(
    initialTiles?: TileType[],
    startersProvider: () => readonly BuilderStarterTemplate[] = () => BUILDER_STARTERS,
  ) {
    this.getStarters = startersProvider;
    const starters = this.getStarters();
    this.tiles = initialTiles
      ? [...initialTiles]
      : [...(starters[0]?.tiles ?? BUILDER_STARTERS[0].tiles)];
  }

  pushUndo(): void {
    this.undoStack.push([...this.tiles]);
    if (this.undoStack.length > 30) {
      this.undoStack.shift();
    }
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.tiles = prev;
    return true;
  }

  selectStarter(index: number): { index: number; total: number; name: string } {
    this.pushUndo();
    const starters = this.getStarters();
    const list = starters.length > 0 ? starters : BUILDER_STARTERS;
    const safeIdx = ((index % list.length) + list.length) % list.length;
    this.starterIndex = safeIdx;
    this.tiles = [...list[this.starterIndex].tiles];
    return {
      index: this.starterIndex + 1,
      total: list.length,
      name: list[this.starterIndex].name,
    };
  }

  cycleStarter(): { index: number; total: number; name: string } {
    return this.selectStarter(this.starterIndex + 1);
  }

  clearInterior(): void {
    this.pushUndo();
    const next: TileType[] = new Array(GRID_COLS * GRID_ROWS).fill(Tile.EMPTY);
    for (let c = 0; c < GRID_COLS; c++) {
      next[tileIndex(c, 0)] = Tile.SOLID;
      next[tileIndex(c, GRID_ROWS - 1)] = Tile.SOLID;
    }
    for (let r = 0; r < GRID_ROWS; r++) {
      next[tileIndex(0, r)] = Tile.SOLID;
      next[tileIndex(GRID_COLS - 1, r)] = Tile.SOLID;
    }
    next[tileIndex(1, GRID_ROWS - 2)] = Tile.START;
    next[tileIndex(GRID_COLS - 2, GRID_ROWS - 2)] = Tile.EXIT;
    this.tiles = next;
  }

  loadFromRoom(room: RoomData): void {
    this.pushUndo();
    this.tiles = [...room.tiles];
    this.roomName = room.name.slice(0, 24);
  }

  paintCell(col: number, row: number, tile: TileType): boolean {
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return false;
    const idx = tileIndex(col, row);
    if (this.tiles[idx] === tile) return false;

    // Enforce single START tile cleanly
    if (tile === Tile.START) {
      for (let i = 0; i < this.tiles.length; i++) {
        if (this.tiles[i] === Tile.START) {
          this.tiles[i] = Tile.EMPTY;
        }
      }
    }

    this.tiles[idx] = tile;
    return true;
  }

  validate(): { ok: boolean; error?: string } {
    if (!this.tiles.includes(Tile.START)) {
      return { ok: false, error: 'Place a Start point first!' };
    }
    if (!this.tiles.includes(Tile.EXIT) && !this.tiles.includes(Tile.RUNNING_EXIT)) {
      return { ok: false, error: 'Place an Exit Door (or Running Door) first!' };
    }
    const hasTrap = this.tiles.some((t) => VALID_TRAP_TILES.has(t));
    if (!hasTrap) {
      return { ok: false, error: 'Place at least 1 trap before verifying!' };
    }
    return { ok: true };
  }

  toRoomData(): RoomData {
    return {
      id: 'editor-draft',
      name: this.roomName.trim() || 'My Evil Trap',
      subtitle: 'Verify Mode — Beat your own room to publish!',
      tiles: [...this.tiles],
      isCustom: true,
      verified: false,
    };
  }
}
