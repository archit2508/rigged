import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  sendEmailVerification,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit as fsLimit,
  orderBy,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import type { InboxRoomRecord, RoomData } from '../engine/types.ts';
import {
  computeRoomCode,
  decodeRoomPayload,
  encodeRoomPayload,
  parseImportedRoomInput,
} from '../levels/codec.ts';
import { encodeReplayInputs } from '../levels/replayCodec.ts';
import {
  deleteInboxRoom,
  loadClearedBootcampIds,
  loadInboxRooms,
  markBootcampCleared,
  upsertInboxRoom,
} from '../storage/inbox.ts';
import { getPlatformBridge } from '../platform/bridge.ts';
import type { FirebaseEnvConfig } from './firebaseConfig.ts';
import type {
  AuthService,
  BackendServices,
  ContentRepository,
  HumanRunRecord,
  ProgressRepository,
  PublishRoomRequest,
  PublishRoomResult,
  RemoteContentSnapshot,
  RoomProgressRecord,
  RoomRepository,
  RunRepository,
  SerializedLevelPack,
  SerializedStarterTemplate,
  SubmitRunRequest,
  UserProfile,
} from './types.ts';

const PROGRESS_DETAIL_KEY = 'rigged_progress_detail_v1';
const AVATAR_COLORS = ['#f95738', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4'];

function colorForUid(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function handleForUser(user: User): string {
  if (user.displayName && user.displayName.trim().length > 0) {
    return user.displayName.trim().slice(0, 18);
  }
  if (user.email) {
    return user.email.split('@')[0].slice(0, 18);
  }
  return `Guest-${user.uid.slice(0, 4).toUpperCase()}`;
}

function toUserProfile(user: User): UserProfile {
  const handle = handleForUser(user);
  return {
    uid: user.uid,
    handle,
    displayName: user.displayName?.trim() || handle,
    avatarColor: colorForUid(user.uid),
    isAnonymous: user.isAnonymous,
    email: user.email ?? undefined,
  };
}

class FirebaseAuthService implements AuthService {
  private auth: Auth;
  private db: Firestore;
  private current: UserProfile | null = null;
  private listeners = new Set<(user: UserProfile | null) => void>();

  constructor(auth: Auth, db: Firestore) {
    this.auth = auth;
    this.db = db;
    firebaseOnAuthStateChanged(this.auth, (fbUser) => {
      this.current = fbUser ? toUserProfile(fbUser) : null;
      if (this.current) {
        void this.syncProfileDoc(this.current);
      }
      for (const l of this.listeners) l(this.current);
    });
  }

  private async syncProfileDoc(profile: UserProfile): Promise<void> {
    try {
      await setDoc(
        doc(this.db, 'users', profile.uid),
        {
          uid: profile.uid,
          handle: profile.handle,
          displayName: profile.displayName,
          email: profile.email ?? null,
          avatarColor: profile.avatarColor,
          isAnonymous: profile.isAnonymous,
          updatedAt: Date.now(),
        },
        { merge: true },
      );
    } catch {
      // Offline or rules blocked -> ignore silently
    }
  }

  getCurrentUser(): UserProfile | null {
    if (this.auth.currentUser) {
      this.current = toUserProfile(this.auth.currentUser);
    }
    return this.current;
  }

  async ensureSignedIn(): Promise<UserProfile> {
    if (this.auth.currentUser) {
      const profile = toUserProfile(this.auth.currentUser);
      this.current = profile;
      return profile;
    }
    const cred = await signInAnonymously(this.auth);
    const profile = toUserProfile(cred.user);
    this.current = profile;
    void this.syncProfileDoc(profile);
    return profile;
  }

  async signInWithGoogle(): Promise<UserProfile> {
    const provider = new GoogleAuthProvider();
    let user: User;
    if (this.auth.currentUser?.isAnonymous) {
      try {
        const linked = await linkWithPopup(this.auth.currentUser, provider);
        user = linked.user;
      } catch {
        // Account already exists -> sign in directly
        const signed = await signInWithPopup(this.auth, provider);
        user = signed.user;
      }
    } else {
      const signed = await signInWithPopup(this.auth, provider);
      user = signed.user;
    }
    const profile = toUserProfile(user);
    this.current = profile;
    await this.syncProfileDoc(profile);
    return profile;
  }

  async signInWithEmail(email: string, password: string): Promise<UserProfile> {
    const cred = await signInWithEmailAndPassword(this.auth, email.trim(), password);
    const profile = toUserProfile(cred.user);
    this.current = profile;
    await this.syncProfileDoc(profile);
    return profile;
  }

  async signUpWithEmail(
    email: string,
    password: string,
    displayName?: string,
  ): Promise<UserProfile> {
    const cleanEmail = email.trim();
    let user: User;
    if (this.auth.currentUser?.isAnonymous) {
      try {
        const emailCred = EmailAuthProvider.credential(cleanEmail, password);
        const linked = await linkWithCredential(this.auth.currentUser, emailCred);
        user = linked.user;
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        // If anonymous session can't be linked (stale session / already linked), create a fresh email account
        if (code === 'auth/provider-already-linked' || code === 'auth/requires-recent-login') {
          const created = await createUserWithEmailAndPassword(this.auth, cleanEmail, password);
          user = created.user;
        } else {
          throw err;
        }
      }
    } else {
      const created = await createUserWithEmailAndPassword(this.auth, cleanEmail, password);
      user = created.user;
    }
    if (displayName && displayName.trim()) {
      await updateProfile(user, { displayName: displayName.trim().slice(0, 18) });
    }
    void sendEmailVerification(user).catch(() => undefined);
    const profile = toUserProfile(user);
    this.current = profile;
    await this.syncProfileDoc(profile);
    return profile;
  }

  async signOut(): Promise<void> {
    await firebaseSignOut(this.auth);
    this.current = null;
  }

  onAuthStateChanged(listener: (user: UserProfile | null) => void): () => void {
    this.listeners.add(listener);
    listener(this.getCurrentUser());
    return () => {
      this.listeners.delete(listener);
    };
  }
}

class FirebaseContentRepository implements ContentRepository {
  private db: Firestore;

  constructor(db: Firestore) {
    this.db = db;
  }

  async fetchPacksVersion(): Promise<number | null> {
    const snap = await getDoc(doc(this.db, 'appConfig', 'game'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data.packsVersion === 'number' ? data.packsVersion : null;
  }

  async fetchContentSnapshot(): Promise<RemoteContentSnapshot | null> {
    const cfgSnap = await getDoc(doc(this.db, 'appConfig', 'game'));
    if (!cfgSnap.exists()) return null;
    const cfg = cfgSnap.data();
    const packsVersion = typeof cfg.packsVersion === 'number' ? cfg.packsVersion : 1;
    const builderStarters = Array.isArray(cfg.builderStarters)
      ? (cfg.builderStarters as SerializedStarterTemplate[])
      : [];

    const packsSnap = await getDocs(
      query(collection(this.db, 'levelPacks'), where('isActive', '==', true)),
    );
    const packs: SerializedLevelPack[] = [];
    packsSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (Array.isArray(d.rooms) && d.rooms.length > 0) {
        packs.push({
          slug: typeof d.slug === 'string' ? d.slug : docSnap.id,
          title: typeof d.title === 'string' ? d.title : docSnap.id,
          version: typeof d.version === 'number' ? d.version : packsVersion,
          isActive: d.isActive !== false,
          sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 0,
          rooms: d.rooms,
        });
      }
    });

    if (packs.length === 0) return null;
    return {
      packsVersion,
      packs,
      builderStarters,
      updatedAt: typeof cfg.updatedAt === 'number' ? cfg.updatedAt : Date.now(),
    };
  }
}

class FirebaseRoomRepository implements RoomRepository {
  private db: Firestore;
  private auth: AuthService;

  constructor(db: Firestore, auth: AuthService) {
    this.db = db;
    this.auth = auth;
  }

  async publishVerifiedRoom(req: PublishRoomRequest): Promise<PublishRoomResult> {
    const name = req.name.trim().slice(0, 24) || 'My Evil Trap';
    const code = computeRoomCode(req.tiles);
    const payload = encodeRoomPayload(req.tiles, name);

    // Always write-through to local Inbox so creator has instant offline access
    upsertInboxRoom({ code, name, payload, tiles: [...req.tiles] });

    try {
      const user = await this.auth.ensureSignedIn();
      await setDoc(doc(this.db, 'rooms', code), {
        code,
        authorUid: user.uid,
        authorHandle: user.handle,
        name,
        payloadV2: payload,
        verified: true,
        verifyInputsRle: encodeReplayInputs(req.verifyInputs),
        verifyTicks: req.verifyTicks,
        playsCount: 0,
        clearsCount: 0,
        deathsCount: 0,
        status: 'active',
        createdAt: Date.now(),
      });
      return { code, name, payload, verified: true, source: 'cloud' };
    } catch {
      return { code, name, payload, verified: true, source: 'local' };
    }
  }

  async getRoomByCode(code: string): Promise<RoomData | null> {
    const clean = code.trim().replace(/^#/, '').toUpperCase();
    if (!clean) return null;

    // 1. Try Firestore O(1) lookup by #CODE
    try {
      const snap = await getDoc(doc(this.db, 'rooms', clean));
      if (snap.exists()) {
        const d = snap.data();
        if (typeof d.payloadV2 === 'string') {
          const decoded = decodeRoomPayload(d.payloadV2);
          if (decoded) {
            return {
              ...decoded,
              name: typeof d.name === 'string' && d.name ? d.name : decoded.name,
              subtitle: d.authorHandle ? `By ${d.authorHandle} • #${clean}` : `Challenge #${clean}`,
            };
          }
        }
      }
    } catch {
      // Offline fallback below
    }

    // 2. Fallback to local Inbox / raw payload
    const localMatch = loadInboxRooms().find((r) => r.code.toUpperCase() === clean);
    if (localMatch) return decodeRoomPayload(localMatch.payload);
    return parseImportedRoomInput(code);
  }

  async listMyPublishedRooms(): Promise<InboxRoomRecord[]> {
    const local = loadInboxRooms();
    try {
      const user = this.auth.getCurrentUser();
      if (!user) return local;
      const snap = await getDocs(
        query(
          collection(this.db, 'rooms'),
          where('authorUid', '==', user.uid),
          orderBy('createdAt', 'desc'),
          fsLimit(20),
        ),
      );
      const localMap = new Map(local.map((r) => [r.code, r]));
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.payloadV2 !== 'string' || typeof d.code !== 'string') return;
        const decoded = decodeRoomPayload(d.payloadV2);
        if (!decoded) return;
        const existing = localMap.get(d.code);
        upsertInboxRoom({
          code: d.code,
          name: typeof d.name === 'string' ? d.name : decoded.name,
          payload: d.payloadV2,
          tiles: decoded.tiles,
          category: 'build',
          unread: existing ? Boolean(existing.unread) : false,
        });
      });
      return loadInboxRooms();
    } catch {
      return local;
    }
  }

  async deleteMyRoom(code: string): Promise<void> {
    deleteInboxRoom(code);
    try {
      const clean = code.replace(/^#/, '').toUpperCase();
      await deleteDoc(doc(this.db, 'rooms', clean));
    } catch {
      // Ignore if offline or not yet uploaded
    }
  }
}

class FirebaseRunRepository implements RunRepository {
  private db: Firestore;
  private auth: AuthService;

  constructor(db: Firestore, auth: AuthService) {
    this.db = db;
    this.auth = auth;
  }

  async submitRun(req: SubmitRunRequest): Promise<HumanRunRecord> {
    const user = await this.auth.ensureSignedIn();
    const code = req.roomCode.replace(/^#/, '').toUpperCase();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record: HumanRunRecord = {
      id,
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
    await setDoc(doc(this.db, 'rooms', code, 'runs', id), record);
    return record;
  }

  async getRecentRuns(roomCode: string, limit = 20): Promise<HumanRunRecord[]> {
    const code = roomCode.replace(/^#/, '').toUpperCase();
    const snap = await getDocs(
      query(
        collection(this.db, 'rooms', code, 'runs'),
        orderBy('createdAt', 'desc'),
        fsLimit(limit),
      ),
    );
    const out: HumanRunRecord[] = [];
    snap.forEach((d) => out.push(d.data() as HumanRunRecord));
    return out;
  }
}

class FirebaseProgressRepository implements ProgressRepository {
  private db: Firestore;
  private auth: AuthService;

  constructor(db: Firestore, auth: AuthService) {
    this.db = db;
    this.auth = auth;
  }

  private readLocalDetails(): Record<string, RoomProgressRecord> {
    const raw = getPlatformBridge().getStorage(PROGRESS_DETAIL_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, RoomProgressRecord>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeLocalDetails(map: Record<string, RoomProgressRecord>): void {
    getPlatformBridge().setStorage(PROGRESS_DETAIL_KEY, JSON.stringify(map));
  }

  getClearedRoomIds(): Set<string> {
    return loadClearedBootcampIds();
  }

  getProgress(roomId: string): RoomProgressRecord | null {
    return this.readLocalDetails()[roomId] ?? null;
  }

  async recordClear(roomId: string, ticks: number, deaths: number): Promise<Set<string>> {
    const cleared = markBootcampCleared(roomId);
    const details = this.readLocalDetails();
    const prev = details[roomId];
    const next: RoomProgressRecord = {
      roomId,
      cleared: true,
      bestTicks: prev?.bestTicks !== undefined ? Math.min(prev.bestTicks, ticks) : ticks,
      totalDeaths: (prev?.totalDeaths ?? 0) + deaths,
      updatedAt: Date.now(),
    };
    details[roomId] = next;
    this.writeLocalDetails(details);

    try {
      const user = await this.auth.ensureSignedIn();
      await setDoc(doc(this.db, 'users', user.uid, 'progress', roomId), next, { merge: true });
    } catch {
      // Offline -> local cache retains progress cleanly
    }
    return cleared;
  }

  async syncAll(): Promise<Set<string>> {
    let cleared = this.getClearedRoomIds();
    try {
      const user = await this.auth.ensureSignedIn();
      const snap = await getDocs(collection(this.db, 'users', user.uid, 'progress'));
      const details = this.readLocalDetails();
      const cloudIds = new Set<string>();

      snap.forEach((docSnap) => {
        const d = docSnap.data() as RoomProgressRecord;
        const roomId = d.roomId || docSnap.id;
        if (d.cleared) {
          cloudIds.add(roomId);
          cleared = markBootcampCleared(roomId);
          const local = details[roomId];
          details[roomId] = {
            roomId,
            cleared: true,
            bestTicks:
              local?.bestTicks !== undefined && d.bestTicks !== undefined
                ? Math.min(local.bestTicks, d.bestTicks)
                : d.bestTicks ?? local?.bestTicks,
            totalDeaths: Math.max(local?.totalDeaths ?? 0, d.totalDeaths ?? 0),
            updatedAt: Math.max(local?.updatedAt ?? 0, d.updatedAt ?? 0),
          };
        }
      });

      // Push any locally cleared rooms that don't exist in cloud yet (e.g. offline clears or guest upgrade)
      for (const localId of cleared) {
        if (!cloudIds.has(localId)) {
          const localRec: RoomProgressRecord = details[localId] ?? {
            roomId: localId,
            cleared: true,
            totalDeaths: 0,
            updatedAt: Date.now(),
          };
          details[localId] = localRec;
          await setDoc(doc(this.db, 'users', user.uid, 'progress', localId), localRec, {
            merge: true,
          });
        }
      }

      this.writeLocalDetails(details);
    } catch {
      // Offline -> return local clears
    }
    return cleared;
  }
}

let emulatorConnected = false;

export function createFirebaseBackendServices(config: FirebaseEnvConfig): BackendServices {
  const existing = getApps();
  const app: FirebaseApp =
    existing.length > 0
      ? existing[0]
      : initializeApp({
          apiKey: config.apiKey,
          authDomain: config.authDomain,
          projectId: config.projectId,
          storageBucket: config.storageBucket,
          messagingSenderId: config.messagingSenderId,
          appId: config.appId,
        });

  const fbAuth = getAuth(app);
  const db = getFirestore(app);

  if (config.useEmulator && !emulatorConnected) {
    emulatorConnected = true;
    connectAuthEmulator(fbAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  const auth = new FirebaseAuthService(fbAuth, db);
  return {
    name: 'firebase',
    isCloudEnabled: true,
    auth,
    content: new FirebaseContentRepository(db),
    rooms: new FirebaseRoomRepository(db, auth),
    runs: new FirebaseRunRepository(db, auth),
    progress: new FirebaseProgressRepository(db, auth),
  };
}
