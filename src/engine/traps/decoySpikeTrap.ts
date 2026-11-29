import { TILE_SIZE, type DecoySpikeDef, type SimEvent, type SpikeDir } from '../types.ts';

// ============================================================================
// LIAR SPIKES (DECOY_SPIKE)
// - Pixel-for-pixel identical to static SPIKE until approached (70px / 1.45 tiles)
// - Squishes flat with a rubbery squeak ("JUST KIDDING!!" / "SAFE ✓")
// - Optional Devil-Pack `rearmTicks > 0` pops back tall & lethal ("TOO SLOW!")
// - 100% deterministic 60Hz simulation, replay-safe, checkpoint-safe
// ============================================================================

export type DecoySpikePhase = 'disguised' | 'squishing' | 'flat' | 'rearmed';

export interface DecoySpikeState {
  id: string;
  col: number;
  row: number;
  dir: SpikeDir;
  phase: DecoySpikePhase;
  squishProgress: number; // 0 -> 1 over 7 ticks
  flatTicks: number;
  rearmTicks: number; // 0 = stays safe forever
  rearmGlintTicks: number;
  firstRevealAnnounced: boolean;
  showSafePill: boolean;
}

export function createDecoySpikeStates(
  defs: readonly DecoySpikeDef[] | undefined,
  resolveDir: (col: number, row: number) => SpikeDir,
): DecoySpikeState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d, idx) => ({
    id: d.id ?? `decoy_${idx}_${d.col}_${d.row}`,
    col: d.col,
    row: d.row,
    dir: d.dir ?? resolveDir(d.col, d.row),
    phase: 'disguised',
    squishProgress: 0,
    flatTicks: 0,
    rearmTicks: Math.max(0, d.rearmTicks ?? 0),
    rearmGlintTicks: 0,
    firstRevealAnnounced: false,
    showSafePill: false,
  }));
}

export function hasSquishedDecoySpike(decoys: readonly DecoySpikeState[]): boolean {
  for (const ds of decoys) {
    if (ds.phase === 'squishing' || ds.phase === 'flat') return true;
  }
  return false;
}

/**
 * Steps all Decoy Spikes by 1 deterministic 60Hz tick.
 */
export function stepDecoySpikes(params: {
  decoys: DecoySpikeState[];
  hasMoved: boolean;
  px: number;
  py: number;
  pw: number;
  ph: number;
  events: SimEvent[];
}): void {
  const { decoys, hasMoved, px, py, pw, ph, events } = params;
  if (decoys.length === 0 || !hasMoved) return;

  let anyAnnounced = decoys.some((d) => d.firstRevealAnnounced);

  const triggerDecoy = (ds: DecoySpikeState) => {
    if (ds.phase !== 'disguised') return;
    ds.phase = 'squishing';
    ds.squishProgress = 0;
    const isFirstInRoom = !anyAnnounced;
    if (isFirstInRoom) {
      ds.firstRevealAnnounced = true;
      ds.showSafePill = true;
      anyAnnounced = true;
    }
    events.push({
      type: 'decoy_squish',
      col: ds.col,
      row: ds.row,
      x: ds.col * TILE_SIZE + TILE_SIZE * 0.5,
      y: ds.row * TILE_SIZE + TILE_SIZE * 0.5,
      isFirstInRoom,
    });
  };

  for (const ds of decoys) {
    const scx = ds.col * TILE_SIZE + TILE_SIZE * 0.5;
    const scy = ds.row * TILE_SIZE + TILE_SIZE * 0.5;

    if (ds.phase === 'disguised') {
          // Tight "just-about-to-touch" AABB (~3px outside real static SPIKE hitbox) so players CANNOT bait/probe from safety!
          let sx: number;
          let sy: number;
          let sw: number;
          let sh: number;
          if (ds.dir === 'up') {
            sx = ds.col * TILE_SIZE + 5;
            sy = (ds.row + 1) * TILE_SIZE - 24;
            sw = TILE_SIZE - 10;
            sh = 24;
          } else if (ds.dir === 'down') {
            sx = ds.col * TILE_SIZE + 5;
            sy = ds.row * TILE_SIZE;
            sw = TILE_SIZE - 10;
            sh = 24;
          } else if (ds.dir === 'left') {
            sx = (ds.col + 1) * TILE_SIZE - 24;
            sy = ds.row * TILE_SIZE + 5;
            sw = 24;
            sh = TILE_SIZE - 10;
          } else {
            sx = ds.col * TILE_SIZE;
            sy = ds.row * TILE_SIZE + 5;
            sw = 24;
            sh = TILE_SIZE - 10;
          }
          const touching = px < sx + sw && px + pw > sx && py < sy + sh && py + ph > sy;
          if (touching) {
            triggerDecoy(ds);
            // If part of a vertical wall-spike curtain, chain-squish adjacent vertical wall neighbors in the same column!
            if (ds.dir === 'left' || ds.dir === 'right') {
              for (const other of decoys) {
                if (
                  other.phase === 'disguised' &&
                  other.col === ds.col &&
                  other.dir === ds.dir &&
                  Math.abs(other.row - ds.row) === 1
                ) {
                  triggerDecoy(other);
                }
              }
            }
          }
        } else if (ds.phase === 'squishing') {
          ds.squishProgress = Math.min(1, ds.squishProgress + 1 / 5);
          if (ds.squishProgress >= 1) {
            ds.phase = 'flat';
            ds.flatTicks = 0;
          }
        } else if (ds.phase === 'flat' && ds.rearmTicks > 0) {
          ds.flatTicks++;
          const cellX = ds.col * TILE_SIZE;
          const cellY = ds.row * TILE_SIZE;
          const playerOverlapping =
            px < cellX + TILE_SIZE &&
            px + pw > cellX &&
            py < cellY + TILE_SIZE &&
            py + ph > cellY;

          // 8-tick metallic glint warning right before rearming!
          if (ds.flatTicks >= ds.rearmTicks - 8 && ds.flatTicks < ds.rearmTicks) {
            ds.rearmGlintTicks = ds.rearmTicks - ds.flatTicks;
          } else if (ds.flatTicks >= ds.rearmTicks && !playerOverlapping) {
            ds.phase = 'rearmed';
            ds.rearmGlintTicks = 0;
            ds.squishProgress = 0;
            events.push({
              type: 'decoy_rearm',
              col: ds.col,
              row: ds.row,
              x: scx,
              y: scy,
            });
          }
        }
      }
    }
