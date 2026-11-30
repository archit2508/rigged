# ADR 0002: Zero external art and audio assets

- **Status:** Accepted
- **Recorded:** December 2026, after the fact. The rule has been in `AGENTS.md` since the first commit.

## Context

RIGGED's traps only work if they look exactly like the safe tiles around them until they fire: no seams, no different shade, no telltale sprite. The game ships to the web and inside an Android WebView, and players build their own rooms out of the same tiles.

## Decision

The game itself contains **no image or audio files**:

- Characters, tiles, traps and effects are drawn with Canvas 2D calls in `src/engine/renderer.ts`.
- Level cover art is SVG generated in code (`src/ui/levelArt.ts`).
- Every sound effect is synthesized at runtime with Web Audio oscillators and envelopes (`src/audio/sfx.ts`).

Store, icon and social images (Play feature graphic, itch cover, Open Graph card, favicon) are outside this rule. They're marketing assets, not game assets, and they were made with AI image tools.

## Consequences

- **Good:** a trap tile can be drawn with the same code path as the tile it imitates, so disguises stay pixel-identical until they trigger.
- **Good:** nothing to load, cache or license for in-game art and sound, and the web and Android builds behave the same.
- **Good:** visual changes (colours, expressions, effects) are code changes, so they go through review and tests like everything else.
- **Cost:** art and sound are limited to what can be drawn and synthesized in code. The game has a deliberately simple, flat style.
- **Cost:** browsers only allow audio after a user gesture, so `sfx.ts` unlocks the `AudioContext` on the first tap or key press.
