import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, tileIndex } from '../src/engine/simulation.ts';
import { simulateBlindVictims } from '../src/engine/bots.ts';
import { BOOTCAMP_ROOMS, parseAsciiRoom } from '../src/levels/bootcamp.ts';
import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type RoomData,
} from '../src/engine/types.ts';

function makeRoom(id: string, rows: readonly string[]): RoomData {
  return { id, name: id, tiles: parseAsciiRoom(rows) };
}

describe('Core Gameplay & Physics CUJs', () => {
  it('holds room timer at 0 until first movement input and hits ~2.30-tile jump peak', () => {
    const sim = new Simulation(BOOTCAMP_ROOMS[0]);
    for (let i = 0; i < 30; i++) sim.step(0);
    assert.equal(sim.hasMoved, false);
    assert.equal(sim.activeTicks, 0);

    const startY = sim.player.y;
    let minY = startY;
    for (let i = 0; i < 45; i++) {
      sim.step(i < 24 ? INPUT_JUMP : 0);
      if (sim.player.y < minY) minY = sim.player.y;
    }
    assert.equal(sim.hasMoved, true);
    assert.equal(sim.activeTicks, 45);
    const peakTiles = (startY - minY) / TILE_SIZE;
    assert.ok(peakTiles >= 2.15 && peakTiles <= 2.45, `Peak jump out of range: ${peakTiles}`);
  });

  it('settles cleanly into doorway on victory without panic, velocity, or prev/cur jitter', () => {
    const room = makeRoom('win-settle', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..E........#',
      '##############',
      '##############',
    ]);
    const sim = new Simulation(room);
    // Simulate falling from a jump with panic active right onto the Exit door
    sim.hasMoved = true;
    sim.player.x = 4 * TILE_SIZE;
    sim.player.y = 5.4 * TILE_SIZE;
    sim.player.vy = 420;
    sim.player.vx = 200;
    sim.player.panic = true;
    sim.player.panicTicks = 18;

    let wonEvents = 0;
    for (let t = 0; t < 15 && sim.status === 'playing'; t++) {
      const evs = sim.step(INPUT_RIGHT);
      wonEvents += evs.filter((e) => e.type === 'win').length;
    }

    assert.equal(sim.status, 'won');
    assert.equal(wonEvents, 1);
    assert.equal(sim.player.won, true);
    assert.equal(sim.player.panic, false, 'Panic must clear immediately on door clear');
    assert.equal(sim.player.panicTicks, 0);
    assert.equal(sim.player.vx, 0);
    assert.equal(sim.player.vy, 0);
    assert.equal(sim.player.onGround, true);
    assert.equal(sim.player.prevX, sim.player.x, 'prevX must equal x on win to prevent shaking');
    assert.equal(sim.player.prevY, sim.player.y, 'prevY must equal y on win to prevent shaking');
    assert.equal(sim.player.y, 7 * TILE_SIZE - sim.player.h, 'Player must settle onto doorway floor');
  });

  it('replays identical 60Hz runs with 100% determinism', () => {
    const inputs = [
      ...Array(18).fill(INPUT_RIGHT),
      ...Array(16).fill(INPUT_RIGHT | INPUT_JUMP),
      ...Array(40).fill(INPUT_RIGHT),
    ];
    const run = () => {
      const sim = new Simulation(BOOTCAMP_ROOMS[0]);
      for (const m of inputs) {
        if (sim.status !== 'playing') break;
        sim.step(m);
      }
      return {
        status: sim.status,
        tick: sim.tick,
        x: sim.player.x,
        y: sim.player.y,
        cause: sim.player.deathCause,
      };
    };
    assert.deepEqual(run(), run());
  });
});

describe('All 6 Lie Trigger CUJs', () => {
  it('Ghost Floor shakes, vanishes, and drops runner into concealed spikes', () => {
    const room = makeRoom('ghost', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '#####GG#######',
      '#####^^#######',
    ]);
    const sim = new Simulation(room);
    const seen = new Set<string>();
    for (let t = 0; t < 120 && sim.status === 'playing'; t++) {
      for (const e of sim.step(INPUT_RIGHT)) seen.add(e.type);
    }
    assert.equal(sim.status, 'dead');
    assert.equal(sim.player.deathCause, 'spike');
    assert.ok(seen.has('ghost_shake'));
    assert.ok(seen.has('ghost_vanish'));
  });

  it('Running Exit sprouts legs, bolts away, and settles strictly on solid ground', () => {
    const sim = new Simulation(BOOTCAMP_ROOMS[1]);
    sim.hasMoved = true;
    sim.player.x = 7.6 * TILE_SIZE;
    sim.player.y = 6 * TILE_SIZE - sim.player.h;
    const seen = new Set<string>();
    for (let t = 0; t < 40; t++) {
      for (const e of sim.step(0)) seen.add(e.type);
    }
    const door = sim.runningDoors[0];
    assert.ok(seen.has('door_scurry'));
    assert.equal(door.phase, 'settled');
    const col = Math.round(door.x / TILE_SIZE);
    const row = Math.round(door.y / TILE_SIZE);
    assert.equal(BOOTCAMP_ROOMS[1].tiles[tileIndex(col, row + 1)], Tile.SOLID);
  });

  it('Ceiling Slam drops on rusher, kills on fall, and becomes solid when landed', () => {
    const room = makeRoom('anvil', [
      '##############',
      '#.....####...#',
      '#.....####...#',
      '#.....#A##...#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]);
    const sim = new Simulation(room);
    for (let t = 0; t < 120 && sim.status === 'playing'; t++) {
      sim.step(INPUT_RIGHT);
    }
    assert.equal(sim.status, 'dead');
    assert.equal(sim.player.deathCause, 'anvil');

    // Bait-and-retreat: run right until the anvil starts its tell, then retreat cleanly
    const bait = new Simulation(room);
    let triggered = false;
    for (let t = 0; t < 110; t++) {
      if (bait.ceilingSlams[0].phase !== 'idle') triggered = true;
      bait.step(triggered ? INPUT_LEFT : INPUT_RIGHT);
    }
    assert.equal(triggered, true);
    assert.equal(bait.status, 'playing');
    assert.equal(bait.ceilingSlams[0].phase, 'landed');
  });

  it('Delayed Spike glints and pops lethal spikes on approach', () => {
    const room = makeRoom('dspike', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '#####DD#######',
      '##############',
    ]);
    const sim = new Simulation(room);
    const seen = new Set<string>();
    for (let t = 0; t < 100 && sim.status === 'playing'; t++) {
      for (const e of sim.step(INPUT_RIGHT)) seen.add(e.type);
    }
    assert.equal(sim.status, 'dead');
    assert.equal(sim.player.deathCause, 'delayed_spike');
    assert.ok(seen.has('spike_glint'));
    assert.ok(seen.has('spike_pop'));
  });

  it('Gravity Flip inverts gravity to reach ceiling Exit', () => {
    const room = makeRoom('gflip', [
      '##############',
      '#...........E#',
      '#............#',
      '#............#',
      '#............#',
      '#.....V......#',
      '#S...........#',
      '##############',
      '##############',
    ]);
    const sim = new Simulation(room);
    let flipped = false;
    for (let t = 0; t < 160 && sim.status === 'playing'; t++) {
      const mask =
        sim.player.x >= 4.2 * TILE_SIZE && sim.player.x <= 5.4 * TILE_SIZE && sim.player.gravityDir === 1
          ? INPUT_RIGHT | INPUT_JUMP
          : INPUT_RIGHT;
      for (const e of sim.step(mask)) {
        if (e.type === 'gravity_flip') flipped = true;
      }
    }
    assert.equal(flipped, true);
    assert.equal(sim.player.gravityDir, -1);
    assert.equal(sim.status, 'won');
  });

  it('Fake Checkpoint flings player backward with control lock into spikes', () => {
    const room = makeRoom('spring', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S...^^.T...E#',
      '##############',
      '##############',
    ]);
    const sim = new Simulation(room);
    let sprung = false;
    for (let t = 0; t < 140 && sim.status === 'playing'; t++) {
      const mask =
        sim.player.x >= 3.8 * TILE_SIZE && sim.player.x <= 5.6 * TILE_SIZE
          ? INPUT_RIGHT | INPUT_JUMP
          : INPUT_RIGHT;
      for (const e of sim.step(mask)) {
        if (e.type === 'spring_boing') sprung = true;
      }
    }
    assert.equal(sprung, true);
    assert.equal(sim.status, 'dead');
    assert.equal(sim.player.deathCause, 'spike');
  });
});

describe('Fail-Reel 6 Staggered Smart Victims CUJ', () => {
  it('spawns 6 staggered deterministic victim archetypes and computes valid clear rates', () => {
    const res1 = simulateBlindVictims(BOOTCAMP_ROOMS[0], 0);
    const res2 = simulateBlindVictims(BOOTCAMP_ROOMS[0], 0);

    assert.equal(res1.totalVictims, 6);
    assert.equal(res1.runs.length, 6);
    assert.deepEqual(
      res1.runs.map((r) => r.label),
      ['Clueless', 'Jumpy', 'Cautious', 'Speedrun', 'Paranoid', '2nd-Try'],
    );
    // Verify staggered start ticks strictly increase
    for (let i = 1; i < res1.runs.length; i++) {
      assert.ok((res1.runs[i].startTick ?? 0) > (res1.runs[i - 1].startTick ?? 0));
    }
    assert.equal(res1.victimsTrapped, res2.victimsTrapped);
    assert.equal(res1.clearRate, res2.clearRate);
    assert.ok(res1.victimsTrapped >= 5, 'Bootcamp Room 01 should trap at least 5/6 blind victims');
  });
});
