import {
  CHAPTER_2_ROOMS,
  CHAPTER_3_ROOMS,
  CHAPTER_4_ROOMS,
  OFFICIAL_CHAPTERS,
} from '../src/levels/chapters.ts';
import { Simulation, tileIndex } from '../src/engine/simulation.ts';
import {
  GRID_COLS,
  GRID_ROWS,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type CheckpointSnapshot,
  type RoomData,
} from '../src/engine/types.ts';

function isSolidFloorTile(t: number): boolean {
  return (
    t === Tile.SOLID ||
    t === Tile.GHOST_FLOOR ||
    t === Tile.DELAYED_SPIKE ||
    t === Tile.SIDE_SPIKE
  );
}

/**
 * Counts how many distinct floor/ceiling elevation transitions occur across playable interior columns.
 * Guarantees wide scrolling stages have true vertical silhouettes rather than flat row-7 hallways.
 */
export function countElevationChanges(room: RoomData): number {
  const cols = room.cols ?? GRID_COLS;
  const rows = room.rows ?? GRID_ROWS;

  let prevFloorRow: number | null = null;
  let floorChanges = 0;
  let prevCeilRow: number | null = null;
  let ceilChanges = 0;

  for (let c = 1; c < cols - 1; c++) {
    // Find highest walkable surface row in interior (rows 2..rows-2) where row above is non-solid
    let floorRow: number | null = null;
    for (let r = rows - 2; r >= 2; r--) {
      const cur = room.tiles[tileIndex(c, r, cols)];
      const above = room.tiles[tileIndex(c, r - 1, cols)];
      if (isSolidFloorTile(cur) && !isSolidFloorTile(above)) {
        floorRow = r;
      }
    }
    if (floorRow !== null) {
      if (prevFloorRow !== null && floorRow !== prevFloorRow) {
        floorChanges++;
      }
      prevFloorRow = floorRow;
    }

    // Track lowest ceiling row hanging down into rows 1..3
    let ceilRow = 0;
    for (let r = 1; r <= 3; r++) {
      if (isSolidFloorTile(room.tiles[tileIndex(c, r, cols)])) {
        ceilRow = r;
      } else {
        break;
      }
    }
    if (prevCeilRow !== null && ceilRow !== prevCeilRow) {
      ceilChanges++;
    }
    prevCeilRow = ceilRow;
  }

  return floorChanges + Math.floor(ceilChanges / 2);
}

interface SegmentGoal {
  kind: 'checkpoint' | 'win';
  col: number;
  row: number;
}

function getRoomCheckpoints(room: RoomData): Array<{ col: number; row: number }> {
  const cols = room.cols ?? GRID_COLS;
  const rows = room.rows ?? GRID_ROWS;
  const cps: Array<{ col: number; row: number }> = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (room.tiles[tileIndex(c, r, cols)] === Tile.CHECKPOINT) {
        cps.push({ col: c, row: r });
      }
    }
  }
  return cps;
}

function findExitPos(sim: Simulation): { gx: number; gy: number; settledDoor: boolean } {
  if (sim.runningDoors.length > 0) {
    const d = sim.runningDoors[0];
    return {
      gx: d.phase === 'disguised' ? d.x + 24 : d.targetX + 24,
      gy: d.phase === 'disguised' ? d.y + 24 : d.targetY + 24,
      settledDoor: d.phase !== 'disguised',
    };
  }
  for (let i = 0; i < sim.tiles.length; i++) {
    if (sim.tiles[i] === Tile.EXIT) {
      return {
        gx: (i % sim.cols) * TILE_SIZE + 24,
        gy: Math.floor(i / sim.cols) * TILE_SIZE + 24,
        settledDoor: true,
      };
    }
  }
  return { gx: (sim.cols - 2) * TILE_SIZE, gy: 6 * TILE_SIZE, settledDoor: true };
}

/**
 * Beam-search solver for a single segment (START -> CP1, CP1 -> CP2, ..., last CP -> WIN).
 * Respects reversed controls automatically by providing both physical L and R macros!
 */
function solveSegment(
  room: RoomData,
  startSnapshot: CheckpointSnapshot | null,
  activatedCheckpoints: ReadonlySet<string>,
  goal: SegmentGoal,
): { ok: boolean; ticks: number; nextSnapshot: CheckpointSnapshot | null } {
  const R = INPUT_RIGHT;
  const RJ = INPUT_RIGHT | INPUT_JUMP;
  const L = INPUT_LEFT;
  const LJ = INPUT_LEFT | INPUT_JUMP;

  const actions: number[][] = [
    Array(8).fill(R),
    Array(14).fill(R),
    Array(8).fill(L),
    Array(14).fill(L),
    Array(10).fill(0),
    [...Array(5).fill(RJ), ...Array(9).fill(R)],
    [...Array(11).fill(RJ), ...Array(10).fill(R)],
    [...Array(20).fill(RJ), ...Array(10).fill(R)],
    [...Array(5).fill(LJ), ...Array(9).fill(L)],
    [...Array(11).fill(LJ), ...Array(10).fill(L)],
    [...Array(20).fill(LJ), ...Array(10).fill(L)],
    [...Array(18).fill(INPUT_JUMP), ...Array(8).fill(0)],
    [...Array(8).fill(R), ...Array(12).fill(L)],
    [...Array(8).fill(L), ...Array(12).fill(R)],
  ];

  type Node = {
    inputs: number[];
    score: number;
  };

  function replay(inputs: number[]): { sim: Simulation; hitGoal: boolean; nextSnap: CheckpointSnapshot | null } {
    const sim = new Simulation(room, {
      checkpointSnapshot: startSnapshot,
      activatedCheckpoints,
    });
    let nextSnap: CheckpointSnapshot | null = null;
    for (const m of inputs) {
      if (sim.status !== 'playing') break;
      const evs = sim.step(m);
      for (const ev of evs) {
        if (
          goal.kind === 'checkpoint' &&
          ev.type === 'checkpoint' &&
          ev.col === goal.col &&
          ev.row === goal.row
        ) {
          nextSnap = ev.snapshot;
          return { sim, hitGoal: true, nextSnap };
        }
      }
      if (sim.status === 'won') {
        return { sim, hitGoal: true, nextSnap };
      }
    }
    return { sim, hitGoal: false, nextSnap };
  }

  function scoreSim(sim: Simulation): number {
    const p = sim.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    let gx: number;
    let gy: number;
    let bonus = 0;

    if (goal.kind === 'checkpoint') {
      gx = goal.col * TILE_SIZE + 24;
      gy = goal.row * TILE_SIZE + 24;
    } else {
      const ex = findExitPos(sim);
      gx = ex.gx;
      gy = ex.gy;
      if (ex.settledDoor && sim.runningDoors.length > 0) bonus += 350;
      if (sim.runningDoors.length > 0 && sim.runningDoors[0].phase === 'settled') bonus += 200;
      if (p.gravityDir === -1 && gy < TILE_SIZE * 2.5) bonus += 160;
    }

    const dx = Math.abs(gx - pcx);
    const dy = Math.abs(gy - pcy);
    for (const a of sim.ceilingSlams) {
      if (a.phase === 'landed') bonus += 70;
    }
    return bonus - (dx + dy * 0.75);
  }

  let beam: Node[] = [{ inputs: [], score: -99999 }];
  const maxDepth = 28;

  for (let depth = 0; depth < maxDepth; depth++) {
    const next: Node[] = [];
    const seen = new Set<string>();

    for (const node of beam) {
      for (const act of actions) {
        const nextInputs = node.inputs.concat(act);
        if (nextInputs.length > 520) continue;
        const { sim, hitGoal, nextSnap } = replay(nextInputs);
        if (hitGoal) {
          return { ok: true, ticks: sim.activeTicks || sim.tick, nextSnapshot: nextSnap };
        }
        if (sim.status === 'dead') continue;

        const p = sim.player;
        const doorKey = sim.runningDoors.map((d) => `${d.phase[0]}:${Math.round(d.x / 24)}`).join(',');
        const anvilKey = sim.ceilingSlams.map((a) => a.phase[0]).join('');
        const key = `${Math.round(p.x / 18)}:${Math.round(p.y / 18)}:${p.gravityDir}:${p.controlsReversed ? 1 : 0}:${doorKey}:${anvilKey}`;
        if (seen.has(key)) continue;
        seen.add(key);

        next.push({ inputs: nextInputs, score: scoreSim(sim) });
      }
    }

    next.sort((a, b) => b.score - a.score);
    beam = next.slice(0, 95);
    if (beam.length === 0) break;
  }

  return { ok: false, ticks: 0, nextSnapshot: null };
}

function verifyCampaign(): void {
  console.log('=== RIGGED WS2 Campaign Verifier (Chapters 2–4, Levels 07–24) ===\n');

  const wideRooms = [...CHAPTER_2_ROOMS, ...CHAPTER_3_ROOMS, ...CHAPTER_4_ROOMS];
  let allOk = true;

  for (const room of wideRooms) {
    const cols = room.cols ?? GRID_COLS;
    const rows = room.rows ?? GRID_ROWS;
    const simCheck = new Simulation(room);

    // 1. Zero spawn deaths
    for (let t = 0; t < 15; t++) simCheck.step(0);
    if (simCheck.status !== 'playing') {
      console.error(`FAIL ${room.name} (${room.id}): kills idle player at spawn!`);
      allOk = false;
      continue;
    }

    // 2. No blocked SIDE_SPIKEs
    let deadDarts = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (room.tiles[tileIndex(c, r, cols)] === Tile.SIDE_SPIKE) {
          const leftOpen = c - 1 >= 0 && !simCheck.isCellSolid(c - 1, r);
          const rightOpen = c + 1 < cols && !simCheck.isCellSolid(c + 1, r);
          if (!leftOpen && !rightOpen) deadDarts++;
        }
      }
    }

    // 3. Elevation changes >= 2
    const elevChanges = countElevationChanges(room);

    // 4. Chapter 4 Devil Pack must have >= 2 Evil Director events
    const isCh4 = room.id.startsWith('ch4-');
    const eventCount = room.events?.length ?? 0;
    const eventsOk = !isCh4 || eventCount >= 2;

    // 5. Segment-by-segment beatability solver (START -> CP1 -> ... -> WIN)
    const cps = getRoomCheckpoints(room);
    let snap: CheckpointSnapshot | null = null;
    const activated = new Set<string>();
    let segmentsPassed = 0;
    let totalTicks = 0;
    let segmentFail = '';

    for (let i = 0; i < cps.length; i++) {
      const cp = cps[i];
      const res = solveSegment(room, snap, activated, {
        kind: 'checkpoint',
        col: cp.col,
        row: cp.row,
      });
      if (!res.ok) {
        segmentFail = `Failed segment -> CP${i + 1} (${cp.col},${cp.row})`;
        break;
      }
      segmentsPassed++;
      totalTicks += res.ticks;
      snap = res.nextSnapshot;
      activated.add(`${cp.col},${cp.row}`);
    }

    if (!segmentFail) {
      const winRes = solveSegment(room, snap, activated, { kind: 'win', col: cols - 2, row: 6 });
      if (!winRes.ok) {
        segmentFail = `Failed final segment -> EXIT`;
      } else {
        segmentsPassed++;
        totalTicks += winRes.ticks;
      }
    }

    const passed = deadDarts === 0 && elevChanges >= 2 && eventsOk && !segmentFail;
    if (!passed) allOk = false;

    console.log(
      `${room.name} (${room.id}, ${cols} cols): ${passed ? 'PASS' : 'FAIL'} | ` +
        `ElevChanges: ${elevChanges} | Events: ${eventCount} | DeadDarts: ${deadDarts} | ` +
        `Segments: ${segmentsPassed}/${cps.length + 1} (${(totalTicks / 60).toFixed(2)}s)` +
        (segmentFail ? ` | ERR: ${segmentFail}` : ''),
    );
  }

  // Confirm total campaign count
  const totalLevels = OFFICIAL_CHAPTERS.reduce((sum, ch) => sum + ch.rooms.length, 0);
  if (totalLevels !== 24) {
    console.error(`Expected 24 official levels, found ${totalLevels}`);
    allOk = false;
  }

  if (!allOk) {
    process.exit(1);
  }
  console.log('\nAll 18 wide Chapters 2–4 stages verified vertical, bug-free, and 100% beatable!');
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/verify-campaign.ts')) {
  verifyCampaign();
}
