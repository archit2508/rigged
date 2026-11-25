import type {
  DeathCause,
  InboxRoomRecord,
  RoomData,
  RoomEvent,
  TileType,
} from '../engine/types.ts';
import type { BuilderStarterTemplate } from '../levels/bootcamp.ts';

export interface UserProfile {
  uid: string;
  handle: string;
  displayName: string;
  avatarColor: string;
  isAnonymous: boolean;
  email?: string;
}

export interface SerializedOfficialRoom {
  id: string;
  name: string;
  subtitle?: string;
  payloadV2?: string;
  asciiRows?: string[];
  cols?: number;
  rows?: number;
  events?: RoomEvent[];
  isFreeTeaser?: boolean;
  teaserClearRate?: string;
  cardArtSvg?: string;
  cardArtUrl?: string;
}

export interface SerializedLevelPack {
  slug: string;
  title: string;
  subtitle?: string;
  tier?: 'free' | 'pro';
  accent?: string;
  version: number;
  isActive: boolean;
  sortOrder: number;
  rooms: SerializedOfficialRoom[];
}

export interface SerializedStarterTemplate {
  name: string;
  payloadV2: string;
}

export interface RemoteContentSnapshot {
  packsVersion: number;
  packs: SerializedLevelPack[];
  builderStarters: SerializedStarterTemplate[];
  updatedAt: number;
}

export interface LevelPack {
  slug: string;
  title: string;
  subtitle?: string;
  tier?: 'free' | 'pro';
  accent?: string;
  version: number;
  isActive: boolean;
  sortOrder: number;
  rooms: RoomData[];
}

export interface ResolvedContentBundle {
  packsVersion: number;
  packs: LevelPack[];
  builderStarters: BuilderStarterTemplate[];
  updatedAt: number;
}

export interface RoomProgressRecord {
  roomId: string;
  cleared: boolean;
  bestTicks?: number;
  totalDeaths: number;
  updatedAt: number;
}

export interface PublishRoomRequest {
  name: string;
  tiles: TileType[];
  verifyInputs: number[];
  verifyTicks: number;
}

export interface PublishRoomResult {
  code: string;
  name: string;
  payload: string;
  verified: boolean;
  source: 'local' | 'cloud';
}

export type CommunitySort = 'featured' | 'hardest' | 'newest';

export interface CommunityRoomSummary {
  code: string;
  name: string;
  authorUid: string;
  authorHandle: string;
  payload: string;
  totalAttempts: number;
  totalClears: number;
  clearRate: number; // 0..100 integer
  createdAt: number;
  isFeatured?: boolean;
  dailyDate?: string; // e.g. "2026-11-22"
}

export interface HumanRunRecord {
  id: string;
  roomCode: string;
  playerUid: string;
  playerHandle: string;
  outcome: 'dead' | 'won';
  deathCause?: DeathCause;
  deathX: number;
  deathY: number;
  ticks: number;
  inputsRle: string;
  createdAt: number;
}

export interface SubmitRunRequest {
  roomCode: string;
  outcome: 'dead' | 'won';
  deathCause?: DeathCause;
  deathX: number;
  deathY: number;
  ticks: number;
  inputs: number[];
}

export interface AuthService {
  getCurrentUser(): UserProfile | null;
  ensureSignedIn(): Promise<UserProfile>;
  signInWithGoogle(): Promise<UserProfile>;
  signInWithEmail(email: string, password: string): Promise<UserProfile>;
  signUpWithEmail(email: string, password: string, displayName?: string): Promise<UserProfile>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
  onAuthStateChanged(listener: (user: UserProfile | null) => void): () => void;
}

export interface ContentRepository {
  fetchPacksVersion(): Promise<number | null>;
  fetchContentSnapshot(): Promise<RemoteContentSnapshot | null>;
}

export type ReportRoomReason = 'inappropriate_name' | 'offensive_art' | 'spam' | 'other';

export interface ReportRoomRequest {
  roomCode: string;
  roomName?: string;
  authorHandle?: string;
  reason: ReportRoomReason;
  details?: string;
}

export interface RoomRepository {
  publishVerifiedRoom(req: PublishRoomRequest): Promise<PublishRoomResult>;
  getRoomByCode(code: string): Promise<RoomData | null>;
  listMyPublishedRooms(): Promise<InboxRoomRecord[]>;
  deleteMyRoom(code: string): Promise<void>;
  listCommunityRooms(sort: CommunitySort, limit?: number): Promise<CommunityRoomSummary[]>;
  getDailyRoom(dateIso: string): Promise<CommunityRoomSummary | null>;
  reportRoom(req: ReportRoomRequest): Promise<void>;
}

export interface RunRepository {
  submitRun(req: SubmitRunRequest): Promise<HumanRunRecord>;
  getRecentRuns(roomCode: string, limit?: number): Promise<HumanRunRecord[]>;
}

export interface ProgressRepository {
  getClearedRoomIds(): Set<string>;
  getProgress(roomId: string): RoomProgressRecord | null;
  recordClear(roomId: string, ticks: number, deaths: number): Promise<Set<string>>;
  syncAll(): Promise<Set<string>>;
}

export interface BackendServices {
  readonly name: string;
  readonly isCloudEnabled: boolean;
  readonly auth: AuthService;
  readonly content: ContentRepository;
  readonly rooms: RoomRepository;
  readonly runs: RunRepository;
  readonly progress: ProgressRepository;
}
