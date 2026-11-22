import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { OFFICIAL_CHAPTERS, CHAPTER_2_ROOMS, CHAPTER_3_ROOMS, CHAPTER_4_ROOMS } from '../src/levels/chapters.ts';
import { Simulation } from '../src/engine/simulation.ts';
import { GRID_COLS, GRID_ROWS, Tile } from '../src/engine/types.ts';
import { setPlatformBridge, type PlatformBridge } from '../src/platform/bridge.ts';
import {
  isProPackUnlocked,
  loadAllLevelStats,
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
    haptic: () => undefined,
    triggerRewardedHint: async () => true,
  };
}

describe('Phase B — 4-Chapter 24-Level Campaign Integrity CUJs', () => {
  it('ships 4 Chapters (24 levels total): 3 Free chapters + 1 Paid Pro chapter with Level 19 Free Teaser', () => {
    assert.equal(OFFICIAL_CHAPTERS.length, 4);
    const totalRooms = OFFICIAL_CHAPTERS.reduce((sum, p) => sum + p.rooms.length, 0);
    assert.equal(totalRooms, 24);

    assert.equal(OFFICIAL_CHAPTERS[0].tier, 'free');
    assert.equal(OFFICIAL_CHAPTERS[1].tier, 'free');
    assert.equal(OFFICIAL_CHAPTERS[2].tier, 'free');
    assert.equal(OFFICIAL_CHAPTERS[3].tier, 'pro');

    // Pro chapter has Level 19 as free playable teaser and Levels 20-24 locked with teaser clear rates
    const proRooms = OFFICIAL_CHAPTERS[3].rooms;
    assert.equal(proRooms[0].isFreeTeaser, true);
    for (let i = 1; i < proRooms.length; i++) {
      assert.ok(!proRooms[i].isFreeTeaser, `Pro level ${proRooms[i].name} should be locked`);
      assert.ok(proRooms[i].teaserClearRate, `Pro level ${proRooms[i].name} should show teaser clear rate`);
    }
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
});

describe('Phase B — Mastery Stats, Pro Entitlement & LEVELS UI Contract Guards', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('tracks per-level Best Time, 0-Death Gold Skull mastery, and Pro Pack preview toggle', () => {
    const s1 = recordLevelBestStats('ch2-1', 420, 3);
    assert.equal(s1.bestTicks, 420);
    assert.equal(s1.bestDeaths, 3);

    // Faster 0-death run improves both metrics
    const s2 = recordLevelBestStats('ch2-1', 360, 0);
    assert.equal(s2.bestTicks, 360);
    assert.equal(s2.bestDeaths, 0);

    // Slower run does not overwrite personal bests
    const s3 = recordLevelBestStats('ch2-1', 500, 2);
    assert.equal(s3.bestTicks, 360);
    assert.equal(s3.bestDeaths, 0);
    assert.deepEqual(loadAllLevelStats()['ch2-1'], { bestTicks: 360, bestDeaths: 0 });

    // Pro pack starts locked and toggles cleanly
    assert.equal(isProPackUnlocked(), false);
    setProPackUnlocked(true);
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
});
