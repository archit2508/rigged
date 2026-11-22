import { buildBundledSnapshot } from '../src/levels/contentStore.ts';
import type { SerializedLevelPack, SerializedStarterTemplate } from '../src/services/types.ts';

export interface FirestoreSeedDocuments {
  appConfigGame: {
    packsVersion: number;
    builderStarters: SerializedStarterTemplate[];
    updatedAt: number;
  };
  levelPacks: Record<string, SerializedLevelPack>;
}

/**
 * Generates canonical Firestore documents for `appConfig/game` and `levelPacks/{slug}`
 * from our verified Bootcamp rooms and 3 Builder starter layouts.
 */
export function buildFirestoreSeedDocuments(now = Date.now()): FirestoreSeedDocuments {
  const snap = buildBundledSnapshot();
  const levelPacks: Record<string, SerializedLevelPack> = {};
  for (const pack of snap.packs) {
    levelPacks[pack.slug] = pack;
  }
  return {
    appConfigGame: {
      packsVersion: snap.packsVersion,
      builderStarters: snap.builderStarters,
      updatedAt: now,
    },
    levelPacks,
  };
}

// Execute when invoked directly via `node scripts/seed-firestore.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('scripts/seed-firestore.ts');

if (isDirectRun) {
  const docs = buildFirestoreSeedDocuments();
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;

  if (!projectId) {
    console.log('=== RIGGED! Firestore Seed Preview (Dry Run) ===');
    console.log('Set VITE_FIREBASE_PROJECT_ID (and FIRESTORE_EMULATOR_HOST for local emulator) to upload.\n');
    console.log('Document: appConfig/game');
    console.log(JSON.stringify(docs.appConfigGame, null, 2));
    console.log('\nDocument: levelPacks/bootcamp');
    console.log(JSON.stringify(docs.levelPacks.bootcamp, null, 2));
    process.exit(0);
  }

  if (emulatorHost) {
    const base = `http://${emulatorHost}/v1/projects/${projectId}/databases/(default)/documents`;
    const toFirestoreValue = (val: unknown): Record<string, unknown> => {
      if (typeof val === 'string') return { stringValue: val };
      if (typeof val === 'boolean') return { booleanValue: val };
      if (typeof val === 'number') {
        return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
      }
      if (Array.isArray(val)) {
        return { arrayValue: { values: val.map(toFirestoreValue) } };
      }
      if (val && typeof val === 'object') {
        const fields: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(val)) {
          if (v !== undefined) fields[k] = toFirestoreValue(v);
        }
        return { mapValue: { fields } };
      }
      return { nullValue: null };
    };

    const writeDoc = async (path: string, data: Record<string, unknown>) => {
      const fields: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(data)) {
        if (v !== undefined) fields[k] = toFirestoreValue(v);
      }
      const res = await fetch(`${base}/${path}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields }),
      });
      if (!res.ok) {
        throw new Error(`Failed to write ${path}: ${res.status} ${await res.text()}`);
      }
    };

    await writeDoc('appConfig/game', docs.appConfigGame);
    for (const [slug, pack] of Object.entries(docs.levelPacks)) {
      await writeDoc(`levelPacks/${slug}`, pack as unknown as Record<string, unknown>);
    }
    console.log(`Seeded Firestore emulator (${emulatorHost}) for project "${projectId}"!`);
  } else {
    console.log(
      'Tip: For local seeding set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080, or import the JSON output via Firebase Console / Admin SDK.',
    );
    console.log(JSON.stringify(docs, null, 2));
  }
}
