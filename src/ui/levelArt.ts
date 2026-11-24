import type { RoomData } from '../engine/types.ts';

/**
 * Pure zero-asset studio vector illustrations for all 24 RIGGED campaign levels.
 * Matches the chunky #1d1714-outlined aesthetic of the Sprinting Exit Door icon.
 * Spoiler-free: each vignette captures the deadpan gag of the level title without
 * revealing exact hidden tile positions.
 */

type HeroMood =
  | 'happy'
  | 'panic'
  | 'sweat'
  | 'dizzy'
  | 'determined'
  | 'suspicious'
  | 'closed'
  | 'ghost';

interface HeroOpts {
  size?: number;
  rotate?: number;
  mood?: HeroMood;
  lookX?: number;
  lookY?: number;
  headband?: boolean;
  upsideDown?: boolean;
}

function hero(cx: number, cy: number, opts: HeroOpts = {}): string {
  const s = opts.size ?? 54;
  const r = Math.round(s * 0.22);
  const rot = opts.rotate ?? 0;
  const mood = opts.mood ?? 'happy';
  const lx = opts.lookX ?? 2;
  const ly = opts.lookY ?? 0;
  const isGhost = mood === 'ghost';
  const fill = isGhost ? 'rgba(56, 189, 248, 0.72)' : '#f95738';
  const stroke = isGhost ? '#0c4a6e' : '#1d1714';
  const flipY = opts.upsideDown ? -1 : 1;

  let face = '';
  if (mood === 'panic') {
    face = `
      <circle cx="${-s * 0.17}" cy="${-s * 0.08}" r="${s * 0.145}" fill="#ffffff" stroke="${stroke}" stroke-width="3.2"/>
      <circle cx="${s * 0.17}" cy="${-s * 0.08}" r="${s * 0.145}" fill="#ffffff" stroke="${stroke}" stroke-width="3.2"/>
      <circle cx="${-s * 0.17 + lx}" cy="${-s * 0.08 + ly}" r="${s * 0.055}" fill="${stroke}"/>
      <circle cx="${s * 0.17 + lx}" cy="${-s * 0.08 + ly}" r="${s * 0.055}" fill="${stroke}"/>
      <ellipse cx="0" cy="${s * 0.21}" rx="${s * 0.095}" ry="${s * 0.12}" fill="${stroke}"/>
    `;
  } else if (mood === 'sweat') {
    face = `
      <circle cx="${-s * 0.17}" cy="${-s * 0.06}" r="${s * 0.135}" fill="#ffffff" stroke="${stroke}" stroke-width="3"/>
      <circle cx="${s * 0.17}" cy="${-s * 0.06}" r="${s * 0.135}" fill="#ffffff" stroke="${stroke}" stroke-width="3"/>
      <circle cx="${-s * 0.17 + lx}" cy="${-s * 0.06 + ly}" r="${s * 0.052}" fill="${stroke}"/>
      <circle cx="${s * 0.17 + lx}" cy="${-s * 0.06 + ly}" r="${s * 0.052}" fill="${stroke}"/>
      <path d="M${-s * 0.14} ${s * 0.22} Q0 ${s * 0.14} ${s * 0.14} ${s * 0.22}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M${s * 0.36} ${-s * 0.28} Q${s * 0.44} ${-s * 0.14} ${s * 0.36} ${-s * 0.08} Q${s * 0.28} ${-s * 0.14} ${s * 0.36} ${-s * 0.28} Z" fill="#38bdf8" stroke="#1d1714" stroke-width="2"/>
    `;
  } else if (mood === 'dizzy') {
    face = `
      <path d="M${-s * 0.26} ${-s * 0.16} L${-s * 0.08} ${s * 0.02} M${-s * 0.08} ${-s * 0.16} L${-s * 0.26} ${s * 0.02}" stroke="${stroke}" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M${s * 0.08} ${-s * 0.16} L${s * 0.26} ${s * 0.02} M${s * 0.26} ${-s * 0.16} L${s * 0.08} ${s * 0.02}" stroke="${stroke}" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M${-s * 0.14} ${s * 0.22} Q${-s * 0.05} ${s * 0.14} 0 ${s * 0.21} Q${s * 0.06} ${s * 0.28} ${s * 0.15} ${s * 0.19}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>
    `;
  } else if (mood === 'determined') {
    face = `
      <circle cx="${-s * 0.17}" cy="${-s * 0.02}" r="${s * 0.12}" fill="#ffffff" stroke="${stroke}" stroke-width="3"/>
      <circle cx="${s * 0.17}" cy="${-s * 0.02}" r="${s * 0.12}" fill="#ffffff" stroke="${stroke}" stroke-width="3"/>
      <circle cx="${-s * 0.17 + lx}" cy="${-s * 0.02}" r="${s * 0.05}" fill="${stroke}"/>
      <circle cx="${s * 0.17 + lx}" cy="${-s * 0.02}" r="${s * 0.05}" fill="${stroke}"/>
      <path d="M${-s * 0.3} ${-s * 0.18} L${-s * 0.04} ${-s * 0.09}" stroke="${stroke}" stroke-width="4" stroke-linecap="round"/>
      <path d="M${s * 0.3} ${-s * 0.18} L${s * 0.04} ${-s * 0.09}" stroke="${stroke}" stroke-width="4" stroke-linecap="round"/>
      <path d="M${-s * 0.12} ${s * 0.22} H${s * 0.14}" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round"/>
    `;
  } else if (mood === 'suspicious') {
    face = `
      <rect x="${-s * 0.28}" y="${-s * 0.12}" width="${s * 0.22}" height="${s * 0.12}" rx="3" fill="#ffffff" stroke="${stroke}" stroke-width="2.6"/>
      <rect x="${s * 0.06}" y="${-s * 0.12}" width="${s * 0.22}" height="${s * 0.12}" rx="3" fill="#ffffff" stroke="${stroke}" stroke-width="2.6"/>
      <circle cx="${-s * 0.17 + lx}" cy="${-s * 0.06}" r="${s * 0.045}" fill="${stroke}"/>
      <circle cx="${s * 0.17 + lx}" cy="${-s * 0.06}" r="${s * 0.045}" fill="${stroke}"/>
      <line x1="${-s * 0.3}" y1="${-s * 0.14}" x2="${-s * 0.04}" y2="${-s * 0.14}" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="${s * 0.04}" y1="${-s * 0.14}" x2="${s * 0.3}" y2="${-s * 0.14}" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M${-s * 0.12} ${s * 0.21} Q0 ${s * 0.18} ${s * 0.14} ${s * 0.21}" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>
    `;
  } else if (mood === 'closed') {
    face = `
      <path d="M${-s * 0.26} ${-s * 0.04} Q${-s * 0.17} ${-s * 0.14} ${-s * 0.08} ${-s * 0.04}" fill="none" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M${s * 0.08} ${-s * 0.04} Q${s * 0.17} ${-s * 0.14} ${s * 0.26} ${-s * 0.04}" fill="none" stroke="${stroke}" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M${-s * 0.11} ${s * 0.18} Q0 ${s * 0.28} ${s * 0.11} ${s * 0.18}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>
    `;
  } else {
    // happy / ghost
    face = `
      <circle cx="${-s * 0.17}" cy="${-s * 0.06}" r="${s * 0.13}" fill="#ffffff" stroke="${stroke}" stroke-width="3"/>
      <circle cx="${s * 0.17}" cy="${-s * 0.06}" r="${s * 0.13}" fill="#ffffff" stroke="${stroke}" stroke-width="3"/>
      <circle cx="${-s * 0.17 + lx}" cy="${-s * 0.06 + ly}" r="${s * 0.052}" fill="${stroke}"/>
      <circle cx="${s * 0.17 + lx}" cy="${-s * 0.06 + ly}" r="${s * 0.052}" fill="${stroke}"/>
      <path d="M${-s * 0.13} ${s * 0.17} Q0 ${s * 0.29} ${s * 0.13} ${s * 0.17}" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>
    `;
  }

  const band = opts.headband
    ? `
      <rect x="${-s * 0.5}" y="${-s * 0.36}" width="${s}" height="${s * 0.14}" fill="#f8f2e8" stroke="#1d1714" stroke-width="2.6"/>
      <path d="M${-s * 0.5} ${-s * 0.3} L${-s * 0.78} ${-s * 0.38} L${-s * 0.7} ${-s * 0.22} Z" fill="#f8f2e8" stroke="#1d1714" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M${-s * 0.5} ${-s * 0.26} L${-s * 0.82} ${-s * 0.16} L${-s * 0.72} ${-s * 0.04} Z" fill="#f8f2e8" stroke="#1d1714" stroke-width="2.4" stroke-linejoin="round"/>
    `
    : '';

  return `
    <g transform="translate(${cx}, ${cy}) rotate(${rot}) scale(1, ${flipY})">
      <rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="4.4"/>
      <path d="M${-s * 0.34} ${-s * 0.36} H${s * 0.34}" stroke="rgba(255,255,255,0.34)" stroke-width="3.5" stroke-linecap="round"/>
      ${band}
      ${face}
    </g>
  `;
}

function exitDoor(
  x: number,
  y: number,
  opts: {
    scale?: number;
    rotate?: number;
    running?: boolean;
    evil?: boolean;
    golden?: boolean;
    cracked?: boolean;
  } = {},
): string {
  const sc = opts.scale ?? 1;
  const rot = opts.rotate ?? 0;
  const outer = opts.golden ? '#92400e' : '#14532d';
  const inner = opts.golden ? '#f59e0b' : '#16a34a';
  const knob = opts.golden ? '#fef9c3' : '#fde047';

  const limbs = opts.running
    ? `
      <path d="M18 68 L2 88 L-6 84" fill="none" stroke="#1d1714" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M40 68 L54 84 L64 79" fill="none" stroke="#1d1714" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M4 42 L-10 36" fill="none" stroke="#1d1714" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M54 38 L68 30" fill="none" stroke="#1d1714" stroke-width="4.8" stroke-linecap="round"/>
    `
    : '';

  const face = opts.running
    ? `
      <circle cx="21" cy="28" r="6.5" fill="#ffffff" stroke="#1d1714" stroke-width="2.8"/>
      <circle cx="37" cy="28" r="6.5" fill="#ffffff" stroke="#1d1714" stroke-width="2.8"/>
      <circle cx="18.5" cy="28.5" r="2.6" fill="#1d1714"/>
      <circle cx="34.5" cy="28.5" r="2.6" fill="#1d1714"/>
      <path d="M20 41 Q29 47 38 40" fill="none" stroke="#1d1714" stroke-width="3" stroke-linecap="round"/>
    `
    : opts.evil
      ? `
      <circle cx="21" cy="29" r="6" fill="#fef2f2" stroke="#1d1714" stroke-width="2.6"/>
      <circle cx="37" cy="29" r="6" fill="#fef2f2" stroke="#1d1714" stroke-width="2.6"/>
      <circle cx="21" cy="29" r="2.4" fill="#dc2626"/>
      <circle cx="37" cy="29" r="2.4" fill="#dc2626"/>
      <path d="M14 21 L26 25 M44 21 L32 25" stroke="#1d1714" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M20 43 L24 39 L29 43 L34 39 L38 43" fill="none" stroke="#1d1714" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    `
      : '';

  const crack = opts.cracked
    ? `<path d="M28 6 L24 22 L33 34 L26 50" fill="none" stroke="#1d1714" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';

  return `
    <g transform="translate(${x}, ${y}) rotate(${rot}) scale(${sc})">
      ${limbs}
      <path d="M4 24 C4 8 15 0 29 0 C43 0 54 8 54 24 V69 H4 Z" fill="${outer}" stroke="#1d1714" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M10 25 C10 13 18 6.5 29 6.5 C40 6.5 48 13 48 25 V63 H10 Z" fill="${inner}"/>
      <circle cx="42" cy="48" r="4" fill="${knob}" stroke="#1d1714" stroke-width="2.2"/>
      ${crack}
      ${face}
    </g>
  `;
}

function ledge(x: number, y: number, w: number, h: number, dark = false): string {
  const base = dark ? '#342723' : '#4a3b34';
  const top = dark ? '#4d3933' : '#665248';
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${base}" stroke="#1d1714" stroke-width="4"/>
    <rect x="${x + 2}" y="${y + 2}" width="${Math.max(0, w - 4)}" height="6" rx="2" fill="${top}"/>
  `;
}

function sparkle(cx: number, cy: number, r = 10, fill = '#fde047'): string {
  const inner = r * 0.34;
  return `<path d="M${cx} ${cy - r} L${cx + inner} ${cy - inner} L${cx + r} ${cy} L${cx + inner} ${cy + inner} L${cx} ${cy + r} L${cx - inner} ${cy + inner} L${cx - r} ${cy} L${cx - inner} ${cy - inner} Z" fill="${fill}" stroke="#1d1714" stroke-width="2" stroke-linejoin="round"/>`;
}

function backdrop(theme: 'bootcamp' | 'doublecross' | 'mindgames' | 'devil', id: string): string {
  const pal = {
    bootcamp: { c0: '#f7eedc', c1: '#e6d1ae', glow: 'rgba(249,87,56,0.16)', dot: 'rgba(74,59,52,0.08)' },
    doublecross: { c0: '#fbf0d9', c1: '#e7c692', glow: 'rgba(245,158,11,0.2)', dot: 'rgba(120,66,18,0.08)' },
    mindgames: { c0: '#efe9fa', c1: '#d2c3ec', glow: 'rgba(139,92,246,0.22)', dot: 'rgba(76,29,149,0.09)' },
    devil: { c0: '#3c1b18', c1: '#1a1110', glow: 'rgba(249,87,56,0.34)', dot: 'rgba(253,224,71,0.08)' },
  }[theme];
  const gid = `bg-${id.replace(/[^a-z0-9]/gi, '')}`;
  const pat = `pat-${id.replace(/[^a-z0-9]/gi, '')}`;
  return `
    <defs>
      <radialGradient id="${gid}" cx="50%" cy="42%" r="72%">
        <stop offset="0%" stop-color="${pal.c0}"/>
        <stop offset="100%" stop-color="${pal.c1}"/>
      </radialGradient>
      <pattern id="${pat}" width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="10" cy="10" r="1.5" fill="${pal.dot}"/>
      </pattern>
    </defs>
    <rect width="280" height="180" fill="url(#${gid})"/>
    <rect width="280" height="180" fill="url(#${pat})"/>
    <circle cx="140" cy="84" r="78" fill="${pal.glow}"/>
  `;
}

function wrapSvg(theme: 'bootcamp' | 'doublecross' | 'mindgames' | 'devil', id: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 180" width="280" height="180">${backdrop(theme, id)}${body}</svg>`;
}

/**
 * Returns crisp studio vector SVG markup for any bundled official RIGGED campaign level ID,
 * or null for future/custom levels without a bundled illustration.
 */
  export function getLevelCardSvg(levelId: string): string | null {
    switch (levelId) {
      // =========================================================================
      // CHAPTER 1 — WARM-UP (Levels 01–06) — Deadpan innocent misdirection (zero trap hints!)
      // =========================================================================
      case 'bootcamp-1': // Just walk right.
        return wrapSvg(
          'bootcamp',
          levelId,
          `
          ${ledge(-6, 134, 292, 52)}
          <!-- Innocent wooden arrow signpost pointing right -->
          <rect x="196" y="88" width="10" height="48" rx="3" fill="#6b5548" stroke="#1d1714" stroke-width="3.5"/>
          <polygon points="164,58 220,58 238,74 220,90 164,90" fill="#fde047" stroke="#1d1714" stroke-width="4" stroke-linejoin="round"/>
          <path d="M180 74 H216 M206 65 L216 74 L206 83" fill="none" stroke="#1d1714" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Carefree whistling hero happily strolling right -->
          <path d="M40 96 H68 M48 110 H70" stroke="#f95738" stroke-width="4" stroke-linecap="round" opacity="0.55"/>
          ${hero(104, 106, { size: 54, rotate: 4, mood: 'happy', lookX: 3 })}
          <text x="138" y="70" font-family="sans-serif" font-weight="900" font-size="22" fill="#1d1714">♪</text>
        `,
        );

      case 'bootcamp-2': // Easy money.
        return wrapSvg(
          'bootcamp',
          levelId,
          `
          ${ledge(-6, 136, 292, 50)}
          <!-- Sparkling, totally innocent-looking green Exit Door -->
          <circle cx="196" cy="96" r="46" fill="rgba(74, 222, 128, 0.28)"/>
          ${exitDoor(168, 67, { scale: 1.0 })}
          <!-- Floating gold coins / sparkles suggesting "easy win" -->
          <circle cx="144" cy="64" r="10" fill="#fde047" stroke="#1d1714" stroke-width="3.2"/>
          <text x="144" y="69" text-anchor="middle" font-family="monospace" font-weight="900" font-size="13" fill="#1d1714">$</text>
          ${sparkle(234, 62, 10, '#fde047')}
          ${sparkle(158, 104, 7, '#fde047')}
          <!-- Happy confident hero strolling straight toward it -->
          ${hero(82, 108, { size: 54, rotate: 3, mood: 'happy', lookX: 4 })}
        `,
        );

      case 'bootcamp-3': // Mind the gap.
        return wrapSvg(
          'bootcamp',
          levelId,
          `
          ${ledge(-6, 132, 118, 54)}
          ${ledge(168, 132, 118, 54)}
          <!-- Simple harmless-looking gap with cheerful dotted hop arc -->
          <path d="M90 96 Q140 42 192 94" fill="none" stroke="#16a34a" stroke-width="4" stroke-dasharray="7 7" stroke-linecap="round"/>
          <polyline points="182,82 194,95 178,96" fill="none" stroke="#16a34a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Hero grinning confidently at the edge, totally unaware of the ceiling -->
          ${hero(74, 104, { size: 54, rotate: -4, mood: 'happy', lookX: 4 })}
          ${sparkle(140, 44, 8, '#fde047')}
        `,
        );

      case 'bootcamp-4': // Normal physics.
        return wrapSvg(
          'bootcamp',
          levelId,
          `
          ${ledge(-6, 136, 292, 50)}
          <!-- Deadpan Isaac Newton falling-apple gag ("100% normal gravity!") -->
          <line x1="140" y1="16" x2="140" y2="38" stroke="#1d1714" stroke-width="3" stroke-dasharray="4 4" opacity="0.45"/>
          <g transform="translate(140, 52)">
            <circle cx="0" cy="4" r="14" fill="#ef4444" stroke="#1d1714" stroke-width="3.6"/>
            <path d="M0 -10 Q2 -18 8 -19" fill="none" stroke="#1d1714" stroke-width="3.2" stroke-linecap="round"/>
            <ellipse cx="7" cy="-12" rx="6" ry="3.5" transform="rotate(-22 7 -12)" fill="#22c55e" stroke="#1d1714" stroke-width="2.2"/>
            <circle cx="-5" cy="1" r="3" fill="rgba(255,255,255,0.45)"/>
          </g>
          <!-- Innocent downward gravity arrow -->
          <path d="M214 54 V104 M204 94 L214 105 L224 94" fill="none" stroke="#4a3b34" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/>
          ${hero(140, 108, { size: 54, rotate: 0, mood: 'happy', lookX: 0, lookY: -3 })}
          ${sparkle(102, 64, 7, '#fde047')}
        `,
        );

      case 'bootcamp-5': // Take a breather.
        return wrapSvg(
          'bootcamp',
          levelId,
          `
          ${ledge(-6, 136, 292, 50)}
          <!-- Completely innocent, normal-looking checkpoint flag (zero spring spoiler!) -->
          <line x1="184" y1="44" x2="184" y2="136" stroke="#1d1714" stroke-width="5" stroke-linecap="round"/>
          <polygon points="184,44 238,62 184,80" fill="#14b8a6" stroke="#1d1714" stroke-width="4" stroke-linejoin="round"/>
          <!-- Cozy hero taking a peaceful nap with floating Zzz -->
          ${hero(108, 108, { size: 54, rotate: -3, mood: 'closed' })}
          <text x="142" y="72" font-family="monospace" font-weight="900" font-size="16" fill="#4a3b34">z</text>
          <text x="154" y="56" font-family="monospace" font-weight="900" font-size="21" fill="#4a3b34">Z</text>
          ${sparkle(220, 42, 7, '#fde047')}
        `,
        );

      case 'bootcamp-6': // Trust nothing.
        return wrapSvg(
          'bootcamp',
          levelId,
          `
          ${ledge(-6, 138, 292, 48)}
          <!-- Moody dark question marks & mysterious eyes in the shadows -->
          <text x="58" y="74" font-family="monospace" font-weight="900" font-size="28" fill="#4a3b34" opacity="0.45">?</text>
          <text x="208" y="70" font-family="monospace" font-weight="900" font-size="28" fill="#4a3b34" opacity="0.45">?</text>
          <text x="134" y="48" font-family="monospace" font-weight="900" font-size="22" fill="#f95738" opacity="0.7">?</text>
          <!-- Suspicious squinting hero glancing sideways -->
          ${hero(140, 108, { size: 58, rotate: 0, mood: 'suspicious', lookX: 4 })}
          <!-- Subtle glowing eyes peeking from the brick floor -->
          <circle cx="52" cy="158" r="4" fill="#fde047"/>
          <circle cx="66" cy="158" r="4" fill="#fde047"/>
          <circle cx="214" cy="158" r="4" fill="#fde047"/>
          <circle cx="228" cy="158" r="4" fill="#fde047"/>
        `,
        );

      // =========================================================================
      // CHAPTER 2 — DOUBLE-CROSS (Levels 07–12) — Deadpan playful misdirection
      // =========================================================================
      case 'ch2-1': // Just a little jump.
        return wrapSvg(
          'doublecross',
          levelId,
          `
          ${ledge(-6, 134, 122, 52)}
          ${ledge(164, 134, 122, 52)}
          <!-- Tiny harmless gap with cheerful yellow mini-ruler measurement -->
          <line x1="118" y1="148" x2="162" y2="148" stroke="#fde047" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="118" y1="142" x2="118" y2="154" stroke="#fde047" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="162" y1="142" x2="162" y2="154" stroke="#fde047" stroke-width="3.5" stroke-linecap="round"/>
          <!-- Breezy little joyful hop across -->
          <path d="M84 114 Q140 62 194 114" fill="none" stroke="#1d1714" stroke-width="3.5" stroke-dasharray="6 6" stroke-linecap="round" opacity="0.45"/>
          ${hero(140, 74, { size: 52, rotate: 10, mood: 'happy', lookX: 4 })}
          ${sparkle(96, 62, 8, '#fde047')}
          ${sparkle(188, 66, 7, '#fde047')}
        `,
        );

      case 'ch2-2': // Empty air.
        return wrapSvg(
          'doublecross',
          levelId,
          `
          ${ledge(-6, 144, 292, 42)}
          <!-- Fluffy totally empty comic clouds in wide-open sky -->
          <g fill="#fff9ef" stroke="#1d1714" stroke-width="3.2" stroke-linejoin="round">
            <path d="M36 66 C28 66 24 56 32 52 C34 42 50 40 56 48 C64 46 72 54 68 62 C67 65 64 66 60 66 Z"/>
            <path d="M210 56 C202 56 198 46 206 42 C208 32 224 30 230 38 C238 36 246 44 242 52 C241 55 238 56 234 56 Z"/>
          </g>
          <!-- Joyful hero leaping freely through completely empty sky -->
          <path d="M116 124 Q124 108 130 100 M164 124 Q156 108 150 100" fill="none" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
          ${hero(140, 82, { size: 54, rotate: -6, mood: 'happy', lookX: 2, lookY: -2 })}
          ${sparkle(102, 50, 8, '#fde047')}
          ${sparkle(182, 92, 7, '#fde047')}
        `,
        );

      case 'ch2-3': // Green means go.
        return wrapSvg(
          'doublecross',
          levelId,
          `
          ${ledge(-6, 138, 292, 48)}
          <!-- Cheerful traffic light glowing bright GREEN -->
          <rect x="34" y="28" width="38" height="82" rx="10" fill="#2b221e" stroke="#1d1714" stroke-width="4"/>
          <line x1="53" y1="110" x2="53" y2="138" stroke="#1d1714" stroke-width="6"/>
          <circle cx="53" cy="46" r="8" fill="#524139"/>
          <circle cx="53" cy="69" r="8" fill="#524139"/>
          <circle cx="53" cy="92" r="9.5" fill="#22c55e" stroke="#bbf7d0" stroke-width="2.5"/>
          <!-- Normal sparkling exit door on the right -->
          ${exitDoor(198, 69, { scale: 1.0 })}
          ${sparkle(188, 66, 8, '#4ade80')}
          <!-- Happy hero trotting right toward it -->
          ${hero(124, 110, { size: 52, rotate: 6, mood: 'happy', lookX: 4 })}
        `,
        );

      case 'ch2-4': // Watch the walls.
        return wrapSvg(
          'doublecross',
          levelId,
          `
          ${ledge(-6, 140, 292, 46)}
          <!-- Plain innocent brick wall on the right -->
          ${ledge(206, 14, 80, 132)}
          <line x1="208" y1="54" x2="280" y2="54" stroke="#352a25" stroke-width="3"/>
          <line x1="208" y1="94" x2="280" y2="94" stroke="#352a25" stroke-width="3"/>
          <line x1="244" y1="18" x2="244" y2="54" stroke="#352a25" stroke-width="3"/>
          <line x1="230" y1="54" x2="230" y2="94" stroke="#352a25" stroke-width="3"/>
          <line x1="252" y1="94" x2="252" y2="138" stroke="#352a25" stroke-width="3"/>
          <!-- Curious hero inspecting the wall with a magnifying glass! -->
          ${hero(96, 112, { size: 54, rotate: 4, mood: 'suspicious', lookX: 4 })}
          <g transform="translate(154, 92) rotate(-18)">
            <line x1="0" y1="16" x2="0" y2="38" stroke="#1d1714" stroke-width="6" stroke-linecap="round"/>
            <circle cx="0" cy="0" r="17" fill="rgba(255,255,255,0.55)" stroke="#1d1714" stroke-width="4.5"/>
            <path d="M-8 -6 Q-2 -12 5 -8" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          </g>
        `,
        );

      case 'ch2-5': // Left is right.
        return wrapSvg(
          'doublecross',
          levelId,
          `
          ${ledge(-6, 140, 292, 46)}
          <!-- Comical wooden crossroads signpost pointing both ways -->
          <rect x="135" y="42" width="10" height="98" rx="3" fill="#6b5548" stroke="#1d1714" stroke-width="3.6"/>
          <polygon points="140,46 66,46 50,60 66,74 140,74" fill="#fde047" stroke="#1d1714" stroke-width="3.8" stroke-linejoin="round"/>
          <polygon points="140,72 214,72 230,86 214,100 140,100" fill="#f95738" stroke="#1d1714" stroke-width="3.8" stroke-linejoin="round"/>
          <path d="M114 60 H82 M92 53 L82 60 L92 67" fill="none" stroke="#1d1714" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M166 86 H198 M188 79 L198 86 L188 93" fill="none" stroke="#1d1714" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Puzzled hero looking up at the conflicting signs -->
          ${hero(140, 118, { size: 48, rotate: -4, mood: 'sweat', lookX: 0, lookY: -3 })}
        `,
        );

      case 'ch2-6': // Safe harbor.
        return wrapSvg(
          'doublecross',
          levelId,
          `
          ${ledge(-6, 138, 292, 48)}
          <!-- Cozy glowing lighthouse-style checkpoint flag & calm paper boat -->
          <line x1="196" y1="36" x2="196" y2="138" stroke="#1d1714" stroke-width="5" stroke-linecap="round"/>
          <polygon points="196,36 248,54 196,72" fill="#14b8a6" stroke="#1d1714" stroke-width="4" stroke-linejoin="round"/>
          <!-- Little red lifebuoy hanging on the post -->
          <circle cx="196" cy="108" r="14" fill="#ffffff" stroke="#1d1714" stroke-width="3.5"/>
          <circle cx="196" cy="108" r="6" fill="#fbf0d9" stroke="#1d1714" stroke-width="3"/>
          <rect x="193" y="94" width="6" height="6" fill="#ef4444"/>
          <rect x="193" y="116" width="6" height="6" fill="#ef4444"/>
          <rect x="182" y="105" width="6" height="6" fill="#ef4444"/>
          <rect x="204" y="105" width="6" height="6" fill="#ef4444"/>
          <!-- Peaceful smiling hero feeling totally safe -->
          ${hero(108, 110, { size: 54, rotate: -2, mood: 'closed' })}
          ${sparkle(156, 62, 9, '#fde047')}
          ${sparkle(66, 74, 7, '#fde047')}
        `,
        );

      // =========================================================================
      // CHAPTER 3 — THE GAUNTLET (Levels 13–18) — Playful surreal themes, zero spoilers
      // =========================================================================
      case 'ch3-1': // Light feet.
        return wrapSvg(
          'mindgames',
          levelId,
          `
          ${ledge(-6, 144, 292, 42)}
          <!-- Soft floating white feather beneath a happy floating hero -->
          <g transform="translate(140, 126) rotate(-8)">
            <path d="M-46 0 Q0 -16 48 -2 Q4 18 -46 0 Z" fill="#ffffff" stroke="#1d1714" stroke-width="3.6" stroke-linejoin="round"/>
            <path d="M-54 2 Q0 -2 44 -2" fill="none" stroke="#1d1714" stroke-width="2.6" stroke-linecap="round"/>
          </g>
          ${hero(140, 82, { size: 54, rotate: -6, mood: 'happy', lookX: 2, lookY: -1 })}
          ${sparkle(84, 74, 9, '#fde047')}
          ${sparkle(198, 68, 8, '#38bdf8')}
          ${sparkle(188, 112, 6, '#a78bfa')}
        `,
        );

      case 'ch3-2': // Three islands.
        return wrapSvg(
          'mindgames',
          levelId,
          `
          <!-- Three serene floating postcard islands in lavender sky -->
          ${ledge(16, 124, 62, 24)}
          ${ledge(108, 102, 64, 24)}
          ${ledge(200, 120, 64, 24)}
          <!-- Cute mini flag on right island -->
          <line x1="234" y1="82" x2="234" y2="120" stroke="#1d1714" stroke-width="4" stroke-linecap="round"/>
          <polygon points="234,82 260,92 234,102" fill="#16a34a" stroke="#1d1714" stroke-width="3" stroke-linejoin="round"/>
          <!-- Cheerful hero standing on the middle island -->
          ${hero(140, 74, { size: 50, rotate: -4, mood: 'happy', lookX: 3 })}
          ${sparkle(60, 88, 7, '#fde047')}
          ${sparkle(192, 66, 8, '#fde047')}
        `,
        );

      case 'ch3-3': // Close quarters.
        return wrapSvg(
          'mindgames',
          levelId,
          `
          ${ledge(-6, 142, 292, 44)}
          <!-- Snug cozy stone corridor walls (calm, no angry faces spoiling wall crush!) -->
          ${ledge(-6, 14, 92, 132)}
          ${ledge(194, 14, 92, 132)}
          <!-- Little framed picture hanging on the left wall for cozy irony -->
          <rect x="26" y="48" width="34" height="28" rx="4" fill="#f3e9d7" stroke="#1d1714" stroke-width="3"/>
          <circle cx="43" cy="62" r="6" fill="#f95738"/>
          <!-- Hero politely standing in the snug cozy hallway -->
          ${hero(140, 112, { size: 54, rotate: 0, mood: 'sweat', lookX: 0 })}
          <text x="140" y="56" text-anchor="middle" font-family="monospace" font-weight="900" font-size="14" fill="#4c1d95" opacity="0.75">COZY.</text>
        `,
        );

      case 'ch3-4': // Upside down.
        return wrapSvg(
          'mindgames',
          levelId,
          `
          ${ledge(-6, 138, 292, 48)}
          <!-- Playful hero casually doing a cheerful handstand on flat ground! -->
          <path d="M122 114 L116 138 M158 114 L164 138" stroke="#1d1714" stroke-width="5.5" stroke-linecap="round"/>
          ${hero(140, 88, { size: 56, rotate: 0, mood: 'happy', upsideDown: true, lookX: 0 })}
          <!-- Cute circling playful swirl lines -->
          <path d="M84 84 A56 56 0 0 1 112 38" fill="none" stroke="#8b5cf6" stroke-width="3.8" stroke-linecap="round" stroke-dasharray="6 6"/>
          <path d="M196 84 A56 56 0 0 0 168 38" fill="none" stroke="#8b5cf6" stroke-width="3.8" stroke-linecap="round" stroke-dasharray="6 6"/>
          ${sparkle(140, 32, 9, '#fde047')}
        `,
        );

      case 'ch3-5': // Deja vu.
        return wrapSvg(
          'mindgames',
          levelId,
          `
          ${ledge(-6, 136, 292, 50)}
          <!-- Circular time-loop echo icon above -->
          <path d="M114 54 A28 28 0 1 1 166 54" fill="none" stroke="#8b5cf6" stroke-width="4" stroke-linecap="round"/>
          <polyline points="158,44 167,55 154,58" fill="none" stroke="#8b5cf6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Hero waving at an identical friendly translucent copy -->
          ${hero(84, 108, { size: 50, rotate: -6, mood: 'ghost', lookX: 4 })}
          ${hero(194, 108, { size: 52, rotate: 6, mood: 'happy', lookX: -4 })}
          <text x="140" y="106" text-anchor="middle" font-family="monospace" font-weight="900" font-size="18" fill="#4c1d95">==</text>
        `,
        );

      case 'ch3-6': // Marathon.
        return wrapSvg(
          'mindgames',
          levelId,
          `
          ${ledge(-6, 138, 292, 48)}
          <!-- Perspective speed stripes -->
          <line x1="18" y1="88" x2="72" y2="88" stroke="#8b5cf6" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
          <line x1="10" y1="106" x2="64" y2="106" stroke="#f95738" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
          <line x1="24" y1="124" x2="68" y2="124" stroke="#8b5cf6" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
          <!-- Distant finish line arch / exit door -->
          ${exitDoor(224, 98, { scale: 0.56 })}
          <!-- Determined headband hero jogging hard -->
          ${hero(108, 108, { size: 54, rotate: 12, mood: 'determined', lookX: 4, headband: true })}
          <circle cx="152" cy="76" r="4" fill="#38bdf8" stroke="#1d1714" stroke-width="1.8"/>
          <circle cx="164" cy="68" r="3" fill="#38bdf8" stroke="#1d1714" stroke-width="1.5"/>
        `,
        );

      // =========================================================================
      // CHAPTER 4 — DEVIL PACK (Levels 19–24) — Dramatic ember posters, zero hints
      // =========================================================================
      case 'ch4-1': // First taste is free.
        return wrapSvg(
          'devil',
          levelId,
          `
          ${ledge(-6, 140, 292, 46, true)}
          <!-- Fancy golden Exit Door served on a gleaming silver platter -->
          <ellipse cx="192" cy="134" rx="46" ry="8" fill="#cbd5e1" stroke="#1d1714" stroke-width="3.5"/>
          ${exitDoor(165, 66, { scale: 0.96, golden: true })}
          ${sparkle(150, 62, 9, '#fde047')}
          ${sparkle(232, 74, 8, '#fde047')}
          <!-- Excited hero eyeing the shiny VIP invitation -->
          ${hero(86, 110, { size: 54, rotate: 6, mood: 'happy', lookX: 4 })}
        `,
        );

      case 'ch4-2': // Trust fall.
        return wrapSvg(
          'devil',
          levelId,
          `
          ${ledge(-6, 138, 292, 48, true)}
          <!-- Spotlight halo behind hero leaning back peacefully with eyes closed -->
          <path d="M96 48 Q140 24 184 48" fill="none" stroke="#fde047" stroke-width="3.5" stroke-dasharray="6 6" stroke-linecap="round" opacity="0.7"/>
          ${hero(140, 92, { size: 58, rotate: -32, mood: 'closed' })}
          <!-- Cute floating sparkles & serene vibe -->
          ${sparkle(84, 88, 9, '#fde047')}
          ${sparkle(198, 80, 8, '#f95738')}
          ${sparkle(182, 122, 6, '#fde047')}
        `,
        );

      case 'ch4-3': // No brakes.
        return wrapSvg(
          'devil',
          levelId,
          `
          ${ledge(-6, 138, 292, 48, true)}
          <!-- Blazing turbo flame trails behind excited speeding hero (no spikes spoiled!) -->
          <path d="M126 86 L24 96 L92 108 L16 122 L126 130 Z" fill="#f59e0b" stroke="#1d1714" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M126 96 L56 104 L104 112 L54 120 L126 124 Z" fill="#fde047"/>
          <!-- Wind streaks ahead -->
          <line x1="210" y1="74" x2="256" y2="74" stroke="#f8f2e8" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
          <line x1="224" y1="98" x2="264" y2="98" stroke="#f95738" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>
          ${hero(154, 106, { size: 56, rotate: 16, mood: 'determined', lookX: 4, headband: true })}
        `,
        );

      case 'ch4-4': // Mirror mirror.
        return wrapSvg(
          'devil',
          levelId,
          `
          ${ledge(-6, 142, 292, 44, true)}
          <!-- Ornate golden vanity mirror reflecting a dapper Hero -->
          <rect x="148" y="24" width="94" height="116" rx="46" fill="#2c1d2e" stroke="#fde047" stroke-width="5.5"/>
          <rect x="154" y="30" width="82" height="104" rx="40" fill="rgba(56,189,248,0.18)" stroke="#1d1714" stroke-width="2.5"/>
          <!-- Reflection inside mirror -->
          ${hero(195, 92, { size: 46, rotate: 4, mood: 'happy', lookX: -4 })}
          <!-- Real hero standing outside admiring themselves -->
          ${hero(84, 112, { size: 54, rotate: -4, mood: 'happy', lookX: 4 })}
          ${sparkle(158, 36, 9, '#fde047')}
          ${sparkle(234, 118, 7, '#fde047')}
        `,
        );

      case 'ch4-5': // False summit.
        return wrapSvg(
          'devil',
          levelId,
          `
          <!-- Faint taller mystery mountain silhouette in the background -->
          <polygon points="154,148 228,22 296,148" fill="rgba(249,87,56,0.18)"/>
          <polygon points="212,48 228,22 244,48 234,42 228,50 222,42" fill="rgba(253,224,71,0.35)"/>
          <!-- Foreground stair peak where hero plants a proud victory flag -->
          ${ledge(10, 148, 224, 38, true)}
          ${ledge(42, 120, 152, 34, true)}
          ${ledge(76, 92, 84, 34, true)}
          <line x1="138" y1="42" x2="138" y2="92" stroke="#f8f2e8" stroke-width="4" stroke-linecap="round"/>
          <polygon points="138,42 174,54 138,66" fill="#f95738" stroke="#1d1714" stroke-width="3" stroke-linejoin="round"/>
          ${hero(104, 68, { size: 46, rotate: -6, mood: 'happy', lookX: 3 })}
          ${sparkle(74, 46, 8, '#fde047')}
        `,
        );

      case 'ch4-6': // THE DEVIL'S FINAL.
        return wrapSvg(
          'devil',
          levelId,
          `
          ${ledge(-6, 142, 292, 44, true)}
          <!-- Dramatic crimson boss aura + floating devil crown crest (no specific trap spoiled!) -->
          <circle cx="192" cy="78" r="62" fill="rgba(239,68,68,0.28)"/>
          <g transform="translate(192, 82)">
            <!-- Iconic Devil Crown & Horns Emblem -->
            <path d="M-34 8 Q-54 -22 -24 -34 Q-28 -12 -14 -4 Z" fill="#dc2626" stroke="#1d1714" stroke-width="3.8" stroke-linejoin="round"/>
            <path d="M34 8 Q54 -22 24 -34 Q28 -12 14 -4 Z" fill="#dc2626" stroke="#1d1714" stroke-width="3.8" stroke-linejoin="round"/>
            <polygon points="-34,22 -40,-14 -14,6 0,-22 14,6 40,-14 34,22" fill="#fde047" stroke="#1d1714" stroke-width="4.2" stroke-linejoin="round"/>
            <circle cx="-18" cy="10" r="4" fill="#ef4444"/>
            <circle cx="0" cy="4" r="5" fill="#f95738"/>
            <circle cx="18" cy="10" r="4" fill="#ef4444"/>
          </g>
          <!-- Determined headband Hero ready for the final showdown -->
          ${hero(76, 112, { size: 56, rotate: 4, mood: 'determined', lookX: 4, headband: true })}
          ${sparkle(128, 52, 10, '#fde047')}
          ${sparkle(250, 50, 8, '#fde047')}
        `,
        );

      default:
        return null;
    }
  }

  /**
   * Safely encodes an SVG string as a sandboxed data URI for `<img src="...">` rendering.
   * Rejects malformed or script-bearing SVG payloads.
   */
  export function svgToSafeDataUri(svg: string): string | null {
    const trimmed = svg.trim();
    if (!trimmed.startsWith('<svg') || !trimmed.endsWith('</svg>')) return null;
    if (/<script\b|javascript:|on[a-z]+\s*=/i.test(trimmed)) return null;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
  }

  /**
   * 3-Tier OTA Level Card Art Resolver:
   * 1. Database OTA `cardArtSvg` (sanitized data URI) or `cardArtUrl` (HTTPS/HTTP)
   * 2. Bundled zero-asset offline illustration (`getLevelCardSvg(room.id)`)
   * 3. `null` -> caller falls back gracefully to Retina `GameRenderer` capture
   */
  export function resolveLevelCardArtSrc(
    room: Pick<RoomData, 'id' | 'cardArtSvg' | 'cardArtUrl'>,
  ): string | null {
    if (typeof room.cardArtSvg === 'string' && room.cardArtSvg.trim().length > 0) {
      const uri = svgToSafeDataUri(room.cardArtSvg);
      if (uri) return uri;
    }
    if (typeof room.cardArtUrl === 'string') {
      const cleanUrl = room.cardArtUrl.trim();
      if (/^https?:\/\//i.test(cleanUrl)) {
        return cleanUrl;
      }
    }
    const bundled = getLevelCardSvg(room.id);
    return bundled ? svgToSafeDataUri(bundled) : null;
  }
