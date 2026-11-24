import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RoomEditorState } from '../src/editor/editor.ts';
import { BUILDER_STARTERS } from '../src/levels/bootcamp.ts';
import {
  computeRoomCode,
  decodeRoomPayload,
  encodeRoomPayload,
  formatShareableCode,
  parseImportedRoomInput,
} from '../src/levels/codec.ts';
import {
  deleteInboxRoom,
  getUnreadInboxCount,
  isOwnPublishedRoom,
  loadClearedBootcampIds,
  loadInboxRooms,
  markBootcampCleared,
  markChallengeCleared,
  markInboxCategoryRead,
  markInboxRoomRead,
  recordIncomingChallenge,
  upsertInboxRoom,
} from '../src/storage/inbox.ts';
import { setPlatformBridge, type PlatformBridge } from '../src/platform/bridge.ts';
import { GRID_COLS, GRID_ROWS, Tile } from '../src/engine/types.ts';
import { tileIndex } from '../src/engine/simulation.ts';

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

describe('Builder Mode & Base Layout Picker CUJs', () => {
  it('selects any of the 3 starter base layouts and allows switching with undo recovery', () => {
    const editor = new RoomEditorState();
    assert.equal(BUILDER_STARTERS.length, 3);
    assert.equal(editor.starterIndex, 0);

    // Paint a custom trap on layout 0
    editor.pushUndo();
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    assert.equal(editor.tiles[tileIndex(5, 7)], Tile.GHOST_FLOOR);

    // Switch mid-build to layout 2 (Low-Ceiling Gauntlet)
    const picked = editor.selectStarter(2);
    assert.equal(picked.index, 3);
    assert.equal(picked.name, BUILDER_STARTERS[2].name);
    assert.deepEqual(editor.tiles, [...BUILDER_STARTERS[2].tiles]);

    // Undo restores the previous layout + painted Ghost Floor cleanly
    assert.equal(editor.undo(), true);
    assert.equal(editor.tiles[tileIndex(5, 7)], Tile.GHOST_FLOOR);
  });

  it('enforces single START, supports painting borders & erasing tiles with Tile.EMPTY', () => {
    const editor = new RoomEditorState();
    // Move START to a new cell and ensure old START is cleared
    assert.equal(editor.paintCell(4, 5, Tile.START), true);
    const startCount = editor.tiles.filter((t) => t === Tile.START).length;
    assert.equal(startCount, 1);
    assert.equal(editor.tiles[tileIndex(4, 5)], Tile.START);

    // Paint border ceiling/floor traps (row 0 and row 8)
    assert.equal(editor.paintCell(6, 0, Tile.DELAYED_SPIKE), true);
    assert.equal(editor.paintCell(6, 8, Tile.SPIKE), true);
    assert.equal(editor.tiles[tileIndex(6, 0)], Tile.DELAYED_SPIKE);
    assert.equal(editor.tiles[tileIndex(6, 8)], Tile.SPIKE);

    // Erase cell using Tile.EMPTY (Eraser tool)
    assert.equal(editor.paintCell(6, 8, Tile.EMPTY), true);
    assert.equal(editor.tiles[tileIndex(6, 8)], Tile.EMPTY);
  });

  it('validates Verify-to-Publish requirements (1 START + EXIT/RUNNING_EXIT + at least 1 trap or spike)', () => {
    const editor = new RoomEditorState();
    // Untouched Flat Pit Corridor starter has no traps/spikes yet -> must fail validation!
    const noTrap = editor.validate();
    assert.equal(noTrap.ok, false);
    assert.ok(noTrap.error?.toLowerCase().includes('trap'));

    // Non-trap utility tiles (Wall, True Checkpoint) alone do NOT satisfy the trap requirement
    editor.paintCell(5, 6, Tile.SOLID);
    editor.paintCell(6, 6, Tile.CHECKPOINT);
    assert.equal(editor.validate().ok, false);

    // Every single trap & hazard tile (Static Spike + all 10 Lie Traps) satisfies the trap requirement
    const allTrapTiles = [
      Tile.SPIKE,
      Tile.GHOST_FLOOR,
      Tile.RUNNING_EXIT,
      Tile.CEILING_SLAM,
      Tile.DELAYED_SPIKE,
      Tile.GRAVITY_FLIP,
      Tile.TROLL_SPRING,
      Tile.POP_WALL,
      Tile.FAKE_EXIT,
      Tile.SIDE_SPIKE,
      Tile.REVERSE_CONTROLS,
    ] as const;

    for (const trapTile of allTrapTiles) {
      editor.selectStarter(0);
      editor.paintCell(6, 6, trapTile);
      assert.equal(
        editor.validate().ok,
        true,
        `Expected trap tile ${trapTile} to satisfy Verify trap requirement`,
      );
    }

    // Gap Bridge starter (contains static spikes) is also valid
    editor.selectStarter(1);
    assert.equal(editor.validate().ok, true);

    // Remove START -> validation fails
    editor.selectStarter(0);
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    const startIdx = editor.tiles.indexOf(Tile.START);
    editor.paintCell(startIdx % GRID_COLS, Math.floor(startIdx / GRID_COLS), Tile.EMPTY);
    assert.equal(editor.validate().ok, false);

    // Restore START, remove EXIT -> validation fails
    editor.paintCell(1, 6, Tile.START);
    const exitIdx = editor.tiles.indexOf(Tile.EXIT);
    editor.paintCell(exitIdx % GRID_COLS, Math.floor(exitIdx / GRID_COLS), Tile.EMPTY);
    assert.equal(editor.validate().ok, false);

    // RUNNING_EXIT satisfies both the exit and trap requirements
    editor.paintCell(5, 7, Tile.SOLID); // clear Ghost Floor
    editor.paintCell(11, 6, Tile.RUNNING_EXIT);
    assert.equal(editor.validate().ok, true);
  });
});

describe('Zero-Server Share Codec & LOAD Import CUJs', () => {
  it('round-trips 14x9 rooms, trims names to 24 chars, and parses URL / RIGGED:#CODE / raw payloads', () => {
    const editor = new RoomEditorState();
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    editor.paintCell(5, 8, Tile.SPIKE);
    editor.paintCell(9, 2, Tile.CEILING_SLAM);
    editor.paintCell(12, 6, Tile.RUNNING_EXIT);

    const longName = 'Super Long Evil Troll Room Name 12345';
    const code = computeRoomCode(editor.tiles);
    assert.equal(code.length, 6);

    const payload = encodeRoomPayload(editor.tiles, longName);
    const decoded = decodeRoomPayload(payload);
    assert.ok(decoded);
    assert.equal(decoded.tiles.length, GRID_COLS * GRID_ROWS);
    assert.deepEqual(decoded.tiles, editor.tiles);
    assert.equal(decoded.name, longName.slice(0, 24));
    assert.equal(decoded.code, code);

    // Parse via ?r=... URL
    const fromUrl = parseImportedRoomInput(`https://rigged.example/?r=${payload}`);
    assert.ok(fromUrl);
    assert.equal(fromUrl.code, code);

    // Parse via HURDLEFAIR:#CODE:<payload> AND legacy RIGGED:#CODE:<payload>
    const fromCode = parseImportedRoomInput(formatShareableCode(code, payload));
    assert.ok(fromCode);
    assert.deepEqual(fromCode.tiles, editor.tiles);

    const fromLegacyCode = parseImportedRoomInput(`RIGGED:#${code}:${payload}`);
    assert.ok(fromLegacyCode);
    assert.deepEqual(fromLegacyCode.tiles, editor.tiles);

    // Parse via raw base64url payload
    const fromRaw = parseImportedRoomInput(payload);
    assert.ok(fromRaw);
    assert.equal(fromRaw.code, code);

    // Reject garbage
    assert.equal(parseImportedRoomInput('not-a-valid-room'), null);
    assert.equal(parseImportedRoomInput(''), null);
  });
});

describe('Schadenfreude Inbox & Bootcamp Progress Storage CUJs', () => {
  beforeEach(() => {
    setPlatformBridge(createMemoryBridge());
  });

  it('persists, accumulates victim stats, deletes rooms, and tracks Bootcamp clears', () => {
    const editor = new RoomEditorState();
    const code = computeRoomCode(editor.tiles);
    const payload = encodeRoomPayload(editor.tiles, 'Test Trap');

    upsertInboxRoom({ code, name: 'Test Trap', payload, tiles: editor.tiles, victims: 6, trapped: 5 });
    upsertInboxRoom({ code, name: 'Test Trap', payload, tiles: editor.tiles, victims: 6, trapped: 6 });

    const rooms = loadInboxRooms();
    assert.equal(rooms.length, 1);
    assert.equal(rooms[0].totalVictims, 12);
    assert.equal(rooms[0].totalTrapped, 11);

    deleteInboxRoom(code);
    assert.equal(loadInboxRooms().length, 0);

    assert.equal(loadClearedBootcampIds().size, 0);
    markBootcampCleared('bootcamp-1');
    markBootcampCleared('bootcamp-2');
    const cleared = loadClearedBootcampIds();
    assert.equal(cleared.has('bootcamp-1'), true);
    assert.equal(cleared.has('bootcamp-2'), true);
    assert.equal(cleared.size, 2);
  });

  it('tracks unread badges, bifurcates Incoming Challenges vs My Builds, and clears unread on view/action', () => {
    const buildEditor = new RoomEditorState();
    buildEditor.paintCell(5, 7, Tile.GHOST_FLOOR);
    const buildCode = computeRoomCode(buildEditor.tiles);
    const buildPayload = encodeRoomPayload(buildEditor.tiles, 'My Evil Room');

    const challengeEditor = new RoomEditorState();
    challengeEditor.paintCell(8, 7, Tile.DELAYED_SPIKE);
    const challengeCode = computeRoomCode(challengeEditor.tiles);
    const challengePayload = encodeRoomPayload(challengeEditor.tiles, 'Friend Dare');

    // 1. Newly published build starts unread: true in 'build' category
    const savedBuild = upsertInboxRoom({
      code: buildCode,
      name: 'My Evil Room',
      payload: buildPayload,
      tiles: buildEditor.tiles,
      victims: 6,
      trapped: 5,
    });
    assert.equal(savedBuild.category, 'build');
    assert.equal(savedBuild.unread, true);
    assert.equal(getUnreadInboxCount(), 1);
    assert.equal(getUnreadInboxCount('build'), 1);
    assert.equal(getUnreadInboxCount('challenge'), 0);

    // 2. Incoming challenge lands in 'challenge' category with unread: true
    const incoming = recordIncomingChallenge(
      {
        id: `custom-${challengeCode}`,
        code: challengeCode,
        name: 'Friend Dare',
        subtitle: '',
        tiles: challengeEditor.tiles,
      },
      challengePayload,
    );
    assert.ok(incoming);
    assert.equal(incoming.category, 'challenge');
    assert.equal(incoming.unread, true);
    assert.equal(getUnreadInboxCount(), 2);
    assert.equal(getUnreadInboxCount('challenge'), 1);
    assert.equal(getUnreadInboxCount('build'), 1);

    // 3. Importing own build code via link/LOAD must NOT reclassify it as an incoming challenge
    const ownCheck = recordIncomingChallenge(
      {
        id: `custom-${buildCode}`,
        code: buildCode,
        name: 'My Evil Room',
        subtitle: '',
        tiles: buildEditor.tiles,
      },
      buildPayload,
    );
    assert.ok(ownCheck);
    assert.equal(ownCheck.category, 'build');
    assert.equal(isOwnPublishedRoom(buildCode), true);
    assert.equal(isOwnPublishedRoom(challengeCode), false);

    // 4. Marking 'challenge' tab viewed clears only incoming challenges, leaving 'build' unread intact
    markInboxCategoryRead('challenge');
    assert.equal(getUnreadInboxCount('challenge'), 0);
    assert.equal(getUnreadInboxCount('build'), 1);
    assert.equal(getUnreadInboxCount(), 1);

    // 5. Clicking a build card marks that single item read without deleting it from inbox
    markInboxRoomRead(buildCode);
    assert.equal(getUnreadInboxCount(), 0);
    assert.equal(loadInboxRooms().length, 2);

    // 6. New victim run activity flips a build back to unread: true
    upsertInboxRoom({
      code: buildCode,
      name: 'My Evil Room',
      payload: buildPayload,
      tiles: buildEditor.tiles,
      victims: 1,
      trapped: 1,
    });
    assert.equal(getUnreadInboxCount('build'), 1);

    // 7. Beating an incoming challenge records clearedByMe + bestDeaths and marks it read
    recordIncomingChallenge(
      {
        id: `custom-${challengeCode}`,
        code: challengeCode,
        name: 'Friend Dare',
        subtitle: '',
        tiles: challengeEditor.tiles,
      },
      challengePayload,
      true,
    );
    assert.equal(getUnreadInboxCount('challenge'), 1);
    markChallengeCleared(challengeCode, 3);
    markChallengeCleared(challengeCode, 1);
    const updatedChallenge = loadInboxRooms().find((r) => r.code === challengeCode);
    assert.ok(updatedChallenge);
    assert.equal(updatedChallenge.clearedByMe, true);
    assert.equal(updatedChallenge.myBestDeaths, 1);
    assert.equal(updatedChallenge.unread, false);
    assert.equal(getUnreadInboxCount('challenge'), 0);
  });

  it('UI contract wires unread badge, bifurcated tabs, and unread card highlight styles', () => {
    const appSrc = fs.readFileSync(path.resolve('src/ui/app.ts'), 'utf8');
    const cssSrc = fs.readFileSync(path.resolve('src/style.css'), 'utf8');

    assert.ok(appSrc.includes('btn-inbox-tab-challenges'), 'Missing Incoming Challenges tab button');
    assert.ok(appSrc.includes('btn-inbox-tab-builds'), 'Missing My Builds tab button');
    assert.ok(appSrc.includes('getUnreadInboxCount()'), 'Home badge must use unread count, not total length');
    assert.ok(appSrc.includes('markInboxCategoryRead('), 'Closing/switching tabs must auto-mark viewed tab read');
    assert.ok(appSrc.includes('markInboxRoomRead('), 'Clicking a card action must mark item read');
    assert.ok(appSrc.includes('inbox-new-pill'), 'Unread cards must display NEW pill');
    assert.ok(
      appSrc.includes('YOUR PUBLISHED TRAP') && appSrc.includes('▶ TEST YOUR TRAP'),
      'Creator opening their own shared link must see YOUR PUBLISHED TRAP / TEST YOUR TRAP instead of ACCEPT CHALLENGE',
    );
    assert.ok(cssSrc.includes('.inbox-card.is-unread'), 'Missing distinct CSS highlight for unread inbox cards');
    assert.ok(cssSrc.includes('.inbox-tabs'), 'Missing CSS for bifurcated inbox tab switcher');
  });
});
