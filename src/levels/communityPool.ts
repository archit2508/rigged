import { parseAsciiRoom } from './bootcamp.ts';
import { computeRoomCode, decodeRoomPayload, encodeRoomPayload } from './codec.ts';
import type { RoomData } from '../engine/types.ts';
import type { CommunityRoomSummary } from '../services/types.ts';

interface ShowcaseSeed {
  name: string;
  authorHandle: string;
  totalAttempts: number;
  totalClears: number;
  isFeatured: boolean;
  daysAgo: number;
  rows: readonly string[];
}

const SHOWCASE_SEEDS: readonly ShowcaseSeed[] = [
  {
    name: 'Door Dash',
    authorHandle: '@PixelTroll',
    totalAttempts: 342,
    totalClears: 21,
    isFeatured: true,
    daysAgo: 1,
    rows: [
      '##############',
      '#......######.',
      '#......#AA###.',
      '#.............',
      '#.............',
      '#..........E..',
      '#S..G...R.###.',
      '####G#########',
      '####^#########',
    ].map((line) => (line.length === 14 ? line : line.slice(0, 13) + '#')),
  },
  {
    name: 'Fake Finish',
    authorHandle: '@KaizoKev',
    totalAttempts: 518,
    totalClears: 14,
    isFeatured: true,
    daysAgo: 2,
    rows: [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#....P.....E.#',
      '#.........####',
      '#S......F....#',
      '####..########',
      '####^^##^#####',
    ],
  },
  {
    name: 'Dart Corridor',
    authorHandle: '@SnipeTrap',
    totalAttempts: 289,
    totalClears: 27,
    isFeatured: true,
    daysAgo: 3,
    rows: [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#...........E#',
      '#..........###',
      '#S..GG......B#',
      '####GG##DD####',
      '####^^########',
    ],
  },
  {
    name: 'Brain Melt',
    authorHandle: '@MirrorMind',
    totalAttempts: 410,
    totalClears: 11,
    isFeatured: true,
    daysAgo: 4,
    rows: [
      '##############',
      '#.......###..#',
      '#.......###..#',
      '#.......#A#..#',
      '#............#',
      '#...........E#',
      '#S..X......###',
      '#####..#######',
      '#####^^#######',
    ],
  },
  {
    name: 'Ceiling Scam',
    authorHandle: '@FlipMaster',
    totalAttempts: 196,
    totalClears: 19,
    isFeatured: true,
    daysAgo: 5,
    rows: [
      '####DD########',
      '#..........E.#',
      '#............#',
      '#............#',
      '#....V.......#',
      '#............#',
      '#S...........#',
      '####GG########',
      '####^^########',
    ],
  },
  {
    name: 'Trust Flag',
    authorHandle: '@SpringKing',
    totalAttempts: 624,
    totalClears: 18,
    isFeatured: false,
    daysAgo: 6,
    rows: [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#..........E.#',
      '#.........####',
      '#S...^^.T....#',
      '####DD###G####',
      '#########^####',
    ],
  },
  {
    name: 'Kaizo Leap',
    authorHandle: '@AirBonk',
    totalAttempts: 745,
    totalClears: 12,
    isFeatured: false,
    daysAgo: 7,
    rows: [
      '##############',
      '#............#',
      '#............#',
      '#............#',
      '#....P...P...#',
      '#...........E#',
      '#S.........###',
      '####..###..###',
      '####^^###^^###',
    ],
  },
  {
    name: 'Anvil Alley',
    authorHandle: '@BonkSquad',
    totalAttempts: 230,
    totalClears: 25,
    isFeatured: false,
    daysAgo: 8,
    rows: [
      '##############',
      '#....#####...#',
      '#....#####...#',
      '#....#A#A#...#',
      '#............#',
      '#...........E#',
      '#S..G......###',
      '####G####DD###',
      '####^#########',
    ],
  },
];

// Normalize seed 0 right border cleanly
const BASE_TIMESTAMP = Date.UTC(2026, 10, 22, 12, 0, 0);

function buildShowcaseSummaries(): CommunityRoomSummary[] {
  return SHOWCASE_SEEDS.map((seed, idx) => {
    // Ensure clean border walls on row 0..8
    const fixedRows =
      idx === 0
        ? [
            '##############',
            '#......######.',
            '#......#AA###.',
            '#............#',
            '#............#',
            '#..........E.#',
            '#S..G...R.####',
            '####G#########',
            '####^#########',
          ].map((r) => (r.endsWith('#') ? r : r.slice(0, 13) + '#'))
        : seed.rows;
    const tiles = parseAsciiRoom(fixedRows);
    const code = computeRoomCode(tiles);
    const payload = encodeRoomPayload(tiles, seed.name);
    const clearRate =
      seed.totalAttempts > 0 ? Math.round((seed.totalClears / seed.totalAttempts) * 100) : 0;

    return {
      code,
      name: seed.name,
      authorUid: `showcase-${idx + 1}`,
      authorHandle: seed.authorHandle,
      payload,
      totalAttempts: seed.totalAttempts,
      totalClears: seed.totalClears,
      clearRate,
      createdAt: BASE_TIMESTAMP - seed.daysAgo * 86_400_000,
      isFeatured: seed.isFeatured,
    };
  });
}

export const COMMUNITY_SHOWCASE_ROOMS: readonly CommunityRoomSummary[] = buildShowcaseSummaries();

export function getLocalDateIso(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function pickDeterministicDailyRoom(dateIso: string): CommunityRoomSummary {
  let hash = 2166136261;
  for (let i = 0; i < dateIso.length; i++) {
    hash ^= dateIso.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const picked = COMMUNITY_SHOWCASE_ROOMS[hash % COMMUNITY_SHOWCASE_ROOMS.length];
  return {
    ...picked,
    dailyDate: dateIso,
  };
}

export function getShowcaseRoomByCode(code: string): RoomData | null {
  const clean = code.trim().replace(/^#/, '').toUpperCase();
  const match = COMMUNITY_SHOWCASE_ROOMS.find((r) => r.code.toUpperCase() === clean);
  if (!match) return null;
  const decoded = decodeRoomPayload(match.payload);
  if (!decoded) return null;
  return {
    ...decoded,
    name: match.name,
    subtitle: `By ${match.authorHandle} • #${match.code}`,
  };
}
