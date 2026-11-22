import {
  GRID_COLS,
  GRID_ROWS,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type RecordedRun,
  type RoomData,
  type TileType,
} from './types.ts';
import { Simulation, tileIndex } from './simulation.ts';

export const FAIL_REEL_TICKS = 480; // Up to 8.0s so all 6 staggered runners (0.5s apart) get full runway

type Archetype = 'clueless' | 'jumpy' | 'cautious' | 'speedrunner' | 'paranoid' | 'sweat';

interface BotProfile {
  archetype: Archetype;
  name: string;
  color: string;
  startTick: number; // Staggered 0.50s (30 ticks) apart so every dummy run reads clearly!
  jumpHoldTicks: number;
  lookAheadPx: number;
}

const BOT_PROFILES: readonly BotProfile[] = [
  { archetype: 'clueless', name: 'Clueless', color: '#ef4444', startTick: 0, jumpHoldTicks: 14, lookAheadPx: 18 },
  { archetype: 'jumpy', name: 'Jumpy', color: '#f59e0b', startTick: 30, jumpHoldTicks: 15, lookAheadPx: 22 },
  { archetype: 'cautious', name: 'Cautious', color: '#3b82f6', startTick: 60, jumpHoldTicks: 16, lookAheadPx: 26 },
  { archetype: 'speedrunner', name: 'Speedrun', color: '#ec4899', startTick: 90, jumpHoldTicks: 21, lookAheadPx: 30 },
  { archetype: 'paranoid', name: 'Paranoid', color: '#14b8a6', startTick: 120, jumpHoldTicks: 11, lookAheadPx: 24 },
  { archetype: 'sweat', name: '2nd-Try', color: '#8b5cf6', startTick: 150, jumpHoldTicks: 19, lookAheadPx: 28 },
];

export interface FailReelSummary {
  runs: RecordedRun[];
  totalVictims: number;
  victimsTrapped: number;
  clearRate: number;
}

interface KnownTrapCluster {
  type: TileType;
  col: number;
  row: number;
}

/**
 * Naive appearance check: blind runners see GHOST_FLOOR, DELAYED_SPIKE, and CEILING_SLAM
 * as innocent solid bricks, RUNNING_EXIT as the real EXIT, and ignore GRAVITY_FLIP / TROLL_SPRING.
 */
function looksSolidToBlindBot(tiles: readonly TileType[], col: number, row: number): boolean {
  if (col < 0 || col >= GRID_COLS) return true;
  if (row < 0 || row >= GRID_ROWS) return false;
  const t = tiles[tileIndex(col, row)];
  return (
    t === Tile.SOLID ||
    t === Tile.GHOST_FLOOR ||
    t === Tile.DELAYED_SPIKE ||
    t === Tile.CEILING_SLAM
  );
}

function findPerceivedGoalX(sim: Simulation): number {
  for (const d of sim.runningDoors) {
    if (d.phase === 'settled' || d.phase === 'scurrying') {
      return d.x + TILE_SIZE * 0.5;
    }
    return d.originCol * TILE_SIZE + TILE_SIZE * 0.5;
  }
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if (sim.tiles[tileIndex(c, r)] === Tile.EXIT) {
        return c * TILE_SIZE + TILE_SIZE * 0.5;
      }
    }
  }
  return (GRID_COLS - 2) * TILE_SIZE;
}

/**
 * Identify the first 2 distinct trap columns along the room (from Spawn toward Goal)
 * so the "2nd-Try" sweat archetype can remember and actively dodge/bait the first 1-2 traps!
 */
function findEarlyTrapsForSweat(room: RoomData): KnownTrapCluster[] {
  let startCol = 1;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if (room.tiles[tileIndex(c, r)] === Tile.START) startCol = c;
    }
  }

  const found: KnownTrapCluster[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const t = room.tiles[tileIndex(c, r)];
      if (
        t === Tile.GHOST_FLOOR ||
        t === Tile.DELAYED_SPIKE ||
        t === Tile.CEILING_SLAM ||
        t === Tile.TROLL_SPRING
      ) {
        found.push({ type: t, col: c, row: r });
      }
    }
  }

  // Sort by horizontal distance from Start so "2nd-Try" learns Trap #1 & Trap #2 first!
  found.sort((a, b) => Math.abs(a.col - startCol) - Math.abs(b.col - startCol));

  const clusters: KnownTrapCluster[] = [];
  for (const item of found) {
    // Group contiguous tiles of the same trap type into 1 learned trap beat
    const sameCluster = clusters.some(
      (k) => k.type === item.type && Math.abs(k.col - item.col) <= 1 && k.row === item.row,
    );
    if (!sameCluster) {
      clusters.push(item);
      if (clusters.length >= 2) break;
    }
  }
  return clusters;
}

/**
 * Simulate 6 staggered human-archetype runner bots deterministically in parallel room timelines.
 * Yields believable staggered chaos, deep-room trap showcases, and realistic 0%-33% clear rates.
 */
export function simulateBlindVictims(room: RoomData, seedOffset = 0): FailReelSummary {
  const runs: RecordedRun[] = [];
  const earlyTraps = findEarlyTrapsForSweat(room);

  for (let i = 0; i < BOT_PROFILES.length; i++) {
    const profile = BOT_PROFILES[i];
    const sim = new Simulation(room);
    const inputs: number[] = [];

    // Small deterministic stagger variation when re-running traffic
    const jitter = (seedOffset * 3 + i * 5) % 6;
    const startTick = profile.startTick + (i === 0 ? 0 : jitter);

    let jumpHoldRemaining = 0;
    let pauseTicks = 0;
    let retreatTicks = 0;
    let bunnyHopCooldown = 14 + (seedOffset * 7 + i * 3) % 10;
    let paranoidTimer = 22 + (seedOffset * 11) % 16;
    let stuckTicks = 0;
    let lastX = sim.player.x;
    let anvilBaitCooldown = 0;

    for (let t = 0; t < FAIL_REEL_TICKS; t++) {
      if (sim.status !== 'playing') break;

      let mask = 0;
      if (t >= startTick) {
        const localT = t - startTick;
        const p = sim.player;
        const pcx = p.x + p.w * 0.5;
        const goalX = findPerceivedGoalX(sim);
        const dir: 1 | -1 = goalX >= pcx ? 1 : -1;

        const aheadX = pcx + dir * (p.w * 0.5 + profile.lookAheadPx);
        const aheadCol = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(aheadX / TILE_SIZE)));
        const footRow = Math.max(
          0,
          Math.min(
            GRID_ROWS - 1,
            Math.floor((p.gravityDir === 1 ? p.y + p.h - 2 : p.y + 2) / TILE_SIZE),
          ),
        );
        const supportRow = footRow + p.gravityDir;

        const wallAhead = looksSolidToBlindBot(sim.tiles, aheadCol, footRow);
        const spikeAhead =
          aheadCol >= 0 &&
          aheadCol < GRID_COLS &&
          sim.tiles[tileIndex(aheadCol, footRow)] === Tile.SPIKE;
        const pitAhead =
          supportRow >= 0 &&
          supportRow < GRID_ROWS &&
          !looksSolidToBlindBot(sim.tiles, aheadCol, supportRow);

        // Also detect already-landed anvils or already-extended delayed spikes directly ahead!
        const landedAnvilAhead = sim.ceilingSlams.some(
          (a) =>
            a.phase === 'landed' &&
            Math.abs(a.x + TILE_SIZE * 0.5 - aheadX) < TILE_SIZE * 0.65 &&
            Math.abs(a.y + TILE_SIZE * 0.5 - (p.y + p.h * 0.5)) < TILE_SIZE * 0.85,
        );

        if (Math.abs(p.x - lastX) < 0.3) stuckTicks++;
        else stuckTicks = 0;
        lastX = p.x;

        if (anvilBaitCooldown > 0) anvilBaitCooldown--;

        // Archetype-specific human behaviors:
        let wantJump = false;
        let customHold = profile.jumpHoldTicks;

        if (profile.archetype === 'clueless') {
          // Pure blind runner: only jumps visible pits/walls/spikes
          wantJump = wallAhead || spikeAhead || pitAhead || landedAnvilAhead || stuckTicks > 18;
        } else if (profile.archetype === 'jumpy') {
          // Bunny-hops proactively across open floor -> clears Trap #1, dies to Trap #2!
          if (bunnyHopCooldown > 0) bunnyHopCooldown--;
          if (p.onGround && bunnyHopCooldown === 0) {
            wantJump = true;
            customHold = 15 + ((localT + seedOffset) % 5);
            bunnyHopCooldown = 26 + ((localT + seedOffset * 3) % 10);
          }
          if (wallAhead || spikeAhead || pitAhead || landedAnvilAhead || stuckTicks > 16) {
            wantJump = true;
          }
        } else if (profile.archetype === 'cautious') {
          // Micro-pauses near edges, shaking tiles, or glints and reacts slightly late!
          const nearActiveDanger =
            sim.ghostFloors.some(
              (gf) => gf.phase === 'shaking' && Math.abs(gf.col * TILE_SIZE + 24 - pcx) < 64,
            ) ||
            sim.delayedSpikes.some(
              (ds) => ds.phase === 'glinting' && Math.abs(ds.col * TILE_SIZE + 24 - pcx) < 58,
            );
          if (nearActiveDanger && pauseTicks === 0 && p.onGround) {
            pauseTicks = 5;
            wantJump = true;
            customHold = 14;
          } else if (pitAhead && localT % 28 === 0 && pauseTicks === 0 && p.onGround) {
            pauseTicks = 7;
          }
          if (wallAhead || spikeAhead || pitAhead || landedAnvilAhead || stuckTicks > 18) {
            wantJump = true;
          }
        } else if (profile.archetype === 'speedrunner') {
          // Full-momentum committed long leaps early across open space -> flies past Trap #1 into late traps!
          if (p.onGround && (localT === 14 || (localT > 20 && localT % 42 === 0))) {
            wantJump = true;
            customHold = 22;
          }
          if (wallAhead || spikeAhead || pitAhead || landedAnvilAhead || stuckTicks > 14) {
            wantJump = true;
            customHold = 21;
          }
        } else if (profile.archetype === 'paranoid') {
          // Erratic short hops, sudden micro-backsteps & hesitation!
          paranoidTimer--;
          if (paranoidTimer <= 0 && p.onGround) {
            const roll = (localT + seedOffset * 7) % 3;
            if (roll === 0) {
              wantJump = true;
              customHold = 8; // Twitchy short hop
            } else if (roll === 1) {
              retreatTicks = 9; // Paranoid backstep!
            } else {
              pauseTicks = 8; // Freeze in suspicion!
            }
            paranoidTimer = 22 + ((localT * 3 + seedOffset) % 18);
          }
          if (wallAhead || spikeAhead || pitAhead || landedAnvilAhead || stuckTicks > 18) {
            wantJump = true;
            customHold = 15;
          }
        } else if (profile.archetype === 'sweat') {
          // 2nd-Try Sweat: remembers the first 1-2 hidden traps & actively jumps/baits them!
          let learnedHazardAhead = false;
          for (const trap of earlyTraps) {
            const trapX = trap.col * TILE_SIZE + TILE_SIZE * 0.5;
            const signedDist = (trapX - pcx) * dir;

            if (
              trap.type === Tile.GHOST_FLOOR ||
              trap.type === Tile.DELAYED_SPIKE ||
              trap.type === Tile.TROLL_SPRING
            ) {
              // Proactively leap right before reaching the remembered trap!
              if (signedDist > 16 && signedDist < 72 && p.onGround) {
                learnedHazardAhead = true;
                customHold = 20;
              }
            } else if (trap.type === Tile.CEILING_SLAM) {
              const cs = sim.ceilingSlams.find((a) => a.col === trap.col && a.row === trap.row);
              if (cs && (cs.phase === 'telling' || cs.phase === 'falling') && anvilBaitCooldown === 0) {
                // Bait-and-retreat cleanly while the remembered anvil slams down!
                retreatTicks = 12;
                anvilBaitCooldown = 36;
              }
            }
          }

          if (learnedHazardAhead || wallAhead || spikeAhead || pitAhead || landedAnvilAhead || stuckTicks > 15) {
            wantJump = true;
          }
        }

        // Apply movement decision
        if (retreatTicks > 0) {
          retreatTicks--;
          mask |= dir === 1 ? INPUT_LEFT : INPUT_RIGHT;
        } else if (pauseTicks > 0) {
          pauseTicks--;
        } else {
          mask |= dir === 1 ? INPUT_RIGHT : INPUT_LEFT;
        }

        if (wantJump && p.onGround && jumpHoldRemaining === 0) {
          jumpHoldRemaining = customHold;
          stuckTicks = 0;
        }

        if (jumpHoldRemaining > 0) {
          mask |= INPUT_JUMP;
          jumpHoldRemaining--;
        }
      }

      inputs.push(mask);
      sim.step(mask);
    }

    const died = sim.status === 'dead';
    const won = sim.status === 'won';
    runs.push({
      inputs,
      startTick,
      diedAtTick: died ? sim.tick : -1,
      wonAtTick: won ? sim.tick : -1,
      deathX: sim.player.x + sim.player.w * 0.5,
      deathY: sim.player.y + sim.player.h * 0.5,
      deathCause: sim.player.deathCause,
      color: profile.color,
      label: profile.name,
    });
  }

  const totalVictims = runs.length;
  const victimsWon = runs.filter((r) => r.wonAtTick >= 0).length;
  const victimsTrapped = totalVictims - victimsWon;
  const clearRate = Math.round((victimsWon / totalVictims) * 100);

  return {
    runs,
    totalVictims,
    victimsTrapped,
    clearRate,
  };
}
