import { getPlatformBridge } from '../platform/bridge.ts';
import type {
  InboxCategory,
  InboxRoomRecord,
  RecordedRun,
  RoomData,
  TileType,
} from '../engine/types.ts';

const INBOX_KEY = 'rigged_inbox_v1';
const CLEARED_KEY = 'rigged_bootcamp_cleared_v1';
const SKIPPED_KEY = 'rigged_bootcamp_skipped_v1';
const LEVEL_STATS_KEY = 'rigged_level_stats_v1';
const PRO_UNLOCK_KEY = 'rigged_pro_unlocked_v1';
const VIRAL_UNLOCK_KEY = 'rigged_viral_unlock_shared_v1';
const DAILY_CLEARED_KEY = 'rigged_daily_cleared_v1';
const COMMUNITY_CLEARED_KEY = 'rigged_community_cleared_v1';
const COMMUNITY_STATS_KEY = 'rigged_community_stats_v1';
const REPORTED_ROOMS_KEY = 'rigged_reported_rooms_v1';

export interface CommunityRoomLocalStats {
  addedAttempts: number;
  addedClears: number;
}

export interface LevelBestStats {
  bestTicks: number;
  bestDeaths: number;
  /** Locked-in blind first-clear time (ticks at 60Hz); never overwritten by replays. */
  firstClearTicks?: number;
  /** Locked-in blind first-clear death count; never overwritten by replays. */
  firstClearDeaths?: number;
}

export function loadInboxRooms(): InboxRoomRecord[] {
  const raw = getPlatformBridge().getStorage(INBOX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as InboxRoomRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInboxRooms(rooms: InboxRoomRecord[]): void {
  // Keep latest 20 rooms so localStorage stays lean
  const trimmed = rooms.slice(0, 20);
  getPlatformBridge().setStorage(INBOX_KEY, JSON.stringify(trimmed));
}

export function upsertInboxRoom(params: {
  code: string;
  name: string;
  payload: string;
  tiles: TileType[];
  runs?: RecordedRun[];
  trapped?: number;
  victims?: number;
  category?: InboxCategory;
  unread?: boolean;
  clearedByMe?: boolean;
  myBestDeaths?: number;
}): InboxRoomRecord {
  const existing = loadInboxRooms();
  const idx = existing.findIndex((r) => r.code === params.code);
  const prev = idx >= 0 ? existing[idx] : null;

  const hasNewActivity = (params.victims ?? 0) > 0;
  const resolvedUnread =
    params.unread !== undefined
      ? params.unread
      : !prev
        ? true
        : hasNewActivity
          ? true
          : Boolean(prev.unread);

  const updated: InboxRoomRecord = {
    code: params.code,
    name: params.name,
    payload: params.payload,
    tiles: [...params.tiles],
    createdAt: prev?.createdAt ?? Date.now(),
    totalVictims: (prev?.totalVictims ?? 0) + (params.victims ?? 0),
    totalTrapped: (prev?.totalTrapped ?? 0) + (params.trapped ?? 0),
    lastFailReel: params.runs ?? prev?.lastFailReel ?? [],
    category: params.category ?? prev?.category ?? 'build',
    unread: resolvedUnread,
    clearedByMe: params.clearedByMe ?? prev?.clearedByMe,
    myBestDeaths:
      params.myBestDeaths !== undefined
        ? prev?.myBestDeaths !== undefined
          ? Math.min(prev.myBestDeaths, params.myBestDeaths)
          : params.myBestDeaths
        : prev?.myBestDeaths,
  };

  const next = existing.filter((r) => r.code !== params.code);
  next.unshift(updated);
  saveInboxRooms(next);
  return updated;
}

export function isOwnPublishedRoom(code?: string): boolean {
  if (!code) return false;
  const clean = code.replace(/^#/, '').toUpperCase();
  return loadInboxRooms().some(
    (r) => r.code.toUpperCase() === clean && (r.category ?? 'build') === 'build',
  );
}

export function recordIncomingChallenge(
  room: RoomData,
  payload: string,
  markUnread = true,
): InboxRoomRecord | null {
  const code = room.code;
  if (!code) return null;
  const existing = loadInboxRooms();
  const prev = existing.find((r) => r.code === code);
  // Don't reclassify one of the user's own published builds as an incoming challenge
  if (prev && (prev.category ?? 'build') === 'build') {
    return prev;
  }
  return upsertInboxRoom({
    code,
    name: room.name,
    payload,
    tiles: [...room.tiles],
    category: 'challenge',
    unread: markUnread ? true : Boolean(prev?.unread),
  });
}

export function getUnreadInboxCount(category?: InboxCategory): number {
  return loadInboxRooms().filter((r) => {
    if (!r.unread) return false;
    if (category && (r.category ?? 'build') !== category) return false;
    return true;
  }).length;
}

export function markInboxRoomRead(code: string): InboxRoomRecord[] {
  const rooms = loadInboxRooms();
  let changed = false;
  const next = rooms.map((r) => {
    if (r.code === code && r.unread) {
      changed = true;
      return { ...r, unread: false };
    }
    return r;
  });
  if (changed) saveInboxRooms(next);
  return next;
}

export function markInboxCategoryRead(category: InboxCategory): InboxRoomRecord[] {
  const rooms = loadInboxRooms();
  let changed = false;
  const next = rooms.map((r) => {
    if ((r.category ?? 'build') === category && r.unread) {
      changed = true;
      return { ...r, unread: false };
    }
    return r;
  });
  if (changed) saveInboxRooms(next);
  return next;
}

export function markChallengeCleared(code: string, deaths: number): InboxRoomRecord[] {
  const rooms = loadInboxRooms();
  let changed = false;
  const next = rooms.map((r) => {
    if (r.code === code) {
      changed = true;
      const bestDeaths =
        r.myBestDeaths !== undefined ? Math.min(r.myBestDeaths, deaths) : deaths;
      return { ...r, clearedByMe: true, myBestDeaths: bestDeaths, unread: false };
    }
    return r;
  });
  if (changed) saveInboxRooms(next);
  return next;
}

export function deleteInboxRoom(code: string): InboxRoomRecord[] {
  const next = loadInboxRooms().filter((r) => r.code !== code);
  saveInboxRooms(next);
  return next;
}

export function loadClearedBootcampIds(): Set<string> {
  const raw = getPlatformBridge().getStorage(CLEARED_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function markBootcampCleared(roomId: string): Set<string> {
  const set = loadClearedBootcampIds();
  set.add(roomId);
  getPlatformBridge().setStorage(CLEARED_KEY, JSON.stringify([...set]));
  return set;
}

export function clearClearedBootcampIds(): void {
  getPlatformBridge().removeStorage(CLEARED_KEY);
  getPlatformBridge().removeStorage(SKIPPED_KEY);
  getPlatformBridge().removeStorage(LEVEL_STATS_KEY);
}

export function loadSkippedBootcampIds(): Set<string> {
  const raw = getPlatformBridge().getStorage(SKIPPED_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function markBootcampSkipped(roomId: string): Set<string> {
  const set = loadSkippedBootcampIds();
  set.add(roomId);
  getPlatformBridge().setStorage(SKIPPED_KEY, JSON.stringify([...set]));
  return set;
}

export function loadAllLevelStats(): Record<string, LevelBestStats> {
  const raw = getPlatformBridge().getStorage(LEVEL_STATS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, LevelBestStats>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordLevelBestStats(
  roomId: string,
  ticks: number,
  deaths: number,
): LevelBestStats {
  const all = loadAllLevelStats();
  const prev = all[roomId];
  const next: LevelBestStats = {
    bestTicks: prev ? Math.min(prev.bestTicks, ticks) : ticks,
    bestDeaths: prev ? Math.min(prev.bestDeaths, deaths) : deaths,
    firstClearTicks: prev ? (prev.firstClearTicks ?? prev.bestTicks) : ticks,
    firstClearDeaths: prev ? (prev.firstClearDeaths ?? prev.bestDeaths) : deaths,
  };
  all[roomId] = next;
  getPlatformBridge().setStorage(LEVEL_STATS_KEY, JSON.stringify(all));
  return next;
}

export function isProPackUnlocked(): boolean {
  return getPlatformBridge().getStorage(PRO_UNLOCK_KEY) === '1';
}

export function setProPackUnlocked(unlocked: boolean): void {
  if (unlocked) {
    getPlatformBridge().setStorage(PRO_UNLOCK_KEY, '1');
  } else {
    getPlatformBridge().removeStorage(PRO_UNLOCK_KEY);
  }
}

export function hasSharedViralChallenge(): boolean {
  return getPlatformBridge().getStorage(VIRAL_UNLOCK_KEY) === '1';
}

export function markViralChallengeShared(): void {
  getPlatformBridge().setStorage(VIRAL_UNLOCK_KEY, '1');
  setProPackUnlocked(true);
}

export function loadClearedDailyDates(): Set<string> {
  const raw = getPlatformBridge().getStorage(DAILY_CLEARED_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function isDailyRoomCleared(dateIso: string): boolean {
  return loadClearedDailyDates().has(dateIso);
}

export function markDailyRoomCleared(dateIso: string): void {
  const dates = [...loadClearedDailyDates()];
  if (!dates.includes(dateIso)) {
    dates.unshift(dateIso);
  }
  getPlatformBridge().setStorage(DAILY_CLEARED_KEY, JSON.stringify(dates.slice(0, 30)));
}

export function loadClearedCommunityCodes(): Set<string> {
  const raw = getPlatformBridge().getStorage(COMMUNITY_CLEARED_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed.map((c) => c.toUpperCase()) : []);
  } catch {
    return new Set();
  }
}

export function isCommunityRoomCleared(code: string): boolean {
  return loadClearedCommunityCodes().has(code.trim().replace(/^#/, '').toUpperCase());
}

export function markCommunityRoomCleared(code: string): void {
  const clean = code.trim().replace(/^#/, '').toUpperCase();
  if (!clean) return;
  const list = [...loadClearedCommunityCodes()];
  if (!list.includes(clean)) {
    list.unshift(clean);
  }
  getPlatformBridge().setStorage(COMMUNITY_CLEARED_KEY, JSON.stringify(list.slice(0, 200)));
}

export function loadReportedRoomCodes(): Set<string> {
  const raw = getPlatformBridge().getStorage(REPORTED_ROOMS_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed.map((c) => c.toUpperCase()) : []);
  } catch {
    return new Set();
  }
}

export function markRoomReported(code: string): void {
  const clean = code.trim().replace(/^#/, '').toUpperCase();
  if (!clean) return;
  const list = [...loadReportedRoomCodes()];
  if (!list.includes(clean)) {
    list.unshift(clean);
  }
  getPlatformBridge().setStorage(REPORTED_ROOMS_KEY, JSON.stringify(list.slice(0, 200)));
}

export function loadCommunityStatsCache(): Record<string, CommunityRoomLocalStats> {
  const raw = getPlatformBridge().getStorage(COMMUNITY_STATS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, CommunityRoomLocalStats>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordCommunityRunStats(
  roomCode: string,
  outcome: 'dead' | 'won',
): CommunityRoomLocalStats {
  const clean = roomCode.trim().replace(/^#/, '').toUpperCase();
  const all = loadCommunityStatsCache();
  const prev = all[clean] ?? { addedAttempts: 0, addedClears: 0 };
  const next: CommunityRoomLocalStats = {
    addedAttempts: prev.addedAttempts + 1,
    addedClears: prev.addedClears + (outcome === 'won' ? 1 : 0),
  };
  all[clean] = next;
  getPlatformBridge().setStorage(COMMUNITY_STATS_KEY, JSON.stringify(all));
  return next;
}
