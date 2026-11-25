import { getPlatformBridge } from '../platform/bridge.ts';
import type { InboxRoomRecord, RoomData } from '../engine/types.ts';
import {
  computeRoomCode,
  decodeRoomPayload,
  encodeRoomPayload,
  parseImportedRoomInput,
} from '../levels/codec.ts';
import { encodeReplayInputs } from '../levels/replayCodec.ts';
import { buildBundledSnapshot } from '../levels/contentStore.ts';
import {
  COMMUNITY_SHOWCASE_ROOMS,
  getShowcaseRoomByCode,
  pickDeterministicDailyRoom,
} from '../levels/communityPool.ts';
import {
  deleteInboxRoom,
  loadClearedBootcampIds,
  loadCommunityStatsCache,
  loadInboxRooms,
  markBootcampCleared,
  markRoomReported,
  recordCommunityRunStats,
  upsertInboxRoom,
} from '../storage/inbox.ts';
import type {
  AuthService,
  BackendServices,
  CommunityRoomSummary,
  CommunitySort,
  ContentRepository,
  HumanRunRecord,
  ProgressRepository,
  PublishRoomRequest,
  PublishRoomResult,
  RemoteContentSnapshot,
  ReportRoomRequest,
  RoomProgressRecord,
  RoomRepository,
  RunRepository,
  SubmitRunRequest,
  UserProfile,
} from './types.ts';

const GUEST_KEY = 'rigged_local_guest_v1';
const RUNS_KEY = 'rigged_local_runs_v1';
const PROGRESS_DETAIL_KEY = 'rigged_progress_detail_v1';
const MAX_RUNS_PER_ROOM = 20;

const AVATAR_COLORS = ['#f95738', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4'];

function randomHex(len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += Math.floor(Math.random() * 16)
      .toString(16)
      .toUpperCase();
  }
  return out;
}

function createLocalGuest(): UserProfile {
  const suffix = randomHex(4);
  return {
    uid: `local-${randomHex(12).toLowerCase()}`,
    handle: `Guest-${suffix}`,
    displayName: `Guest ${suffix}`,
    avatarColor: AVATAR_COLORS[parseInt(suffix, 16) % AVATAR_COLORS.length],
    isAnonymous: true,
  };
}

class LocalAuthService implements AuthService {
  private user: UserProfile | null = null;
  private listeners = new Set<(user: UserProfile | null) => void>();

  constructor() {
    this.user = this.loadPersistedUser();
  }

  private loadPersistedUser(): UserProfile | null {
    const raw = getPlatformBridge().getStorage(GUEST_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as UserProfile;
      return parsed && typeof parsed.uid === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }

  private persistAndEmit(user: UserProfile | null): void {
    this.user = user;
    if (user) {
      getPlatformBridge().setStorage(GUEST_KEY, JSON.stringify(user));
    } else {
      getPlatformBridge().removeStorage(GUEST_KEY);
    }
    for (const l of this.listeners) l(user);
  }

  getCurrentUser(): UserProfile | null {
    return this.user;
  }

  async ensureSignedIn(): Promise<UserProfile> {
    if (this.user) return this.user;
    const guest = createLocalGuest();
    this.persistAndEmit(guest);
    return guest;
  }

  async signInWithGoogle(): Promise<UserProfile> {
    throw new Error('Cloud authentication is not configured in offline mode.');
  }

  async signInWithEmail(_email: string, _password: string): Promise<UserProfile> {
    throw new Error('Cloud authentication is not configured in offline mode.');
  }

  async signUpWithEmail(
    _email: string,
    _password: string,
    _displayName?: string,
  ): Promise<UserProfile> {
    throw new Error('Cloud authentication is not configured in offline mode.');
  }

  async sendPasswordReset(_email: string): Promise<void> {
    throw new Error('Password reset requires cloud authentication.');
  }

  async signOut(): Promise<void> {
    this.persistAndEmit(null);
  }

  async deleteAccount(): Promise<void> {
    this.persistAndEmit(null);
  }

  onAuthStateChanged(listener: (user: UserProfile | null) => void): () => void {
    this.listeners.add(listener);
    listener(this.user);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

class LocalContentRepository implements ContentRepository {
  async fetchPacksVersion(): Promise<number | null> {
    return buildBundledSnapshot().packsVersion;
  }

  async fetchContentSnapshot(): Promise<RemoteContentSnapshot | null> {
    return buildBundledSnapshot();
  }
}

function applyLocalStats(summary: CommunityRoomSummary): CommunityRoomSummary {
  const cache = loadCommunityStatsCache();
  const delta = cache[summary.code.toUpperCase()];
  if (!delta) return summary;
  const totalAttempts = summary.totalAttempts + delta.addedAttempts;
  const totalClears = summary.totalClears + delta.addedClears;
  return {
    ...summary,
    totalAttempts,
    totalClears,
    clearRate: totalAttempts > 0 ? Math.round((totalClears / totalAttempts) * 100) : 0,
  };
}

function sortCommunitySummaries(
  rooms: CommunityRoomSummary[],
  sort: CommunitySort,
  limit = 20,
): CommunityRoomSummary[] {
  const list = [...rooms];
  if (sort === 'hardest') {
    const qualified = list.filter((r) => r.totalAttempts >= 5);
    const pool = qualified.length > 0 ? qualified : list;
    pool.sort((a, b) => a.clearRate - b.clearRate || b.totalAttempts - a.totalAttempts);
    return pool.slice(0, limit);
  }
  if (sort === 'featured') {
    const featured = list.filter((r) => r.isFeatured);
    const pool = featured.length > 0 ? featured : list;
    pool.sort((a, b) => b.createdAt - a.createdAt);
    return pool.slice(0, limit);
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  return list.slice(0, limit);
}

class LocalRoomRepository implements RoomRepository {
  private auth: AuthService;

  constructor(auth: AuthService) {
    this.auth = auth;
  }

  async publishVerifiedRoom(req: PublishRoomRequest): Promise<PublishRoomResult> {
    const name = req.name.trim().slice(0, 24) || 'My Evil Trap';
    const code = computeRoomCode(req.tiles);
    const payload = encodeRoomPayload(req.tiles, name);
    upsertInboxRoom({
      code,
      name,
      payload,
      tiles: [...req.tiles],
    });
    return {
      code,
      name,
      payload,
      verified: true,
      source: 'local',
    };
  }

  async getRoomByCode(code: string): Promise<RoomData | null> {
    const clean = code.trim().replace(/^#/, '').toUpperCase();
    if (!clean) return null;
    const match = loadInboxRooms().find((r) => r.code.toUpperCase() === clean);
    if (match) {
      return decodeRoomPayload(match.payload);
    }
    const showcase = getShowcaseRoomByCode(clean);
    if (showcase) return showcase;
    return parseImportedRoomInput(code);
  }

  async listMyPublishedRooms(): Promise<InboxRoomRecord[]> {
    return loadInboxRooms();
  }

  async deleteMyRoom(code: string): Promise<void> {
    deleteInboxRoom(code);
  }

  async listCommunityRooms(sort: CommunitySort, limit = 20): Promise<CommunityRoomSummary[]> {
    const map = new Map<string, CommunityRoomSummary>();
    for (const seed of COMMUNITY_SHOWCASE_ROOMS) {
      map.set(seed.code.toUpperCase(), applyLocalStats(seed));
    }

    const user = this.auth.getCurrentUser();
    const myHandle = user ? `@${user.handle.replace(/^@/, '')}` : '@You';
    const myUid = user?.uid ?? 'local-creator';
    for (const rec of loadInboxRooms()) {
      if ((rec.category ?? 'build') !== 'build') continue;
      const key = rec.code.toUpperCase();
      if (map.has(key)) continue;
      const base: CommunityRoomSummary = {
        code: rec.code,
        name: rec.name,
        authorUid: myUid,
        authorHandle: myHandle,
        payload: rec.payload,
        totalAttempts: 0,
        totalClears: 0,
        clearRate: 0,
        createdAt: rec.createdAt,
        isFeatured: false,
      };
      map.set(key, applyLocalStats(base));
    }

    return sortCommunitySummaries([...map.values()], sort, limit);
  }

  async getDailyRoom(dateIso: string): Promise<CommunityRoomSummary | null> {
    return applyLocalStats(pickDeterministicDailyRoom(dateIso));
  }

  async reportRoom(req: ReportRoomRequest): Promise<void> {
    const cleanCode = req.roomCode.trim().replace(/^#/, '').toUpperCase();
    if (!cleanCode) return;
    markRoomReported(cleanCode);
  }
}

class LocalRunRepository implements RunRepository {
  private auth: AuthService;

  constructor(auth: AuthService) {
    this.auth = auth;
  }

  private readAll(): Record<string, HumanRunRecord[]> {
    const raw = getPlatformBridge().getStorage(RUNS_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, HumanRunRecord[]>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeAll(map: Record<string, HumanRunRecord[]>): void {
    getPlatformBridge().setStorage(RUNS_KEY, JSON.stringify(map));
  }

  async submitRun(req: SubmitRunRequest): Promise<HumanRunRecord> {
    const user = await this.auth.ensureSignedIn();
    const code = req.roomCode.replace(/^#/, '').toUpperCase();
    const record: HumanRunRecord = {
      id: `run-${Date.now()}-${randomHex(4)}`,
      roomCode: code,
      playerUid: user.uid,
      playerHandle: user.handle,
      outcome: req.outcome,
      deathCause: req.deathCause,
      deathX: Math.round(req.deathX),
      deathY: Math.round(req.deathY),
      ticks: req.ticks,
      inputsRle: encodeReplayInputs(req.inputs),
      createdAt: Date.now(),
    };

    const all = this.readAll();
    const list = all[code] ?? [];
    list.unshift(record);
    all[code] = list.slice(0, MAX_RUNS_PER_ROOM);
    this.writeAll(all);
    recordCommunityRunStats(code, req.outcome);
    return record;
  }

  async getRecentRuns(roomCode: string, limit = MAX_RUNS_PER_ROOM): Promise<HumanRunRecord[]> {
    const code = roomCode.replace(/^#/, '').toUpperCase();
    const all = this.readAll();
    return (all[code] ?? []).slice(0, limit);
  }
}

class LocalProgressRepository implements ProgressRepository {
  private readDetails(): Record<string, RoomProgressRecord> {
    const raw = getPlatformBridge().getStorage(PROGRESS_DETAIL_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, RoomProgressRecord>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeDetails(map: Record<string, RoomProgressRecord>): void {
    getPlatformBridge().setStorage(PROGRESS_DETAIL_KEY, JSON.stringify(map));
  }

  getClearedRoomIds(): Set<string> {
    return loadClearedBootcampIds();
  }

  getProgress(roomId: string): RoomProgressRecord | null {
    return this.readDetails()[roomId] ?? null;
  }

  async recordClear(roomId: string, ticks: number, deaths: number): Promise<Set<string>> {
    const cleared = markBootcampCleared(roomId);
    const details = this.readDetails();
    const prev = details[roomId];
    details[roomId] = {
      roomId,
      cleared: true,
      bestTicks:
        prev?.bestTicks !== undefined ? Math.min(prev.bestTicks, ticks) : ticks,
      totalDeaths: (prev?.totalDeaths ?? 0) + deaths,
      updatedAt: Date.now(),
    };
    this.writeDetails(details);
    return cleared;
  }

  async syncAll(): Promise<Set<string>> {
    return this.getClearedRoomIds();
  }
}

export function createLocalBackendServices(): BackendServices {
  const auth = new LocalAuthService();
  return {
    name: 'local',
    isCloudEnabled: false,
    auth,
    content: new LocalContentRepository(),
    rooms: new LocalRoomRepository(auth),
    runs: new LocalRunRepository(auth),
    progress: new LocalProgressRepository(),
  };
}

let activeServices: BackendServices = createLocalBackendServices();

export function getBackendServices(): BackendServices {
  return activeServices;
}

export function setBackendServices(services: BackendServices): void {
  activeServices = services;
}
