import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Simulation, tileIndex } from '../src/engine/simulation.ts';
import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type RoomData,
} from '../src/engine/types.ts';
import { parseAsciiRoom } from '../src/levels/bootcamp.ts';
import { CHAPTER_4_ROOMS, HUD_SHOWCASE_ROOM } from '../src/levels/chapters.ts';
import { buildShrinkRingBeats } from '../src/engine/traps/shrinkRingTrap.ts';
import {
  buildTetherVariant,
  getScissorsSettledTensionRatio,
} from '../src/engine/traps/bungeeTetherTrap.ts';
import { cycleBumperThrowDir } from '../src/engine/traps/hyperBumperTrap.ts';
import {
  buildShadowCloneVariant,
  cycleShadowCloneVariant,
} from '../src/engine/traps/shadowCloneTrap.ts';
import { decodeRoomPayload, encodeRoomPayload } from '../src/levels/codec.ts';

function makeWideRoom(id: string, rows: readonly string[], events?: RoomData['events']): RoomData {
  return {
    id,
    name: id,
    cols: rows[0].length,
    rows: rows.length,
    tiles: parseAsciiRoom(rows),
    events,
  };
}

describe('Phase A — Wide Scrolling World & True Checkpoints CUJs', () => {
  it('simulates a wide 28-col level cleanly, activates a True Checkpoint, and respawns at it on retry', () => {
    const room = makeWideRoom('wide-cp', [
      '############################',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#S..........C.............E#',
      '############################',
      '############################',
    ]);

    const sim = new Simulation(room);
    assert.equal(sim.cols, 28);
    assert.equal(sim.worldWidth, 28 * TILE_SIZE);

    let hitCheckpoint = false;
    for (let t = 0; t < 240 && !hitCheckpoint; t++) {
      const evs = sim.step(INPUT_RIGHT);
      if (evs.some((e) => e.type === 'checkpoint')) {
        hitCheckpoint = true;
      }
    }
    assert.ok(hitCheckpoint, 'Player must trigger True Checkpoint walking past col 12');
    assert.deepEqual(sim.activeCheckpoint, { col: 12, row: 6 });

    // Respawn using saved checkpointSpawn & activatedCheckpoints -> starts at col 12 & wins faster!
    const respawnSim = new Simulation(room, {
      checkpointSpawn: sim.activeCheckpoint,
      activatedCheckpoints: new Set(['12,6']),
    });
    assert.ok(
      respawnSim.player.x >= 12 * TILE_SIZE && respawnSim.player.x < 13 * TILE_SIZE,
      'Respawned player must start at the saved checkpoint column',
    );
    assert.equal(respawnSim.checkpoints[0].activated, true, 'Previously activated checkpoint stays raised');

    for (let t = 0; t < 260 && respawnSim.status === 'playing'; t++) {
      respawnSim.step(INPUT_RIGHT);
    }
    assert.equal(respawnSim.status, 'won', 'Player must reach Exit at col 26 from mid-level checkpoint');
  });
});

describe('Phase A — 4 New Lie Tiles (Pop Wall, Fake Exit, Wall Dart, Control Flip) CUJs', () => {
  it('Kaizo Pop-Up Wall stays invisible air until approached/jumped near, then snaps solid', () => {
    const room = makeWideRoom('kaizo-test', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#.....P......#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]);
    const sim = new Simulation(room);
    assert.equal(sim.isCellSolid(6, 4), false, 'Pop Wall must start non-solid invisible air');

    let popped = false;
    for (let t = 0; t < 90; t++) {
      const mask = t >= 26 && t <= 42 ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT;
      const evs = sim.step(mask);
      if (evs.some((e) => e.type === 'pop_wall')) popped = true;
    }
    assert.ok(popped, 'Jumping under Pop Wall must snap it into a solid Kaizo brick');
    assert.equal(sim.isCellSolid(6, 4), true, 'Popped Kaizo Wall must block collisions');
  });

  it('Fake Exit teases for 9 ticks, then record-scratch betrays and drops the floor underneath', () => {
    const room = makeWideRoom('fake-exit-test', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S....F.....E#',
      '##############',
      '######^#######',
    ]);
    const sim = new Simulation(room);
    let teased = false;
    let betrayed = false;
    for (let t = 0; t < 120 && sim.status === 'playing'; t++) {
      const evs = sim.step(t < 60 ? INPUT_RIGHT : 0);
      if (evs.some((e) => e.type === 'fake_exit_tease')) teased = true;
      if (evs.some((e) => e.type === 'fake_exit_betray')) betrayed = true;
    }
    assert.ok(teased, 'Touching Fake Exit must emit fake_exit_tease');
    assert.ok(betrayed, 'After tease window, Fake Exit must betray player');
    assert.equal(
      sim.tiles[tileIndex(6, 7, 14)],
      Tile.EMPTY,
      'Fake Exit betrayal must drop the solid floor directly beneath it',
    );
    assert.equal(sim.status, 'dead', 'Lingering at Fake Exit must kill the player');
  });

  it('Wall Dart glints, fires continuously at a steady rate, and kills a standing runner', () => {
    const room = makeWideRoom('wall-dart-test', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........B#',
      '##############',
      '##############',
    ]);
    // 1. Standing player gets killed by Dart #1
    const sim = new Simulation(room);
    let fired = false;
    for (let t = 0; t < 120 && sim.status === 'playing'; t++) {
      const evs = sim.step(t < 4 ? INPUT_RIGHT : 0);
      if (evs.some((e) => e.type === 'dart_fire')) fired = true;
    }
    assert.ok(fired, 'Wall Dart must fire horizontally when player is in the same row');
    assert.equal(sim.status, 'dead');
    assert.equal(sim.player.deathCause, 'dart');

    // 2. Dodging Dart #1 confirms the Wall Dart keeps firing repeatedly on cooldown!
    const repeatSim = new Simulation(room);
    let fireCount = 0;
    for (let t = 0; t < 220 && repeatSim.status === 'playing'; t++) {
      const dartNear = repeatSim.darts.some(
        (d) => d.active && d.x > repeatSim.player.x && d.x - repeatSim.player.x < TILE_SIZE * 2.1,
      );
      const mask = t < 4 ? INPUT_RIGHT : dartNear ? INPUT_JUMP : 0;
      const evs = repeatSim.step(mask);
      if (evs.some((e) => e.type === 'dart_fire')) fireCount++;
    }
    assert.ok(fireCount >= 2, `Wall Dart must fire continuously (fired ${fireCount} times)`);
  });

  it('Control Flip zone flips ONCE while standing inside and only re-flips after leaving and re-entering', () => {
    const room = makeWideRoom('reverse-test', [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..X.......E#',
      '##############',
      '##############',
    ]);
    const sim = new Simulation(room);
    let flipCount = 0;
    for (let t = 0; t < 60 && flipCount === 0; t++) {
      const evs = sim.step(INPUT_RIGHT);
      if (evs.some((e) => e.type === 'controls_flip')) flipCount++;
    }
    assert.equal(flipCount, 1);
    assert.equal(sim.player.controlsReversed, true, 'Control Flip zone must invert controls on entry');

    // Standing STILL inside the flip zone for 120 ticks (2 full seconds) must NEVER re-flip!
    for (let t = 0; t < 120; t++) {
      const evs = sim.step(0);
      if (evs.some((e) => e.type === 'controls_flip')) flipCount++;
    }
    assert.equal(flipCount, 1, 'Standing on Control Flip tile must NOT spam re-flips');
    assert.equal(sim.player.controlsReversed, true);

    // Move away (holding LEFT while reversed moves player RIGHT off the zone)
    const xBeforeLeave = sim.player.x;
    for (let t = 0; t < 25; t++) {
      sim.step(INPUT_LEFT);
    }
    assert.ok(sim.player.x > xBeforeLeave, 'Holding LEFT while reversed must move player RIGHT');

    // Walk back onto the zone (holding RIGHT while reversed moves player LEFT back onto col 4)
    for (let t = 0; t < 40 && flipCount === 1; t++) {
      const evs = sim.step(INPUT_RIGHT);
      if (evs.some((e) => e.type === 'controls_flip')) flipCount++;
    }
    assert.equal(flipCount, 2, 'Re-entering Control Flip after moving away must flip back to normal');
    assert.equal(sim.player.controlsReversed, false);
  });

  it('round-trips all 5 new tiles (nibbles 11..15) cleanly through Base64URL codec', () => {
    const tiles = parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#....P.......#',
      '#............#',
      '#............#',
      '#S.C.X..F..EB#',
      '##############',
      '##############',
    ]);
    const payload = encodeRoomPayload(tiles, 'All New Traps');
    const decoded = decodeRoomPayload(payload);
    assert.ok(decoded);
    assert.deepEqual(decoded.tiles, tiles);
  });
});

describe('Phase A — Evil Director Room Events (Widening Pit, Moon Boots, Wall Crush) CUJs', () => {
  it('shift_rect smoothly slides a floor chunk away on jump (Widening Pit) with 100% determinism', () => {
    const room = makeWideRoom(
      'widening-pit-test',
      [
        '####################',
        '#..................#',
        '#..................#',
        '#..................#',
        '#..................#',
        '#..................#',
        '#S................E#',
        '#####..#############',
        '#####^^^^^^#########',
      ],
      [
        {
          id: 'widen-gap',
          trigger: { type: 'on_jump', minCol: 3, maxCol: 5 },
          action: {
            type: 'shift_rect',
            col: 7,
            row: 7,
            w: 4,
            h: 1,
            dxCols: 3,
            durationTicks: 18,
            label: 'WIDE GAP!',
          },
        },
      ],
    );

    const run = () => {
      const s = new Simulation(room);
      let shifted = false;
      for (let t = 0; t < 120 && s.status === 'playing'; t++) {
        const mask = t >= 30 && t <= 44 ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT;
        const evs = s.step(mask);
        if (evs.some((e) => e.type === 'director_shift')) shifted = true;
      }
      return { shifted, status: s.status, x: s.player.x, chunks: s.movingChunks.length };
    };

    const r1 = run();
    const r2 = run();
    assert.deepEqual(r1, r2, 'Evil Director events must replay with 100% determinism');
    assert.equal(r1.shifted, true, 'Jumping in trigger zone must fire shift_rect');
    assert.equal(r1.chunks, 1, 'shift_rect must spawn a moving floor chunk');
  });

  it('mod_physics Moon Boots doubles jump velocity and launches player into ceiling spikes', () => {
    const room = makeWideRoom(
      'moon-boots-test',
      [
        '##############',
        '#....^^^^....#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '##############',
        '##############',
      ],
      [
        {
          id: 'moon',
          trigger: { type: 'enter_zone', minCol: 3, maxCol: 5 },
          action: {
            type: 'mod_physics',
            jumpScale: 1.75,
            label: 'MOON BOOTS!',
          },
        },
      ],
    );

    const sim = new Simulation(room);
    for (let t = 0; t < 100 && sim.status === 'playing'; t++) {
      const mask = t >= 34 ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT;
      sim.step(mask);
    }
    assert.equal(sim.player.jumpScale, 1.75);
    assert.equal(sim.status, 'dead', 'Super-jump should launch player straight into ceiling spikes');
    assert.equal(sim.player.deathCause, 'spike');
  });

  it('shift_rect with crushPlayer squishes player against a spawned barrier wall', () => {
    const room = makeWideRoom(
      'wall-crush-test',
      [
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '##...........#',
        '##...........#',
        '##..S.......E#',
        '##############',
        '##############',
      ],
      [
        {
          id: 'spawn-blocker',
          trigger: { type: 'enter_zone', minCol: 4, maxCol: 7 },
          action: {
            type: 'spawn_tiles',
            cells: [
              { col: 7, row: 4, tile: Tile.SOLID },
              { col: 7, row: 5, tile: Tile.SOLID },
              { col: 7, row: 6, tile: Tile.SOLID },
            ],
          },
        },
        {
          id: 'crush-wall',
          trigger: { type: 'after_event', eventId: 'spawn-blocker', delayTicks: 2 },
          action: {
            type: 'shift_rect',
            col: 1,
            row: 4,
            w: 1,
            h: 3,
            dxCols: 6,
            durationTicks: 30,
            crushPlayer: true,
          },
        },
      ],
    );

    const sim = new Simulation(room);
    for (let t = 0; t < 80 && sim.status === 'playing'; t++) {
      sim.step(t < 8 ? INPUT_RIGHT : 0);
    }
    assert.equal(sim.status, 'dead');
    assert.equal(sim.player.deathCause, 'crush');
  });

  it('moving floor chunk sliding beneath a solid wall never carries player into the wall (Level 20 trapdoor)', () => {
    const level20 = CHAPTER_4_ROOMS.find((r) => r.id === 'ch4-2')!;
    assert.ok(level20);
    const sim = new Simulation(level20);

    let droppedIntoLowerCorridor = false;
    for (let t = 0; t < 180 && sim.status === 'playing'; t++) {
      // Walk right to col 10 against the solid wall at col 11, then stop/hold right as trapdoor slides
      sim.step(t < 110 ? INPUT_RIGHT : 0);
      // While on upper tier (rows 1..3), player must NEVER penetrate the solid wall at col 11
      if (sim.player.y < 4 * TILE_SIZE) {
        assert.ok(
          sim.player.x + sim.player.w <= 11 * TILE_SIZE + 0.01,
          `Player clipped into solid wall at col 11! tick=${t}, rightEdge=${sim.player.x + sim.player.w}`,
        );
      }
      if (sim.player.y >= 5 * TILE_SIZE) {
        droppedIntoLowerCorridor = true;
      }
    }
    assert.ok(droppedIntoLowerCorridor, 'Trapdoor should slide out from under player and drop them down the shaft');
  });

  it('elevated Ghost Floors only conceal recessed spike pits and never paint phantom bricks over open corridors', () => {
    const rendererSrc = readFileSync(resolve(process.cwd(), 'src/engine/renderer.ts'), 'utf8');
    assert.ok(
      rendererSrc.includes('if (t === Tile.SPIKE) hasSpike = true;') &&
      rendererSrc.includes('if (hasSpike)'),
      'computeConcealedPitCells must require a real Tile.SPIKE below before drawing concealed pit masonry',
    );
  });

  it('supports linear, easeOut, and easeIn easing modes on shift_rect movingChunks', () => {
    const makeEasingRoom = (easing: 'linear' | 'easeOut' | 'easeIn') =>
      makeWideRoom(
        `test-easing-${easing}`,
        [
          '##############',
          '#............#',
          '#...#........#',
          '#............#',
          '#............#',
          '#............#',
          '#S..........E#',
          '##############',
          '##############',
        ],
        [
          {
            id: `shift-${easing}`,
            trigger: { type: 'enter_zone', minCol: 1, maxCol: 2 },
            action: {
              type: 'shift_rect',
              col: 4,
              row: 2,
              w: 1,
              h: 1,
              dxCols: 4,
              durationTicks: 20,
              easing,
            },
          },
        ],
      );

    const simLin = new Simulation(makeEasingRoom('linear'));
    const simOut = new Simulation(makeEasingRoom('easeOut'));
    const simIn = new Simulation(makeEasingRoom('easeIn'));

    // Tick 1 triggers the event; 10 more ticks reaches exact midpoint (10/20 = 0.5)
    for (let t = 0; t < 11; t++) {
      simLin.step(0);
      simOut.step(0);
      simIn.step(0);
    }

    const linX = simLin.movingChunks[0].x;
    const outX = simOut.movingChunks[0].x;
    const inX = simIn.movingChunks[0].x;
    assert.ok(Math.abs(linX - 6 * TILE_SIZE) < 0.01, `Linear midpoint should be 6 tiles, got ${linX / TILE_SIZE}`);
    assert.ok(outX > linX + 20, `easeOut should lead linear at midpoint (${outX} vs ${linX})`);
    assert.ok(inX < linX - 20, `easeIn should lag linear at midpoint (${inX} vs ${linX})`);
  });

  it('supports multi-step waypoints with pauseTicks and pingpong loops on movingChunks', () => {
    const room = makeWideRoom(
      'test-waypoints-pingpong',
      [
        '##############',
        '#............#',
        '#...#........#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '##############',
        '##############',
      ],
      [
        {
          id: 'patrol-block',
          trigger: { type: 'enter_zone', minCol: 1, maxCol: 2 },
          action: {
            type: 'shift_rect',
            col: 4,
            row: 2,
            w: 1,
            h: 1,
            dxCols: 0,
            durationTicks: 10,
            easing: 'linear',
            loop: 'pingpong',
            waypoints: [
              { dxCols: 2, durationTicks: 10, pauseTicks: 5 },
              { dxCols: 2, dyRows: 2, durationTicks: 10, pauseTicks: 4 },
            ],
          },
        },
      ],
    );

    const sim = new Simulation(room);
    // Tick 1 triggers; ticks 2..11 move to (6,2)
    for (let t = 0; t < 11; t++) sim.step(0);
    const ch = sim.movingChunks[0];
    assert.ok(Math.abs(ch.x - 6 * TILE_SIZE) < 0.01 && Math.abs(ch.y - 2 * TILE_SIZE) < 0.01);

    // Pause for 5 ticks at (6,2)
    for (let t = 0; t < 5; t++) sim.step(0);
    assert.ok(Math.abs(ch.x - 6 * TILE_SIZE) < 0.01 && Math.abs(ch.y - 2 * TILE_SIZE) < 0.01);

    // Move 10 ticks to (6,4)
    for (let t = 0; t < 10; t++) sim.step(0);
    assert.ok(Math.abs(ch.x - 6 * TILE_SIZE) < 0.01 && Math.abs(ch.y - 4 * TILE_SIZE) < 0.01);
    assert.equal(ch.done, false, 'pingpong chunk must stay active');

    // Pause 4 ticks at (6,4), then reverse 10 ticks back to (6,2), pause 5, reverse 10 back to (4,2)
    for (let t = 0; t < 4 + 10 + 5 + 10; t++) sim.step(0);
    assert.ok(
      Math.abs(ch.x - 4 * TILE_SIZE) < 0.01 && Math.abs(ch.y - 2 * TILE_SIZE) < 0.01,
      `pingpong should return cleanly to origin (4,2), got (${ch.x / TILE_SIZE}, ${ch.y / TILE_SIZE})`,
    );
    assert.equal(ch.done, false);
  });

  it('crushes player cleanly between two closing movingChunks without clipping', () => {
    const room = makeWideRoom(
      'test-chunk-vs-chunk-crush',
      [
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '##..........##',
        '##..........##',
        '##....S.....##',
        '##############',
        '##############',
      ],
      [
        {
          id: 'left-wall',
          trigger: { type: 'enter_zone', minCol: 5, maxCol: 7 },
          action: {
            type: 'shift_rect',
            col: 1,
            row: 4,
            w: 1,
            h: 3,
            dxCols: 6,
            durationTicks: 30,
            easing: 'linear',
            crushPlayer: true,
          },
        },
        {
          id: 'right-wall',
          trigger: { type: 'enter_zone', minCol: 5, maxCol: 7 },
          action: {
            type: 'shift_rect',
            col: 12,
            row: 4,
            w: 1,
            h: 3,
            dxCols: -6,
            durationTicks: 30,
            easing: 'linear',
            crushPlayer: true,
          },
        },
      ],
    );

    const sim = new Simulation(room);
    for (let t = 0; t < 50 && sim.status === 'playing'; t++) {
      sim.step(0);
    }
    assert.equal(sim.status, 'dead', 'Two closing moving walls must crush the player');
    assert.equal(sim.player.deathCause, 'crush');
  });

  it('captures 4-way spikeDir BEFORE clearing cells and uses oriented hitboxes for moving spikes', () => {
    // Ceiling spike at (5,1) points DOWN; left-wall spike at (2,4) points RIGHT; right-wall spike at (11,4) points LEFT
    const room = makeWideRoom(
      'test-oriented-moving-spikes',
      [
        '##############',
        '#....^.......#',
        '#............#',
        '#............#',
        '##^........^##',
        '#............#',
        '#..S........E#',
        '##############',
        '##############',
      ],
      [
        {
          id: 'ceil-spike-slide',
          trigger: { type: 'enter_zone', minCol: 2, maxCol: 4 },
          action: {
            type: 'shift_rect',
            col: 5,
            row: 1,
            w: 1,
            h: 1,
            dxCols: -2,
            dyRows: 4,
            durationTicks: 10,
            easing: 'linear',
          },
        },
        {
          id: 'wall-spike-slide',
          trigger: { type: 'enter_zone', minCol: 2, maxCol: 4 },
          action: {
            type: 'shift_rect',
            col: 1,
            row: 4,
            w: 2,
            h: 1,
            dxCols: 3,
            durationTicks: 20,
            easing: 'linear',
          },
        },
        {
          id: 'right-wall-spike-slide',
          trigger: { type: 'enter_zone', minCol: 2, maxCol: 4 },
          action: {
            type: 'shift_rect',
            col: 11,
            row: 4,
            w: 2,
            h: 1,
            dxCols: -3,
            durationTicks: 20,
            easing: 'linear',
          },
        },
      ],
    );

    const sim = new Simulation(room);
    sim.step(0); // Triggers all 3 events
    assert.equal(sim.movingChunks.length, 3);
    const ceilSpike = sim.movingChunks[0].tiles.find((t) => t.tile === Tile.SPIKE);
    const rightPointingSpike = sim.movingChunks[1].tiles.find((t) => t.tile === Tile.SPIKE);
    const leftPointingSpike = sim.movingChunks[2].tiles.find((t) => t.tile === Tile.SPIKE);
    assert.equal(ceilSpike?.spikeDir, 'down');
    assert.equal(rightPointingSpike?.spikeDir, 'right');
    assert.equal(leftPointingSpike?.spikeDir, 'left');

    // Let ceiling spike finish sliding to row 5 (above player's head on row 6).
    // Because its hitbox is at the TOP of row 5 (dir='down', y..y+20), standing on row 6 must NOT die!
    for (let t = 0; t < 15; t++) sim.step(0);
    assert.equal(sim.status, 'playing', 'Downward ceiling spike at top of row 5 must not hit standing player on row 6');
  });

  it('Shrinking Spike Ring kills uncloaked players, phases harmlessly through cloaked players, and supports Runaway Cloak betrayal', () => {
    const ringConfig = buildShrinkRingBeats([
      {
        id: 'ring-1',
        triggerMinCol: 2,
        triggerMaxCol: 3,
        ringCenterCol: 11,
        ringCenterRow: 6,
        startRadiusPx: 504,
        durationTicks: 180,
        spikeDepthPx: 18,
        killDelayTicks: 15,
        cloakCol: 11,
        cloakRow: 6,
        hiddenTrap: { type: 'drop_floor', delayAfterRingTicks: 18, label: 'MOVE!' },
      },
      {
        id: 'ring-2',
        triggerMinCol: 14,
        triggerMaxCol: 15,
        ringCenterCol: 16,
        ringCenterRow: 4,
        startRadiusPx: 380,
        durationTicks: 195,
        spikeDepthPx: 18,
        killDelayTicks: 12,
        cloakCol: 20,
        cloakRow: 6,
        hiddenBehavior: { type: 'runaway', triggerDistPx: 86, dir: -1, targetCol: 16, targetRow: 4 },
      },
    ]);
    const ringTestRoom: RoomData = {
      id: 'test-shrink-ring-inline',
      name: 'Test Ring',
      cols: 24,
      rows: 9,
      tiles: parseAsciiRoom([
        '########################',
        '#......................#',
        '#......................#',
        '#......................#',
        '#......................#',
        '#..............###.....#',
        '#S...........C........E#',
        '#####GG#################',
        '#####^^####^############',
      ]),
      events: ringConfig.events,
      cloaks: ringConfig.cloaks,
    };

    // 1. Uncloaked player standing still gets sliced by Shrink Ring
    const simKill = new Simulation(ringTestRoom);
    for (let t = 0; t < 240 && simKill.status === 'playing'; t++) {
      // Nudge into col 2 to trigger Ring #1, then stand still outside the Cloak
      simKill.step(t < 24 ? INPUT_RIGHT : 0);
    }
    assert.equal(simKill.status, 'dead', 'Uncloaked player must be killed by Shrinking Spike Ring');
    assert.equal(simKill.player.deathCause, 'shrink_ring');

    // 2. Runaway Cloak bolts away with cloak_runaway when approached within 1.8 tiles (86px)
    const simRunaway = new Simulation(ringTestRoom, {
      checkpointSpawn: { col: 13, row: 6 },
    });
    let sawRunaway = false;
    for (let t = 0; t < 140 && simRunaway.status === 'playing'; t++) {
      for (const ev of simRunaway.step(INPUT_RIGHT)) {
        if (ev.type === 'cloak_runaway') sawRunaway = true;
      }
    }
    assert.ok(sawRunaway, 'Approaching Runaway Cloak within 1.8 tiles must trigger cloak_runaway betrayal');

    // 3. Full 60Hz deterministic clear of inline 24x9 ring room (Beat 1 Cloak -> Checkpoint -> Beat 2 Runaway Cloak -> Exit)
    const simWin = new Simulation(ringTestRoom);
    let phaseCount = 0;
    let reachedCheckpoint = false;
    for (let t = 0; t < 620 && simWin.status === 'playing'; t++) {
      const px = simWin.player.x / TILE_SIZE;
      const py = simWin.player.y / TILE_SIZE;
      let mask = 0;
      if (!reachedCheckpoint) {
        if (px < 10.95) {
          mask = INPUT_RIGHT;
          if (px >= 3.9 && px <= 5.6) mask |= INPUT_JUMP; // hop over Ghost pit at cols 5-6
        } else if (simWin.shrinkRings.some((r) => r.id === 'ring-1' && r.phase !== 'done')) {
          mask = 0; // hide inside Cloak #1 at (11,6) until Ring #1 dissolves!
        } else {
          mask = INPUT_RIGHT; // leave immediately before 0.3s camp-punish drops (11,7)!
        }
      } else {
        // Beat 2: trigger Ring #2 at col 14, chase Runaway Cloak at (20,6) so it leaps to (16,4),
        // then turn back and hop onto the (15..17, 5) ledge to hide inside it!
        const ring2 = simWin.shrinkRings.find((r) => r.id === 'ring-2');
        const baitCloak = simWin.cloakTiles.find((c) => c.id === 'ring-2-cloak');
        if (!ring2 || baitCloak?.phase === 'idle') {
          mask = INPUT_RIGHT;
        } else if (ring2.phase !== 'done') {
          if (px > 16.55) {
            // Jump left onto the row 5 ledge (cols 15..17) and hold jump until over the ledge
            mask = INPUT_LEFT | (px > 17.3 ? INPUT_JUMP : 0);
          } else if (px < 16.05) {
            mask = INPUT_RIGHT;
          } else {
            mask = 0; // stay hidden inside the settled Runaway Cloak at (16,4)!
          }
        } else {
          mask = INPUT_RIGHT; // drop straight into Exit at (22,6)!
        }
      }
      for (const ev of simWin.step(mask)) {
        if (ev.type === 'ring_phase') phaseCount++;
        if (ev.type === 'checkpoint') reachedCheckpoint = true;
      }
      // Strictly at most ONE cloak may be visible at any tick!
      const visibleCount = simWin.cloakTiles.filter((c) => c.visible).length;
      assert.ok(visibleCount <= 1, `Expected <= 1 visible cloak at a time, got ${visibleCount}`);
    }
    assert.ok(reachedCheckpoint, 'Showcase clear run must activate Beat 2 Checkpoint');
    assert.ok(phaseCount >= 2, `Player should phase harmlessly through both rings (saw ${phaseCount})`);
    assert.equal(simWin.status, 'won', `Showcase stage must be cleanly beatable at 60Hz (got ${simWin.status} at px=${(simWin.player.x / TILE_SIZE).toFixed(1)})`);
  });

  it('Bungee Tether snaps player at max stretch (YOINK!!), supports Dull Scissors betrayal, Runaway Anchor, and full 26x9 clear', () => {
    // Inline 26x9 Bungee Tether test room (keeps chapters.ts clean while testing all 4 variants at 60Hz)
    const b1 = buildTetherVariant('mid_air_yoink', {
      id: 'tether-beat1',
      anchorCol: 3,
      anchorRow: 6,
      attachTriggerCol: 5.8,
      maxLenPx: 196,
      cutCol: 2,
      cutRow: 4,
      pullAccel: 540,
      snapSpeed: 660,
    });
    const b2 = buildTetherVariant('runaway_bolt', {
      id: 'tether-beat2',
      anchorCol: 14,
      anchorRow: 6,
      attachTriggerCol: 17.5,
      maxLenPx: 462,
      cutCol: 22,
      cutRow: 4,
      pullAccel: 560,
      snapSpeed: 660,
      runawayTriggerCol: 19.3,
      runawayDxCols: -2,
      runawayDurationTicks: 14,
    });
    const TETHER_SHOWCASE_ROOM: RoomData = {
      id: 'test-tether-inline',
      name: 'TETHER TEST',
      cols: 26,
      rows: 9,
      tiles: parseAsciiRoom([
        '##########################',
        '#........................#',
        '#........................#',
        '#........................#',
        '#........................#',
        '#........................#',
        '#S.........C...........E.#',
        '######...########...######',
        '######^^^########^^^######',
      ]),
      tethers: [b1.tether, b2.tether],
      scissors: [...b1.scissors, ...b2.scissors],
    };

    // 0. Reachability Invariant: every non-dull ✂ CUT must remain reachable even AFTER a Runaway Anchor settles!
    for (const sc of TETHER_SHOWCASE_ROOM.scissors ?? []) {
      if (sc.isDull) continue;
      const anchor = (TETHER_SHOWCASE_ROOM.tethers ?? []).find((t) => t.id === sc.anchorId);
      assert.ok(anchor, `Scissors ${sc.id} must reference a valid tether anchor`);
      const ratio = getScissorsSettledTensionRatio(anchor, sc);
      assert.ok(
        ratio <= 1.0,
        `Scissors ${sc.id} must stay inside settled maxLenPx (got ${(ratio * 100).toFixed(1)}%)`,
      );
    }

    // 0b. All 3 reusable variants (false_safety, dull_fakeout with revealAfterScissorsId, mid_air_yoink) build cleanly
    const vFalse = buildTetherVariant('false_safety', {
      id: 'fs',
      anchorCol: 4,
      anchorRow: 6,
      attachTriggerCol: 9.5,
      cutCol: 11,
      cutRow: 4,
    });
    assert.equal(vFalse.tether.mode, 'static');
    assert.equal(vFalse.scissors.length, 1);

    const vDull = buildTetherVariant('dull_fakeout', {
      id: 'df',
      anchorCol: 3,
      anchorRow: 6,
      attachTriggerCol: 5.8,
      dullCutCol: 7,
      dullCutRow: 6,
      cutCol: 9,
      cutRow: 4,
    });
    assert.equal(vDull.scissors.length, 2);
    assert.equal(vDull.scissors[0].isDull, true);
    assert.equal(vDull.scissors[1].revealAfterScissorsId, vDull.scissors[0].id);

    // 1. Scissors stay hidden before tether attaches; mid-jump grab + stretching past maxLenPx triggers YOINK!!
    const simYoink = new Simulation(TETHER_SHOWCASE_ROOM);
    assert.ok(
      simYoink.tetherScissors.every((sc) => !sc.visible),
      'Scissors must NOT load prematurely before a tether attaches',
    );
    let sawAttach = false;
    let sawSnap = false;
    let scissorsVisibleAfterAttach = false;
    for (let t = 0; t < 180 && simYoink.status === 'playing'; t++) {
      const px = simYoink.player.x / TILE_SIZE;
      // Edge jump over pit 1 -> surprise-tethered mid-air -> keep running right without jumping to far ✂ CUT -> YOINK!!
      const mask = INPUT_RIGHT | (px >= 5.9 && px <= 8.2 ? INPUT_JUMP : 0);
      for (const ev of simYoink.step(mask)) {
        if (ev.type === 'tether_attach') sawAttach = true;
        if (ev.type === 'tether_snap') sawSnap = true;
      }
      if (sawAttach && simYoink.tetherScissors[0].visible) {
        scissorsVisibleAfterAttach = true;
      }
    }
    assert.ok(sawAttach, 'Crossing attachTriggerCol must surprise-attach tether');
    assert.ok(scissorsVisibleAfterAttach, 'Scissors must appear only after tether attaches');
    assert.ok(sawSnap, 'Stretching past maxLenPx must trigger YOINK!! tether_snap');

    // 1b. Continuous active pull-back: even without hitting maxLenPx, a tethered player with no input is pulled back
    const pullRoom: RoomData = {
      id: 'test-continuous-pull',
      name: 'Pull Test',
      cols: 14,
      rows: 9,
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
      tethers: [{ id: 'p1', col: 2, row: 6, attachTriggerCol: 5.0, maxLenPx: 264, pullAccel: 420 }],
    };
    const simPull = new Simulation(pullRoom);
    let attachedX = 0;
    for (let t = 0; t < 90; t++) {
      const attached = simPull.tetherAnchors[0].attached;
      simPull.step(attached ? 0 : INPUT_RIGHT);
      if (!attached && simPull.tetherAnchors[0].attached) {
        attachedX = simPull.player.x;
      }
    }
    assert.ok(attachedX > 0, 'Tether must surprise-attach at attachTriggerCol');
    assert.ok(
      simPull.player.x < attachedX - 24,
      `Tether must continuously pull player backward (attachedX=${attachedX.toFixed(1)}, now=${simPull.player.x.toFixed(1)})`,
    );

    // 2. Dull Scissors (isDull: true) does NOT sever tether, shrinks maxLenPx, and emits tether_dull
    const dullRoom: RoomData = {
      id: 'test-dull-scissors',
      name: 'Dull Test',
      cols: 14,
      rows: 9,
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
      tethers: [{ id: 'a1', col: 3, row: 6, maxLenPx: 264 }],
      scissors: [{ id: 'dull1', col: 7, row: 6, isDull: true, shortenPx: 96 }],
    };
    const simDull = new Simulation(dullRoom);
    let sawDull = false;
    let sawDullSnap = false;
    for (let t = 0; t < 120 && simDull.status === 'playing'; t++) {
      for (const ev of simDull.step(INPUT_RIGHT)) {
        if (ev.type === 'tether_dull') sawDull = true;
        if (ev.type === 'tether_snap') sawDullSnap = true;
      }
    }
    assert.ok(sawDull, 'Overlapping dull scissors must emit tether_dull');
    assert.ok(sawDullSnap, 'Shrinking maxLenPx below current distance must immediately trigger YOINK!!');
    assert.equal(simDull.tetherAnchors[0].severed, false, 'Dull scissors must NOT sever the tether');
    assert.equal(simDull.tetherAnchors[0].maxLenPx, 168);

    // 3. Beat 2 Runaway Anchor pops out and emits tether_runaway when player reaches col 20 without cutting
    const simRunaway = new Simulation(TETHER_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 11, row: 6 },
    });
    let sawRunaway = false;
    let sawRunawayYoink = false;
    for (let t = 0; t < 200 && simRunaway.status === 'playing'; t++) {
      const px = simRunaway.player.x / TILE_SIZE;
      // Full jump from pit edge over cols 17-19 pit to land triumphantly on col 20
      const mask = INPUT_RIGHT | (px >= 16.9 && px <= 19.2 ? INPUT_JUMP : 0);
      for (const ev of simRunaway.step(mask)) {
        if (ev.type === 'tether_runaway') sawRunaway = true;
        if (ev.type === 'tether_snap') sawRunawayYoink = true;
      }
    }
    assert.ok(sawRunaway, 'Landing on col 20 with Beat 2 Runaway Anchor attached must emit tether_runaway');
    assert.ok(sawRunawayYoink, 'Runaway Anchor sprinting left must yank player back with tether_snap');

    // 4. Full 60Hz deterministic clear of 26x9 TETHER_SHOWCASE_ROOM:
    //    Beat 1 (Option 1 Mid-Air Yoink): bait tether at pit edge -> pull back left & jump into (2,4) ✂ CUT -> anchor turns sad -> cross pit 1 -> Checkpoint
    //    Beat 2 (Runaway Bolt): jump pit 2 -> mid-air grab -> Runaway Bolt sprints left -> razor-edge jump to (22,4) ✂ CUT -> Exit
    const simWin = new Simulation(TETHER_SHOWCASE_ROOM);
    let snips = 0;
    let reachedCp = false;
    let baitedBeat1 = false;
    for (let t = 0; t < 560 && simWin.status === 'playing'; t++) {
      const px = simWin.player.x / TILE_SIZE;
      let mask = INPUT_RIGHT;
      if (snips === 0) {
        if (!baitedBeat1) {
          if (simWin.tetherAnchors[0].attached) {
            baitedBeat1 = true;
            mask = INPUT_LEFT;
          } else {
            mask = INPUT_RIGHT;
          }
        } else {
          // Run back left toward (2,4) ✂ CUT and jump up to snip it!
          mask = px > 2.4 ? INPUT_LEFT : 0;
          if (px <= 3.1 && px >= 1.7 && !(simWin.player.onGround && simWin.player.prevJumpHeld)) {
            mask |= INPUT_JUMP;
          }
        }
      } else if (px >= 5.5 && px <= 7.8) {
        // Now free from Beat 1 tether — jump cleanly across pit 1 to Checkpoint!
        mask |= INPUT_JUMP;
      } else if (px >= 16.9 && px <= 19.2) {
        // Beat 2: edge jump over pit 2 -> mid-air grab -> Runaway Bolt triggers
        mask |= INPUT_JUMP;
      } else if (snips === 1 && px >= 20.9 && px <= 22.2 && !(simWin.player.onGround && simWin.player.prevJumpHeld)) {
        // Razor-edge jump up to far ✂ CUT at (22,4)
        mask |= INPUT_JUMP;
      }
      for (const ev of simWin.step(mask)) {
        if (ev.type === 'tether_snip') snips++;
        if (ev.type === 'checkpoint') reachedCp = true;
      }
    }
    assert.ok(reachedCp, 'Tether showcase clear run must reach Checkpoint at (11,6)');
    assert.equal(snips, 2, `Should cleanly snip both tethers (got ${snips})`);
    assert.ok(
      simWin.tetherAnchors[0].severed && simWin.tetherAnchors[0].severedTicks > 0,
      'Snipped anchor must enter sad severed state with severedTicks > 0',
    );
    assert.equal(
      simWin.status,
      'won',
      `TETHER_SHOWCASE_ROOM must be cleanly beatable at 60Hz (got ${simWin.status} at px=${(simWin.player.x / TILE_SIZE).toFixed(1)})`,
    );
  });

  it('Pinball Corner Bumper (HYPER_BUMPER) executes 3-bumper sniper chain, Disguised Doorstep reveal, and full 26x9 clear', () => {
    const PINBALL_SHOWCASE_ROOM: RoomData = {
      id: 'test-pinball-inline',
      name: 'PINBALL TEST',
      cols: 26,
      rows: 9,
      tiles: parseAsciiRoom([
        '##########################',
        '#........................#',
        '#........................#',
        '#........................#',
        '#........................#',
        '#........................#',
        '#S...........C.........E.#',
        '##########^###^#.###.#####',
        '##########################',
      ]),
      bumpers: [
        { id: 'pb-b1-1', col: 5, row: 6, radiusPx: 20, launchSpeed: 740, aimTarget: { col: 7, row: 2 } },
        { id: 'pb-b1-2', col: 7, row: 2, radiusPx: 24, launchSpeed: 740, aimTarget: { col: 11, row: 3 } },
        { id: 'pb-b1-3', col: 11, row: 3, radiusPx: 24, launchSpeed: 740, aimTarget: { col: 10, row: 7 }, smugFace: true },
        { id: 'pb-b2-pit1', col: 16, row: 7, radiusPx: 22, launchSpeed: 420, aimTarget: { col: 14, row: 5 } },
        { id: 'pb-b2-pit2', col: 20, row: 7, radiusPx: 22, launchSpeed: 740, aimTarget: { col: 16, row: 5 } },
        { id: 'pb-b2-doorstep', col: 22, row: 7, radiusPx: 24, launchSpeed: 840, disguised: true, smugFace: true, aimTarget: { col: 16, row: 5 } },
      ],
    };

    // 1. Beat 1: Walking into Bumper #1 at (5,6) triggers 3-bumper COMBO x3!! sniper chain into single spike at (10,7)
    const simChain = new Simulation(PINBALL_SHOWCASE_ROOM);
    let maxCombo = 0;
    let totalPoints = 0;
    for (let t = 0; t < 150 && simChain.status === 'playing'; t++) {
      for (const ev of simChain.step(INPUT_RIGHT)) {
        if (ev.type === 'pinball_bump') {
          maxCombo = Math.max(maxCombo, ev.combo);
          totalPoints += ev.points;
        }
      }
    }
    assert.equal(maxCombo, 3, `Beat 1 chain must hit 3 consecutive bumpers (got x${maxCombo})`);
    assert.equal(totalPoints, 850, `Combo points should sum 100+250+500=850 (got ${totalPoints})`);
    assert.equal(simChain.status, 'dead', 'Beat 1 3-bumper sniper chain must laser-snipe hero onto (10,7) spike');

    // 2. Beat 2: Disguised Doorstep Bumper at (22,7) stays hidden until stepped on, then reveals & chains into (14,7) spike!
    const simDoor = new Simulation(PINBALL_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 13, row: 6 },
    });
    const doorstep = simDoor.hyperBumpers.find((b) => b.id === 'pb-b2-doorstep');
    assert.ok(doorstep && doorstep.disguised && !doorstep.revealed, 'Doorstep bumper must start 100% disguised');
    let sawReveal = false;
    for (let t = 0; t < 180 && simDoor.status === 'playing'; t++) {
      const px = simDoor.player.x / TILE_SIZE;
      const mask = INPUT_RIGHT | ((px >= 13.5 && px <= 15.2) || (px >= 19.2 && px <= 20.8) ? INPUT_JUMP : 0);
      for (const ev of simDoor.step(mask)) {
        if (ev.type === 'pinball_bump' && ev.disguisedReveal) {
          sawReveal = true;
        }
      }
    }
    assert.ok(sawReveal, 'Stepping on (22,7) must briefly flash Disguised Doorstep Bumper with disguisedReveal=true');
    assert.equal(simDoor.status, 'dead', 'Disguised Doorstep Bumper must chain hero back into (14,7) spike');

    // 2b. Quick-glance stealth: after glanceTicks expires, bumper hides again instead of staying permanently exposed!
    const glanceSim = new Simulation(PINBALL_SHOWCASE_ROOM);
    const b1 = glanceSim.hyperBumpers[0];
    assert.equal(b1.revealed, false, 'Bumpers must start hidden so player gets a surprise BUMP!!');
    let flashedVisible = false;
    let hidAgain = false;
    for (let t = 0; t < 80; t++) {
      glanceSim.step(INPUT_RIGHT);
      if (b1.revealed && b1.glanceTicks > 0) flashedVisible = true;
      if (flashedVisible && !b1.revealed && b1.glanceTicks === 0) hidAgain = true;
    }
    assert.ok(flashedVisible, 'Touching bumper must flash it at a glance');
    assert.ok(hidAgain, 'Bumper must hide again after its quick glance expires');

    // 2c. Builder-ready 8-way throwDir: launches cleanly along configured compass direction & cycles clockwise
    assert.equal(cycleBumperThrowDir('up'), 'up-right');
    assert.equal(cycleBumperThrowDir('up-left'), 'up');
    const dirRoom: RoomData = {
      id: 'test-bumper-dir',
      name: 'Dir Bumper',
      cols: 14,
      rows: 9,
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
      bumpers: [{ id: 'dir-b1', col: 4, row: 6, throwDir: 'up-left', launchSpeed: 680 }],
    };
    const dirSim = new Simulation(dirRoom);
    let launchedUpLeft = false;
    for (let t = 0; t < 80; t++) {
      for (const ev of dirSim.step(INPUT_RIGHT)) {
        if (ev.type === 'pinball_bump' && dirSim.player.vx < -400 && dirSim.player.vy < -400) {
          launchedUpLeft = true;
        }
      }
    }
    assert.ok(launchedUpLeft, 'Bumper with throwDir="up-left" must launch player cleanly up-left');

    // 3. Full 60Hz deterministic clear of 26x9 PINBALL_SHOWCASE_ROOM (hop over Bumper #1, Checkpoint, hop pits & vault doorstep into Exit)
    const simWin = new Simulation(PINBALL_SHOWCASE_ROOM);
    let reachedCp = false;
    for (let t = 0; t < 360 && simWin.status === 'playing'; t++) {
      const px = simWin.player.x / TILE_SIZE;
      const jump =
        (px >= 3.6 && px <= 5.8) ||
        (px >= 9.2 && px <= 10.6) ||
        (px >= 13.5 && px <= 15.2) ||
        (px >= 17.8 && px <= 19.6) ||
        (px >= 20.9 && px <= 22.8 && !(simWin.player.onGround && simWin.player.prevJumpHeld));
      for (const ev of simWin.step(INPUT_RIGHT | (jump ? INPUT_JUMP : 0))) {
        if (ev.type === 'checkpoint') reachedCp = true;
      }
    }
    assert.ok(reachedCp, 'Pinball showcase clear run must reach Checkpoint at (13,6)');
    assert.equal(
      simWin.status,
      'won',
      `PINBALL_SHOWCASE_ROOM must be cleanly beatable at 60Hz (got ${simWin.status} at px=${(simWin.player.x / TILE_SIZE).toFixed(1)})`,
    );
  });

  it('Giant/Tiny Ray (SIZE_RAY) + Wind Fan + Cracked Floor handles SIKE!! MEGA!!, TOO BIG!! door rejection, wind gusts, and full 28x9 clear', () => {
    const SIZE_SHOWCASE_ROOM: RoomData = {
      id: 'test-size-inline',
      name: 'SIZE TEST',
      cols: 28,
      rows: 9,
      tiles: parseAsciiRoom([
        '############################',
        '#..................####....#',
        '#..................####....#',
        '#..................####....#',
        '#..................####....#',
        '#..........##......####....#',
        '#S...........C...........E.#',
        '################..##########',
        '#######^^^######^^##########',
      ]),
      sizeRays: [
        { id: 'sr-b1-grow', col: 4, topRow: 1, bottomRow: 6, mode: 'grow' },
        { id: 'sr-b1-real', col: 6, topRow: 1, bottomRow: 4, mode: 'shrink', exactTarget: 'normal' },
        { id: 'sr-b1-sike', col: 8, topRow: 1, bottomRow: 4, mode: 'lying_shrink' },
        { id: 'sr-b2-tiny', col: 15, topRow: 1, bottomRow: 6, mode: 'shrink', exactTarget: 'tiny' },
      ],
      crackedFloors: [
        { col: 7, row: 7 },
        { col: 8, row: 7 },
        { col: 9, row: 7 },
      ],
      windFans: [
        { id: 'wf-b2', col: 26, row: 4, dir: -1, rangeCols: 10, heightRows: 3, strengthPx: 440, pulseOnTicks: 90, pulseOffTicks: 105 },
      ],
    };

    // 1. Beat 1: Unavoidable GROW ↑ at col 4 -> jumping into tempting Lying Shrink at col 8 triggers SIKE!! MEGA!! + shatters CRACKED_FLOOR!
    const simSike = new Simulation(SIZE_SHOWCASE_ROOM);
    let sawGrow = false;
    let sawSike = false;
    let sawCrackedBreak = false;
    for (let t = 0; t < 160 && simSike.status === 'playing'; t++) {
      const px = simSike.player.x / TILE_SIZE;
      const mask = (sawSike ? 0 : INPUT_RIGHT) | (!sawSike && px >= 7.0 && px <= 8.2 ? INPUT_JUMP : 0);
      for (const ev of simSike.step(mask)) {
        if (ev.type === 'size_change' && ev.to === 'giant') sawGrow = true;
        if (ev.type === 'size_change' && ev.isSike && ev.to === 'mega') sawSike = true;
        if (ev.type === 'cracked_floor_break') sawCrackedBreak = true;
      }
    }
    assert.ok(sawGrow, 'Crossing GROW ↑ ray at col 4 must inflate hero to giant');
    assert.ok(sawSike, 'Jumping into lying_shrink at col 8 must trigger SIKE!! MEGA!!');
    assert.ok(sawCrackedBreak, 'Mega hero landing on CRACKED_FLOOR must shatter bricks');
    assert.equal(simSike.status, 'dead', 'Shattered CRACKED_FLOOR must drop mega hero into spikes');

    // 1b. Beat 1 Clear Path: GROW ↑ at col 4 -> jump up at col 6 into real SHRINK (normal) -> walk safely under lying_shrink & across CRACKED_FLOOR to Checkpoint (13,6)!
    const simB1Win = new Simulation(SIZE_SHOWCASE_ROOM);
    let reachedB1Cp = false;
    for (let t = 0; t < 240 && simB1Win.status === 'playing' && !reachedB1Cp; t++) {
      const px = simB1Win.player.x / TILE_SIZE;
      const mask = INPUT_RIGHT | (px >= 5.3 && px <= 6.5 ? INPUT_JUMP : 0);
      for (const ev of simB1Win.step(mask)) {
        if (ev.type === 'checkpoint') reachedB1Cp = true;
      }
    }
    assert.ok(reachedB1Cp, 'Shrinking at col 6 real SHRINK ↓ must let Normal hero reach Checkpoint (13,6)');
    assert.equal(simB1Win.player.sizeMode, 'normal');

    // 2. Exit Door Fit Check: Giant player touching Tile.EXIT is rejected with "TOO BIG!!"
    const doorTestRoom: RoomData = {
      id: 'test-door-too-big',
      name: 'Too Big Test',
      cols: 14,
      rows: 9,
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S.........E.#',
        '##############',
        '##############',
      ]),
      sizeRays: [{ id: 'g1', col: 4, topRow: 1, bottomRow: 6, mode: 'grow' }],
    };
    const simDoor = new Simulation(doorTestRoom);
    let sawTooBig = false;
    for (let t = 0; t < 140 && simDoor.status === 'playing'; t++) {
      for (const ev of simDoor.step(INPUT_RIGHT)) {
        if (ev.type === 'door_too_big') sawTooBig = true;
      }
    }
    assert.ok(sawTooBig, 'Giant hero touching Exit Door must trigger door_too_big rejection');
    assert.equal(simDoor.status, 'playing', 'Giant hero must NOT win through Exit Door');

    // 3. Beat 2: SHRINK ↓ (tiny) + pulsing WIND_FAN blows tiny hero backward, and timing the fan lull clears to Exit (25,6)!
    const simBeat2 = new Simulation(SIZE_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 13, row: 6 },
    });
    let sawTiny = false;
    let sawWindGust = false;
    for (let t = 0; t < 420 && simBeat2.status === 'playing'; t++) {
      const px = simBeat2.player.x / TILE_SIZE;
      const fanOn = simBeat2.windFans[0].active;
      let mask = 0;
      if (px < 15.5) {
        mask = INPUT_RIGHT;
      } else if (px < 15.7) {
        // Wait safely at the pit edge until the Wind Fan enters its lull!
        if (!fanOn) mask = INPUT_RIGHT;
      } else if (px < 18.0) {
        mask = INPUT_RIGHT | INPUT_JUMP;
      } else {
        // Sprint straight through the tunnel during the fan lull into Exit (25,6)!
        mask = INPUT_RIGHT;
      }
      for (const ev of simBeat2.step(mask)) {
        if (ev.type === 'size_change' && ev.to === 'tiny') sawTiny = true;
        if (ev.type === 'wind_gust' && ev.tinyBlown) sawWindGust = true;
      }
    }
    assert.ok(sawTiny, 'Beat 2 SHRINK ↓ ray must shrink hero to tiny');
    assert.equal(
      simBeat2.status,
      'won',
      `Beat 2 must be cleanly beatable by timing the Wind Fan lull (got ${simBeat2.status} at px=${(simBeat2.player.x / TILE_SIZE).toFixed(1)}, windGust=${sawWindGust})`,
    );

    // 4. Wind Fan blasts a tiny hero standing in its corridor!
    const simWind = new Simulation(SIZE_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 18, row: 6 },
      checkpointSnapshot: {
        col: 18,
        row: 6,
        controlsReversed: false,
        gravityDir: 1,
        jumpScale: 1,
        speedScale: 1,
        physicsModTicks: 0,
        sizeMode: 'tiny',
      },
    });
    assert.equal(simWind.player.sizeMode, 'tiny', 'CheckpointSnapshot must restore sizeMode cleanly');
    const startX = simWind.player.x;
    let gustFired = false;
    for (let t = 0; t < 40; t++) {
      for (const ev of simWind.step(0)) {
        if (ev.type === 'wind_gust' && ev.tinyBlown) gustFired = true;
      }
    }
    assert.ok(gustFired, 'Active Wind Fan must emit wind_gust on tiny hero');
    assert.ok(
      simWind.player.x < startX - 24,
      `Active Wind Fan must blow tiny hero backward (startX=${startX.toFixed(1)}, now=${simWind.player.x.toFixed(1)})`,
    );
  });

  it('Jump Tax (jumpBudget + JUMP_TOKEN + TAX_AUDIT + TOLL_GATE) gates empty jumps with shrug, enforces debt exit check, and clears 27x9 room', () => {
    const JUMP_TAX_SHOWCASE_ROOM: RoomData = {
      id: 'test-jumptax-inline',
      name: 'JUMP TAX TEST',
      cols: 27,
      rows: 9,
      tiles: parseAsciiRoom([
        '###########################',
        '#.........................#',
        '#.........................#',
        '#.........................#',
        '#.........................#',
        '#S........................#',
        '####...........C.........E#',
        '####.###..##..####..##..###',
        '####^###^^##^^####^^##^^###',
      ]),
      jumpBudget: 2,
      checkpointJumpRefills: { '15,6': 1 },
      jumpTokens: [
        { id: 'jt-b1-honest', col: 9, row: 4, amount: 1 },
        { id: 'jt-b2-audit', col: 16, row: 4, amount: 1, isTaxAudit: true, auditPenalty: -2 },
        { id: 'jt-b2-real', col: 20, row: 6, amount: 1 },
      ],
    };

    // 1. Empty-jump shrug at 0 jumps (refuses to jump, triggers jump_empty & jumpShrugTicks > 0)
    const simShrug = new Simulation(JUMP_TAX_SHOWCASE_ROOM);
    assert.equal(simShrug.player.jumpsRemaining, 2, 'Room must start with jumpBudget = 2');
    let spent = 0;
    let sawEmpty = false;
    let sawShrug = false;
    // Spend both jumps standing still, then press jump a 3rd time at 0 -> shrug!
    for (let t = 0; t < 120; t++) {
      const press = t === 2 || t === 48 || t === 96;
      for (const ev of simShrug.step(press ? INPUT_JUMP : 0)) {
        if (ev.type === 'jump_tax_spent') spent++;
        if (ev.type === 'jump_empty') sawEmpty = true;
      }
      if (simShrug.player.jumpShrugTicks > 0) sawShrug = true;
    }
    assert.equal(spent, 2, 'Must spend exactly 2 jumps');
    assert.equal(simShrug.player.jumpsRemaining, 0);
    assert.ok(sawEmpty, 'Pressing jump at 0 jumps must emit jump_empty without jumping');
    assert.ok(sawShrug, 'Empty jump attempt must activate shrug pose');

    // 2. Beat 2 TAX AUDIT!! -2 mimic coin puts player into DEBT (jumpsRemaining < 0) & Exit rejects with door_in_debt!
    const debtRoom: RoomData = {
      id: 'test-debt-door',
      name: 'Debt Door Test',
      cols: 14,
      rows: 9,
      jumpBudget: 1,
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S.........E.#',
        '##############',
        '##############',
      ]),
      jumpTokens: [{ id: 'audit1', col: 5, row: 6, amount: 1, isTaxAudit: true, auditPenalty: -2 }],
    };
    const simDebt = new Simulation(debtRoom);
    let sawAudit = false;
    let sawDoorInDebt = false;
    for (let t = 0; t < 140 && simDebt.status === 'playing'; t++) {
      for (const ev of simDebt.step(INPUT_RIGHT)) {
        if (ev.type === 'jump_tax_audit') sawAudit = true;
        if (ev.type === 'door_in_debt') sawDoorInDebt = true;
      }
    }
    assert.ok(sawAudit, 'Touching Tax Audit mimic must emit jump_tax_audit');
    assert.equal(simDebt.player.jumpsRemaining, -1, '1 + (-2) must leave hero at -1 (DEBT!!)');
    assert.ok(sawDoorInDebt, 'Exit Door must reject hero while in jump debt with door_in_debt');
    assert.equal(simDebt.status, 'playing', 'Hero in debt must NOT win');

    // 3. Full 60Hz deterministic clear of 27x9 JUMP_TAX_SHOWCASE_ROOM:
    //    Beat 1: walk off raised ledge (Gap 1 for 0 jumps!) -> jump Pit 2 -> jump Pit 3 -> Checkpoint (15,6) refills to 1
    //    Beat 2: short-hop Pit 4 UNDER the (19,4) Tax Audit mimic -> grab honest +1 at (20,6) -> jump Pit 5 -> Exit (25,6)!
    const simWin = new Simulation(JUMP_TAX_SHOWCASE_ROOM);
    let reachedCp = false;
    let sawAuditWin = false;
    for (let t = 0; t < 360 && simWin.status === 'playing'; t++) {
      const px = simWin.player.x / TILE_SIZE;
      let mask = INPUT_RIGHT;
      // Beat 1: walk straight off Gap 1 (0 jumps!), jump Pit 2 (7.5..9.8), jump Pit 3 (11.5..13.8)
      if ((px >= 7.5 && px <= 9.6) || (px >= 11.5 && px <= 13.6)) {
        mask |= INPUT_JUMP;
      }
      // Beat 2: ignore the tempting (16,4) Tax Audit mimic, jump Pit 4 (17.5..19.5) cleanly onto (20,6) honest +1!
      if (px >= 17.5 && px <= 19.5) {
        mask |= INPUT_JUMP;
      }
      // Jump Pit 5 (21.5..23.6) with the honest +1 coin collected at (20,6)
      if (px >= 21.5 && px <= 23.6) {
        mask |= INPUT_JUMP;
      }
      for (const ev of simWin.step(mask)) {
        if (ev.type === 'checkpoint') reachedCp = true;
        if (ev.type === 'jump_tax_audit') sawAuditWin = true;
      }
    }
    assert.ok(reachedCp, 'Jump Tax showcase clear must reach Checkpoint (15,6)');
    assert.equal(sawAuditWin, false, 'Clean clear must dodge the (19,4) Tax Audit mimic');
    assert.equal(
      simWin.status,
      'won',
      `JUMP_TAX_SHOWCASE_ROOM must be cleanly beatable at 60Hz (got ${simWin.status} at px=${(simWin.player.x / TILE_SIZE).toFixed(1)}, jumps=${simWin.player.jumpsRemaining})`,
    );
  });

  it('Shadow Clone (Delayed Stalker + Real-Time Mirror Twin) enforces anti-spawn-kill guard, kills on contact, supports Mirror bait, and clears 28x9 Showcase', () => {
    const shadowBundle = buildShadowCloneVariant('both', {
      id: 'sc-test',
      delayTicks: 52,
      minEscapeDistPx: 72,
      stalkerLabel: 'DEJA VU!!',
      mirrorSpawnCol: 25,
      mirrorSpawnRow: 6,
      mirrorAxisCol: 22,
      mirrorTriggerMinCol: 17,
      mirrorTriggerMaxCol: 19,
      mirrorLabel: 'MIRROR MATCH!!',
    });
    const SHADOW_SHOWCASE_ROOM: RoomData = {
      id: 'test-shadow-showcase',
      name: 'SHADOW CLONE TEST',
      subtitle: 'Test',
      cols: 28,
      rows: 9,
      tiles: parseAsciiRoom([
        '############################',
        '#..........................#',
        '#..........................#',
        '#..........................#',
        '#..####....................#',
        '#.......##.................#',
        '#S.........F..C..........E.#',
        '#####..##############..#####',
        '#####^^##############^^#####',
      ]),
      shadowClones: shadowBundle.shadowClones,
      events: shadowBundle.events,
    };

    // 0. All 3 reusable Builder-ready variants ('deja_vu' | 'mirror' | 'both') build cleanly & cycle
    assert.equal(cycleShadowCloneVariant('deja_vu'), 'mirror');
    assert.equal(cycleShadowCloneVariant('mirror'), 'both');
    assert.equal(cycleShadowCloneVariant('both'), 'deja_vu');
    const vDejaVu = buildShadowCloneVariant('deja_vu', { id: 'v1' });
    assert.equal(vDejaVu.shadowClones.length, 1);
    assert.equal(vDejaVu.shadowClones[0].mode, 'stalker');
    assert.equal(vDejaVu.events.length, 0);
    const vMirror = buildShadowCloneVariant('mirror', { id: 'v2', mirrorSpawnCol: 11, mirrorAxisCol: 6 });
    assert.equal(vMirror.shadowClones.length, 1);
    assert.equal(vMirror.shadowClones[0].mode, 'mirror');
    const vBoth = buildShadowCloneVariant('both', { id: 'v3', mirrorSpawnCol: 11, mirrorAxisCol: 6 });
    assert.equal(vBoth.shadowClones.length, 2);

    // 1. Anti-spawn-kill guard: standing still at spawn for 90 ticks never activates or kills player
    const simIdle = new Simulation(SHADOW_SHOWCASE_ROOM);
    for (let t = 0; t < 90; t++) {
      simIdle.step(0);
    }
    assert.equal(simIdle.status, 'playing', 'Standing still must never trigger spawn-kill from stalker');
    assert.equal(simIdle.shadowClones[0].active, false, 'Stalker must stay inactive until player moves >= 72px');

    // 2. Stalker activates after delay + escape distance and kills player who stops in its path ("OUTPLAYED YOURSELF!!")
    const simStalk = new Simulation(SHADOW_SHOWCASE_ROOM);
    let sawStalkSpawn = false;
    let sawShadowKill = false;
    for (let t = 0; t < 160 && simStalk.status === 'playing'; t++) {
      const px = simStalk.player.x / TILE_SIZE;
      // Walk right to col 3.5 then stop and wait for past-you to catch up!
      const mask = px < 3.5 ? INPUT_RIGHT : 0;
      for (const ev of simStalk.step(mask)) {
        if (ev.type === 'shadow_spawn' && ev.mode === 'stalker') sawStalkSpawn = true;
        if (ev.type === 'shadow_kill' && ev.mode === 'stalker') sawShadowKill = true;
      }
    }
    assert.ok(sawStalkSpawn, 'Moving past 72px and delayTicks must spawn crimson Stalker Clone');
    assert.ok(sawShadowKill, 'Standing in Stalker path must emit shadow_kill');
    assert.equal(simStalk.status, 'dead');
    assert.equal(simStalk.player.deathCause, 'shadow');

    // 3. Beat 2 Mirror Twin ("MIRROR MATCH!!"): entering col 18 spawns violet Mirror Clone on-screen at Exit (25,6);
    //    walking right without jumping baits the Mirror Clone straight into (21-22) spike pit ("BAITED!!"), then jump to Exit!
    const simBeat2 = new Simulation(SHADOW_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 14, row: 6 },
    });
    let sawMirrorSpawn = false;
    let sawBaited = false;
    for (let t = 0; t < 260 && simBeat2.status === 'playing'; t++) {
      const px = simBeat2.player.x / TILE_SIZE;
      // Walk right to pit edge (20.8) without jumping so Mirror Clone drops into (21-22) spikes, then jump into Exit (25,6)!
      const mask = INPUT_RIGHT | (px >= 20.8 && px <= 23.2 ? INPUT_JUMP : 0);
      for (const ev of simBeat2.step(mask)) {
        if (ev.type === 'shadow_spawn' && ev.mode === 'mirror') sawMirrorSpawn = true;
        if (ev.type === 'shadow_baited') sawBaited = true;
      }
    }
    assert.ok(sawMirrorSpawn, 'Entering col 18 must spawn Mirror Clone on-screen out of Exit (25,6)');
    assert.ok(sawBaited, 'Walking right must bait Mirror Clone into (21-22) spike pit ("BAITED!!")');
    assert.equal(
      simBeat2.status,
      'won',
      `Beat 2 must cleanly clear to Exit (25,6) after baiting Mirror Clone (got ${simBeat2.status} at px=${(simBeat2.player.x / TILE_SIZE).toFixed(1)})`,
    );
  });

  it('Frictionless Ice Slide + Flash-Freeze Wave + Curling Ice Block + Horizontal Wall Spikes work deterministically at 60Hz and 28x9 Showcase is beatable', () => {
    const ICE_SHOWCASE_ROOM: RoomData = {
      id: 'test-ice-showcase',
      name: 'ICE SLIDE TEST',
      subtitle: 'Test',
      cols: 28,
      rows: 9,
      tiles: parseAsciiRoom([
        '############################',
        '#..........................#',
        '#..........................#',
        '#..........................#',
        '#............C.............#',
        '#...........###.^#........E#',
        '#S..............^#........##',
        '########..##################',
        '########^^##################',
      ]),
      iceTiles: [
        { col: 5, row: 7, disguised: true },
        { col: 6, row: 7, disguised: true },
        { col: 7, row: 7, disguised: true },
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
    };

    // 1. Disguised Black Ice reveals on first contact ("SLIPPERY!!") and causes low-friction skidding
    const simBlackIce = new Simulation(ICE_SHOWCASE_ROOM);
    assert.equal(simBlackIce.iceTiles[0].revealed, false, 'Black Ice col 5 must start disguised');
    let sawIceReveal = false;
    let sawSkid = false;
    let sawSkidEvent = false;
    for (let t = 0; t < 95 && simBlackIce.status === 'playing'; t++) {
      const px = simBlackIce.player.x / TILE_SIZE;
      // Run onto disguised Black Ice (cols 5-7), then release right at col 5.6 to test low-friction skid!
      const mask = px < 5.6 ? INPUT_RIGHT : 0;
      for (const ev of simBlackIce.step(mask)) {
        if (ev.type === 'ice_reveal') sawIceReveal = true;
        if (ev.type === 'ice_skid') sawSkidEvent = true;
      }
      if (simBlackIce.player.skidding) sawSkid = true;
    }
    assert.ok(sawIceReveal, 'Stepping onto disguised Black Ice must emit ice_reveal ("SLIPPERY!!")');
    assert.equal(simBlackIce.iceTiles[0].revealed, true, 'Connected Black Ice tiles must reveal together');
    assert.equal(simBlackIce.iceTiles[2].revealed, true, 'Black Ice col 7 (within 3 tiles) must also reveal');
    assert.ok(sawSkid, 'Releasing movement on ice must set player.skidding = true');
    assert.ok(sawSkidEvent, 'Skidding on ice must emit ice_skid frost-shaving events');

    // 2. Horizontal wall spikes on col 16 (rows 5-6) kill a player who skids straight past Checkpoint C!
    const simWallSpike = new Simulation(ICE_SHOWCASE_ROOM);
    for (let t = 0; t < 240 && simWallSpike.status === 'playing'; t++) {
      const px = simWallSpike.player.x / TILE_SIZE;
      // Jump over pit (8-9), then hold RIGHT straight along icy runway into wall spikes at col 16!
      const mask = INPUT_RIGHT | (px >= 7.0 && px <= 9.2 ? INPUT_JUMP : 0);
      simWallSpike.step(mask);
    }
    assert.equal(simWallSpike.status, 'dead', 'Skidding past Checkpoint C must hit horizontal wall spikes');
    assert.equal(simWallSpike.player.deathCause, 'spike');
    assert.ok(
      simWallSpike.player.x / TILE_SIZE >= 15.0,
      `Wall spike kill must happen at col 16 runway end (got px=${(simWallSpike.player.x / TILE_SIZE).toFixed(1)})`,
    );

    // 3. Beat 2 Flash-Freeze + Curling Ice Block: entering col 19 freezes cols 18-25 & spawns Curling Block ("STRIKE!!")
    //    Standing still kills hero with cause='curling_block'; jumping over lets it shatter on col 17 wall and clear to Exit (26,5)!
    const simStrikeKill = new Simulation(ICE_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 13, row: 4 },
    });
    let sawFlashFreeze = false;
    let sawCurlingSpawn = false;
    for (let t = 0; t < 240 && simStrikeKill.status === 'playing'; t++) {
      const px = simStrikeKill.player.x / TILE_SIZE;
      // Hop off Checkpoint C platform (col 14) over the col 16-17 wall spikes onto Beat 2, then wait at col 19.3!
      let mask = px < 19.3 ? INPUT_RIGHT : 0;
      if (px >= 13.8 && px <= 16.5) mask |= INPUT_JUMP;
      for (const ev of simStrikeKill.step(mask)) {
        if (ev.type === 'flash_freeze') sawFlashFreeze = true;
        if (ev.type === 'curling_spawn') sawCurlingSpawn = true;
      }
    }
    assert.ok(sawFlashFreeze, 'Entering col 19 must emit flash_freeze');
    assert.ok(sawCurlingSpawn, 'Entering col 19 must spawn Curling Ice Block ("STRIKE!!")');
    assert.equal(simStrikeKill.status, 'dead', 'Waiting on frozen floor must be struck by Curling Ice Block');
    assert.equal(simStrikeKill.player.deathCause, 'curling_block');

    // 4. Full 60Hz deterministic clear of Beat 2 (hop over Curling Block, hop to Exit (26,5)!)
    //    AND verify Curling Block shatters on col 17 wall when hero jumps in place over it!
    const simBeat2Win = new Simulation(ICE_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 13, row: 4 },
    });
    for (let t = 0; t < 320 && simBeat2Win.status === 'playing'; t++) {
      const px = simBeat2Win.player.x / TILE_SIZE;
      const activeBlock = simBeat2Win.curlingBlocks.find((b) => b.active);
      let mask = INPUT_RIGHT;
      // Hop off Checkpoint C platform over col 16-17 wall spikes onto Beat 2
      if (px >= 13.8 && px <= 16.5) {
        mask |= INPUT_JUMP;
      }
      // Hop cleanly over the oncoming Curling Block when it approaches within 2.4 tiles!
      if (activeBlock && activeBlock.x > simBeat2Win.player.x && activeBlock.x - simBeat2Win.player.x < TILE_SIZE * 2.4) {
        mask |= INPUT_JUMP;
      }
      // Hop onto the 1-tile raised step at col 26 for GOAL!
      if (px >= 24.4 && px <= 26.2) {
        mask |= INPUT_JUMP;
      }
      simBeat2Win.step(mask);
    }
    assert.equal(
      simBeat2Win.status,
      'won',
      `Beat 2 must cleanly clear to Exit (26,5) after hopping over Curling Block (got ${simBeat2Win.status} at px=${(simBeat2Win.player.x / TILE_SIZE).toFixed(1)})`,
    );

    // 5. Verify Curling Block shatters cleanly on col 17 wall & ice jump-landing preserves realistic forward slide!
    const simShatter = new Simulation(ICE_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 13, row: 4 },
    });
    let sawCurlingShatter = false;
    let sawIceLandingSlide = false;
    let wasAirborneOnIce = false;
    for (let t = 0; t < 260 && simShatter.status === 'playing'; t++) {
      const px = simShatter.player.x / TILE_SIZE;
      const activeBlock = simShatter.curlingBlocks.find((b) => b.active);
      let mask = px < 19.3 ? INPUT_RIGHT : 0;
      if (px >= 13.8 && px <= 16.5) mask |= INPUT_JUMP;
      if (activeBlock && activeBlock.x > simShatter.player.x && activeBlock.x - simShatter.player.x < TILE_SIZE * 2.2) {
        mask |= INPUT_JUMP;
      }
      const prevGround = simShatter.player.onGround;
      for (const ev of simShatter.step(mask)) {
        if (ev.type === 'curling_shatter') sawCurlingShatter = true;
      }
      if (!simShatter.player.onGround && simShatter.player.iceJumpCarry) {
        wasAirborneOnIce = true;
      }
      if (!prevGround && simShatter.player.onGround && simShatter.player.onIce && wasAirborneOnIce && Math.abs(simShatter.player.vx) > 80) {
        sawIceLandingSlide = true;
      }
    }
    assert.ok(sawCurlingShatter, 'Curling Ice Block must shatter cleanly when hitting col 17 divider wall');
    assert.ok(sawIceLandingSlide, 'Jumping while sliding on ice must preserve momentum and carry into a landing slide');
  });

  it('Peek-a-Boo Doll (WATCHER_DOLL) waits for first move, zaps movement on Red Light, fires Cycle #2 One-Eye Fake Blink, triggers force_doll_open, and clears 28x9 Showcase', () => {
    const DOLL_SHOWCASE_ROOM: RoomData = {
      id: 'test-doll-showcase',
      name: 'PEEK-A-BOO DOLL TEST',
      subtitle: 'Test',
      cols: 28,
      rows: 9,
      tiles: parseAsciiRoom([
        '############################',
        '#..........................#',
        '#..........................#',
        '#..........................#',
        '#..........................#',
        '#..........................#',
        '#S............C...........E#',
        '#####..###..#####GG##D######',
        '#####^^###^^#####^^#########',
      ]),
      watcherDoll: {
        closedTicks: 105,
        warningTicks: 30,
        openTicks: 80,
        fakeBlinkOnCycles: [2, 4],
      },
      events: [
        {
          id: 'doll-doorstep-freeze',
          trigger: { type: 'enter_zone', minCol: 24, maxCol: 25 },
          action: {
            type: 'force_doll_open',
            warningTicks: 22,
            openTicks: 70,
            label: 'FREEZE!!',
          },
        },
      ],
    };

    // 1. Never ticks or kills before first movement input
    const simIdle = new Simulation(DOLL_SHOWCASE_ROOM);
    for (let t = 0; t < 180; t++) {
      simIdle.step(0);
    }
    assert.equal(simIdle.status, 'playing');
    assert.equal(simIdle.watcherDoll?.phase, 'closed');
    assert.equal(simIdle.watcherDoll?.ticks, 0);

    // 2. Moving during Red Light ('open' after graceTicks) triggers twin laser zap ('watcher_doll' death)!
    const simZap = new Simulation(DOLL_SHOWCASE_ROOM);
    let sawWarning = false;
    let sawOpen = false;
    let sawZap = false;
    for (let t = 0; t < 180 && simZap.status === 'playing'; t++) {
      // Tap right on tick 0 to start timer, wait until 'open' + freezeLocked, then move!
      const mask = t === 0 || simZap.watcherDoll?.freezeLocked ? INPUT_RIGHT : 0;
      for (const ev of simZap.step(mask)) {
        if (ev.type === 'doll_warning') sawWarning = true;
        if (ev.type === 'doll_open') sawOpen = true;
        if (ev.type === 'doll_zap' && !ev.oneEye) sawZap = true;
      }
    }
    assert.ok(sawWarning, 'Doll must emit doll_warning before opening');
    assert.ok(sawOpen, 'Doll must emit doll_open');
    assert.ok(sawZap, 'Moving while freezeLocked must emit twin-eye doll_zap');
    assert.equal(simZap.status, 'dead');
    assert.equal(simZap.player.deathCause, 'watcher_doll');

    // 3. Cycle #2 fires fake_blink -> reopen ("SIKE!! PEEKING!!") with one-eye wink; moving during reopen fires oneEye zap!
    const simPeek = new Simulation(DOLL_SHOWCASE_ROOM);
    let sawFakeBlink = false;
    let sawReopen = false;
    let sawOneEyeZap = false;
    let sawStatueFrozen = false;
    for (let t = 0; t < 500 && simPeek.status === 'playing'; t++) {
      // Start on tick 0, freeze cleanly through Cycle 1 & Cycle 2 open, then move during 'reopen' freezeLocked!
      const isReopenLocked = simPeek.watcherDoll?.phase === 'reopen' && simPeek.watcherDoll.freezeLocked;
      const mask = t === 0 || isReopenLocked ? INPUT_RIGHT : 0;
      for (const ev of simPeek.step(mask)) {
        if (ev.type === 'doll_fake_blink') sawFakeBlink = true;
        if (ev.type === 'doll_reopen') sawReopen = true;
        if (ev.type === 'doll_zap' && ev.oneEye) sawOneEyeZap = true;
      }
      if (simPeek.player.statueFrozen) sawStatueFrozen = true;
    }
    assert.ok(sawStatueFrozen, 'Holding still during Red Light must set player.statueFrozen = true');
    assert.ok(sawFakeBlink, 'Cycle #2 must trigger doll_fake_blink');
    assert.ok(sawReopen, 'Fake blink must snap into one-eye reopen (doll_reopen)');
    assert.ok(sawOneEyeZap, 'Moving during one-eye peek must emit oneEye doll_zap');
    assert.equal(simPeek.status, 'dead');

    // 4. Full 60Hz deterministic clear of 28x9 DOLL_SHOWCASE_ROOM (including doorstep force_doll_open at col 24!)
    const simWin = new Simulation(DOLL_SHOWCASE_ROOM);
    let reachedCp = false;
    let sawDoorstepForce = false;
    for (let t = 0; t < 900 && simWin.status === 'playing'; t++) {
      const doll = simWin.watcherDoll!;
      const px = simWin.player.x / TILE_SIZE;
      // Freeze cleanly whenever doll is opening (last 10 ticks), open, fake_blink (to avoid SIKE!), or reopen!
      const danger =
        doll.phase === 'open' ||
        doll.phase === 'reopen' ||
        doll.phase === 'fake_blink' ||
        (doll.phase === 'opening' && doll.ticks >= (doll.overrideWarningTicks ?? doll.warningTicks) - 10);
      let mask = 0;
      if (!danger) {
        mask = INPUT_RIGHT;
        // Jump over pits (5-6), (10-11), Ghost Floor pit (17-18), and Delayed Spike (21)
        if (
          (px >= 4.0 && px <= 5.5) ||
          (px >= 9.0 && px <= 10.5) ||
          (px >= 16.0 && px <= 18.2) ||
          (px >= 20.0 && px <= 21.8)
        ) {
          mask |= INPUT_JUMP;
        }
      }
      for (const ev of simWin.step(mask)) {
        if (ev.type === 'checkpoint') reachedCp = true;
        if (ev.type === 'doll_warning' && ev.label === 'FREEZE!!') sawDoorstepForce = true;
      }
    }
    assert.ok(reachedCp, 'Doll showcase clear must reach Checkpoint (14,6)');
    assert.ok(sawDoorstepForce, 'Entering col 24 must trigger force_doll_open doorstep freeze');
    assert.equal(
      simWin.status,
      'won',
      `DOLL_SHOWCASE_ROOM must be cleanly beatable at 60Hz (got ${simWin.status} at px=${(simWin.player.x / TILE_SIZE).toFixed(1)}, cause=${simWin.player.deathCause})`,
    );
  });

  it('Liar Spikes (DECOY_SPIKE) squish flat harmlessly on approach, trigger smug "I\'M REAL!!" on real spikes, support Devil-Pack rearmTicks, and clear 28x9 Showcase', () => {
    const DECOY_SHOWCASE_ROOM: RoomData = {
      id: 'test-decoy-showcase',
      name: 'LIAR SPIKES TEST',
      subtitle: 'Test',
      cols: 28,
      rows: 9,
      tiles: parseAsciiRoom([
        '############################',
        '#..........................#',
        '#..........................#',
        '#..........................#',
        '#......GD..................#',
        '#..........................#',
        '#S...........C.....^......E#',
        '############################',
        '############################',
      ]),
      decoySpikes: [
        { col: 4, row: 6, dir: 'up' },
        { col: 5, row: 6, dir: 'up' },
        { col: 6, row: 6, dir: 'up' },
        { col: 7, row: 6, dir: 'up' },
        { col: 8, row: 6, dir: 'up' },
        { col: 9, row: 6, dir: 'up' },
        { col: 10, row: 6, dir: 'up' },
        { col: 11, row: 6, dir: 'up' },
        { col: 16, row: 6, dir: 'up' },
        { col: 17, row: 6, dir: 'up' },
        { col: 18, row: 6, dir: 'up' },
        { col: 20, row: 6, dir: 'up' },
        { col: 21, row: 6, dir: 'up' },
        { col: 24, row: 5, dir: 'left' },
        { col: 24, row: 6, dir: 'left' },
      ],
    };

    // 1. Walking blindly into Beat 1 squishes all 8 decoys (cols 4-11) harmlessly, reaches Checkpoint C (13,6),
    //    then sprinting blindly into Beat 2 hits the lone REAL spike at col 19 and emits `real_spike_smug` ("I'M REAL!!")!
    const simBlind = new Simulation(DECOY_SHOWCASE_ROOM);
    assert.equal(simBlind.decoySpikes[0].phase, 'disguised');
    let sawFirstSquish = false;
    let squishCount = 0;
    let reachedCp = false;
    let sawRealSpikeSmug = false;
    for (let t = 0; t < 260 && simBlind.status === 'playing'; t++) {
      for (const ev of simBlind.step(INPUT_RIGHT)) {
        if (ev.type === 'decoy_squish') {
          squishCount++;
          if (ev.isFirstInRoom) sawFirstSquish = true;
        }
        if (ev.type === 'checkpoint') reachedCp = true;
        if (ev.type === 'real_spike_smug' && ev.col === 19) sawRealSpikeSmug = true;
      }
    }
    assert.ok(sawFirstSquish, 'First decoy spike approached must emit decoy_squish with isFirstInRoom=true');
    assert.ok(squishCount >= 10, `Walking across Beat 1 + Beat 2 decoys must squish >= 10 spikes (got ${squishCount})`);
    assert.ok(reachedCp, 'Walking straight across Beat 1 decoy bed must reach Checkpoint (13,6) unharmed');
    assert.ok(sawRealSpikeSmug, 'Hitting real spike at col 19 after squishing decoys must emit real_spike_smug ("I\'M REAL!!")');
    assert.equal(simBlind.status, 'dead');
    assert.equal(simBlind.player.deathCause, 'spike');
    assert.equal(simBlind.smugRealSpikes.length, 1);

    // 2. Full 60Hz deterministic clear of 28x9 DECOY_SHOWCASE_ROOM (hop over col 19 real spike, walk straight through (24,5-6) curtain into GOAL!)
    const simWin = new Simulation(DECOY_SHOWCASE_ROOM);
    for (let t = 0; t < 300 && simWin.status === 'playing'; t++) {
      const px = simWin.player.x / TILE_SIZE;
      // Only jump once — over the lone REAL spike at col 19! Walk boldly through Beat 1 bed & (24,5-6) curtain!
      const mask = INPUT_RIGHT | (px >= 17.8 && px <= 19.6 ? INPUT_JUMP : 0);
      simWin.step(mask);
    }
    assert.equal(
      simWin.status,
      'won',
      `DECOY_SHOWCASE_ROOM must be cleanly beatable at 60Hz (got ${simWin.status} at px=${(simWin.player.x / TILE_SIZE).toFixed(1)}, cause=${simWin.player.deathCause})`,
    );
    const curtainTop = simWin.decoySpikes.find((d) => d.col === 24 && d.row === 5);
    const curtainBot = simWin.decoySpikes.find((d) => d.col === 24 && d.row === 6);
    assert.ok(
      curtainTop && curtainTop.phase !== 'disguised' && curtainBot && curtainBot.phase !== 'disguised',
      'Wall-mounted curtain decoy spikes at (24,5-6) must squish flat as player runs through to GOAL',
    );

    // 3. Devil-Pack optional `rearmTicks > 0`: decoy squishes flat, rearms after rearmTicks, and kills if touched again!
    const rearmRoom: RoomData = {
      id: 'test-decoy-rearm',
      name: 'Rearm Test',
      cols: 14,
      rows: 9,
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
      decoySpikes: [{ col: 4, row: 6, dir: 'up', rearmTicks: 24 }],
    };
    const simRearm = new Simulation(rearmRoom);
    let sawRearm = false;
    for (let t = 0; t < 160 && simRearm.status === 'playing'; t++) {
      const px = simRearm.player.x / TILE_SIZE;
      // Walk across col 4 to col 6.5, wait until decoy rearms, then walk back LEFT onto col 4!
      let mask = 0;
      if (!sawRearm && px < 6.5) mask = INPUT_RIGHT;
      else if (sawRearm) mask = INPUT_LEFT;
      for (const ev of simRearm.step(mask)) {
        if (ev.type === 'decoy_rearm') sawRearm = true;
      }
    }
    assert.ok(sawRearm, 'Decoy with rearmTicks > 0 must emit decoy_rearm after player leaves');
    assert.equal(simRearm.status, 'dead', 'Rearmed decoy spike must kill player on contact');
    assert.equal(simRearm.player.deathCause, 'spike');
  });

  it('Falling HUD Trap (hud_drop / HUD_BLOCK) detaches top-bar slots, crushes sprinters, stacks solid HUD staircase, triggers PAUSE ambush, and clears 26x9 Showcase', () => {
    // 1. Beat 1: Casual sprinter walking into col 6 gets crushed by the falling DEATHS pill ("CRUSHED BY YOUR STATS!!")
    const simCrush = new Simulation(HUD_SHOWCASE_ROOM);
    let sawDetach = false;
    let sawCeilingSmash = false;
    let sawCrushLabel = '';
    for (let t = 0; t < 160 && simCrush.status === 'playing'; t++) {
      const px = simCrush.player.x / TILE_SIZE;
      // Walk right to col 6.8 (underneath dropCol: 6..9) and wait for DEATHS pill to bonk!
      const mask = px < 6.8 ? INPUT_RIGHT : 0;
      for (const ev of simCrush.step(mask)) {
        if (ev.type === 'hud_detach' && ev.slot === 'deaths') sawDetach = true;
        if (ev.type === 'hud_ceiling_smash') sawCeilingSmash = true;
        if (ev.type === 'hud_crush') sawCrushLabel = ev.label;
      }
    }
    assert.ok(sawDetach, 'Entering col 5-6 must detach DEATHS HUD slot');
    assert.ok(simCrush.detachedHudSlots.has('deaths'), 'detachedHudSlots must record deaths');
    assert.ok(sawCeilingSmash, 'Falling HUD pill must emit hud_ceiling_smash');
    assert.equal(sawCrushLabel, 'CRUSHED BY YOUR STATS!!');
    assert.equal(simCrush.status, 'dead');
    assert.equal(simCrush.player.deathCause, 'hud_drop');
    assert.equal(simCrush.hudBlocks[0].killedPlayer, true);

    // 2. Beat 2: LEVEL (col 17) + TIMER (col 18.5, 38 ticks later) stack into a 2-step solid staircase ->
    //    climb stacked HUD pills, trigger PAUSE ambush at col 20, dodge it, and reach high GOAL (24,3)!
    const simBeat2 = new Simulation(HUD_SHOWCASE_ROOM, {
      checkpointSpawn: { col: 12, row: 5 },
    });
    let sawLevelLand = false;
    let sawTimerLand = false;
    let sawPauseDetach = false;
    for (let t = 0; t < 420 && simBeat2.status === 'playing'; t++) {
      const px = simBeat2.player.x / TILE_SIZE;
      const py = simBeat2.player.y / TILE_SIZE;
      let mask = 0;
      if (!sawTimerLand) {
        // Trigger Beat 2 at col 16, then step back to col 15.2 so LEVEL & TIMER land & stack cleanly ahead!
        if (!simBeat2.detachedHudSlots.has('level')) {
          mask = INPUT_RIGHT;
        } else if (px > 15.4) {
          mask = INPUT_LEFT;
        }
      } else {
        // Both LEVEL & TIMER are stacked! Climb LEVEL (col 17) -> TIMER (col 18.5) -> trigger PAUSE -> hop to cliff (col 22, row 3)!
        mask = INPUT_RIGHT;
        const pauseBlock = simBeat2.hudBlocks.find((b) => b.slot === 'pause');
        // Pause briefly on TIMER (col 19.6) while PAUSE falls ahead at col 21, then hop onto cliff!
        if (pauseBlock && pauseBlock.phase !== 'landed' && px >= 19.6) {
          mask = 0;
        } else if (
          (px >= 15.8 && px <= 17.3 && py >= 5.5) ||
          (px >= 17.5 && px <= 18.8 && py >= 4.8) ||
          (px >= 19.4 && px <= 22.0 && py >= 3.6)
        ) {
          mask |= INPUT_JUMP;
        }
      }
      for (const ev of simBeat2.step(mask)) {
        if (ev.type === 'hud_land' && ev.slot === 'level') sawLevelLand = true;
        if (ev.type === 'hud_land' && ev.slot === 'timer') sawTimerLand = true;
        if (ev.type === 'hud_detach' && ev.slot === 'pause') sawPauseDetach = true;
      }
    }
    assert.ok(sawLevelLand, 'LEVEL HUD pill must land cleanly on Beat 2 floor');
    assert.ok(sawTimerLand, 'TIMER HUD pill must land stacked on top of LEVEL');
    const levelBlock = simBeat2.hudBlocks.find((b) => b.slot === 'level')!;
    const timerBlock = simBeat2.hudBlocks.find((b) => b.slot === 'timer')!;
    assert.equal(
      timerBlock.y + timerBlock.h,
      levelBlock.y,
      'TIMER must stack flush on top of LEVEL to form a 2-step HUD staircase',
    );
    assert.ok(sawPauseDetach, 'Climbing to col 20 must trigger PAUSE ambush');
    assert.equal(
      simBeat2.status,
      'won',
      `Beat 2 must cleanly climb stacked HUD staircase past PAUSE ambush to high GOAL (24,3) (got ${simBeat2.status} at px=${(simBeat2.player.x / TILE_SIZE).toFixed(1)}, py=${(simBeat2.player.y / TILE_SIZE).toFixed(1)})`,
    );
  });
});
