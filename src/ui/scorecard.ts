import {
  GRID_COLS,
  GRID_ROWS,
  TILE_SIZE,
  Tile,
  type DeathCause,
  type DeathSplat,
  type TileType,
} from '../engine/types.ts';
import { getStaticSpikeDir, tileIndex } from '../engine/simulation.ts';

export interface ScorecardData {
  roomName: string;
  subtitle?: string;
  code?: string;
  levelId?: string;
  cols: number;
  rows: number;
  tiles: readonly TileType[];
  splats: readonly DeathSplat[];
  clearTicks: number;
  deaths: number;
  nemesisTrap?: string | null;
  shareLabel: string;
  badgeText?: string;
  headline?: string;
}

const CAUSE_LABELS: Record<DeathCause, string> = {
  anvil: 'Ceiling Slam',
  delayed_spike: 'Pop Spike',
  spike: 'Spikes',
  dart: 'Wall Dart',
  crush: 'Wall Crusher',
  fake_exit: 'Fake Exit',
  shrink_ring: 'Spike Ring',
  size_crush: 'Size Ray Squish',
  shadow: 'Shadow Clone',
  curling_block: 'Curling Block',
  watcher_doll: 'Peek-a-Boo Doll',
  hud_drop: 'Falling HUD',
  pit: 'Ghost Pit',
  void: 'Sky Void',
};

export function formatDeathCauseLabel(cause: DeathCause): string {
  return CAUSE_LABELS[cause] ?? 'Trap';
}

export function computeRoomNemesisTrap(
  causeCounts: Partial<Record<DeathCause, number>>,
): string | null {
  let topCause: DeathCause | null = null;
  let topCount = 0;
  for (const [cause, count] of Object.entries(causeCounts) as Array<[DeathCause, number | undefined]>) {
    if ((count ?? 0) > topCount) {
      topCount = count ?? 0;
      topCause = cause;
    }
  }
  if (!topCause || topCount <= 0) return null;
  return `${formatDeathCauseLabel(topCause)} (${topCount}×)`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Draws a spoiler-free disguised room preview inside the scorecard frame,
 * overlaid with crimson death splat dots where the player fell!
 */
function drawRoomPreview(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  data: ScorecardData,
): void {
  const cols = Math.max(GRID_COLS, data.cols);
  const rows = Math.max(GRID_ROWS, data.rows);
  // Show a crisp framed window (up to 22 cols for wide levels so bricks stay chunky and readable)
  const visibleCols = Math.min(cols, 22);
  const scale = Math.min(w / visibleCols, h / rows);
  const drawW = visibleCols * scale;
  const drawH = rows * scale;
  const ox = x + (w - drawW) * 0.5;
  const oy = y + (h - drawH) * 0.5;

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = '#f3e9d7';
  ctx.fill();
  ctx.clip();

  // Subtle parchment background grid dots
  ctx.fillStyle = 'rgba(74, 59, 52, 0.08)';
  for (let gx = ox + scale * 0.5; gx < ox + drawW; gx += scale) {
    for (let gy = oy + scale * 0.5; gy < oy + drawH; gy += scale) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < visibleCols; c++) {
      const t = data.tiles[tileIndex(c, r, cols)] ?? Tile.EMPTY;
      const tx = ox + c * scale;
      const ty = oy + r * scale;

      // Disguise solid-brick traps seamlessly (never spoil hidden traps on the share card!)
      const isDisguisedBrick =
        t === Tile.SOLID ||
        t === Tile.GHOST_FLOOR ||
        t === Tile.CEILING_SLAM ||
        t === Tile.DELAYED_SPIKE ||
        t === Tile.SIDE_SPIKE;

      if (isDisguisedBrick) {
        ctx.fillStyle = '#4a3b34';
        ctx.fillRect(tx, ty, scale + 0.6, scale + 0.6);
        ctx.fillStyle = '#362a25';
        ctx.fillRect(tx, ty + scale * 0.5, scale + 0.6, 2);
        ctx.fillStyle = '#645047';
        ctx.fillRect(tx, ty, scale + 0.6, Math.max(2, scale * 0.1));
      } else if (t === Tile.START) {
        ctx.fillStyle = '#f95738';
        ctx.strokeStyle = '#1d1714';
        ctx.lineWidth = 2.5;
        drawRoundedRect(ctx, tx + scale * 0.22, ty + scale * 0.25, scale * 0.56, scale * 0.72, 6);
        ctx.fill();
        ctx.stroke();
      } else if (t === Tile.EXIT || t === Tile.RUNNING_EXIT || t === Tile.FAKE_EXIT) {
        ctx.fillStyle = '#16a34a';
        ctx.strokeStyle = '#1d1714';
        ctx.lineWidth = 2.5;
        drawRoundedRect(ctx, tx + scale * 0.18, ty + scale * 0.1, scale * 0.64, scale * 0.88, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(tx + scale * 0.66, ty + scale * 0.58, Math.max(2.5, scale * 0.08), 0, Math.PI * 2);
        ctx.fill();
      } else if (t === Tile.SPIKE) {
        // Hide spikes directly beneath an intact Ghost Floor just like in Play Mode
        const above = r > 0 ? data.tiles[tileIndex(c, r - 1, cols)] : Tile.EMPTY;
        if (above === Tile.GHOST_FLOOR) {
          ctx.fillStyle = '#4a3b34';
          ctx.fillRect(tx, ty, scale + 0.6, scale + 0.6);
        } else {
          const dir = getStaticSpikeDir(data.tiles, c, r, cols, rows);
          ctx.fillStyle = '#dc2626';
          ctx.strokeStyle = '#1d1714';
          ctx.lineWidth = 1.8;
          for (let s = 0; s < 2; s++) {
            const sx = tx + s * (scale * 0.5);
            ctx.beginPath();
            if (dir === 'down') {
              ctx.moveTo(sx + 1, ty);
              ctx.lineTo(sx + scale * 0.25, ty + scale * 0.78);
              ctx.lineTo(sx + scale * 0.5 - 1, ty);
            } else {
              ctx.moveTo(sx + 1, ty + scale);
              ctx.lineTo(sx + scale * 0.25, ty + scale * 0.22);
              ctx.lineTo(sx + scale * 0.5 - 1, ty + scale);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (t === Tile.CHECKPOINT || t === Tile.TROLL_SPRING) {
        ctx.fillStyle = '#14b8a6';
        ctx.strokeStyle = '#1d1714';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx + scale * 0.36, ty + scale * 0.22);
        ctx.lineTo(tx + scale * 0.82, ty + scale * 0.38);
        ctx.lineTo(tx + scale * 0.36, ty + scale * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tx + scale * 0.36, ty + scale * 0.2);
        ctx.lineTo(tx + scale * 0.36, ty + scale * 0.92);
        ctx.stroke();
      }
    }
  }

  // Crimson death-splat dots marking where the player died!
  const worldVisibleW = visibleCols * TILE_SIZE;
  const worldH = rows * TILE_SIZE;
  for (const splat of data.splats) {
    if (splat.x < 0 || splat.x > worldVisibleW) continue;
    const sx = ox + (splat.x / worldVisibleW) * drawW;
    const sy = oy + (splat.y / worldH) * drawH;
    const rad = Math.max(6, Math.min(13, (splat.radius / TILE_SIZE) * scale * 1.15));
    ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();

  // Crisp brutalist frame outline
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.strokeStyle = '#1d1714';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

/**
 * Pure procedural zero-asset 1080×1350 (4:5) Rage Scorecard PNG generator
 * designed for crisp WhatsApp / Discord / X / Instagram sharing.
 */
export async function renderRageScorecardPng(data: ScorecardData): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas scorecard rendering requires a browser DOM environment.');
  }
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');

  const isGoldSkull = data.deaths === 0;
  const secs = (Math.max(0, data.clearTicks) / 60).toFixed(2);
  const nemesisText = data.nemesisTrap ?? (isGoldSkull ? 'Untouched ✨' : 'Gravity');

  // 1. Dark espresso outer backdrop
  ctx.fillStyle = '#1b1613';
  ctx.fillRect(0, 0, W, H);

  // Subtle diagonal stripes on outer frame
  ctx.save();
  ctx.strokeStyle = 'rgba(249, 87, 56, 0.08)';
  ctx.lineWidth = 18;
  for (let i = -H; i < W + H; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - H, H);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Warm cream inner brutalist poster card
  const pad = 44;
  drawRoundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 36);
  ctx.fillStyle = '#f3e9d7';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1d1714';
  ctx.stroke();

  // 3. Top Header Row: Iconic RIGGED Mascot + Brand Stamp + Badge Pill
  ctx.save();
  ctx.translate(92, 92);
  ctx.rotate(-0.025);
  drawRoundedRect(ctx, 0, 0, 310, 86, 18);
  ctx.fillStyle = '#f95738';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1d1714';
  ctx.stroke();

  // Mini RIGGED player mascot icon inside brand stamp (O_O panic on high deaths, crown on 0 deaths!)
  drawRoundedRect(ctx, 18, 17, 50, 52, 10);
  ctx.fillStyle = '#fff3e2';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#1d1714';
  ctx.stroke();
  if (isGoldSkull) {
    // Golden crown above mascot
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(24, 17);
    ctx.lineTo(28, 4);
    ctx.lineTo(36, 12);
    ctx.lineTo(43, 2);
    ctx.lineTo(50, 12);
    ctx.lineTo(58, 4);
    ctx.lineTo(62, 17);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.fillStyle = '#1d1714';
  if (data.deaths >= 5) {
    // O_O panic eyes
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(34, 40, 6.5, 0, Math.PI * 2);
    ctx.arc(52, 40, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(34, 40, 2.2, 0, Math.PI * 2);
    ctx.arc(52, 40, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(30, 34, 7, 11);
    ctx.fillRect(49, 34, 7, 11);
  }
  ctx.fillRect(37, 54, 12, 3.5);

  ctx.fillStyle = '#1d1714';
  ctx.font = '800 50px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('RIGGED', 86, 46);
  ctx.restore();

  const pillLabel =
    data.badgeText ??
    (isGoldSkull ? '🏆 GOLD SKULL CLEAR' : data.code ? `#${data.code}` : '💀 RAGE SCORECARD');
  ctx.save();
  ctx.font = '800 28px "JetBrains Mono", monospace';
  const pillW = Math.max(250, ctx.measureText(pillLabel).width + 54);
  const pillX = W - 92 - pillW;
  drawRoundedRect(ctx, pillX, 102, pillW, 64, 999);
  ctx.fillStyle = isGoldSkull ? '#f59e0b' : '#1d1714';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1d1714';
  ctx.stroke();
  ctx.fillStyle = isGoldSkull ? '#1d1714' : '#fde68a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillLabel, pillX + pillW * 0.5, 135);
  ctx.restore();

  // 4. Room Name + Subtitle
  ctx.save();
  ctx.fillStyle = '#1d1714';
  ctx.font = '900 62px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleLine = data.code && !data.roomName.includes(data.code)
    ? `${data.roomName}  #${data.code}`
    : data.roomName;
  ctx.fillText(titleLine.slice(0, 26), 92, 214);

  ctx.fillStyle = '#6b5a4e';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  const sub =
    data.subtitle?.trim() ||
    (isGoldSkull ? 'Zero deaths. Pure muscle memory.' : 'Trust nothing.');
  ctx.fillText(sub.slice(0, 44), 92, 290);
  ctx.restore();

  // 5. Centerpiece Disguised Room Snapshot + Death Splats
  drawRoomPreview(ctx, 92, 356, W - 184, 520, data);

  // 6. 3-Column Bold Stats Grid (TIME / DEATHS / NEMESIS TRAP)
  const statY = 910;
  const statH = 190;
  const gap = 22;
  const colW = (W - 184 - gap * 2) / 3;
  const stats = [
    { label: 'TIME', value: `${secs}s`, accent: '#16a34a' },
    {
      label: 'DEATHS',
      value: isGoldSkull ? '0 🏆' : `${data.deaths} 💀`,
      accent: isGoldSkull ? '#d97706' : '#dc2626',
    },
    { label: 'NEMESIS TRAP', value: nemesisText, accent: '#7c3aed' },
  ];

  stats.forEach((st, idx) => {
    const sx = 92 + idx * (colW + gap);
    ctx.save();
    drawRoundedRect(ctx, sx, statY, colW, statH, 22);
    ctx.fillStyle = '#fff9ef';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1d1714';
    ctx.stroke();

    // Top accent bar
    drawRoundedRect(ctx, sx + 18, statY + 18, colW - 36, 10, 5);
    ctx.fillStyle = st.accent;
    ctx.fill();

    ctx.fillStyle = '#6b5a4e';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(st.label, sx + colW * 0.5, statY + 46);

    ctx.fillStyle = '#1d1714';
    const fontSize = st.value.length > 14 ? 26 : st.value.length > 9 ? 34 : 46;
    ctx.font = `900 ${fontSize}px "Space Grotesk", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(st.value.slice(0, 20), sx + colW * 0.5, statY + 128);
    ctx.restore();
  });

  // 7. Footer CTA + Marketing Brand Strip
  const footY = 1126;
  const footH = 148;
  ctx.save();
  drawRoundedRect(ctx, 92, footY, W - 184, footH, 24);
  ctx.fillStyle = '#1d1714';
  ctx.fill();

  ctx.fillStyle = '#f95738';
  ctx.font = '900 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(data.headline ?? "BET YOU CAN'T BEAT THIS", W * 0.5, footY + 18);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  const cleanShare = data.shareLabel.replace(/^https?:\/\//, '').slice(0, 48);
  ctx.fillText(cleanShare, W * 0.5, footY + 68);

  ctx.fillStyle = '#a89a8c';
  ctx.font = '800 18px "JetBrains Mono", monospace';
  ctx.fillText('PLAY FREE AT PLAYRIGGED.WEB.APP • ANDROID & WEB', W * 0.5, footY + 108);
  ctx.restore();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode Rage Scorecard PNG'));
      },
      'image/png',
    );
  });
}
