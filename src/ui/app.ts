import { soundEngine } from '../audio/sfx.ts';
import { RoomEditorState } from '../editor/editor.ts';
import {
  FAIL_REEL_TICKS,
  simulateBlindVictims,
  type FailReelSummary,
} from '../engine/bots.ts';
import { InputController, type TouchControlMode } from '../engine/input.ts';
import { GameRenderer, type GhostRenderFrame } from '../engine/renderer.ts';
import { Simulation, getDelayedSpikeDir, tileIndex } from '../engine/simulation.ts';
import {
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  HIT_STOP_TICKS,
  RESPAWN_TICKS,
  TILE_PALETTE,
  TILE_SIZE,
  Tile,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type DeathCause,
  type DeathSplat,
  type InboxCategory,
  type InboxRoomRecord,
  type RecordedRun,
  type RoomData,
  type TileType,
} from '../engine/types.ts';
import { ContentStore } from '../levels/contentStore.ts';
import {
  buildShareLinkOrCode,
  decodeRoomPayload,
  encodeRoomPayload,
  isShareableHttpUrl,
  parseImportedRoomInput,
} from '../levels/codec.ts';
import { getPlatformBridge } from '../platform/bridge.ts';
import { formatAuthError } from '../services/authErrors.ts';
import { getBackendServices } from '../services/localAdapter.ts';
import type { UserProfile } from '../services/types.ts';
import {
  clearClearedBootcampIds,
  deleteInboxRoom,
  getUnreadInboxCount,
  isProPackUnlocked,
  loadAllLevelStats,
  loadInboxRooms,
  markChallengeCleared,
  markInboxCategoryRead,
  markInboxRoomRead,
  recordIncomingChallenge,
  recordLevelBestStats,
  setProPackUnlocked,
  upsertInboxRoom,
} from '../storage/inbox.ts';
import {
  GuideDemoPlayer,
  HOWTO_SLIDES,
  HomeAttractPlayer,
  TRAP_GUIDE_ITEMS,
  type GuideSlideIndex,
  type GuideTab,
} from './guide.ts';

type AppMode = 'splash' | 'play' | 'verify' | 'editor' | 'failreel';

const GHOST_COLORS = ['#3b82f6', '#a855f7', '#06b6d4'];
const SPLAT_COLORS = ['#dc2626', '#ef4444', '#b91c1c', '#e11d48'];
const ONBOARDED_KEY = 'rigged_onboarded_v1';
const TIP_FIRST_DEATH_KEY = 'rigged_tip_first_death_v1';
const SAVE_PROGRESS_PROMPT_KEY = 'rigged_save_prompt_seen_v1';
const SAVE_PROGRESS_MILESTONE = 4;

export class RiggedApp {
  private root: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private renderer!: GameRenderer;
  private input: InputController;
  private contentStore: ContentStore;
  private editor: RoomEditorState;

  private mode: AppMode = 'splash';
  private bootcampIndex = 0;
  private activeRoom: RoomData;
  private isChallengeUrlRoom = false;
  private pendingChallengeRoom: RoomData | null = null;

  private sim: Simulation;
  private currentInputs: number[] = [];
  private failedRuns: RecordedRun[] = [];
  private ghostSims: Simulation[] = [];
  private showGhosts = true;

  private splats: DeathSplat[] = [];
  private smearedAnvils = new Set<string>();
  private activeCheckpoint: { col: number; row: number } | null = null;
  private activatedCheckpoints = new Set<string>();
  private deathsInRoom = 0;
  private hitStopCountdown = 0;
  private pendingDeathBurst: { x: number; y: number; cause: DeathCause } | null = null;
  private respawnCountdown = 0;
  private winDelayCountdown = 0;
  private xrayActive = false;
  private xrayUnlocking = false;

  // Fail-Reel state (Mode C)
  private failReelRoom: RoomData | null = null;
  private failReelRecord: InboxRoomRecord | null = null;
  private failReelRuns: RecordedRun[] = [];
  private failReelSims: Simulation[] = [];
  private failReelTick = 0;
  private failReelBanner = '';
  private failReelFinalBanner = '';
  private failReelFinishedHold = 0;
  private failReelSplats: DeathSplat[] = [];
  private failReelSeed = 0;

  // Published modal state
  private lastPublished: {
    code: string;
    name: string;
    payload: string;
    shareValue: string;
    isUrl: boolean;
    room: RoomData;
  } | null = null;

  // Layout & UI state
  private shortsFrame = false;
  private touchControlsVisible = false;
  private inboxOpen = false;
  private activeInboxTab: InboxCategory = 'build';
  private pauseOpen = false;
  private guideOpen = false;
  private guideAllowTraps = false;
  private guideOpenedFromHome = false;
  private guideTab: GuideTab = 'howto';
  private guideSlide: GuideSlideIndex = 0;
  private guideTrapIndex = 0;
  private guidePlayer!: GuideDemoPlayer;
  private homeAttract!: HomeAttractPlayer;
  private layoutPickerOpen = false;
  private layoutPickerFromHome = false;
  private pendingLayoutIndex = 0;
  private levelsOpen = false;
  private activeChapterSlug = 'bootcamp';
  private proModalOpen = false;
  private settingsOpen = false;
  private accountOpen = false;
  private accountBusy = false;
  private accountPromptMode: 'standard' | 'milestone' = 'standard';
  private pendingNextRoomIndex: number | null = null;
  private authFormMode: 'signin' | 'signup' = 'signin';
  private currentUser: UserProfile | null = null;
  private firstDeathTipShown = false;
  private clearedBootcampIds: Set<string>;
  private toastTimer = 0;

  // Painting pointer tracking in Editor
  private isPainting = false;
  private paintTile: TileType = Tile.SOLID;
  private activePaintPointerId: number | null = null;

  // Fixed-timestep loop state
  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private resizeObserver: ResizeObserver | null = null;
  private lastDeathsText = '';
  private lastTimerText = '';

  // Cached HUD DOM elements
  private els!: {
    shell: HTMLElement;
    roomLabel: HTMLElement;
    roomSubtitle: HTMLElement;
    deathsVal: HTMLElement;
    timerVal: HTMLElement;
    mobileHudLeft: HTMLElement;
    mobileHudRight: HTMLElement;
    mobileRoomPill: HTMLElement;
    mobileDeathsVal: HTMLElement;
    mobileTimerVal: HTMLElement;
    btnMobilePrev: HTMLButtonElement;
    btnMobileNext: HTMLButtonElement;
    btnMobileRestart: HTMLButtonElement;
    btnMobilePause: HTMLButtonElement;
    pauseModal: HTMLElement;
    pauseRoomLabel: HTMLElement;
    btnPauseResume: HTMLButtonElement;
    btnPauseRestart: HTMLButtonElement;
    btnPauseLevels: HTMLButtonElement;
    btnPauseHowTo: HTMLButtonElement;
    btnPauseTouchMode: HTMLButtonElement;
    btnPauseGhosts: HTMLButtonElement;
    btnPauseSound: HTMLButtonElement;
    btnPauseHome: HTMLButtonElement;
    btnBuild: HTMLButtonElement;
    btnShorts: HTMLButtonElement;
    btnSound: HTMLButtonElement;
    btnGhosts: HTMLButtonElement;
    btnPadToggle: HTMLButtonElement;
    btnPause: HTMLButtonElement;
    challengeBanner: HTMLElement;
    verifyBar: HTMLElement;
    xrayBar: HTMLElement;
    btnXray: HTMLButtonElement;
    editorDock: HTMLElement;
    editorCoach: HTMLElement;
    paletteGrid: HTMLElement;
    editorHint: HTMLElement;
    editorNameInput: HTMLInputElement;
    btnEditorHome: HTMLButtonElement;
    btnEditorLayout: HTMLButtonElement;
    layoutPickerModal: HTMLElement;
    layoutPickerTitle: HTMLElement;
    layoutPickerGrid: HTMLElement;
    btnConfirmLayout: HTMLButtonElement;
    guideModal: HTMLElement;
    guideTabsWrap: HTMLElement;
    guideCanvas: HTMLCanvasElement;
    guideTabHowTo: HTMLButtonElement;
    guideTabTraps: HTMLButtonElement;
    guideHowToPanel: HTMLElement;
    guideTrapsPanel: HTMLElement;
    guideEyebrow: HTMLElement;
    guideTitle: HTMLElement;
    guideBody: HTMLElement;
    guideBullets: HTMLElement;
    guideControlsStrip: HTMLElement;
    guideDots: HTMLElement;
    btnGuidePrev: HTMLButtonElement;
    btnGuideNext: HTMLButtonElement;
    btnGuidePlay: HTMLButtonElement;
    btnGuideTrapsClose: HTMLButtonElement;
    trapChipsGrid: HTMLElement;
    trapTagline: HTMLElement;
    trapDetail: HTMLElement;
    failReelDock: HTMLElement;
    btnReelCopy: HTMLButtonElement;
    btnReelShorts: HTMLButtonElement;
    touchDock: HTMLElement;
    classicPad: HTMLElement;
    oneThumbPad: HTMLElement;
    oneThumbDirBadge: HTMLElement;
    btnModeClassic: HTMLButtonElement;
    btnModeOneThumb: HTMLButtonElement;
    publishModal: HTMLElement;
    publishCode: HTMLElement;
    publishUrlInput: HTMLInputElement;
    publishDesc: HTMLElement;
    btnCopyLink: HTMLButtonElement;
    bootcampCompleteModal: HTMLElement;
    bootcampCompleteStats: HTMLElement;
    importModal: HTMLElement;
    importCodeInput: HTMLTextAreaElement;
    importError: HTMLElement;
    inboxDrawer: HTMLElement;
    inboxList: HTMLElement;
    btnInboxTabChallenges: HTMLButtonElement;
    btnInboxTabBuilds: HTMLButtonElement;
    inboxChallengesBadge: HTMLElement;
    inboxBuildsBadge: HTMLElement;
    challengeWinBanner: HTMLElement;
    challengeWinText: HTMLElement;
    toast: HTMLElement;
    stageWrap: HTMLElement;
    btnPrevRoom: HTMLButtonElement;
    btnNextRoom: HTMLButtonElement;
    splashScreen: HTMLElement;
    homeAttractCanvas: HTMLCanvasElement;
    bootSplash: HTMLElement;
    splashEyebrow: HTMLElement;
    splashTagline: HTMLElement;
    btnSplashSettings: HTMLButtonElement;
    btnSplashLevels: HTMLButtonElement;
    levelsModal: HTMLElement;
    levelsProgressPill: HTMLElement;
    levelsChapterTabs: HTMLElement;
    levelsChapterDesc: HTMLElement;
    btnLevelsUnlockPro: HTMLButtonElement;
    levelsGrid: HTMLElement;
    proModal: HTMLElement;
    btnProToggle: HTMLButtonElement;
    btnProTeaser: HTMLButtonElement;
    settingsModal: HTMLElement;
    btnSettingsSound: HTMLButtonElement;
    settingsGuestSection: HTMLElement;
    btnSettingsSignIn: HTMLButtonElement;
    settingsSignedInSection: HTMLElement;
    settingsAccountName: HTMLElement;
    settingsAccountSub: HTMLElement;
    btnSettingsSignOut: HTMLButtonElement;
    accountModal: HTMLElement;
    accountEyebrow: HTMLElement;
    accountTitle: HTMLElement;
    accountDesc: HTMLElement;
    accountAvatar: HTMLElement;
    accountDisplayName: HTMLElement;
    accountSub: HTMLElement;
    accountStatusPill: HTMLElement;
    accountGuestSection: HTMLElement;
    accountOfflineNote: HTMLElement;
    accountCloudAuth: HTMLElement;
    accountSignedInSection: HTMLElement;
    btnAuthGoogle: HTMLButtonElement;
    btnAuthModeSignIn: HTMLButtonElement;
    btnAuthModeSignUp: HTMLButtonElement;
    accountEmailForm: HTMLFormElement;
    authNameInput: HTMLInputElement;
    authEmailInput: HTMLInputElement;
    authPasswordInput: HTMLInputElement;
    btnAuthEmailSubmit: HTMLButtonElement;
    btnAccountLater: HTMLButtonElement;
    btnAccountContinue: HTMLButtonElement;
    accountError: HTMLElement;
    accountSuccess: HTMLElement;
    btnAccountSync: HTMLButtonElement;
    btnAccountSignOut: HTMLButtonElement;
    btnSplashPlay: HTMLButtonElement;
    btnSplashHowTo: HTMLButtonElement;
    splashHowToBadge: HTMLElement;
    btnSplashBuild: HTMLButtonElement;
    btnSplashInbox: HTMLButtonElement;
    splashInboxBadge: HTMLElement;
    btnSplashLoad: HTMLButtonElement;
    btnSplashBootcampAlt: HTMLButtonElement;
  };

  constructor(root: HTMLElement) {
    this.root = root;
    this.input = new InputController();
    this.contentStore = new ContentStore();
    this.clearedBootcampIds = getBackendServices().progress.getClearedRoomIds();
    this.activeRoom = this.contentStore.getBootcampRooms()[0];
    this.editor = new RoomEditorState(undefined, () => this.contentStore.getBuilderStarters());
    this.sim = new Simulation(this.activeRoom);

    this.contentStore.subscribe(() => {
      this.renderLayoutPickerOptions();
      if (this.mode === 'splash') {
        this.syncSplashUI();
      }
    });

    this.touchControlsVisible =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

    const bridge = getPlatformBridge();
    this.firstDeathTipShown = bridge.getStorage(TIP_FIRST_DEATH_KEY) === '1';

    this.mountDOM();
    this.renderer = new GameRenderer(this.canvas);
    this.guidePlayer = new GuideDemoPlayer(this.els.guideCanvas);
    this.homeAttract = new HomeAttractPlayer(this.els.homeAttractCanvas);
    this.bindGlobalEvents();
    this.bindUIEvents();

    const urlRoom = this.tryLoadRoomFromUrl();
    if (urlRoom) {
      this.pendingChallengeRoom = urlRoom;
      recordIncomingChallenge(urlRoom, encodeRoomPayload(urlRoom.tiles, urlRoom.name), true);
    }

    this.updateInboxBadge();
    this.openSplash();
    this.playBootSplash();
    this.bootstrapServices();
    this.startLoop();
  }

  private bootstrapServices(): void {
    const services = getBackendServices();
    services.auth.onAuthStateChanged((user) => {
      const prevUid = this.currentUser?.uid;
      this.currentUser = user;
      this.syncAccountUI();
      if (user && user.uid !== prevUid) {
        void this.syncCloudUserData();
      }
    });
    void services.auth.ensureSignedIn().catch(() => undefined);
    void this.contentStore.refreshFromRemote(services.content).catch(() => undefined);
  }

  private async syncCloudUserData(): Promise<void> {
    const services = getBackendServices();
    try {
      const cleared = await services.progress.syncAll();
      this.clearedBootcampIds = cleared;
      await services.rooms.listMyPublishedRooms();
      this.updateInboxBadge();
      if (this.mode === 'splash') {
        this.syncSplashUI();
      }
      if (this.accountOpen) {
        this.syncAccountUI();
      }
    } catch {
      // Offline -> keep local state cleanly
    }
  }

  private getBootcampRooms(): readonly RoomData[] {
    return this.contentStore.getBootcampRooms();
  }

  private tryLoadRoomFromUrl(): RoomData | null {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('r');
      if (!raw) return null;
      return decodeRoomPayload(raw);
    } catch {
      return null;
    }
  }

  private mountDOM(): void {
    this.root.innerHTML = `
      <div class="app-shell" id="app-shell">
        <!-- 1.5s Branded Anvil-Drop Boot Splash (fades seamlessly from Android dark launch) -->
        <div class="boot-splash" id="boot-splash" aria-hidden="true">
          <div class="boot-splash-inner">
            <div class="boot-stamp">HurdleFair</div>
            <div class="boot-impact-line"></div>
            <div class="boot-sub">TRUST NOTHING.</div>
          </div>
        </div>

        <!-- Full-Screen Living Home / Title Screen (100vw × 100dvh) -->
        <section class="splash-screen hidden" id="splash-screen" aria-label="Welcome to HurdleFair">
          <div class="home-bg-stage" aria-hidden="true">
            <canvas id="home-attract-canvas" width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}"></canvas>
            <div class="home-scrim-top"></div>
            <div class="home-scrim-bottom"></div>
          </div>

          <div class="home-hud-overlay">
            <!-- Top Bar: Title Stamp (Center), Settings + Build/Inbox/Load Stack (Right) -->
            <div class="home-title-center">
              <span class="splash-eyebrow" id="splash-eyebrow">TRUST NOTHING.</span>
              <h1 class="splash-logo">HurdleFair</h1>
              <p class="splash-tagline hidden" id="splash-tagline"></p>
            </div>

            <nav class="home-top-right-stack" aria-label="Settings &amp; Room Tools">
              <button class="home-icon-pill home-settings-btn" id="btn-splash-settings" type="button" aria-label="Settings" title="Settings">⚙️</button>
              <button class="home-stack-btn" id="btn-splash-levels" type="button">
                <span class="stack-icon">🗺️</span>
                <span class="stack-label">LEVELS</span>
              </button>
              <button class="home-stack-btn" id="btn-splash-build" type="button">
                <span class="stack-icon">🛠️</span>
                <span class="stack-label">BUILD</span>
              </button>
              <button class="home-stack-btn" id="btn-splash-inbox" type="button">
                <span class="stack-icon">📬</span>
                <span class="stack-label">INBOX</span>
                <span class="badge hidden" id="splash-inbox-badge">0</span>
              </button>
              <button class="home-stack-btn" id="btn-splash-load" type="button">
                <span class="stack-icon">📥</span>
                <span class="stack-label">LOAD</span>
              </button>
            </nav>

            <!-- Bottom Action Bar: PLAY & HOW TO PLAY -->
            <div class="home-bottom-bar">
              <div class="home-bottom-ctas">
                <button class="splash-cta primary" id="btn-splash-play" type="button">▶ PLAY</button>
                <button class="splash-cta guide" id="btn-splash-howto" type="button">
                  <span>? HOW TO PLAY</span>
                  <span class="splash-new-tag hidden" id="splash-howto-badge">START HERE</span>
                </button>
              </div>
              <button class="splash-link-btn hidden" id="btn-splash-bootcamp-alt" type="button">Play Bootcamp instead →</button>
            </div>
          </div>
        </section>

        <!-- Mobile Landscape Floating Corner HUD Pills (zero layout height cost) -->
        <div class="mobile-hud-pill mobile-hud-left" id="mobile-hud-left">
          <button class="mobile-pill-arrow" id="btn-mobile-prev" aria-label="Previous level">◀</button>
          <span class="mobile-pill-room" id="mobile-room-pill">LEVEL 01</span>
          <button class="mobile-pill-arrow" id="btn-mobile-next" aria-label="Next level">▶</button>
          <span class="mobile-pill-sep">•</span>
          <span class="mobile-pill-stat">💀 <strong id="mobile-deaths">0</strong></span>
          <span class="mobile-pill-sep">•</span>
          <span class="mobile-pill-stat mobile-pill-timer"><strong id="mobile-timer">0.00s</strong></span>
        </div>
        <div class="mobile-hud-right" id="mobile-hud-right">
          <button class="mobile-pill-btn" id="btn-mobile-restart" aria-label="Restart room" title="Restart">↻</button>
          <button class="mobile-pill-btn" id="btn-mobile-pause" aria-label="Pause game" title="Pause">⏸</button>
        </div>

        <div class="device-frame" id="device-frame">
          <!-- Minimal Focused Top HUD (Desktop & Portrait) -->
          <header class="hud-bar">
            <div class="hud-left">
              <div class="brand-tag" title="HurdleFair — Troll-Room Platformer">HurdleFair</div>
              <div class="room-switcher">
                <button class="icon-btn mini" id="btn-prev-room" aria-label="Previous level" title="Previous Level">◀</button>
                <span class="hud-chip room-chip" id="hud-room">LEVEL 01</span>
                <button class="icon-btn mini" id="btn-next-room" aria-label="Next level" title="Next Level">▶</button>
              </div>
              <span class="hud-stat"><span class="stat-label">DEATHS</span> <strong id="hud-deaths">0</strong></span>
              <span class="hud-stat timer-stat"><strong id="hud-timer">0.00s</strong></span>
            </div>
            <div class="hud-right">
              <button class="hud-btn primary-accent hidden" id="btn-build" title="Return to Home Screen">HOME</button>
              <button class="hud-btn" id="btn-shorts" title="Toggle 9:16 Mobile / Shorts Frame">9:16</button>
              <button class="icon-btn" id="btn-ghosts" aria-label="Toggle Death Ghosts" title="Toggle Death Ghosts">👻</button>
              <button class="icon-btn" id="btn-pad-toggle" aria-label="Toggle Touch Controls" title="Toggle Touch Controls">🎮</button>
              <button class="icon-btn" id="btn-sound" aria-label="Toggle Sound" title="Toggle Sound">🔊</button>
              <button class="hud-btn pause-hud-btn" id="btn-pause" aria-label="Pause Game" title="Pause (Esc / P)">⏸</button>
            </div>
          </header>

          <!-- Contextual Banners -->
          <div class="context-banner challenge-banner hidden" id="challenge-banner">
            <span id="challenge-banner-text">CHALLENGE ROOM</span>
            <button class="banner-btn" id="btn-exit-challenge">Bootcamp</button>
          </div>

          <div class="context-banner verify-banner hidden" id="verify-bar">
            <span>VERIFY MODE — BEAT YOUR OWN ROOM TO PUBLISH</span>
            <button class="banner-btn" id="btn-back-edit">← Edit</button>
          </div>

          <div class="context-banner win-banner hidden" id="challenge-win-banner">
            <span id="challenge-win-text">CHALLENGE CLEARED!</span>
            <div class="banner-actions">
              <button class="banner-btn" id="btn-replay-challenge">Replay</button>
              <button class="banner-btn accent" id="btn-build-from-win">Build Trap</button>
            </div>
          </div>

          <!-- Playfield Stage -->
          <main class="stage-area">
            <div class="room-caption-row">
              <h1 class="room-title" id="room-subtitle">ROOM 01 — Just walk right.</h1>
              <div class="desktop-keys-hint">A/D or ←/→ Move · Space/W Jump · R Restart · Esc Pause</div>
            </div>

            <div class="stage-wrap" id="stage-wrap">
              <canvas id="game-canvas" width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}"></canvas>

              <!-- Mercy Escape Hatch (subtle non-intrusive pill after 6 deaths) -->
              <div class="xray-float hidden" id="xray-bar">
                <button class="xray-btn" id="btn-xray">👁️ Trap X-Ray (1 Run)</button>
              </div>
            </div>

            <!-- Mode B: 20-Second Room Builder Dock (bottom on desktop, right side-dock in mobile landscape) -->
            <section class="editor-dock hidden" id="editor-dock" aria-label="Room Builder">
              <div class="editor-coach" id="editor-coach">
                <span class="editor-coach-text"><strong>Quick Guide:</strong> 1. Pick a <span class="coach-lie">LIE</span> trap → 2. Click/drag grid → 3. Hit <strong>Verify &amp; Publish</strong>!</span>
                <div class="editor-coach-actions">
                  <button class="banner-btn" id="btn-coach-traps" type="button">? Trap Guide</button>
                </div>
              </div>
              <div class="editor-toolbar">
                <div class="editor-top-row">
                  <button class="tool-btn primary-accent editor-play-btn" id="btn-editor-home" title="Return to Home Screen">HOME</button>
                  <input
                    type="text"
                    id="editor-name-input"
                    class="editor-name-input"
                    maxlength="24"
                    value="My Evil Trap"
                    aria-label="Room Name"
                    placeholder="Trap room name..."
                  />
                </div>
                <div class="editor-actions">
                  <button class="tool-btn" id="btn-editor-undo" title="Undo last edit" aria-label="Undo"><span class="btn-icon">↶</span><span class="btn-text">Undo</span><span class="btn-short">Undo</span></button>
                  <button class="tool-btn" id="btn-editor-layout" title="Switch base layout" aria-label="Switch Layout"><span class="btn-icon">⊞</span><span class="btn-text">Layout</span><span class="btn-short">Layout</span></button>
                </div>
              </div>
              <div class="editor-palette-scroll">
                <div class="palette-grid" id="palette-grid"></div>
              </div>
              <div class="editor-hint" id="editor-hint">Click or drag on the 14×9 grid to paint. Use Erase to clear tiles.</div>
              <button class="tool-btn verify-cta editor-verify-cta" id="btn-verify-publish">Verify &amp; Publish ▶</button>
            </section>

            <!-- Mode C: Fail-Reel Playback Dock -->
            <section class="failreel-dock hidden" id="failreel-dock" aria-label="Fail-Reel Controls">
              <button class="tool-btn" id="btn-reel-replay">↻ Replay Reel</button>
              <button class="tool-btn verify-cta" id="btn-reel-more">💀 Run 6 More Victims</button>
              <button class="tool-btn" id="btn-reel-copy">📋 Copy Challenge Link</button>
              <button class="tool-btn" id="btn-reel-shorts" title="Toggle 9:16 Shorts Export Frame">9:16 Shorts</button>
              <button class="tool-btn" id="btn-reel-done">Done</button>
            </section>

            <!-- Responsive Multi-Touch Overlay -->
            <section class="touch-dock hidden" id="touch-dock" aria-label="Touch Controls">
              <div class="touch-mode-row">
                <div class="segmented" role="tablist" aria-label="Touch Control Mode">
                  <button class="seg-btn is-active" id="btn-mode-classic" role="tab">Classic Pad</button>
                  <button class="seg-btn" id="btn-mode-onethumb" role="tab">One-Thumb</button>
                </div>
                <button class="touch-restart-btn" id="btn-touch-restart" aria-label="Restart Room">↻ Restart</button>
              </div>

              <div class="classic-pad" id="classic-pad">
                <div class="dpad-group">
                  <button class="pad-btn dir-btn" id="pad-left" aria-label="Move Left">◀</button>
                  <button class="pad-btn dir-btn" id="pad-right" aria-label="Move Right">▶</button>
                </div>
                <button class="pad-btn jump-btn" id="pad-jump" aria-label="Jump">JUMP</button>
              </div>

              <div class="onethumb-pad hidden" id="onethumb-pad">
                <button class="pad-btn brake-btn" id="pad-brake">
                  <span class="pad-main">BRAKE / FLIP</span>
                  <span class="pad-sub" id="onethumb-dir-badge">AUTO-RUN ▶</span>
                </button>
                <button class="pad-btn onethumb-jump-btn" id="pad-onethumb-jump">
                  <span class="pad-main">TAP TO JUMP</span>
                  <span class="pad-sub">Hold for higher jump</span>
                </button>
              </div>
            </section>
          </main>
        </div>

        <!-- Gameplay Pause Modal (Desktop, Portrait & Mobile Landscape) -->
        <div class="modal-backdrop hidden" id="pause-modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <div class="modal-card pause-modal-card">
            <div class="guide-header">
              <div>
                <div class="modal-eyebrow" id="pause-room-label">ROOM 01</div>
                <h2 id="pause-title" class="modal-title">Paused</h2>
              </div>
              <button class="icon-btn" id="btn-close-pause" aria-label="Resume Game" type="button">✕</button>
            </div>

            <div class="pause-actions">
              <button class="splash-cta primary pause-primary-btn" id="btn-pause-resume" type="button">▶ RESUME</button>
              <div class="pause-mid-row">
                <button class="tool-btn pause-action-btn" id="btn-pause-restart" type="button">↻ Restart Level</button>
                <button class="tool-btn pause-action-btn" id="btn-pause-levels" type="button">🗺️ Levels</button>
              </div>
              <div class="pause-toggles">
                <button class="tool-btn pause-toggle-btn" id="btn-pause-howto" type="button">? How to Play</button>
                <button class="tool-btn pause-toggle-btn" id="btn-pause-ghosts" type="button">👻 Ghosts: ON</button>
                <button class="tool-btn pause-toggle-btn" id="btn-pause-sound" type="button">🔊 Sound: ON</button>
                <button class="tool-btn pause-toggle-btn" id="btn-pause-touch-mode" type="button">🎮 Classic Pad</button>
              </div>
              <button class="tool-btn pause-home-btn" id="btn-pause-home" type="button">🏠 Return to Home Screen</button>
            </div>
          </div>
        </div>

        <!-- Verified & Published Modal -->
        <div class="modal-backdrop hidden" id="publish-modal" role="dialog" aria-modal="true" aria-labelledby="publish-title">
          <div class="modal-card">
            <div class="modal-eyebrow">VERIFIED &amp; PUBLISHED</div>
            <h2 id="publish-title" class="modal-title">Trap Room Ready! <span class="code-pill" id="publish-code">#000000</span></h2>
            <p class="modal-desc" id="publish-desc">You proved it's beatable. Share this zero-server link or room code to wreck your friends—or unleash 6 victims right now.</p>

            <div class="share-row">
              <input type="text" readonly id="publish-url-input" class="share-url-input" aria-label="Shareable room link or code" />
              <button class="tool-btn" id="btn-copy-link">📋 Copy Link</button>
            </div>

            <button class="big-victim-cta" id="btn-run-victims">💀 Run 6 Blind Victims (Simulate Traffic)</button>

            <div class="modal-footer-btns">
              <button class="tool-btn" id="btn-play-published">▶ Play Challenge</button>
              <button class="tool-btn" id="btn-edit-published">✏️ Edit More</button>
              <button class="tool-btn" id="btn-close-publish">Close</button>
            </div>
          </div>
        </div>

        <!-- Bootcamp Complete Celebration Modal (End of Room 06) -->
        <div class="modal-backdrop hidden" id="bootcamp-complete-modal" role="dialog" aria-modal="true" aria-labelledby="bootcamp-complete-title">
          <div class="modal-card bootcamp-complete-card">
            <div class="modal-eyebrow">BOOTCAMP CLEARED • 6/6 ROOMS</div>
            <h2 id="bootcamp-complete-title" class="modal-title">🎉 You Survived HurdleFair!</h2>
            <p class="modal-desc" id="bootcamp-complete-stats">All 6 Double-Cross rooms defeated. Think you can build something even nastier?</p>
            <button class="big-victim-cta bootcamp-build-cta" id="btn-bootcamp-build" type="button">🛠️ Build Your Own Trap Room</button>
            <div class="bootcamp-complete-row">
              <button class="tool-btn" id="btn-bootcamp-replay" type="button">↻ Replay Bootcamp</button>
              <button class="tool-btn" id="btn-bootcamp-home" type="button">🏠 Home Screen</button>
            </div>
          </div>
        </div>

        <!-- Campaign Levels & Chapters Modal -->
        <div class="modal-backdrop hidden" id="levels-modal" role="dialog" aria-modal="true" aria-labelledby="levels-title">
          <div class="modal-card levels-modal-card">
            <div class="guide-header">
              <div class="levels-header-left">
                <div>
                  <div class="modal-eyebrow">CAMPAIGN CHAPTERS</div>
                  <h2 id="levels-title" class="modal-title">Levels</h2>
                </div>
                <span class="levels-progress-pill" id="levels-progress-pill">0 / 24 CLEARED</span>
              </div>
              <button class="icon-btn" id="btn-close-levels" aria-label="Close Levels" type="button">✕</button>
            </div>

            <div class="levels-chapter-tabs" id="levels-chapter-tabs" role="tablist" aria-label="Campaign Chapters"></div>

            <div class="levels-chapter-bar">
              <span class="levels-chapter-desc" id="levels-chapter-desc">Classic 1-screen lies</span>
              <button class="tool-btn pro-cta-pill hidden" id="btn-levels-unlock-pro" type="button">🔒 Unlock Devil Pack</button>
            </div>

            <div class="levels-grid" id="levels-grid"></div>
          </div>
        </div>

        <!-- Devil Pack (Paid Pro) Unlock Modal -->
        <div class="modal-backdrop hidden" id="pro-modal" role="dialog" aria-modal="true" aria-labelledby="pro-title">
          <div class="modal-card pro-modal-card">
            <div class="guide-header">
              <div>
                <div class="modal-eyebrow">HURDLEFAIR PRO • DEVIL PACK</div>
                <h2 id="pro-title" class="modal-title">😈 Unlock Devil Pack</h2>
              </div>
              <button class="icon-btn" id="btn-close-pro" aria-label="Close Devil Pack" type="button">✕</button>
            </div>

            <p class="modal-desc">
              Ready for the nastiest stages in HurdleFair? Unlock all <strong>extreme 20–30s multi-checkpoint gauntlets</strong> built to break speedrunners.
            </p>

            <ul class="guide-bullets pro-perks-list">
              <li><strong>Levels 20–24 Unlocked:</strong> Wide 46–56 tile gauntlets with chained Director betrayals.</li>
              <li><strong>Zero Mercy Traps:</strong> Moving Wall chases, Moon Boots, Double Fake Exits &amp; Control Flips.</li>
              <li><strong>Level 19 Free Teaser:</strong> Playable free right now so you can test the heat first!</li>
            </ul>

            <div class="pro-actions">
              <button class="splash-cta primary pause-primary-btn" id="btn-pro-toggle" type="button">🔓 Preview Unlock (Beta)</button>
              <button class="tool-btn settings-row-btn" id="btn-pro-teaser" type="button">▶ Play Level 19 Free Teaser</button>
            </div>
          </div>
        </div>

        <!-- Minimal Settings Modal (Home Top-Right ⚙️) -->
        <div class="modal-backdrop hidden" id="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div class="modal-card settings-modal-card">
            <div class="guide-header">
              <div>
                <div class="modal-eyebrow">HURDLEFAIR</div>
                <h2 id="settings-title" class="modal-title">Settings</h2>
              </div>
              <button class="icon-btn" id="btn-close-settings" aria-label="Close Settings" type="button">✕</button>
            </div>

            <div class="settings-actions">
              <button class="tool-btn settings-row-btn" id="btn-settings-sound" type="button">🔊 Sound: ON</button>

              <!-- Guest view: subtle Sign In option for returning users on a new device -->
              <div class="settings-account-block" id="settings-guest-section">
                <button class="tool-btn settings-row-btn" id="btn-settings-signin" type="button">☁️ Sign In / Save Progress</button>
              </div>

              <!-- Signed-in user view ONLY: account summary + Sign Out -->
              <div class="settings-account-block hidden" id="settings-signedin-section">
                <div class="settings-user-strip">
                  <strong id="settings-account-name">Player</strong>
                  <span id="settings-account-sub">Cloud synced</span>
                </div>
                <button class="tool-btn danger-outline-btn settings-row-btn" id="btn-settings-signout" type="button">Sign Out</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Account & Cloud Sync Modal (Also used for 2-level Milestone Save Progress prompt) -->
        <div class="modal-backdrop hidden" id="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-title">
          <div class="modal-card account-modal-card">
            <div class="guide-header">
              <div>
                <div class="modal-eyebrow" id="account-eyebrow">ACCOUNT &amp; CLOUD SYNC</div>
                <h2 id="account-title" class="modal-title">Sign In</h2>
              </div>
              <button class="icon-btn" id="btn-close-account" aria-label="Close Account" type="button">✕</button>
            </div>

            <div class="account-profile-card">
              <div class="account-avatar" id="account-avatar">G</div>
              <div class="account-identity">
                <div class="account-name-row">
                  <strong id="account-display-name">Guest</strong>
                  <span class="account-status-pill" id="account-status-pill">GUEST</span>
                </div>
                <div class="account-sub" id="account-sub">Saved on this device</div>
              </div>
            </div>

            <!-- Guest / Sign-In Section -->
            <div class="account-section" id="account-guest-section">
              <div class="account-offline-note hidden" id="account-offline-note">
                Offline mode active—progress &amp; traps are saved locally on this device.
              </div>

              <div class="account-cloud-auth" id="account-cloud-auth">
                <p class="modal-desc" id="account-desc">Sign in to save your progress &amp; traps across devices—your current progress stays intact.</p>
                <button class="tool-btn google-auth-btn" id="btn-auth-google" type="button">
                  <span class="google-g">G</span>
                  <span>Continue with Google</span>
                </button>

                <div class="auth-divider"><span>or with email</span></div>

                <div class="segmented auth-mode-tabs" role="tablist" aria-label="Email authentication mode">
                  <button class="seg-btn is-active" id="btn-auth-mode-signin" role="tab" type="button">Sign In</button>
                  <button class="seg-btn" id="btn-auth-mode-signup" role="tab" type="button">Create Account</button>
                </div>

                <form class="auth-email-form" id="account-email-form" novalidate>
                  <input
                    type="text"
                    id="auth-name-input"
                    class="auth-input hidden"
                    maxlength="18"
                    placeholder="Player handle (optional)"
                    autocomplete="nickname"
                  />
                  <input
                    type="email"
                    id="auth-email-input"
                    class="auth-input"
                    placeholder="Email address"
                    autocomplete="email"
                    required
                  />
                  <input
                    type="password"
                    id="auth-password-input"
                    class="auth-input"
                    placeholder="Password (min 6 characters)"
                    autocomplete="current-password"
                    minlength="6"
                    required
                  />
                  <div class="import-error hidden" id="account-error"></div>
                  <button class="tool-btn primary-accent auth-submit-btn" id="btn-auth-email-submit" type="button">Sign In with Email</button>
                </form>

                <button class="tool-btn account-later-btn hidden" id="btn-account-later" type="button">Maybe Later →</button>
              </div>
            </div>

            <!-- Signed-In Controls -->
            <div class="account-section hidden" id="account-signedin-section">
              <div class="account-success hidden" id="account-success"></div>
              <button class="tool-btn primary-accent auth-submit-btn hidden" id="btn-account-continue" type="button">Continue Playing ▶</button>
              <div class="account-signedin-actions">
                <button class="tool-btn verify-cta" id="btn-account-sync" type="button">↻ Sync Now</button>
                <button class="tool-btn danger-outline-btn" id="btn-account-signout" type="button">Sign Out</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Import Room Code Modal -->
        <div class="modal-backdrop hidden" id="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
          <div class="modal-card">
            <div class="modal-eyebrow">IMPORT CUSTOM ROOM</div>
            <h2 id="import-title" class="modal-title">Load Room Code</h2>
            <p class="modal-desc">Paste a <code>HURDLEFAIR:#CODE:...</code> room payload, a shareable <code>?r=...</code> link, or a saved <code>#CODE</code> from your Inbox.</p>
            <textarea
              id="import-code-input"
              class="import-textarea"
              rows="3"
              placeholder="HURDLEFAIR:#V87YS5:AhERER..."
              aria-label="Room code or challenge link"
            ></textarea>
            <div class="import-error hidden" id="import-error">Invalid room code or link.</div>
            <div class="modal-footer-btns">
              <button class="tool-btn" id="btn-cancel-import">Cancel</button>
              <button class="tool-btn verify-cta" id="btn-confirm-import">▶ Load &amp; Play</button>
            </div>
          </div>
        </div>

        <!-- Mode C: Bifurcated Inbox Drawer (Incoming Challenges & My Builds) -->
        <aside class="drawer-backdrop hidden" id="inbox-drawer" role="dialog" aria-modal="true" aria-label="Inbox">
          <div class="drawer-panel">
            <div class="drawer-header">
              <div>
                <div class="modal-eyebrow">HURDLEFAIR INBOX</div>
                <h2 class="drawer-title">Challenges &amp; My Builds</h2>
              </div>
              <div class="drawer-header-actions">
                <button class="tool-btn" id="btn-inbox-load-code" title="Import a custom room code">Load Code</button>
                <button class="icon-btn" id="btn-close-inbox" aria-label="Close Inbox">✕</button>
              </div>
            </div>
            <div class="segmented inbox-tabs" role="tablist" aria-label="Inbox sections">
              <button class="seg-btn" id="btn-inbox-tab-challenges" role="tab" aria-selected="false" type="button">
                <span>⚔️ Incoming Challenges</span>
                <span class="badge hidden" id="inbox-challenges-badge">0</span>
              </button>
              <button class="seg-btn is-active" id="btn-inbox-tab-builds" role="tab" aria-selected="true" type="button">
                <span>🛠️ My Builds</span>
                <span class="badge hidden" id="inbox-builds-badge">0</span>
              </button>
            </div>
            <div class="inbox-list" id="inbox-list"></div>
          </div>
        </aside>

        <!-- Choose Base Layout Modal (Builder) -->
        <div class="modal-backdrop hidden" id="layout-picker-modal" role="dialog" aria-modal="true" aria-labelledby="layout-picker-title">
          <div class="modal-card layout-picker-card">
            <div class="guide-header">
              <div>
                <div class="modal-eyebrow">20-SECOND ROOM BUILDER</div>
                <h2 id="layout-picker-title" class="modal-title">Choose a Base Layout</h2>
              </div>
              <button class="icon-btn" id="btn-cancel-layout" aria-label="Cancel" type="button">✕</button>
            </div>
            <p class="modal-desc">Pick a starting room skeleton to build your traps on. You can switch layouts anytime while editing.</p>
            <div class="layout-grid" id="layout-picker-grid"></div>
            <div class="modal-footer-btns">
              <button class="tool-btn" id="btn-cancel-layout-footer" type="button">Cancel</button>
              <button class="tool-btn verify-cta" id="btn-confirm-layout" type="button">Start Building ▶</button>
            </div>
          </div>
        </div>

        <!-- How to Play & Live Trap Guide Modal -->
        <div class="modal-backdrop hidden" id="guide-modal" role="dialog" aria-modal="true" aria-labelledby="guide-title">
          <div class="modal-card guide-modal-card">
            <div class="guide-header">
              <div class="guide-header-left">
                <span class="brand-tag">HurdleFair</span>
                <div class="segmented guide-tabs" id="guide-tabs-wrap" role="tablist" aria-label="Guide sections">
                  <button class="seg-btn is-active" id="btn-guide-tab-howto" role="tab" aria-selected="true" type="button">How to Play</button>
                  <button class="seg-btn" id="btn-guide-tab-traps" role="tab" aria-selected="false" type="button">Trap Guide</button>
                </div>
              </div>
              <button class="icon-btn" id="btn-close-guide" aria-label="Close Guide" type="button">✕</button>
            </div>

            <div class="guide-layout">
              <div class="guide-stage-wrap">
                <canvas id="guide-canvas" width="${WORLD_WIDTH}" height="${WORLD_HEIGHT}"></canvas>
              </div>

              <div class="guide-content-col">
                <!-- Tab 1: 3-Slide How to Play -->
                <div class="guide-panel" id="guide-howto-panel">
                  <div class="guide-panel-scroll">
                    <div class="modal-eyebrow" id="guide-eyebrow">STEP 1 OF 3 • PLAY</div>
                    <h2 class="modal-title guide-slide-title" id="guide-title">Reach the green door. Trust nothing.</h2>
                    <p class="modal-desc" id="guide-body"></p>
                    <ul class="guide-bullets" id="guide-bullets"></ul>
                    <div class="guide-controls-strip" id="guide-controls-strip"></div>
                  </div>

                  <div class="guide-footer">
                    <div class="guide-dots" id="guide-dots" role="tablist" aria-label="Tutorial steps"></div>
                    <div class="guide-nav-btns">
                      <button class="tool-btn" id="btn-guide-prev" type="button">← Back</button>
                      <button class="tool-btn" id="btn-guide-next" type="button">Next →</button>
                      <button class="tool-btn primary-accent" id="btn-guide-play" type="button">PLAY NOW ▶</button>
                    </div>
                  </div>
                </div>

                <!-- Tab 2: Live 10-Trap Builder Field Guide (BUILD Mode only) -->
                <div class="guide-panel hidden" id="guide-traps-panel">
                  <div class="guide-panel-scroll">
                    <div class="modal-eyebrow">BUILDER FIELD GUIDE • 10 LIE TRIGGERS</div>
                    <div class="trap-chips" id="trap-chips-grid"></div>
                    <div class="trap-detail-card">
                      <div class="trap-tagline" id="trap-tagline"></div>
                      <p class="modal-desc" id="trap-detail"></p>
                    </div>
                  </div>
                  <div class="guide-footer">
                    <button class="tool-btn primary-accent" id="btn-guide-traps-close" type="button">← Back to Builder</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="toast hidden" id="toast" role="status" aria-live="polite"></div>
      </div>
    `;

    const q = <T extends HTMLElement>(id: string) => {
      const el = document.getElementById(id);
      if (!el) throw new Error(`Missing element #${id}`);
      return el as T;
    };

    this.canvas = q<HTMLCanvasElement>('game-canvas');
    this.els = {
      shell: q('app-shell'),
      roomLabel: q('hud-room'),
      roomSubtitle: q('room-subtitle'),
      deathsVal: q('hud-deaths'),
      timerVal: q('hud-timer'),
      mobileHudLeft: q('mobile-hud-left'),
      mobileHudRight: q('mobile-hud-right'),
      mobileRoomPill: q('mobile-room-pill'),
      mobileDeathsVal: q('mobile-deaths'),
      mobileTimerVal: q('mobile-timer'),
      btnMobilePrev: q<HTMLButtonElement>('btn-mobile-prev'),
      btnMobileNext: q<HTMLButtonElement>('btn-mobile-next'),
      btnMobileRestart: q<HTMLButtonElement>('btn-mobile-restart'),
      btnMobilePause: q<HTMLButtonElement>('btn-mobile-pause'),
      pauseModal: q('pause-modal'),
      pauseRoomLabel: q('pause-room-label'),
      btnPauseResume: q<HTMLButtonElement>('btn-pause-resume'),
      btnPauseRestart: q<HTMLButtonElement>('btn-pause-restart'),
      btnPauseLevels: q<HTMLButtonElement>('btn-pause-levels'),
      btnPauseHowTo: q<HTMLButtonElement>('btn-pause-howto'),
      btnPauseTouchMode: q<HTMLButtonElement>('btn-pause-touch-mode'),
      btnPauseGhosts: q<HTMLButtonElement>('btn-pause-ghosts'),
      btnPauseSound: q<HTMLButtonElement>('btn-pause-sound'),
      btnPauseHome: q<HTMLButtonElement>('btn-pause-home'),
      btnBuild: q<HTMLButtonElement>('btn-build'),
      btnShorts: q<HTMLButtonElement>('btn-shorts'),
      btnSound: q<HTMLButtonElement>('btn-sound'),
      btnGhosts: q<HTMLButtonElement>('btn-ghosts'),
      btnPadToggle: q<HTMLButtonElement>('btn-pad-toggle'),
      btnPause: q<HTMLButtonElement>('btn-pause'),
      challengeBanner: q('challenge-banner'),
      verifyBar: q('verify-bar'),
      xrayBar: q('xray-bar'),
      btnXray: q<HTMLButtonElement>('btn-xray'),
      editorDock: q('editor-dock'),
      editorCoach: q('editor-coach'),
      paletteGrid: q('palette-grid'),
      editorHint: q('editor-hint'),
      editorNameInput: q<HTMLInputElement>('editor-name-input'),
      btnEditorHome: q<HTMLButtonElement>('btn-editor-home'),
      btnEditorLayout: q<HTMLButtonElement>('btn-editor-layout'),
      layoutPickerModal: q('layout-picker-modal'),
      layoutPickerTitle: q('layout-picker-title'),
      layoutPickerGrid: q('layout-picker-grid'),
      btnConfirmLayout: q<HTMLButtonElement>('btn-confirm-layout'),
      guideModal: q('guide-modal'),
      guideTabsWrap: q('guide-tabs-wrap'),
      guideCanvas: q<HTMLCanvasElement>('guide-canvas'),
      guideTabHowTo: q<HTMLButtonElement>('btn-guide-tab-howto'),
      guideTabTraps: q<HTMLButtonElement>('btn-guide-tab-traps'),
      guideHowToPanel: q('guide-howto-panel'),
      guideTrapsPanel: q('guide-traps-panel'),
      guideEyebrow: q('guide-eyebrow'),
      guideTitle: q('guide-title'),
      guideBody: q('guide-body'),
      guideBullets: q('guide-bullets'),
      guideControlsStrip: q('guide-controls-strip'),
      guideDots: q('guide-dots'),
      btnGuidePrev: q<HTMLButtonElement>('btn-guide-prev'),
      btnGuideNext: q<HTMLButtonElement>('btn-guide-next'),
      btnGuidePlay: q<HTMLButtonElement>('btn-guide-play'),
      btnGuideTrapsClose: q<HTMLButtonElement>('btn-guide-traps-close'),
      trapChipsGrid: q('trap-chips-grid'),
      trapTagline: q('trap-tagline'),
      trapDetail: q('trap-detail'),
      failReelDock: q('failreel-dock'),
      btnReelCopy: q<HTMLButtonElement>('btn-reel-copy'),
      btnReelShorts: q<HTMLButtonElement>('btn-reel-shorts'),
      touchDock: q('touch-dock'),
      classicPad: q('classic-pad'),
      oneThumbPad: q('onethumb-pad'),
      oneThumbDirBadge: q('onethumb-dir-badge'),
      btnModeClassic: q<HTMLButtonElement>('btn-mode-classic'),
      btnModeOneThumb: q<HTMLButtonElement>('btn-mode-onethumb'),
      publishModal: q('publish-modal'),
      publishCode: q('publish-code'),
      publishUrlInput: q<HTMLInputElement>('publish-url-input'),
      publishDesc: q('publish-desc'),
      btnCopyLink: q<HTMLButtonElement>('btn-copy-link'),
      bootcampCompleteModal: q('bootcamp-complete-modal'),
      bootcampCompleteStats: q('bootcamp-complete-stats'),
      importModal: q('import-modal'),
      importCodeInput: q<HTMLTextAreaElement>('import-code-input'),
      importError: q('import-error'),
      inboxDrawer: q('inbox-drawer'),
      inboxList: q('inbox-list'),
      btnInboxTabChallenges: q<HTMLButtonElement>('btn-inbox-tab-challenges'),
      btnInboxTabBuilds: q<HTMLButtonElement>('btn-inbox-tab-builds'),
      inboxChallengesBadge: q('inbox-challenges-badge'),
      inboxBuildsBadge: q('inbox-builds-badge'),
      challengeWinBanner: q('challenge-win-banner'),
      challengeWinText: q('challenge-win-text'),
      toast: q('toast'),
      stageWrap: q('stage-wrap'),
      btnPrevRoom: q<HTMLButtonElement>('btn-prev-room'),
      btnNextRoom: q<HTMLButtonElement>('btn-next-room'),
      splashScreen: q('splash-screen'),
      homeAttractCanvas: q<HTMLCanvasElement>('home-attract-canvas'),
      bootSplash: q('boot-splash'),
      splashEyebrow: q('splash-eyebrow'),
      splashTagline: q('splash-tagline'),
      btnSplashSettings: q<HTMLButtonElement>('btn-splash-settings'),
      btnSplashLevels: q<HTMLButtonElement>('btn-splash-levels'),
      levelsModal: q('levels-modal'),
      levelsProgressPill: q('levels-progress-pill'),
      levelsChapterTabs: q('levels-chapter-tabs'),
      levelsChapterDesc: q('levels-chapter-desc'),
      btnLevelsUnlockPro: q<HTMLButtonElement>('btn-levels-unlock-pro'),
      levelsGrid: q('levels-grid'),
      proModal: q('pro-modal'),
      btnProToggle: q<HTMLButtonElement>('btn-pro-toggle'),
      btnProTeaser: q<HTMLButtonElement>('btn-pro-teaser'),
      settingsModal: q('settings-modal'),
      btnSettingsSound: q<HTMLButtonElement>('btn-settings-sound'),
      settingsGuestSection: q('settings-guest-section'),
      btnSettingsSignIn: q<HTMLButtonElement>('btn-settings-signin'),
      settingsSignedInSection: q('settings-signedin-section'),
      settingsAccountName: q('settings-account-name'),
      settingsAccountSub: q('settings-account-sub'),
      btnSettingsSignOut: q<HTMLButtonElement>('btn-settings-signout'),
      accountModal: q('account-modal'),
      accountEyebrow: q('account-eyebrow'),
      accountTitle: q('account-title'),
      accountDesc: q('account-desc'),
      accountAvatar: q('account-avatar'),
      accountDisplayName: q('account-display-name'),
      accountSub: q('account-sub'),
      accountStatusPill: q('account-status-pill'),
      accountGuestSection: q('account-guest-section'),
      accountOfflineNote: q('account-offline-note'),
      accountCloudAuth: q('account-cloud-auth'),
      accountSignedInSection: q('account-signedin-section'),
      btnAuthGoogle: q<HTMLButtonElement>('btn-auth-google'),
      btnAuthModeSignIn: q<HTMLButtonElement>('btn-auth-mode-signin'),
      btnAuthModeSignUp: q<HTMLButtonElement>('btn-auth-mode-signup'),
      accountEmailForm: q<HTMLFormElement>('account-email-form'),
      authNameInput: q<HTMLInputElement>('auth-name-input'),
      authEmailInput: q<HTMLInputElement>('auth-email-input'),
      authPasswordInput: q<HTMLInputElement>('auth-password-input'),
      btnAuthEmailSubmit: q<HTMLButtonElement>('btn-auth-email-submit'),
      btnAccountLater: q<HTMLButtonElement>('btn-account-later'),
      btnAccountContinue: q<HTMLButtonElement>('btn-account-continue'),
      accountError: q('account-error'),
      accountSuccess: q('account-success'),
      btnAccountSync: q<HTMLButtonElement>('btn-account-sync'),
      btnAccountSignOut: q<HTMLButtonElement>('btn-account-signout'),
      btnSplashPlay: q<HTMLButtonElement>('btn-splash-play'),
      btnSplashHowTo: q<HTMLButtonElement>('btn-splash-howto'),
      splashHowToBadge: q('splash-howto-badge'),
      btnSplashBuild: q<HTMLButtonElement>('btn-splash-build'),
      btnSplashInbox: q<HTMLButtonElement>('btn-splash-inbox'),
      splashInboxBadge: q('splash-inbox-badge'),
      btnSplashLoad: q<HTMLButtonElement>('btn-splash-load'),
      btnSplashBootcampAlt: q<HTMLButtonElement>('btn-splash-bootcamp-alt'),
    };

    this.renderPaletteButtons();
    this.renderGuideControls();
    this.renderLayoutPickerOptions();
    this.syncTouchVisibility();
    this.syncSoundButton();
    this.syncGhostButton();
  }

  private renderPaletteButtons(): void {
    this.els.paletteGrid.innerHTML = '';
    for (const item of TILE_PALETTE) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-item';
      btn.dataset.tileId = String(item.id);
      if (item.id === this.editor.selectedTile) btn.classList.add('is-selected');
      btn.innerHTML = `
        <span class="swatch" style="background:${item.swatch}; box-shadow: inset 0 -4px 0 ${item.accent}"></span>
        <span class="pal-label">${item.shortName}</span>
        ${item.isLieTrigger ? '<span class="lie-tag">LIE</span>' : ''}
      `;
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        this.editor.selectedTile = item.id;
        this.els.editorHint.textContent = item.hint;
        this.syncPaletteSelection();
      });
      this.els.paletteGrid.appendChild(btn);
    }
    const sel = TILE_PALETTE.find((t) => t.id === this.editor.selectedTile);
    if (sel) this.els.editorHint.textContent = sel.hint;
  }

  private syncPaletteSelection(): void {
    const buttons = this.els.paletteGrid.querySelectorAll<HTMLButtonElement>('.palette-item');
    buttons.forEach((btn) => {
      const id = Number(btn.dataset.tileId);
      btn.classList.toggle('is-selected', id === this.editor.selectedTile);
    });
  }

  private isMobileLandscapeViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
  }

  private isTouchDockActive(): boolean {
    return (
      (this.touchControlsVisible || this.isMobileLandscapeViewport()) &&
      (this.mode === 'play' || this.mode === 'verify')
    );
  }

  private handleViewportResize(): void {
    this.syncTouchVisibility();
    this.renderer.resize();
    if (this.mode === 'splash') {
      this.homeAttract.resize();
    }
    if (this.guideOpen) {
      this.guidePlayer.resize();
      this.renderGuideControlsStrip();
    }
    this.renderFrame(performance.now());
  }

  private toggleShortsFrame(): void {
    this.shortsFrame = !this.shortsFrame;
    this.els.shell.classList.toggle('is-shorts-frame', this.shortsFrame);
    this.els.btnShorts.classList.toggle('is-active', this.shortsFrame);
    this.els.btnReelShorts.classList.toggle('is-active', this.shortsFrame);
    if (this.shortsFrame) {
      this.touchControlsVisible = true;
    }
    this.handleViewportResize();
  }

  private openPauseModal(): void {
    this.pauseOpen = true;
    this.input.clearAll();
    this.renderer.clearShake();
    this.els.pauseRoomLabel.textContent = this.els.roomLabel.textContent || 'PAUSED';
    const touchAvailable = this.touchControlsVisible || this.isMobileLandscapeViewport();
    this.els.btnPauseTouchMode.classList.toggle('hidden', !touchAvailable);
    this.els.pauseModal.classList.remove('hidden');
  }

  private closePauseModal(): void {
    this.pauseOpen = false;
    this.els.pauseModal.classList.add('hidden');
    this.input.clearAll();
  }

  private bindGlobalEvents(): void {
    const unlockOnce = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    this.input.onAnyGesture = () => soundEngine.unlock();
    this.input.onRestart = () => {
      if (!this.guideOpen && !this.pauseOpen && (this.mode === 'play' || this.mode === 'verify')) {
        soundEngine.playClick();
        this.restartCurrentRun(false);
      }
    };

    window.addEventListener('keydown', (e) => {
      if (this.proModalOpen && e.code === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        this.closeProModal();
        return;
      }
      if (this.levelsOpen && e.code === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        this.closeLevelsModal();
        return;
      }
      if (this.inboxOpen && e.code === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        this.closeInboxDrawer();
        return;
      }
      if (this.accountOpen && e.code === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        this.closeAccountModal();
        return;
      }
      if (this.settingsOpen && e.code === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        this.closeSettingsModal();
        return;
      }
      if (this.layoutPickerOpen && e.code === 'Escape') {
        e.preventDefault();
        soundEngine.playClick();
        this.closeLayoutPicker(false);
        return;
      }
      if (this.guideOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          soundEngine.playClick();
          this.closeGuideModal();
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          if (this.guideTab === 'howto') {
            this.setGuideSlide(((this.guideSlide + 1) % HOWTO_SLIDES.length) as GuideSlideIndex);
          } else {
            this.setGuideTrap((this.guideTrapIndex + 1) % TRAP_GUIDE_ITEMS.length);
          }
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          if (this.guideTab === 'howto') {
            this.setGuideSlide(
              ((this.guideSlide - 1 + HOWTO_SLIDES.length) % HOWTO_SLIDES.length) as GuideSlideIndex,
            );
          } else {
            this.setGuideTrap(
              (this.guideTrapIndex - 1 + TRAP_GUIDE_ITEMS.length) % TRAP_GUIDE_ITEMS.length,
            );
          }
        }
        return;
      }
      if (this.pauseOpen && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        soundEngine.playClick();
        this.closePauseModal();
        return;
      }
      if (
        !this.inboxOpen &&
        this.els.publishModal.classList.contains('hidden') &&
        this.els.importModal.classList.contains('hidden') &&
        (this.mode === 'play' || this.mode === 'verify' || this.mode === 'failreel') &&
        (e.code === 'Escape' || e.code === 'KeyP')
      ) {
        e.preventDefault();
        soundEngine.playClick();
        this.openPauseModal();
      }
    });

    window.addEventListener('resize', () => this.handleViewportResize());
    window.addEventListener('orientationchange', () => {
      this.handleViewportResize();
      window.requestAnimationFrame(() => this.handleViewportResize());
    });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleViewportResize());
      this.resizeObserver.observe(this.canvas);
    }
  }

  private bindUIEvents(): void {
    const goPrevRoom = () => {
      if (this.bootcampIndex <= 0) return;
      soundEngine.unlock();
      soundEngine.playClick();
      this.startBootcampRoom(this.bootcampIndex - 1);
    };

    const goNextRoom = () => {
      const rooms = this.getBootcampRooms();
      if (this.bootcampIndex >= rooms.length - 1) return;
      const nextRoom = rooms[this.bootcampIndex + 1];
      soundEngine.unlock();
      soundEngine.playClick();
      if (this.isRoomLocked(nextRoom)) {
        this.openProModal();
        return;
      }
      this.startBootcampRoom(this.bootcampIndex + 1);
    };

    const toggleBuildMode = () => {
      soundEngine.unlock();
      soundEngine.playClick();
      if (this.mode === 'editor') {
        this.openSplash();
      } else {
        this.openEditor({ promptLayout: true });
      }
    };

    this.els.btnPrevRoom.addEventListener('click', goPrevRoom);
    this.els.btnNextRoom.addEventListener('click', goNextRoom);
    this.els.btnMobilePrev.addEventListener('click', goPrevRoom);
    this.els.btnMobileNext.addEventListener('click', goNextRoom);

    this.els.btnMobileRestart.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      soundEngine.unlock();
      soundEngine.playClick();
      if (this.mode === 'play' || this.mode === 'verify') {
        this.restartCurrentRun(false);
      } else if (this.mode === 'failreel') {
        this.restartFailReelPlayback();
      }
    });

    const openPause = () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openPauseModal();
    };

    this.els.btnMobilePause.addEventListener('click', openPause);
    this.els.btnPause.addEventListener('click', openPause);

    document.getElementById('btn-close-pause')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closePauseModal();
    });

    this.els.pauseModal.addEventListener('click', (e) => {
      if (e.target === this.els.pauseModal) this.closePauseModal();
    });

    this.els.btnPauseResume.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closePauseModal();
    });

    this.els.btnPauseRestart.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closePauseModal();
      if (this.mode === 'play' || this.mode === 'verify') {
        this.restartCurrentRun(false);
      } else if (this.mode === 'failreel') {
        this.restartFailReelPlayback();
      }
    });

    this.els.btnPauseLevels.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closePauseModal();
      this.openLevelsModal();
    });

    this.els.btnPauseHowTo.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closePauseModal();
      this.openGuideModal('howto', 0, false);
    });

    this.els.btnPauseTouchMode.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const next: TouchControlMode = this.input.touchMode === 'classic' ? 'onethumb' : 'classic';
      this.setTouchMode(next);
      this.showToast(next === 'classic' ? 'Controls: Classic Pad' : 'Controls: One-Thumb');
    });

    this.els.btnPauseGhosts.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.showGhosts = !this.showGhosts;
      this.syncGhostButton();
      this.showToast(this.showGhosts ? 'Death ghosts ON' : 'Death ghosts OFF');
    });

    this.els.btnPauseSound.addEventListener('click', () => {
      soundEngine.toggleMute();
      this.syncSoundButton();
    });

    this.els.btnPauseHome.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closePauseModal();
      if (this.shortsFrame) {
        this.toggleShortsFrame();
      }
      this.openSplash();
    });

    // Splash Screen Settings & Levels controls (top-right stack)
    this.els.btnSplashSettings.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openSettingsModal();
    });

    this.els.btnSplashLevels.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openLevelsModal();
    });

    // Levels Modal controls
    document.getElementById('btn-close-levels')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeLevelsModal();
    });

    this.els.levelsModal.addEventListener('click', (e) => {
      if (e.target === this.els.levelsModal) this.closeLevelsModal();
    });

    this.els.btnLevelsUnlockPro.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openProModal();
    });

    // Devil Pack (Pro) Modal controls
    document.getElementById('btn-close-pro')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeProModal();
    });

    this.els.proModal.addEventListener('click', (e) => {
      if (e.target === this.els.proModal) this.closeProModal();
    });

    this.els.btnProToggle.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const nextUnlocked = !isProPackUnlocked();
      setProPackUnlocked(nextUnlocked);
      this.syncProModalUI();
      if (this.levelsOpen) this.renderLevelsModal();
      this.showToast(
        nextUnlocked
          ? '😈 Devil Pack Preview Unlocked! All 24 levels open.'
          : '🔒 Devil Pack locked again.',
      );
      if (nextUnlocked) {
        this.closeProModal();
      }
    });

    this.els.btnProTeaser.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const rooms = this.getBootcampRooms();
      const teaserIdx = rooms.findIndex((r) => r.isFreeTeaser);
      this.closeProModal();
      this.closeLevelsModal();
      if (teaserIdx >= 0) {
        getPlatformBridge().setStorage(ONBOARDED_KEY, '1');
        this.startBootcampRoom(teaserIdx);
      }
    });

    // Settings Modal controls
    document.getElementById('btn-close-settings')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeSettingsModal();
    });

    this.els.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.els.settingsModal) this.closeSettingsModal();
    });

    this.els.btnSettingsSound.addEventListener('click', () => {
      soundEngine.toggleMute();
      this.syncSoundButton();
    });

    this.els.btnSettingsSignIn.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closeSettingsModal();
      this.openAccountModal('standard');
    });

    this.els.btnSettingsSignOut.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      void this.handleSignOut();
    });

    // Account Modal controls
    document.getElementById('btn-close-account')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeAccountModal();
    });

    this.els.accountModal.addEventListener('click', (e) => {
      if (e.target === this.els.accountModal) this.closeAccountModal();
    });

    this.els.btnAccountLater.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeAccountModal();
    });

    this.els.btnAccountContinue.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeAccountModal();
    });

    this.els.btnAuthModeSignIn.addEventListener('click', () => {
      soundEngine.playClick();
      this.setAuthFormMode('signin');
    });

    this.els.btnAuthModeSignUp.addEventListener('click', () => {
      soundEngine.playClick();
      this.setAuthFormMode('signup');
    });

    this.els.btnAuthGoogle.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      void this.handleGoogleSignIn();
    });

    this.els.accountEmailForm.addEventListener('submit', (e) => {
      e.preventDefault();
      soundEngine.unlock();
      soundEngine.playClick();
      void this.handleEmailAuthSubmit();
    });

    this.els.btnAuthEmailSubmit.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      void this.handleEmailAuthSubmit();
    });

    this.els.btnAccountSync.addEventListener('click', async () => {
      if (this.accountBusy) return;
      soundEngine.unlock();
      soundEngine.playClick();
      this.setAccountBusy(true, 'sync');
      await this.syncCloudUserData();
      this.setAccountBusy(false);
      this.showAccountSuccess('☁️ Progress & traps synced!');
      this.showToast('☁️ Progress & traps synced!');
    });

    this.els.btnAccountSignOut.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      void this.handleSignOut();
    });

    this.els.btnSplashPlay.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.startFromSplash();
    });

    this.els.btnSplashHowTo.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openGuideModal('howto', 0, false);
    });

    this.els.btnSplashBuild.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      getPlatformBridge().setStorage(ONBOARDED_KEY, '1');
      this.openLayoutPicker(true);
    });

    this.els.btnSplashInbox.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openInboxDrawer();
    });

    this.els.btnSplashLoad.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openImportModal();
    });

    this.els.btnSplashBootcampAlt.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.pendingChallengeRoom = null;
      this.clearUrlQueryParam();
      getPlatformBridge().setStorage(ONBOARDED_KEY, '1');
      this.startBootcampRoom(this.getNextBootcampIndex());
    });

    // Guide Modal controls
    document.getElementById('btn-close-guide')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeGuideModal();
    });

    this.els.guideModal.addEventListener('click', (e) => {
      if (e.target === this.els.guideModal) this.closeGuideModal();
    });

    this.els.guideTabHowTo.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.setGuideTab('howto');
    });

    this.els.guideTabTraps.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.setGuideTab('traps');
    });

    this.els.btnGuidePrev.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const prev = ((this.guideSlide - 1 + HOWTO_SLIDES.length) % HOWTO_SLIDES.length) as GuideSlideIndex;
      this.setGuideSlide(prev);
    });

    this.els.btnGuideNext.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const next = ((this.guideSlide + 1) % HOWTO_SLIDES.length) as GuideSlideIndex;
      this.setGuideSlide(next);
    });

    this.els.btnGuidePlay.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      const launchFromHome = this.guideOpenedFromHome;
      this.closeGuideModal();
      if (launchFromHome) {
        this.startFromSplash();
      }
    });

    // Bootcamp Complete Modal controls
    document.getElementById('btn-bootcamp-build')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.els.bootcampCompleteModal.classList.add('hidden');
      this.openSplash();
      this.openLayoutPicker(true);
    });

    document.getElementById('btn-bootcamp-replay')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.els.bootcampCompleteModal.classList.add('hidden');
      this.startBootcampRoom(0);
    });

    document.getElementById('btn-bootcamp-home')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.els.bootcampCompleteModal.classList.add('hidden');
      this.openSplash();
    });

    this.els.btnGuideTrapsClose.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closeGuideModal();
    });

    // Layout Picker modal controls
    document.getElementById('btn-cancel-layout')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeLayoutPicker(false);
    });

    document.getElementById('btn-cancel-layout-footer')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeLayoutPicker(false);
    });

    this.els.layoutPickerModal.addEventListener('click', (e) => {
      if (e.target === this.els.layoutPickerModal) this.closeLayoutPicker(false);
    });

    this.els.btnConfirmLayout.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.closeLayoutPicker(true);
    });

    // Builder Coach controls
    document.getElementById('btn-coach-traps')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openGuideModal('traps', 0, true);
    });

    this.els.btnBuild.addEventListener('click', toggleBuildMode);
    this.els.btnEditorHome.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openSplash();
    });

    document.getElementById('btn-inbox-load-code')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeInboxDrawer();
      this.openImportModal();
    });

    document.getElementById('btn-cancel-import')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeImportModal();
    });

    this.els.importModal.addEventListener('click', (e) => {
      if (e.target === this.els.importModal) this.closeImportModal();
    });

    document.getElementById('btn-confirm-import')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.submitImportedCode();
    });

    this.els.btnShorts.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.toggleShortsFrame();
    });

    this.els.btnReelShorts.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.toggleShortsFrame();
    });

    this.els.btnSound.addEventListener('click', () => {
      soundEngine.toggleMute();
      this.syncSoundButton();
    });

    this.els.btnGhosts.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.showGhosts = !this.showGhosts;
      this.syncGhostButton();
      this.showToast(this.showGhosts ? 'Death ghosts ON' : 'Death ghosts OFF');
    });

    this.els.btnPadToggle.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.touchControlsVisible = !this.touchControlsVisible;
      this.syncTouchVisibility();
    });

    document.getElementById('btn-exit-challenge')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.clearUrlQueryParam();
      this.startBootcampRoom(0);
    });

    document.getElementById('btn-back-edit')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.openEditor();
    });

    document.getElementById('btn-replay-challenge')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.startPlayRoom(this.activeRoom, this.isChallengeUrlRoom);
    });

    document.getElementById('btn-build-from-win')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.openEditor();
    });

    // Mercy Escape Hatch: Trap X-Ray (1 Run)
    this.els.btnXray.addEventListener('click', async () => {
      if (this.xrayUnlocking || this.xrayActive) return;
      soundEngine.unlock();
      this.xrayUnlocking = true;
      this.els.btnXray.textContent = '👁️ Unlocking X-Ray...';
      const granted = await getPlatformBridge().triggerRewardedHint(this.activeRoom.id);
      this.xrayUnlocking = false;
      this.els.btnXray.textContent = '👁️ Trap X-Ray (1 Run)';
      if (granted) {
        this.xrayActive = true;
        this.els.xrayBar.classList.add('hidden');
        soundEngine.playWin();
        this.showToast('Trap X-Ray active for this run!');
        this.restartCurrentRun(true);
      }
    });

    // Editor controls
    this.els.editorNameInput.addEventListener('input', () => {
      this.editor.roomName = this.els.editorNameInput.value;
    });

    document.getElementById('btn-editor-undo')?.addEventListener('click', () => {
      soundEngine.playClick();
      if (this.editor.undo()) this.showToast('Undid last stroke');
    });

    this.els.btnEditorLayout.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openLayoutPicker(false);
    });

    document.getElementById('btn-verify-publish')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.beginVerifyToPublish();
    });

    this.bindEditorCanvasPointers();

    // Publish Modal controls
    this.els.btnCopyLink.addEventListener('click', async () => {
      if (!this.lastPublished) return;
      soundEngine.playClick();
      const ok = await getPlatformBridge().copyToClipboard(this.lastPublished.shareValue);
      getPlatformBridge().haptic('light');
      const kind = this.lastPublished.isUrl ? 'link' : 'room code';
      this.showToast(ok ? `Copied ${kind} for #${this.lastPublished.code}!` : 'Copy failed');
    });

    document.getElementById('btn-run-victims')?.addEventListener('click', () => {
      if (!this.lastPublished) return;
      soundEngine.unlock();
      soundEngine.playClick();
      this.els.publishModal.classList.add('hidden');
      this.launchFailReelForRoom(
        this.lastPublished.room,
        this.lastPublished.code,
        this.lastPublished.payload,
        true,
      );
    });

    document.getElementById('btn-play-published')?.addEventListener('click', () => {
      if (!this.lastPublished) return;
      soundEngine.playClick();
      this.els.publishModal.classList.add('hidden');
      this.setUrlQueryParam(this.lastPublished.payload);
      const decoded = decodeRoomPayload(this.lastPublished.payload);
      if (decoded) {
        this.startPlayRoom(decoded, true);
      }
    });

    document.getElementById('btn-edit-published')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.els.publishModal.classList.add('hidden');
      this.openEditor();
    });

    document.getElementById('btn-close-publish')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.els.publishModal.classList.add('hidden');
      this.openEditor();
    });

    // Fail-Reel dock controls
    document.getElementById('btn-reel-replay')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.restartFailReelPlayback();
    });

    document.getElementById('btn-reel-more')?.addEventListener('click', () => {
      if (!this.failReelRoom || !this.failReelRecord) return;
      soundEngine.playClick();
      this.failReelSeed++;
      this.launchFailReelForRoom(
        this.failReelRoom,
        this.failReelRecord.code,
        this.failReelRecord.payload,
        true,
      );
    });

    this.els.btnReelCopy.addEventListener('click', async () => {
      if (!this.failReelRecord) return;
      soundEngine.playClick();
      const share = buildShareLinkOrCode(this.failReelRecord.code, this.failReelRecord.payload);
      const ok = await getPlatformBridge().copyToClipboard(share.value);
      this.showToast(
        ok
          ? `Copied #${this.failReelRecord.code} ${share.isUrl ? 'link' : 'room code'}!`
          : 'Copy failed',
      );
    });

    document.getElementById('btn-reel-done')?.addEventListener('click', () => {
      soundEngine.playClick();
      if (this.shortsFrame) {
        this.toggleShortsFrame();
      }
      this.openEditor();
    });

    // Inbox Drawer
    this.els.btnInboxTabChallenges.addEventListener('click', () => {
      soundEngine.playClick();
      this.switchInboxTab('challenge');
    });
    this.els.btnInboxTabBuilds.addEventListener('click', () => {
      soundEngine.playClick();
      this.switchInboxTab('build');
    });
    document.getElementById('btn-close-inbox')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeInboxDrawer();
    });
    this.els.inboxDrawer.addEventListener('click', (e) => {
      if (e.target === this.els.inboxDrawer) this.closeInboxDrawer();
    });

    // Multi-touch controls
    this.input.bindTouchButton(document.getElementById('pad-left')!, 'left');
    this.input.bindTouchButton(document.getElementById('pad-right')!, 'right');
    this.input.bindTouchButton(document.getElementById('pad-jump')!, 'jump');
    this.input.bindTouchButton(document.getElementById('pad-brake')!, 'brake');
    this.input.bindTouchButton(document.getElementById('pad-onethumb-jump')!, 'onethumb_jump');

    document.getElementById('btn-touch-restart')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      soundEngine.unlock();
      soundEngine.playClick();
      if (this.mode === 'play' || this.mode === 'verify') {
        this.restartCurrentRun(false);
      }
    });

    this.els.btnModeClassic.addEventListener('click', () => {
      soundEngine.playClick();
      this.setTouchMode('classic');
    });

    this.els.btnModeOneThumb.addEventListener('click', () => {
      soundEngine.playClick();
      this.setTouchMode('onethumb');
    });
  }

  private setTouchMode(mode: TouchControlMode): void {
    this.input.touchMode = mode;
    this.els.btnModeClassic.classList.toggle('is-active', mode === 'classic');
    this.els.btnModeOneThumb.classList.toggle('is-active', mode === 'onethumb');
    this.els.classicPad.classList.toggle('hidden', mode !== 'classic');
    this.els.oneThumbPad.classList.toggle('hidden', mode !== 'onethumb');
    this.els.btnPauseTouchMode.textContent =
      mode === 'classic' ? '🎮 Classic Pad' : '👍 One-Thumb';
  }

  private bindEditorCanvasPointers(): void {
    const getCell = (e: PointerEvent): { col: number; row: number } | null => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const col = Math.floor(((e.clientX - rect.left) / rect.width) * GRID_COLS);
      const row = Math.floor(((e.clientY - rect.top) / rect.height) * GRID_ROWS);
      if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null;
      return { col, row };
    };

    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.mode === 'editor') e.preventDefault();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'editor') return;
      e.preventDefault();
      soundEngine.unlock();
      const cell = getCell(e);
      if (!cell) return;
      this.editor.pushUndo();
      this.isPainting = true;
      this.activePaintPointerId = e.pointerId;
      this.paintTile = e.button === 2 || (e.buttons & 2) !== 0 ? Tile.EMPTY : this.editor.selectedTile;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      if (this.editor.paintCell(cell.col, cell.row, this.paintTile)) {
        soundEngine.playClick();
      }
      this.editor.hover = cell;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'editor') return;
      const cell = getCell(e);
      this.editor.hover = cell;
      if (this.isPainting && e.pointerId === this.activePaintPointerId && cell) {
        const dragTile = (e.buttons & 2) !== 0 ? Tile.EMPTY : this.paintTile;
        this.editor.paintCell(cell.col, cell.row, dragTile);
      }
    });

    const stopPaint = (e: PointerEvent) => {
      if (e.pointerId === this.activePaintPointerId) {
        this.isPainting = false;
        this.activePaintPointerId = null;
      }
    };
    this.canvas.addEventListener('pointerup', stopPaint);
    this.canvas.addEventListener('pointercancel', stopPaint);
    this.canvas.addEventListener('pointerleave', () => {
      if (!this.isPainting) this.editor.hover = null;
    });
  }

  private bootSplashTimer = 0;

  private playBootSplash(): void {
    const el = this.els.bootSplash;
    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      window.clearTimeout(this.bootSplashTimer);
      el.classList.add('is-leaving');
      window.setTimeout(() => {
        el.classList.add('hidden');
      }, 240);
    };

    const onSkip = () => {
      soundEngine.unlock();
      dismiss();
    };
    el.addEventListener('pointerdown', onSkip, { once: true });

    this.bootSplashTimer = window.setTimeout(dismiss, 1500);
  }

  private isRoomLocked(room: RoomData): boolean {
    if (room.isFreeTeaser) return false;
    const pack = this.contentStore.getPackForRoomId(room.id);
    return pack?.tier === 'pro' && !isProPackUnlocked();
  }

  private getNextBootcampIndex(): number {
    const rooms = this.getBootcampRooms();
    for (let i = 0; i < rooms.length; i++) {
      if (this.isRoomLocked(rooms[i])) continue;
      if (!this.clearedBootcampIds.has(rooms[i].id)) {
        return i;
      }
    }
    return 0;
  }

  private openLevelsModal(): void {
    this.levelsOpen = true;
    this.input.clearAll();
    this.renderer.clearShake();
    this.homeAttract.clearShake();
    const activePack = this.contentStore.getPackForRoomId(this.activeRoom.id);
    if (activePack) {
      this.activeChapterSlug = activePack.slug;
    }
    this.renderLevelsModal();
    this.els.levelsModal.classList.remove('hidden');
  }

  private closeLevelsModal(): void {
    this.levelsOpen = false;
    this.els.levelsModal.classList.add('hidden');
  }

  private openProModal(): void {
    this.proModalOpen = true;
    this.input.clearAll();
    this.renderer.clearShake();
    this.homeAttract.clearShake();
    this.syncProModalUI();
    this.els.proModal.classList.remove('hidden');
  }

  private closeProModal(): void {
    this.proModalOpen = false;
    this.els.proModal.classList.add('hidden');
  }

  private syncProModalUI(): void {
    const unlocked = isProPackUnlocked();
    this.els.btnProToggle.textContent = unlocked
      ? '🔒 Re-Lock Preview (Beta)'
      : '🔓 Preview Unlock (Beta)';
  }

  private drawLevelCardThumb(canvas: HTMLCanvasElement, room: RoomData): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = 12;
    const roomCols = room.cols ?? GRID_COLS;
    ctx.fillStyle = '#f3e9d7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw opening 14x9 window with ALL Lie Triggers disguised (zero spoilers!)
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const t = c < roomCols ? room.tiles[tileIndex(c, r, roomCols)] : Tile.SOLID;
        const x = c * s;
        const y = r * s;
        if (
          t === Tile.SOLID ||
          t === Tile.GHOST_FLOOR ||
          t === Tile.CEILING_SLAM ||
          t === Tile.DELAYED_SPIKE ||
          t === Tile.SIDE_SPIKE
        ) {
          ctx.fillStyle = '#4a3b34';
          ctx.fillRect(x, y, s, s);
          ctx.strokeStyle = '#352a25';
          ctx.lineWidth = 0.6;
          ctx.strokeRect(x + 0.3, y + 0.3, s - 0.6, s - 0.6);
        } else if (t === Tile.START) {
          ctx.fillStyle = '#f95738';
          ctx.fillRect(x + 2, y + 2, s - 4, s - 2);
        } else if (t === Tile.EXIT || t === Tile.RUNNING_EXIT || t === Tile.FAKE_EXIT) {
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(x + 2, y + 1, s - 4, s - 1);
        } else if (t === Tile.CHECKPOINT || t === Tile.TROLL_SPRING) {
          ctx.fillStyle = '#14b8a6';
          ctx.fillRect(x + 4, y + 2, 5, 5);
          ctx.fillStyle = '#eab308';
          ctx.fillRect(x + 2, y + s - 3, s - 4, 3);
        } else if (t === Tile.SPIKE) {
          // Hide spikes beneath an intact Ghost Floor in row above!
          const above = r > 0 && c < roomCols ? room.tiles[tileIndex(c, r - 1, roomCols)] : Tile.EMPTY;
          if (above === Tile.GHOST_FLOOR) {
            ctx.fillStyle = '#4a3b34';
            ctx.fillRect(x, y, s, s);
          } else {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(x + 1, y + s);
            ctx.lineTo(x + s * 0.5, y + 3);
            ctx.lineTo(x + s - 1, y + s);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
  }

  private renderLevelsModal(): void {
    const packs = this.contentStore.getPacks().filter((p) => p.isActive);
    const allRooms = this.getBootcampRooms();
    const allStats = loadAllLevelStats();
    const proUnlocked = isProPackUnlocked();

    this.els.levelsProgressPill.textContent = `${this.clearedBootcampIds.size} / ${allRooms.length} CLEARED`;

    // Ensure selected chapter exists
    let currentPack = packs.find((p) => p.slug === this.activeChapterSlug) ?? packs[0];
    if (!currentPack) return;
    this.activeChapterSlug = currentPack.slug;

    // 1. Render Chapter Tabs
    this.els.levelsChapterTabs.innerHTML = '';
    packs.forEach((pack, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-tab';
      if (pack.slug === currentPack.slug) btn.classList.add('is-active');
      if (pack.accent) btn.style.setProperty('--chapter-accent', pack.accent);
      const clearedInPack = pack.rooms.filter((r) => this.clearedBootcampIds.has(r.id)).length;
      const isProLocked = pack.tier === 'pro' && !proUnlocked;
      btn.innerHTML = `
        <span class="chapter-tab-title">${idx + 1}. ${this.escapeHtml(pack.title)}${isProLocked ? ' 🔒' : pack.tier === 'pro' ? ' 😈' : ''}</span>
        <span class="chapter-tab-count">${clearedInPack}/${pack.rooms.length}</span>
      `;
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        this.activeChapterSlug = pack.slug;
        this.renderLevelsModal();
      });
      this.els.levelsChapterTabs.appendChild(btn);
    });

    // 2. Chapter bar
    this.els.levelsChapterDesc.textContent =
      currentPack.subtitle || `${currentPack.rooms.length} handcrafted levels`;
    const showProBtn = currentPack.tier === 'pro';
    this.els.btnLevelsUnlockPro.classList.toggle('hidden', !showProBtn);
    this.els.btnLevelsUnlockPro.textContent = proUnlocked
      ? '😈 Pro Unlocked'
      : '🔒 Unlock Devil Pack';

    // 3. Render 2x3 Level Cards Grid
    this.els.levelsGrid.innerHTML = '';
    for (const room of currentPack.rooms) {
      const globalIdx = allRooms.findIndex((r) => r.id === room.id);
      const locked = this.isRoomLocked(room);
      const cleared = this.clearedBootcampIds.has(room.id);
      const stats = allStats[room.id];
      const zeroDeath = cleared && stats && stats.bestDeaths === 0;
      const cols = room.cols ?? GRID_COLS;
      const cpCount = room.tiles.filter((t) => t === Tile.CHECKPOINT).length;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card';
      if (cleared) card.classList.add('is-cleared');
      if (locked) card.classList.add('is-locked');
      if (room.isFreeTeaser) card.classList.add('is-teaser');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'level-thumb-wrap';

      const canvas = document.createElement('canvas');
      canvas.width = GRID_COLS * 12;
      canvas.height = GRID_ROWS * 12;
      canvas.className = 'level-thumb-canvas';
      this.drawLevelCardThumb(canvas, room);
      thumbWrap.appendChild(canvas);

      if (locked) {
        const veil = document.createElement('div');
        veil.className = 'level-lock-veil';
        veil.innerHTML = `
          <span class="level-lock-icon">🔒 PRO</span>
          ${room.teaserClearRate ? `<span class="level-lock-rate">CLEAR RATE ${room.teaserClearRate} 💀</span>` : ''}
        `;
        thumbWrap.appendChild(veil);
      } else if (room.isFreeTeaser) {
        const tag = document.createElement('span');
        tag.className = 'level-teaser-tag';
        tag.textContent = 'FREE TEASER';
        thumbWrap.appendChild(tag);
      } else if (cols > GRID_COLS) {
        const tag = document.createElement('span');
        tag.className = 'level-length-tag';
        tag.textContent = cpCount > 0 ? `WIDE • ${cpCount} CP` : 'WIDE';
        thumbWrap.appendChild(tag);
      }

      const meta = document.createElement('div');
      meta.className = 'level-card-meta';
      const bestTimeStr = stats ? `${(stats.bestTicks / 60).toFixed(2)}s` : '';
      meta.innerHTML = `
        <div class="level-card-top">
          <strong class="level-card-name">${this.escapeHtml(room.name)}</strong>
          <span class="level-card-badges">
            ${zeroDeath ? '<span class="gold-skull-badge" title="0-Death Clear">🏆</span>' : ''}
            ${cleared ? '<span class="cleared-check-badge">✓</span>' : ''}
          </span>
        </div>
        <div class="level-card-sub">${this.escapeHtml(room.subtitle ?? '')}</div>
        ${bestTimeStr ? `<div class="level-card-best">BEST ${bestTimeStr}</div>` : ''}
      `;

      card.appendChild(thumbWrap);
      card.appendChild(meta);
      card.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        if (locked) {
          this.openProModal();
          return;
        }
        if (globalIdx >= 0) {
          getPlatformBridge().setStorage(ONBOARDED_KEY, '1');
          this.closeLevelsModal();
          this.startBootcampRoom(globalIdx);
        }
      });
      this.els.levelsGrid.appendChild(card);
    }
  }

  private openSplash(): void {
    this.mode = 'splash';
    this.input.clearAll();
    this.els.publishModal.classList.add('hidden');
    this.syncSplashUI();
    this.syncModeUI();
    this.homeAttract.reset();
    window.requestAnimationFrame(() => {
      this.homeAttract.resize();
      this.homeAttract.render(performance.now(), 1);
    });
  }

  private syncSplashUI(): void {
    const onboarded = getPlatformBridge().getStorage(ONBOARDED_KEY) === '1';
    const clearedCount = this.clearedBootcampIds.size;

    if (this.pendingChallengeRoom) {
      const code = this.pendingChallengeRoom.code ?? 'USER';
      this.els.splashEyebrow.textContent = `CHALLENGE RECEIVED • #${code}`;
      this.els.splashTagline.textContent = `"${this.pendingChallengeRoom.name}" — Beat the creator!`;
      this.els.splashTagline.classList.remove('hidden');
      this.els.btnSplashPlay.textContent = '▶ ACCEPT CHALLENGE';
      this.els.btnSplashBootcampAlt.classList.remove('hidden');
    } else {
      this.els.splashEyebrow.textContent = 'TRUST NOTHING.';
      this.els.splashTagline.classList.add('hidden');
      this.els.btnSplashBootcampAlt.classList.add('hidden');

      const totalRooms = this.getBootcampRooms().length;
      if (clearedCount > 0 && clearedCount < totalRooms) {
        this.els.btnSplashPlay.textContent = '▶ CONTINUE';
      } else {
        this.els.btnSplashPlay.textContent = '▶ PLAY';
      }
    }

    this.els.splashHowToBadge.classList.toggle('hidden', onboarded);
  }

  private startFromSplash(): void {
    getPlatformBridge().setStorage(ONBOARDED_KEY, '1');
    if (this.pendingChallengeRoom) {
      const room = this.pendingChallengeRoom;
      this.pendingChallengeRoom = null;
      this.startPlayRoom(room, true);
    } else {
      this.startBootcampRoom(this.getNextBootcampIndex());
    }
  }

  private startBootcampRoom(index: number): void {
    const rooms = this.getBootcampRooms();
    const safeIdx = Math.max(0, Math.min(rooms.length - 1, index));
    this.bootcampIndex = safeIdx;
    this.isChallengeUrlRoom = false;
    this.startPlayRoom(rooms[safeIdx], false);
  }

  private startPlayRoom(room: RoomData, isChallenge: boolean): void {
    this.mode = 'play';
    this.activeRoom = room;
    this.isChallengeUrlRoom = isChallenge;
    this.deathsInRoom = 0;
    this.failedRuns = [];
    this.splats = [];
    this.smearedAnvils.clear();
    this.activeCheckpoint = null;
    this.activatedCheckpoints.clear();
    this.xrayActive = false;
    this.hitStopCountdown = 0;
    this.pendingDeathBurst = null;
    this.respawnCountdown = 0;
    this.winDelayCountdown = 0;
    this.renderer.clearEffects();

    this.restartCurrentRun(false);
    this.syncModeUI();
  }

  private restartCurrentRun(preserveXray: boolean): void {
    if (!preserveXray) {
      this.xrayActive = false;
    }
    this.sim = new Simulation(this.activeRoom, {
      checkpointSpawn: this.activeCheckpoint,
      activatedCheckpoints: this.activatedCheckpoints,
    });
    this.renderer.snapCamera(this.sim);
    this.currentInputs = [];
    this.hitStopCountdown = 0;
    this.pendingDeathBurst = null;
    this.respawnCountdown = 0;
    this.winDelayCountdown = 0;
    this.input.resetForNewRun();

    this.ghostSims = this.activeCheckpoint
      ? []
      : this.failedRuns.map(() => new Simulation(this.activeRoom));
    this.syncHudValues();
    this.syncXrayVisibility();
  }

  private openEditor(opts?: { promptLayout?: boolean }): void {
    if (opts?.promptLayout) {
      this.openLayoutPicker(true);
      return;
    }
    this.mode = 'editor';
    this.els.editorNameInput.value = this.editor.roomName;
    this.els.publishModal.classList.add('hidden');
    this.syncModeUI();
  }

  private renderLayoutPickerOptions(): void {
    this.els.layoutPickerGrid.innerHTML = '';
    this.contentStore.getBuilderStarters().forEach((tpl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'layout-option';
      btn.dataset.layoutIndex = String(idx);

      const canvas = document.createElement('canvas');
      canvas.width = GRID_COLS * 12;
      canvas.height = GRID_ROWS * 12;
      canvas.className = 'layout-thumb-canvas';
      this.drawLayoutThumb(canvas, tpl.tiles);

      const label = document.createElement('span');
      label.className = 'layout-option-name';
      label.textContent = tpl.name;

      btn.appendChild(canvas);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        this.pendingLayoutIndex = idx;
        this.syncLayoutPickerSelection();
      });
      this.els.layoutPickerGrid.appendChild(btn);
    });
  }

  private drawLayoutThumb(canvas: HTMLCanvasElement, tiles: readonly TileType[]): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = 12;
    ctx.fillStyle = '#f3e9d7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const t = tiles[tileIndex(c, r)];
        const x = c * s;
        const y = r * s;
        if (t === Tile.SOLID) {
          ctx.fillStyle = '#4a3b34';
          ctx.fillRect(x, y, s, s);
          ctx.strokeStyle = '#352a25';
          ctx.lineWidth = 0.7;
          ctx.strokeRect(x + 0.35, y + 0.35, s - 0.7, s - 0.7);
        } else if (t === Tile.START) {
          ctx.fillStyle = '#f95738';
          ctx.fillRect(x + 2, y + 2, s - 4, s - 2);
        } else if (t === Tile.EXIT || t === Tile.RUNNING_EXIT) {
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(x + 2, y + 1, s - 4, s - 1);
        } else if (t === Tile.SPIKE) {
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.moveTo(x + 1, y + s);
          ctx.lineTo(x + s * 0.5, y + 3);
          ctx.lineTo(x + s - 1, y + s);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  private syncLayoutPickerSelection(): void {
    const options = this.els.layoutPickerGrid.querySelectorAll<HTMLButtonElement>('.layout-option');
    options.forEach((opt) => {
      opt.classList.toggle('is-selected', Number(opt.dataset.layoutIndex) === this.pendingLayoutIndex);
    });
  }

  private openLayoutPicker(fromHome: boolean): void {
    this.layoutPickerOpen = true;
    this.layoutPickerFromHome = fromHome;
    this.pendingLayoutIndex = this.editor.starterIndex;
    this.els.layoutPickerTitle.textContent = fromHome ? 'Choose a Base Layout' : 'Switch Base Layout';
    this.els.btnConfirmLayout.textContent = fromHome ? 'Start Building ▶' : 'Switch Layout';
    this.syncLayoutPickerSelection();
    this.els.layoutPickerModal.classList.remove('hidden');
  }

  private closeLayoutPicker(apply: boolean): void {
    this.layoutPickerOpen = false;
    this.els.layoutPickerModal.classList.add('hidden');
    if (apply) {
      const tpl = this.editor.selectStarter(this.pendingLayoutIndex);
      if (this.layoutPickerFromHome) {
        this.openEditor({ promptLayout: false });
      }
      this.showToast(`Layout: ${tpl.name}`);
    }
  }

  private renderGuideControls(): void {
    // 1. Slide dot buttons
    this.els.guideDots.innerHTML = '';
    HOWTO_SLIDES.forEach((slide) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'guide-dot';
      dot.dataset.slide = String(slide.index);
      dot.setAttribute('aria-label', `Step ${slide.index + 1}`);
      dot.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        this.setGuideSlide(slide.index);
      });
      this.els.guideDots.appendChild(dot);
    });

    // 2. 6-Trap Field Guide selector chips
    this.els.trapChipsGrid.innerHTML = '';
    TRAP_GUIDE_ITEMS.forEach((trap, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'trap-chip';
      btn.dataset.trapIndex = String(idx);
      btn.innerHTML = `
        <span class="trap-chip-dot" style="background:${trap.accent}"></span>
        <span class="trap-chip-name">${trap.name}</span>
      `;
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        this.setGuideTrap(idx);
      });
      this.els.trapChipsGrid.appendChild(btn);
    });
  }

  private openGuideModal(
    tab: GuideTab = 'howto',
    slide: GuideSlideIndex = 0,
    allowTraps = false,
  ): void {
    this.guideOpen = true;
    this.guideAllowTraps = allowTraps;
    this.guideOpenedFromHome = this.mode === 'splash';
    this.guideTab = allowTraps ? tab : 'howto';
    this.guideSlide = slide;
    this.input.clearAll();
    this.renderer.clearShake();
    this.homeAttract.clearShake();
    this.els.guideModal.classList.remove('hidden');
    this.syncGuideUI();
    this.guidePlayer.setView(this.guideTab, this.guideSlide, this.guideTrapIndex);
    window.requestAnimationFrame(() => {
      this.guidePlayer.resize();
      this.guidePlayer.render(performance.now(), 1);
    });
  }

  private closeGuideModal(): void {
    this.guideOpen = false;
    this.guideOpenedFromHome = false;
    this.els.guideModal.classList.add('hidden');
    getPlatformBridge().setStorage(ONBOARDED_KEY, '1');
    if (this.mode === 'splash') {
      this.syncSplashUI();
    }
    this.input.clearAll();
  }

  private setGuideTab(tab: GuideTab): void {
    this.guideTab = tab;
    this.syncGuideUI();
    this.guidePlayer.setView(this.guideTab, this.guideSlide, this.guideTrapIndex);
    this.guidePlayer.resize();
  }

  private setGuideSlide(slide: GuideSlideIndex): void {
    this.guideSlide = slide;
    this.syncGuideUI();
    this.guidePlayer.setView('howto', this.guideSlide, this.guideTrapIndex);
  }

  private setGuideTrap(index: number): void {
    this.guideTrapIndex = Math.max(0, Math.min(TRAP_GUIDE_ITEMS.length - 1, index));
    this.syncGuideUI();
    this.guidePlayer.setView('traps', this.guideSlide, this.guideTrapIndex);
  }

  private renderGuideControlsStrip(): void {
    const touchLayout = this.touchControlsVisible || this.isMobileLandscapeViewport();
    if (this.guideSlide === 0) {
      if (touchLayout) {
        this.els.guideControlsStrip.innerHTML = `
          <span class="ctrl-item"><span class="kbd-chip">◀ ▶</span> Move</span>
          <span class="ctrl-item"><span class="kbd-chip accent">JUMP</span> Tap / Hold</span>
          <span class="ctrl-item"><span class="kbd-chip">⏸ → 👻</span> Toggle Ghosts</span>
          <span class="ctrl-item"><span class="kbd-chip">1-THUMB</span> Hold Brake · Release Flip</span>
        `;
      } else {
        this.els.guideControlsStrip.innerHTML = `
          <span class="ctrl-item"><span class="kbd-chip">A / D</span> or <span class="kbd-chip">← →</span> Move</span>
          <span class="ctrl-item"><span class="kbd-chip accent">SPACE</span> / <span class="kbd-chip">W</span> Jump</span>
          <span class="ctrl-item"><span class="kbd-chip">👻</span> Toggle Ghosts</span>
          <span class="ctrl-item"><span class="kbd-chip">R</span> Restart</span>
        `;
      }
      this.els.guideControlsStrip.classList.remove('hidden');
    } else if (this.guideSlide === 1) {
      this.els.guideControlsStrip.innerHTML = `
        <span class="ctrl-item"><span class="kbd-chip">CLICK / DRAG</span> Paint</span>
        <span class="ctrl-item"><span class="kbd-chip">RIGHT-CLICK</span> Erase</span>
        <span class="ctrl-item"><span class="kbd-chip accent">LIE</span> Hidden in Play Mode</span>
      `;
      this.els.guideControlsStrip.classList.remove('hidden');
    } else {
      this.els.guideControlsStrip.innerHTML = `
        <span class="ctrl-item"><span class="kbd-chip">INBOX</span> Saved Fail-Reels</span>
        <span class="ctrl-item"><span class="kbd-chip">LOAD</span> Paste Link or #CODE</span>
        <span class="ctrl-item"><span class="kbd-chip accent">9:16</span> Shorts Frame</span>
      `;
      this.els.guideControlsStrip.classList.remove('hidden');
    }
  }

  private syncGuideUI(): void {
    const isHowTo = !this.guideAllowTraps || this.guideTab === 'howto';
    // Keep How-to-Play (Home/Play) and Trap Guide (Build) cleanly separated per CUJ!
    this.els.guideTabsWrap.classList.add('hidden');
    this.els.guideTabHowTo.classList.toggle('is-active', isHowTo);
    this.els.guideTabHowTo.setAttribute('aria-selected', String(isHowTo));
    this.els.guideTabTraps.classList.toggle('is-active', !isHowTo);
    this.els.guideTabTraps.setAttribute('aria-selected', String(!isHowTo));
    this.els.guideHowToPanel.classList.toggle('hidden', !isHowTo);
    this.els.guideTrapsPanel.classList.toggle('hidden', isHowTo);

    if (isHowTo) {
      const meta = HOWTO_SLIDES[this.guideSlide];
      this.els.guideEyebrow.textContent = meta.eyebrow;
      this.els.guideTitle.textContent = meta.title;
      this.els.guideBody.textContent = meta.body;
      this.els.guideBullets.innerHTML = meta.bullets.map((b) => `<li>${b}</li>`).join('');
      this.renderGuideControlsStrip();

      const dots = this.els.guideDots.querySelectorAll<HTMLButtonElement>('.guide-dot');
      dots.forEach((dot) => {
        dot.classList.toggle('is-active', Number(dot.dataset.slide) === this.guideSlide);
      });

      this.els.btnGuidePrev.classList.toggle('hidden', this.guideSlide === 0);
      this.els.btnGuideNext.classList.toggle('hidden', this.guideSlide === HOWTO_SLIDES.length - 1);
      if (this.guideOpenedFromHome) {
        this.els.btnGuidePlay.textContent =
          this.guideSlide === HOWTO_SLIDES.length - 1 ? 'PLAY NOW ▶' : 'Skip & Play ▶';
      } else {
        this.els.btnGuidePlay.textContent = '▶ Resume Game';
      }
    } else {
      const trap = TRAP_GUIDE_ITEMS[this.guideTrapIndex];
      this.els.trapTagline.innerHTML = `<span class="trap-badge-pill" style="border-color:${trap.accent}; color:${trap.accent}">${trap.badge}</span> ${trap.tagline}`;
      this.els.trapDetail.textContent = trap.detail;

      const chips = this.els.trapChipsGrid.querySelectorAll<HTMLButtonElement>('.trap-chip');
      chips.forEach((chip) => {
        chip.classList.toggle('is-active', Number(chip.dataset.trapIndex) === this.guideTrapIndex);
      });
    }
  }

  private beginVerifyToPublish(): void {
    const check = this.editor.validate();
    if (!check.ok) {
      soundEngine.playDeath();
      this.showToast(check.error ?? 'Invalid room');
      return;
    }
    this.mode = 'verify';
    this.activeRoom = this.editor.toRoomData();
    this.isChallengeUrlRoom = false;
    this.deathsInRoom = 0;
    this.failedRuns = [];
    this.splats = [];
    this.smearedAnvils.clear();
    this.activeCheckpoint = null;
    this.activatedCheckpoints.clear();
    this.xrayActive = false;
    this.renderer.clearEffects();
    this.restartCurrentRun(false);
    this.syncModeUI();
    this.showToast('Beat your own room once to prove it is possible!');
  }

  private async handleVerifySuccess(): Promise<void> {
    const tiles = [...this.editor.tiles];
    const name = this.editor.roomName.trim() || 'My Evil Trap';
    const result = await getBackendServices().rooms.publishVerifiedRoom({
      name,
      tiles,
      verifyInputs: [...this.currentInputs],
      verifyTicks: this.sim.activeTicks || this.sim.tick,
    });
    const { code, payload } = result;
    const share = buildShareLinkOrCode(code, payload);

    const publishedRoom: RoomData = {
      id: `custom-${code}`,
      code,
      name: result.name,
      subtitle: `Challenge #${code}`,
      tiles,
      isCustom: true,
      verified: true,
    };

    this.updateInboxBadge();

    this.lastPublished = {
      code,
      name: result.name,
      payload,
      shareValue: share.value,
      isUrl: share.isUrl,
      room: publishedRoom,
    };

    this.els.publishCode.textContent = `#${code}`;
    this.els.publishUrlInput.value = share.value;
    this.els.btnCopyLink.textContent = share.isUrl ? '📋 Copy Link' : '📋 Copy Room Code';
    this.els.publishDesc.textContent = share.isUrl
      ? "You proved it's beatable. Share this zero-server link (or paste into LOAD) to wreck friends—or unleash 6 victims right now."
      : "You proved it's beatable. Copy this Room Code string and paste it into LOAD to share & play—or unleash 6 victims right now.";
    this.els.publishModal.classList.remove('hidden');
    getPlatformBridge().haptic('success');
  }

  private openSettingsModal(): void {
    this.settingsOpen = true;
    this.input.clearAll();
    this.renderer.clearShake();
    this.homeAttract.clearShake();
    this.syncSoundButton();
    this.syncAccountUI();
    this.els.settingsModal.classList.remove('hidden');
  }

  private closeSettingsModal(): void {
    this.settingsOpen = false;
    this.els.settingsModal.classList.add('hidden');
  }

  private openAccountModal(promptMode: 'standard' | 'milestone' = 'standard'): void {
    this.accountOpen = true;
    this.accountPromptMode = promptMode;
    this.input.clearAll();
    this.renderer.clearShake();
    this.homeAttract.clearShake();
    this.els.accountError.classList.add('hidden');
    this.els.accountSuccess.classList.add('hidden');
    this.els.authPasswordInput.value = '';
    if (promptMode === 'milestone') {
      this.authFormMode = 'signup';
    }
    this.syncAccountUI();
    this.els.accountModal.classList.remove('hidden');
  }

  private closeAccountModal(): void {
    this.accountOpen = false;
    this.els.accountModal.classList.add('hidden');
    this.els.accountError.classList.add('hidden');
    this.els.accountSuccess.classList.add('hidden');
    const nextIdx = this.pendingNextRoomIndex;
    this.pendingNextRoomIndex = null;
    this.accountPromptMode = 'standard';
    if (nextIdx !== null) {
      this.startBootcampRoom(nextIdx);
    }
  }

  private setAuthFormMode(mode: 'signin' | 'signup', clearError = true): void {
    this.authFormMode = mode;
    const isSignUp = mode === 'signup';
    this.els.btnAuthModeSignIn.classList.toggle('is-active', !isSignUp);
    this.els.btnAuthModeSignUp.classList.toggle('is-active', isSignUp);
    this.els.authNameInput.classList.toggle('hidden', !isSignUp);
    this.els.authPasswordInput.autocomplete = isSignUp ? 'new-password' : 'current-password';
    if (!this.accountBusy) {
      this.els.btnAuthEmailSubmit.textContent = isSignUp ? 'Create Account' : 'Sign In with Email';
    }
    if (clearError) {
      this.els.accountError.classList.add('hidden');
    }
  }

  private setAccountBusy(
    busy: boolean,
    action?: 'google' | 'signin' | 'signup' | 'sync' | 'signout',
  ): void {
    this.accountBusy = busy;
    this.els.btnAuthGoogle.disabled = busy;
    this.els.btnAuthEmailSubmit.disabled = busy;
    this.els.btnAccountSync.disabled = busy;
    this.els.btnAccountSignOut.disabled = busy;
    this.els.btnSettingsSignOut.disabled = busy;

    if (busy) {
      if (action === 'google') {
        this.els.btnAuthGoogle.innerHTML = '<span class="btn-spinner dark"></span><span>Connecting Google...</span>';
      } else if (action === 'signup') {
        this.els.btnAuthEmailSubmit.innerHTML = '<span class="btn-spinner dark"></span><span>Creating account...</span>';
      } else if (action === 'signin') {
        this.els.btnAuthEmailSubmit.innerHTML = '<span class="btn-spinner dark"></span><span>Signing in...</span>';
      } else if (action === 'sync') {
        this.els.btnAccountSync.innerHTML = '<span class="btn-spinner dark"></span><span>Syncing...</span>';
      } else if (action === 'signout') {
        this.els.btnAccountSignOut.innerHTML = '<span class="btn-spinner"></span><span>Signing out...</span>';
        this.els.btnSettingsSignOut.innerHTML = '<span class="btn-spinner"></span><span>Signing out...</span>';
      }
    } else {
      this.els.btnAuthGoogle.innerHTML = '<span class="google-g">G</span><span>Continue with Google</span>';
      this.els.btnAuthEmailSubmit.textContent =
        this.authFormMode === 'signup' ? 'Create Account' : 'Sign In with Email';
      this.els.btnAccountSync.textContent = '↻ Sync Now';
      this.els.btnAccountSignOut.textContent = 'Sign Out';
      this.els.btnSettingsSignOut.textContent = 'Sign Out';
    }
  }

  private withAuthTimeout<T>(promise: Promise<T>, ms = 15000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject({ code: 'auth/timeout' });
      }, ms);
      promise.then(
        (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
      );
    });
  }

  private showAccountError(msg: string): void {
    this.els.accountError.textContent = msg;
    this.els.accountError.classList.remove('hidden');
    soundEngine.playDeath();
    this.els.accountError.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  private showAccountSuccess(msg: string): void {
    this.els.accountSuccess.textContent = msg;
    this.els.accountSuccess.classList.remove('hidden');
    this.els.accountModal.querySelector('.modal-card')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private syncAccountUI(): void {
    const services = getBackendServices();
    const user = this.currentUser ?? services.auth.getCurrentUser();
    const isSignedIn = Boolean(user && !user.isAnonymous);
    const displayName = user?.displayName || user?.handle || 'Guest';
    const color = user?.avatarColor || '#f95738';
    const isMilestone = this.accountPromptMode === 'milestone';

    // Settings Modal: show Sign Out ONLY for signed-in (existing) users; Sign In for guests
    this.els.settingsGuestSection.classList.toggle('hidden', isSignedIn || !services.isCloudEnabled);
    this.els.settingsSignedInSection.classList.toggle('hidden', !isSignedIn);
    this.els.settingsAccountName.textContent = displayName;
    this.els.settingsAccountSub.textContent = user?.email || 'Cloud synced';

    // Account Modal Header (contextual copy for 2-level Milestone vs Standard Sign In)
    if (isMilestone && !isSignedIn) {
      const cleared = Math.max(SAVE_PROGRESS_MILESTONE, this.clearedBootcampIds.size);
      this.els.accountEyebrow.textContent = 'PROGRESS MILESTONE';
      this.els.accountTitle.textContent = 'Save Your Progress?';
      this.els.accountDesc.textContent = `You cleared ${cleared} levels! Sign in to save your progress across devices.`;
    } else {
      this.els.accountEyebrow.textContent = 'ACCOUNT & CLOUD SYNC';
      this.els.accountTitle.textContent = isSignedIn ? 'Account' : 'Sign In';
      this.els.accountDesc.textContent =
        'Sign in to save your progress & traps across devices—your current progress stays intact.';
    }

    // Account Modal Profile Card
    this.els.accountAvatar.style.background = color;
    this.els.accountAvatar.textContent = displayName.charAt(0).toUpperCase();
    this.els.accountDisplayName.textContent = displayName;
    this.els.accountStatusPill.textContent = isSignedIn ? '☁️ SYNCED' : 'GUEST';
    this.els.accountStatusPill.classList.toggle('is-synced', isSignedIn);
    this.els.accountSub.textContent = isSignedIn
      ? user?.email || 'Cloud account linked'
      : services.isCloudEnabled
        ? 'Playing as guest — progress saved on this device'
        : 'Saved locally on this device';

    // Sections & contextual milestone buttons
    this.els.accountGuestSection.classList.toggle('hidden', isSignedIn);
    this.els.accountSignedInSection.classList.toggle('hidden', !isSignedIn);
    this.els.accountOfflineNote.classList.toggle('hidden', services.isCloudEnabled);
    this.els.accountCloudAuth.classList.toggle('hidden', !services.isCloudEnabled);
    this.els.btnAccountLater.classList.toggle('hidden', !isMilestone || isSignedIn);
    this.els.btnAccountContinue.classList.toggle(
      'hidden',
      !(isSignedIn && this.pendingNextRoomIndex !== null),
    );
    this.setAuthFormMode(this.authFormMode, false);
  }

  private async handleGoogleSignIn(): Promise<void> {
    if (this.accountBusy) return;
    this.els.accountError.classList.add('hidden');
    this.setAccountBusy(true, 'google');
    try {
      const user = await this.withAuthTimeout(getBackendServices().auth.signInWithGoogle());
      this.currentUser = user;
      await this.syncCloudUserData();
      this.syncAccountUI();
      this.showAccountSuccess(`✅ Signed in as ${user.displayName} & synced!`);
      this.showToast(`Signed in as ${user.displayName}!`);
    } catch (err) {
      this.showAccountError(formatAuthError(err));
    } finally {
      this.setAccountBusy(false);
    }
  }

  private async handleEmailAuthSubmit(): Promise<void> {
    if (this.accountBusy) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const email = this.els.authEmailInput.value.trim();
    const password = this.els.authPasswordInput.value;
    const displayName = this.els.authNameInput.value.trim();

    if (!email || !email.includes('@')) {
      this.showAccountError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      this.showAccountError('Password must be at least 6 characters.');
      return;
    }

    const isSignUp = this.authFormMode === 'signup';
    this.els.accountError.classList.add('hidden');
    this.setAccountBusy(true, isSignUp ? 'signup' : 'signin');
    try {
      const auth = getBackendServices().auth;
      const user = await this.withAuthTimeout(
        isSignUp
          ? auth.signUpWithEmail(email, password, displayName || undefined)
          : auth.signInWithEmail(email, password),
      );
      this.currentUser = user;
      this.els.authPasswordInput.value = '';
      await this.syncCloudUserData();
      this.syncAccountUI();
      this.showAccountSuccess(
        isSignUp
          ? `✅ Account created & synced! Welcome, ${user.displayName}!`
          : `✅ Welcome back, ${user.displayName}! Progress synced.`,
      );
      this.showToast(
        isSignUp
          ? `Account created! Welcome, ${user.displayName}!`
          : `Welcome back, ${user.displayName}!`,
      );
    } catch (err) {
      this.showAccountError(formatAuthError(err));
    } finally {
      this.setAccountBusy(false);
    }
  }

  private async handleSignOut(): Promise<void> {
    if (this.accountBusy) return;
    this.setAccountBusy(true, 'signout');
    try {
      const auth = getBackendServices().auth;
      await auth.signOut();
      clearClearedBootcampIds();
      this.clearedBootcampIds.clear();
      getPlatformBridge().removeStorage(SAVE_PROGRESS_PROMPT_KEY);
      const guest = await auth.ensureSignedIn();
      this.currentUser = guest;
      this.els.accountSuccess.classList.add('hidden');
      this.syncAccountUI();
      if (this.mode === 'splash') {
        this.syncSplashUI();
      }
      if (this.settingsOpen) {
        this.closeSettingsModal();
      }
      this.showToast('Signed out');
    } catch (err) {
      this.showAccountError(formatAuthError(err));
    } finally {
      this.setAccountBusy(false);
    }
  }

  private openImportModal(): void {
    this.els.importError.classList.add('hidden');
    this.els.importCodeInput.value = '';
    this.els.importModal.classList.remove('hidden');
    window.setTimeout(() => this.els.importCodeInput.focus(), 20);
  }

  private closeImportModal(): void {
    this.els.importModal.classList.add('hidden');
  }

  private async submitImportedCode(): Promise<void> {
    const raw = this.els.importCodeInput.value.trim();
    if (!raw) {
      this.els.importError.textContent = 'Paste a HURDLEFAIR:#CODE:... payload, ?r=... link, or #CODE first.';
      this.els.importError.classList.remove('hidden');
      return;
    }

    let room = parseImportedRoomInput(raw);

    // Resolve saved/cloud 6-char #CODE via active RoomRepository
    if (!room) {
      room = await getBackendServices().rooms.getRoomByCode(raw);
    }

    if (!room) {
      soundEngine.playDeath();
      this.els.importError.textContent = 'Could not decode or find that room code. Check for missing characters.';
      this.els.importError.classList.remove('hidden');
      return;
    }

    this.closeImportModal();
    const payload = encodeRoomPayload(room.tiles, room.name);
    recordIncomingChallenge(room, payload, true);
    this.updateInboxBadge();
    this.setUrlQueryParam(payload);
    this.startPlayRoom(room, true);
    this.showToast(`Loaded Challenge Room #${room.code ?? ''}!`);
  }

  private launchFailReelForRoom(
    room: RoomData,
    code: string,
    payload: string,
    runNewSimulation: boolean,
    existingRecord?: InboxRoomRecord,
  ): void {
    let summary: FailReelSummary | null = null;
    let record: InboxRoomRecord;

    if (runNewSimulation || !existingRecord || existingRecord.lastFailReel.length === 0) {
      summary = simulateBlindVictims(room, this.failReelSeed);
      record = upsertInboxRoom({
        code,
        name: room.name,
        payload,
        tiles: [...room.tiles],
        runs: summary.runs,
        victims: summary.totalVictims,
        trapped: summary.victimsTrapped,
      });
      this.updateInboxBadge();
    } else {
      record = existingRecord;
    }

    const runs = record.lastFailReel;
    const trappedThisReel = runs.filter((r) => r.wonAtTick < 0).length;
    const clearPct =
      runs.length > 0 ? Math.round(((runs.length - trappedThisReel) / runs.length) * 100) : 0;

    this.mode = 'failreel';
    this.failReelRoom = room;
    this.failReelRecord = record;
    this.failReelRuns = runs;
    this.failReelFinalBanner = `CLEAR RATE: ${clearPct}% • ${trappedThisReel} VICTIM${trappedThisReel === 1 ? '' : 'S'} TRAPPED 💀`;
    this.els.btnReelCopy.textContent = isShareableHttpUrl()
      ? '📋 Copy Challenge Link'
      : '📋 Copy Room Code';
    this.restartFailReelPlayback();
    this.syncModeUI();
  }

  private restartFailReelPlayback(): void {
    if (!this.failReelRoom) return;
    this.failReelTick = 0;
    this.failReelFinishedHold = 0;
    this.failReelSplats = [];
    this.renderer.clearEffects();
    this.failReelSims = this.failReelRuns.map(() => new Simulation(this.failReelRoom!));
    this.sim = new Simulation(this.failReelRoom);
    this.failReelBanner = `${this.failReelSims.length} RUNNERS LIVE • 0 TRAPPED`;
  }

  private openInboxDrawer(): void {
    this.inboxOpen = true;
    // Smart auto-tab: open whichever tab has unread items (prioritizing Incoming Challenges)
    const unreadChallenges = getUnreadInboxCount('challenge');
    const unreadBuilds = getUnreadInboxCount('build');
    if (unreadChallenges > 0) {
      this.activeInboxTab = 'challenge';
    } else if (unreadBuilds > 0) {
      this.activeInboxTab = 'build';
    } else {
      const rooms = loadInboxRooms();
      const hasInCurrent = rooms.some((r) => (r.category ?? 'build') === this.activeInboxTab);
      if (!hasInCurrent && rooms.length > 0) {
        this.activeInboxTab = (rooms[0].category ?? 'build') as InboxCategory;
      }
    }
    this.renderInboxList();
    this.els.inboxDrawer.classList.remove('hidden');
  }

  private switchInboxTab(nextTab: InboxCategory): void {
    if (nextTab === this.activeInboxTab) return;
    // Mark the tab the user just finished viewing as read!
    markInboxCategoryRead(this.activeInboxTab);
    this.activeInboxTab = nextTab;
    this.updateInboxBadge();
    this.renderInboxList();
  }

  private closeInboxDrawer(): void {
    if (this.inboxOpen) {
      // Viewing a tab once marks its items read on close so Home badge clears cleanly!
      markInboxCategoryRead(this.activeInboxTab);
      this.updateInboxBadge();
    }
    this.inboxOpen = false;
    this.els.inboxDrawer.classList.add('hidden');
  }

  private renderInboxList(): void {
    const allRooms = loadInboxRooms();
    const unreadChallenges = getUnreadInboxCount('challenge');
    const unreadBuilds = getUnreadInboxCount('build');

    const isChallenges = this.activeInboxTab === 'challenge';
    this.els.btnInboxTabChallenges.classList.toggle('is-active', isChallenges);
    this.els.btnInboxTabChallenges.setAttribute('aria-selected', String(isChallenges));
    this.els.btnInboxTabBuilds.classList.toggle('is-active', !isChallenges);
    this.els.btnInboxTabBuilds.setAttribute('aria-selected', String(!isChallenges));

    this.els.inboxChallengesBadge.textContent = String(unreadChallenges);
    this.els.inboxChallengesBadge.classList.toggle('hidden', unreadChallenges === 0);
    this.els.inboxBuildsBadge.textContent = String(unreadBuilds);
    this.els.inboxBuildsBadge.classList.toggle('hidden', unreadBuilds === 0);

    const rooms = allRooms.filter((r) => (r.category ?? 'build') === this.activeInboxTab);
    if (rooms.length === 0) {
      if (isChallenges) {
        this.els.inboxList.innerHTML = `
          <div class="inbox-empty">
            <div class="empty-icon">⚔️</div>
            <p><strong>No incoming challenges yet!</strong></p>
            <p>Open a friend's shared link or tap <strong>Load Code</strong> to import a troll room and track your revenge here.</p>
            <button class="tool-btn verify-cta" id="btn-empty-load">📥 Load Challenge Code</button>
          </div>
        `;
        document.getElementById('btn-empty-load')?.addEventListener('click', () => {
          soundEngine.playClick();
          this.closeInboxDrawer();
          this.openImportModal();
        });
      } else {
        this.els.inboxList.innerHTML = `
          <div class="inbox-empty">
            <div class="empty-icon">💀</div>
            <p><strong>No builds published yet!</strong></p>
            <p>Hit <strong>BUILD</strong>, craft a nasty 20-second troll room, beat it to verify, and unleash 6 blind victims to collect fail-reels here.</p>
            <button class="tool-btn verify-cta" id="btn-empty-build">Open Builder</button>
          </div>
        `;
        document.getElementById('btn-empty-build')?.addEventListener('click', () => {
          soundEngine.playClick();
          this.closeInboxDrawer();
          this.openEditor();
        });
      }
      return;
    }

    const copyBtnLabel = isShareableHttpUrl() ? '📋 Link' : '📋 Code';
    this.els.inboxList.innerHTML = '';
    for (const rec of rooms) {
      const isUnread = Boolean(rec.unread);
      const card = document.createElement('div');
      card.className = isUnread ? 'inbox-card is-unread' : 'inbox-card';

      const newPill = isUnread ? '<span class="inbox-new-pill">NEW</span>' : '';

      const toRoom = (): RoomData => ({
        id: `custom-${rec.code}`,
        code: rec.code,
        name: rec.name,
        subtitle: `Challenge #${rec.code}`,
        tiles: [...rec.tiles],
        isCustom: true,
        verified: true,
      });

      if (isChallenges) {
        const statusHtml = rec.clearedByMe
          ? `<span class="challenge-status-pill is-cleared">✓ BEATEN${rec.myBestDeaths !== undefined ? ` • ${rec.myBestDeaths} 💀` : ''}</span>`
          : `<span class="challenge-status-pill">UNBEATEN • BEAT THE CREATOR</span>`;

        card.innerHTML = `
          <div class="inbox-card-top">
            <div>
              <div class="inbox-name">${newPill}${this.escapeHtml(rec.name)} <span class="code-pill small">#${rec.code}</span></div>
              <div class="inbox-stats">${statusHtml}</div>
            </div>
            <button class="icon-btn mini danger-icon" data-action="delete" title="Remove challenge">✕</button>
          </div>
          <div class="inbox-card-actions">
            <button class="tool-btn primary-accent" data-action="play">▶ Play Challenge</button>
            <button class="tool-btn" data-action="copy">${copyBtnLabel}</button>
          </div>
        `;
      } else {
        const clearRate =
          rec.totalVictims > 0
            ? Math.round(((rec.totalVictims - rec.totalTrapped) / rec.totalVictims) * 100)
            : 0;
        card.innerHTML = `
          <div class="inbox-card-top">
            <div>
              <div class="inbox-name">${newPill}${this.escapeHtml(rec.name)} <span class="code-pill small">#${rec.code}</span></div>
              <div class="inbox-stats">
                ${
                  rec.totalVictims > 0
                    ? `CLEAR RATE: <strong>${clearRate}%</strong> • <strong>${rec.totalTrapped}/${rec.totalVictims}</strong> VICTIMS TRAPPED 💀`
                    : 'Verified • No victims run yet'
                }
              </div>
            </div>
            <button class="icon-btn mini danger-icon" data-action="delete" title="Delete build">✕</button>
          </div>
          <div class="inbox-card-actions">
            <button class="tool-btn verify-cta" data-action="reel">▶ ${rec.lastFailReel.length > 0 ? 'Watch Fail-Reel' : 'Run 6 Victims'}</button>
            <button class="tool-btn" data-action="more">💀 +6 Victims</button>
            <button class="tool-btn" data-action="copy">${copyBtnLabel}</button>
            <button class="tool-btn" data-action="play">Play</button>
            <button class="tool-btn" data-action="edit">Edit</button>
          </div>
        `;
      }

      card.querySelector('[data-action="reel"]')?.addEventListener('click', () => {
        soundEngine.playClick();
        markInboxRoomRead(rec.code);
        this.updateInboxBadge();
        this.closeInboxDrawer();
        this.launchFailReelForRoom(
          toRoom(),
          rec.code,
          rec.payload,
          rec.lastFailReel.length === 0,
          rec,
        );
      });

      card.querySelector('[data-action="more"]')?.addEventListener('click', () => {
        soundEngine.playClick();
        markInboxRoomRead(rec.code);
        this.updateInboxBadge();
        this.closeInboxDrawer();
        this.failReelSeed++;
        this.launchFailReelForRoom(toRoom(), rec.code, rec.payload, true, rec);
      });

      card.querySelector('[data-action="copy"]')?.addEventListener('click', async () => {
        soundEngine.playClick();
        markInboxRoomRead(rec.code);
        this.updateInboxBadge();
        this.renderInboxList();
        const share = buildShareLinkOrCode(rec.code, rec.payload);
        const ok = await getPlatformBridge().copyToClipboard(share.value);
        this.showToast(
          ok ? `Copied #${rec.code} ${share.isUrl ? 'challenge link' : 'room code'}!` : 'Copy failed',
        );
      });

      card.querySelector('[data-action="play"]')?.addEventListener('click', () => {
        soundEngine.playClick();
        markInboxRoomRead(rec.code);
        this.updateInboxBadge();
        this.closeInboxDrawer();
        this.setUrlQueryParam(rec.payload);
        this.startPlayRoom(toRoom(), true);
      });

      card.querySelector('[data-action="edit"]')?.addEventListener('click', () => {
        soundEngine.playClick();
        markInboxRoomRead(rec.code);
        this.updateInboxBadge();
        this.closeInboxDrawer();
        this.editor.loadFromRoom(toRoom());
        this.openEditor();
      });

      card.querySelector('[data-action="delete"]')?.addEventListener('click', () => {
        soundEngine.playClick();
        deleteInboxRoom(rec.code);
        this.updateInboxBadge();
        this.renderInboxList();
      });

      this.els.inboxList.appendChild(card);
    }
  }

  private syncModeUI(): void {
    const isSplash = this.mode === 'splash';
    const isEditor = this.mode === 'editor';
    const isVerify = this.mode === 'verify';
    const isFailReel = this.mode === 'failreel';
    const isPlay = this.mode === 'play';

    this.els.shell.classList.toggle('mode-splash', isSplash);
    this.els.shell.classList.toggle('mode-play', isPlay);
    this.els.shell.classList.toggle('mode-editor', isEditor);
    this.els.shell.classList.toggle('mode-verify', isVerify);
    this.els.shell.classList.toggle('mode-failreel', isFailReel);
    this.els.splashScreen.classList.toggle('hidden', !isSplash);

    if (this.pauseOpen) {
      this.closePauseModal();
    }

    this.els.btnBuild.textContent = '🏠 HOME';
    this.els.btnBuild.classList.toggle('hidden', !isEditor);
    this.els.btnPause.classList.toggle('hidden', isEditor || isSplash);
    this.els.btnGhosts.classList.toggle('hidden', isEditor || isFailReel);
    this.els.btnPadToggle.classList.toggle('hidden', isEditor || isFailReel);

    this.els.editorDock.classList.toggle('hidden', !isEditor);
    this.els.failReelDock.classList.toggle('hidden', !isFailReel);
    this.els.verifyBar.classList.toggle('hidden', !isVerify);
    this.els.challengeWinBanner.classList.add('hidden');

    if (isPlay && this.isChallengeUrlRoom) {
      const code = this.activeRoom.code ?? 'CUSTOM';
      const bannerText = document.getElementById('challenge-banner-text');
      if (bannerText) {
        bannerText.textContent = `CHALLENGE ROOM #${code} — BEAT THE CREATOR`;
      }
      this.els.challengeBanner.classList.remove('hidden');
    } else {
      this.els.challengeBanner.classList.add('hidden');
    }

    const showRoomArrows = isPlay && !this.isChallengeUrlRoom;
    const totalRooms = this.getBootcampRooms().length;
    const showPrevArrow = showRoomArrows && this.bootcampIndex > 0;
    const showNextArrow = showRoomArrows && this.bootcampIndex < totalRooms - 1;
    this.els.btnPrevRoom.classList.toggle('hidden', !showPrevArrow);
    this.els.btnNextRoom.classList.toggle('hidden', !showNextArrow);
    this.els.btnMobilePrev.classList.toggle('hidden', !showPrevArrow);
    this.els.btnMobileNext.classList.toggle('hidden', !showNextArrow);

    let roomChipText: string;
    if (isEditor) {
      roomChipText = 'BUILDER';
      this.els.roomSubtitle.textContent = '14×9 Troll-Room Maker — Paint traps, beat it to publish.';
    } else if (isVerify) {
      roomChipText = 'VERIFY';
      this.els.roomSubtitle.textContent = `${this.activeRoom.name} — Prove it is beatable.`;
    } else if (isFailReel && this.failReelRecord) {
      roomChipText = `REEL #${this.failReelRecord.code}`;
      this.els.roomSubtitle.textContent = `Watching 6 Blind Victims attempt "${this.failReelRecord.name}"`;
    } else if (this.isChallengeUrlRoom) {
      roomChipText = `#${this.activeRoom.code ?? 'USER'}`;
      this.els.roomSubtitle.textContent = `${this.activeRoom.name} — Creator Verified`;
    } else {
      const cleared = this.clearedBootcampIds.has(this.activeRoom.id) ? ' ✓' : '';
      const num = String(this.bootcampIndex + 1).padStart(2, '0');
      roomChipText = `LEVEL ${num}${cleared}`;
      // Deadpan minimal label — zero trap spoilers!
      this.els.roomSubtitle.textContent = `${this.activeRoom.name} — ${this.activeRoom.subtitle ?? ''}`;
    }

    this.els.roomLabel.textContent = roomChipText;
    this.els.mobileRoomPill.textContent = roomChipText;

    this.syncHudValues();
    this.syncXrayVisibility();
    this.syncTouchVisibility();
    this.renderer.resize();
    this.renderFrame(performance.now());
    window.requestAnimationFrame(() => this.handleViewportResize());
  }

  private syncHudValues(): void {
    const deathsText = String(this.deathsInRoom);
    if (deathsText !== this.lastDeathsText) {
      this.lastDeathsText = deathsText;
      this.els.deathsVal.textContent = deathsText;
      this.els.mobileDeathsVal.textContent = deathsText;
    }
    // Room timer stays at 0.00s until the player's FIRST movement input!
    const secs =
      this.mode === 'failreel'
        ? (this.failReelTick / 60).toFixed(2)
        : (this.sim.activeTicks / 60).toFixed(2);
    const timerText = `${secs}s`;
    if (timerText !== this.lastTimerText) {
      this.lastTimerText = timerText;
      this.els.timerVal.textContent = timerText;
      this.els.mobileTimerVal.textContent = timerText;
    }
  }

  private syncXrayVisibility(): void {
    const canShow =
      this.mode === 'play' &&
      this.deathsInRoom >= 6 &&
      !this.xrayActive &&
      !this.xrayUnlocking;
    this.els.xrayBar.classList.toggle('hidden', !canShow);
  }

  private syncTouchVisibility(): void {
    const show = this.isTouchDockActive();
    this.els.touchDock.classList.toggle('hidden', !show);
    this.els.btnPadToggle.classList.toggle('is-active', this.touchControlsVisible);
  }

  private syncSoundButton(): void {
    const icon = soundEngine.muted ? '🔇' : '🔊';
    const label = soundEngine.muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    this.els.btnSound.textContent = icon;
    this.els.btnSettingsSound.textContent = label;
    this.els.btnPauseSound.textContent = label;
  }

  private syncGhostButton(): void {
    this.els.btnGhosts.classList.toggle('is-active', this.showGhosts);
    this.els.btnPauseGhosts.textContent = this.showGhosts ? '👻 Ghosts: ON' : '👻 Ghosts: OFF';
  }

  private updateInboxBadge(): void {
    const unreadCount = getUnreadInboxCount();
    this.els.splashInboxBadge.textContent = String(unreadCount);
    this.els.splashInboxBadge.classList.toggle('hidden', unreadCount === 0);
  }

  private showToast(msg: string): void {
    this.els.toast.textContent = msg;
    this.els.toast.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.els.toast.classList.add('hidden');
    }, 2400);
  }

  private setUrlQueryParam(payload: string): void {
    if (!isShareableHttpUrl()) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('r', payload);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
  }

  private clearUrlQueryParam(): void {
    if (!isShareableHttpUrl()) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('r');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private findSolidFloorYBelow(
    tiles: readonly TileType[],
    col: number,
    startY: number,
    cols = this.sim.cols,
    rows = this.sim.rows,
  ): number | null {
    const safeCol = Math.max(0, Math.min(cols - 1, col));
    const startRow = Math.max(0, Math.min(rows - 1, Math.floor(startY / TILE_SIZE)));
    for (let r = startRow; r < rows; r++) {
      const t = tiles[tileIndex(safeCol, r, cols)];
      if (
        t === Tile.SOLID ||
        t === Tile.DELAYED_SPIKE ||
        t === Tile.GHOST_FLOOR ||
        t === Tile.SIDE_SPIKE
      ) {
        return r * TILE_SIZE;
      }
    }
    return null;
  }

  private createSurfaceSplat(
    x: number,
    y: number,
    cause: DeathCause,
    killerCol?: number,
    killerRow?: number,
    color = SPLAT_COLORS[this.deathsInRoom % SPLAT_COLORS.length],
    tiles: readonly TileType[] = this.sim.tiles,
    cols = this.sim.cols,
    rows = this.sim.rows,
  ): DeathSplat | null {
    let sx = x;
    let sy = y;
    let surface: DeathSplat['surface'] = 'floor';
    let cellIdx: number | undefined;

    if (cause === 'delayed_spike' && killerCol !== undefined && killerRow !== undefined) {
      const dir = getDelayedSpikeDir(tiles, killerCol, killerRow, cols, rows);
      sx = killerCol * TILE_SIZE + TILE_SIZE * 0.5 + ((this.deathsInRoom % 3) - 1) * 6;
      sy = dir === 'up' ? killerRow * TILE_SIZE : (killerRow + 1) * TILE_SIZE;
      surface = dir === 'up' ? 'spike' : 'ceiling';
    } else if (cause === 'spike' && killerCol !== undefined && killerRow !== undefined) {
      sx = killerCol * TILE_SIZE + TILE_SIZE * 0.5 + ((this.deathsInRoom % 3) - 1) * 5;
      sy = (killerRow + 1) * TILE_SIZE - 8;
      surface = 'spike';
      // Tag pit cell index so splats inside Ghost Floor pits stay concealed until collapse!
      cellIdx = tileIndex(killerCol, killerRow, cols);
    } else if (cause === 'anvil' && killerCol !== undefined && killerRow !== undefined) {
      // Attach crush splatter directly to the bottom edge of the Ceiling Slam block!
      this.smearedAnvils.add(`${killerCol},${killerRow}`);
      // Also snap a floor splat onto the nearest solid surface below (NEVER float in empty air!)
      const floorY = this.findSolidFloorYBelow(tiles, killerCol, y, cols, rows);
      if (floorY === null) return null;
      sx = killerCol * TILE_SIZE + TILE_SIZE * 0.5 + ((this.deathsInRoom % 3) - 1) * 4;
      sy = floorY;
      surface = 'anvil';
    } else if (cause === 'void') {
      sy = TILE_SIZE;
      surface = 'ceiling';
    } else {
      const col = Math.max(0, Math.min(cols - 1, Math.floor(x / TILE_SIZE)));
      const floorY = this.findSolidFloorYBelow(tiles, col, y, cols, rows);
      if (floorY === null) return null;
      sy = floorY;
      surface = 'floor';
      cellIdx = tileIndex(col, Math.max(0, Math.floor((floorY - 1) / TILE_SIZE)), cols);
    }

    const worldW = cols * TILE_SIZE;
    const worldH = rows * TILE_SIZE;
    return {
      x: Math.max(12, Math.min(worldW - 12, sx)),
      y: Math.max(12, Math.min(worldH - 6, sy)),
      color,
      radius: 9 + (this.deathsInRoom % 4) * 2,
      seed: this.deathsInRoom * 31 + this.sim.tick,
      surface,
      cellIdx,
    };
  }

  // =========================================================================
  // Fixed 60Hz Simulation Loop & Rendering
  // =========================================================================

  private startLoop(): void {
    this.lastFrameMs = performance.now();
    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.accumulator += rawDt;

      while (this.accumulator >= FIXED_DT) {
        this.stepFixedTick();
        this.accumulator -= FIXED_DT;
      }

      this.renderFrame(now);
      this.rafId = window.requestAnimationFrame(frame);
    };
    this.rafId = window.requestAnimationFrame(frame);
  }

  private stepFixedTick(): void {
    // Freeze particles/shake during 45ms hit-stop for crunchy tactile punch!
    if (this.hitStopCountdown > 0) {
      this.hitStopCountdown--;
      if (this.hitStopCountdown === 0 && this.pendingDeathBurst) {
        const b = this.pendingDeathBurst;
        this.pendingDeathBurst = null;
        this.renderer.spawnDeathGibs(b.x, b.y, '#f95738', b.cause);
        this.respawnCountdown = RESPAWN_TICKS; // 0.15s instant respawn after hit-stop!
      }
      return;
    }

    this.renderer.stepVisuals(this.sim);

    if (this.guideOpen) {
      this.guidePlayer.stepFixedTick();
      return;
    }

    if (
      this.inboxOpen ||
      this.pauseOpen ||
      this.levelsOpen ||
      this.proModalOpen ||
      this.settingsOpen ||
      this.accountOpen ||
      this.layoutPickerOpen ||
      !this.els.publishModal.classList.contains('hidden') ||
      !this.els.bootcampCompleteModal.classList.contains('hidden') ||
      !this.els.importModal.classList.contains('hidden')
    ) {
      return;
    }

    if (this.mode === 'splash') {
      this.homeAttract.stepFixedTick();
      return;
    }

    if (this.mode === 'failreel') {
      this.stepFailReelTick();
      return;
    }

    if (this.mode !== 'play' && this.mode !== 'verify') {
      return;
    }

    const touchActive = this.isTouchDockActive();
    if (touchActive && this.input.touchMode === 'onethumb') {
      this.els.oneThumbDirBadge.textContent =
        this.input.oneThumbDir === 1 ? 'AUTO-RUN ▶' : '◀ AUTO-RUN';
    }

    if (this.respawnCountdown > 0) {
      this.respawnCountdown--;
      if (this.respawnCountdown === 0) {
        this.restartCurrentRun(false);
      }
      return;
    }

    if (this.winDelayCountdown > 0) {
      this.winDelayCountdown--;
      if (this.winDelayCountdown === 0) {
        this.finishWinTransition();
      }
      return;
    }

    const mask = this.input.sampleMask(touchActive);
    const events = this.sim.step(mask);

    // Record inputs & advance live moving death ghosts synced to player's first movement!
    if (this.sim.hasMoved) {
      this.currentInputs.push(mask);
      for (let i = 0; i < this.ghostSims.length; i++) {
        const rec = this.failedRuns[i];
        const gSim = this.ghostSims[i];
        if (gSim.status === 'playing') {
          if (gSim.tick < rec.inputs.length) {
            gSim.step(rec.inputs[gSim.tick]);
          }
          // Once a ghost finishes its recorded run, end it cleanly at its death spot
          // so it NEVER freezes mid-air with stale prevX/prevY shaking!
          if (gSim.status === 'playing' && gSim.tick >= rec.inputs.length) {
            gSim.status = 'dead';
            gSim.player.alive = false;
            gSim.player.x = rec.deathX - gSim.player.w * 0.5;
            gSim.player.y = rec.deathY - gSim.player.h * 0.5;
            gSim.player.prevX = gSim.player.x;
            gSim.player.prevY = gSim.player.y;
          }
        } else {
          gSim.player.prevX = gSim.player.x;
          gSim.player.prevY = gSim.player.y;
        }
      }
    } else {
      for (const gSim of this.ghostSims) {
        gSim.player.prevX = gSim.player.x;
        gSim.player.prevY = gSim.player.y;
      }
    }

    // Defer death gib burst until after 45ms hit-stop freeze frame completes!
    this.renderer.ingestEvents(events, '#f95738', false, true);
    this.dispatchSfxAndHaptics(events);

    for (const ev of events) {
      if (ev.type === 'death') {
        this.deathsInRoom++;
        const splat = this.createSurfaceSplat(ev.x, ev.y, ev.cause, ev.killerCol, ev.killerRow);
        if (splat) {
          this.splats.push(splat);
          if (this.splats.length > 48) this.splats.shift();
        }

        this.failedRuns.push({
          inputs: [...this.currentInputs],
          diedAtTick: this.sim.activeTicks,
          wonAtTick: -1,
          deathX: ev.x,
          deathY: ev.y,
          deathCause: ev.cause,
          color: GHOST_COLORS[this.deathsInRoom % GHOST_COLORS.length],
        });
        if (this.failedRuns.length > 3) this.failedRuns.shift();

        // Trigger 45ms crunchy hit-stop freeze frame before exploding into pixel gibs!
        this.hitStopCountdown = HIT_STOP_TICKS;
        this.pendingDeathBurst = { x: ev.x, y: ev.y, cause: ev.cause };
        this.syncHudValues();
        this.syncXrayVisibility();

        if (!this.firstDeathTipShown && this.mode === 'play') {
          this.firstDeathTipShown = true;
          getPlatformBridge().setStorage(TIP_FIRST_DEATH_KEY, '1');
          this.showToast('💀 Rooms lie! Watch your ghost to time the dodge (disable via 👻 / ⏸).');
        }
      } else if (ev.type === 'checkpoint') {
        this.activeCheckpoint = { col: ev.col, row: ev.row };
        this.activatedCheckpoints.add(`${ev.col},${ev.row}`);
      } else if (ev.type === 'win') {
        this.winDelayCountdown = 36;
      }
    }

    this.syncHudValues();
  }

  private finishWinTransition(): void {
    if (this.mode === 'verify') {
      void this.handleVerifySuccess();
      return;
    }

    if (this.isChallengeUrlRoom) {
      if (this.activeRoom.code) {
        markChallengeCleared(this.activeRoom.code, this.deathsInRoom);
        this.updateInboxBadge();
      }
      const secs = (this.sim.activeTicks / 60).toFixed(2);
      this.els.challengeWinText.textContent = `CHALLENGE #${this.activeRoom.code ?? ''} CLEARED IN ${secs}s (${this.deathsInRoom} deaths)!`;
      this.els.challengeWinBanner.classList.remove('hidden');
      return;
    }

    const clearTicks = this.sim.activeTicks || this.sim.tick;
    this.clearedBootcampIds.add(this.activeRoom.id);
    recordLevelBestStats(this.activeRoom.id, clearTicks, this.deathsInRoom);
    void getBackendServices()
      .progress.recordClear(this.activeRoom.id, clearTicks, this.deathsInRoom)
      .then((updated) => {
        this.clearedBootcampIds = updated;
      });

    const rooms = this.getBootcampRooms();
    const totalRooms = rooms.length;
    if (this.bootcampIndex < totalRooms - 1) {
      const nextIndex = this.bootcampIndex + 1;
      if (this.isRoomLocked(rooms[nextIndex])) {
        this.openProModal();
        return;
      }
      if (this.shouldPromptSaveProgress()) {
        getPlatformBridge().setStorage(SAVE_PROGRESS_PROMPT_KEY, '1');
        this.pendingNextRoomIndex = nextIndex;
        this.openAccountModal('milestone');
        return;
      }
      this.startBootcampRoom(nextIndex);
    } else {
      const secs = (this.sim.activeTicks / 60).toFixed(2);
      this.els.bootcampCompleteStats.textContent = `Level ${String(totalRooms).padStart(2, '0')} cleared in ${secs}s (${this.deathsInRoom} ${this.deathsInRoom === 1 ? 'death' : 'deaths'}). Think you can build something even nastier?`;
      this.renderer.clearShake();
      this.input.clearAll();
      this.els.bootcampCompleteModal.classList.remove('hidden');
      getPlatformBridge().haptic('success');
    }
  }

  private shouldPromptSaveProgress(): boolean {
    const services = getBackendServices();
    if (!services.isCloudEnabled) return false;
    const user = this.currentUser ?? services.auth.getCurrentUser();
    const isGuest = !user || user.isAnonymous;
    if (!isGuest) return false;
    if (this.clearedBootcampIds.size < SAVE_PROGRESS_MILESTONE) return false;
    return getPlatformBridge().getStorage(SAVE_PROGRESS_PROMPT_KEY) !== '1';
  }

  private stepFailReelTick(): void {
    if (this.failReelTick >= FAIL_REEL_TICKS) {
      this.restartFailReelPlayback();
      return;
    }

    for (let i = 0; i < this.failReelSims.length; i++) {
      const sim = this.failReelSims[i];
      const rec = this.failReelRuns[i];
      if (sim.status === 'playing') {
        const mask = rec.inputs[this.failReelTick] ?? 0;
        const events = sim.step(mask);
        this.renderer.ingestEvents(events, rec.color, false, false);
        for (const ev of events) {
          if (ev.type === 'death') {
            soundEngine.playDeath(ev.cause);
            const splat = this.createSurfaceSplat(
              ev.x,
              ev.y,
              ev.cause,
              ev.killerCol,
              ev.killerRow,
              rec.color,
              sim.tiles,
            );
            if (splat) this.failReelSplats.push(splat);
          } else if (ev.type === 'spring_boing') {
            soundEngine.playSpringBoing();
          } else if (ev.type === 'anvil_bonk') {
            soundEngine.playAnvilBonk();
          } else if (ev.type === 'door_scurry') {
            soundEngine.playDoorScurry();
          } else if (ev.type === 'ghost_vanish') {
            soundEngine.playGhostVanish();
          } else if (ev.type === 'spike_pop') {
            soundEngine.playSpikePop();
          } else if (ev.type === 'gravity_flip') {
            soundEngine.playGravityFlip(ev.toInverted);
          } else if (ev.type === 'win') {
            soundEngine.playWin();
          }
        }
      }
    }

    this.failReelTick++;

    // Live Suspense HUD: count live/trapped/cleared runners dynamically until the last runner finishes!
    let liveCount = 0;
    let trappedCount = 0;
    let clearedCount = 0;
    for (const sim of this.failReelSims) {
      if (sim.status === 'playing') liveCount++;
      else if (sim.status === 'dead') trappedCount++;
      else if (sim.status === 'won') clearedCount++;
    }

    if (liveCount > 0 && this.failReelTick < FAIL_REEL_TICKS - 1) {
      this.failReelBanner =
        clearedCount > 0
          ? `${liveCount} LIVE • ${trappedCount} TRAPPED • ${clearedCount} CLEARED`
          : `${liveCount} RUNNER${liveCount === 1 ? '' : 'S'} LIVE • ${trappedCount} TRAPPED`;
    } else {
      // Final dramatic verdict revealed once the last runner finishes!
      this.failReelBanner = this.failReelFinalBanner;
      this.failReelFinishedHold++;
      if (this.failReelFinishedHold >= 78) {
        this.restartFailReelPlayback();
        return;
      }
    }

    this.syncHudValues();
  }

  private dispatchSfxAndHaptics(events: ReturnType<Simulation['step']>): void {
    const bridge = getPlatformBridge();
    for (const ev of events) {
      switch (ev.type) {
        case 'jump':
          soundEngine.playJump(ev.flipped);
          break;
        case 'land':
          soundEngine.playLand();
          break;
        case 'death':
          soundEngine.playDeath(ev.cause);
          bridge.haptic(ev.cause === 'anvil' ? 'heavy' : 'error');
          break;
        case 'ghost_shake':
          soundEngine.playGhostShake();
          break;
        case 'ghost_vanish':
          soundEngine.playGhostVanish();
          break;
        case 'door_scurry':
          soundEngine.playDoorScurry();
          bridge.haptic('light');
          break;
        case 'anvil_drop':
          soundEngine.playAnvilDrop();
          break;
        case 'anvil_bonk':
          soundEngine.playAnvilBonk();
          bridge.haptic('heavy');
          break;
        case 'spike_glint':
          soundEngine.playSpikeGlint();
          break;
        case 'spike_pop':
          soundEngine.playSpikePop();
          break;
        case 'gravity_flip':
          soundEngine.playGravityFlip(ev.toInverted);
          bridge.haptic('medium');
          break;
        case 'spring_boing':
          soundEngine.playSpringBoing();
          bridge.haptic('medium');
          break;
        case 'win':
          soundEngine.playWin();
          bridge.haptic('success');
          break;
        case 'checkpoint':
          soundEngine.playCheckpoint();
          bridge.haptic('success');
          break;
        case 'pop_wall':
          soundEngine.playPopWall();
          bridge.haptic('medium');
          break;
        case 'fake_exit_tease':
          soundEngine.playFakeExitTease();
          break;
        case 'fake_exit_betray':
          soundEngine.playRecordScratch();
          bridge.haptic('heavy');
          break;
        case 'dart_glint':
          soundEngine.playSpikeGlint();
          break;
        case 'dart_fire':
          soundEngine.playDartFire();
          bridge.haptic('light');
          break;
        case 'controls_flip':
          soundEngine.playControlFlip();
          bridge.haptic('medium');
          break;
        case 'director_shift':
          soundEngine.playStoneSlide();
          bridge.haptic('light');
          break;
        case 'physics_mod':
          soundEngine.playGravityFlip(true);
          bridge.haptic('light');
          break;
      }
    }
  }

  private isBackgroundPaused(): boolean {
    return (
      this.guideOpen ||
      this.pauseOpen ||
      this.levelsOpen ||
      this.proModalOpen ||
      this.settingsOpen ||
      this.accountOpen ||
      this.inboxOpen ||
      this.layoutPickerOpen ||
      !this.els.publishModal.classList.contains('hidden') ||
      !this.els.bootcampCompleteModal.classList.contains('hidden') ||
      !this.els.importModal.classList.contains('hidden')
    );
  }

  private renderFrame(now: number): void {
    const renderAlpha = Math.min(1, Math.max(0, this.accumulator / FIXED_DT));
    const bgPaused = this.isBackgroundPaused();

    if (this.guideOpen) {
      this.guidePlayer.render(now, renderAlpha);
    }

    if (this.mode === 'splash') {
      this.homeAttract.render(now, bgPaused ? 1 : renderAlpha, bgPaused);
      return;
    }

    if (this.mode === 'editor') {
      this.renderer.render({
        mode: 'editor',
        sim: this.sim,
        ghosts: [],
        splats: [],
        xrayActive: false,
        editorTiles: this.editor.tiles,
        editorHover: this.editor.hover,
        editorSelectedTile: this.editor.selectedTile,
        frameTime: now,
      });
      return;
    }

    if (this.mode === 'failreel') {
      // Only show staggered victims once their spawn tick arrives, and vertically offset
      // nametags whenever two runners are horizontally close so labels NEVER overlap!
      const ghosts: GhostRenderFrame[] = [];
      const placedLabels: Array<{ x: number; y: number; offset: number }> = [];

      for (let idx = 0; idx < this.failReelSims.length; idx++) {
        const s = this.failReelSims[idx];
        const rec = this.failReelRuns[idx];
        const spawnTick = rec?.startTick ?? 0;
        if (this.failReelTick < spawnTick) continue;

        let labelOffsetY = 0;
        if (s.player.alive) {
          const px = s.player.x;
          const py = s.player.y;
          for (let attempt = 0; attempt < 3; attempt++) {
            const candidate = attempt * 15;
            const collides = placedLabels.some(
              (other) =>
                Math.abs(other.x - px) < 58 && Math.abs(other.y - other.offset - (py - candidate)) < 14,
            );
            if (!collides) {
              labelOffsetY = candidate;
              break;
            }
          }
          placedLabels.push({ x: px, y: py, offset: labelOffsetY });
        }

        ghosts.push({
          player: s.player,
          color: rec?.color ?? '#ef4444',
          label: rec?.label ?? `Bot ${idx + 1}`,
          labelOffsetY,
          alpha: 0.92,
          showDeadMarker: true,
        });
      }

      this.renderer.render({
        mode: 'failreel',
        sim: this.sim,
        ghosts,
        splats: this.failReelSplats,
        xrayActive: false,
        paused: bgPaused,
        renderAlpha: bgPaused ? 1 : renderAlpha,
        failReelSims: this.failReelSims,
        failReelBanner: this.failReelBanner,
        frameTime: now,
      });
      return;
    }

    const ghosts: GhostRenderFrame[] = this.showGhosts
      ? this.ghostSims.map((gSim, idx) => ({
          player: gSim.player,
          color: this.failedRuns[idx]?.color ?? GHOST_COLORS[idx % GHOST_COLORS.length],
          alpha: 0.42,
          showDeadMarker: !gSim.player.alive,
        }))
      : [];

    const hitStopFrame =
      this.hitStopCountdown > 0 ? HIT_STOP_TICKS - this.hitStopCountdown + 1 : 0;

    const showDiegeticCue =
      this.mode === 'play' &&
      !this.guideOpen &&
      !this.sim.hasMoved &&
      this.deathsInRoom === 0 &&
      (this.bootcampIndex === 0 || this.isChallengeUrlRoom);

    this.renderer.render({
      mode: 'play',
      sim: this.sim,
      ghosts,
      splats: this.splats,
      smearedAnvils: this.smearedAnvils,
      xrayActive: this.xrayActive,
      hitStopActive: this.hitStopCountdown > 0,
      hitStopFrame,
      respawnFlash: this.respawnCountdown > 0 ? this.respawnCountdown / RESPAWN_TICKS : 0,
      paused: bgPaused,
      renderAlpha:
        bgPaused ||
        this.hitStopCountdown > 0 ||
        this.respawnCountdown > 0 ||
        this.winDelayCountdown > 0
          ? 1
          : renderAlpha,
      onboardingCue: showDiegeticCue
        ? {
            isTouch: this.isTouchDockActive(),
            touchMode: this.input.touchMode,
          }
        : null,
      frameTime: now,
    });
  }

  destroy(): void {
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.input.destroy();
  }
}
