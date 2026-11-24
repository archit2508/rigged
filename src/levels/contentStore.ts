import { getPlatformBridge } from '../platform/bridge.ts';
import { GRID_COLS, GRID_ROWS, type RoomData, type TileType } from '../engine/types.ts';
import {
  BOOTCAMP_ROOMS,
  BUILDER_STARTERS,
  parseAsciiRoom,
  type BuilderStarterTemplate,
} from './bootcamp.ts';
import { OFFICIAL_CHAPTERS } from './chapters.ts';
import { decodeRoomPayload, encodeRoomPayload } from './codec.ts';
import type {
  ContentRepository,
  LevelPack,
  RemoteContentSnapshot,
  ResolvedContentBundle,
} from '../services/types.ts';

const CONTENT_CACHE_KEY = 'rigged_content_cache_v1';
const BUNDLED_VERSION = 2;

export function buildBundledSnapshot(): RemoteContentSnapshot {
  return {
    packsVersion: BUNDLED_VERSION,
    packs: [
      {
        slug: 'bootcamp',
        title: 'Bootcamp',
        version: BUNDLED_VERSION,
        isActive: true,
        sortOrder: 0,
        rooms: BOOTCAMP_ROOMS.map((r) => ({
          id: r.id,
          name: r.name,
          subtitle: r.subtitle,
          payloadV2: encodeRoomPayload(r.tiles, r.name),
        })),
      },
    ],
    builderStarters: BUILDER_STARTERS.map((s) => ({
      name: s.name,
      payloadV2: encodeRoomPayload(s.tiles, s.name),
    })),
    updatedAt: 0,
  };
}

export function buildBundledContentBundle(): ResolvedContentBundle {
  return {
    packsVersion: BUNDLED_VERSION,
    packs: OFFICIAL_CHAPTERS.map((p) => ({
      ...p,
      rooms: p.rooms.map((r) => ({ ...r, tiles: [...r.tiles] })),
    })),
    builderStarters: BUILDER_STARTERS.map((s) => ({
      name: s.name,
      tiles: [...s.tiles],
    })),
    updatedAt: 0,
  };
}

export function resolveContentSnapshot(snapshot: RemoteContentSnapshot): ResolvedContentBundle | null {
  if (!snapshot || typeof snapshot.packsVersion !== 'number' || !Array.isArray(snapshot.packs)) {
    return null;
  }

  const packs: LevelPack[] = [];
  for (const rawPack of snapshot.packs) {
    if (!rawPack || typeof rawPack.slug !== 'string' || !Array.isArray(rawPack.rooms)) continue;
    const rooms: RoomData[] = [];
    for (const rawRoom of rawPack.rooms) {
      let tiles: TileType[] | null = null;
      let cols = GRID_COLS;
      let rows = GRID_ROWS;
      let fallbackId = '';
      let fallbackName = '';

      if (
        Array.isArray(rawRoom.asciiRows) &&
        rawRoom.asciiRows.length === GRID_ROWS &&
        typeof rawRoom.asciiRows[0] === 'string' &&
        rawRoom.asciiRows[0].length >= GRID_COLS &&
        rawRoom.asciiRows.every((row) => typeof row === 'string' && row.length === rawRoom.asciiRows![0].length)
      ) {
        tiles = parseAsciiRoom(rawRoom.asciiRows);
        cols = rawRoom.asciiRows[0].length;
        rows = GRID_ROWS;
      } else if (typeof rawRoom.payloadV2 === 'string') {
        const decoded = decodeRoomPayload(rawRoom.payloadV2);
        if (decoded) {
          tiles = decoded.tiles;
          cols = decoded.cols ?? GRID_COLS;
          rows = decoded.rows ?? GRID_ROWS;
          fallbackId = decoded.id;
          fallbackName = decoded.name;
        }
      }

      if (!tiles) continue;
      rooms.push({
        id: rawRoom.id || fallbackId,
        name: rawRoom.name || fallbackName,
        subtitle: rawRoom.subtitle,
        cols,
        rows,
        tiles,
        events: Array.isArray(rawRoom.events) ? rawRoom.events : undefined,
        isFreeTeaser: rawRoom.isFreeTeaser === true ? true : undefined,
        teaserClearRate: typeof rawRoom.teaserClearRate === 'string' ? rawRoom.teaserClearRate : undefined,
        cardArtSvg: typeof rawRoom.cardArtSvg === 'string' ? rawRoom.cardArtSvg : undefined,
        cardArtUrl: typeof rawRoom.cardArtUrl === 'string' ? rawRoom.cardArtUrl : undefined,
        isCustom: false,
        verified: true,
      });
    }
    if (rooms.length > 0) {
      packs.push({
        slug: rawPack.slug,
        title: rawPack.title || rawPack.slug,
        subtitle: rawPack.subtitle,
        tier: rawPack.tier ?? 'free',
        accent: rawPack.accent,
        version: typeof rawPack.version === 'number' ? rawPack.version : snapshot.packsVersion,
        isActive: rawPack.isActive !== false,
        sortOrder: typeof rawPack.sortOrder === 'number' ? rawPack.sortOrder : 0,
        rooms,
      });
    }
  }

  if (packs.length === 0) return null;
  packs.sort((a, b) => a.sortOrder - b.sortOrder);

  const starters: BuilderStarterTemplate[] = [];
  if (Array.isArray(snapshot.builderStarters)) {
    for (const rawStarter of snapshot.builderStarters) {
      const decoded = decodeRoomPayload(rawStarter.payloadV2);
      if (!decoded) continue;
      starters.push({
        name: rawStarter.name || decoded.name,
        tiles: decoded.tiles,
      });
    }
  }

  return {
    packsVersion: snapshot.packsVersion,
    packs,
    builderStarters:
      starters.length > 0
        ? starters
        : BUILDER_STARTERS.map((s) => ({ name: s.name, tiles: [...s.tiles] })),
    updatedAt: typeof snapshot.updatedAt === 'number' ? snapshot.updatedAt : Date.now(),
  };
}

/**
 * Merges OTA remote packs on top of bundled official chapters by `slug`:
 * - Uploading a brand-new chapter (e.g. `chapter-5`) appends it alongside Chapters 1–4.
 * - Uploading an existing slug (e.g. `devil-pack`) overrides that chapter cleanly.
 * - Bundled chapters not present in Firestore remain intact offline & online.
 */
export function mergeWithBundledBundle(remote: ResolvedContentBundle): ResolvedContentBundle {
  const base = buildBundledContentBundle();
  const bySlug = new Map<string, LevelPack>();
  for (const pack of base.packs) {
    bySlug.set(pack.slug, pack);
  }
  for (const pack of remote.packs) {
    bySlug.set(pack.slug, pack);
  }
  const mergedPacks = Array.from(bySlug.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    packsVersion: remote.packsVersion,
    packs: mergedPacks,
    builderStarters: remote.builderStarters,
    updatedAt: remote.updatedAt,
  };
}

/**
 * Cache-first dynamic content store for Official Level Packs & Builder Starters.
 * Boots in 0ms from cached OTA data (or bundled fallback), then updates silently when newer remote packs exist.
 */
export class ContentStore {
  private bundle: ResolvedContentBundle;
  private listeners = new Set<(bundle: ResolvedContentBundle) => void>();

  constructor() {
    this.bundle = this.loadFromCacheOrBundled();
  }

  private loadFromCacheOrBundled(): ResolvedContentBundle {
    const raw = getPlatformBridge().getStorage(CONTENT_CACHE_KEY);
    if (!raw) return buildBundledContentBundle();
    try {
      const parsed = JSON.parse(raw) as RemoteContentSnapshot;
      const resolved = resolveContentSnapshot(parsed);
      if (resolved && resolved.packsVersion >= BUNDLED_VERSION) {
        return mergeWithBundledBundle(resolved);
      }
    } catch {
      // Corrupt cache -> fall back cleanly to bundled levels
    }
    return buildBundledContentBundle();
  }

  getPacksVersion(): number {
    return this.bundle.packsVersion;
  }

  getPacks(): readonly LevelPack[] {
    return this.bundle.packs;
  }

  getPack(slug: string): LevelPack | null {
    return this.bundle.packs.find((p) => p.slug === slug) ?? null;
  }

  getBootcampRooms(): readonly RoomData[] {
    const all: RoomData[] = [];
    for (const pack of this.bundle.packs) {
      if (pack.isActive) {
        all.push(...pack.rooms);
      }
    }
    return all.length > 0 ? all : BOOTCAMP_ROOMS;
  }

  getPackForRoomId(roomId: string): LevelPack | null {
    for (const pack of this.bundle.packs) {
      if (pack.rooms.some((r) => r.id === roomId)) {
        return pack;
      }
    }
    return null;
  }

  getBuilderStarters(): readonly BuilderStarterTemplate[] {
    return this.bundle.builderStarters.length > 0
      ? this.bundle.builderStarters
      : BUILDER_STARTERS;
  }

  subscribe(listener: (bundle: ResolvedContentBundle) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  applySnapshot(snapshot: RemoteContentSnapshot): boolean {
    if (snapshot.packsVersion <= this.bundle.packsVersion) {
      return false;
    }
    const resolved = resolveContentSnapshot(snapshot);
    if (!resolved) return false;

    this.bundle = mergeWithBundledBundle(resolved);
    getPlatformBridge().setStorage(CONTENT_CACHE_KEY, JSON.stringify(snapshot));
    for (const listener of this.listeners) {
      listener(this.bundle);
    }
    return true;
  }

  async refreshFromRemote(repo: ContentRepository): Promise<boolean> {
    try {
      const remoteVersion = await repo.fetchPacksVersion();
      if (remoteVersion === null || remoteVersion <= this.bundle.packsVersion) {
        return false;
      }
      const snapshot = await repo.fetchContentSnapshot();
      if (!snapshot) return false;
      return this.applySnapshot(snapshot);
    } catch {
      // Offline or remote error -> keep cached/bundled content seamlessly
      return false;
    }
  }
}
