import { GRID_COLS, GRID_ROWS, Tile, type RoomData, type TileType } from '../engine/types.ts';

const GRID_LEN = GRID_COLS * GRID_ROWS; // 126 (14x9)
const VERSION_BYTE = 2;
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const clean = input.trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
    const binary = atob(clean + pad);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export function computeRoomCode(tiles: readonly TileType[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < tiles.length; i++) {
    const v = tiles[i] & 0x0f;
    h1 ^= v + i;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (v << 4) ^ (i * 13);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  let code = '';
  let acc1 = h1;
  let acc2 = h2;
  for (let i = 0; i < 6; i++) {
    const val = i < 3 ? acc1 : acc2;
    code += CODE_ALPHABET[val % CODE_ALPHABET.length];
    if (i < 3) acc1 = Math.floor(acc1 / CODE_ALPHABET.length);
    else acc2 = Math.floor(acc2 / CODE_ALPHABET.length);
  }
  return code;
}

/**
 * Compactly serialize a 14x9 room into a Base64URL query payload.
 * Layout: [version(1B), 63B packed nibbles (2 tiles per byte), nameLen(1B), nameUTF8(0..24B)]
 */
export function encodeRoomPayload(tiles: readonly TileType[], name = ''): string {
  const safeName = name.trim().slice(0, 24);
  const nameBytes = new TextEncoder().encode(safeName).slice(0, 24);
  const packedLen = Math.ceil(GRID_LEN / 2); // 63 bytes
  const buf = new Uint8Array(1 + packedLen + 1 + nameBytes.length);

  buf[0] = VERSION_BYTE;
  for (let i = 0; i < packedLen; i++) {
    const t0 = (tiles[i * 2] ?? Tile.EMPTY) & 0x0f;
    const t1 = (tiles[i * 2 + 1] ?? Tile.EMPTY) & 0x0f;
    buf[1 + i] = (t0 << 4) | t1;
  }
  buf[1 + packedLen] = nameBytes.length;
  buf.set(nameBytes, 2 + packedLen);
  return toBase64Url(buf);
}

export function decodeRoomPayload(payload: string): RoomData | null {
  const bytes = fromBase64Url(payload);
  const packedLen = Math.ceil(GRID_LEN / 2);
  if (!bytes || bytes.length < 2 + packedLen) return null;
  if (bytes[0] !== VERSION_BYTE) return null;

  const tiles: TileType[] = new Array(GRID_LEN);
  for (let i = 0; i < packedLen; i++) {
    const byte = bytes[1 + i];
    const hi = (byte >> 4) & 0x0f;
    const lo = byte & 0x0f;
    tiles[i * 2] = (hi <= Tile.REVERSE_CONTROLS ? hi : Tile.EMPTY) as TileType;
    if (i * 2 + 1 < GRID_LEN) {
      tiles[i * 2 + 1] = (lo <= Tile.REVERSE_CONTROLS ? lo : Tile.EMPTY) as TileType;
    }
  }

  const nameLen = Math.min(24, bytes[1 + packedLen]);
  const nameSlice = bytes.slice(2 + packedLen, 2 + packedLen + nameLen);
  let name = '';
  try {
    name = new TextDecoder().decode(nameSlice).trim();
  } catch {
    name = '';
  }

  if (!tiles.includes(Tile.START)) {
    tiles[(GRID_ROWS - 3) * GRID_COLS + 1] = Tile.START;
  }
  if (!tiles.includes(Tile.EXIT) && !tiles.includes(Tile.RUNNING_EXIT)) {
    tiles[(GRID_ROWS - 3) * GRID_COLS + (GRID_COLS - 2)] = Tile.EXIT;
  }

  const code = computeRoomCode(tiles);
  return {
    id: `custom-${code}`,
    code,
    name: name || `Room #${code}`,
    subtitle: 'Creator Verified',
    tiles,
    isCustom: true,
    verified: true,
  };
}

export function formatShareableCode(code: string, payload: string): string {
  return `HURDLEFAIR:#${code}:${payload}`;
}

export function isShareableHttpUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'http:' || window.location.protocol === 'https:';
}

export function buildShareUrl(payload: string): string {
  if (!isShareableHttpUrl()) {
    const decoded = decodeRoomPayload(payload);
    return formatShareableCode(decoded?.code ?? 'ROOM', payload);
  }
  const url = new URL(window.location.href);
  url.searchParams.set('r', payload);
  return url.toString();
}

export function buildShareLinkOrCode(
  code: string,
  payload: string,
): { isUrl: boolean; value: string; codeString: string } {
  const codeString = formatShareableCode(code, payload);
  if (!isShareableHttpUrl()) {
    return { isUrl: false, value: codeString, codeString };
  }
  const url = new URL(window.location.href);
  url.searchParams.set('r', payload);
  return { isUrl: true, value: url.toString(), codeString };
}

/**
 * Flexibly parse an imported room string from:
 * - RIGGED:#CODE:<base64url>
 * - Any URL containing ?r=<base64url>
 * - Raw <base64url> payload string
 */
export function parseImportedRoomInput(rawInput: string): RoomData | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // 1. Check URL with ?r=...
  const queryMatch = trimmed.match(/[?&]r=([A-Za-z0-9_-]+)/);
  if (queryMatch) {
    const decoded = decodeRoomPayload(queryMatch[1]);
    if (decoded) return decoded;
  }

  // 2. Check HURDLEFAIR:#CODE:<payload> or legacy RIGGED:#CODE:<payload> (or #CODE:<payload>)
  const riggedMatch = trimmed.match(/^(?:(?:HURDLEFAIR|RIGGED):)?#?[A-Za-z0-9]{4,8}:([A-Za-z0-9_-]+)$/i);
  if (riggedMatch) {
    const decoded = decodeRoomPayload(riggedMatch[1]);
    if (decoded) return decoded;
  }

  // 3. Fallback: try raw base64url payload directly
  return decodeRoomPayload(trimmed);
}
