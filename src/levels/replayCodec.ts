const REPLAY_VERSION = 1;
const MAX_RUN_LEN = 32; // 5 bits (0..31 -> 1..32 ticks)
export const MAX_REPLAY_TICKS = 3600; // 60s hard cap at 60Hz

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const clean = input.trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!clean) return null;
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

/**
 * Lossless RLE encoder for deterministic 60Hz 3-bit input bitmasks (0..7).
 * Byte layout: [version(1B), runBytes...] where each runByte = (mask << 5) | (count - 1).
 * Typical 4-second run compresses from 240 integers down to ~15-40 bytes.
 */
export function encodeReplayInputs(inputs: readonly number[]): string {
  const cappedLen = Math.min(inputs.length, MAX_REPLAY_TICKS);
  const out: number[] = [REPLAY_VERSION];

  let i = 0;
  while (i < cappedLen) {
    const mask = inputs[i] & 0x07;
    let count = 1;
    while (i + count < cappedLen && count < MAX_RUN_LEN && (inputs[i + count] & 0x07) === mask) {
      count++;
    }
    out.push((mask << 5) | (count - 1));
    i += count;
  }

  return toBase64Url(new Uint8Array(out));
}

/**
 * Decode an RLE Base64URL replay string back into exact per-tick 3-bit input bitmasks.
 * Returns null if the payload is malformed, uses an unknown version, or exceeds MAX_REPLAY_TICKS.
 */
export function decodeReplayInputs(encoded: string): number[] | null {
  const bytes = fromBase64Url(encoded);
  if (!bytes || bytes.length < 1) return null;
  if (bytes[0] !== REPLAY_VERSION) return null;

  const inputs: number[] = [];
  for (let i = 1; i < bytes.length; i++) {
    const byte = bytes[i];
    const mask = (byte >> 5) & 0x07;
    const count = (byte & 0x1f) + 1;
    if (inputs.length + count > MAX_REPLAY_TICKS) {
      return null;
    }
    for (let k = 0; k < count; k++) {
      inputs.push(mask);
    }
  }
  return inputs;
}
