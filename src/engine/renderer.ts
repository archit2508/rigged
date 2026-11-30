import {
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  Tile,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type DeathSplat,
  type SimEvent,
  type SpikeDir,
  type TileType,
} from './types.ts';
import {
  GHOST_SHAKE_DURATION_TICKS,
  Simulation,
  getDelayedSpikeDir,
  getSpikeDir4,
  isDoorCeilingMounted,
  tileIndex,
  type CeilingSlamState,
  type CheckpointState,
  type CloakTileState,
  type CrackedFloorState,
  type CurlingBlockState,
  type DartProjectile,
  type DecoySpikeState,
  type DelayedSpikeState,
  type FakeExitState,
  type GhostFloorState,
  type GravityFlipState,
  type HudBlockState,
  type HyperBumperState,
  type IceTileState,
  type JumpTokenState,
  type MovingChunkState,
  type PlayerState,
  type PopWallState,
  type ReverseZoneState,
  type RunningDoorState,
  type ShadowCloneState,
  type ShrinkRingState,
  type SideSpikeState,
  type SizeRayState,
  type TetherAnchorState,
  type TetherScissorsState,
  type WatcherDollState,
  type WindFanState,
  type TrollSpringState,
} from './simulation.ts';

interface Particle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  gib?: boolean;
}

interface FloatingPop {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface FrostWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface BrickEdges {
  topExposed: boolean;
  bottomExposed: boolean;
  leftExposed: boolean;
  rightExposed: boolean;
}

export interface GhostRenderFrame {
  player: PlayerState;
  color: string;
  label?: string;
  labelOffsetY?: number;
  alpha: number;
  showDeadMarker?: boolean;
}

export interface OnboardingCueOptions {
  isTouch: boolean;
}

export type BiomeId = 'bootcamp' | 'double-cross' | 'gauntlet' | 'devil-pack';

export interface BiomePalette {
  id: BiomeId;
  bg: string;
  ink: string;
  wallBase: string;
  wallTop: string;
  wallDark: string;
  wallMortar: string;
  wallEdge: string;
  accent: string;
  accentSoft: string;
  playerBody: string;
  exitFrame: string;
  exitFill: string;
  exitGlow: string;
  exitKnob: string;
  spikeMetal: string;
  spikeDark: string;
  spikeTip: string;
  flagTeal: string;
  flagGold: string;
  bloodRed: string;
  bloodDark: string;
  dustColor: string;
  shadowColor: string;
  isDark: boolean;
}

export const CHAPTER_BIOMES: Readonly<Record<BiomeId, BiomePalette>> = {
  bootcamp: {
    id: 'bootcamp',
    bg: '#f4ead8',
    ink: '#1d1714',
    wallBase: '#4c3d36',
    wallTop: '#68544b',
    wallDark: '#362a25',
    wallMortar: '#352a25',
    wallEdge: '#1d1714',
    accent: '#f95738',
    accentSoft: 'rgba(249, 87, 56, 0.16)',
    playerBody: '#f95738',
    exitFrame: '#14532d',
    exitFill: '#16a34a',
    exitGlow: '#4ade80',
    exitKnob: '#fde047',
    spikeMetal: '#cbd5e1',
    spikeDark: '#64748b',
    spikeTip: '#ef4444',
    flagTeal: '#14b8a6',
    flagGold: '#facc15',
    bloodRed: '#dc2626',
    bloodDark: '#991b1b',
    dustColor: 'rgba(120, 96, 76, 0.13)',
    shadowColor: 'rgba(42, 31, 24, 0.075)',
    isDark: false,
  },
  'double-cross': {
    id: 'double-cross',
    bg: '#e4eef5',
    ink: '#111c27',
    wallBase: '#2b3a4a',
    wallTop: '#41576e',
    wallDark: '#1c2733',
    wallMortar: '#1f2c39',
    wallEdge: '#111c27',
    accent: '#0ea5e9',
    accentSoft: 'rgba(14, 165, 233, 0.18)',
    playerBody: '#f95738',
    exitFrame: '#14532d',
    exitFill: '#16a34a',
    exitGlow: '#4ade80',
    exitKnob: '#fde047',
    spikeMetal: '#e2e8f0',
    spikeDark: '#64748b',
    spikeTip: '#ef4444',
    flagTeal: '#0ea5e9',
    flagGold: '#facc15',
    bloodRed: '#dc2626',
    bloodDark: '#991b1b',
    dustColor: 'rgba(43, 58, 74, 0.13)',
    shadowColor: 'rgba(17, 28, 39, 0.085)',
    isDark: false,
  },
  gauntlet: {
    id: 'gauntlet',
    bg: '#ece6f7',
    ink: '#1b1126',
    wallBase: '#352447',
    wallTop: '#4e3766',
    wallDark: '#231630',
    wallMortar: '#261835',
    wallEdge: '#1b1126',
    accent: '#d946ef',
    accentSoft: 'rgba(217, 70, 239, 0.18)',
    playerBody: '#f95738',
    exitFrame: '#14532d',
    exitFill: '#16a34a',
    exitGlow: '#4ade80',
    exitKnob: '#fde047',
    spikeMetal: '#e2e8f0',
    spikeDark: '#64748b',
    spikeTip: '#ef4444',
    flagTeal: '#14b8a6',
    flagGold: '#facc15',
    bloodRed: '#dc2626',
    bloodDark: '#991b1b',
    dustColor: 'rgba(107, 33, 168, 0.13)',
    shadowColor: 'rgba(27, 17, 38, 0.09)',
    isDark: false,
  },
  'devil-pack': {
    id: 'devil-pack',
    bg: '#241a1a',
    ink: '#0d0707',
    wallBase: '#4a1f1f',
    wallTop: '#7f1d1d',
    wallDark: '#2b0f0f',
    wallMortar: '#301212',
    wallEdge: '#7f1d1d',
    accent: '#f59e0b',
    accentSoft: 'rgba(245, 158, 11, 0.24)',
    playerBody: '#f59e0b',
    exitFrame: '#166534',
    exitFill: '#22c55e',
    exitGlow: '#86efac',
    exitKnob: '#fde047',
    spikeMetal: '#f1f5f9',
    spikeDark: '#94a3b8',
    spikeTip: '#ef4444',
    flagTeal: '#2dd4bf',
    flagGold: '#fbbf24',
    bloodRed: '#ef4444',
    bloodDark: '#b91c1c',
    dustColor: 'rgba(245, 158, 11, 0.19)',
    shadowColor: 'rgba(0, 0, 0, 0.3)',
    isDark: true,
  },
};

export function resolveBiomeForRoomId(roomId?: string): BiomePalette {
  if (!roomId) return CHAPTER_BIOMES.bootcamp;
  const lower = roomId.toLowerCase();
  if (lower.startsWith('ch2-')) return CHAPTER_BIOMES['double-cross'];
  if (lower.startsWith('ch3-')) return CHAPTER_BIOMES.gauntlet;
  if (lower.startsWith('ch4-')) return CHAPTER_BIOMES['devil-pack'];
  return CHAPTER_BIOMES.bootcamp;
}

export interface RenderOptions {
  mode: 'play' | 'editor' | 'failreel';
  sim: Simulation;
  biome?: BiomePalette;
  ghosts: GhostRenderFrame[];
  splats: DeathSplat[];
  smearedAnvils?: ReadonlySet<string>;
  xrayActive: boolean;
  deathsInRoom?: number;
  triggeredGravityFlips?: ReadonlySet<string>;
  editorTiles?: TileType[];
  editorHover?: { col: number; row: number } | null;
  editorSelectedTile?: TileType;
  hitStopActive?: boolean;
  hitStopFrame?: number; // 1 = first frame of hit-stop, 2 = second frame, etc.
  respawnFlash?: number; // 0..1
  renderAlpha?: number; // 0..1 interpolation factor between previous and current 60Hz tick
  failReelSims?: Simulation[];
  failReelBanner?: string;
  demoBanner?: string;
  onboardingCue?: OnboardingCueOptions | null;
  hudLiveStats?: { deaths: number; timerTicks: number; levelName: string };
  paused?: boolean;
  frameTime: number;
}

const ALL_EXPOSED_EDGES: BrickEdges = {
  topExposed: true,
  bottomExposed: true,
  leftExposed: true,
  rightExposed: true,
};

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private pops: FloatingPop[] = [];
  private frostWaves: FrostWave[] = [];
  private shakeTrauma = 0;
  private rngState = 1337;
  private cachedGridKey = '';
  private cachedConcealedCells = new Set<number>();
  private cachedSeamlessGrid = new Set<number>();
  private cameraX = 0;
  private prevCameraX = 0;
  private worldWidthHint = WORLD_WIDTH;
  private scaleX = 1;
  private scaleY = 1;
  private palette: BiomePalette = CHAPTER_BIOMES.bootcamp;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.resize();
  }

  setBiome(biome: BiomePalette): void {
    this.palette = biome;
  }

  getBiome(): BiomePalette {
    return this.palette;
  }

  getCameraX(): number {
    return this.cameraX;
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  /**
   * Matches backing store directly to the canvas's actual displayed CSS dimensions * DPR
   * (capped at 2) so vector outlines and tiles rasterize at native screen pixels with zero blur.
   */
  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width >= 32 ? rect.width : WORLD_WIDTH;
    const cssH = rect.height >= 32 ? rect.height : WORLD_HEIGHT;
    const targetW = Math.max(WORLD_WIDTH, Math.round(cssW * dpr));
    const targetH = Math.max(WORLD_HEIGHT, Math.round(cssH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.scaleX = targetW / WORLD_WIDTH;
    this.scaleY = targetH / WORLD_HEIGHT;
    this.ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
  }

  clearEffects(): void {
    this.particles = [];
    this.pops = [];
    this.frostWaves = [];
    this.shakeTrauma = 0;
    this.cachedGridKey = '';
  }

  snapCamera(sim: Simulation): void {
    this.worldWidthHint = sim.worldWidth;
    if (sim.worldWidth <= WORLD_WIDTH) {
      this.cameraX = 0;
      this.prevCameraX = 0;
      return;
    }
    const target = this.computeTargetCameraX(sim);
    this.cameraX = target;
    this.prevCameraX = target;
  }

  private computeTargetCameraX(sim: Simulation): number {
    if (sim.worldWidth <= WORLD_WIDTH) return 0;
    const p = sim.player;
    const pcx = p.x + p.w * 0.5;
    const lookAhead = p.facing * 42;
    const desired = pcx + lookAhead - WORLD_WIDTH * 0.42;
    return Math.max(0, Math.min(sim.worldWidth - WORLD_WIDTH, desired));
  }

  clearShake(): void {
    this.shakeTrauma = 0;
  }

  addShake(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  addPop(x: number, y: number, text: string, color = '#1d1714'): void {
    this.pops.push({
      x: Math.max(44, Math.min(this.worldWidthHint - 44, x)),
      y: Math.max(28, Math.min(WORLD_HEIGHT - 24, y)),
      text,
      color,
      life: 0,
      maxLife: 40,
    });
  }

  spawnDeathGibs(x: number, y: number, color = this.palette.playerBody, cause?: string): void {
    this.addShake(cause === 'anvil' ? 1.0 : 0.8);
    for (let i = 0; i < 22; i++) {
      const angle = this.rand() * Math.PI * 2;
      const mag = (0.3 + this.rand() * 0.95) * 280;
      this.particles.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 95,
        size: 4 + this.rand() * 5.5,
        color: i % 3 === 0 ? this.palette.bloodRed : color,
        life: 0,
        maxLife: 28 + this.rand() * 18,
        gravity: 780,
        gib: true,
      });
    }
  }

  ingestEvents(
    events: SimEvent[],
    burstColor = this.palette.playerBody,
    silentPops = false,
    deferDeathBurst = false,
  ): void {
    const hasSmugRealSpike = events.some((e) => e.type === 'real_spike_smug');
    const hasHudCrush = events.some((e) => e.type === 'hud_crush');
    for (const ev of events) {
      switch (ev.type) {
        case 'jump':
          this.spawnBurst(ev.x, ev.y, 5, '#d6c7b2', 80, 16, 220);
          break;
        case 'land':
          this.spawnBurst(ev.x, ev.y, 4, '#c7b59e', 70, 14, 180);
          break;
        case 'death':
          if (!deferDeathBurst) {
            this.spawnDeathGibs(ev.x, ev.y, burstColor, ev.cause);
          }
          if (
            !silentPops &&
            !(ev.cause === 'spike' && hasSmugRealSpike) &&
            !(ev.cause === 'hud_drop' && hasHudCrush)
          ) {
            const label =
              ev.cause === 'anvil'
                ? 'BONK!'
                : ev.cause === 'delayed_spike'
                  ? 'GOTCHA!'
                  : ev.cause === 'shrink_ring'
                    ? 'SLICED!'
                    : ev.cause === 'pit'
                      ? 'WHOOPS!'
                      : 'SPLAT!';
            this.addPop(ev.x, ev.y - 20, label, '#dc2626');
          }
          break;
        case 'ghost_vanish':
          this.spawnBurst(
            ev.col * TILE_SIZE + TILE_SIZE * 0.5,
            ev.row * TILE_SIZE + TILE_SIZE * 0.5,
            12,
            this.palette.wallTop,
            140,
            24,
            380,
          );
          break;
        case 'door_scurry':
          this.spawnBurst(ev.fromX, ev.fromY + 14, 8, '#fde047', 140, 22, 200);
          if (!silentPops) this.addPop(ev.fromX, ev.fromY - 22, 'BYE!!', '#15803d');
          break;
        case 'anvil_bonk':
          this.addShake(0.9);
          this.spawnBurst(ev.x, ev.y - 4, 16, '#a89a8c', 220, 26, 280);
          break;
        case 'spike_pop':
          this.spawnBurst(
            ev.col * TILE_SIZE + TILE_SIZE * 0.5,
            ev.row * TILE_SIZE,
            8,
            '#ef4444',
            150,
            18,
            320,
          );
          break;
        case 'gravity_flip':
          this.spawnBurst(ev.x, ev.y, 12, '#38bdf8', 170, 22, ev.toInverted ? -240 : 240);
          if (!silentPops) this.addPop(ev.x, ev.y - 18, 'FLIP!', '#0284c7');
          break;
        case 'spring_boing':
          this.addShake(0.45);
          this.spawnBurst(ev.x, ev.y, 12, '#facc15', 190, 22, 260);
          if (!silentPops) this.addPop(ev.x, ev.y - 26, 'BOING!', '#d97706');
          break;
        case 'win':
          this.spawnBurst(ev.x, ev.y, 22, '#22c55e', 240, 34, 240);
          this.spawnBurst(ev.x, ev.y, 14, '#facc15', 210, 32, 200);
          if (!silentPops) this.addPop(ev.x, ev.y - 26, 'CLEAR!', '#15803d');
          break;
        case 'checkpoint':
          this.spawnBurst(ev.x, ev.y, 14, '#10b981', 180, 26, 200);
          this.spawnBurst(ev.x, ev.y, 8, '#fde047', 150, 24, 180);
          if (!silentPops) this.addPop(ev.x, ev.y - 24, 'CHECKPOINT!', '#047857');
          break;
        case 'pop_wall':
          this.addShake(0.35);
          this.spawnBurst(ev.x, ev.y, 10, '#facc15', 150, 20, 260);
          if (!silentPops) this.addPop(ev.x, ev.y - 22, 'BONK!', '#b45309');
          break;
        case 'fake_exit_tease':
          this.spawnBurst(ev.x, ev.y, 12, '#4ade80', 170, 16, 180);
          break;
        case 'fake_exit_betray':
          this.addShake(0.75);
          this.spawnBurst(ev.x, ev.y, 16, '#ef4444', 220, 26, 300);
          if (!silentPops) this.addPop(ev.x, ev.y - 26, 'NOPE!!', '#dc2626');
          break;
        case 'dart_fire':
          this.spawnBurst(ev.x, ev.y, 6, '#fb7185', 130, 14, 140);
          break;
        case 'controls_flip':
          this.spawnBurst(ev.x, ev.y, 12, '#06b6d4', 165, 22, 160);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 22, ev.reversed ? 'SWAP ⇄' : 'NORMAL', '#0891b2');
          }
          break;
        case 'director_shift':
          this.addShake(0.28);
          this.spawnBurst(ev.x, ev.y, 10, '#a89a8c', 130, 20, 240);
          if (!silentPops && ev.label) {
            this.addPop(ev.x, ev.y - 22, ev.label, '#b91c1c');
          }
          break;
        case 'physics_mod':
          this.spawnBurst(ev.x, ev.y, 12, '#a855f7', 175, 22, 160);
          if (!silentPops && ev.label) {
            this.addPop(ev.x, ev.y - 22, ev.label, '#7e22ce');
          }
          break;
        case 'ring_spawn':
          this.addShake(0.3);
          this.spawnBurst(ev.cx, ev.cy, 10, '#ef4444', 150, 20, 40);
          if (!silentPops && ev.label) {
            this.addPop(ev.cx, ev.cy - 28, ev.label, '#dc2626');
          }
          break;
        case 'ring_phase':
          this.spawnBurst(ev.x, ev.y, 16, '#38bdf8', 180, 24, 90);
          this.spawnBurst(ev.x, ev.y, 8, '#e0f2fe', 140, 20, 60);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 26, 'PHASE!', '#0284c7');
          }
          break;
        case 'ring_dissolve':
          this.spawnBurst(ev.cx, ev.cy, 14, '#f87171', 160, 20, 80);
          break;
        case 'cloak_runaway':
          this.spawnBurst(ev.fromX, ev.fromY + 12, 10, '#38bdf8', 150, 22, 180);
          if (!silentPops) {
            this.addPop(ev.fromX, ev.fromY - 26, 'SIKE!!', '#0284c7');
          }
          break;
        case 'tether_attach':
          this.spawnBurst(ev.x, ev.y, 8, '#facc15', 130, 18, 180);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 24, 'TETHERED!', '#ca8a04');
          }
          break;
        case 'tether_snap':
          this.addShake(0.6);
          this.spawnBurst(ev.x, ev.y, 14, '#f97316', 210, 22, 220);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 28, 'YOINK!!', '#dc2626');
          }
          break;
        case 'tether_runaway':
          this.addShake(0.35);
          this.spawnBurst(ev.fromX, ev.fromY, 10, '#facc15', 160, 20, 180);
          if (!silentPops) {
            this.addPop(ev.fromX, ev.fromY - 26, 'COME BACK!!', '#d97706');
          }
          break;
        case 'tether_snip':
          this.spawnBurst(ev.x, ev.y, 14, '#38bdf8', 190, 22, 180);
          this.spawnBurst((ev.x + ev.anchorX) * 0.5, (ev.y + ev.anchorY) * 0.5, 8, '#facc15', 120, 24, 340);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 24, 'SNIP! ✓', '#0284c7');
          }
          break;
        case 'tether_dull':
          this.addShake(0.45);
          this.spawnBurst(ev.x, ev.y, 12, '#ef4444', 170, 20, 220);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 24, 'DULL!!', '#dc2626');
          }
          break;
        case 'pinball_bump': {
          this.addShake(0.55);
          this.spawnBurst(ev.x, ev.y, 14, '#e11d90', 220, 22, 180);
          this.spawnBurst(ev.x, ev.y, 10, '#facc15', 180, 18, 120);
          if (!silentPops) {
            const label =
              ev.combo >= 3
                ? `BUMP!! x${ev.combo}!!`
                : ev.combo === 2
                  ? 'BUMP!! x2!'
                  : 'BUMP!!';
            this.addPop(ev.x, ev.y - 26, label, '#e11d90');
          }
          break;
        }
        case 'size_change': {
          const grew =
            ev.to === 'mega' ||
            (ev.to === 'giant' && ev.from !== 'mega') ||
            (ev.to === 'normal' && ev.from === 'tiny');
          if (ev.isSike) {
            this.addShake(0.7);
            this.spawnBurst(ev.x, ev.y, 18, '#a855f7', 230, 24, 200);
            if (!silentPops) this.addPop(ev.x, ev.y - 34, 'SIKE!! MEGA!!', '#a855f7');
          } else if (ev.to === 'normal') {
            this.spawnBurst(ev.x, ev.y, 10, '#22c55e', 150, 18, 120);
            if (!silentPops) this.addPop(ev.x, ev.y - 26, 'NORMAL ✓', '#16a34a');
          } else if (grew) {
            this.addShake(0.45);
            this.spawnBurst(ev.x, ev.y, 14, '#f97316', 190, 22, 160);
            if (!silentPops) this.addPop(ev.x, ev.y - 30, 'GROW!!', '#ea580c');
          } else {
            this.spawnBurst(ev.x, ev.y, 12, '#06b6d4', 170, 20, 120);
            if (!silentPops) this.addPop(ev.x, ev.y - 24, 'SHRINK!!', '#0284c7');
          }
          break;
        }
        case 'door_too_big':
          this.addShake(0.42);
          this.spawnBurst(ev.x, ev.y, 10, '#f97316', 150, 18, 180);
          if (!silentPops) this.addPop(ev.x, ev.y - 30, 'TOO BIG!!', '#dc2626');
          break;
        case 'wind_gust':
          if (ev.tinyBlown && !silentPops) {
            this.addPop(ev.x, ev.y - 22, 'TOO LIGHT!! WHOOSH!!', '#0284c7');
          }
          break;
        case 'cracked_floor_break':
          this.addShake(0.55);
          this.spawnBurst(ev.x, ev.y, 16, '#92400e', 210, 26, 380);
          if (!silentPops) this.addPop(ev.x, ev.y - 24, 'TOO HEAVY!!', '#b45309');
          break;
        case 'jump_empty':
          this.addShake(0.22);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 34, ev.inDebt ? 'IN DEBT!!' : 'NO JUMPS!!', '#dc2626');
          }
          break;
        case 'jump_tax_spent':
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 14, '-1', '#dc2626');
          }
          break;
        case 'jump_token_collect':
          this.spawnBurst(ev.x, ev.y, 14, '#facc15', 190, 22, 140);
          this.spawnBurst(ev.x, ev.y, 8, '#22c55e', 140, 18, 100);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 26, `+${ev.amount} JUMP ✓`, '#16a34a');
          }
          break;
        case 'jump_tax_audit':
          this.addShake(0.75);
          this.spawnBurst(ev.x, ev.y, 18, '#dc2626', 240, 24, 200);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 30, `TAX AUDIT!! ${ev.penalty}`, '#dc2626');
          }
          break;
        case 'jump_tax_toll':
          this.addShake(0.3);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 28, ev.label, '#dc2626');
          }
          break;
        case 'door_in_debt':
          this.addShake(0.42);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 30, 'PAY YOUR DEBT!!', '#dc2626');
          }
          break;
        case 'shadow_spawn':
          this.addShake(0.42);
          this.spawnBurst(
            ev.x,
            ev.y,
            16,
            ev.mode === 'mirror' ? '#a855f7' : '#dc2626',
            200,
            24,
            140,
          );
          if (!silentPops) {
            this.addPop(
              ev.x,
              ev.y - 30,
              ev.label,
              ev.mode === 'mirror' ? '#9333ea' : '#dc2626',
            );
          }
          break;
        case 'shadow_baited':
          this.addShake(0.32);
          this.spawnBurst(ev.x, ev.y, 18, '#c084fc', 210, 24, 150);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 26, 'BAITED!!', '#9333ea');
          }
          break;
        case 'shadow_kill':
          this.addShake(0.6);
          if (!silentPops) {
            this.addPop(
              ev.x,
              ev.y - 32,
              ev.mode === 'mirror' ? 'MIRRORED!!' : 'OUTPLAYED YOURSELF!!',
              ev.mode === 'mirror' ? '#9333ea' : '#dc2626',
            );
          }
          break;
        case 'ice_reveal':
          this.spawnBurst(ev.x, ev.y, 14, '#38bdf8', 175, 22, 160);
          this.spawnBurst(ev.x, ev.y, 8, '#ecfeff', 140, 18, 120);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 26, 'SLIPPERY!!', '#0284c7');
          }
          break;
        case 'ice_skid':
          for (let i = 0; i < 3; i++) {
            this.particles.push({
              x: ev.x + ev.dir * (6 + this.rand() * 4),
              y: ev.y - 2,
              prevX: ev.x,
              prevY: ev.y - 2,
              vx: ev.dir * (45 + this.rand() * 75),
              vy: -(40 + this.rand() * 70),
              size: 2.5 + this.rand() * 2.5,
              color: i === 0 ? '#ffffff' : '#67e8f9',
              life: 0,
              maxLife: 12 + this.rand() * 8,
              gravity: 320,
            });
          }
          break;
        case 'flash_freeze':
          this.addShake(0.48);
          this.frostWaves.push({
            x: ev.x,
            y: ev.y,
            radius: 16,
            maxRadius: 420,
            life: 0,
            maxLife: 28,
          });
          this.spawnBurst(ev.x, ev.y, 20, '#38bdf8', 240, 26, 80);
          this.spawnBurst(ev.x, ev.y, 12, '#ecfeff', 200, 22, 60);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 34, ev.label, '#0284c7');
          }
          break;
        case 'curling_spawn':
          this.addShake(0.28);
          this.spawnBurst(ev.x, ev.y, 10, '#67e8f9', 160, 18, 100);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 30, ev.label, '#0284c7');
          }
          break;
        case 'curling_shatter':
          this.addShake(0.45);
          this.spawnBurst(ev.x, ev.y, 20, '#67e8f9', 240, 26, 420);
          this.spawnBurst(ev.x, ev.y, 10, '#ffffff', 200, 22, 360);
          break;
        case 'doll_zap':
          this.addShake(0.68);
          this.spawnBurst(ev.toX, ev.toY, 16, '#facc15', 220, 26, 140);
          this.spawnBurst(ev.toX, ev.toY, 14, '#f472b6', 200, 24, 120);
          if (!silentPops) {
            this.addPop(ev.toX, ev.toY - 34, 'PEEK-A-BOO!!', '#db2777');
          }
          break;
        case 'decoy_squish':
          this.spawnBurst(ev.x, ev.y, 8, '#34d399', 110, 18, 80);
          if (!silentPops && ev.isFirstInRoom) {
            this.addPop(ev.x, ev.y - 28, 'JUST KIDDING!! SAFE ✓', '#059669');
          }
          break;
        case 'decoy_rearm':
          this.addShake(0.32);
          this.spawnBurst(ev.x, ev.y, 10, '#ef4444', 150, 18, 220);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 24, 'TOO SLOW!', '#dc2626');
          }
          break;
        case 'real_spike_smug':
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 28, "I'M REAL!!", '#dc2626');
          }
          break;
        case 'hud_detach':
          this.addShake(0.25);
          this.spawnBurst(ev.x, TILE_SIZE, 10, '#facc15', 140, 20, 260);
          if (!silentPops && ev.label) {
            this.addPop(ev.x, TILE_SIZE + 26, ev.label, '#f59e0b');
          }
          break;
        case 'hud_ceiling_smash':
          this.addShake(0.45);
          this.spawnBurst(ev.x, ev.y, 16, this.palette.wallTop, 210, 26, 440);
          break;
        case 'hud_land':
          this.addShake(0.72);
          this.spawnBurst(ev.x, ev.y - 2, 18, '#e7e5e4', 220, 24, 200);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 54, 'BONK!!', '#1e1916');
          }
          break;
        case 'hud_crush':
          this.addShake(0.85);
          if (!silentPops) {
            this.addPop(ev.x, ev.y - 34, ev.label, '#dc2626');
          }
          break;
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    maxLife: number,
    gravity: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = this.rand() * Math.PI * 2;
      const mag = (0.35 + this.rand() * 0.75) * speed;
      this.particles.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 45,
        size: 3 + this.rand() * 5,
        color,
        life: 0,
        maxLife: maxLife * (0.7 + this.rand() * 0.5),
        gravity,
      });
    }
  }

  stepVisuals(sim?: Simulation): void {
    this.shakeTrauma = Math.max(0, this.shakeTrauma - 0.07);
    if (sim) {
      this.worldWidthHint = sim.worldWidth;
      this.prevCameraX = this.cameraX;
      if (sim.worldWidth > WORLD_WIDTH) {
        const target = this.computeTargetCameraX(sim);
        this.cameraX += (target - this.cameraX) * 0.18;
        if (Math.abs(target - this.cameraX) < 0.35) {
          this.cameraX = target;
        }
      } else {
        this.cameraX = 0;
        this.prevCameraX = 0;
      }
    }
    const dt = 1 / 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.prevX = pt.x;
      pt.prevY = pt.y;
      pt.life++;
      pt.vy += pt.gravity * dt;
      const nextX = pt.x + pt.vx * dt;
      const nextY = pt.y + pt.vy * dt;

      if (pt.gib && sim) {
        const col = Math.floor(nextX / TILE_SIZE);
        const row = Math.floor(nextY / TILE_SIZE);
        if (sim.isCellSolid(col, row)) {
          pt.vy *= -0.42;
          pt.vx *= 0.68;
        } else {
          pt.x = nextX;
          pt.y = nextY;
        }
      } else {
        pt.x = nextX;
        pt.y = nextY;
      }

      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      pop.life++;
      pop.y -= 0.85;
      if (pop.life >= pop.maxLife) {
        this.pops.splice(i, 1);
      }
    }
    for (let i = this.frostWaves.length - 1; i >= 0; i--) {
      const fw = this.frostWaves[i];
      fw.life++;
      const t = fw.life / fw.maxLife;
      fw.radius = 16 + (fw.maxRadius - 16) * (1 - (1 - t) * (1 - t));
      if (fw.life >= fw.maxLife) {
        this.frostWaves.splice(i, 1);
      }
    }
  }

  /**
   * Computes grid cells directly underneath untriggered floor-embedded Ghost Floors
   * so recessed spike pits (and previous pit splats!) stay 100% concealed until collapse.
   */
  private computeConcealedPitCells(
    tiles: readonly TileType[],
    ghostFloors: readonly GhostFloorState[],
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): Set<number> {
    const concealed = new Set<number>();
    const isFloorTile = (c: number, r: number): boolean => {
      if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
      const t = tiles[tileIndex(c, r, cols)];
      return (
        t === Tile.SOLID ||
        t === Tile.GHOST_FLOOR ||
        t === Tile.DELAYED_SPIKE ||
        t === Tile.SIDE_SPIKE
      );
    };

    for (const gf of ghostFloors) {
      if (gf.phase === 'gone') continue;
      const embeddedInFloor =
        isFloorTile(gf.col - 1, gf.row) || isFloorTile(gf.col + 1, gf.row);
      if (!embeddedInFloor) continue;

      const pitCells: number[] = [];
      let hasSpike = false;
      for (let r = gf.row + 1; r < rows; r++) {
        const idx = tileIndex(gf.col, r, cols);
        const t = tiles[idx];
        if (t === Tile.SOLID) break;
        if (t === Tile.SPIKE) hasSpike = true;
        pitCells.push(idx);
      }
      // Only mask cells beneath a Ghost Floor when they actually form a recessed spike pit,
      // never a walkable open air corridor underneath an elevated Ghost Floor bridge!
      if (hasSpike) {
        for (const idx of pitCells) {
          concealed.add(idx);
        }
      }
    }
    return concealed;
  }

  /**
   * Unified masonry visibility map so SOLID walls, dormant Ceiling Slams, intact Ghost Floors,
   * Delayed Spikes, Side Spikes, and concealed pit facades fuse with ZERO interior border seams!
   */
  private buildSeamlessBrickGrid(
    tiles: readonly TileType[],
    ghostFloors: readonly GhostFloorState[],
    ceilingSlams: readonly CeilingSlamState[],
    concealedCells: ReadonlySet<number>,
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): Set<number> {
    const grid = new Set<number>();
    const ghostGone = new Set<number>();
    for (const gf of ghostFloors) {
      if (gf.phase === 'gone') ghostGone.add(tileIndex(gf.col, gf.row, cols));
    }
    const slamActive = new Set<number>();
    for (const cs of ceilingSlams) {
      if (cs.phase !== 'idle') slamActive.add(tileIndex(cs.col, cs.row, cols));
    }

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const idx = tileIndex(col, row, cols);
        if (concealedCells.has(idx)) {
          grid.add(idx);
          continue;
        }
        const t = tiles[idx];
        if (t === Tile.SOLID || t === Tile.DELAYED_SPIKE || t === Tile.SIDE_SPIKE) {
          grid.add(idx);
        } else if (t === Tile.GHOST_FLOOR && !ghostGone.has(idx)) {
          grid.add(idx);
        } else if (t === Tile.CEILING_SLAM && !slamActive.has(idx)) {
          grid.add(idx);
        }
      }
    }
    return grid;
  }

  private getEdges(
    seamlessGrid: ReadonlySet<number>,
    col: number,
    row: number,
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): BrickEdges {
    const has = (c: number, r: number): boolean => {
      if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
      return seamlessGrid.has(tileIndex(c, r, cols));
    };
    return {
      topExposed: !has(col, row - 1),
      bottomExposed: !has(col, row + 1),
      leftExposed: !has(col - 1, row),
      rightExposed: !has(col + 1, row),
    };
  }

  render(opts: RenderOptions): void {
    this.palette =
      opts.mode === 'editor'
        ? CHAPTER_BIOMES.bootcamp
        : (opts.biome ?? resolveBiomeForRoomId(opts.sim.room.id));
    const ctx = this.ctx;
    const renderAlpha = opts.renderAlpha ?? 1;
    // Keep transform synced without forcing unnecessary canvas allocations
    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);

    ctx.save();

    if (this.shakeTrauma > 0.01 && opts.mode !== 'editor' && !opts.paused) {
      const mag = this.shakeTrauma * this.shakeTrauma * 13;
      const ox = (Math.sin(opts.frameTime * 0.11) + Math.cos(opts.frameTime * 0.19)) * 0.5 * mag;
      const oy = (Math.cos(opts.frameTime * 0.14) - Math.sin(opts.frameTime * 0.08)) * 0.5 * mag;
      ctx.translate(ox, oy);
    }

    this.palette =
      opts.mode === 'editor'
        ? CHAPTER_BIOMES.bootcamp
        : (opts.biome ?? resolveBiomeForRoomId(opts.sim.room.id));

    // 1. Clean chapter biome negative space
    ctx.fillStyle = this.palette.bg;
    ctx.fillRect(-16, -16, WORLD_WIDTH + 32, WORLD_HEIGHT + 32);

    // Subtle tile grid lines ONLY in Build Mode!
    if (opts.mode === 'editor') {
      ctx.strokeStyle = 'rgba(65, 51, 41, 0.18)';
      ctx.lineWidth = 1;
      for (let c = 1; c < GRID_COLS; c++) {
        const x = c * TILE_SIZE + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_HEIGHT);
        ctx.stroke();
      }
      for (let r = 1; r < GRID_ROWS; r++) {
        const y = r * TILE_SIZE + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_WIDTH, y);
        ctx.stroke();
      }

      if (opts.editorTiles) {
        this.renderEditorWorld(
          ctx,
          opts.editorTiles,
          opts.editorHover ?? null,
          opts.editorSelectedTile,
          opts.frameTime,
        );
      }
      if (opts.demoBanner) {
        this.drawFailReelCaption(ctx, opts.demoBanner);
      }
      ctx.restore();
      return;
    }

    // Subtle drifting ambient dust motes in Play / Fail-Reel mode (clean atmospheric depth)
    this.drawAmbientDustMotes(ctx, opts.frameTime);

    const activeSim = opts.sim;
    const cols = activeSim.cols;
    const rows = activeSim.rows;
    const camX =
      activeSim.worldWidth > WORLD_WIDTH
        ? this.prevCameraX + (this.cameraX - this.prevCameraX) * (opts.paused ? 1 : renderAlpha)
        : 0;
    const minVisCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const maxVisCol = Math.min(cols - 1, Math.ceil((camX + WORLD_WIDTH) / TILE_SIZE) + 1);

    const ghostFloors =
      opts.mode === 'failreel' && opts.failReelSims
        ? this.mergeGhostFloors(opts.failReelSims)
        : activeSim.ghostFloors;
    const delayedSpikes =
      opts.mode === 'failreel' && opts.failReelSims
        ? this.mergeDelayedSpikes(opts.failReelSims)
        : activeSim.delayedSpikes;
    const ceilingSlams =
      opts.mode === 'failreel' && opts.failReelSims
        ? this.mergeCeilingSlams(opts.failReelSims)
        : activeSim.ceilingSlams;
    const runningDoors =
      opts.mode === 'failreel' && opts.failReelSims
        ? this.mergeRunningDoors(opts.failReelSims)
        : activeSim.runningDoors;
    const gravityFlips =
      opts.mode === 'failreel' && opts.failReelSims
        ? this.mergeGravityFlips(opts.failReelSims)
        : activeSim.gravityFlips;
    const trollSprings =
      opts.mode === 'failreel' && opts.failReelSims
        ? this.mergeTrollSprings(opts.failReelSims)
        : activeSim.trollSprings;

    // Cache concealedCells + seamlessGrid so zero Sets allocate per frame during steady play
    let gridKey = `${activeSim.room.id}|${cols}x${rows}|${activeSim.tileMutationVersion}|${opts.xrayActive ? 1 : 0}|`;
    for (let i = 0; i < ghostFloors.length; i++) {
      gridKey += ghostFloors[i].phase === 'gone' ? '0' : '1';
    }
    gridKey += '|';
    for (let i = 0; i < ceilingSlams.length; i++) {
      gridKey += ceilingSlams[i].phase === 'idle' ? '1' : '0';
    }
    if (gridKey !== this.cachedGridKey) {
      this.cachedGridKey = gridKey;
      this.cachedConcealedCells = opts.xrayActive
        ? new Set<number>()
        : this.computeConcealedPitCells(activeSim.tiles, ghostFloors, cols, rows);
      this.cachedSeamlessGrid = this.buildSeamlessBrickGrid(
        activeSim.tiles,
        ghostFloors,
        ceilingSlams,
        this.cachedConcealedCells,
        cols,
        rows,
      );
    }
    const concealedCells = this.cachedConcealedCells;
    const seamlessGrid = this.cachedSeamlessGrid;

    // Begin world-space camera transform for wide scrolling levels
    ctx.save();
    if (camX !== 0) {
      ctx.translate(-Math.round(camX), 0);
    }

    // 2. Soft inner drop-shadow cast from exposed brick edges onto cream air (viewport-culled)
    this.drawBrickAmbientShadows(ctx, seamlessGrid, cols, rows, minVisCol, maxVisCol);

    // 3. Render static tiles (viewport-culled; excludes concealed pit cells)
    this.renderBaseTiles(
      ctx,
      activeSim.tiles,
      opts.frameTime,
      concealedCells,
      seamlessGrid,
      cols,
      rows,
      minVisCol,
      maxVisCol,
    );

    // 4. Render Evil Director Moving/Morphing Chunks (widening pits, sliding walls, shrinking islands)
    for (const ch of activeSim.movingChunks) {
      this.drawMovingChunk(ctx, ch, opts.frameTime, renderAlpha);
    }

    // 5. Render pit-layer splats ONLY when NOT concealed by an intact Ghost Floor!
    const exposedSplats: DeathSplat[] = [];
    for (const splat of opts.splats) {
      if (splat.cellIdx !== undefined && concealedCells.has(splat.cellIdx)) {
        continue;
      }
      exposedSplats.push(splat);
    }

    // 6. Render seamless brick facades over concealed pit cells (hiding spikes & pit splats cleanly!)
    for (const idx of concealedCells) {
      const col = idx % cols;
      if (col < minVisCol || col > maxVisCol) continue;
      const row = Math.floor(idx / cols);
      this.drawBrick(
        ctx,
        col * TILE_SIZE,
        row * TILE_SIZE,
        col,
        row,
        1,
        this.getEdges(seamlessGrid, col, row, cols, rows),
      );
    }

    // 7. Render dynamic Lie Triggers & Checkpoints (100% seamless & disguised until triggered!)
    for (const gf of ghostFloors) {
      if (gf.col < minVisCol || gf.col > maxVisCol) continue;
      this.drawGhostFloor(ctx, gf, opts.frameTime, seamlessGrid, cols, rows);
    }
    for (const ds of delayedSpikes) {
      if (ds.col < minVisCol || ds.col > maxVisCol) continue;
      this.drawDelayedSpike(ctx, ds, seamlessGrid, cols, rows);
    }
    for (const ss of activeSim.sideSpikes) {
      if (ss.col < minVisCol || ss.col > maxVisCol) continue;
      this.drawSideSpike(ctx, ss, seamlessGrid, cols, rows);
    }
    for (const cs of ceilingSlams) {
      if (cs.col < minVisCol || cs.col > maxVisCol) continue;
      const anvilKey = `${cs.col},${cs.row}`;
      const isSmeared = opts.smearedAnvils?.has(anvilKey) ?? false;
      this.drawCeilingSlam(ctx, cs, isSmeared, seamlessGrid, renderAlpha, cols, rows);
    }
    for (const pw of activeSim.popWalls) {
      if (pw.col < minVisCol || pw.col > maxVisCol) continue;
      this.drawPopWall(ctx, pw);
    }
    const showGravityShimmer = (opts.deathsInRoom ?? 0) >= 3 || opts.xrayActive;
    let minCeilingExitRow = rows;
    if (showGravityShimmer && gravityFlips.length > 0) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = activeSim.tiles[tileIndex(c, r, cols)];
          if (
            (t === Tile.EXIT || t === Tile.RUNNING_EXIT) &&
            isDoorCeilingMounted(activeSim.tiles, c, r, cols, rows)
          ) {
            minCeilingExitRow = Math.min(minCeilingExitRow, r);
          }
        }
      }
    }
    const hasCeilingExit = minCeilingExitRow < rows;

    for (const gf of gravityFlips) {
      if (gf.col < minVisCol || gf.col > maxVisCol) continue;
      const gfKey = `${gf.col},${gf.row}`;
      const showHint =
        showGravityShimmer &&
        ((opts.triggeredGravityFlips?.has(gfKey) ?? false) ||
          (hasCeilingExit && gf.row > minCeilingExitRow));
      this.drawGravityFlip(ctx, gf, showHint, opts.frameTime);
    }
    for (const rz of activeSim.reverseZones) {
      if (rz.col < minVisCol || rz.col > maxVisCol) continue;
      this.drawReverseZone(ctx, rz);
    }
    for (const cp of activeSim.checkpoints) {
      if (cp.col < minVisCol || cp.col > maxVisCol) continue;
      this.drawCheckpoint(ctx, cp, opts.frameTime);
    }
    for (const ts of trollSprings) {
      if (ts.col < minVisCol || ts.col > maxVisCol) continue;
      this.drawTrollSpring(ctx, ts, opts.frameTime);
    }
    for (const fe of activeSim.fakeExits) {
      if (fe.col < minVisCol || fe.col > maxVisCol) continue;
      this.drawFakeExit(ctx, fe, opts.frameTime);
    }
    const hasActiveRing = activeSim.shrinkRings.some((sr) => sr.phase !== 'done');
    for (const ct of activeSim.cloakTiles) {
      if (!ct.visible) continue;
      this.drawCloakTile(ctx, ct, opts.frameTime, renderAlpha);
    }
    for (const sc of activeSim.tetherScissors) {
      this.drawTetherScissors(ctx, sc, opts.frameTime);
    }
    for (const hb of activeSim.hyperBumpers) {
      this.drawHyperBumper(ctx, hb, opts.frameTime);
    }
    for (const cf of activeSim.crackedFloors) {
      this.drawCrackedFloor(ctx, cf);
    }
    for (const wf of activeSim.windFans) {
      this.drawWindFan(ctx, wf, opts.frameTime);
    }
    for (const sr of activeSim.sizeRays) {
      const belowRow = sr.bottomRow + 1;
      const belowTile =
        belowRow < activeSim.rows
          ? activeSim.tiles[tileIndex(sr.col, belowRow, activeSim.cols)]
          : Tile.SOLID;
      const endsInAir =
        belowTile !== Tile.SOLID &&
        belowTile !== Tile.GHOST_FLOOR &&
        belowTile !== Tile.DELAYED_SPIKE &&
        belowTile !== Tile.CEILING_SLAM &&
        belowTile !== Tile.SIDE_SPIKE;
      this.drawSizeRay(ctx, sr, opts.frameTime, endsInAir);
    }
    for (const jt of activeSim.jumpTokens) {
      this.drawJumpToken(ctx, jt, opts.frameTime);
    }
    for (const it of activeSim.iceTiles) {
      if (it.col < minVisCol || it.col > maxVisCol) continue;
      this.drawIceTile(ctx, it, opts.frameTime);
    }
    for (const cb of activeSim.curlingBlocks) {
      this.drawCurlingBlock(ctx, cb, opts.frameTime, renderAlpha);
    }
    for (const hb of activeSim.hudBlocks) {
      this.drawHudBlock(ctx, hb, opts.hudLiveStats, opts.frameTime, renderAlpha);
    }
    for (const ds of activeSim.decoySpikes) {
      if (ds.col < minVisCol || ds.col > maxVisCol) continue;
      this.drawDecoySpike(ctx, ds, opts.frameTime);
    }
    for (const sr of activeSim.smugRealSpikes) {
      if (sr.col < minVisCol || sr.col > maxVisCol) continue;
      this.drawSmugRealSpike(ctx, sr.col, sr.row, activeSim.tiles, cols, rows);
    }
    if (activeSim.watcherDoll && activeSim.watcherDoll.active) {
      this.drawWatcherDoll(
        ctx,
        activeSim.watcherDoll,
        activeSim.player,
        camX,
        opts.frameTime,
        renderAlpha,
      );
    }
    for (const sc of activeSim.shadowClones) {
      this.drawShadowClone(ctx, sc, opts.frameTime, renderAlpha, activeSim.worldHeight);
    }
    if (opts.mode === 'play' && activeSim.player.pinballTrail.length > 0) {
      this.drawPinballTrail(ctx, activeSim.player);
    }
    const livePlayerCx =
      activeSim.player.prevX +
      (activeSim.player.x - activeSim.player.prevX) * renderAlpha +
      activeSim.player.w * 0.5;
    for (const ta of activeSim.tetherAnchors) {
      this.drawTetherAnchor(ctx, ta, opts.frameTime, renderAlpha, livePlayerCx);
    }
    for (const ta of activeSim.tetherAnchors) {
      if (!ta.attached || ta.severed) continue;
      this.drawBungeeCord(ctx, ta, activeSim.player, opts.frameTime, renderAlpha);
    }
    for (const rd of runningDoors) {
      this.drawRunningDoor(ctx, rd, opts.frameTime, renderAlpha);
    }
    for (const d of activeSim.darts) {
      this.drawDart(ctx, d, renderAlpha);
    }

    // 8. Persistent surface-snapped crimson paint decals (never floating in empty air!)
    for (const splat of exposedSplats) {
      if (splat.x < camX - 48 || splat.x > camX + WORLD_WIDTH + 48) continue;
      this.drawDeathSplat(ctx, splat);
    }

    // 9. Trap X-Ray Overlay (Mercy Escape Hatch)
    if (opts.xrayActive) {
      this.renderXRayOverlay(ctx, activeSim.tiles, opts.frameTime, cols, rows, minVisCol, maxVisCol);
    }

    // 10. Live Moving Ghosts (smoothly interpolated!)
    for (const g of opts.ghosts) {
      this.drawGhost(ctx, g, opts.frameTime, renderAlpha, activeSim.worldWidth);
    }

    // 11. Live Player (frozen in O_O panic during 45ms hit-stop!)
    if (opts.mode === 'play' && (activeSim.player.alive || opts.hitStopActive)) {
      const playerAlpha = opts.hitStopActive ? 1 : renderAlpha;
      const attachedTether = activeSim.tetherAnchors.find((a) => a.attached && !a.severed);
      let tetherLook: { dx: number; dy: number } | null = null;
      if (attachedTether) {
        const ax =
          attachedTether.prevX + (attachedTether.x - attachedTether.prevX) * playerAlpha;
        const ay =
          attachedTether.prevY + (attachedTether.y - attachedTether.prevY) * playerAlpha;
        const px =
          activeSim.player.prevX +
          (activeSim.player.x - activeSim.player.prevX) * playerAlpha +
          activeSim.player.w * 0.5;
        const py =
          activeSim.player.prevY +
          (activeSim.player.y - activeSim.player.prevY) * playerAlpha +
          activeSim.player.h * 0.5;
        const dist = Math.hypot(ax - px, ay - py) || 1;
        tetherLook = {
          dx: (ax - px) / dist,
          dy: ((ay - py) / dist) * activeSim.player.gravityDir,
        };
      }
      const pCenterX =
        activeSim.player.prevX +
        (activeSim.player.x - activeSim.player.prevX) * playerAlpha +
        activeSim.player.w * 0.5;
      const pCenterY =
        activeSim.player.prevY +
        (activeSim.player.y - activeSim.player.prevY) * playerAlpha +
        activeSim.player.h * 0.5;
      let nearExit = false;
      const exitRange = TILE_SIZE * 2.45;
      for (let row = 0; row < activeSim.rows && !nearExit; row++) {
        for (let col = minVisCol; col <= maxVisCol; col++) {
          if (activeSim.tiles[tileIndex(col, row, activeSim.cols)] === Tile.EXIT) {
            const ex = col * TILE_SIZE + TILE_SIZE * 0.5;
            const ey = row * TILE_SIZE + TILE_SIZE * 0.5;
            if (Math.hypot(ex - pCenterX, ey - pCenterY) <= exitRange) {
              nearExit = true;
              break;
            }
          }
        }
      }
      if (!nearExit) {
        for (const rd of runningDoors) {
          if (rd.phase === 'scurrying') continue;
          const rx = rd.prevX + (rd.x - rd.prevX) * playerAlpha + TILE_SIZE * 0.5;
          const ry = rd.prevY + (rd.y - rd.prevY) * playerAlpha + TILE_SIZE * 0.5;
          if (Math.hypot(rx - pCenterX, ry - pCenterY) <= exitRange) {
            nearExit = true;
            break;
          }
        }
      }
      if (!nearExit) {
        for (const fe of activeSim.fakeExits) {
          if (fe.phase !== 'disguised') continue;
          const fx = fe.col * TILE_SIZE + TILE_SIZE * 0.5;
          const fy = fe.row * TILE_SIZE + TILE_SIZE * 0.5;
          if (Math.hypot(fx - pCenterX, fy - pCenterY) <= exitRange) {
            nearExit = true;
            break;
          }
        }
      }
      this.drawPlayer(
        ctx,
        activeSim.player,
        this.palette.playerBody,
        1,
        opts.frameTime,
        playerAlpha,
        hasActiveRing,
        tetherLook,
        nearExit,
      );

      // Bright 2-frame impact ring on death hit-stop (zero full-canvas wash!)
      if (opts.hitStopActive && (opts.hitStopFrame === 1 || opts.hitStopFrame === 2)) {
        const cx = activeSim.player.x + activeSim.player.w * 0.5;
        const cy = activeSim.player.y + activeSim.player.h * 0.5;
        const ringR = opts.hitStopFrame === 1 ? 20 : 30;
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = opts.hitStopFrame === 1 ? 4.5 : 3;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = this.palette.bloodRed;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 11b. Active Shrinking / Rebounding Spike Rings (drawn above player so spikes visibly phase through!)
    for (const sr of activeSim.shrinkRings) {
      if (sr.phase === 'done') continue;
      this.drawShrinkRing(ctx, sr, opts.frameTime, renderAlpha);
    }

    // 11c. Peek-a-Boo Doll twin/single cartoon eye lasers (drawn above player!)
    if (activeSim.watcherDoll && activeSim.watcherDoll.laserTicks > 0) {
      this.drawWatcherDollLasers(ctx, activeSim.watcherDoll, camX, opts.frameTime);
    }

    // 12. Diegetic pre-move onboarding prompts on Room 01 (fades out the instant player moves!)
    if (opts.mode === 'play' && opts.onboardingCue) {
      this.drawOnboardingCue(ctx, activeSim, opts.onboardingCue, opts.frameTime, camX);
    }

    // 13. Pixel-gibs, dust particles, radial frost shockwaves & floating pops (smoothly interpolated!)
    this.drawFrostWaves(ctx);
    this.drawParticles(ctx, renderAlpha);
    this.drawPops(ctx);

    // End world-space camera transform; screen-space HUD/vignette follows!
    ctx.restore();

    // 14. Fail-Reel or Guide Demo floating HUD caption on canvas
    const topCaption = opts.mode === 'failreel' ? opts.failReelBanner : opts.demoBanner;
    if (topCaption) {
      this.drawFailReelCaption(ctx, topCaption);
    }

    // 13b. Subtle pink-red border tint while Peek-a-Boo Doll's eyes are open!
    if (
      activeSim.watcherDoll &&
      activeSim.watcherDoll.active &&
      (activeSim.watcherDoll.phase === 'open' || activeSim.watcherDoll.phase === 'reopen')
    ) {
      ctx.save();
      const pulse = 0.14 + Math.sin(opts.frameTime * 0.015) * 0.04;
      ctx.strokeStyle = `rgba(244, 63, 94, ${pulse * 2.2})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, WORLD_WIDTH - 10, WORLD_HEIGHT - 10);
      ctx.restore();
    }

    // 14. Crisp radial red edge vignette on death/respawn (keeps center 100% clear!)
    const vignetteStrength = opts.hitStopActive ? 0.85 : (opts.respawnFlash ?? 0);
    if (vignetteStrength > 0.01) {
      this.drawDeathEdgeVignette(ctx, vignetteStrength);
    }

    ctx.restore();
  }

  private drawAmbientDustMotes(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.fillStyle = this.palette.dustColor;
    for (let i = 0; i < 16; i++) {
      const seed = i * 97 + 13;
      const baseX = (seed * 53) % (WORLD_WIDTH - 96) + 48;
      const baseY = (seed * 37) % (WORLD_HEIGHT - 96) + 48;
      const x = baseX + Math.sin(time * 0.0005 + i * 1.7) * 14;
      const y = baseY + Math.cos(time * 0.0004 + i * 2.3) * 10;
      const r = 1.2 + (i % 3) * 0.55;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBrickAmbientShadows(
    ctx: CanvasRenderingContext2D,
    seamlessGrid: ReadonlySet<number>,
    cols = GRID_COLS,
    rows = GRID_ROWS,
    minVisCol = 0,
    maxVisCol = cols - 1,
  ): void {
    ctx.save();
    ctx.fillStyle = this.palette.shadowColor;
    const shadowSize = 7;

    for (const idx of seamlessGrid) {
      const col = idx % cols;
      if (col < minVisCol || col > maxVisCol) continue;
      const row = Math.floor(idx / cols);
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;

      // Soft under-ceiling shadow
      if (row + 1 < rows && !seamlessGrid.has(tileIndex(col, row + 1, cols))) {
        ctx.fillRect(x, y + TILE_SIZE, TILE_SIZE, shadowSize);
      }
      // Soft right-of-wall shadow
      if (col + 1 < cols && !seamlessGrid.has(tileIndex(col + 1, row, cols))) {
        ctx.fillRect(x + TILE_SIZE, y, shadowSize - 1, TILE_SIZE);
      }
    }
    ctx.restore();
  }

  private drawDeathEdgeVignette(ctx: CanvasRenderingContext2D, strength: number): void {
    const cx = WORLD_WIDTH * 0.5;
    const cy = WORLD_HEIGHT * 0.5;
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      WORLD_WIDTH * 0.3,
      cx,
      cy,
      WORLD_WIDTH * 0.62,
    );
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(0.68, `rgba(220, 38, 38, ${(0.08 * strength).toFixed(3)})`);
    grad.addColorStop(1, `rgba(220, 38, 38, ${(0.3 * strength).toFixed(3)})`);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.restore();
  }

  private mergeGhostFloors(sims: Simulation[]): GhostFloorState[] {
    if (sims.length === 0) return [];
    const rank = { idle: 0, shaking: 1, gone: 2 };
    return sims[0].ghostFloors.map((base, idx) => {
      let best = base;
      for (let i = 1; i < sims.length; i++) {
        const cand = sims[i].ghostFloors[idx];
        if (cand && (rank[cand.phase] > rank[best.phase] || (cand.phase === best.phase && cand.ticks > best.ticks))) {
          best = cand;
        }
      }
      return best;
    });
  }

  private mergeDelayedSpikes(sims: Simulation[]): DelayedSpikeState[] {
    if (sims.length === 0) return [];
    const rank = { idle: 0, glinting: 1, extended: 2 };
    return sims[0].delayedSpikes.map((base, idx) => {
      let best = base;
      for (let i = 1; i < sims.length; i++) {
        const cand = sims[i].delayedSpikes[idx];
        if (cand && (rank[cand.phase] > rank[best.phase] || (cand.phase === best.phase && cand.ticks > best.ticks))) {
          best = cand;
        }
      }
      return best;
    });
  }

  private mergeCeilingSlams(sims: Simulation[]): CeilingSlamState[] {
    if (sims.length === 0) return [];
    return sims[0].ceilingSlams.map((base, idx) => {
      let best = base;
      for (let i = 1; i < sims.length; i++) {
        const cand = sims[i].ceilingSlams[idx];
        if (cand && cand.y > best.y) best = cand;
      }
      return best;
    });
  }

  private mergeRunningDoors(sims: Simulation[]): RunningDoorState[] {
    if (sims.length === 0) return [];
    const rank = { disguised: 0, scurrying: 1, settled: 2 };
    return sims[0].runningDoors.map((base, idx) => {
      let best = base;
      for (let i = 1; i < sims.length; i++) {
        const cand = sims[i].runningDoors[idx];
        if (cand && (rank[cand.phase] > rank[best.phase] || (cand.phase === best.phase && cand.ticks > best.ticks))) {
          best = cand;
        }
      }
      return best;
    });
  }

  private mergeGravityFlips(sims: Simulation[]): GravityFlipState[] {
    if (sims.length === 0) return [];
    return sims[0].gravityFlips.map((base, idx) => {
      let best = base;
      for (let i = 1; i < sims.length; i++) {
        const cand = sims[i].gravityFlips[idx];
        if (cand && cand.pulseTicks > best.pulseTicks) best = cand;
      }
      return best;
    });
  }

  private mergeTrollSprings(sims: Simulation[]): TrollSpringState[] {
    if (sims.length === 0) return [];
    return sims[0].trollSprings.map((base, idx) => {
      let best = base;
      for (let i = 1; i < sims.length; i++) {
        const cand = sims[i].trollSprings[idx];
        if (cand && (cand.bounceTicks > best.bounceTicks || (cand.triggered && !best.triggered))) {
          best = cand;
        }
      }
      return best;
    });
  }

  private renderBaseTiles(
    ctx: CanvasRenderingContext2D,
    tiles: readonly TileType[],
    time: number,
    concealedCells: ReadonlySet<number>,
    seamlessGrid?: ReadonlySet<number>,
    cols = GRID_COLS,
    rows = GRID_ROWS,
    minVisCol = 0,
    maxVisCol = cols - 1,
  ): void {
    for (let row = 0; row < rows; row++) {
      for (let col = minVisCol; col <= maxVisCol; col++) {
        const idx = tileIndex(col, row, cols);
        if (concealedCells.has(idx)) continue;

        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        const t = tiles[idx];
        if (t === Tile.SOLID) {
          const edges = seamlessGrid
            ? this.getEdges(seamlessGrid, col, row, cols, rows)
            : ALL_EXPOSED_EDGES;
          this.drawBrick(ctx, x, y, col, row, 1, edges);
        } else if (t === Tile.START) {
          this.drawStartMarker(ctx, x, y);
        } else if (t === Tile.EXIT) {
          const ceiling = isDoorCeilingMounted(tiles, col, row, cols, rows);
          this.drawExitDoor(ctx, x, y, time, false, 1, 0, ceiling);
        } else if (t === Tile.SPIKE) {
          const dir = getSpikeDir4(tiles, col, row, cols, rows);
          this.drawStaticSpikes(ctx, x, y, dir);
        }
      }
    }
  }

  /**
   * Seamless neighbor-aware masonry brick: draws outer dark ink border ONLY on exposed
   * air-facing edges so SOLID walls, dormant Ceiling Slams, intact Ghost Floors, and
   * Delayed Spikes fuse with ZERO interior seam!
   */
  private drawBrick(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    col: number,
    row: number,
    alpha = 1,
    edges: BrickEdges = ALL_EXPOSED_EDGES,
  ): void {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bleedL = edges.leftExposed ? 0 : 0.5;
    const bleedR = edges.rightExposed ? 0 : 0.5;
    const bleedT = edges.topExposed ? 0 : 0.5;
    const bleedB = edges.bottomExposed ? 0 : 0.5;
    const fillX = bx - bleedL;
    const fillY = by - bleedT;
    const fillW = TILE_SIZE + bleedL + bleedR;
    const fillH = TILE_SIZE + bleedT + bleedB;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.palette.wallBase;
    ctx.fillRect(fillX, fillY, fillW, fillH);

    // Subtle continuous stone mortar texture (identical across all brick types)
    ctx.fillStyle = this.palette.wallMortar;
    ctx.fillRect(fillX, by + TILE_SIZE * 0.5 - 1, fillW, 2);
    const offset = Math.floor((row % 2 === 0 ? 0.35 : 0.65) * TILE_SIZE);
    ctx.fillRect(bx + offset, fillY, 2, TILE_SIZE * 0.5 + bleedT);
    ctx.fillRect(bx + ((offset + 22) % TILE_SIZE), by + TILE_SIZE * 0.5, 2, TILE_SIZE * 0.5 + bleedB);

    // Subtle mortar divider on top joins for cohesive masonry without seam outlines
    if (!edges.topExposed) {
      ctx.fillStyle = this.palette.wallMortar;
      ctx.fillRect(fillX, fillY, fillW, 1.5 + bleedT);
    }

    // Highlight bevel ONLY on exposed top edge
    if (edges.topExposed) {
      ctx.fillStyle = this.palette.wallTop;
      ctx.fillRect(fillX, by + 1, fillW, 5);
    }

    // Shadow lip ONLY on exposed bottom edge
    if (edges.bottomExposed) {
      ctx.fillStyle = this.palette.wallDark;
      ctx.fillRect(fillX, by + TILE_SIZE - 5, fillW, 4);
    }

    if ((col + row) % 3 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(bx + 7, by + 11, 6, 3);
    }

    // Crisp cartoon ink outline ONLY on exposed air-facing edges!
    ctx.strokeStyle = this.palette.wallEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (edges.topExposed) {
      ctx.moveTo(fillX, by + 1);
      ctx.lineTo(fillX + fillW, by + 1);
    }
    if (edges.bottomExposed) {
      ctx.moveTo(fillX, by + TILE_SIZE - 1);
      ctx.lineTo(fillX + fillW, by + TILE_SIZE - 1);
    }
    if (edges.leftExposed) {
      ctx.moveTo(bx + 1, fillY);
      ctx.lineTo(bx + 1, fillY + fillH);
    }
    if (edges.rightExposed) {
      ctx.moveTo(bx + TILE_SIZE - 1, fillY);
      ctx.lineTo(bx + TILE_SIZE - 1, fillY + fillH);
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawStartMarker(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.fillStyle = this.palette.accentSoft;
    ctx.fillRect(x + 8, y + TILE_SIZE - 8, TILE_SIZE - 16, 6);
    ctx.fillStyle = this.palette.accent;
    ctx.fillRect(x + 12, y + TILE_SIZE - 5, TILE_SIZE - 24, 3);
    ctx.restore();
  }

  private drawExitDoor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    scurrying: boolean,
    facing: 1 | -1,
    scurryTicks: number,
    ceilingMounted = false,
  ): void {
    ctx.save();
    if (ceilingMounted) {
      ctx.translate(x + TILE_SIZE * 0.5, y + TILE_SIZE * 0.5);
      ctx.scale(1, -1);
      ctx.translate(-(x + TILE_SIZE * 0.5), -(y + TILE_SIZE * 0.5));
    }

    const cx = x + TILE_SIZE * 0.5;
    const pulse = 0.85 + Math.sin(time * 0.006) * 0.15;

    ctx.fillStyle = `rgba(74, 222, 128, ${(this.palette.isDark ? 0.34 : 0.22) * pulse})`;
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 2, TILE_SIZE - 8, TILE_SIZE - 2, [14, 14, 2, 2]);
    ctx.fill();

    if (scurrying) {
      const stride = Math.sin(scurryTicks * 1.25) * 9;
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 6, y + TILE_SIZE - 4);
      ctx.lineTo(cx - 6 + stride, y + TILE_SIZE + 8);
      ctx.moveTo(cx + 6, y + TILE_SIZE - 4);
      ctx.lineTo(cx + 6 - stride, y + TILE_SIZE + 8);
      ctx.moveTo(x + 8, y + 26);
      ctx.lineTo(x + 1 - stride * 0.5, y + 22);
      ctx.moveTo(x + TILE_SIZE - 8, y + 26);
      ctx.lineTo(x + TILE_SIZE - 1 - stride * 0.5, y + 22);
      ctx.stroke();
    }

    ctx.fillStyle = this.palette.exitFrame;
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 5, TILE_SIZE - 16, TILE_SIZE - 5, [12, 12, 0, 0]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.palette.exitFill;
    ctx.beginPath();
    ctx.roundRect(x + 12, y + 9, TILE_SIZE - 24, TILE_SIZE - 10, [8, 8, 0, 0]);
    ctx.fill();

    ctx.fillStyle = this.palette.exitGlow;
    ctx.globalAlpha = 0.45 * pulse;
    ctx.fillRect(x + 15, y + 13, 6, TILE_SIZE - 18);
    ctx.globalAlpha = 1;

    ctx.fillStyle = this.palette.exitKnob;
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE - 16, y + 29, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (scurrying) {
      const eyeY = y + 18;
      const look = facing * 1.5;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx - 4.5, eyeY, 3.5, 0, Math.PI * 2);
      ctx.arc(cx + 4.5, eyeY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(cx - 4.5 + look, eyeY, 1.5, 0, Math.PI * 2);
      ctx.arc(cx + 4.5 + look, eyeY, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawStaticSpikes(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    dir: SpikeDir,
  ): void {
    ctx.save();
    let drawDir: 'up' | 'down' = dir === 'down' ? 'down' : 'up';
    if (dir === 'right' || dir === 'left') {
      const cx = x + TILE_SIZE * 0.5;
      const cy = y + TILE_SIZE * 0.5;
      ctx.translate(cx, cy);
      ctx.rotate(dir === 'right' ? Math.PI * 0.5 : -Math.PI * 0.5);
      ctx.translate(-cx, -cy);
      drawDir = 'up';
    }
    const count = 3;
    const w = TILE_SIZE / count;
    const h = 21;

    for (let i = 0; i < count; i++) {
      const sx = x + i * w;
      const tipX = sx + w * 0.5;
      const baseY = drawDir === 'up' ? y + TILE_SIZE : y;
      const tipY = drawDir === 'up' ? y + TILE_SIZE - h : y + h;

      ctx.fillStyle = this.palette.spikeMetal;
      ctx.beginPath();
      ctx.moveTo(sx + 1, baseY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(sx + w - 1, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = this.palette.spikeDark;
      ctx.beginPath();
      ctx.moveTo(tipX, baseY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(sx + w - 1, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = this.palette.spikeTip;
      ctx.beginPath();
      ctx.moveTo(tipX - 3.2, drawDir === 'up' ? tipY + 7 : tipY - 7);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX + 3.2, drawDir === 'up' ? tipY + 7 : tipY - 7);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx + 1, baseY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(sx + w - 1, baseY);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGhostFloor(
    ctx: CanvasRenderingContext2D,
    gf: GhostFloorState,
    time: number,
    seamlessGrid: ReadonlySet<number>,
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): void {
    if (gf.phase === 'gone') return;
    let x = gf.col * TILE_SIZE;
    let y = gf.row * TILE_SIZE;
    let alpha = 1;
    let edges = this.getEdges(seamlessGrid, gf.col, gf.row, cols, rows);

    if (gf.phase === 'shaking') {
      const shake = gf.ticks <= GHOST_SHAKE_DURATION_TICKS ? 3.8 : 1.8;
      x += Math.sin(time * 0.16 + gf.col * 3) * shake;
      y += Math.cos(time * 0.2 + gf.row * 5) * (shake * 0.5);
      alpha = gf.ticks > GHOST_SHAKE_DURATION_TICKS ? 0.55 : 0.94;
      edges = ALL_EXPOSED_EDGES;
    }

    this.drawBrick(ctx, x, y, gf.col, gf.row, alpha, edges);

    if (gf.phase === 'shaking') {
      ctx.save();
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 2);
      ctx.lineTo(x + 22, y + 18);
      ctx.lineTo(x + 16, y + 34);
      ctx.moveTo(x + 22, y + 18);
      ctx.lineTo(x + 36, y + 28);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDelayedSpike(
    ctx: CanvasRenderingContext2D,
    ds: DelayedSpikeState,
    seamlessGrid: ReadonlySet<number>,
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): void {
    const x = ds.col * TILE_SIZE;
    const y = ds.row * TILE_SIZE;
    this.drawBrick(
      ctx,
      x,
      y,
      ds.col,
      ds.row,
      1,
      this.getEdges(seamlessGrid, ds.col, ds.row, cols, rows),
    );

    if (ds.phase === 'glinting') {
      ctx.save();
      const prog = ds.ticks / 6;
      const gx = x + 8 + prog * (TILE_SIZE - 16);
      const gy = ds.dir === 'up' ? y + 2 : y + TILE_SIZE - 2;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 9);
      ctx.lineTo(gx + 3, gy - 3);
      ctx.lineTo(gx + 9, gy);
      ctx.lineTo(gx + 3, gy + 3);
      ctx.lineTo(gx, gy + 9);
      ctx.lineTo(gx - 3, gy + 3);
      ctx.lineTo(gx - 9, gy);
      ctx.lineTo(gx - 3, gy - 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (ds.phase === 'extended') {
      if (ds.dir === 'up') {
        this.drawStaticSpikes(ctx, x, y - TILE_SIZE, 'up');
      } else {
        this.drawStaticSpikes(ctx, x, y + TILE_SIZE, 'down');
      }
    }
  }

  private drawCeilingSlam(
    ctx: CanvasRenderingContext2D,
    cs: CeilingSlamState,
    smeared: boolean,
    seamlessGrid: ReadonlySet<number>,
    renderAlpha = 1,
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): void {
    let x = cs.x;
    const y = cs.prevY + (cs.y - cs.prevY) * renderAlpha;

    if (cs.phase === 'idle') {
      // 100% seamless brick with ZERO interior border seam while dormant!
      this.drawBrick(
        ctx,
        x,
        y,
        cs.col,
        cs.row,
        1,
        this.getEdges(seamlessGrid, cs.col, cs.row, cols, rows),
      );
      return;
    }

    if (cs.phase === 'telling') {
      x += cs.ticks % 2 === 0 ? -2.5 : 2.5;
    }

    // Once triggered, pops free as a distinct heavy Thwomp block with full ink border!
    this.drawBrick(ctx, x, y, cs.col, cs.row, 1, ALL_EXPOSED_EDGES);

    ctx.save();
    ctx.fillStyle = '#26211e';
    ctx.fillRect(x + 2, y + TILE_SIZE - 11, TILE_SIZE - 4, 9);

    // Crush splatter attached directly to the bottom edge of the Ceiling Slam block!
    if (smeared) {
      ctx.fillStyle = this.palette.bloodRed;
      ctx.fillRect(x + 3, y + TILE_SIZE - 7, TILE_SIZE - 6, 6);
      ctx.fillStyle = this.palette.bloodDark;
      ctx.fillRect(x + 9, y + TILE_SIZE - 5, 11, 5);
      ctx.fillRect(x + 27, y + TILE_SIZE - 4, 9, 4);
      // Tiny hanging crimson droplets moving with the block
      ctx.fillStyle = this.palette.bloodRed;
      ctx.fillRect(x + 12, y + TILE_SIZE - 1, 3, 4);
      ctx.fillRect(x + 32, y + TILE_SIZE - 1, 2.5, 3);
    }

    const cx = x + TILE_SIZE * 0.5;
    const cy = y + 21;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(cx - 11, cy - 3, 7, 5);
    ctx.fillRect(cx + 4, cy - 3, 7, 5);
    ctx.fillStyle = this.palette.ink;
    ctx.fillRect(cx - 8, cy - 1, 3, 3);
    ctx.fillRect(cx + 5, cy - 1, 3, 3);

    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 7);
    ctx.lineTo(cx - 2, cy - 3);
    ctx.moveTo(cx + 13, cy - 7);
    ctx.lineTo(cx + 2, cy - 3);
    ctx.stroke();
    ctx.restore();
  }

  private drawRunningDoor(
    ctx: CanvasRenderingContext2D,
    rd: RunningDoorState,
    time: number,
    renderAlpha = 1,
  ): void {
    const rx = rd.prevX + (rd.x - rd.prevX) * renderAlpha;
    const ry = rd.prevY + (rd.y - rd.prevY) * renderAlpha;
    this.drawExitDoor(
      ctx,
      rx,
      ry,
      time,
      rd.phase === 'scurrying',
      rd.facing,
      rd.ticks,
      rd.ceilingMounted,
    );
  }

  private drawGravityFlip(
    ctx: CanvasRenderingContext2D,
    gf: GravityFlipState,
    showDiegeticHint = false,
    time = 0,
  ): void {
    const x = gf.col * TILE_SIZE;
    const y = gf.row * TILE_SIZE;
    const cx = x + TILE_SIZE * 0.5;
    const cy = y + TILE_SIZE * 0.5;

    // Diegetic floating dust-particle shimmer (alpha 0.22) ONLY after 3+ deaths or X-Ray
    // on previously discovered or ceiling-exit mandatory gravity flips — zero UI arrows!
    if (showDiegeticHint) {
      const floatUp = gf.row >= 4;
      const dir = floatUp ? -1 : 1;
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < 4; i++) {
        const phase = ((time * 0.00055 + i * 0.27 + (gf.col * 0.13 + gf.row * 0.19)) % 1 + 1) % 1;
        const px = x + 10 + ((i * 11 + gf.col * 5) % (TILE_SIZE - 20)) + Math.sin(time * 0.002 + i * 2.1) * 2.5;
        const travel = (phase - 0.5) * (TILE_SIZE - 12) * dir;
        const py = cy + travel;
        const edgeFade = Math.sin(phase * Math.PI);
        ctx.globalAlpha = 0.22 * edgeFade;
        ctx.beginPath();
        ctx.arc(px, py, i % 2 === 0 ? 1.8 : 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (gf.pulseTicks <= 0) return;

    const prog = 1 - gf.pulseTicks / 24;
    const alpha = Math.max(0, 1 - prog);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + prog * 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 4);
    ctx.lineTo(cx, cy - 5);
    ctx.lineTo(cx + 8, cy + 4);
    ctx.stroke();
    ctx.restore();
  }

  private drawTrollSpring(ctx: CanvasRenderingContext2D, ts: TrollSpringState, time: number): void {
    const x = ts.col * TILE_SIZE;
    const y = ts.row * TILE_SIZE;
    const cx = x + TILE_SIZE * 0.5;
    const baseY = y + TILE_SIZE;

    ctx.save();
    if (!ts.triggered) {
      ctx.fillStyle = this.palette.flagGold;
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 8, baseY - 8, TILE_SIZE - 16, 8, [4, 4, 0, 0]);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 4, baseY - 8);
      ctx.lineTo(cx - 4, y + 10);
      ctx.stroke();

      const wave = Math.sin(time * 0.008) * 2.5;
      ctx.fillStyle = this.palette.flagTeal;
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 3, y + 11);
      ctx.lineTo(cx + 16, y + 16 + wave);
      ctx.lineTo(cx - 3, y + 25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + 4, y + 17 + wave * 0.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const springStretch = ts.bounceTicks > 0 ? 14 + Math.sin(ts.bounceTicks * 0.9) * 8 : 10;
      const topY = baseY - 8 - springStretch;

      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 10, baseY - 3);
      ctx.lineTo(cx + 10, baseY - 3 - springStretch * 0.33);
      ctx.lineTo(cx - 10, baseY - 3 - springStretch * 0.66);
      ctx.lineTo(cx + 10, topY + 4);
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 7, topY - 4, TILE_SIZE - 14, 9, 4);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x + 12, baseY - 4);
      ctx.lineTo(x + 4, y + 24);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCheckpoint(ctx: CanvasRenderingContext2D, cp: CheckpointState, time: number): void {
    const x = cp.col * TILE_SIZE;
    const y = cp.row * TILE_SIZE;
    const cx = x + TILE_SIZE * 0.5;
    const baseY = y + TILE_SIZE;

    ctx.save();
    // Base pedestal (100% identical to Troll Spring while idle so players genuinely test flags!)
    ctx.fillStyle = cp.activated ? '#10b981' : this.palette.flagGold;
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + 8, baseY - 8, TILE_SIZE - 16, 8, [4, 4, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // Flagpole
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 4, baseY - 8);
    ctx.lineTo(cx - 4, y + 10);
    ctx.stroke();

    // Banner (waves bright emerald/gold once activated!)
    const wave = Math.sin(time * (cp.activated ? 0.012 : 0.008)) * 2.5;
    ctx.fillStyle = cp.activated ? '#22c55e' : this.palette.flagTeal;
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 3, y + 11);
    ctx.lineTo(cx + 16, y + 16 + wave);
    ctx.lineTo(cx - 3, y + 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (cp.activated) {
      // Gold star dot + celebratory pulse ring
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx + 4, y + 17 + wave * 0.4, 2.8, 0, Math.PI * 2);
      ctx.fill();

      if (cp.pulseTicks > 0) {
        const prog = 1 - cp.pulseTicks / 28;
        ctx.globalAlpha = Math.max(0, 1 - prog);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, y + TILE_SIZE * 0.5, 12 + prog * 28, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + 4, y + 17 + wave * 0.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPopWall(ctx: CanvasRenderingContext2D, pw: PopWallState): void {
    if (!pw.popped) return;
    const x = pw.col * TILE_SIZE;
    const y = pw.row * TILE_SIZE;
    this.drawBrick(ctx, x, y, pw.col, pw.row, 1, ALL_EXPOSED_EDGES);

    ctx.save();
    // Subtle gold snap rim
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);

    // Smug Kaizo ¬_¬ eyes!
    const cx = x + TILE_SIZE * 0.5;
    const cy = y + TILE_SIZE * 0.46;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(cx - 12, cy - 3, 8, 5);
    ctx.fillRect(cx + 4, cy - 3, 8, 5);
    ctx.fillStyle = this.palette.ink;
    ctx.fillRect(cx - 9, cy - 1, 4, 3);
    ctx.fillRect(cx + 7, cy - 1, 4, 3);
    ctx.fillRect(cx - 6, cy + 9, 12, 2.2);
    ctx.restore();
  }

  private drawFakeExit(ctx: CanvasRenderingContext2D, fe: FakeExitState, time: number): void {
    const x = fe.col * TILE_SIZE;
    const y = fe.row * TILE_SIZE;
    if (fe.phase === 'disguised' || fe.phase === 'teasing') {
      this.drawExitDoor(ctx, x, y, time, false, 1, 0, fe.ceilingMounted);
      if (fe.phase === 'teasing') {
        ctx.save();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 5, y + 3, TILE_SIZE - 10, TILE_SIZE - 4);
        ctx.restore();
      }
      return;
    }

    // Betrayed! Angry crimson door with >:) eyes & teeth
    ctx.save();
    if (fe.ceilingMounted) {
      ctx.translate(x + TILE_SIZE * 0.5, y + TILE_SIZE * 0.5);
      ctx.scale(1, -1);
      ctx.translate(-(x + TILE_SIZE * 0.5), -(y + TILE_SIZE * 0.5));
    }
    const cx = x + TILE_SIZE * 0.5;
    ctx.fillStyle = '#7f1d1d';
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 5, TILE_SIZE - 16, TILE_SIZE - 5, [12, 12, 0, 0]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(x + 12, y + 9, TILE_SIZE - 24, TILE_SIZE - 10, [8, 8, 0, 0]);
    ctx.fill();

    // Angry glowing yellow eyes
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx - 9, y + 17, 6, 4);
    ctx.fillRect(cx + 3, y + 17, 6, 4);
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, y + 14);
    ctx.lineTo(cx - 2, y + 18);
    ctx.moveTo(cx + 10, y + 14);
    ctx.lineTo(cx + 2, y + 18);
    ctx.stroke();

    // Jagged grin
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 8, y + 30);
    ctx.lineTo(cx - 4, y + 36);
    ctx.lineTo(cx, y + 30);
    ctx.lineTo(cx + 4, y + 36);
    ctx.lineTo(cx + 8, y + 30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSideSpike(
    ctx: CanvasRenderingContext2D,
    ss: SideSpikeState,
    seamlessGrid: ReadonlySet<number>,
    cols = GRID_COLS,
    rows = GRID_ROWS,
  ): void {
    const x = ss.col * TILE_SIZE;
    const y = ss.row * TILE_SIZE;
    this.drawBrick(
      ctx,
      x,
      y,
      ss.col,
      ss.row,
      1,
      this.getEdges(seamlessGrid, ss.col, ss.row, cols, rows),
    );
    if (ss.phase === 'glinting') {
      ctx.save();
      const gx = ss.fireDir === 1 ? x + TILE_SIZE - 3 : x + 3;
      const gy = y + TILE_SIZE * 0.5;
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDart(
    ctx: CanvasRenderingContext2D,
    d: DartProjectile,
    renderAlpha = 1,
  ): void {
    if (!d.active) return;
    const rx = d.prevX + (d.x - d.prevX) * renderAlpha;
    const ry = d.prevY + (d.y - d.prevY) * renderAlpha;
    const midY = ry + 7;

    ctx.save();
    // Speed trail
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    const trailX = d.dir === 1 ? rx - 14 : rx + 24;
    ctx.fillRect(trailX, ry + 3, 16, 8);

    // Metallic dart spearhead
    ctx.fillStyle = this.palette.spikeMetal;
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (d.dir === 1) {
      ctx.moveTo(rx + 26, midY);
      ctx.lineTo(rx, ry);
      ctx.lineTo(rx + 5, midY);
      ctx.lineTo(rx, ry + 14);
    } else {
      ctx.moveTo(rx, midY);
      ctx.lineTo(rx + 26, ry);
      ctx.lineTo(rx + 21, midY);
      ctx.lineTo(rx + 26, ry + 14);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Red tip accent
    ctx.fillStyle = this.palette.spikeTip;
    ctx.beginPath();
    if (d.dir === 1) {
      ctx.moveTo(rx + 26, midY);
      ctx.lineTo(rx + 17, midY - 3.5);
      ctx.lineTo(rx + 17, midY + 3.5);
    } else {
      ctx.moveTo(rx, midY);
      ctx.lineTo(rx + 9, midY - 3.5);
      ctx.lineTo(rx + 9, midY + 3.5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawReverseZone(ctx: CanvasRenderingContext2D, rz: ReverseZoneState): void {
    if (rz.pulseTicks <= 0) return;
    const cx = rz.col * TILE_SIZE + TILE_SIZE * 0.5;
    const cy = rz.row * TILE_SIZE + TILE_SIZE * 0.5;
    const prog = 1 - rz.pulseTicks / 26;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - prog);
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + prog * 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0891b2';
    ctx.font = '800 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⇄', cx, cy);
    ctx.restore();
  }

  private drawMovingChunk(
    ctx: CanvasRenderingContext2D,
    ch: MovingChunkState,
    time: number,
    renderAlpha = 1,
  ): void {
    const rx = ch.prevX + (ch.x - ch.prevX) * renderAlpha;
    const ry = ch.prevY + (ch.y - ch.prevY) * renderAlpha;
    const tileSet = new Set<string>();
    for (const ct of ch.tiles) {
      if (
        ct.tile === Tile.SOLID ||
        ct.tile === Tile.DELAYED_SPIKE ||
        ct.tile === Tile.GHOST_FLOOR ||
        ct.tile === Tile.SIDE_SPIKE ||
        ct.tile === Tile.POP_WALL
      ) {
        tileSet.add(`${ct.dx},${ct.dy}`);
      }
    }

    for (const ct of ch.tiles) {
      const x = rx + ct.dx * TILE_SIZE;
      const y = ry + ct.dy * TILE_SIZE;
      if (ct.tile === Tile.SPIKE) {
        this.drawStaticSpikes(ctx, x, y, ct.spikeDir ?? 'up');
      } else if (ct.tile === Tile.EXIT) {
        this.drawExitDoor(ctx, x, y, time, false, 1, 0, false);
      } else if (tileSet.has(`${ct.dx},${ct.dy}`)) {
        const edges: BrickEdges = {
          topExposed: !tileSet.has(`${ct.dx},${ct.dy - 1}`),
          bottomExposed: !tileSet.has(`${ct.dx},${ct.dy + 1}`),
          leftExposed: !tileSet.has(`${ct.dx - 1},${ct.dy}`),
          rightExposed: !tileSet.has(`${ct.dx + 1},${ct.dy}`),
        };
        this.drawBrick(ctx, x, y, ct.dx, ct.dy, 1, edges);
      }
    }
  }

  private drawTetherAnchor(
    ctx: CanvasRenderingContext2D,
    ta: TetherAnchorState,
    time: number,
    renderAlpha = 1,
    playerCenterX?: number,
  ): void {
    // Surprise pop-up: 100% hidden until triggered when disguised!
    if (ta.disguised && !ta.attached && !ta.severed && ta.runawayState === 'anchored') {
      return;
    }

    const rx = ta.prevX + (ta.x - ta.prevX) * renderAlpha;
    const ry = ta.prevY + (ta.y - ta.prevY) * renderAlpha;
    const originX = ta.originCol * TILE_SIZE + TILE_SIZE * 0.5;
    const floorY = (ta.originRow + 1) * TILE_SIZE;
    const isRunning = ta.runawayState === 'running' && !ta.severed;
    const poppedOut = ta.runawayState !== 'anchored';
    const popScale = ta.popTicks > 0 ? 1 + Math.sin((ta.popTicks / 10) * Math.PI) * 0.35 : 1;
    const lookDir =
      playerCenterX !== undefined ? (playerCenterX >= rx ? 1 : -1) : ta.facing;

    ctx.save();

    // Recessed dark floor socket left behind once a runaway anchor pops out!
    if (poppedOut) {
      ctx.fillStyle = '#181412';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(originX - 14, floorY - 6, 28, 6, [3, 3, 0, 0]);
      ctx.fill();
      ctx.stroke();
    }

    const hopOffset = isRunning ? Math.abs(Math.sin(ta.runawayTicks * 0.65)) * 7 : 0;
    const droopOffset = ta.severed ? 3 : 0;
    const ay = ry - hopOffset + droopOffset;

    if (poppedOut) {
      // Cartoon yellow Bolt/Pin character with stick legs, spiral screw tip & expressive face
      const boltY = ay - 12;
      if (isRunning) {
        const stride = Math.sin(ta.runawayTicks * 1.25) * 9;
        ctx.strokeStyle = this.palette.isDark ? '#f8fafc' : this.palette.ink;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx - 4, boltY + 12);
        ctx.lineTo(rx - 5 + stride, boltY + 23);
        ctx.moveTo(rx + 4, boltY + 12);
        ctx.lineTo(rx + 5 - stride, boltY + 23);
        ctx.moveTo(rx - 8, boltY + 4);
        ctx.lineTo(rx - 14 - stride * 0.4, boltY + 1);
        ctx.stroke();
      } else if (ta.severed) {
        // Slumped defeated stick legs & drooping arms
        ctx.strokeStyle = this.palette.isDark ? '#cbd5e1' : this.palette.ink;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rx - 4, boltY + 12);
        ctx.lineTo(rx - 7, boltY + 20);
        ctx.moveTo(rx + 4, boltY + 12);
        ctx.lineTo(rx + 7, boltY + 20);
        ctx.moveTo(rx - 9, boltY + 3);
        ctx.lineTo(rx - 13, boltY + 10);
        ctx.moveTo(rx + 9, boltY + 3);
        ctx.lineTo(rx + 13, boltY + 10);
        ctx.stroke();
      }
      // Screw shaft bottom
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx - 4, boltY + 10);
      ctx.lineTo(rx + 4, boltY + 10);
      ctx.lineTo(rx, boltY + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Yellow bolt body + flat cap (slightly desaturated when sad/ditched)
      ctx.fillStyle = ta.severed ? '#eab308' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(rx - 9, boltY - 8, 18, 19, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(rx - 12, boltY - 12, 24, 5, 2);
      ctx.fill();
      ctx.stroke();

      if (ta.severed) {
        // Sad defeated face watching the player escape + falling teardrop + limp cut rope stub!
        const look = lookDir * 1.4;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(rx - 3.6, boltY - 0.5, 2.9, 0, Math.PI * 2);
        ctx.arc(rx + 3.6, boltY - 0.5, 2.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = this.palette.ink;
        ctx.beginPath();
        ctx.arc(rx - 3.6 + look, boltY, 1.3, 0, Math.PI * 2);
        ctx.arc(rx + 3.6 + look, boltY, 1.3, 0, Math.PI * 2);
        ctx.fill();
        // Glossy watery eye shine
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.arc(rx - 4.4, boltY - 1.4, 0.85, 0, Math.PI * 2);
        ctx.arc(rx + 2.8, boltY - 1.4, 0.85, 0, Math.PI * 2);
        ctx.fill();
        // Droopy sad eyebrows (angled up toward center)
        ctx.strokeStyle = this.palette.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(rx - 7, boltY - 2.8);
        ctx.lineTo(rx - 1.8, boltY - 5);
        ctx.moveTo(rx + 7, boltY - 2.8);
        ctx.lineTo(rx + 1.8, boltY - 5);
        ctx.stroke();
        // Sad frown
        ctx.beginPath();
        ctx.arc(rx, boltY + 7.5, 3.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        // Animated falling teardrop
        const tearY = boltY + 2 + ((time * 0.015) % 8);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(rx + 4.4, tearY, 1.5, 0, Math.PI * 2);
        ctx.fill();
        // Limp cut rope stub dangling on floor
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(rx + 8, boltY + 4);
        ctx.quadraticCurveTo(rx + 16, boltY + 8, rx + 14, boltY + 18);
        ctx.stroke();
        if (ta.severedTicks < 150) {
          this.drawSadAwBubble(ctx, rx, boltY - 18);
        }
      } else {
        // Smug angry eyes + evil grin
        const look = ta.facing * 1.4;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(rx - 3.6, boltY - 1, 2.7, 0, Math.PI * 2);
        ctx.arc(rx + 3.6, boltY - 1, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = this.palette.ink;
        ctx.beginPath();
        ctx.arc(rx - 3.6 + look, boltY - 1, 1.2, 0, Math.PI * 2);
        ctx.arc(rx + 3.6 + look, boltY - 1, 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(rx - 7, boltY - 4.5);
        ctx.lineTo(rx - 1.5, boltY - 2.8);
        ctx.moveTo(rx + 7, boltY - 4.5);
        ctx.lineTo(rx + 1.5, boltY - 2.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rx, boltY + 4.5, 3.6, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    ctx.translate(rx, ay);
    ctx.scale(popScale, popScale);
    ctx.translate(-rx, -ay);

    // Bolted yellow-and-steel Anchor Plate (pops up out of floor when triggered!)
    ctx.fillStyle = ta.severed ? '#eab308' : '#facc15';
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rx - 14, ay - 6, 28, 12, [6, 6, 2, 2]);
    ctx.fill();
    ctx.stroke();

    // Corner steel bolts
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(rx - 10, ay + 1, 1.8, 0, Math.PI * 2);
    ctx.arc(rx + 10, ay + 1, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Metallic eyelet ring on top
    ctx.strokeStyle = ta.attached ? '#f97316' : '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(rx, ay - 8, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rx, ay - 8, 6.2, 0, Math.PI * 2);
    ctx.stroke();

    if (ta.severed) {
      // Sad little face on the ditched anchor + limp dangling cut cord + falling teardrop!
      const look = lookDir * 1.1;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx - 3.6, ay - 1, 2.4, 0, Math.PI * 2);
      ctx.arc(rx + 3.6, ay - 1, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(rx - 3.6 + look, ay - 0.6, 1.05, 0, Math.PI * 2);
      ctx.arc(rx + 3.6 + look, ay - 0.6, 1.05, 0, Math.PI * 2);
      ctx.fill();
      // Sad droopy brows + tiny frown
      ctx.beginPath();
      ctx.moveTo(rx - 6.2, ay - 3);
      ctx.lineTo(rx - 1.8, ay - 4.8);
      ctx.moveTo(rx + 6.2, ay - 3);
      ctx.lineTo(rx + 1.8, ay - 4.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, ay + 4.4, 2.4, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      // Animated teardrop
      const tearY = ay + 1 + ((time * 0.015) % 6);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(rx + 4.6, tearY, 1.3, 0, Math.PI * 2);
      ctx.fill();
      // Limp cut rope stub drooping off eyelet
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(rx + 4, ay - 8);
      ctx.quadraticCurveTo(rx + 15, ay - 4, rx + 16, ay + 5);
      ctx.stroke();
      if (ta.severedTicks < 150) {
        this.drawSadAwBubble(ctx, rx, ay - 18);
      }
    }

    ctx.restore();
  }

  private drawPinballTrail(ctx: CanvasRenderingContext2D, p: PlayerState): void {
    const trail = p.pinballTrail;
    if (trail.length === 0) return;
    ctx.save();
    for (let i = 0; i < trail.length; i++) {
      const dot = trail[i];
      const frac = Math.max(0, Math.min(1, dot.life / 14));
      const r = 2.5 + frac * 4.5;
      ctx.globalAlpha = frac * 0.85;
      ctx.fillStyle = i % 2 === 0 ? '#e11d90' : '#facc15';
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (i > 0) {
        const prev = trail[i - 1];
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(225, 29, 144, 0.55)' : 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 2 * frac;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(dot.x, dot.y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawHyperBumper(
    ctx: CanvasRenderingContext2D,
    hb: HyperBumperState,
    time: number,
  ): void {
    // Hidden stealth bumpers only flash at a quick glance when hit, then vanish again!
    if (hb.disguised && hb.glanceTicks <= 0) return;

    const bx = hb.x;
    const by = hb.y;
    const pulseT = hb.pulseTicks > 0 ? hb.pulseTicks / 18 : 0;
    const scale = 1 + Math.sin(pulseT * Math.PI) * 0.28;
    const r = hb.radiusPx;
    const glanceAlpha = hb.disguised ? Math.min(1, hb.glanceTicks / 6) : 1;

    ctx.save();
    ctx.globalAlpha = glanceAlpha;

    // 2 expanding neon concentric shockwave rings + comic starburst spikes on hit!
    if (hb.pulseTicks > 0) {
      const expand = 1 - pulseT; // 0 -> 1
      for (let ring = 0; ring < 2; ring++) {
        const ringProg = Math.min(1, expand * (1 + ring * 0.45));
        const ringR = r + ringProg * (26 + ring * 14);
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - ringProg) * 0.85);
        ctx.strokeStyle = ring === 0 ? '#e11d90' : '#facc15';
        ctx.lineWidth = 3.2 - ring * 0.8;
        ctx.beginPath();
        ctx.arc(bx, by, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Comic starburst spikes
      ctx.save();
      ctx.globalAlpha = pulseT * 0.9;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      const spikeCount = 8;
      for (let i = 0; i < spikeCount; i++) {
        const ang = (i / spikeCount) * Math.PI * 2 + expand * 0.4;
        const inner = r * 1.15;
        const outer = r * 1.45 + expand * 14;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(ang) * inner, by + Math.sin(ang) * inner);
        ctx.lineTo(bx + Math.cos(ang) * outer, by + Math.sin(ang) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.translate(bx, by);
    ctx.scale(scale, scale);

    // Subtle arcade neon outer halo
    const glow = 0.25 + Math.sin(time * 0.008) * 0.08;
    ctx.fillStyle = `rgba(225, 29, 144, ${glow.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();

    // Outer neon-magenta bumper rim
    ctx.fillStyle = '#e11d90';
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright gold arcade ring
    ctx.fillStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Metallic inner cap
    ctx.fillStyle = hb.smugFace || hb.disguised ? '#fef08a' : '#be185d';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gloss highlight arc
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, Math.PI * 1.15, Math.PI * 1.65);
    ctx.stroke();

    if (hb.smugFace || hb.disguised) {
      // Cheeky smug arcade bumper face!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(-4.2, -2, 3.1, 0, Math.PI * 2);
      ctx.arc(4.2, -2, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-3.6, -2, 1.3, 0, Math.PI * 2);
      ctx.arc(4.8, -2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      // Smug angled brows + grin
      ctx.beginPath();
      ctx.moveTo(-7.2, -5.5);
      ctx.lineTo(-1.8, -4);
      ctx.moveTo(7.2, -5.5);
      ctx.lineTo(1.8, -4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 3.2, 4.2, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      // Classic 5-point bright yellow arcade star
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const spikes = 5;
      const outerR = r * 0.44;
      const innerR = r * 0.2;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / spikes - Math.PI * 0.5;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawCrackedFloor(ctx: CanvasRenderingContext2D, cf: CrackedFloorState): void {
    if (cf.broken || cf.disguised) return;
    const x = cf.col * TILE_SIZE;
    const y = cf.row * TILE_SIZE;
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 14, 10, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 3);
    ctx.lineTo(x + 21, y + 18);
    ctx.lineTo(x + 16, y + 32);
    ctx.lineTo(x + 27, y + 44);
    ctx.moveTo(x + 21, y + 18);
    ctx.lineTo(x + 35, y + 25);
    ctx.stroke();
    ctx.restore();
  }

  private drawWindFan(ctx: CanvasRenderingContext2D, wf: WindFanState, time: number): void {
    const cx = wf.col * TILE_SIZE + TILE_SIZE * 0.5;
    const cy = wf.row * TILE_SIZE + TILE_SIZE * 0.5;
    const corrX =
      wf.dir === -1 ? (wf.col - wf.rangeCols) * TILE_SIZE : (wf.col + 1) * TILE_SIZE;
    const corrW = wf.rangeCols * TILE_SIZE;
    const corrY = wf.row * TILE_SIZE;
    const corrH = wf.heightRows * TILE_SIZE;

    ctx.save();
    // Flowing cyan-white wind swirl ribbons while active
    if (wf.active) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(corrX, corrY, corrW, corrH);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const speed = 0.24 + i * 0.05;
        const offset = (time * speed + i * 95) % corrW;
        const startX = wf.dir === -1 ? corrX + corrW - offset : corrX + offset;
        const endX = startX + wf.dir * 34;
        const ry = corrY + ((i + 0.5) / 4) * corrH + Math.sin(time * 0.015 + i) * 3;
        ctx.beginPath();
        ctx.moveTo(startX, ry);
        ctx.quadraticCurveTo((startX + endX) * 0.5, ry - 4, endX, ry);
        ctx.stroke();
      }
    }

    // Metallic wall-mounted fan housing + spinning blades
    ctx.fillStyle = wf.active ? '#334155' : '#475569';
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 16, cy - 18, 32, 36, 6);
    ctx.fill();
    ctx.stroke();

    const angle = wf.active ? time * 0.028 * wf.dir : 0.4;
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = wf.active ? '#38bdf8' : '#94a3b8';
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.beginPath();
      ctx.ellipse(7, 0, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSizeRay(
    ctx: CanvasRenderingContext2D,
    sr: SizeRayState,
    time: number,
    endsInAir = false,
  ): void {
    if (sr.stealth && !sr.triggered) return;
    const cx = sr.col * TILE_SIZE + TILE_SIZE * 0.5;
    const topY = sr.topRow * TILE_SIZE;
    const bottomY = (sr.bottomRow + 1) * TILE_SIZE;
    const height = bottomY - topY;
    const sikeRevealed = sr.mode === 'lying_shrink' && sr.triggered;
    const looksGrow = sr.mode === 'grow';
    const looksNormal = sr.mode === 'normal';

    const rgb = sikeRevealed
      ? '168, 85, 247'
      : looksGrow
        ? '249, 115, 22'
        : looksNormal
          ? '34, 197, 94'
          : '6, 182, 212';
    const coreColor = `rgb(${rgb})`;
    const coreAlpha = 0.72 + Math.sin(time * 0.02) * 0.14;
    const glowAlpha = sikeRevealed ? 0.34 : 0.28;

    ctx.save();
    // Outer translucent laser beam (dissolves smoothly into background when ending in mid-air!)
    if (endsInAir) {
      const outerGrad = ctx.createLinearGradient(0, topY + 12, 0, bottomY);
      outerGrad.addColorStop(0, `rgba(${rgb}, ${glowAlpha})`);
      outerGrad.addColorStop(0.62, `rgba(${rgb}, ${glowAlpha})`);
      outerGrad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = outerGrad;
      ctx.fillRect(cx - 11, topY + 12, 22, height - 12);

      const coreGrad = ctx.createLinearGradient(0, topY + 12, 0, bottomY);
      coreGrad.addColorStop(0, `rgba(${rgb}, ${coreAlpha.toFixed(2)})`);
      coreGrad.addColorStop(0.58, `rgba(${rgb}, ${coreAlpha.toFixed(2)})`);
      coreGrad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = coreGrad;
      ctx.fillRect(cx - 4, topY + 12, 8, height - 12);

      // Soft dissipating energy motes near the faded air tip
      ctx.fillStyle = coreColor;
      for (let m = 0; m < 3; m++) {
        const phase = ((time * 0.002 + m * 0.33) % 1);
        const mx = cx + Math.sin(time * 0.008 + m * 2.1) * 7;
        const my = bottomY - 26 + phase * 22;
        ctx.globalAlpha = (1 - phase) * 0.55;
        ctx.beginPath();
        ctx.arc(mx, my, 2.2 - phase * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = `rgba(${rgb}, ${glowAlpha})`;
      ctx.fillRect(cx - 11, topY + 12, 22, height - 12);
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = coreAlpha;
      ctx.fillRect(cx - 4, topY + 12, 8, height - 12);
      ctx.globalAlpha = 1;

      // Crisp floor contact glow where the beam meets solid brick
      ctx.fillStyle = `rgba(${rgb}, 0.42)`;
      ctx.beginPath();
      ctx.ellipse(cx, bottomY - 1, 14, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated directional chevrons inside beam (fade smoothly into background near mid-air tip!)
    const up = looksGrow || sikeRevealed;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    const chevStep = 28;
    const scroll = ((time * 0.04) % chevStep) * (up ? -1 : 1);
    for (let y = topY + 24; y < bottomY - 12; y += chevStep) {
      const cy = y + scroll;
      if (cy < topY + 16 || cy > bottomY - 8) continue;
      if (endsInAir) {
        const distFromEnd = bottomY - cy;
        ctx.globalAlpha = Math.max(0, Math.min(1, distFromEnd / 58));
      }
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + (up ? 3 : -3));
      ctx.lineTo(cx, cy + (up ? -3 : 3));
      ctx.lineTo(cx + 5, cy + (up ? 3 : -3));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Sleek metallic ceiling emitter (flips into smug evil face on revealed lying_shrink!)
    const emitterH = sikeRevealed ? 22 : 14;
    ctx.fillStyle = sikeRevealed ? '#475569' : '#334155';
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 18, topY, 36, emitterH, [2, 2, 6, 6]);
    ctx.fill();
    ctx.stroke();

    if (sikeRevealed) {
      // Smug evil eyes + slanted eyebrows + evil grin right on the emitter box!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx - 6, topY + 9, 3.2, 0, Math.PI * 2);
      ctx.arc(cx + 6, topY + 9, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(cx - 6, topY + 9.5, 1.3, 0, Math.PI * 2);
      ctx.arc(cx + 6, topY + 9.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 10, topY + 4.5);
      ctx.lineTo(cx - 2.5, topY + 7);
      ctx.moveTo(cx + 10, topY + 4.5);
      ctx.lineTo(cx + 2.5, topY + 7);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, topY + 14.5, 5, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.fill();
      ctx.stroke();

      // Crackling crimson-purple lightning bolts below emitter
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2.2;
      for (const side of [-1, 1]) {
        const j = Math.sin(time * 0.04 + side) * 4;
        ctx.beginPath();
        ctx.moveTo(cx + side * 6, topY + emitterH);
        ctx.lineTo(cx + side * 14 + j, topY + emitterH + 10);
        ctx.lineTo(cx + side * 8, topY + emitterH + 18);
        ctx.stroke();
      }
    }

    // Label pill (positioned cleanly mid-beam / beside emitter; crossed-out with red X on sike!)
    const pillLabel = sikeRevealed
      ? 'SHRINK ↓'
      : looksGrow
        ? 'GROW ↑'
        : looksNormal
          ? 'NORMAL'
          : 'SHRINK ↓';
    ctx.font = '800 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pillW = 54;
    const pillX = sikeRevealed ? cx + 38 : cx;
    const pillY = sikeRevealed ? topY + 16 : topY + Math.min(height * 0.45, 58);
    ctx.fillStyle = sikeRevealed ? '#0e7490' : '#0f172a';
    ctx.strokeStyle = sikeRevealed ? '#38bdf8' : coreColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(pillX - pillW * 0.5, pillY - 8, pillW, 16, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(pillLabel, pillX, pillY + 0.5);

    if (sikeRevealed) {
      // Bold red X crossing out fake "SHRINK ↓" label!
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pillX - 10, pillY - 8);
      ctx.lineTo(pillX + 10, pillY + 8);
      ctx.moveTo(pillX + 10, pillY - 8);
      ctx.lineTo(pillX - 10, pillY + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawJumpToken(ctx: CanvasRenderingContext2D, jt: JumpTokenState, time: number): void {
    const revealingAudit = jt.used && jt.isTaxAudit && jt.revealTicks > 0;
    if (jt.used && !revealingAudit) return;

    const cx = jt.col * TILE_SIZE + TILE_SIZE * 0.5;
    const bob = revealingAudit ? 0 : Math.sin(time * 0.007 + jt.col) * 3.5;
    const cy = jt.row * TILE_SIZE + TILE_SIZE * 0.5 + bob;

    ctx.save();
    if (revealingAudit) {
      // Flipped smug crimson Tax Collector coin with spiky starburst + red X through "+1 JUMP"! (Frame 3)
      ctx.globalAlpha = Math.min(1, jt.revealTicks / 12);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fill();

      // Comic spiky starburst
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const rad = i % 2 === 0 ? 22 : 13;
        const a = (i * Math.PI) / 8 + time * 0.004;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crimson coin body
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Smug evil eyes + grin
      ctx.fillStyle = '#fef2f2';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 2, 2.4, 0, Math.PI * 2);
      ctx.arc(cx + 4, cy - 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 2, 1.1, 0, Math.PI * 2);
      ctx.arc(cx + 4, cy - 2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 5.5);
      ctx.lineTo(cx - 1.5, cy - 3.6);
      ctx.moveTo(cx + 7, cy - 5.5);
      ctx.lineTo(cx + 1.5, cy - 3.6);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy + 3, 4.5, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.fill();
      ctx.stroke();

      // Slashed-out "+1 JUMP" label beside coin
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#facc15';
      ctx.fillText(`+${jt.amount} JUMP`, cx, cy - 23);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy - 19);
      ctx.lineTo(cx + 22, cy - 27);
      ctx.stroke();
    } else {
      // Shiny bobbing gold-green coin + glowing "+1 JUMP" pill above (identical for honest & mimic!)
      ctx.fillStyle = 'rgba(132, 204, 22, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#bef264';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 6.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Floating "+1 JUMP" pill above coin
      const pillY = cy - 24;
      ctx.fillStyle = '#65a30d';
      ctx.strokeStyle = '#ecfccb';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cx - 26, pillY - 8, 52, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`+${jt.amount} JUMP`, cx, pillY + 0.5);
    }
    ctx.restore();
  }

  private drawIceTile(
    ctx: CanvasRenderingContext2D,
    it: IceTileState,
    time: number,
  ): void {
    // Disguised Black Ice is 100% invisible until stepped on (shows underlying normal brick)!
    if (it.disguised && !it.revealed) return;
    const x = it.col * TILE_SIZE;
    const y = it.row * TILE_SIZE;
    const revealPop = it.freezeAnimTicks > 0 ? it.freezeAnimTicks / 16 : 0;

    ctx.save();
    // Glossy cyan-white crystal ice cap over top half of brick
    const capH = 22;
    const grad = ctx.createLinearGradient(x, y, x, y + capH);
    grad.addColorStop(0, '#ecfeff');
    grad.addColorStop(0.45, '#a5f3fc');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, TILE_SIZE, capH);

    // Subtle frosted translucent glaze down the rest of the tile
    ctx.fillStyle = `rgba(165, 243, 252, ${0.28 + revealPop * 0.35})`;
    ctx.fillRect(x, y + capH, TILE_SIZE, TILE_SIZE - capH);

    // Diagonal crystal specular sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 1);
    ctx.lineTo(x + 20, y + 1);
    ctx.lineTo(x + 12, y + capH - 2);
    ctx.lineTo(x + 3, y + capH - 2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 28, y + 1);
    ctx.lineTo(x + 34, y + 1);
    ctx.lineTo(x + 27, y + capH - 2);
    ctx.lineTo(x + 22, y + capH - 2);
    ctx.closePath();
    ctx.fill();

    // Jagged little icicles hanging beneath the ice cap!
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + capH);
    ctx.lineTo(x + 9, y + capH + 9);
    ctx.lineTo(x + 14, y + capH);
    ctx.lineTo(x + 25, y + capH);
    ctx.lineTo(x + 29, y + capH + 6);
    ctx.lineTo(x + 33, y + capH);
    ctx.lineTo(x + 39, y + capH);
    ctx.lineTo(x + 43, y + capH + 10);
    ctx.lineTo(x + 46, y + capH);
    ctx.fill();
    ctx.stroke();

    // Crisp top ice rim + bright reveal flash
    ctx.strokeStyle = revealPop > 0 ? '#ffffff' : '#0369a1';
    ctx.lineWidth = revealPop > 0 ? 2.6 : 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 1);
    ctx.lineTo(x + TILE_SIZE, y + 1);
    ctx.stroke();

    // Animated diamond sparkle glint
    const glintPhase = (time * 0.004 + it.col * 0.7 + it.row * 0.5) % 2.4;
    if (glintPhase < 0.7) {
      const gx = x + 12 + ((it.col * 17) % 24);
      const gy = y + 7;
      const r = Math.sin((glintPhase / 0.7) * Math.PI) * 3.8;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(gx, gy - r);
      ctx.lineTo(gx + r * 0.45, gy);
      ctx.lineTo(gx, gy + r);
      ctx.lineTo(gx - r * 0.45, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCurlingBlock(
    ctx: CanvasRenderingContext2D,
    b: CurlingBlockState,
    time: number,
    renderAlpha = 1,
  ): void {
    if (!b.active) return;
    const rx = b.prevX + (b.x - b.prevX) * renderAlpha;
    const ry = b.prevY + (b.y - b.prevY) * renderAlpha;
    const cx = rx + b.w * 0.5;
    const cy = ry + b.h * 0.5;

    ctx.save();

    // Horizontal frost speed-streaks trailing behind the sliding block
    const trailDir = -b.dir;
    const streakBaseX = b.dir < 0 ? rx + b.w : rx;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const sy = ry + 9 + i * 10;
      const len = 14 + ((i * 9 + Math.floor(time * 0.05)) % 18);
      ctx.beginPath();
      ctx.moveTo(streakBaseX + trailDir * 2, sy);
      ctx.lineTo(streakBaseX + trailDir * (2 + len), sy);
      ctx.stroke();
    }

    // Frost spray puffs at bottom corners
    ctx.fillStyle = 'rgba(236, 254, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(rx + b.w * 0.5 + trailDir * 18, ry + b.h - 3, 4.5, 0, Math.PI * 2);
    ctx.arc(rx + b.w * 0.5 + trailDir * 26, ry + b.h - 5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Chunky crystal ice cube body
    const grad = ctx.createLinearGradient(rx, ry, rx + b.w, ry + b.h);
    grad.addColorStop(0, '#ecfeff');
    grad.addColorStop(0.45, '#67e8f9');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(rx + 2, ry + 2, b.w - 4, b.h - 4, 8);
    ctx.fill();
    ctx.stroke();

    // Inner specular highlight facet
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.roundRect(rx + 6, ry + 5, b.w - 16, 8, 4);
    ctx.fill();

    // Smug evil-grinned curling block face!
    if (b.smugFace) {
      const look = b.dir * 2.5;
      // Angry tilted eyebrows
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 12 + look, cy - 8);
      ctx.lineTo(cx - 3 + look, cy - 4);
      ctx.moveTo(cx + 12 + look, cy - 8);
      ctx.lineTo(cx + 3 + look, cy - 4);
      ctx.stroke();

      // Glinting eyes
      ctx.fillStyle = '#0c4a6e';
      ctx.beginPath();
      ctx.arc(cx - 6.5 + look, cy - 1.5, 2.6, 0, Math.PI * 2);
      ctx.arc(cx + 6.5 + look, cy - 1.5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 7.3 + look, cy - 2.3, 0.9, 0, Math.PI * 2);
      ctx.arc(cx + 5.7 + look, cy - 2.3, 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Wide cheeky smug grin with white teeth
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 10 + look, cy + 7);
      ctx.quadraticCurveTo(cx + look, cy + 16, cx + 10 + look, cy + 6);
      ctx.quadraticCurveTo(cx + look, cy + 9, cx - 10 + look, cy + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawFrostWaves(ctx: CanvasRenderingContext2D): void {
    for (const fw of this.frostWaves) {
      const alpha = Math.max(0, 1 - fw.life / fw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6 * alpha + 2;
      ctx.beginPath();
      ctx.arc(fw.x, fw.y, fw.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 2.5 * alpha + 1;
      ctx.beginPath();
      ctx.arc(fw.x, fw.y, Math.max(4, fw.radius - 6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHudBlock(
    ctx: CanvasRenderingContext2D,
    hb: HudBlockState,
    liveStats: { deaths: number; timerTicks: number; levelName: string } | undefined,
    time: number,
    renderAlpha = 1,
  ): void {
    const cx = hb.x + hb.w * 0.5;
    const deaths = liveStats?.deaths ?? 0;
    const secs = ((liveStats?.timerTicks ?? 0) / 60).toFixed(2);
    const levelName = liveStats?.levelName ?? 'LEVEL 06';

    const drawPillBody = (
      x: number,
      y: number,
      w: number,
      h: number,
      scaleX: number,
      scaleY: number,
      tiltRad: number,
      showEyes: boolean,
    ) => {
      const midX = x + w * 0.5;
      const anchorY = y + h;
      ctx.save();
      ctx.translate(midX, anchorY);
      ctx.rotate(tiltRad);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-midX, -anchorY);

      const radius = hb.slot === 'pause' ? 10 : 22;

      // Exact twin of RIGGED's dark UI pill (#241d19 + #120e0c border + top highlight)
      ctx.fillStyle = '#241d19';
      ctx.strokeStyle = '#120e0c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
      ctx.stroke();

      // Subtle glossy top highlight bevel
      ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.beginPath();
      ctx.roundRect(x + 5, y + 3, w - 10, 6, 4);
      ctx.fill();

      if (hb.slot === 'pause') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(midX - 7, y + h * 0.46, 5, 14);
        ctx.fillRect(midX + 2, y + h * 0.46, 5, 14);
        if (showEyes) {
          const eyeY = y + 13;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#120e0c';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(midX - 6, eyeY, 3.4, 0, Math.PI * 2);
          ctx.arc(midX + 6, eyeY, 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#120e0c';
          ctx.beginPath();
          ctx.arc(midX - 6, eyeY + 0.8, 1.5, 0, Math.PI * 2);
          ctx.arc(midX + 6, eyeY + 0.8, 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(midX - 10, eyeY - 4);
          ctx.lineTo(midX - 3, eyeY - 2.5);
          ctx.moveTo(midX + 10, eyeY - 4);
          ctx.lineTo(midX + 3, eyeY - 2.5);
          ctx.stroke();
        }
      } else {
        const label =
          hb.slot === 'deaths'
            ? `DEATHS ${deaths}`
            : hb.slot === 'timer'
              ? `${secs}s`
              : levelName;
        // Auto-fit font cleanly so words are NEVER chopped awkwardly mid-word!
        let fontSize = 13.5;
        ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
        while (fontSize > 9 && ctx.measureText(label).width > w - 18) {
          fontSize -= 1;
          ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle =
          hb.slot === 'deaths' ? '#f8fafc' : hb.slot === 'timer' ? '#facc15' : '#fef3c7';
        ctx.fillText(label, midX, y + h * 0.52);

        if (showEyes) {
          const eyeY = y - 2;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#120e0c';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(midX - 8, eyeY, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (hb.killedPlayer) {
            ctx.strokeStyle = '#120e0c';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(midX + 4, eyeY);
            ctx.lineTo(midX + 12, eyeY - 2);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(midX + 8, eyeY, 4.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#120e0c';
            ctx.beginPath();
            ctx.arc(midX + 8, eyeY + 1, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#120e0c';
          ctx.beginPath();
          ctx.arc(midX - 8, eyeY + 1, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Bright red comic starburst "+1" badge on corner if DEATHS pill crushed the player!
      if (hb.killedPlayer && hb.slot === 'deaths') {
        const bx = x + w - 4;
        const by = y + 2;
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#120e0c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const ang = (i * Math.PI) / 6;
          const rad = i % 2 === 0 ? 15 : 10;
          const px = bx + Math.cos(ang) * rad;
          const py = by + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+1', bx, by + 0.5);
      }

      ctx.restore();
    };

    // Warning phase: the real DOM top-bar pill is visibly flying in from the HUD bar right to (cx, 22);
    // draw only the subtle ceiling crack sparks here so there is NEVER a duplicate pill!
    if (hb.phase === 'warning') {
      ctx.save();
      const shake = Math.sin(time * 0.08) * 2;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - hb.w * 0.28 + shake, TILE_SIZE - 2);
      ctx.lineTo(cx - hb.w * 0.1 + shake, TILE_SIZE - 12);
      ctx.lineTo(cx + hb.w * 0.12 + shake, TILE_SIZE - 5);
      ctx.lineTo(cx + hb.w * 0.26 + shake, TILE_SIZE - 14);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const ry = hb.prevY + (hb.y - hb.prevY) * renderAlpha;

    // Grow smoothly bigger while falling (0.64x at ceiling -> 1.0x full solid block on impact!)
    let scaleX = 1;
    let scaleY = 1;
    let tiltRad = 0;
    if (hb.phase === 'falling') {
      const fallFrac = Math.max(0, Math.min(1, (ry + hb.h) / (TILE_SIZE * 5.2)));
      // Smooth ease-out growth + slight cartoon stretch & dramatic wobble while plummeting
      const grow = 0.64 + (1 - (1 - fallFrac) * (1 - fallFrac)) * 0.36;
      scaleX = grow * (1 - 0.05 * (1 - fallFrac));
      scaleY = grow * (1 + 0.07 * (1 - fallFrac));
      tiltRad = Math.sin(time * 0.03) * 0.07 * (1 - fallFrac * 0.6);

      // Vertical falling speed lines behind the plummeting HUD pill
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 25, 22, 0.25)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const lx = hb.x + 12 + (i * (hb.w - 24)) / 3;
        ctx.beginPath();
        ctx.moveTo(lx, ry - 4);
        ctx.lineTo(lx, ry - 26 - (i % 2) * 12);
        ctx.stroke();
      }
      ctx.restore();
    } else if (hb.squashTicks > 0) {
      const squash = Math.sin((hb.squashTicks / 10) * Math.PI) * 0.15;
      scaleX = 1 + squash;
      scaleY = 1 - squash;
    }

    drawPillBody(hb.x, ry, hb.w, hb.h, scaleX, scaleY, tiltRad, true);
  }

  private drawDecoySpike(
    ctx: CanvasRenderingContext2D,
    ds: DecoySpikeState,
    time: number,
  ): void {
    const x = ds.col * TILE_SIZE;
    const y = ds.row * TILE_SIZE;

    // 100% pixel-for-pixel identical to static SPIKE while disguised!
    if (ds.phase === 'disguised') {
      this.drawStaticSpikes(ctx, x, y, ds.dir);
      return;
    }

    // Rearmed Devil-Pack spike: pops back tall with gleaming red tip!
    if (ds.phase === 'rearmed') {
      this.drawStaticSpikes(ctx, x, y, ds.dir);
      ctx.save();
      const cx = x + TILE_SIZE * 0.5;
      const cy = y + TILE_SIZE * 0.5;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      if (ds.dir === 'up') ctx.arc(cx, y + TILE_SIZE - 20, 3.2, 0, Math.PI * 2);
      else if (ds.dir === 'down') ctx.arc(cx, y + 20, 3.2, 0, Math.PI * 2);
      else if (ds.dir === 'left') ctx.arc(x + TILE_SIZE - 20, cy, 3.2, 0, Math.PI * 2);
      else ctx.arc(x + 20, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Squishing / Flat rubbery silver stubs with mint-green shimmer!
    const t = ds.phase === 'flat' ? 1 : ds.squishProgress;
    // Slight elastic rubber squash-bounce as it flattens from 100% -> 16%
    const bounce = t < 1 ? Math.sin(t * Math.PI) * 0.1 : 0;
    const heightScale = Math.max(0.16, 1 - t * 0.84 + bounce);
    const widthStretch = 1 + (1 - heightScale) * 0.18;

    ctx.save();
    const cx = x + TILE_SIZE * 0.5;
    const cy = y + TILE_SIZE * 0.5;

    // Rotate into canonical 'up' frame (base along y + TILE_SIZE)
    if (ds.dir === 'down') {
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI);
      ctx.translate(-cx, -cy);
    } else if (ds.dir === 'right') {
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI * 0.5);
      ctx.translate(-cx, -cy);
    } else if (ds.dir === 'left') {
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI * 0.5);
      ctx.translate(-cx, -cy);
    }

    const count = 3;
    const w = TILE_SIZE / count;
    const baseY = y + TILE_SIZE;
    const stubH = 21 * heightScale;

    for (let i = 0; i < count; i++) {
      const midX = x + (i + 0.5) * w;
      const halfW = (w * 0.46) * widthStretch;

      ctx.fillStyle = ds.rearmGlintTicks > 0 && ds.rearmGlintTicks % 2 === 0 ? '#fca5a5' : '#cbd5e1';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(midX - halfW, baseY);
      ctx.quadraticCurveTo(midX, baseY - stubH * 1.45, midX + halfW, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Soft mint-green safe shimmer along the squished silver stub
      if (ds.rearmGlintTicks === 0) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.52)';
        ctx.beginPath();
        ctx.ellipse(midX, baseY - stubH * 0.55, halfW * 0.52, Math.max(1.2, stubH * 0.28), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Little cartoon "squeak!" wiggle arcs while actively squishing
    if (ds.phase === 'squishing') {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx - 16, baseY - 12, 5, Math.PI * 0.9, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 16, baseY - 12, 5, Math.PI * 1.55, Math.PI * 2.1);
      ctx.stroke();
    }

    ctx.restore();

    // Subtle "SAFE ✓" micro-pill on the first flattened decoy in the room
    if (ds.showSafePill && ds.phase === 'flat' && ds.rearmGlintTicks === 0) {
      const bob = Math.sin(time * 0.008) * 1.5;
      const pillY = ds.dir === 'up' ? y + 10 + bob : y + TILE_SIZE * 0.5 + bob;
      ctx.save();
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#1e1916';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - 21, pillY - 8, 42, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SAFE ✓', cx, pillY + 0.5);
      ctx.restore();
    }
  }

  private drawSmugRealSpike(
    ctx: CanvasRenderingContext2D,
    col: number,
    row: number,
    tiles: readonly TileType[],
    cols: number,
    rows: number,
  ): void {
    const dir = getSpikeDir4(tiles, col, row, cols, rows);
    const x = col * TILE_SIZE;
    const y = row * TILE_SIZE;
    const cx = x + TILE_SIZE * 0.5;
    const cy = dir === 'up' ? y + TILE_SIZE - 10 : dir === 'down' ? y + 10 : y + TILE_SIZE * 0.5;

    ctx.save();
    // Cheeky smug cartoon eyes + grin on the REAL spike that caught the player!
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 2, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy - 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e1916';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 2, 1.4, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy - 2, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Smug tilted eyebrows + cheeky grin
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 6);
    ctx.lineTo(cx - 2, cy - 4.5);
    ctx.moveTo(cx + 8, cy - 6);
    ctx.lineTo(cx + 2, cy - 4.5);
    ctx.moveTo(cx - 4.5, cy + 3.5);
    ctx.quadraticCurveTo(cx, cy + 7.5, cx + 4.5, cy + 3.5);
    ctx.stroke();
    ctx.restore();
  }

  private drawWatcherDoll(
    ctx: CanvasRenderingContext2D,
    doll: WatcherDollState,
    player: PlayerState,
    camX: number,
    time: number,
    renderAlpha = 1,
  ): void {
    const cx = Math.round(camX) + WORLD_WIDTH * 0.5;
    const cy = 96;
    const isWarning = doll.phase === 'opening';
    const isOpen = doll.phase === 'open';
    const isReopen = doll.phase === 'reopen';
    const isFakeBlink = doll.phase === 'fake_blink';

    ctx.save();

    // Soft warm amber warning halo behind the doll during 'opening'
    if (isWarning) {
      const pulse = 0.45 + Math.sin(time * 0.025) * 0.2;
      const halo = ctx.createRadialGradient(cx, cy, 24, cx, cy, 78);
      halo.addColorStop(0, `rgba(250, 204, 21, ${pulse})`);
      halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 78, 0, Math.PI * 2);
      ctx.fill();
    } else if (isOpen || isReopen) {
      const halo = ctx.createRadialGradient(cx, cy, 22, cx, cy, 72);
      halo.addColorStop(0, 'rgba(244, 114, 182, 0.34)');
      halo.addColorStop(1, 'rgba(244, 114, 182, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 72, 0, Math.PI * 2);
      ctx.fill();
    }

    // 1. Clean bell/bob chestnut hairstyle matching reference (dome top flaring softly to chin!)
    ctx.fillStyle = '#7c4328';
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy + 28);
    // Left side curving smoothly up to rounded crown
    ctx.bezierCurveTo(cx - 50, cy - 16, cx - 34, cy - 42, cx, cy - 42);
    // Right side curving smoothly down to jawline bob end
    ctx.bezierCurveTo(cx + 34, cy - 42, cx + 50, cy - 16, cx + 46, cy + 28);
    // Softly tucked bottom bob curve behind chin
    ctx.quadraticCurveTo(cx + 36, cy + 38, cx + 22, cy + 34);
    ctx.quadraticCurveTo(cx, cy + 40, cx - 22, cy + 34);
    ctx.quadraticCurveTo(cx - 36, cy + 38, cx - 46, cy + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle glossy warm highlight streaks across the crown of the bob
    ctx.strokeStyle = 'rgba(255, 224, 194, 0.24)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 32, Math.PI * 1.22, Math.PI * 1.44);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 32, Math.PI * 1.56, Math.PI * 1.78);
    ctx.stroke();

    // 2. Warm peach circular doll face (#fde2c8) tucked snugly inside the bob
    ctx.fillStyle = '#fde2c8';
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 33, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3. Cute cartoon bangs across the forehead with two crisp inverted-V notches (matching reference!)
    ctx.fillStyle = '#7c4328';
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy + 2);
    // Top curve following crown hairline
    ctx.bezierCurveTo(cx - 32, cy - 28, cx + 32, cy - 28, cx + 34, cy + 2);
    // Right-side bang edge -> right inverted-V notch -> center fringe -> left inverted-V notch -> left edge
    ctx.lineTo(cx + 18, cy - 2);
    ctx.lineTo(cx + 13, cy - 11);
    ctx.lineTo(cx + 9, cy - 2);
    ctx.lineTo(cx - 9, cy - 2);
    ctx.lineTo(cx - 13, cy - 11);
    ctx.lineTo(cx - 18, cy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

      // 4. Two bright yellow teardrop/triangle hairclips (#facc15) tucked at left & right temples
      const drawClip = (x: number, y: number, side: -1 | 1) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(side * -0.52);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#1e1916';
        ctx.lineWidth = 1.9;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-side * 9, -4);
        ctx.lineTo(side * 9, 0);
        ctx.lineTo(-side * 9, 4);
        ctx.quadraticCurveTo(-side * 11.5, 0, -side * 9, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      drawClip(cx - 29, cy - 9, -1);
      drawClip(cx + 29, cy - 9, 1);

      // 5. Two rosy pink circle cheeks (#f472b6)
      ctx.fillStyle = 'rgba(244, 114, 182, 0.48)';
      ctx.beginPath();
      ctx.arc(cx - 22, cy + 17, 6.5, 0, Math.PI * 2);
      ctx.arc(cx + 22, cy + 17, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // 6. Eyes (tracking player when open, peaceful curved lashes when closed, playful '>' wink on left eye during reopen!)
      const px = player.prevX + (player.x - player.prevX) * renderAlpha + player.w * 0.5;
      const py = player.prevY + (player.y - player.prevY) * renderAlpha + player.h * 0.5;
      const leftEyeX = cx - 13;
      const rightEyeX = cx + 13;
      const eyeY = cy + 8;

      const drawEye = (ex: number, openVal: number, isWink: boolean) => {
        if (isWink) {
          // Playful cheeky '>' wink!
          ctx.strokeStyle = '#1e1916';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - 6, eyeY - 4);
          ctx.lineTo(ex + 4, eyeY);
          ctx.lineTo(ex - 6, eyeY + 4);
          ctx.stroke();
          return;
        }
        if (openVal <= 0.25) {
          // Peaceful curved sleeping lashes (with slight flutter during warning!)
          const flutter = isWarning ? Math.sin(time * 0.04) * 1.4 : 0;
          ctx.strokeStyle = '#1e1916';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(ex, eyeY - 2 + flutter, 7, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
          // Tiny cute eyelashes
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ex - 6, eyeY + 2 + flutter);
          ctx.lineTo(ex - 8, eyeY + 5 + flutter);
          ctx.moveTo(ex + 6, eyeY + 2 + flutter);
          ctx.lineTo(ex + 8, eyeY + 5 + flutter);
          ctx.stroke();
          return;
        }
        // Big round glowing neon-pink/coral eye tracking player!
        const dx = px - ex;
        const dy = py - eyeY;
        const dist = Math.hypot(dx, dy) || 1;
        const lookX = (dx / dist) * 2.5;
        const lookY = (dy / dist) * 2.5;

        ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
        ctx.beginPath();
        ctx.arc(ex, eyeY, 10.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ec4899';
        ctx.strokeStyle = '#1e1916';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, eyeY, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // White glowing inner iris tracking player
        ctx.fillStyle = '#fdf2f8';
        ctx.beginPath();
        ctx.arc(ex + lookX, eyeY + lookY, 3.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(ex + lookX, eyeY + lookY, 1.8, 0, Math.PI * 2);
        ctx.fill();
      };

      drawEye(leftEyeX, doll.leftEyeOpen, isReopen);
      drawEye(rightEyeX, doll.rightEyeOpen, false);

      // 7. Tiny cute nose & sweet innocent curved smile (kept cute even while firing lasers!)
      ctx.strokeStyle = '#1e1916';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy + 20, 6.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // 8. Status Pill directly beneath the doll (or crossed-out GO? + SIKE!! PEEKING!! speech bubble!)
      const pillY = cy + 56;
      if (isReopen) {
        // Crossed-out "GO?" pill beneath doll
        ctx.fillStyle = '#16a34a';
        ctx.strokeStyle = '#1e1916';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - 26, pillY - 11, 52, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('GO?', cx, pillY + 0.5);
        // Red X slash across "GO?"
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(cx - 22, pillY - 9);
        ctx.lineTo(cx + 22, pillY + 9);
        ctx.moveTo(cx + 22, pillY - 9);
        ctx.lineTo(cx - 22, pillY + 9);
        ctx.stroke();

        // Bold comic speech bubble to the right: "SIKE!! PEEKING!!"
        const bx = cx + 58;
        const by = cy - 22;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1e1916';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(bx, by, 108, 42, 10);
        ctx.fill();
        ctx.stroke();
        // Speech tail
        ctx.beginPath();
        ctx.moveTo(bx + 1, by + 26);
        ctx.lineTo(bx - 10, by + 31);
        ctx.lineTo(bx + 1, by + 35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.font = '900 12px "Space Grotesk", sans-serif';
        ctx.fillStyle = '#1e1916';
        ctx.fillText('SIKE!!', bx + 54, by + 14);
        ctx.fillStyle = '#db2777';
        ctx.fillText('PEEKING!!', bx + 54, by + 30);
      } else {
        const pillText = isWarning
          ? '⚠️ FREEZE SOON!'
          : isOpen
            ? "🔴 DON'T MOVE!!"
            : isFakeBlink
              ? '🟢 GO?'
              : '🟢 GO!';
        const pillBg = isWarning
          ? '#f59e0b'
          : isOpen
            ? '#be123c'
            : '#16a34a';
        const pillW = isWarning ? 128 : isOpen ? 122 : 76;
        ctx.fillStyle = pillBg;
        ctx.strokeStyle = '#1e1916';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - pillW * 0.5, pillY - 12, pillW, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pillText, cx, pillY + 0.5);
      }

      ctx.restore();
    }

  private drawWatcherDollLasers(
      ctx: CanvasRenderingContext2D,
      doll: WatcherDollState,
      camX: number,
      time: number,
    ): void {
    const cx = Math.round(camX) + WORLD_WIDTH * 0.5;
    const cy = 96;
    const eyeY = cy + 8;
    const tx = doll.laserTargetX;
    const ty = doll.laserTargetY;
    const alpha = Math.min(1, doll.laserTicks / 8);

    ctx.save();
    ctx.globalAlpha = alpha;
    const origins = doll.peekingOneEye
      ? [{ x: cx + 13, y: eyeY }]
      : [
        { x: cx - 13, y: eyeY },
        { x: cx + 13, y: eyeY },
      ];

    for (const o of origins) {
      // Outer neon-pink glow beam
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.78)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Inner bright white-pink core beam
      ctx.strokeStyle = '#fdf2f8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    // Playful yellow & pink cartoon impact starburst at target!
    const spin = time * 0.02;
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = spin + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? 18 : 8;
      const sx = tx + Math.cos(ang) * rad;
      const sy = ty + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawShadowClone(
    ctx: CanvasRenderingContext2D,
    c: ShadowCloneState,
    time: number,
    renderAlpha = 1,
    worldHeight = WORLD_HEIGHT,
  ): void {
    if (!c.active || !c.alive) return;
    const isMirror = c.mode === 'mirror';
    const rx = c.prevX + (c.x - c.prevX) * renderAlpha;
    const ry = c.prevY + (c.y - c.prevY) * renderAlpha;
    const cx = rx + c.w * 0.5;
    const cy = ry + c.h * 0.5;

    ctx.save();

    // 1. Mode-specific backdrop visual cue (dotted crimson trail OR electric-violet mirror axis!)
    if (!isMirror && c.trail.length > 1) {
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.65)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      for (let i = 0; i < c.trail.length; i++) {
        const pt = c.trail[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isMirror) {
      // Pulsing vertical electric-violet dashed mirror-axis line! (Frame 3)
      ctx.strokeStyle = `rgba(168, 85, 247, ${(0.45 + Math.sin(time * 0.01) * 0.18).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(c.axisX, TILE_SIZE);
      ctx.lineTo(c.axisX, worldHeight - TILE_SIZE);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Dark wispy speed/smoke flames trailing behind the clone
    const auraColor = isMirror ? '#9333ea' : '#dc2626';
    const wispColor = isMirror ? 'rgba(192, 132, 252, 0.55)' : 'rgba(220, 38, 38, 0.5)';
    const wispDir = -c.facing;
    for (let i = 0; i < 3; i++) {
      const wave = Math.sin(time * 0.02 + i * 2.1) * 4;
      const wx = cx + wispDir * (12 + i * 7);
      const wy = cy - 6 + i * 6 + wave * 0.4;
      ctx.fillStyle = wispColor;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 7 - i * 1.4, 3.8 - i * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Obsidian body with glowing aura/outline & spawn pop scale
    const spawnScale =
      c.spawnAnimTicks > 0 ? 1 + Math.sin((c.spawnAnimTicks / 16) * Math.PI) * 0.35 : 1;
    const anchorY = c.gravityDir === 1 ? ry + c.h : ry;
    ctx.translate(cx, anchorY);
    if (c.gravityDir === -1) ctx.scale(1, -1);
    ctx.scale(c.scaleX * spawnScale, c.scaleY * spawnScale);

    const w = c.w;
    const h = c.h;
    const left = -w * 0.5;
    const top = -h;

    // Outer neon glow halo
    ctx.fillStyle = isMirror ? 'rgba(147, 51, 234, 0.32)' : 'rgba(220, 38, 38, 0.30)';
    ctx.beginPath();
    ctx.roundRect(left - 3, top - 3, w + 6, h + 4, 8);
    ctx.fill();

    // Little shadow feet
    ctx.fillStyle = '#0f0a0e';
    ctx.fillRect(-7, -3, 5, 4);
    ctx.fillRect(2, -3, 5, 4);

    // Obsidian body + glowing crimson/violet outline
    ctx.fillStyle = '#181116';
    ctx.strokeStyle = auraColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h - 2, 6);
    ctx.fill();
    ctx.stroke();

    // Sharp glowing slanted evil eyes + cheeky grin!
    const eyeY = top + 11;
    const look = c.facing * 1.8;
    ctx.fillStyle = isMirror ? '#e0f2fe' : '#fecaca';
    ctx.beginPath();
    // Slanted evil triangular-almond eyes
    ctx.moveTo(-7.5 + look, eyeY - 3.5);
    ctx.lineTo(-1.5 + look, eyeY - 0.5);
    ctx.lineTo(-6.5 + look, eyeY + 2.5);
    ctx.closePath();
    ctx.moveTo(7.5 + look, eyeY - 3.5);
    ctx.lineTo(1.5 + look, eyeY - 0.5);
    ctx.lineTo(6.5 + look, eyeY + 2.5);
    ctx.closePath();
    ctx.fill();

    // Wide evil grin
    ctx.fillStyle = isMirror ? '#e0f2fe' : '#ffffff';
    ctx.strokeStyle = auraColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(look * 0.3, top + 17.5, 4.6, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawSadAwBubble(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = this.palette.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 18, y - 10, 36, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.fillText('aw...', x, y - 1.5);
    ctx.restore();
  }

  private drawBungeeCord(
    ctx: CanvasRenderingContext2D,
    ta: TetherAnchorState,
    p: PlayerState,
    time: number,
    renderAlpha = 1,
  ): void {
    const ax = ta.prevX + (ta.x - ta.prevX) * renderAlpha;
    const ay = ta.prevY + (ta.y - ta.prevY) * renderAlpha - 8;
    const px = p.prevX + (p.x - p.prevX) * renderAlpha + p.w * 0.5;
    const py = p.prevY + (p.y - p.prevY) * renderAlpha + p.h * 0.55;
    const dx = px - ax;
    const dy = py - ay;
    const dist = Math.hypot(dx, dy);
    const t = dist / Math.max(48, ta.maxLenPx);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawCordPath = () => {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      if (ta.recoilTicks > 0) {
        // Dynamic recoiling curly loops snapping back toward anchor!
        const steps = 14;
        const amp = (ta.recoilTicks / 26) * 14;
        const nx = dist > 1 ? -dy / dist : 0;
        const ny = dist > 1 ? dx / dist : 1;
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          const wave = Math.sin(u * Math.PI * 5 + time * 0.06) * amp * Math.sin(u * Math.PI);
          ctx.lineTo(ax + dx * u + nx * wave, ay + dy * u + ny * wave);
        }
      } else if (t < 0.35) {
        // Slight tension curve only when right next to the anchor
        const sag = (0.35 - t) * 18;
        const mx = (ax + px) * 0.5;
        const my = (ay + py) * 0.5 + sag;
        ctx.quadraticCurveTo(mx, my, px, py);
      } else {
        // Always taut & actively pulling with tension vibration!
        const steps = 16;
        const intensity = Math.min(1, (t - 0.35) / 0.65);
        const vibAmp = 1.2 + intensity * 5.2;
        const nx = dist > 1 ? -dy / dist : 0;
        const ny = dist > 1 ? dx / dist : 1;
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          const vib = Math.sin(u * Math.PI * 8 + time * 0.09) * vibAmp * Math.sin(u * Math.PI);
          ctx.lineTo(ax + dx * u + nx * vib, ay + dy * u + ny * vib);
        }
      }
    };

    const cordColor =
      t < 0.6 ? '#facc15' : t < 0.82 ? '#f97316' : '#ef4444';

    // Crisp #1e1916 outline + bright inner bungee core
    drawCordPath();
    ctx.strokeStyle = '#1e1916';
    ctx.lineWidth = 6.2;
    ctx.stroke();

    drawCordPath();
    ctx.strokeStyle = cordColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Tension sparks at both ends & "MAX STRETCH!!" warning at t >= 0.90
    if (ta.recoilTicks === 0 && t >= 0.75) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      for (const [ex, ey] of [
        [ax, ay],
        [px, py],
      ]) {
        for (let k = 0; k < 3; k++) {
          const ang = time * 0.03 + k * 2.1;
          ctx.beginPath();
          ctx.moveTo(ex + Math.cos(ang) * 5, ey + Math.sin(ang) * 5);
          ctx.lineTo(ex + Math.cos(ang) * 11, ey + Math.sin(ang) * 11);
          ctx.stroke();
        }
      }
      if (t >= 0.9) {
        const mx = (ax + px) * 0.5;
        const my = Math.min(ay, py) - 18;
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(20, 14, 12, 0.88)';
        const label = 'MAX STRETCH!!';
        const lw = ctx.measureText(label).width + 12;
        ctx.beginPath();
        ctx.roundRect(mx - lw * 0.5, my - 9, lw, 18, 6);
        ctx.fill();
        ctx.fillStyle = '#fca5a5';
        ctx.fillText(label, mx, my + 0.5);
      }
    }

    ctx.restore();
  }

  private drawTetherScissors(
    ctx: CanvasRenderingContext2D,
    sc: TetherScissorsState,
    time: number,
  ): void {
    if (!sc.visible && sc.dullFlashTicks <= 0) return;
    const cx = sc.col * TILE_SIZE + TILE_SIZE * 0.5;
    const bob = Math.sin(time * 0.008 + sc.col) * 3.5;
    const cy = sc.row * TILE_SIZE + TILE_SIZE * 0.5 + bob;
    const isFlashingRed = sc.dullFlashTicks > 0;

    ctx.save();
    ctx.font = '800 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = isFlashingRed ? '✂ DULL!' : '✂ CUT';
    const pw = ctx.measureText(label).width + 14;
    const ph = 22;

    // Soft glowing aura
    ctx.fillStyle = isFlashingRed ? 'rgba(239, 68, 68, 0.28)' : 'rgba(56, 189, 248, 0.26)';
    ctx.beginPath();
    ctx.roundRect(cx - pw * 0.5 - 3, cy - ph * 0.5 - 3, pw + 6, ph + 6, 12);
    ctx.fill();

    ctx.fillStyle = isFlashingRed ? 'rgba(127, 29, 29, 0.94)' : 'rgba(12, 74, 110, 0.94)';
    ctx.strokeStyle = isFlashingRed ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - pw * 0.5, cy - ph * 0.5, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFlashingRed ? '#fecaca' : '#e0f2fe';
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }

  private drawCloakTile(
    ctx: CanvasRenderingContext2D,
    ct: CloakTileState,
    time: number,
    renderAlpha = 1,
  ): void {
    const rx = ct.prevX + (ct.x - ct.prevX) * renderAlpha;
    const ry = ct.prevY + (ct.y - ct.prevY) * renderAlpha;
    const cx = rx + TILE_SIZE * 0.5;
    const pulse = 0.78 + Math.sin(time * 0.008) * 0.22;
    const scurrying = ct.phase === 'scurrying';
    const isUsable = ct.phase === 'idle' || ct.phase === 'settled';

    ctx.save();
    if (scurrying) {
      const stride = Math.sin(ct.ticks * 1.25) * 9;
      ctx.strokeStyle = this.palette.isDark ? '#e0f2fe' : this.palette.ink;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 6, ry + TILE_SIZE - 4);
      ctx.lineTo(cx - 6 + stride, ry + TILE_SIZE + 8);
      ctx.moveTo(cx + 6, ry + TILE_SIZE - 4);
      ctx.lineTo(cx + 6 - stride, ry + TILE_SIZE + 8);
      ctx.moveTo(rx + 6, ry + 24);
      ctx.lineTo(rx - 2 - stride * 0.5, ry + 20);
      ctx.moveTo(rx + TILE_SIZE - 6, ry + 24);
      ctx.lineTo(rx + TILE_SIZE + 2 - stride * 0.5, ry + 20);
      ctx.stroke();
    }

    // Glowing translucent cyan dashed-glass 1x1 tile
    ctx.fillStyle = `rgba(56, 189, 248, ${(isUsable ? 0.28 : 0.2) * pulse})`;
    ctx.beginPath();
    ctx.roundRect(rx + 3, ry + 3, TILE_SIZE - 6, TILE_SIZE - 6, 8);
    ctx.fill();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -(time * 0.025) % 10;
    ctx.beginPath();
    ctx.roundRect(rx + 3, ry + 3, TILE_SIZE - 6, TILE_SIZE - 6, 8);
    ctx.stroke();
    ctx.setLineDash([]);

    if (scurrying) {
      // Cheeky running eyes on the Runaway Cloak!
      const eyeY = ry + 19;
      const look = ct.facing * 1.5;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx - 5, eyeY, 3.5, 0, Math.PI * 2);
      ctx.arc(cx + 5, eyeY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(cx - 5 + look, eyeY, 1.5, 0, Math.PI * 2);
      ctx.arc(cx + 5 + look, eyeY, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (isUsable) {
      // Clean diegetic downward chevron inside the cyan glass (no noisy text banner)
      const bob = Math.sin(time * 0.008) * 2;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
      ctx.beginPath();
      ctx.moveTo(cx - 6, ry + 18 + bob);
      ctx.lineTo(cx + 6, ry + 18 + bob);
      ctx.lineTo(cx, ry + 26 + bob);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawShrinkRing(
    ctx: CanvasRenderingContext2D,
    ring: ShrinkRingState,
    time: number,
    renderAlpha = 1,
  ): void {
    const r = Math.max(0, ring.prevRadius + (ring.radius - ring.prevRadius) * renderAlpha);
    if (r < 3 && ring.phase !== 'rebound_pause') return;
    const isTelegraph = ring.phase === 'shrinking' && ring.ticks < ring.killDelayTicks;
    const isExpanding = ring.phase === 'expanding';

    ctx.save();

    if (ring.phase === 'rebound_pause') {
      ctx.fillStyle = `rgba(239, 68, 68, ${0.4 + Math.sin(time * 0.05) * 0.3})`;
      ctx.beginPath();
      ctx.arc(ring.cx, ring.cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (isTelegraph) {
      const flash = Math.floor(ring.ticks / 2) % 2 === 0 ? 0.85 : 0.35;
      ctx.strokeStyle = `rgba(239, 68, 68, ${flash})`;
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(ring.cx, ring.cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // Subtle dark-red radial motion lines outside the rim
    const motionCount = Math.max(12, Math.min(32, Math.floor((2 * Math.PI * r) / 56)));
    ctx.strokeStyle = 'rgba(185, 28, 28, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < motionCount; i++) {
      const ang = (i / motionCount) * Math.PI * 2 + time * 0.0008;
      const inner = r + 5;
      const outer = r + 15 + (i % 2) * 6;
      ctx.moveTo(ring.cx + Math.cos(ang) * inner, ring.cy + Math.sin(ang) * inner);
      ctx.lineTo(ring.cx + Math.cos(ang) * outer, ring.cy + Math.sin(ang) * outer);
    }
    ctx.stroke();

    // Metallic red-tipped spikes evenly spaced around the INNER circumference (outward on rebound!)
    const spikeSpacing = 22;
    const spikeCount = Math.max(8, Math.floor((2 * Math.PI * r) / spikeSpacing));
    const spikeDepth = Math.min(ring.spikeDepth, r * 0.65);
    const halfBaseAng = Math.min(0.14, 8 / Math.max(24, r));

    for (let i = 0; i < spikeCount; i++) {
      const ang = (i / spikeCount) * Math.PI * 2;
      const b1x = ring.cx + Math.cos(ang - halfBaseAng) * r;
      const b1y = ring.cy + Math.sin(ang - halfBaseAng) * r;
      const b2x = ring.cx + Math.cos(ang + halfBaseAng) * r;
      const b2y = ring.cy + Math.sin(ang + halfBaseAng) * r;
      const tipR = isExpanding ? r + spikeDepth : Math.max(0, r - spikeDepth);
      const tx = ring.cx + Math.cos(ang) * tipR;
      const ty = ring.cy + Math.sin(ang) * tipR;

      ctx.fillStyle = this.palette.spikeMetal;
      ctx.beginPath();
      ctx.moveTo(b1x, b1y);
      ctx.lineTo(tx, ty);
      ctx.lineTo(b2x, b2y);
      ctx.closePath();
      ctx.fill();

      // Red tip accent
      const midR = isExpanding ? r + spikeDepth * 0.58 : r - spikeDepth * 0.58;
      const t1x = ring.cx + Math.cos(ang - halfBaseAng * 0.42) * midR;
      const t1y = ring.cy + Math.sin(ang - halfBaseAng * 0.42) * midR;
      const t2x = ring.cx + Math.cos(ang + halfBaseAng * 0.42) * midR;
      const t2y = ring.cy + Math.sin(ang + halfBaseAng * 0.42) * midR;
      ctx.fillStyle = this.palette.spikeTip;
      ctx.beginPath();
      ctx.moveTo(t1x, t1y);
      ctx.lineTo(tx, ty);
      ctx.lineTo(t2x, t2y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(b1x, b1y);
      ctx.lineTo(tx, ty);
      ctx.lineTo(b2x, b2y);
      ctx.closePath();
      ctx.stroke();
    }

    // Thick dark-steel & crimson outer ring frame (lineWidth: 6)
    ctx.strokeStyle = '#1f171a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(ring.cx, ring.cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(ring.cx, ring.cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    bodyColor: string,
    alpha: number,
    time: number,
    renderAlpha = 1,
    hasActiveRing = false,
    tetherLook: { dx: number; dy: number } | null = null,
    nearExit = false,
  ): void {
    ctx.save();
    ctx.globalAlpha = p.isCloaked ? alpha * 0.42 : alpha;

    const rx = p.prevX + (p.x - p.prevX) * renderAlpha;
    const ry = p.prevY + (p.y - p.prevY) * renderAlpha;
    const cx = rx + p.w * 0.5;
    const anchorY = p.gravityDir === 1 ? ry + p.h : ry;

    ctx.translate(cx, anchorY);
    if (p.gravityDir === -1) {
      ctx.scale(1, -1);
    }

    const ringTerrified = hasActiveRing && p.alive && !p.won && p.smugTicks === 0;
    const tetherTerrified = tetherLook !== null && p.alive && !p.won;
    const pinballDizzy = p.pinballCombo >= 2 && p.alive && !p.won;
    const jumpShrugSad = p.jumpShrugTicks > 0 && p.alive && !p.won;
    const jumpDebtScared =
      p.jumpsRemaining !== null && p.jumpsRemaining <= 0 && p.alive && !p.won;
    const statueFrozen = p.statueFrozen && p.alive && !p.won;
    const exitThumbsUp =
      (p.won || nearExit) &&
      p.alive &&
      !statueFrozen &&
      !jumpShrugSad &&
      !jumpDebtScared &&
      !pinballDizzy &&
      !tetherTerrified &&
      !ringTerrified &&
      !p.panic &&
      p.doorRejectCooldown === 0;

    const isScrambling = p.skidScrambling && p.alive && !p.won && !statueFrozen;
    const isSkidding = (p.skidding || p.skidScrambling) && p.alive && !p.won && !statueFrozen;
    const skidDir = Math.sign(p.vx) || p.facing;
    const bob = statueFrozen
      ? 0
      : isScrambling
        ? Math.abs(Math.sin(time * 0.055)) * 2.4
        : p.onGround && Math.abs(p.vx) > 25 && !p.skidding
          ? Math.abs(Math.sin(p.runCycle * 2)) * 2.5
          : 0;
    const tilt = statueFrozen
      ? 0
      : p.pinballFloatTicks > 0
        ? Math.sin(time * 0.04) * 0.28
        : isScrambling
          ? 0.22 * p.facing
          : isSkidding
            ? -0.28 * skidDir
            : Math.max(-0.15, Math.min(0.15, p.vx * 0.00045));
    ctx.translate(0, -bob);
    ctx.rotate(tilt);
    ctx.scale(p.scaleX, p.scaleY);

    const w = p.w;
    const h = p.h;
    const fs = w / 24; // Proportional scale factor (0.5 tiny, 1.0 normal, 2.0 giant, 2.66 mega)
    const left = -w * 0.5;
    const top = -h;

    if (isSkidding) {
      // Forward cyan-white frost spray plume shooting out from slipping feet!
      ctx.save();
      ctx.fillStyle = 'rgba(207, 250, 254, 0.85)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      const sprayBaseX = skidDir * 8 * fs;
      const wave = Math.sin(time * 0.045) * 2.5;
      ctx.beginPath();
      ctx.moveTo(sprayBaseX, 0);
      ctx.quadraticCurveTo(sprayBaseX + skidDir * 9 * fs, -8 * fs + wave, sprayBaseX + skidDir * 15 * fs, -2 * fs);
      ctx.quadraticCurveTo(sprayBaseX + skidDir * 8 * fs, -1 * fs, sprayBaseX, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (isScrambling) {
      // Classic cartoon wheel-spin scramble legs: frantically running in p.facing while still sliding in skidDir!
      const spin = time * 0.06 * p.facing;
      const footColor = this.palette.isDark ? '#fef3c7' : this.palette.ink;
      // Subtle translucent wheel-blur arc under the feet
      ctx.save();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
      ctx.lineWidth = 2 * fs;
      ctx.beginPath();
      ctx.ellipse(0, -1 * fs, 10 * fs, 4.5 * fs, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Two rapidly cycling feet orbiting in a frantic sprint loop
      ctx.fillStyle = footColor;
      for (const phase of [0, Math.PI]) {
        const fx = Math.cos(spin + phase) * 8.5 * fs - 2.5 * fs;
        const fy = Math.sin(spin + phase) * 3.5 * fs - 3 * fs;
        ctx.fillRect(fx, fy, 5.5 * fs, 4 * fs);
      }
    } else {
      const stride = isSkidding
        ? skidDir * 3.5 * fs
        : p.onGround
          ? Math.sin(p.runCycle * 2) * 3.5 * fs
          : 2.5 * fs;
      ctx.fillStyle = this.palette.isDark ? '#fef3c7' : this.palette.ink;
      ctx.fillRect(-7 * fs + stride, -3 * fs, 5 * fs, 4 * fs);
      ctx.fillRect(2 * fs - stride, -3 * fs, 5 * fs, 4 * fs);
    }

    // Helpless comic shrug stick arms (¯\_(ツ)_/¯) when attempting to jump at <= 0 jumps! (Frame 2)
    if (p.jumpShrugTicks > 0 && p.alive && !p.won) {
      ctx.strokeStyle = this.palette.isDark ? '#fef3c7' : this.palette.ink;
      ctx.lineWidth = 2.4 * Math.max(0.8, fs);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const armY = top + h * 0.56;
      ctx.beginPath();
      // Left raised shrug arm
      ctx.moveTo(left, armY);
      ctx.lineTo(left - 7 * fs, armY - 3 * fs);
      ctx.lineTo(left - 11 * fs, armY - 10 * fs);
      // Right raised shrug arm
      ctx.moveTo(left + w, armY);
      ctx.lineTo(left + w + 7 * fs, armY - 3 * fs);
      ctx.lineTo(left + w + 11 * fs, armY - 10 * fs);
      ctx.stroke();
    } else if (isScrambling) {
      // Frantic pumping sprint arms swinging toward p.facing while sliding backwards!
      const pump = Math.sin(time * 0.06) * 7 * fs;
      ctx.strokeStyle = this.palette.isDark ? '#fef3c7' : this.palette.ink;
      ctx.lineWidth = 2.4 * Math.max(0.8, fs);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const armY = top + h * 0.54;
      const frontX = p.facing > 0 ? left + w : left;
      const backX = p.facing > 0 ? left : left + w;
      ctx.beginPath();
      // Front arm pumping furiously forward & up
      ctx.moveTo(frontX, armY);
      ctx.lineTo(frontX + p.facing * (7 * fs + pump * 0.4), armY - 4 * fs - Math.abs(pump) * 0.45);
      // Back arm pumping opposite
      ctx.moveTo(backX, armY);
      ctx.lineTo(backX - p.facing * (7 * fs - pump * 0.4), armY - 2 * fs + pump * 0.5);
      ctx.stroke();
    } else if (isSkidding) {
      // Panicked flailing windmill arms while skidding on ice!
      const flail = Math.sin(time * 0.04) * 5 * fs;
      ctx.strokeStyle = this.palette.isDark ? '#fef3c7' : this.palette.ink;
      ctx.lineWidth = 2.3 * Math.max(0.8, fs);
      ctx.lineCap = 'round';
      const armY = top + h * 0.52;
      ctx.beginPath();
      ctx.moveTo(left, armY);
      ctx.lineTo(left - 9 * fs, armY - 6 * fs + flail);
      ctx.moveTo(left + w, armY);
      ctx.lineTo(left + w + 9 * fs, armY - 6 * fs - flail);
      ctx.stroke();
    } else if (exitThumbsUp) {
      // Premature celebration / victory double thumbs-up! (Instantly cancels if a trap grabs/scares hero!)
      const bobHand = Math.sin(time * 0.014) * 1.4 * fs;
      const armColor = this.palette.isDark ? '#fef3c7' : this.palette.ink;
      const armY = top + h * 0.56;
      ctx.strokeStyle = armColor;
      ctx.lineWidth = 2.3 * Math.max(0.8, fs);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const side of [-1, 1]) {
        const sx = side < 0 ? left : left + w;
        const hx = sx + side * 8.5 * fs;
        const hy = armY - 1.5 * fs + bobHand;
        // Outstretched arm
        ctx.beginPath();
        ctx.moveTo(sx, armY);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        // Little fist + upright thumb!
        ctx.fillStyle = bodyColor;
        ctx.strokeStyle = armColor;
        ctx.lineWidth = 1.6 * Math.max(0.75, fs);
        ctx.beginPath();
        ctx.arc(hx + side * 1.6 * fs, hy, 2.8 * fs, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(hx + side * 1.4 * fs, hy - 2.2 * fs);
        ctx.lineTo(hx + side * 1.4 * fs, hy - 6.2 * fs);
        ctx.stroke();
      }
    }

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = p.isCloaked
      ? '#38bdf8'
      : this.palette.isDark
        ? '#fef3c7'
        : this.palette.ink;
    const sizeOutlineMult = Math.max(0.75, Math.min(2.2, fs));
    ctx.lineWidth = 2.4 * sizeOutlineMult;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h - 2 * fs, Math.max(3, 6 * sizeOutlineMult));
    ctx.fill();
    if (p.isCloaked) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.fill();
    }
    ctx.stroke();

    // Embarrassed blush cheeks when rejected at Exit Door ("TOO BIG!!")
    if (p.doorRejectCooldown > 0 && p.alive) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      ctx.beginPath();
      ctx.ellipse(left + w * 0.22, top + h * 0.56, w * 0.12, h * 0.07, 0, 0, Math.PI * 2);
      ctx.ellipse(left + w * 0.78, top + h * 0.56, w * 0.12, h * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.palette.isDark) {
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(left - 1, top - 1, w + 2, h, Math.max(4, 7 * sizeOutlineMult));
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(left + 4 * fs, top + 3 * fs, w - 8 * fs, 4 * fs);

    // Scale facial features cleanly around center-top of body so Giant/Mega/Tiny faces stay proportional!
    ctx.save();
    ctx.translate(0, top);
    ctx.scale(fs, fs);
    const localTop = 0;
    const lookX = p.won ? 0 : p.facing * 2.4;
    const eyeY = localTop + 11;

    if (p.won || (p.smugTicks > 0 && !p.panic && !jumpDebtScared)) {
      // Cheerful victorious / smug ^_^ face when settled in doorway or after regaining jumps!
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-4.6, eyeY + 1, 2.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4.6, eyeY + 1, 2.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, localTop + 17.5, 4.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (statueFrozen) {
      // Stiff frozen statue pose: wide nervous eyes + clenched teeth grin + sweat drops + tiny "DON'T MOVE..." bubble!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-4.7, eyeY, 4.4, 0, Math.PI * 2);
      ctx.arc(4.7, eyeY, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.7, eyeY - 0.8, 1.4, 0, Math.PI * 2);
      ctx.arc(4.7, eyeY - 0.8, 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Clenched-teeth nervous grin rectangle
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-5.5, localTop + 17.5, 11, 4.6, 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, localTop + 17.5);
      ctx.lineTo(-2, localTop + 22.1);
      ctx.moveTo(2, localTop + 17.5);
      ctx.lineTo(2, localTop + 22.1);
      ctx.stroke();

      // Blue sweat drops
      const dropY = localTop + 3 + ((time * 0.015) % 4);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-14.5, dropY, 1.9, 0, Math.PI * 2);
      ctx.arc(-13.5, dropY + 5, 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Tiny floating "DON'T MOVE..." bubble
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(11, localTop - 16, 46, 15, 6);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 6.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1e1916';
      ctx.fillText("DON'T MOVE", 34, localTop - 8.5);
    } else if (exitThumbsUp) {
      // Looking directly at the user with a big cheeky smiley face while giving double thumbs-up!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-4.3, eyeY, 3.6, 0, Math.PI * 2);
      ctx.arc(4.3, eyeY, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Centered pupils looking straight at the player/camera
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.3, eyeY, 1.7, 0, Math.PI * 2);
      ctx.arc(4.3, eyeY, 1.7, 0, Math.PI * 2);
      ctx.fill();

      // Happy sparkle glints
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5, eyeY - 1.1, 0.85, 0, Math.PI * 2);
      ctx.arc(3.6, eyeY - 1.1, 0.85, 0, Math.PI * 2);
      ctx.fill();

      // Big cheeky smile
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(0, localTop + 17.5, 4.4, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2.8, localTop + 17.8, 5.6, 1.5);
    } else if (jumpShrugSad) {
      // Looking straight at the user with a sad helpless face while shrugging ("NO JUMPS!!")
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-4.6, eyeY, 4.2, 0, Math.PI * 2);
      ctx.arc(4.6, eyeY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Centered pupils staring directly at the player/camera!
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.6, eyeY + 0.4, 1.6, 0, Math.PI * 2);
      ctx.arc(4.6, eyeY + 0.4, 1.6, 0, Math.PI * 2);
      ctx.fill();
      // Sad watery shine
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(-5.4, eyeY - 1, 0.9, 0, Math.PI * 2);
      ctx.arc(3.8, eyeY - 1, 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Droopy sad eyebrows
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, eyeY - 3.6);
      ctx.lineTo(-2.2, eyeY - 6);
      ctx.moveTo(8, eyeY - 3.6);
      ctx.lineTo(2.2, eyeY - 6);
      ctx.stroke();

      // Sad downturned frown
      ctx.beginPath();
      ctx.arc(0, localTop + 23.2, 3.8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Nervous sweat drop
      const dropY = localTop + 3 + ((time * 0.014) % 4);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(14.5, dropY - 3);
      ctx.quadraticCurveTo(16.8, dropY + 1, 14.5, dropY + 2.4);
      ctx.quadraticCurveTo(12.2, dropY + 1, 14.5, dropY - 3);
      ctx.fill();
    } else if (jumpDebtScared && !pinballDizzy && !tetherTerrified) {
      // Persistently scared/nervous face whenever at 0 jumps or in DEBT!! (returns to happy when > 0!)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-4.7, eyeY, 4.4, 0, Math.PI * 2);
      ctx.arc(4.7, eyeY, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.7 + lookX * 0.4, eyeY, 1.4, 0, Math.PI * 2);
      ctx.arc(4.7 + lookX * 0.4, eyeY, 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Worried eyebrows
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, eyeY - 4.4);
      ctx.lineTo(-2.2, eyeY - 6.2);
      ctx.moveTo(8, eyeY - 4.4);
      ctx.lineTo(2.2, eyeY - 6.2);
      ctx.stroke();

      // Wavy nervous frown mouth
      ctx.beginPath();
      ctx.moveTo(-4, localTop + 21);
      ctx.quadraticCurveTo(-2, localTop + 19.2, 0, localTop + 21);
      ctx.quadraticCurveTo(2, localTop + 22.4, 4, localTop + 20.6);
      ctx.stroke();

      // Sweat drop
      const dropY = localTop + 4 + ((time * 0.015) % 4);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(14.5, dropY, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (pinballDizzy) {
      // Dizzy pinball spiral eyes (@_@) + panicked open mouth during multi-bumper combos!
      const spin = time * 0.018;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-5, eyeY, 4.9, 0, Math.PI * 2);
      ctx.arc(5, eyeY, 4.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Spinning spiral pupils
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.3;
      for (const ex of [-5, 5]) {
        ctx.beginPath();
        for (let step = 0; step <= 14; step++) {
          const frac = step / 14;
          const ang = spin * (ex < 0 ? 1 : -1) + frac * Math.PI * 3.2;
          const rad = frac * 3.4;
          const sx = ex + Math.cos(ang) * rad;
          const sy = eyeY + Math.sin(ang) * rad;
          if (step === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // Panicked open-O mouth
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.ellipse(0, localTop + 20.8, 3.6, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.sizeMode === 'mega' && p.alive) {
      // Puffed-up bloated MEGA face + worried eyes + sweat drop (Image 1!)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-4.6, eyeY, 4.4, 0, Math.PI * 2);
      ctx.arc(4.6, eyeY, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.6, eyeY + 0.5, 1.4, 0, Math.PI * 2);
      ctx.arc(4.6, eyeY + 0.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
      // Worried brows
      ctx.beginPath();
      ctx.moveTo(-7.8, eyeY - 4.6);
      ctx.lineTo(-2.2, eyeY - 6.2);
      ctx.moveTo(7.8, eyeY - 4.6);
      ctx.lineTo(2.2, eyeY - 6.2);
      ctx.stroke();
      // Puffed-cheek >< mouth
      ctx.beginPath();
      ctx.arc(-3.5, localTop + 19.5, 2.4, -0.4 * Math.PI, 0.4 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.5, localTop + 19.5, 2.4, 0.6 * Math.PI, 1.4 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(9.5, localTop + 7, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (tetherTerrified && tetherLook) {
      // Scared face staring directly back at the bungee rope/anchor pulling the character!
      const pupilDx = tetherLook.dx * 2.5;
      const pupilDy = tetherLook.dy * 1.9;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(-4.9, eyeY, 4.9, 0, Math.PI * 2);
      ctx.arc(4.9, eyeY, 4.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Terrified pupils locked onto the rope/anchor direction
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.9 + pupilDx, eyeY + pupilDy, 1.45, 0, Math.PI * 2);
      ctx.arc(4.9 + pupilDx, eyeY + pupilDy, 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Worried angled eyebrows
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8.4, eyeY - 5.2);
      ctx.lineTo(-2.3, eyeY - 6.8);
      ctx.moveTo(8.4, eyeY - 5.2);
      ctx.lineTo(2.3, eyeY - 6.8);
      ctx.stroke();

      // Scared grimacing / gasping mouth
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.ellipse(pupilDx * 0.25, localTop + 20.6, 3.6, 3.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pupilDx * 0.25 - 2.2, localTop + 18.2, 4.4, 1.6);

      // Flying cyan sweat drops on the side opposite the rope
      const sweatSide = tetherLook.dx <= 0 ? 1 : -1;
      const dropY1 = localTop + 2 + ((time * 0.018) % 5);
      const dropY2 = localTop + 9 + (((time + 140) * 0.018) % 5);
      ctx.fillStyle = '#38bdf8';
      for (const dy of [dropY1, dropY2]) {
        const sx = sweatSide * 16;
        ctx.beginPath();
        ctx.moveTo(sx, dy - 3.4);
        ctx.quadraticCurveTo(sx + sweatSide * 2.4, dy + 0.8, sx, dy + 2.4);
        ctx.quadraticCurveTo(sx - sweatSide * 2.4, dy + 0.8, sx, dy - 3.4);
        ctx.fill();
      }
    } else if (ringTerrified) {
      // Crisp fearful face: wide eyes darting left & right + worried eyebrows + fearful mouth + sweat drop
      const dartDir = Math.sin(time * 0.011) >= 0 ? 1 : -1;
      const pupilShift = dartDir * 2.2;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(-4.9, eyeY, 4.7, 0, Math.PI * 2);
      ctx.arc(4.9, eyeY, 4.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Darting pupils looking left and right in fear
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.9 + pupilShift, eyeY, 1.45, 0, Math.PI * 2);
      ctx.arc(4.9 + pupilShift, eyeY, 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Worried angled eyebrows
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8.2, eyeY - 5.2);
      ctx.lineTo(-2.4, eyeY - 6.6);
      ctx.moveTo(8.2, eyeY - 5.2);
      ctx.lineTo(2.4, eyeY - 6.6);
      ctx.stroke();

      // Clean fearful open-O / worried frown mouth
      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.ellipse(0, localTop + 20.5, 3.1, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Nervous cyan sweat drop beside head
      const dropY = localTop + 3 + ((time * 0.016) % 5);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(15.5, dropY - 3.5);
      ctx.quadraticCurveTo(18, dropY + 1, 15.5, dropY + 2.5);
      ctx.quadraticCurveTo(13, dropY + 1, 15.5, dropY - 3.5);
      ctx.fill();
    } else if (p.panic) {
      const jitter = Math.sin(time * 0.45) * 0.9;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(-5.2 + lookX * 0.3, eyeY, 5.2, 0, Math.PI * 2);
      ctx.arc(5.2 + lookX * 0.3, eyeY, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-5.2 + lookX * 0.3 + jitter, eyeY, 1.3, 0, Math.PI * 2);
      ctx.arc(5.2 + lookX * 0.3 - jitter, eyeY, 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.ellipse(lookX * 0.25, localTop + 20.5, 3.6, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-4.2 + lookX * 0.5, eyeY, 3.4, 0, Math.PI * 2);
      ctx.arc(4.2 + lookX * 0.5, eyeY, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.palette.ink;
      ctx.beginPath();
      ctx.arc(-4.2 + lookX, eyeY, 1.6, 0, Math.PI * 2);
      ctx.arc(4.2 + lookX, eyeY, 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = this.palette.ink;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2.5 + lookX * 0.4, localTop + 19);
      ctx.quadraticCurveTo(lookX * 0.5, localTop + 21.5, 3 + lookX * 0.4, localTop + 18.5);
      ctx.stroke();
    }

    ctx.restore(); // End proportional face scale
    ctx.restore(); // End player transform

    // Floating cyan HIDDEN ✓ badge while cloaked during an active Shrink Ring
    if (p.isCloaked && hasActiveRing && p.alive && !p.won) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bx = rx + p.w * 0.5;
      const by = (p.gravityDir === 1 ? ry - 12 : ry + p.h + 12) + Math.sin(time * 0.01) * 1.5;
      const label = 'HIDDEN ✓';
      const bw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(12, 74, 110, 0.9)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx - bw * 0.5, by - 7.5, bw, 15, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(label, bx, by + 0.5);
      ctx.restore();
    }

    // Overhead Jump Tax Pill whenever room has a jump budget! (Frames 1-3)
    if (p.jumpsRemaining !== null && p.alive && !p.won) {
      const rem = p.jumpsRemaining;
      const shakeX = rem < 0 ? Math.sin(time * 0.08) * 2.5 : 0;
      const px = rx + p.w * 0.5 + shakeX;
      const py = (p.gravityDir === 1 ? ry - 18 : ry + p.h + 18);
      const label =
        rem < 0
          ? `JUMPS: ${rem} (DEBT!!)`
          : rem === 0
            ? '🔒 JUMPS: 0'
            : `↑ JUMPS: ${rem}`;
      const pillW = rem < 0 ? 112 : rem === 0 ? 80 : 76;
      const bg =
        rem < 0
          ? '#7f1d1d'
          : rem === 0
            ? Math.floor(time / 180) % 2 === 0
              ? '#dc2626'
              : '#991b1b'
            : rem === 1
              ? '#d97706'
              : '#65a30d';
      const border = rem <= 0 ? '#fecaca' : rem === 1 ? '#fef08a' : '#ecfccb';

      ctx.save();
      ctx.globalAlpha = alpha;
      if (rem === 0) {
        // Radial red warning ticks around 🔒 JUMPS: 0 pill (Frame 2)
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.72)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(px + Math.cos(ang) * (pillW * 0.5 + 3), py + Math.sin(ang) * 11);
          ctx.lineTo(px + Math.cos(ang) * (pillW * 0.5 + 7), py + Math.sin(ang) * 15);
          ctx.stroke();
        }
      }
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(px - pillW * 0.5, py - 9, pillW, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, px, py + 0.5);
      ctx.restore();
    }

    // Floating cyan ⇄ indicator above hero whenever Left/Right controls are inverted!
    if (p.controlsReversed && p.alive && !p.won) {
      const bobIcon = Math.sin(time * 0.012) * 2.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ix = rx + p.w * 0.5;
      const iy = (p.gravityDir === 1 ? ry - 12 : ry + p.h + 12) + bobIcon;
      ctx.fillStyle = 'rgba(20, 16, 14, 0.84)';
      ctx.beginPath();
      ctx.roundRect(ix - 11, iy - 8, 22, 16, 5);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.fillText('⇄', ix, iy + 0.5);
      ctx.restore();
    }
  }

  private drawGhost(
    ctx: CanvasRenderingContext2D,
    g: GhostRenderFrame,
    time: number,
    renderAlpha = 1,
    worldWidth = WORLD_WIDTH,
  ): void {
    const p = g.player;
    if (p.alive) {
      this.drawPlayer(ctx, p, g.color, g.alpha, time, renderAlpha);
      if (g.label) {
        ctx.save();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        const rx = p.prevX + (p.x - p.prevX) * renderAlpha;
        const ry = p.prevY + (p.y - p.prevY) * renderAlpha;
        const lx = rx + p.w * 0.5;
        const ly = Math.max(14, ry - 7 - (g.labelOffsetY ?? 0));
        ctx.fillStyle = 'rgba(29, 23, 20, 0.8)';
        const w = ctx.measureText(g.label).width + 8;
        ctx.beginPath();
        ctx.roundRect(lx - w * 0.5, ly - 10, w, 13, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(g.label, lx, ly);
        ctx.restore();
      }
    } else if (g.showDeadMarker) {
      ctx.save();
      const cx = Math.max(14, Math.min(worldWidth - 14, p.x + p.w * 0.5));
      const cy = Math.max(14, Math.min(WORLD_HEIGHT - 14, p.y + p.h * 0.5));
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 5);
      ctx.lineTo(cx + 5, cy + 5);
      ctx.moveTo(cx + 5, cy - 5);
      ctx.lineTo(cx - 5, cy + 5);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawDeathSplat(ctx: CanvasRenderingContext2D, splat: DeathSplat): void {
    ctx.save();
    ctx.translate(splat.x, splat.y);
    ctx.fillStyle = this.palette.isDark ? this.palette.bloodRed : splat.color;
    ctx.globalAlpha = this.palette.isDark ? 0.88 : 0.74;

    if (splat.surface === 'floor' || splat.surface === 'anvil' || splat.surface === 'spike') {
      ctx.beginPath();
      ctx.ellipse(0, 0, splat.radius * 1.45, splat.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        const dx = ((splat.seed + i * 19) % 24) - 12;
        const dripH = 4 + ((splat.seed + i * 7) % 8);
        ctx.fillRect(dx, 0, 3, dripH);
      }
    } else if (splat.surface === 'ceiling') {
      ctx.beginPath();
      ctx.ellipse(0, 0, splat.radius * 1.4, splat.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const dx = ((splat.seed + i * 17) % 20) - 10;
        const dripH = 5 + ((splat.seed + i * 5) % 8);
        ctx.fillRect(dx, 0, 2.5, dripH);
      }
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, splat.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 4; i++) {
      const ang = (splat.seed * 0.37 + i * 1.45) % Math.PI;
      const dist = splat.radius * (0.85 + ((splat.seed + i * 17) % 8) * 0.08);
      const r = 1.6 + ((splat.seed + i * 7) % 3);
      const dy = splat.surface === 'ceiling' ? Math.sin(ang) * dist * 0.5 : -Math.sin(ang) * dist * 0.35;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderXRayOverlay(
    ctx: CanvasRenderingContext2D,
    tiles: readonly TileType[],
    time: number,
    cols = GRID_COLS,
    rows = GRID_ROWS,
    minVisCol = 0,
    maxVisCol = cols - 1,
  ): void {
    ctx.save();
    const dashOffset = -(time * 0.03) % 12;

    for (let row = 0; row < rows; row++) {
      for (let col = minVisCol; col <= maxVisCol; col++) {
        const t = tiles[tileIndex(col, row, cols)];
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        let label = '';
        let color = '';

        if (t === Tile.GHOST_FLOOR) {
          label = 'GHOST';
          color = '#38bdf8';
        } else if (t === Tile.RUNNING_EXIT) {
          label = 'RUNS!';
          color = '#facc15';
        } else if (t === Tile.CEILING_SLAM) {
          label = 'DROP';
          color = '#fb923c';
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.lineDashOffset = dashOffset;
          ctx.beginPath();
          ctx.moveTo(x + TILE_SIZE * 0.5, y + TILE_SIZE);
          ctx.lineTo(x + TILE_SIZE * 0.5, WORLD_HEIGHT - TILE_SIZE);
          ctx.stroke();
        } else if (t === Tile.DELAYED_SPIKE) {
          const dir = getDelayedSpikeDir(tiles, col, row, cols, rows);
          label = dir === 'down' ? 'SPIKE↓' : 'SPIKE↑';
          color = '#f87171';
        } else if (t === Tile.GRAVITY_FLIP) {
          label = 'FLIP!';
          color = '#0ea5e9';
        } else if (t === Tile.TROLL_SPRING) {
          label = 'TRAP!';
          color = '#f43f5e';
        } else if (t === Tile.CHECKPOINT) {
          label = 'SAVE';
          color = '#22c55e';
        } else if (t === Tile.POP_WALL) {
          label = 'KAIZO';
          color = '#facc15';
        } else if (t === Tile.FAKE_EXIT) {
          label = 'FAKE!';
          color = '#ef4444';
        } else if (t === Tile.SIDE_SPIKE) {
          label = 'DART';
          color = '#fb7185';
        } else if (t === Tile.REVERSE_CONTROLS) {
          label = 'SWAP⇄';
          color = '#22d3ee';
        }

        if (label) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.lineDashOffset = dashOffset;
          ctx.strokeRect(x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6);
          ctx.setLineDash([]);

          ctx.fillStyle = 'rgba(20, 16, 14, 0.86)';
          ctx.fillRect(x + 3, y + TILE_SIZE * 0.5 - 8, TILE_SIZE - 6, 16);
          ctx.fillStyle = color;
          ctx.font = '800 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, x + TILE_SIZE * 0.5, y + TILE_SIZE * 0.5);
        }
      }
    }
    ctx.restore();
  }

  private computeGravFlipDirections(
    tiles: readonly TileType[],
    hover?: { col: number; row: number } | null,
    includeHover = false,
  ): Map<number, 'up' | 'down'> {
    let startCol = 1;
    let startRow = GRID_ROWS - 3;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (tiles[tileIndex(c, r)] === Tile.START) {
          startCol = c;
          startRow = r;
        }
      }
    }

    const flips: Array<{ col: number; row: number; idx: number }> = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const idx = tileIndex(c, r);
        if (tiles[idx] === Tile.GRAVITY_FLIP) {
          flips.push({ col: c, row: r, idx });
        }
      }
    }
    if (includeHover && hover) {
      const hIdx = tileIndex(hover.col, hover.row);
      if (tiles[hIdx] !== Tile.GRAVITY_FLIP) {
        flips.push({ col: hover.col, row: hover.row, idx: hIdx });
      }
    }

    // Order flips sequentially from Start so the i-th flip reverses the (i-1)-th flip!
    flips.sort((a, b) => {
      const da = Math.abs(a.col - startCol);
      const db = Math.abs(b.col - startCol);
      if (da !== db) return da - db;
      return Math.abs(a.row - startRow) - Math.abs(b.row - startRow);
    });

    const dirs = new Map<number, 'up' | 'down'>();
    flips.forEach((f, i) => {
      dirs.set(f.idx, i % 2 === 0 ? 'up' : 'down');
    });
    return dirs;
  }

  private renderEditorWorld(
    ctx: CanvasRenderingContext2D,
    tiles: readonly TileType[],
    hover: { col: number; row: number } | null,
    selectedTile: TileType | undefined,
    time: number,
  ): void {
    this.renderBaseTiles(ctx, tiles, time, new Set());

    const includeHoverFlip =
      selectedTile === Tile.GRAVITY_FLIP &&
      hover !== null &&
      hover.col >= 0 &&
      hover.col < GRID_COLS &&
      hover.row >= 0 &&
      hover.row < GRID_ROWS;
    const flipDirs = this.computeGravFlipDirections(tiles, hover, includeHoverFlip);

    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const idx = tileIndex(col, row);
        const t = tiles[idx];
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;

        if (t === Tile.START) {
          ctx.save();
          ctx.fillStyle = this.palette.playerBody;
          ctx.strokeStyle = this.palette.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(x + 12, y + 16, 24, 28, 6);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (t === Tile.GHOST_FLOOR) {
          this.drawBrick(ctx, x, y, col, row, 0.85, ALL_EXPOSED_EDGES);
          this.drawEditorBadge(ctx, x, y, 'GHOST', '#38bdf8');
        } else if (t === Tile.RUNNING_EXIT) {
          const ceiling = isDoorCeilingMounted(tiles, col, row);
          this.drawExitDoor(ctx, x, y, time, true, 1, Math.floor(time / 40), ceiling);
          this.drawEditorBadge(ctx, x, y, 'RUN!', '#facc15');
        } else if (t === Tile.CEILING_SLAM) {
          this.drawBrick(ctx, x, y, col, row, 1, ALL_EXPOSED_EDGES);
          this.drawEditorBadge(ctx, x, y, 'SLAM↓', '#fb923c');
        } else if (t === Tile.DELAYED_SPIKE) {
          const dir = getDelayedSpikeDir(tiles, col, row);
          this.drawBrick(ctx, x, y, col, row, 1, ALL_EXPOSED_EDGES);
          this.drawEditorBadge(ctx, x, y, dir === 'down' ? 'POP↓' : 'POP↑', '#f87171');
        } else if (t === Tile.GRAVITY_FLIP) {
          const fDir = flipDirs.get(idx) ?? 'up';
          const isDown = fDir === 'down';
          ctx.save();
          ctx.fillStyle = isDown ? 'rgba(99, 102, 241, 0.16)' : 'rgba(14, 165, 233, 0.16)';
          ctx.strokeStyle = isDown ? '#4f46e5' : '#0284c7';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.restore();
          this.drawEditorBadge(ctx, x, y, isDown ? 'FLIP↓' : 'FLIP↑', isDown ? '#a5b4fc' : '#38bdf8');
        } else if (t === Tile.TROLL_SPRING) {
          this.drawTrollSpring(
            ctx,
            { col, row, triggered: false, bounceTicks: 0, launchDir: -1 },
            time,
          );
          this.drawEditorBadge(ctx, x, y, 'TROLL', '#f43f5e');
        } else if (t === Tile.CHECKPOINT) {
          this.drawCheckpoint(ctx, { col, row, activated: true, pulseTicks: 0 }, time);
          this.drawEditorBadge(ctx, x, y, 'SAVE', '#22c55e');
        } else if (t === Tile.POP_WALL) {
          ctx.save();
          ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
          ctx.strokeStyle = '#eab308';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.restore();
          this.drawEditorBadge(ctx, x, y, 'KAIZO', '#facc15');
        } else if (t === Tile.FAKE_EXIT) {
          const ceiling = isDoorCeilingMounted(tiles, col, row);
          this.drawExitDoor(ctx, x, y, time, false, 1, 0, ceiling);
          this.drawEditorBadge(ctx, x, y, 'FAKE!', '#ef4444');
        } else if (t === Tile.SIDE_SPIKE) {
          this.drawBrick(ctx, x, y, col, row, 1, ALL_EXPOSED_EDGES);
          this.drawEditorBadge(ctx, x, y, 'DART', '#fb7185');
        } else if (t === Tile.REVERSE_CONTROLS) {
          ctx.save();
          ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
          ctx.strokeStyle = '#06b6d4';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
          ctx.restore();
          this.drawEditorBadge(ctx, x, y, 'SWAP⇄', '#22d3ee');
        }
      }
    }

    // Draw faint dashed trajectory/zone previews for all placed Anvil, Run Door & Grav Flip traps!
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const idx = tileIndex(col, row);
        const t = tiles[idx];
        if (t === Tile.CEILING_SLAM || t === Tile.RUNNING_EXIT || t === Tile.GRAVITY_FLIP) {
          this.drawEditorTrapPreview(ctx, tiles, col, row, t, false, time, flipDirs.get(idx));
        }
      }
    }

    if (hover && hover.col >= 0 && hover.col < GRID_COLS && hover.row >= 0 && hover.row < GRID_ROWS) {
      if (
        selectedTile === Tile.CEILING_SLAM ||
        selectedTile === Tile.RUNNING_EXIT ||
        selectedTile === Tile.GRAVITY_FLIP
      ) {
        const hIdx = tileIndex(hover.col, hover.row);
        if (tiles[hIdx] !== selectedTile) {
          this.drawEditorTrapPreview(
            ctx,
            tiles,
            hover.col,
            hover.row,
            selectedTile,
            true,
            time,
            flipDirs.get(hIdx),
          );
        }
      }

      const hx = hover.col * TILE_SIZE;
      const hy = hover.row * TILE_SIZE;
      ctx.save();
      ctx.strokeStyle = selectedTile === Tile.EMPTY ? '#dc2626' : '#f95738';
      ctx.lineWidth = 3;
      ctx.strokeRect(hx + 2, hy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.fillStyle =
        selectedTile === Tile.EMPTY ? 'rgba(220,38,38,0.12)' : 'rgba(249,87,56,0.14)';
      ctx.fillRect(hx + 2, hy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.restore();
    }
  }

  private drawEditorTrapPreview(
    ctx: CanvasRenderingContext2D,
    tiles: readonly TileType[],
    col: number,
    row: number,
    tile: TileType,
    isHover: boolean,
    time: number,
    flipDir: 'up' | 'down' = 'up',
  ): void {
    const cx = col * TILE_SIZE + TILE_SIZE * 0.5;
    const cy = row * TILE_SIZE + TILE_SIZE * 0.5;
    const dashOffset = -(time * 0.025) % 12;
    const alpha = isHover ? 0.5 : 0.72;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    if (tile === Tile.CEILING_SLAM) {
      let endY = (GRID_ROWS - 1) * TILE_SIZE;
      for (let r = row + 1; r < GRID_ROWS; r++) {
        const below = tiles[tileIndex(col, r)];
        if (below === Tile.SOLID || below === Tile.DELAYED_SPIKE || below === Tile.GHOST_FLOOR) {
          endY = r * TILE_SIZE;
          break;
        }
      }
      const startY = (row + 1) * TILE_SIZE + 2;
      if (endY > startY + 8) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.07)';
        ctx.fillRect(col * TILE_SIZE + 8, startY, TILE_SIZE - 16, endY - startY);

        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = dashOffset;
        ctx.beginPath();
        ctx.moveTo(cx, startY);
        ctx.lineTo(cx, endY - 7);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(cx, endY - 2);
        ctx.lineTo(cx - 6, endY - 11);
        ctx.lineTo(cx + 6, endY - 11);
        ctx.closePath();
        ctx.fill();
      }
    } else if (tile === Tile.GRAVITY_FLIP) {
      if (flipDir === 'up') {
        // Odd flip (1st, 3rd...): launches character UP to the ceiling!
        let topY = TILE_SIZE;
        for (let r = row - 1; r >= 0; r--) {
          const above = tiles[tileIndex(col, r)];
          if (above === Tile.SOLID || above === Tile.DELAYED_SPIKE || above === Tile.CEILING_SLAM) {
            topY = (r + 1) * TILE_SIZE;
            break;
          }
        }
        const startY = row * TILE_SIZE - 2;
        if (startY > topY + 8) {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
          ctx.fillRect(col * TILE_SIZE + 10, topY, TILE_SIZE - 20, startY - topY);

          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = dashOffset;
          ctx.beginPath();
          ctx.moveTo(cx, startY);
          ctx.lineTo(cx, topY + 7);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#0284c7';
          ctx.beginPath();
          ctx.moveTo(cx, topY + 2);
          ctx.lineTo(cx - 6, topY + 11);
          ctx.lineTo(cx + 6, topY + 11);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Even flip (2nd, 4th...): reverses previous flip and launches character DOWN to the floor!
        let bottomY = (GRID_ROWS - 1) * TILE_SIZE;
        for (let r = row + 1; r < GRID_ROWS; r++) {
          const below = tiles[tileIndex(col, r)];
          if (below === Tile.SOLID || below === Tile.DELAYED_SPIKE || below === Tile.GHOST_FLOOR) {
            bottomY = r * TILE_SIZE;
            break;
          }
        }
        const startY = (row + 1) * TILE_SIZE + 2;
        if (bottomY > startY + 8) {
          ctx.fillStyle = 'rgba(99, 102, 241, 0.08)';
          ctx.fillRect(col * TILE_SIZE + 10, startY, TILE_SIZE - 20, bottomY - startY);

          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = dashOffset;
          ctx.beginPath();
          ctx.moveTo(cx, startY);
          ctx.lineTo(cx, bottomY - 7);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#4f46e5';
          ctx.beginPath();
          ctx.moveTo(cx, bottomY - 2);
          ctx.lineTo(cx - 6, bottomY - 11);
          ctx.lineTo(cx + 6, bottomY - 11);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (tile === Tile.RUNNING_EXIT) {
      // Sprint direction arrow preview showing where the Running Door bolts (assuming player approaches from Start!)
      let startCol = 1;
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          if (tiles[tileIndex(c, r)] === Tile.START) startCol = c;
        }
      }
      const awayDir = startCol <= col ? 1 : -1;
      const overDir = -awayDir;
      const ceiling = isDoorCeilingMounted(tiles, col, row);

      let targetCol = col;
      if (ceiling) {
        for (const delta of [1, 2, -1, -2]) {
          const c = col + awayDir * delta;
          if (c >= 1 && c <= GRID_COLS - 2) {
            const t = tiles[tileIndex(c, row)];
            const above = tiles[tileIndex(c, row - 1)];
            if ((t === Tile.EMPTY || t === Tile.START) && (above === Tile.SOLID || above === Tile.DELAYED_SPIKE)) {
              targetCol = c;
              break;
            }
          }
        }
      } else {
        const isSafe = (c: number) => {
          if (c < 1 || c > GRID_COLS - 2 || row + 1 >= GRID_ROWS) return false;
          const t = tiles[tileIndex(c, row)];
          const below = tiles[tileIndex(c, row + 1)];
          return (
            (t === Tile.EMPTY || t === Tile.START || t === Tile.GRAVITY_FLIP) &&
            (below === Tile.SOLID || below === Tile.DELAYED_SPIKE)
          );
        };
        for (const dist of [4, 3]) {
          if (isSafe(col + awayDir * dist)) {
            targetCol = col + awayDir * dist;
            break;
          }
        }
        if (targetCol === col) {
          for (const dist of [8, 7, 6, 5, 4, 3, 2, 1]) {
            if (isSafe(col + overDir * dist)) {
              targetCol = col + overDir * dist;
              break;
            }
          }
        }
      }

      if (targetCol !== col) {
        const tx = targetCol * TILE_SIZE + TILE_SIZE * 0.5;
        const dirSign = Math.sign(tx - cx);
        const startX = cx + dirSign * 16;
        const endX = tx - dirSign * 10;
        const midX = (startX + endX) * 0.5;
        const arcLift = ceiling ? 18 : -24;

        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.lineDashOffset = dashOffset;
        ctx.beginPath();
        ctx.moveTo(startX, cy);
        ctx.quadraticCurveTo(midX, cy + arcLift, endX, cy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Arrowhead pointing to landing tile
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(tx - dirSign * 4, cy);
        ctx.lineTo(tx - dirSign * 14, cy - 6);
        ctx.lineTo(tx - dirSign * 14, cy + 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawEditorBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    label: string,
    color: string,
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(23, 18, 15, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + TILE_SIZE - 18, TILE_SIZE - 6, 14, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = '800 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + TILE_SIZE * 0.5, y + TILE_SIZE - 11);
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, renderAlpha = 1): void {
    ctx.save();
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      const px = pt.prevX + (pt.x - pt.prevX) * renderAlpha;
      const py = pt.prevY + (pt.y - pt.prevY) * renderAlpha;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(px - pt.size * 0.5, py - pt.size * 0.5, pt.size, pt.size);
      if (pt.gib) {
        ctx.strokeStyle = this.palette.ink;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px - pt.size * 0.5, py - pt.size * 0.5, pt.size, pt.size);
      }
    }
    ctx.restore();
  }

  private drawPops(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = '800 14px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of this.pops) {
      const alpha = Math.max(0, 1 - Math.pow(pop.life / pop.maxLife, 2));
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  private drawFailReelCaption(ctx: CanvasRenderingContext2D, caption: string): void {
    ctx.save();
    ctx.font = '800 13px "JetBrains Mono", monospace';
    const textW = ctx.measureText(caption).width;
    const pillW = Math.min(WORLD_WIDTH - 24, textW + 28);
    const px = (WORLD_WIDTH - pillW) * 0.5;
    const py = 12;

    ctx.fillStyle = 'rgba(24, 19, 16, 0.9)';
    ctx.strokeStyle = '#f95738';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, 30, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, WORLD_WIDTH * 0.5, py + 15.5);
    ctx.restore();
  }

  private drawOnboardingCue(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    cue: OnboardingCueOptions,
    time: number,
    camX = 0,
  ): void {
    const bob = Math.sin(time * 0.0055) * 3.5;

    // 1. Controls badge floating above the player until first movement
    const p = sim.player;
    const pcx = p.x + p.w * 0.5;
    const pTop = p.y - 16 + bob;
    const moveText = !cue.isTouch
      ? '← → MOVE  •  SPACE JUMP'
      : '◀ ▶ MOVE  •  JUMP';

    ctx.save();
    ctx.font = '800 11px "JetBrains Mono", monospace';
    const mw = ctx.measureText(moveText).width + 20;
    const mx = Math.max(
      camX + TILE_SIZE + 6,
      Math.min(camX + WORLD_WIDTH - TILE_SIZE - mw - 6, pcx - mw * 0.35),
    );
    const my = Math.max(TILE_SIZE + 8, pTop - 26);

    ctx.fillStyle = 'rgba(24, 19, 16, 0.9)';
    ctx.strokeStyle = '#f95738';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, 24, 7);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle down toward player
    const tipX = Math.max(mx + 12, Math.min(mx + mw - 12, pcx));
    ctx.fillStyle = '#f95738';
    ctx.beginPath();
    ctx.moveTo(tipX, my + 29);
    ctx.lineTo(tipX - 5, my + 24);
    ctx.lineTo(tipX + 5, my + 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(moveText, mx + mw * 0.5, my + 12.5);

    // 2. Bouncing GOAL ↓ tag above the room's Exit door (spoiler-free, only if visible in viewport)
    let goalCol = -1;
    let goalRow = -1;
    for (let r = 0; r < sim.rows; r++) {
      for (let c = 0; c < sim.cols; c++) {
        const t = sim.tiles[tileIndex(c, r, sim.cols)];
        if (t === Tile.EXIT || t === Tile.RUNNING_EXIT) {
          goalCol = c;
          goalRow = r;
          break;
        }
      }
      if (goalCol >= 0) break;
    }

    if (goalCol >= 0) {
      const gx = goalCol * TILE_SIZE + TILE_SIZE * 0.5;
      if (gx >= camX && gx <= camX + WORLD_WIDTH) {
        const gy = Math.max(TILE_SIZE + 10, goalRow * TILE_SIZE - 28 - bob);
        const goalText = 'GOAL ↓';
        const gw = ctx.measureText(goalText).width + 18;
        const boxX = Math.max(
          camX + TILE_SIZE + 6,
          Math.min(camX + WORLD_WIDTH - TILE_SIZE - gw - 6, gx - gw * 0.5),
        );

        ctx.fillStyle = 'rgba(20, 83, 45, 0.92)';
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(boxX, gy, gw, 22, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#dcfce7';
        ctx.fillText(goalText, boxX + gw * 0.5, gy + 11.5);
      }
    }

    ctx.restore();
  }
}
