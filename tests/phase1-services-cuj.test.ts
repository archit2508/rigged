import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_REPLAY_TICKS,
  decodeReplayInputs,
  encodeReplayInputs,
} from '../src/levels/replayCodec.ts';
import { ContentStore, buildBundledSnapshot } from '../src/levels/contentStore.ts';
import { BOOTCAMP_ROOMS, BUILDER_STARTERS, parseAsciiRoom } from '../src/levels/bootcamp.ts';
import { OFFICIAL_CHAPTERS } from '../src/levels/chapters.ts';
import { encodeRoomPayload } from '../src/levels/codec.ts';
import { RoomEditorState } from '../src/editor/editor.ts';
import { Simulation } from '../src/engine/simulation.ts';
import { createLocalBackendServices } from '../src/services/localAdapter.ts';
import type { ContentRepository, RemoteContentSnapshot } from '../src/services/types.ts';
import { setPlatformBridge, type PlatformBridge } from '../src/platform/bridge.ts';
import { INPUT_JUMP, INPUT_LEFT, INPUT_RIGHT, Tile } from '../src/engine/types.ts';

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

describe('Phase 1 — Replay RLE Codec CUJs', () => {
  it('losslessly round-trips empty, short, and long 60Hz input bitmasks with high compression', () => {
    assert.deepEqual(decodeReplayInputs(encodeReplayInputs([])), []);

    const sample = [
      ...Array(40).fill(INPUT_RIGHT),
      ...Array(14).fill(INPUT_RIGHT | INPUT_JUMP),
      ...Array(65).fill(INPUT_RIGHT),
      ...Array(12).fill(INPUT_LEFT),
      ...Array(20).fill(0),
    ];
    const encoded = encodeReplayInputs(sample);
    const decoded = decodeReplayInputs(encoded);
    assert.deepEqual(decoded, sample);
    assert.ok(
      encoded.length < sample.length / 4,
      `Expected strong RLE compression: ${encoded.length} chars for ${sample.length} ticks`,
    );
  });

  it('replays a deterministic simulation identically after RLE encode/decode', () => {
    const inputs = [
      ...Array(18).fill(INPUT_RIGHT),
      ...Array(16).fill(INPUT_RIGHT | INPUT_JUMP),
      ...Array(42).fill(INPUT_RIGHT),
    ];
    const roundTripped = decodeReplayInputs(encodeReplayInputs(inputs));
    assert.ok(roundTripped);

    const run = (seq: number[]) => {
      const sim = new Simulation(BOOTCAMP_ROOMS[0]);
      for (const mask of seq) {
        if (sim.status !== 'playing') break;
        sim.step(mask);
      }
      return { status: sim.status, tick: sim.tick, x: sim.player.x, y: sim.player.y };
    };
    assert.deepEqual(run(inputs), run(roundTripped));
  });

  it('rejects malformed payloads and caps runaway lengths cleanly', () => {
    assert.equal(decodeReplayInputs(''), null);
    assert.equal(decodeReplayInputs('!!!invalid!!!'), null);
    // Version 99 (unknown) -> rejected
    assert.equal(decodeReplayInputs('Yw'), null);
    // Excessively long array gets capped at MAX_REPLAY_TICKS
    const huge = Array(MAX_REPLAY_TICKS + 200).fill(INPUT_RIGHT);
    const decoded = decodeReplayInputs(encodeReplayInputs(huge));
    assert.ok(decoded);
    assert.equal(decoded.length, MAX_REPLAY_TICKS);
  });
});

describe('Phase 1 — Dynamic ContentStore & OTA Cache CUJs', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('boots instantaneously from bundled fallback when offline or cache is empty/corrupt', () => {
    const store = new ContentStore();
    const expectedTotal = OFFICIAL_CHAPTERS.reduce((sum, p) => sum + p.rooms.length, 0);
    assert.equal(store.getPacksVersion(), 2);
    assert.equal(store.getPacks().length, OFFICIAL_CHAPTERS.length);
    assert.equal(store.getBootcampRooms().length, expectedTotal);
    assert.equal(store.getBuilderStarters().length, BUILDER_STARTERS.length);

    // Corrupt storage -> still recovers cleanly to bundled fallback
    const bridge = createMemoryBridge();
    bridge.setStorage('rigged_content_cache_v1', '{not-valid-json');
    setPlatformBridge(bridge);
    const recovered = new ContentStore();
    assert.equal(recovered.getBootcampRooms().length, expectedTotal);
  });

  it('applies newer OTA official packs & builder starters, persists to cache, and updates Editor', async () => {
    const customRoomTiles = parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]);
    const remoteSnapshot: RemoteContentSnapshot = {
      packsVersion: 3,
      packs: [
        {
          slug: 'bootcamp',
          title: 'Bootcamp v2',
          version: 3,
          isActive: true,
          sortOrder: 0,
          rooms: [
            ...buildBundledSnapshot().packs[0].rooms,
            {
              id: 'bootcamp-7',
              name: 'ROOM 07',
              subtitle: 'OTA Bonus Room.',
              payloadV2: encodeRoomPayload(customRoomTiles, 'ROOM 07'),
            },
          ],
        },
      ],
      builderStarters: [
        ...buildBundledSnapshot().builderStarters,
        {
          name: 'OTA Arena',
          payloadV2: encodeRoomPayload(customRoomTiles, 'OTA Arena'),
        },
      ],
      updatedAt: Date.now(),
    };

    const mockRepo: ContentRepository = {
      fetchPacksVersion: async () => 3,
      fetchContentSnapshot: async () => remoteSnapshot,
    };

    const store = new ContentStore();
    let notified = 0;
    store.subscribe(() => notified++);

    const updated = await store.refreshFromRemote(mockRepo);
    const bundledTotal = OFFICIAL_CHAPTERS.reduce((sum, p) => sum + p.rooms.length, 0);
    assert.equal(updated, true);
    assert.equal(notified, 1);
    assert.equal(store.getPacksVersion(), 3);
    // Smart Merge preserves Chapters 2-4 while upgrading bootcamp to 7 rooms
    assert.equal(store.getPacks().length, OFFICIAL_CHAPTERS.length);
    assert.equal(store.getPack('bootcamp')?.rooms.length, BOOTCAMP_ROOMS.length + 1);
    assert.equal(store.getBootcampRooms().length, bundledTotal + 1);
    assert.equal(store.getBootcampRooms()[6].id, 'bootcamp-7');
    assert.equal(store.getBuilderStarters().length, BUILDER_STARTERS.length + 1);

    // Second refresh with same version is a no-op
    const updatedAgain = await store.refreshFromRemote(mockRepo);
    assert.equal(updatedAgain, false);

    // Fresh ContentStore instance loads the cached v3 pack immediately (0ms offline boot!)
    const restartedStore = new ContentStore();
    assert.equal(restartedStore.getPacksVersion(), 3);
    assert.equal(restartedStore.getBootcampRooms().length, bundledTotal + 1);

    // RoomEditorState consumes dynamic starters seamlessly
    const editor = new RoomEditorState(undefined, () => restartedStore.getBuilderStarters());
    const chosen = editor.selectStarter(3);
    assert.equal(chosen.name, 'OTA Arena');
    assert.equal(chosen.total, 4);

    // Adding ONLY a brand-new Chapter 5 in Firestore appends it alongside bundled Chapters 1-4
    const ch5Snapshot: RemoteContentSnapshot = {
      packsVersion: 4,
      packs: [
        {
          slug: 'chapter-5',
          title: 'Overtime',
          version: 4,
          isActive: true,
          sortOrder: 4,
          rooms: [
            {
              id: 'ch5-1',
              name: 'LEVEL 25',
              subtitle: 'Cloud drop.',
              payloadV2: encodeRoomPayload(customRoomTiles, 'LEVEL 25'),
            },
          ],
        },
      ],
      builderStarters: [],
      updatedAt: Date.now(),
    };
    const ch5Updated = restartedStore.applySnapshot(ch5Snapshot);
    assert.equal(ch5Updated, true);
    assert.equal(restartedStore.getPacks().length, OFFICIAL_CHAPTERS.length + 1);
    assert.equal(restartedStore.getBootcampRooms().length, bundledTotal + 1);
    assert.equal(restartedStore.getPack('chapter-5')?.rooms[0].id, 'ch5-1');
  });
});

describe('Phase 1 — Local BackendServices Adapter CUJs', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('creates persistent anonymous guest profile, publishes rooms, resolves #CODE, stores RLE runs, and tracks progress', async () => {
    const services = createLocalBackendServices();
    assert.equal(services.isCloudEnabled, false);

    // 1. Guest-First Auth
    const guest1 = await services.auth.ensureSignedIn();
    assert.equal(guest1.isAnonymous, true);
    assert.ok(guest1.handle.startsWith('Guest-'));
    const guest2 = await createLocalBackendServices().auth.ensureSignedIn();
    assert.equal(guest2.uid, guest1.uid, 'Guest profile must persist across sessions');

    // 2. Publish verified room & resolve by 6-char #CODE
    const editor = new RoomEditorState();
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    const published = await services.rooms.publishVerifiedRoom({
      name: 'Phase 1 Trap',
      tiles: editor.tiles,
      verifyInputs: [INPUT_RIGHT, INPUT_RIGHT | INPUT_JUMP],
      verifyTicks: 112,
    });
    assert.equal(published.verified, true);
    assert.equal(published.code.length, 6);

    const fetched = await services.rooms.getRoomByCode(`#${published.code}`);
    assert.ok(fetched);
    assert.equal(fetched.code, published.code);
    assert.deepEqual(fetched.tiles, editor.tiles);

    // 3. Submit 25 RLE runs -> capped cleanly at latest 20
    for (let i = 0; i < 25; i++) {
      await services.runs.submitRun({
        roomCode: published.code,
        outcome: i % 5 === 0 ? 'won' : 'dead',
        deathCause: i % 5 === 0 ? undefined : 'spike',
        deathX: 240,
        deathY: 320,
        ticks: 60 + i,
        inputs: [INPUT_RIGHT, INPUT_RIGHT, INPUT_RIGHT | INPUT_JUMP],
      });
    }
    const recent = await services.runs.getRecentRuns(published.code);
    assert.equal(recent.length, 20);
    assert.deepEqual(decodeReplayInputs(recent[0].inputsRle), [
      INPUT_RIGHT,
      INPUT_RIGHT,
      INPUT_RIGHT | INPUT_JUMP,
    ]);

    // 4. Progress tracking keeps bestTicks and accumulates totalDeaths
    await services.progress.recordClear('bootcamp-1', 140, 4);
    await services.progress.recordClear('bootcamp-1', 105, 1);
    const prog = services.progress.getProgress('bootcamp-1');
    assert.ok(prog);
    assert.equal(prog.cleared, true);
    assert.equal(prog.bestTicks, 105);
    assert.equal(prog.totalDeaths, 5);
    assert.equal(services.progress.getClearedRoomIds().has('bootcamp-1'), true);
  });
});
