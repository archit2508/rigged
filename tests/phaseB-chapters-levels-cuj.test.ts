import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { OFFICIAL_CHAPTERS, CHAPTER_2_ROOMS, CHAPTER_3_ROOMS, CHAPTER_4_ROOMS } from '../src/levels/chapters.ts';
import { countElevationChanges } from '../scripts/verify-campaign.ts';
import { Simulation, tileIndex } from '../src/engine/simulation.ts';
import {
  GRID_COLS,
  GRID_ROWS,
  INPUT_RIGHT,
  Tile,
  type CheckpointSnapshot,
  type RoomData,
} from '../src/engine/types.ts';
import { parseAsciiRoom } from '../src/levels/bootcamp.ts';
import { resolveContentSnapshot } from '../src/levels/contentStore.ts';
import { getLevelCardSvg, resolveLevelCardArtSrc, svgToSafeDataUri } from '../src/ui/levelArt.ts';
import { setPlatformBridge, type PlatformBridge } from '../src/platform/bridge.ts';
import {
  hasSharedViralChallenge,
  isProPackUnlocked,
  loadAllLevelStats,
  markViralChallengeShared,
  recordLevelBestStats,
  setProPackUnlocked,
} from '../src/storage/inbox.ts';

const root = process.cwd();
const appTs = readFileSync(resolve(root, 'src/ui/app.ts'), 'utf8');
const styleCss = readFileSync(resolve(root, 'src/style.css'), 'utf8');

function createMemoryBridge(): PlatformBridge {
  const store = new Map<string, string>();
  return {
    name: 'test-memory',
    getStorage: (k) => store.get(k) ?? null,
    setStorage: (k, v) => void store.set(k, v),
    removeStorage: (k) => void store.delete(k),
    copyToClipboard: async () => true,
    share: async () => true,
    shareImage: async () => true,
    haptic: () => undefined,
    triggerRewardedHint: async () => true,
  };
}

describe('Phase B — 4-Chapter 24-Level Campaign Integrity CUJs', () => {
  it('ships 4 Chapters (24 levels total): all 4 Chapters (including Devil Pack) free & unlocked for v1.0 launch', () => {
    assert.equal(OFFICIAL_CHAPTERS.length, 4);
    const totalRooms = OFFICIAL_CHAPTERS.reduce((sum, p) => sum + p.rooms.length, 0);
    assert.equal(totalRooms, 24);

    assert.equal(OFFICIAL_CHAPTERS[0].tier, 'free');
    assert.equal(OFFICIAL_CHAPTERS[1].tier, 'free');
    assert.equal(OFFICIAL_CHAPTERS[2].tier, 'free');
    assert.equal(OFFICIAL_CHAPTERS[3].tier, 'free');
  });

  it('validates every wide level in Chapters 2-4 has valid dimensions, Start, Exit/RunningExit, True Checkpoints & clean Sim boot', () => {
    const wideRooms = [...CHAPTER_2_ROOMS, ...CHAPTER_3_ROOMS, ...CHAPTER_4_ROOMS];
    assert.equal(wideRooms.length, 18);

    const seenIds = new Set<string>();
    for (const room of wideRooms) {
      assert.ok(!seenIds.has(room.id), `Duplicate room id: ${room.id}`);
      seenIds.add(room.id);

      const cols = room.cols ?? GRID_COLS;
      assert.ok(cols >= 26, `${room.name} should be a wide scrolling stage (got ${cols} cols)`);
      assert.equal(room.tiles.length, cols * GRID_ROWS, `${room.name} tile array length mismatch`);
      assert.ok(room.tiles.includes(Tile.START), `${room.name} missing START`);
      assert.ok(
        room.tiles.includes(Tile.EXIT) || room.tiles.includes(Tile.RUNNING_EXIT),
        `${room.name} missing real EXIT or RUNNING_EXIT`,
      );
      assert.ok(
        room.tiles.includes(Tile.CHECKPOINT),
        `${room.name} must include at least 1 True Checkpoint`,
      );

      // Instantiate Simulation cleanly and step 10 ticks with zero runtime errors
      const sim = new Simulation(room);
      assert.equal(sim.cols, cols);
      for (let t = 0; t < 10; t++) sim.step(0);
      assert.equal(sim.status, 'playing', `${room.name} should not kill idle player at spawn`);
    }
  });

  it('WS1: guarantees every Wall Dart (Tile.SIDE_SPIKE) in Chapters 1-4 has an open firing side and fixed layouts block cheese skips', () => {
    const allRooms = OFFICIAL_CHAPTERS.flatMap((c) => c.rooms);
    assert.equal(allRooms.length, 24);

    let dartCount = 0;
    for (const room of allRooms) {
      const cols = room.cols ?? GRID_COLS;
      const rows = room.rows ?? GRID_ROWS;
      const sim = new Simulation(room);
      // Verify zero spawn deaths across all 24 rooms
      for (let t = 0; t < 15; t++) sim.step(0);
      assert.equal(sim.status, 'playing', `${room.name} should not kill idle player at spawn`);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (room.tiles[tileIndex(c, r, cols)] === Tile.SIDE_SPIKE) {
            dartCount++;
            const leftOpen = c - 1 >= 0 && !sim.isCellSolid(c - 1, r);
            const rightOpen = c + 1 < cols && !sim.isCellSolid(c + 1, r);
            assert.ok(
              leftOpen || rightOpen,
              `${room.name} (${room.id}) has a blocked Wall Dart at (${c},${r}) that can never fire!`,
            );
          }
        }
      }
    }
    assert.ok(dartCount >= 5, `Expected at least 5 Wall Darts across campaign, found ${dartCount}`);

    // Spot-check the 5 specific WS1.3 fixes:
    const byId = new Map(allRooms.map((r) => [r.id, r]));

    // Level 10 (ch2-4): lower tunnel under row 5 platform is blocked at cols 5-6, row 6
    const lv10 = byId.get('ch2-4')!;
    const c10 = lv10.cols ?? GRID_COLS;
    assert.equal(lv10.tiles[tileIndex(5, 6, c10)], Tile.SOLID);
    assert.equal(lv10.tiles[tileIndex(6, 6, c10)], Tile.SOLID);

    // Level 12 (ch2-6): Wall Dart moved to (26,6) facing open corridor; Pop-Wall shifted to (17,4) over pit
    const lv12 = byId.get('ch2-6')!;
    const c12 = lv12.cols ?? GRID_COLS;
    assert.equal(lv12.tiles[tileIndex(26, 6, c12)], Tile.SIDE_SPIKE);
    assert.equal(lv12.tiles[tileIndex(17, 4, c12)], Tile.POP_WALL);

    // Level 16 (ch3-4): solid ceiling barrier at cols 15-17, rows 1-3 blocks ceiling hold-right skip
    const lv16 = byId.get('ch3-4')!;
    const c16 = lv16.cols ?? GRID_COLS;
    for (let c = 15; c <= 17; c++) {
      assert.equal(lv16.tiles[tileIndex(c, 1, c16)], Tile.SOLID);
      assert.equal(lv16.tiles[tileIndex(c, 2, c16)], Tile.SOLID);
      assert.equal(lv16.tiles[tileIndex(c, 3, c16)], Tile.SOLID);
    }

    // Level 19 (ch4-1): Pop-Wall shifted to (28,4) aligned with Pit 3 (cols 27-28)
    const lv19 = byId.get('ch4-1')!;
    const c19 = lv19.cols ?? GRID_COLS;
    assert.equal(lv19.tiles[tileIndex(28, 4, c19)], Tile.POP_WALL);

    // Level 22 (ch4-4): floor spike pit at cols 18-23 forces ceiling gravity flip route
    const lv22 = byId.get('ch4-4')!;
    const c22 = lv22.cols ?? GRID_COLS;
    for (let c = 18; c <= 23; c++) {
      assert.equal(lv22.tiles[tileIndex(c, 7, c22)], Tile.EMPTY);
      assert.equal(lv22.tiles[tileIndex(c, 8, c22)], Tile.SPIKE);
    }
  });

  it('WS1: persists controlsReversed, speedScale, jumpScale & physicsModTicks across checkpoint respawns', () => {
    const testRoom: RoomData = {
      id: 'ws1-cp-snapshot',
      name: 'CP SNAPSHOT',
      cols: 18,
      rows: GRID_ROWS,
      tiles: parseAsciiRoom([
        '##################',
        '#................#',
        '#................#',
        '#................#',
        '#................#',
        '#................#',
        '#S..X....C....X.E#',
        '##################',
        '##################',
      ]),
      events: [
        {
          id: 'ws1-turbo',
          trigger: { type: 'enter_zone', minCol: 2, maxCol: 3 },
          action: {
            type: 'mod_physics',
            speedScale: 1.24,
            jumpScale: 1.35,
            durationTicks: 240,
            label: 'TURBO!',
          },
        },
      ],
    };

    const sim = new Simulation(testRoom);
    let capturedSnapshot: CheckpointSnapshot | null = null;
    for (let t = 0; t < 240; t++) {
      // Once controls reverse at X(4,6), press INPUT_LEFT to continue moving right to C(9,6)
      const mask = sim.player.controlsReversed ? 1 : INPUT_RIGHT;
      const events = sim.step(mask);
      for (const ev of events) {
        if (ev.type === 'checkpoint') {
          capturedSnapshot = ev.snapshot;
        }
      }
      if (capturedSnapshot) break;
    }

    assert.ok(capturedSnapshot, 'Player should reach checkpoint and emit snapshot');
    assert.equal(capturedSnapshot.col, 9);
    assert.equal(capturedSnapshot.row, 6);
    assert.equal(capturedSnapshot.controlsReversed, true);
    assert.equal(capturedSnapshot.speedScale, 1.24);
    assert.equal(capturedSnapshot.jumpScale, 1.35);
    assert.ok(capturedSnapshot.physicsModTicks > 100);

    // Respawn from checkpoint snapshot -> all modifiers must survive intact!
    const respawned = new Simulation(testRoom, {
      checkpointSnapshot: capturedSnapshot,
      activatedCheckpoints: new Set(['9,6']),
    });
    assert.equal(respawned.player.controlsReversed, true);
    assert.equal(respawned.player.speedScale, 1.24);
    assert.equal(respawned.player.jumpScale, 1.35);
    assert.equal(respawned.player.physicsModTicks, capturedSnapshot.physicsModTicks);

    // Walking into the second X(14,6) should now flip controlsReversed back to false!
    for (let t = 0; t < 180; t++) {
      const mask = respawned.player.controlsReversed ? 1 : INPUT_RIGHT;
      respawned.step(mask);
      if (!respawned.player.controlsReversed) break;
    }
    assert.equal(respawned.player.controlsReversed, false);
  });

  it('WS1: wires subtle diegetic gravity flip shimmer after 3+ deaths or X-Ray', () => {
    const rendererTs = readFileSync(resolve(root, 'src/engine/renderer.ts'), 'utf8');
    assert.ok(rendererTs.includes('deathsInRoom?: number'), 'RenderOptions should accept deathsInRoom');
    assert.ok(rendererTs.includes('triggeredGravityFlips?: ReadonlySet<string>'), 'RenderOptions should accept triggeredGravityFlips');
    assert.ok(rendererTs.includes('(opts.deathsInRoom ?? 0) >= 3 || opts.xrayActive'), 'Gravity shimmer should trigger after 3+ deaths or X-Ray');
    assert.ok(appTs.includes('activeCheckpointSnapshot'), 'App must persist activeCheckpointSnapshot across checkpoint respawns');
    assert.ok(
      appTs.includes('private levelTimerTicks = 0;') &&
      appTs.includes('(this.levelTimerTicks / 60).toFixed(2)') &&
      appTs.includes('const clearTicks = this.levelTimerTicks || this.sim.activeTicks || this.sim.tick;'),
      'Level timer must persist across deaths & checkpoint respawns until Exit (or manual full restart)',
    );
    assert.ok(appTs.includes('triggeredGravityFlips'), 'App must track triggeredGravityFlips for diegetic shimmer');
  });

  it('WS2: enforces >=2 vertical elevation changes across Chapters 2-4 and >=2 Evil Director events across Devil Pack (Chapter 4)', () => {
    const wideRooms = [...CHAPTER_2_ROOMS, ...CHAPTER_3_ROOMS, ...CHAPTER_4_ROOMS];
    for (const room of wideRooms) {
      const elev = countElevationChanges(room);
      assert.ok(
        elev >= 2,
        `${room.name} (${room.id}) must have >= 2 elevation changes, got ${elev}`,
      );
    }

    for (const room of CHAPTER_4_ROOMS) {
      const eventCount = room.events?.length ?? 0;
      assert.ok(
        eventCount >= 2,
        `Devil Pack ${room.name} (${room.id}) must include >= 2 Evil Director events, got ${eventCount}`,
      );
    }
  });

  it('Level 24 completion modal shows dynamic cleared/total levels instead of hardcoded 6/6 Bootcamp text', () => {
    assert.ok(
      !appTs.includes('BOOTCAMP CLEARED • 6/6 ROOMS'),
      'Hardcoded 6/6 Bootcamp celebration eyebrow must be removed',
    );
    assert.ok(
      appTs.includes('id="bootcamp-complete-eyebrow"'),
      'Completion modal must dynamically update its eyebrow with cleared/total level count',
    );
    assert.ok(
      appTs.includes('FINAL LEVEL CLEARED • ${clearedCount}/${totalRooms} LEVELS') &&
      appTs.includes('CAMPAIGN COMPLETE • ${totalRooms}/${totalRooms} LEVELS'),
      'Completion modal must handle both partial and 24/24 full campaign clears cleanly',
    );
    assert.ok(
      appTs.includes('🗺️ All Levels'),
      'Completion modal should offer All Levels navigation instead of Replay Bootcamp',
    );
  });
});

describe('Phase B — Mastery Stats, Pro Entitlement & LEVELS UI Contract Guards', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('tracks per-level Best Time, 0-Death Gold Skull mastery, and Pro Pack preview toggle', () => {
    const s1 = recordLevelBestStats('ch2-1', 420, 3);
    assert.equal(s1.bestTicks, 420);
    assert.equal(s1.bestDeaths, 3);
    assert.equal(s1.firstClearTicks, 420);
    assert.equal(s1.firstClearDeaths, 3);

    // Faster 0-death run improves Best Speedrun while keeping Blind First Clear permanently locked
    const s2 = recordLevelBestStats('ch2-1', 360, 0);
    assert.equal(s2.bestTicks, 360);
    assert.equal(s2.bestDeaths, 0);
    assert.equal(s2.firstClearTicks, 420);
    assert.equal(s2.firstClearDeaths, 3);

    // Slower run does not overwrite personal bests or locked First Clear
    const s3 = recordLevelBestStats('ch2-1', 500, 2);
    assert.equal(s3.bestTicks, 360);
    assert.equal(s3.bestDeaths, 0);
    assert.deepEqual(loadAllLevelStats()['ch2-1'], {
      bestTicks: 360,
      bestDeaths: 0,
      firstClearTicks: 420,
      firstClearDeaths: 3,
    });

    // Pro pack starts locked, unlocks via Share 1 Challenge viral unlock, and toggles cleanly
    assert.equal(isProPackUnlocked(), false);
    assert.equal(hasSharedViralChallenge(), false);
    markViralChallengeShared();
    assert.equal(hasSharedViralChallenge(), true);
    assert.equal(isProPackUnlocked(), true);
    setProPackUnlocked(false);
    assert.equal(isProPackUnlocked(), false);
  });

  it('exposes LEVELS button on Home & Pause, Chapter tabs, Disguised Level Cards, and Devil Pack Pro modal', () => {
    assert.ok(appTs.includes('id="btn-splash-levels"'), 'Home top-right stack must include LEVELS button');
    assert.ok(appTs.includes('id="btn-pause-levels"'), 'Pause menu must allow opening Levels');
    assert.ok(appTs.includes('id="levels-modal"'), 'Levels modal must exist');
    assert.ok(appTs.includes('id="levels-chapter-tabs"'), 'Levels modal must render Chapter tabs');
    assert.ok(appTs.includes('id="levels-grid"'), 'Levels modal must render Level card grid');
    assert.ok(appTs.includes('id="pro-modal"'), 'Devil Pack Pro unlock modal must exist');
    assert.ok(appTs.includes('id="btn-pro-teaser"'), 'Pro modal must link to Level 19 free teaser');
    assert.ok(appTs.includes('this.levelsOpen ||') && appTs.includes('this.proModalOpen ||'), 'Levels & Pro modals must pause background animation');
    assert.ok(styleCss.includes('top: max(26px, calc(env(safe-area-inset-top, 0px) + 12px));'), 'Home top-right stack must stay safely below status bar in mobile landscape');
  });

  it('supports Hybrid OTA level card art (DB SVG/URL -> bundled 24-card art -> GameRenderer fallback) & wide OTA chapters', () => {
    const allRooms = OFFICIAL_CHAPTERS.flatMap((p) => p.rooms);
    assert.equal(allRooms.length, 24);

    // Every bundled launch level has crisp sandboxed SVG card art; unknown future IDs return null for Tier-3 fallback
    for (const room of allRooms) {
      const svg = getLevelCardSvg(room.id);
      assert.ok(svg && svg.startsWith('<svg') && svg.endsWith('</svg>'), `Missing bundled card art for ${room.id}`);
      const uri = resolveLevelCardArtSrc(room);
      assert.ok(uri && uri.startsWith('data:image/svg+xml;charset=utf-8,'), `Invalid data URI for ${room.id}`);
    }
    assert.equal(getLevelCardSvg('ch5-1'), null);
    assert.equal(resolveLevelCardArtSrc({ id: 'ch5-1' }), null);

    // Security: rejects script-bearing SVG payloads cleanly
    assert.equal(svgToSafeDataUri('<svg><script>alert(1)</script></svg>'), null);
    assert.equal(svgToSafeDataUri('<svg onload="alert(1)"></svg>'), null);

    // Tier 1 DB override takes precedence over bundled art (SVG & HTTPS URL)
    const customSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 180"><rect width="280" height="180"/></svg>';
    const overrideSvgUri = resolveLevelCardArtSrc({ id: 'bootcamp-1', cardArtSvg: customSvg });
    assert.ok(overrideSvgUri?.includes(encodeURIComponent('<rect width="280" height="180"/>')));
    assert.equal(
      resolveLevelCardArtSrc({ id: 'ch5-1', cardArtUrl: 'https://playrigged.web.app/art/ch5-1.png' }),
      'https://playrigged.web.app/art/ch5-1.png',
    );

    // Wide OTA Chapter 5 pushed purely via Firestore asciiRows + events + cardArtSvg decodes cleanly
    const ota = resolveContentSnapshot({
      packsVersion: 99,
      packs: [
        {
          slug: 'chapter-5-ota',
          title: 'Overtime',
          tier: 'pro',
          version: 99,
          isActive: true,
          sortOrder: 4,
          rooms: [
            {
              id: 'ch5-1',
              name: 'LEVEL 25',
              subtitle: 'Fresh from Firestore.',
              asciiRows: [
                '####################',
                '#..................#',
                '#..................#',
                '#..................#',
                '#..................#',
                '#..................#',
                '#S.......C.......E.#',
                '####################',
                '####################',
              ],
              events: [
                {
                  id: 'ch5-1-ev',
                  trigger: { type: 'player_x_gte', col: 5 },
                  action: { type: 'mod_physics', speedScale: 1.4, durationTicks: 120 },
                },
              ],
              cardArtSvg: customSvg,
            },
          ],
        },
      ],
      builderStarters: [],
      updatedAt: Date.now(),
    });
    assert.ok(ota);
    assert.equal(ota.packs[0].rooms[0].cols, 20);
    assert.equal(ota.packs[0].rooms[0].events?.length, 1);
    assert.equal(ota.packs[0].rooms[0].cardArtSvg, customSvg);
    assert.ok(resolveLevelCardArtSrc(ota.packs[0].rooms[0])?.startsWith('data:image/svg+xml'));
  });
});
