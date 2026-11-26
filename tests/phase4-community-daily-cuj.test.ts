import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setPlatformBridge, type PlatformBridge } from '../src/platform/bridge.ts';
import { createLocalBackendServices } from '../src/services/localAdapter.ts';
import { COMMUNITY_SHOWCASE_ROOMS, getLocalDateIso } from '../src/levels/communityPool.ts';
import { decodeRoomPayload } from '../src/levels/codec.ts';
import { decodeReplayInputs } from '../src/levels/replayCodec.ts';
import { Simulation } from '../src/engine/simulation.ts';
import { INPUT_JUMP, INPUT_RIGHT, Tile } from '../src/engine/types.ts';
import {
  isCommunityRoomCleared,
  isDailyRoomCleared,
  loadReportedRoomCodes,
  markCommunityRoomCleared,
  markDailyRoomCleared,
} from '../src/storage/inbox.ts';
import { RoomEditorState } from '../src/editor/editor.ts';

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

describe('WS3 — Daily Rigged Room & In-App Community Feed CUJs', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('returns a deterministic valid Daily Room offline and tracks daily completion status', async () => {
    const services = createLocalBackendServices();
    const d1 = await services.rooms.getDailyRoom('2026-11-23');
    const d2 = await services.rooms.getDailyRoom('2026-11-23');
    assert.ok(d1 && d2);
    assert.equal(d1.code, d2.code, 'Same dateIso must deterministically select the exact same Daily Room');
    assert.equal(d1.dailyDate, '2026-11-23');

    const decoded = decodeRoomPayload(d1.payload);
    assert.ok(decoded, 'Daily room payload must decode cleanly');
    assert.ok(decoded.tiles.includes(Tile.START));
    assert.ok(decoded.tiles.includes(Tile.EXIT) || decoded.tiles.includes(Tile.RUNNING_EXIT));

    // Daily clear & Community clear flags persist cleanly through PlatformBridge
    assert.equal(isDailyRoomCleared('2026-11-23'), false);
    markDailyRoomCleared('2026-11-23');
    assert.equal(isDailyRoomCleared('2026-11-23'), true);
    assert.equal(isDailyRoomCleared('2026-11-24'), false);
    assert.match(getLocalDateIso(new Date(2026, 10, 23)), /^\d{4}-\d{2}-\d{2}$/);

    assert.equal(isCommunityRoomCleared(d1.code), false);
    markCommunityRoomCleared(d1.code);
    assert.equal(isCommunityRoomCleared(d1.code), true);
  });

  it('ships valid Showcase Community rooms and sorts Featured, Brutal (Hardest), and Newest cleanly', async () => {
    assert.ok(COMMUNITY_SHOWCASE_ROOMS.length >= 6, 'Should include at least 6 curated showcase rooms');

    for (const room of COMMUNITY_SHOWCASE_ROOMS) {
      const decoded = decodeRoomPayload(room.payload);
      assert.ok(decoded, `Showcase room ${room.name} payload must decode`);
      const sim = new Simulation(decoded);
      for (let t = 0; t < 15; t++) sim.step(0);
      assert.equal(sim.status, 'playing', `Showcase room ${room.name} must not kill idle player at spawn`);
    }

    const services = createLocalBackendServices();
    const featured = await services.rooms.listCommunityRooms('featured');
    assert.ok(featured.length >= 4);
    assert.ok(featured.every((r) => r.isFeatured), 'Featured tab should prioritize featured rooms');

    const hardest = await services.rooms.listCommunityRooms('hardest');
    assert.ok(hardest.length >= 6);
    for (let i = 1; i < hardest.length; i++) {
      assert.ok(
        hardest[i - 1].clearRate <= hardest[i].clearRate,
        'Hardest sort must order by ascending clearRate',
      );
    }

    // Publishing a new local build immediately surfaces at top of Newest feed
    const editor = new RoomEditorState();
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    const pub = await services.rooms.publishVerifiedRoom({
      name: 'Fresh Trap',
      tiles: editor.tiles,
      verifyInputs: [INPUT_RIGHT],
      verifyTicks: 60,
    });
    const newest = await services.rooms.listCommunityRooms('newest');
    assert.equal(newest[0].code, pub.code, 'Newly published build should appear first in Newest');
  });

  it('updates totalAttempts, totalClears & clearRate on submitRun and replays human ghosts deterministically', async () => {
    const services = createLocalBackendServices();
    const editor = new RoomEditorState();
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    const pub = await services.rooms.publishVerifiedRoom({
      name: 'Ghost Arena',
      tiles: editor.tiles,
      verifyInputs: [INPUT_RIGHT],
      verifyTicks: 80,
    });

    const sampleInputs = [
      ...Array(18).fill(INPUT_RIGHT),
      ...Array(10).fill(INPUT_RIGHT | INPUT_JUMP),
      ...Array(16).fill(INPUT_RIGHT),
    ];

    await services.runs.submitRun({
      roomCode: pub.code,
      outcome: 'dead',
      deathCause: 'spike',
      deathX: 280,
      deathY: 360,
      ticks: sampleInputs.length,
      inputs: sampleInputs,
    });
    await services.runs.submitRun({
      roomCode: pub.code,
      outcome: 'won',
      deathX: 540,
      deathY: 300,
      ticks: sampleInputs.length,
      inputs: sampleInputs,
    });

    const newest = await services.rooms.listCommunityRooms('newest');
    const summary = newest.find((r) => r.code === pub.code);
    assert.ok(summary);
    assert.equal(summary.totalAttempts, 2);
    assert.equal(summary.totalClears, 1);
    assert.equal(summary.clearRate, 50);

    // Fetch recent human runs -> decode RLE -> step deterministically in Simulation
    const runs = await services.runs.getRecentRuns(pub.code, 6);
    assert.equal(runs.length, 2);
    const decodedInputs = decodeReplayInputs(runs[0].inputsRle);
    assert.deepEqual(decodedInputs, sampleInputs);

    const decodedRoom = decodeRoomPayload(pub.payload);
    assert.ok(decodedRoom);
    const s1 = new Simulation(decodedRoom);
    const s2 = new Simulation(decodedRoom);
    for (const m of decodedInputs!) {
      s1.step(m);
      s2.step(m);
    }
    assert.equal(s1.player.x, s2.player.x);
    assert.equal(s1.player.y, s2.player.y);
    assert.equal(s1.status, s2.status);
  });

  it('wires Daily Trap banner, Community Feed modal, human ghosts, and Firestore rules/indexes', () => {
    const root = process.cwd();
    const appTs = readFileSync(resolve(root, 'src/ui/app.ts'), 'utf8');
    const rules = readFileSync(resolve(root, 'firestore.rules'), 'utf8');
    const indexes = readFileSync(resolve(root, 'firestore.indexes.json'), 'utf8');

    assert.ok(appTs.includes('id="splash-daily-banner"'), 'Home Screen must include Daily Trap banner');
    assert.ok(appTs.includes('id="btn-splash-daily"'), 'Home Daily banner must have 1-tap PLAY DAILY CTA');
    assert.ok(
      !appTs.includes('TRAPPED • ${summary.authorHandle}') &&
        !appTs.includes('🔥 DAILY TRAP • ${summary.authorHandle}'),
      'Daily Trap banner and subtitle must not display seeded clear-rate/trapped stats or creator handles',
    );
    assert.ok(appTs.includes('id="btn-splash-community"'), 'Home Screen must include COMMUNITY button');
    assert.ok(appTs.includes('id="community-modal"'), 'Community Feed modal must exist');
    assert.ok(appTs.includes('id="btn-community-tab-featured"') && appTs.includes('id="btn-community-tab-hardest"') && appTs.includes('id="btn-community-tab-newest"'));
    assert.ok(
      appTs.includes('loadFasterRunsAfterClear(') && appTs.includes('id="btn-watch-faster-runs"'),
      'Community & Daily rooms must hide spoiler ghosts during blind play and offer Faster Runs replay only AFTER clearing',
    );
    assert.ok(appTs.includes('this.communityOpen ||'), 'Community modal must pause background attract/gameplay loop');
    assert.ok(appTs.includes('id="btn-home-from-win"'), 'Daily/Community clear dialog must offer Return to Home');
    assert.ok(
      appTs.includes('class="modal-backdrop hidden" id="challenge-win-banner"') &&
        appTs.includes('challenge-win-crest') &&
        appTs.includes('id="level-clear-pill"'),
      'Challenges must show an animated celebration dialog while campaign levels keep the quick notification pill',
    );
    assert.ok(appTs.includes('✓ CLEARED'), 'Completed Community rooms must show CLEARED state');
    assert.ok(appTs.includes('communityCache'), 'Community tabs must cache results to prevent tab-switch blink');
    assert.ok(!appTs.includes('🛠️ + Build Your Own Trap'), 'Avoid low-contrast tool emoji on red coral CTA');
    assert.ok(rules.includes('match /dailyRooms/{dateIso}'), 'Firestore rules must allow public read on dailyRooms');
    assert.ok(rules.includes('match /roomReports/{reportId}'), 'Firestore rules must allow signed-in UGC room reports');
    assert.ok(
      appTs.includes('id="btn-pause-report"') &&
        appTs.includes('id="report-modal"') &&
        appTs.includes('inappropriate_name') &&
        appTs.includes('offensive_art') &&
        appTs.includes('spam') &&
        appTs.includes('other'),
      'Pause menu must include ⚑ Report Trap opening a 4-reason Report dialog for custom/community rooms',
    );
    assert.ok(indexes.includes('"fieldPath": "clearRate"'), 'Firestore indexes must include clearRate index for Brutal sort');
  });

  it('reports and locally hides flagged Community rooms cleanly', async () => {
    const services = createLocalBackendServices();
    const target = COMMUNITY_SHOWCASE_ROOMS[0];
    assert.equal(loadReportedRoomCodes().has(target.code.toUpperCase()), false);

    await services.rooms.reportRoom({
      roomCode: target.code,
      roomName: target.name,
      authorHandle: target.authorHandle,
      reason: 'offensive_art',
      details: 'Inappropriate tile shape',
    });

    assert.equal(loadReportedRoomCodes().has(target.code.toUpperCase()), true);
  });
});
