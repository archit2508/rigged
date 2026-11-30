# RIGGED

**A 2D trap platformer where the floor, the doors and the checkpoints lie to you.**
Then you build your own trap room, prove it's fair by beating it, and send it to a friend.

[**Play in your browser**](https://playrigged.web.app) · [itch.io](https://mangalsoft.itch.io/rigged) · Google Play *(link added once production is live)*

<p align="center">
  <img src="docs/media/level05.gif" width="720" alt="Gameplay from RIGGED, Level 05 &quot;Take a breather.&quot;: the character runs right and hidden spikes pop out of the floor. On a later try it reaches the checkpoint flag, which turns out to be a spring that flings it back into the spikes.">
  <br><em>Level 05, "Take a breather." The checkpoint is not a checkpoint.</em>
</p>

---

## What it is

- **24 levels**: 6 single-screen Bootcamp rooms and 18 wide, scrolling chapter levels. Every trap looks like normal floor, wall or flag until it fires.
- **Room builder with Verify-to-Publish**: paint a 14×9 room. You can only share it after you've beaten it yourself.
- **Six bot players** (Clueless, Jumpy, Cautious, Speedrun, Paranoid, 2nd-Try) run your room and report how many of them it catches.
- **Rooms travel as links**: a room fits in a compact Base64URL payload (`?r=…`), so sharing a room doesn't need a server.
- **No image or audio files in the game**: sprites and tiles are drawn on Canvas, level covers are SVG generated in code, and every sound is synthesized with the Web Audio API.

Runs in any modern browser, and on Android via a Capacitor wrapper (min SDK 24, target SDK 36).

## Tech stack

| Layer | Choice |
|---|---|
| Language / build | TypeScript (strict, `erasableSyntaxOnly`), Vite |
| Rendering | HTML5 Canvas 2D, hand-written renderer, no game engine |
| Audio | Web Audio API, procedural synthesis |
| Simulation | Deterministic 60 Hz fixed-timestep physics, no DOM dependencies |
| Android | Capacitor 8 + a small native `MainActivity` (Java) |
| Backend (optional) | Firebase Auth (anonymous → linked account) and Firestore; web build on Firebase Hosting |
| Tests | `node --test` (85 tests) + headless level verifiers |

## Architecture

```text
             input (keyboard / multi-touch Pointer Events)
                                │  bitmask per tick
                                ▼
 ┌──────────────── src/engine (pure TypeScript, no DOM) ────────────────┐
 │  simulation.ts   fixed 60 Hz step, trap state machines (traps/*.ts)  │
 │  bots.ts         6 bot archetypes driving the same simulation        │
 └──────────────────────────────────────────────────────────────────────┘
          │ state snapshots (prev + current)          ▲ also run headless by
          ▼                                           │ tests/ and scripts/verify-*
 renderer.ts  Canvas 2D, interpolates between ticks (renderAlpha)
          │
 src/ui/app.ts  screens, builder, HUD; fixed-step accumulator loop on requestAnimationFrame
          │
          ├── PlatformBridge (src/platform/bridge.ts)
          │     storage, clipboard, share, haptics: web implementation,
          │     native Android share through a JavaScript interface in MainActivity
          │
          └── BackendServices (src/services/)
                LocalAdapter  (default, zero network)
                FirebaseAdapter (used when VITE_FIREBASE_* env vars are set)
```

Key rules (the full list is in [`AGENTS.md`](AGENTS.md)):

- **The simulation never touches the DOM.** That's what lets the same physics run in the browser, in bots and in Node tests.
- **Same input, same result.** Inputs are recorded as bitmasks per tick and replay exactly. Replays, bot runs and the level verifiers all rely on this.
- **Traps stay hidden until they fire.** No seams, no tells in the level names.

Design decisions are written up in [`docs/adr/`](docs/adr/):

1. [No game engine; deterministic fixed-timestep simulation](docs/adr/0001-no-engine-deterministic-simulation.md)
2. [Zero external art and audio assets](docs/adr/0002-zero-asset-procedural-art-and-audio.md)
3. [Platform and backend behind swappable adapters; Capacitor for Android](docs/adr/0003-adapters-and-capacitor-shell.md)

## Run it locally

Requires a Node version that runs TypeScript files directly (tested with Node 26).

```bash
npm ci
npm run dev              # Vite dev server
```

By default the game runs fully offline with local storage. To connect Firebase, copy `.env.example` to `.env.local` and fill in your own Firebase web-app values.

## Test and verify

```bash
npm test                 # 85 tests, grouped by critical user journey
npm run verify           # Bootcamp: jump height, determinism, all 6 rooms beatable
npm run verify:campaign  # Chapters 2–4: all 18 wide levels beatable
npm run build            # type-check + production bundle
```

The verifiers run the real simulation headlessly. If a level change makes a level unbeatable, they fail.

## Android

```bash
npm run cap:sync         # build the web app and copy it into android/
npm run cap:open         # open the project in Android Studio
```

The native layer lives in `android/app/src/main/java/com/mangalsoft/rigged/MainActivity.java`. It handles:
- immersive full-screen mode, including display cutouts
- the system back button, forwarded into the game's own navigation
- sharing a scorecard PNG through `FileProvider` and the Android share sheet

## How this was built

I'm a native Android engineer (8+ years, Kotlin and Java). RIGGED is TypeScript, HTML5 Canvas and Web Audio, a stack I hadn't shipped before. I built it with AI coding agents in about ten days in November 2026. The agents wrote most of the code. I set the design rules, worked in small steps and reviewed every change.

What kept it on track:

- **A written contract for the agent.** [`AGENTS.md`](AGENTS.md) fixes the physics numbers (jump height, coyote time, jump buffering), the zero-asset rule, the simulation/UI boundary and the strict TypeScript flags.
- **Phases closed by tests.** The test files map to build phases (services, Firebase, auth, community, chapters, sharing). Each phase is checked against critical user journeys.
- **Levels checked by a machine.** Because the simulation is deterministic, the verifiers can prove every official level is beatable without anyone playing it.
- **Native code where it matters.** Back handling, immersive mode and native sharing are done in `MainActivity`, where my Android background applies directly.

The commit history starts with one import commit. That commit is the prototype I built in the day or two before I put it under version control (working title *HurdleFair*). After that, each commit is one feature or fix.

Store and social images (app icon, Play feature graphic, social card) were made with AI image tools. The in-game art is all drawn in code.

## Licence

All rights reserved. You're welcome to read the code and learn from it, but please don't redistribute it or publish it as your own game.
