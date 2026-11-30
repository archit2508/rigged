# ADR 0001: No game engine; deterministic fixed-timestep simulation

- **Status:** Accepted
- **Recorded:** December 2026, after the fact. The decision was made at the start of the project (November 2026); this record writes it down.

## Context

RIGGED needs three things that all depend on the physics behaving the same way every time:

1. **Replays.** A run is stored as one input bitmask per tick (`src/levels/replayCodec.ts`) and played back later.
2. **Bot players.** Six bot archetypes (`src/engine/bots.ts`) play a player-made room and report a clear rate. They must hit the same traps the player would.
3. **Proof that levels are beatable.** Level changes, including ones written by an AI agent, need a check that doesn't depend on someone playing them by hand.

The game is a single-screen or side-scrolling tile platformer with simple rectangle collisions. It doesn't need a scene graph, a physics engine or an editor.

## Decision

- Write the game loop and physics by hand in TypeScript, without a game engine.
- Run the simulation at a **fixed 60 Hz** (`FIXED_DT = 1/60`), driven by an accumulator on `requestAnimationFrame` (`src/ui/app.ts`). Rendering interpolates between the last two ticks with `renderAlpha`, so motion stays smooth on 90/120 Hz displays without changing the physics.
- Keep `src/engine/simulation.ts` and `src/engine/bots.ts` **free of DOM and UI imports**, so the same code runs in the browser, in bots and in Node.

## Consequences

- **Good:** the same inputs always produce the same run. That one property is what makes replays, bots and the headless verifiers (`npm run verify`, `npm run verify:campaign`) possible.
- **Good:** physics is unit-testable in plain Node (`node --test`), with no browser.
- **Good:** the physics numbers (jump height, coyote time, jump buffer, fall gravity) are explicit constants and documented in `AGENTS.md`, so they don't drift.
- **Cost:** everything an engine would provide (collision, camera, tile rendering, input) is our own code to maintain.
- **Cost:** the fixed step has to be respected everywhere. Any per-frame `Date.now()` or random call in the simulation would break determinism. Tests and the verifiers are the guard.
