import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseFirebaseEnvConfig } from '../src/services/firebaseConfig.ts';
import { buildFirestoreSeedDocuments } from '../scripts/seed-firestore.ts';
import { resolveContentSnapshot } from '../src/levels/contentStore.ts';
import { BOOTCAMP_ROOMS, BUILDER_STARTERS } from '../src/levels/bootcamp.ts';

const root = process.cwd();

describe('Phase 2 — Firebase Config & Offline Fallback CUJs', () => {
  it('returns null when env vars are missing/partial so app falls back to offline LocalAdapter', () => {
    assert.equal(parseFirebaseEnvConfig({}), null);
    assert.equal(parseFirebaseEnvConfig({ VITE_FIREBASE_API_KEY: 'abc' }), null);
    assert.equal(
      parseFirebaseEnvConfig({
        VITE_FIREBASE_API_KEY: '   ',
        VITE_FIREBASE_PROJECT_ID: 'rigged-prod',
        VITE_FIREBASE_APP_ID: '1:123:web:abc',
      }),
      null,
    );
  });

  it('parses valid Firebase config with sensible defaults and emulator toggle', () => {
    const cfg = parseFirebaseEnvConfig({
      VITE_FIREBASE_API_KEY: 'AIzaTestKey',
      VITE_FIREBASE_PROJECT_ID: 'rigged-game',
      VITE_FIREBASE_APP_ID: '1:12345:web:abcdef',
      VITE_FIREBASE_USE_EMULATOR: '1',
    });
    assert.ok(cfg);
    assert.equal(cfg.projectId, 'rigged-game');
    assert.equal(cfg.authDomain, 'rigged-game.firebaseapp.com');
    assert.equal(cfg.storageBucket, 'rigged-game.firebasestorage.app');
    assert.equal(cfg.useEmulator, true);
  });
});

describe('Phase 2 — Firestore Schema, Rules & Seed Integrity CUJs', () => {
  it('includes firebase.json, firestore.rules, firestore.indexes.json, and .env.example', () => {
    for (const file of ['firebase.json', 'firestore.rules', 'firestore.indexes.json', '.env.example']) {
      assert.equal(existsSync(resolve(root, file)), true, `Missing ${file}`);
    }

    const rules = readFileSync(resolve(root, 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('match /appConfig/{docId}'), 'Rules must guard appConfig');
    assert.ok(rules.includes('match /levelPacks/{packSlug}'), 'Rules must guard levelPacks');
    assert.ok(rules.includes('allow write: if false;'), 'Official packs must block client writes');
    assert.ok(rules.includes('match /users/{uid}'), 'Rules must isolate private user profiles/progress');
    assert.ok(
      rules.includes('request.resource.data.authorUid == request.auth.uid'),
      'Room publishing must enforce authenticated author ownership',
    );
    assert.ok(
      rules.includes('request.resource.data.verified == true'),
      'Published rooms must enforce verified == true',
    );
  });

  it('builds valid Firestore seed documents that decode cleanly into all Bootcamp rooms & starters', () => {
    const seed = buildFirestoreSeedDocuments(123456);
    assert.equal(seed.appConfigGame.packsVersion, 2);
    assert.equal(seed.appConfigGame.builderStarters.length, BUILDER_STARTERS.length);
    assert.equal(seed.levelPacks.bootcamp.rooms.length, BOOTCAMP_ROOMS.length);

    const resolved = resolveContentSnapshot({
      packsVersion: seed.appConfigGame.packsVersion,
      packs: Object.values(seed.levelPacks),
      builderStarters: seed.appConfigGame.builderStarters,
      updatedAt: seed.appConfigGame.updatedAt,
    });
    assert.ok(resolved);
    assert.equal(resolved.packs[0].rooms.length, BOOTCAMP_ROOMS.length);
    assert.deepEqual(resolved.packs[0].rooms[0].tiles, BOOTCAMP_ROOMS[0].tiles);
    assert.equal(resolved.builderStarters.length, BUILDER_STARTERS.length);
    assert.deepEqual(resolved.builderStarters[1].tiles, BUILDER_STARTERS[1].tiles);
  });
});
