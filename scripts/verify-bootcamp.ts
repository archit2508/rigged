import { BOOTCAMP_ROOMS } from '../src/levels/bootcamp.ts';
import { Simulation } from '../src/engine/simulation.ts';
import { simulateBlindVictims } from '../src/engine/bots.ts';
import { encodeRoomPayload, decodeRoomPayload } from '../src/levels/codec.ts';
import {
  GRID_COLS,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type RoomData,
} from '../src/engine/types.ts';
import { tileIndex } from '../src/engine/simulation.ts';

function runInputs(room: RoomData, inputs: number[]): {
  won: boolean;
  status: string;
  tick: number;
  activeTicks: number;
  x: number;
  y: number;
  cause?: string;
} {
  const sim = new Simulation(room);
  for (const mask of inputs) {
    if (sim.status !== 'playing') break;
    sim.step(mask);
  }
  return {
    won: sim.status === 'won',
    status: sim.status,
    tick: sim.tick,
    activeTicks: sim.activeTicks,
    x: Math.round(sim.player.x),
    y: Math.round(sim.player.y),
    cause: sim.player.deathCause,
  };
}

/**
 * Verify peak jump height is ~2.3 tiles and timer starts on first input.
 */
function verifyPhysicsSpecs(): void {
  const flatRoom = BOOTCAMP_ROOMS[0];
  const sim = new Simulation(flatRoom);
  // Idle for 20 ticks -> timer MUST remain 0!
  for (let i = 0; i < 20; i++) sim.step(0);
  if (sim.activeTicks !== 0 || sim.hasMoved) {
    throw new Error(`Timer started before input! activeTicks=${sim.activeTicks}`);
  }
  const startY = sim.player.y;
  let minY = startY;
  for (let i = 0; i < 45; i++) {
    sim.step(i < 24 ? INPUT_JUMP : 0);
    if (sim.player.y < minY) minY = sim.player.y;
  }
  const jumpHeightTiles = (startY - minY) / TILE_SIZE;
  console.log(
    `Physics check: Max jump height = ${jumpHeightTiles.toFixed(2)} tiles (target ~2.30) | Timer waits for first input: OK\n`,
  );
  if (jumpHeightTiles < 2.15 || jumpHeightTiles > 2.45) {
    throw new Error(`Jump height out of spec: ${jumpHeightTiles.toFixed(2)} tiles`);
  }
}

function findWinningInputs(room: RoomData): number[] | null {
  const R = INPUT_RIGHT;
  const RJ = INPUT_RIGHT | INPUT_JUMP;
  const L = INPUT_LEFT;
  const LJ = INPUT_LEFT | INPUT_JUMP;

  type Node = {
    inputs: number[];
    sim: Simulation;
    score: number;
  };

  function cloneAndRun(inputs: number[]): Simulation {
    const s = new Simulation(room);
    for (const m of inputs) s.step(m);
    return s;
  }

  function goalPos(sim: Simulation): { gx: number; gy: number; settledDoor: boolean } {
    if (sim.runningDoors.length > 0) {
      const d = sim.runningDoors[0];
      return {
        gx: d.phase === 'disguised' ? d.x + 24 : d.targetX + 24,
        gy: d.phase === 'disguised' ? d.y + 24 : d.targetY + 24,
        settledDoor: d.phase !== 'disguised',
      };
    }
    for (let i = 0; i < sim.tiles.length; i++) {
      if (sim.tiles[i] === 3) {
        return {
          gx: (i % GRID_COLS) * TILE_SIZE + 24,
          gy: Math.floor(i / GRID_COLS) * TILE_SIZE + 24,
          settledDoor: true,
        };
      }
    }
    return { gx: 600, gy: 240, settledDoor: true };
  }

  function scoreSim(sim: Simulation): number {
    const p = sim.player;
    const { gx, gy, settledDoor } = goalPos(sim);
    const dist = Math.hypot(p.x + p.w * 0.5 - gx, p.y + p.h * 0.5 - gy);
    let bonus = 0;
    if (settledDoor && sim.runningDoors.length > 0) bonus += 450;
    if (sim.runningDoors.length > 0 && sim.runningDoors[0].phase === 'settled') bonus += 240;
    for (const a of sim.ceilingSlams) {
      if (a.phase === 'landed') bonus += 90;
    }
    if (p.gravityDir === -1 && gy < TILE_SIZE * 2.5) bonus += 160;
    return bonus - dist;
  }

  const actions: number[][] = [
    Array(8).fill(R),
    Array(14).fill(R),
    Array(8).fill(L),
    Array(14).fill(L),
    Array(10).fill(0),
    [...Array(5).fill(RJ), ...Array(10).fill(R)], // crisp tap-hop right!
    [...Array(11).fill(RJ), ...Array(11).fill(R)], // medium jump right
    [...Array(20).fill(RJ), ...Array(10).fill(R)], // full jump right
    [...Array(6).fill(LJ), ...Array(10).fill(L)], // short hop left
    [...Array(18).fill(LJ), ...Array(10).fill(L)], // full jump left
    [...Array(18).fill(INPUT_JUMP), ...Array(8).fill(0)], // straight vertical jump (e.g. into ceiling flip!)
    [...Array(9).fill(R), ...Array(12).fill(L)], // bait & retreat!
  ];

  let beam: Node[] = [{ inputs: [], sim: new Simulation(room), score: -1000 }];

  for (let depth = 0; depth < 24; depth++) {
    const next: Node[] = [];
    const seen = new Set<string>();

    for (const node of beam) {
      for (const act of actions) {
        const nextInputs = node.inputs.concat(act);
        if (nextInputs.length > 520) continue;
        const sim = cloneAndRun(nextInputs);
        if (sim.status === 'won') {
          return nextInputs;
        }
        if (sim.status === 'dead') continue;

        const p = sim.player;
        const doorKey = sim.runningDoors.map((d) => `${d.phase}:${Math.round(d.x / 24)}`).join(',');
        const anvilKey = sim.ceilingSlams.map((a) => a.phase[0]).join('');
        const key = `${Math.round(p.x / 18)}:${Math.round(p.y / 18)}:${p.gravityDir}:${doorKey}:${anvilKey}`;
        if (seen.has(key)) continue;
        seen.add(key);

        next.push({
          inputs: nextInputs,
          sim,
          score: scoreSim(sim),
        });
      }
    }

    next.sort((a, b) => b.score - a.score);
    beam = next.slice(0, 95);
    if (beam.length === 0) break;
  }

  return null;
}

console.log('=== RIGGED! v1.1 Headless 14x9 Room & Physics Verification ===\n');
verifyPhysicsSpecs();

let allPassed = true;

for (let i = 0; i < BOOTCAMP_ROOMS.length; i++) {
  const room = BOOTCAMP_ROOMS[i];
  const payload = encodeRoomPayload(room.tiles, room.name);
  const decoded = decodeRoomPayload(payload);
  const codecOk =
    decoded !== null &&
    decoded.tiles.length === room.tiles.length &&
    decoded.tiles.every((t, idx) => t === room.tiles[idx]);

  const winningInputs = findWinningInputs(room);

  let deterministicOk = false;
  let winSeconds = 'N/A';
  if (winningInputs) {
    const r1 = runInputs(room, winningInputs);
    const r2 = runInputs(room, winningInputs);
    deterministicOk =
      r1.won &&
      r2.won &&
      r1.tick === r2.tick &&
      r1.x === r2.x &&
      r1.y === r2.y;
    winSeconds = (r1.activeTicks / 60).toFixed(2) + 's';
  }

  const victims = simulateBlindVictims(room, 0);

  const ok = codecOk && Boolean(winningInputs) && deterministicOk && victims.victimsTrapped >= 5;
  if (!ok) allPassed = false;

  console.log(
    `${room.name} ("${room.subtitle}"): ${ok ? 'PASS' : 'FAIL'} | ` +
      `Beat in ${winSeconds} | Codec: ${codecOk ? 'OK' : 'ERR'} (len ${payload.length}) | ` +
      `Deterministic: ${deterministicOk ? 'OK' : 'ERR'} | ` +
      `Blind Victims: ${victims.victimsTrapped}/${victims.totalVictims} trapped (Clear Rate: ${victims.clearRate}%)`,
  );
}

if (!allPassed) {
  process.exit(1);
}

// Verify Room 2 Running Exit Door: bouncy pit arc + settles strictly on SOLID (not Ghost Floor!)
{
  const r2 = BOOTCAMP_ROOMS[1];
  const sim = new Simulation(r2);
  // Move player directly to approach the Running Door at col 9
  sim.hasMoved = true;
  sim.player.x = 7.6 * TILE_SIZE;
  sim.player.y = 6 * TILE_SIZE - sim.player.h;
  let minDoorY = 9999;
  for (let t = 0; t < 35; t++) {
    sim.step(0);
    const d = sim.runningDoors[0];
    if (d && d.y < minDoorY) minDoorY = d.y;
  }
  const door = sim.runningDoors[0];
  const restCol = Math.round(door.x / TILE_SIZE);
  const restRow = Math.round(door.y / TILE_SIZE);
  const tileBelow = r2.tiles[tileIndex(restCol, restRow + 1)];
  const bouncedHigh = door.originRow * TILE_SIZE - minDoorY > 35;
  if (door.phase !== 'settled' || tileBelow !== Tile.SOLID || !bouncedHigh) {
    throw new Error(
      `Room 2 door check failed: phase=${door.phase}, rest=(${restCol},${restRow}), below=${tileBelow}, bouncedHigh=${bouncedHigh}`,
    );
  }
  console.log(
    `\nRoom 2 Running Door check: PASS | Bounced ${(door.originRow * TILE_SIZE - minDoorY).toFixed(0)}px across pit -> settled at (${restCol},${restRow}) on SOLID brick`,
  );
}

// Verify Room 3 final Ceiling Slam: rushing straight into the door gets caught & bonked!
{
  const r3 = BOOTCAMP_ROOMS[2];
  const sim = new Simulation(r3);
  sim.hasMoved = true;
  // Place player just landing on col 10 (goal ledge) and rushing full-speed right into E at col 12
  sim.player.x = 10.0 * TILE_SIZE;
  sim.player.y = 6 * TILE_SIZE - sim.player.h;
  sim.player.vx = 262;
  sim.player.onGround = true;
  for (let t = 0; t < 45; t++) {
    if (sim.status !== 'playing') break;
    sim.step(INPUT_RIGHT);
  }
  if (sim.status !== 'dead' || sim.player.deathCause !== 'anvil') {
    throw new Error(
      `Room 3 rusher check failed: expected anvil bonk, got status=${sim.status}, cause=${sim.player.deathCause}`,
    );
  }
  console.log(
    `Room 3 Ceiling Slam rusher check: PASS | Rusher caught & BONKED in ${(sim.tick / 60).toFixed(2)}s (bait-and-hop verified above)`,
  );
}

console.log('\nAll 6 redesigned 14x9 Double-Cross rooms verified beatable, deterministic, and brutal!');
