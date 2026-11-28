import { simulateBlindVictims } from '../engine/bots.ts';
import { GameRenderer, type GhostRenderFrame } from '../engine/renderer.ts';
import { Simulation, tileIndex } from '../engine/simulation.ts';
import {
  GRID_COLS,
  GRID_ROWS,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  TILE_SIZE,
  Tile,
  type DeathSplat,
  type RecordedRun,
  type RoomData,
  type TileType,
} from '../engine/types.ts';
import { parseAsciiRoom } from '../levels/bootcamp.ts';

export type GuideTab = 'howto' | 'traps';
export type GuideSlideIndex = 0 | 1 | 2;

export interface HowToSlideMeta {
  index: GuideSlideIndex;
  eyebrow: string;
  title: string;
  body: string;
  bullets: readonly string[];
}

export interface TrapBuildStep {
  col: number;
  row: number;
  tile: TileType;
  label: string;
}

export interface TrapGuideMeta {
  id: TileType;
  name: string;
  badge: string;
  accent: string;
  tagline: string;
  detail: string;
  /** Starting layout before visually painting this trap in Phase 1 (Build) */
  buildBase: readonly TileType[];
  /** Visual painting steps animated on the left canvas before Phase 2 (Play) */
  buildSteps: readonly TrapBuildStep[];
  room: RoomData;
  /** Input script for the live looping 2-3s micro-demo */
  script: (tick: number, sim: Simulation) => number;
  loopTicks: number;
}

const DEMO_PLAY_ROOM: RoomData = {
  id: 'guide-play-demo',
  name: 'Guide Demo',
  tiles: parseAsciiRoom([
    '##############',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#S..........E#',
    '#####GG#######',
    '#####^^#######',
  ]),
};

const DEMO_FAILREEL_ROOM: RoomData = {
  id: 'guide-failreel-demo',
  name: 'Victim Showcase',
  tiles: parseAsciiRoom([
    '##############',
    '#.......#A####',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#S......R....#',
    '####GG####D###',
    '####^^########',
  ]),
};

export const HOWTO_SLIDES: readonly HowToSlideMeta[] = [
  {
    index: 0,
    eyebrow: 'STEP 1 OF 3 • PLAY',
    title: 'Reach the green door. Trust nothing.',
    body: 'Every floor, ceiling, or exit door can be a disguised trap. Deaths are instant—watch your translucent ghost replay your last run to nail the jump.',
    bullets: [
      'Tap Jump for a quick short hop; hold Jump longer to leap higher.',
      'Disable or re-enable Death Ghosts anytime via 👻 (or inside the ⏸ Pause menu).',
      'The room timer starts on your first move; after 15 deaths, unlock Trap X-Ray for 1 run.',
    ],
  },
  {
    index: 1,
    eyebrow: 'STEP 2 OF 3 • BUILD & VERIFY',
    title: 'Build your own trap room in 20 seconds.',
    body: 'Hit BUILD to paint traps onto the grid. Tiles marked LIE look identical to normal bricks or doors in Play Mode until someone walks into them.',
    bullets: [
      'Tap or drag to paint; use Erase (or right-click on desktop) to clear.',
      'Dashed lines preview where Anvils drop, Doors run, and Gravity flips.',
      'Verify-to-Publish: beat your own room once to prove it is possible.',
    ],
  },
  {
    index: 2,
    eyebrow: 'STEP 3 OF 3 • WRECK & SHARE',
    title: 'Unleash 6 victims & share your code.',
    body: 'After verifying, unleash 6 smart victim bots with different playstyles to test your traps and compute your room’s Clear Rate.',
    bullets: [
      'Rewatch Fail-Reels and stats anytime in INBOX.',
      'Copy a share link or #CODE for friends to open in INBOX → LOAD.',
      'Publish verified traps to Community Traps so players worldwide can try them.',
    ],
  },
];

export const TRAP_GUIDE_ITEMS: readonly TrapGuideMeta[] = [
  {
    id: Tile.GHOST_FLOOR,
    name: 'Ghost Floor',
    badge: 'GHOST',
    accent: '#38bdf8',
    tagline: 'Seamless brick that collapses in 0.12s.',
    detail: 'Completely conceals spikes (and pit decals) placed underneath until the runner steps near.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '#####..#######',
      '#####..#######',
    ]),
    buildSteps: [
      { col: 5, row: 8, tile: Tile.SPIKE, label: 'BUILD: 1. Place Spikes in pit' },
      { col: 6, row: 8, tile: Tile.SPIKE, label: 'BUILD: 1. Place Spikes in pit' },
      { col: 5, row: 7, tile: Tile.GHOST_FLOOR, label: 'BUILD: 2. Hide with Ghost Floor' },
      { col: 6, row: 7, tile: Tile.GHOST_FLOOR, label: 'BUILD: 2. Hide with Ghost Floor' },
    ],
    room: {
      id: 'guide-trap-ghost',
      name: 'Ghost Floor Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '#####GG#######',
        '#####^^#######',
      ]),
    },
    script: () => INPUT_RIGHT,
    loopTicks: 118,
  },
  {
    id: Tile.RUNNING_EXIT,
    name: 'Running Door',
    badge: 'RUN!',
    accent: '#facc15',
    tagline: 'Sprouts stick legs and bolts away!',
    detail: 'Looks identical to a real Exit Door until approached, then vaults away onto a solid tile.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S.....E.....#',
      '##############',
      '##############',
    ]),
    buildSteps: [
      { col: 7, row: 6, tile: Tile.RUNNING_EXIT, label: 'BUILD: Swap Exit for Running Door' },
    ],
    room: {
      id: 'guide-trap-door',
      name: 'Running Door Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S.....R.....#',
        '##############',
        '##############',
      ]),
    },
    script: () => INPUT_RIGHT,
    loopTicks: 150,
  },
  {
    id: Tile.CEILING_SLAM,
    name: 'Ceiling Slam',
    badge: 'SLAM↓',
    accent: '#fb923c',
    tagline: 'Seamless ceiling brick that drops violently.',
    detail: 'Flashes angry eyes for 0.13s before slamming down. Once landed, it becomes a solid block you can hop over.',
    buildBase: parseAsciiRoom([
      '##############',
      '#.....####...#',
      '#.....####...#',
      '#.....####...#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]),
    buildSteps: [
      { col: 7, row: 3, tile: Tile.CEILING_SLAM, label: 'BUILD: Embed Anvil in low ceiling' },
    ],
    room: {
      id: 'guide-trap-anvil',
      name: 'Ceiling Slam Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#.....####...#',
        '#.....####...#',
        '#.....#A##...#',
        '#............#',
        '#............#',
        '#S..........E#',
        '##############',
        '##############',
      ]),
    },
    script: () => INPUT_RIGHT,
    loopTicks: 112,
  },
  {
    id: Tile.DELAYED_SPIKE,
    name: 'Delayed Spike',
    badge: 'POP↑↓',
    accent: '#ef4444',
    tagline: 'Innocent brick that glints & pops spikes.',
    detail: 'Triggers on approach (0.10s glint). Pops UP when placed on a floor, or DOWN when placed on a ceiling.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]),
    buildSteps: [
      { col: 6, row: 7, tile: Tile.DELAYED_SPIKE, label: 'BUILD: Paint Pop Spikes on landing' },
      { col: 7, row: 7, tile: Tile.DELAYED_SPIKE, label: 'BUILD: Paint Pop Spikes on landing' },
    ],
    room: {
      id: 'guide-trap-dspike',
      name: 'Delayed Spike Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '######DD######',
        '##############',
      ]),
    },
    script: () => INPUT_RIGHT,
    loopTicks: 112,
  },
  {
    id: Tile.GRAVITY_FLIP,
    name: 'Gravity Flip',
    badge: 'FLIP',
    accent: '#0ea5e9',
    tagline: 'Invisible mid-air gravity inverter.',
    detail: 'Hidden in Play Mode. Touching it immediately yanks you toward the ceiling—or flips you back down.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S...........#',
      '##############',
      '##############',
    ]),
    buildSteps: [
      { col: 12, row: 1, tile: Tile.EXIT, label: 'BUILD: 1. Place Exit on ceiling' },
      { col: 6, row: 5, tile: Tile.GRAVITY_FLIP, label: 'BUILD: 2. Drop Flip mid-air' },
    ],
    room: {
      id: 'guide-trap-grav',
      name: 'Gravity Flip Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#...........E#',
        '#............#',
        '#............#',
        '#............#',
        '#.....V......#',
        '#S...........#',
        '##############',
        '##############',
      ]),
    },
    script: (_tick, sim) => {
      if (sim.player.x >= 4.2 * TILE_SIZE && sim.player.x <= 5.4 * TILE_SIZE && sim.player.gravityDir === 1) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
    loopTicks: 145,
  },
  {
    id: Tile.TROLL_SPRING,
    name: 'Fake Checkpoint',
    badge: 'TROLL',
    accent: '#14b8a6',
    tagline: 'Friendly flag that flings you backward!',
    detail: 'Looks identical to a True Checkpoint until touched, then launches you backward with brief control lock.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]),
    buildSteps: [
      { col: 5, row: 6, tile: Tile.SPIKE, label: 'BUILD: 1. Place Spikes ahead' },
      { col: 6, row: 6, tile: Tile.SPIKE, label: 'BUILD: 1. Place Spikes ahead' },
      { col: 8, row: 6, tile: Tile.TROLL_SPRING, label: 'BUILD: 2. Bait with Troll Flag' },
    ],
    room: {
      id: 'guide-trap-spring',
      name: 'Fake Checkpoint Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S...^^.T...E#',
        '##############',
        '##############',
      ]),
    },
    script: (_tick, sim) => {
      // Hop cleanly over the spikes at cols 5-6, then touch the Fake Checkpoint at col 8!
      if (sim.player.x >= 3.8 * TILE_SIZE && sim.player.x <= 5.6 * TILE_SIZE) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
    loopTicks: 145,
  },
  {
    id: Tile.POP_WALL,
    name: 'Kaizo Wall',
    badge: 'KAIZO',
    accent: '#facc15',
    tagline: 'Invisible air that snaps solid mid-jump!',
    detail: '100% hidden until a player jumps beneath or beside it, then pops into a smug solid brick to bonk them down.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '#####..#######',
      '#####^^#######',
    ]),
    buildSteps: [
      { col: 6, row: 4, tile: Tile.POP_WALL, label: 'BUILD: Paint Kaizo Wall mid-air over pit' },
    ],
    room: {
      id: 'guide-trap-kaizo',
      name: 'Kaizo Wall Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#.....P......#',
        '#............#',
        '#S..........E#',
        '#####..#######',
        '#####^^#######',
      ]),
    },
    script: (_tick, sim) => {
      if (sim.player.x >= 4.0 * TILE_SIZE && sim.player.x <= 5.6 * TILE_SIZE) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
    loopTicks: 130,
  },
  {
    id: Tile.FAKE_EXIT,
    name: 'Fake Exit',
    badge: 'FAKE!',
    accent: '#ef4444',
    tagline: 'Record-scratches & drops the floor!',
    detail: 'Starts the victory chime & confetti for 0.15s, then turns angry and drops the floor underneath into spikes.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '####.........#',
      '#S...........#',
      '##############',
      '#########^####',
    ]),
    buildSteps: [
      { col: 2, row: 4, tile: Tile.EXIT, label: 'BUILD: 1. Place real Exit elsewhere' },
      { col: 9, row: 6, tile: Tile.FAKE_EXIT, label: 'BUILD: 2. Place Fake Door above spikes' },
    ],
    room: {
      id: 'guide-trap-fake-exit',
      name: 'Fake Exit Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#.E..........#',
        '####.........#',
        '#S.......F...#',
        '##############',
        '#########^####',
      ]),
    },
    script: (_tick, sim) => (sim.player.x < 9.1 * TILE_SIZE ? INPUT_RIGHT : 0),
    loopTicks: 165,
  },
  {
    id: Tile.SIDE_SPIKE,
    name: 'Wall Dart',
    badge: 'DART',
    accent: '#fb7185',
    tagline: 'Wall brick that fires darts continuously!',
    detail: 'Disguised as a normal wall brick until you enter its row, then glints red and fires razor darts on a steady rhythm.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '##############',
      '##############',
    ]),
    buildSteps: [
      { col: 12, row: 6, tile: Tile.SIDE_SPIKE, label: 'BUILD: Embed Wall Dart in any side wall' },
    ],
    room: {
      id: 'guide-trap-dart',
      name: 'Wall Dart Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S.........EB#',
        '##############',
        '##############',
      ]),
    },
    script: (tick, sim) => {
      // Nudge to wake the turret, dodge Dart #1 dynamically so players watch Dart #2 fire!
      if (tick >= 8 && tick <= 13) return INPUT_RIGHT;
      const incoming = sim.darts.some(
        (d) => d.active && d.x > sim.player.x && d.x - sim.player.x < TILE_SIZE * 2.1,
      );
      if (incoming && tick < 110) return INPUT_JUMP;
      return 0;
    },
    loopTicks: 185,
  },
  {
    id: Tile.REVERSE_CONTROLS,
    name: 'Control Flip',
    badge: 'SWAP⇄',
    accent: '#22d3ee',
    tagline: 'Invisible zone that swaps Left ↔ Right!',
    detail: 'Hidden in Play Mode. Crossing it flashes ⇄ above the runner and reverses horizontal movement.',
    buildBase: parseAsciiRoom([
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#S..........E#',
      '###..#########',
      '###^^#########',
    ]),
    buildSteps: [
      { col: 7, row: 6, tile: Tile.REVERSE_CONTROLS, label: 'BUILD: Drop Swap ⇄ right past a pit' },
    ],
    room: {
      id: 'guide-trap-reverse',
      name: 'Control Flip Demo',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S.....X....E#',
        '###..#########',
        '###^^#########',
      ]),
    },
    script: (_tick, sim) => {
      if (!sim.player.controlsReversed && sim.player.x >= 2.0 * TILE_SIZE && sim.player.x <= 3.6 * TILE_SIZE) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
    loopTicks: 150,
  },
];

interface EditorDemoStep {
  atTick: number;
  col: number;
  row: number;
  tile: TileType;
  label: string;
}

const EDITOR_DEMO_STEPS: readonly EditorDemoStep[] = [
  { atTick: 18, col: 5, row: 7, tile: Tile.EMPTY, label: '1. Carve a hidden pit' },
  { atTick: 28, col: 6, row: 7, tile: Tile.EMPTY, label: '1. Carve a hidden pit' },
  { atTick: 42, col: 5, row: 8, tile: Tile.SPIKE, label: '2. Drop Spikes underneath' },
  { atTick: 52, col: 6, row: 8, tile: Tile.SPIKE, label: '2. Drop Spikes underneath' },
  { atTick: 70, col: 5, row: 7, tile: Tile.GHOST_FLOOR, label: '3. Conceal with GHOST floor' },
  { atTick: 82, col: 6, row: 7, tile: Tile.GHOST_FLOOR, label: '3. Conceal with GHOST floor' },
  { atTick: 108, col: 9, row: 2, tile: Tile.SOLID, label: '4. Add a low ceiling Anvil' },
  { atTick: 118, col: 10, row: 2, tile: Tile.CEILING_SLAM, label: '4. Add a low ceiling Anvil' },
  { atTick: 148, col: 12, row: 6, tile: Tile.RUNNING_EXIT, label: '5. Swap Exit for RUN Door!' },
];

const EDITOR_DEMO_BASE: readonly TileType[] = parseAsciiRoom([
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

/**
 * Self-contained live Canvas micro-demo player for the How-to-Play & Trap Guide modal.
 * Uses the real deterministic 60Hz Simulation + GameRenderer with zero video assets.
 */
export class GuideDemoPlayer {
  private renderer: GameRenderer;
  private tab: GuideTab = 'howto';
  private slide: GuideSlideIndex = 0;
  private trapIndex = 0;

  private sim: Simulation = new Simulation(DEMO_PLAY_ROOM);
  private tick = 0;
  private splats: DeathSplat[] = [];

  // Play slide (2-phase: fail -> respawn with ghost -> win)
  private playPhase: 'fail' | 'win' = 'fail';
  private playPhaseTick = 0;
  private playFailInputs: number[] = [];
  private playGhostSim: Simulation | null = null;
  private playBanner = 'TRY 1: SEAMLESS FLOORS CAN LIE!';

  // Editor slide
  private editorTiles: TileType[] = [...EDITOR_DEMO_BASE];
  private editorHover: { col: number; row: number } | null = null;
  private editorSelected: TileType = Tile.GHOST_FLOOR;
  private editorStepApplied = -1;
  private editorCaption = 'Paint traps on the 14×9 grid';

  // Fail-Reel slide
  private reelRuns: RecordedRun[] = [];
  private reelSims: Simulation[] = [];
  private reelTick = 0;
  private reelSplats: DeathSplat[] = [];
  private reelBanner = '6 RUNNERS LIVE • 0 TRAPPED';
  private reelFinalBanner = '';
  private reelHold = 0;

  // Trap Guide 2-phase (Build visual placement -> Live Play demo)
  private trapPhase: 'build' | 'play' = 'build';
  private trapPhaseTick = 0;
  private trapBuildTiles: TileType[] = [];
  private trapBuildHover: { col: number; row: number } | null = null;
  private trapBuildSelected: TileType = Tile.GHOST_FLOOR;
  private trapBuildApplied = -1;
  private trapBuildCaption = '';

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new GameRenderer(canvas);
    this.resetCurrentDemo();
  }

  resize(): void {
    this.renderer.resize();
  }

  clearShake(): void {
    this.renderer.clearShake();
  }

  setView(tab: GuideTab, slide: GuideSlideIndex, trapIndex: number): void {
    this.tab = tab;
    this.slide = slide;
    this.trapIndex = Math.max(0, Math.min(TRAP_GUIDE_ITEMS.length - 1, trapIndex));
    this.resetCurrentDemo();
  }

  getEditorCaption(): string {
    return this.editorCaption;
  }

  private resetCurrentDemo(): void {
    this.tick = 0;
    this.splats = [];
    this.renderer.clearEffects();

    if (this.tab === 'howto') {
      if (this.slide === 0) {
        this.playPhase = 'fail';
        this.playPhaseTick = 0;
        this.playFailInputs = [];
        this.playGhostSim = null;
        this.playBanner = 'TRY 1: SEAMLESS FLOORS CAN LIE!';
        this.sim = new Simulation(DEMO_PLAY_ROOM);
      } else if (this.slide === 1) {
        this.editorTiles = [...EDITOR_DEMO_BASE];
        this.editorHover = { col: 5, row: 7 };
        this.editorSelected = Tile.EMPTY;
        this.editorStepApplied = -1;
        this.editorCaption = '1. Carve a hidden pit';
        this.sim = new Simulation(DEMO_PLAY_ROOM);
      } else {
        const summary = simulateBlindVictims(DEMO_FAILREEL_ROOM, 0);
        this.reelRuns = summary.runs;
        this.reelFinalBanner = `CLEAR RATE: ${summary.clearRate}% • ${summary.victimsTrapped} VICTIMS TRAPPED 💀`;
        this.resetFailReelDemo();
      }
    } else {
      const trap = TRAP_GUIDE_ITEMS[this.trapIndex];
      this.trapPhase = 'build';
      this.trapPhaseTick = 0;
      this.trapBuildTiles = [...trap.buildBase];
      this.trapBuildApplied = -1;
      const firstStep = trap.buildSteps[0];
      this.trapBuildHover = firstStep ? { col: firstStep.col, row: firstStep.row } : null;
      this.trapBuildSelected = firstStep ? firstStep.tile : trap.id;
      this.trapBuildCaption = firstStep ? firstStep.label : `BUILD: ${trap.name}`;
      this.sim = new Simulation(trap.room);
    }
  }

  private resetFailReelDemo(): void {
    this.reelTick = 0;
    this.reelHold = 0;
    this.reelSplats = [];
    this.renderer.clearEffects();
    this.reelSims = this.reelRuns.map(() => new Simulation(DEMO_FAILREEL_ROOM));
    this.sim = new Simulation(DEMO_FAILREEL_ROOM);
    this.reelBanner = `${this.reelSims.length} RUNNERS LIVE • 0 TRAPPED`;
  }

  stepFixedTick(): void {
    this.renderer.stepVisuals(this.sim);
    this.tick++;

    if (this.tab === 'howto') {
      if (this.slide === 0) {
        this.stepPlayDemo();
      } else if (this.slide === 1) {
        this.stepEditorDemo();
      } else {
        this.stepFailReelDemo();
      }
    } else {
      this.stepTrapDemo();
    }
  }

  private stepPlayDemo(): void {
    this.playPhaseTick++;

    if (this.playPhase === 'fail') {
      if (this.sim.status === 'playing') {
        const mask = this.playPhaseTick >= 8 ? INPUT_RIGHT : 0;
        if (mask !== 0 || this.sim.hasMoved) {
          this.playFailInputs.push(mask);
        }
        const events = this.sim.step(mask);
        this.renderer.ingestEvents(events, '#f95738', false, false);
        for (const ev of events) {
          if (ev.type === 'death') {
            this.splats.push({
              x: ev.x,
              y: Math.min(GRID_ROWS * TILE_SIZE - 8, ev.y + 8),
              color: '#dc2626',
              radius: 10,
              seed: 17,
              surface: 'spike',
              cellIdx: ev.killerCol !== undefined && ev.killerRow !== undefined
                ? tileIndex(ev.killerCol, ev.killerRow)
                : undefined,
            });
          }
        }
      }
      if (this.playPhaseTick >= 102) {
        this.playPhase = 'win';
        this.playPhaseTick = 0;
        this.playBanner = 'TRY 2: WATCH YOUR GHOST & LEAP!';
        this.sim = new Simulation(DEMO_PLAY_ROOM);
        this.playGhostSim = new Simulation(DEMO_PLAY_ROOM);
      }
    } else {
      if (this.sim.status === 'playing') {
        let mask = 0;
        if (this.playPhaseTick >= 8) {
          mask = INPUT_RIGHT;
          // Jump cleanly right before col 5 (Ghost Floor pit)
          if (this.sim.player.x >= 4.05 * TILE_SIZE && this.sim.player.x <= 5.4 * TILE_SIZE) {
            mask |= INPUT_JUMP;
          }
        }
        const events = this.sim.step(mask);
        this.renderer.ingestEvents(events, '#f95738', false, false);

        if (this.sim.hasMoved && this.playGhostSim) {
          if (this.playGhostSim.status === 'playing') {
            if (this.playGhostSim.tick < this.playFailInputs.length) {
              const gMask = this.playFailInputs[this.playGhostSim.tick] ?? 0;
              this.playGhostSim.step(gMask);
            } else {
              this.playGhostSim.status = 'dead';
              this.playGhostSim.player.alive = false;
              this.playGhostSim.player.prevX = this.playGhostSim.player.x;
              this.playGhostSim.player.prevY = this.playGhostSim.player.y;
            }
          } else {
            this.playGhostSim.player.prevX = this.playGhostSim.player.x;
            this.playGhostSim.player.prevY = this.playGhostSim.player.y;
          }
        }
      }
      if (this.playPhaseTick >= 145) {
        this.resetCurrentDemo();
      }
    }
  }

  private stepEditorDemo(): void {
    const cycleTick = this.tick % 210;
    if (cycleTick === 0) {
      this.editorTiles = [...EDITOR_DEMO_BASE];
      this.editorStepApplied = -1;
      this.editorHover = { col: 5, row: 7 };
      this.editorSelected = Tile.EMPTY;
      this.editorCaption = EDITOR_DEMO_STEPS[0].label;
      return;
    }

    for (let i = 0; i < EDITOR_DEMO_STEPS.length; i++) {
      const s = EDITOR_DEMO_STEPS[i];
      if (cycleTick >= s.atTick - 10 && cycleTick < s.atTick && this.editorStepApplied < i) {
        this.editorHover = { col: s.col, row: s.row };
        this.editorSelected = s.tile;
        this.editorCaption = s.label;
      }
      if (cycleTick >= s.atTick && this.editorStepApplied < i) {
        this.editorStepApplied = i;
        this.editorTiles[tileIndex(s.col, s.row)] = s.tile;
        this.editorHover = { col: s.col, row: s.row };
        this.editorSelected = s.tile;
        this.editorCaption = s.label;
      }
    }

    if (cycleTick >= 165) {
      this.editorHover = null;
      this.editorCaption = 'Beat it once → Verify & Publish!';
    }
  }

  private stepFailReelDemo(): void {
    if (this.reelTick >= 340) {
      this.resetFailReelDemo();
      return;
    }

    for (let i = 0; i < this.reelSims.length; i++) {
      const s = this.reelSims[i];
      const rec = this.reelRuns[i];
      if (s.status === 'playing') {
        const mask = rec.inputs[this.reelTick] ?? 0;
        const events = s.step(mask);
        this.renderer.ingestEvents(events, rec.color, false, false);
        for (const ev of events) {
          if (ev.type === 'death') {
            this.reelSplats.push({
              x: ev.x,
              y: Math.min(GRID_ROWS * TILE_SIZE - 8, ev.y + 8),
              color: rec.color,
              radius: 9,
              seed: i * 19 + this.reelTick,
              surface: ev.cause === 'spike' ? 'spike' : 'floor',
              cellIdx:
                ev.cause === 'spike' && ev.killerCol !== undefined && ev.killerRow !== undefined
                  ? tileIndex(ev.killerCol, ev.killerRow)
                  : undefined,
            });
          }
        }
      }
    }

    this.reelTick++;
    let live = 0;
    let trapped = 0;
    let cleared = 0;
    for (const s of this.reelSims) {
      if (s.status === 'playing') live++;
      else if (s.status === 'dead') trapped++;
      else if (s.status === 'won') cleared++;
    }

    if (live > 0 && this.reelTick < 300) {
      this.reelBanner =
        cleared > 0
          ? `${live} LIVE • ${trapped} TRAPPED • ${cleared} CLEARED`
          : `${live} RUNNER${live === 1 ? '' : 'S'} LIVE • ${trapped} TRAPPED`;
    } else {
      this.reelBanner = this.reelFinalBanner;
      this.reelHold++;
      if (this.reelHold >= 60) {
        this.resetFailReelDemo();
      }
    }
  }

  private stepTrapDemo(): void {
    const trap = TRAP_GUIDE_ITEMS[this.trapIndex];
    this.trapPhaseTick++;

    if (this.trapPhase === 'build') {
      const steps = trap.buildSteps;
      const stepSpacing = 22;
      const buildDuration = Math.max(76, steps.length * stepSpacing + 34);

      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const fireAt = 16 + i * stepSpacing;
        if (this.trapPhaseTick >= fireAt - 10 && this.trapPhaseTick < fireAt && this.trapBuildApplied < i) {
          this.trapBuildHover = { col: s.col, row: s.row };
          this.trapBuildSelected = s.tile;
          this.trapBuildCaption = s.label;
        }
        if (this.trapPhaseTick >= fireAt && this.trapBuildApplied < i) {
          this.trapBuildApplied = i;
          this.trapBuildTiles[tileIndex(s.col, s.row)] = s.tile;
          this.trapBuildHover = { col: s.col, row: s.row };
          this.trapBuildSelected = s.tile;
          this.trapBuildCaption = s.label;
        }
      }

      if (this.trapPhaseTick >= buildDuration - 16) {
        this.trapBuildHover = null;
      }

      if (this.trapPhaseTick >= buildDuration) {
        this.trapPhase = 'play';
        this.trapPhaseTick = 0;
        this.splats = [];
        this.renderer.clearEffects();
        this.sim = new Simulation(trap.room);
      }
      return;
    }

    if (this.trapPhaseTick >= trap.loopTicks) {
      this.resetCurrentDemo();
      return;
    }
    if (this.sim.status === 'playing') {
      const mask = this.trapPhaseTick >= 8 ? trap.script(this.trapPhaseTick, this.sim) : 0;
      const events = this.sim.step(mask);
      this.renderer.ingestEvents(events, '#f95738', false, false);
      for (const ev of events) {
        if (ev.type === 'death') {
          this.splats.push({
            x: ev.x,
            y: Math.min(GRID_ROWS * TILE_SIZE - 8, ev.y + 8),
            color: '#dc2626',
            radius: 10,
            seed: this.trapPhaseTick,
            surface: ev.cause === 'spike' ? 'spike' : 'floor',
            cellIdx:
              ev.cause === 'spike' && ev.killerCol !== undefined && ev.killerRow !== undefined
                ? tileIndex(ev.killerCol, ev.killerRow)
                : undefined,
          });
        }
      }
    }
  }

  render(now: number, renderAlpha: number): void {
    if (this.tab === 'howto') {
      if (this.slide === 0) {
        const ghosts: GhostRenderFrame[] =
          this.playPhase === 'win' && this.playGhostSim
            ? [
              {
                player: this.playGhostSim.player,
                color: '#3b82f6',
                label: 'Try 1',
                alpha: 0.48,
                showDeadMarker: !this.playGhostSim.player.alive,
              },
            ]
            : [];
        this.renderer.render({
          mode: 'play',
          sim: this.sim,
          ghosts,
          splats: this.splats,
          xrayActive: false,
          renderAlpha,
          demoBanner: this.playBanner,
          frameTime: now,
        });
        return;
      }

      if (this.slide === 1) {
        this.renderer.render({
          mode: 'editor',
          sim: this.sim,
          ghosts: [],
          splats: [],
          xrayActive: false,
          editorTiles: this.editorTiles,
          editorHover: this.editorHover,
          editorSelectedTile: this.editorSelected,
          demoBanner: this.editorCaption.toUpperCase(),
          frameTime: now,
        });
        return;
      }

      // Slide 2: Live Fail-Reel
      const ghosts: GhostRenderFrame[] = [];
      const placedLabels: Array<{ x: number; y: number; offset: number }> = [];
      for (let i = 0; i < this.reelSims.length; i++) {
        const s = this.reelSims[i];
        const rec = this.reelRuns[i];
        const spawnTick = rec?.startTick ?? 0;
        if (this.reelTick < spawnTick) continue;
        let labelOffsetY = 0;
        if (s.player.alive) {
          const px = s.player.x;
          const py = s.player.y;
          for (let attempt = 0; attempt < 3; attempt++) {
            const candidate = attempt * 15;
            const collides = placedLabels.some(
              (other) =>
                Math.abs(other.x - px) < 58 &&
                Math.abs(other.y - other.offset - (py - candidate)) < 14,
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
          label: rec?.label,
          labelOffsetY,
          alpha: 0.92,
          showDeadMarker: true,
        });
      }

      this.renderer.render({
        mode: 'failreel',
        sim: this.sim,
        ghosts,
        splats: this.reelSplats,
        xrayActive: false,
        renderAlpha,
        failReelSims: this.reelSims,
        failReelBanner: this.reelBanner,
        frameTime: now,
      });
      return;
    }

    // Tab 2: Trap Guide 2-phase live loop (Build placement animation -> Play demo!)
    const trap = TRAP_GUIDE_ITEMS[this.trapIndex];
    if (this.trapPhase === 'build') {
      this.renderer.render({
        mode: 'editor',
        sim: this.sim,
        ghosts: [],
        splats: [],
        xrayActive: false,
        editorTiles: this.trapBuildTiles,
        editorHover: this.trapBuildHover,
        editorSelectedTile: this.trapBuildSelected,
        demoBanner: this.trapBuildCaption.toUpperCase(),
        frameTime: now,
      });
      return;
    }
    this.renderer.render({
      mode: 'play',
      sim: this.sim,
      ghosts: [],
      splats: this.splats,
      xrayActive: false,
      renderAlpha,
      demoBanner: `PLAY: ${trap.name.toUpperCase()}`,
      frameTime: now,
    });
  }
}

export { GRID_COLS, INPUT_LEFT };

// ============================================================================
// Full-Screen Home Screen Solo-Hero Attract Skits (4 spoiler-free loops)
// ============================================================================
interface AttractSkit {
  room: RoomData;
  loopTicks: number;
  script: (tick: number, sim: Simulation) => number;
}

export const HOME_ATTRACT_SKITS: readonly AttractSkit[] = [
  {
    // Skit 1: Seamless Ghost Floor collapses into concealed spikes
    room: {
      id: 'home-skit-ghost',
      name: 'Attract 1',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '#####GG#######',
        '#####^^#######',
      ]),
    },
    loopTicks: 118,
    script: () => INPUT_RIGHT,
  },
  {
    // Skit 2: Clean jump over visible spikes onto a disguised Ghost Floor pit (spoiler-free!)
    room: {
      id: 'home-skit-hop-ghost',
      name: 'Attract 2',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '####..##GG####',
        '####^^##^^####',
      ]),
    },
    loopTicks: 138,
    script: (_tick, sim) => {
      if (sim.player.x >= 2.8 * TILE_SIZE && sim.player.x <= 4.3 * TILE_SIZE) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
  },
  {
    // Skit 3: Clean hop over spikes -> Fake Checkpoint flings hero right back onto them
    room: {
      id: 'home-skit-spring',
      name: 'Attract 3',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S...^^.T...E#',
        '##############',
        '##############',
      ]),
    },
    loopTicks: 138,
    script: (_tick, sim) => {
      if (sim.player.x >= 3.8 * TILE_SIZE && sim.player.x <= 5.6 * TILE_SIZE) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
  },
  {
    // Skit 4: Hero leaps over Delayed Spikes and nails a celebratory CLEAR!
    room: {
      id: 'home-skit-victory',
      name: 'Attract 4',
      tiles: parseAsciiRoom([
        '##############',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#............#',
        '#S..........E#',
        '#####DD#######',
        '##############',
      ]),
    },
    loopTicks: 152,
    script: (_tick, sim) => {
      if (sim.player.x >= 4.05 * TILE_SIZE && sim.player.x <= 5.5 * TILE_SIZE) {
        return INPUT_RIGHT | INPUT_JUMP;
      }
      return INPUT_RIGHT;
    },
  },
];

/**
 * Full-screen living background player for the Home / Title Screen.
 * Runs a single solo coral hero cycling through spoiler-free comedic trap skits at 60Hz.
 */
export class HomeAttractPlayer {
  private renderer: GameRenderer;
  private skitIndex = 0;
  private sim: Simulation;
  private tick = 0;
  private splats: DeathSplat[] = [];
  private smearedAnvils = new Set<string>();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new GameRenderer(canvas);
    this.sim = new Simulation(HOME_ATTRACT_SKITS[0].room);
  }

  resize(): void {
    this.renderer.resize();
  }

  clearShake(): void {
    this.renderer.clearShake();
  }

  reset(): void {
    this.skitIndex = 0;
    this.loadSkit(0);
  }

  private loadSkit(index: number): void {
    this.skitIndex = index % HOME_ATTRACT_SKITS.length;
    this.sim = new Simulation(HOME_ATTRACT_SKITS[this.skitIndex].room);
    this.tick = 0;
    this.splats = [];
    this.smearedAnvils.clear();
    this.renderer.clearEffects();
  }

  stepFixedTick(): void {
    this.renderer.stepVisuals(this.sim);
    const skit = HOME_ATTRACT_SKITS[this.skitIndex];
    this.tick++;

    if (this.tick >= skit.loopTicks) {
      this.loadSkit(this.skitIndex + 1);
      return;
    }

    if (this.sim.status === 'playing') {
      const mask = this.tick >= 12 ? skit.script(this.tick, this.sim) : 0;
      const events = this.sim.step(mask);
      this.renderer.ingestEvents(events, '#f95738', false, false);
      for (const ev of events) {
        if (ev.type === 'death') {
          if (ev.cause === 'anvil' && ev.killerCol !== undefined && ev.killerRow !== undefined) {
            this.smearedAnvils.add(`${ev.killerCol},${ev.killerRow}`);
          }
          this.splats.push({
            x: ev.x,
            y:
              ev.cause === 'spike' && ev.killerRow !== undefined
                ? (ev.killerRow + 1) * TILE_SIZE - 8
                : Math.min(GRID_ROWS * TILE_SIZE - 8, 7 * TILE_SIZE),
            color: '#dc2626',
            radius: 10,
            seed: this.skitIndex * 31 + this.tick,
            surface: ev.cause === 'spike' ? 'spike' : 'floor',
            cellIdx:
              ev.cause === 'spike' && ev.killerCol !== undefined && ev.killerRow !== undefined
                ? tileIndex(ev.killerCol, ev.killerRow)
                : undefined,
          });
        }
      }
    }
  }

  render(now: number, renderAlpha: number, paused = false): void {
    this.renderer.render({
      mode: 'play',
      sim: this.sim,
      ghosts: [],
      splats: this.splats,
      smearedAnvils: this.smearedAnvils,
      xrayActive: false,
      paused,
      renderAlpha: paused || this.sim.status !== 'playing' ? 1 : renderAlpha,
      frameTime: now,
    });
  }
}
