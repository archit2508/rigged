# RIGGED! — Agent & Contributor Guide

**RIGGED!** is a zero-asset 2D rage-bait micro-platformer & 20-second UGC troll-room maker inspired by *Level Devil* and *Super Mario Maker*'s Verify-to-Publish loop. Built with **Vite + TypeScript + HTML5 2D Canvas + Web Audio API**, wrapped with **Capacitor** for Android/iOS.

---

## 1. Project Architecture & Key Directories

```text
rigged/
├── index.html                  # Mobile-ready viewport (viewport-fit=cover, user-scalable=no)
├── vite.config.ts              # Relative base ('./') + es2020/safari15 targets for Capacitor
├── capacitor.config.ts         # Capacitor config (appId: com.mangalsoft.rigged, webDir: dist)
├── android/                    # Generated Capacitor Android project (Gradle)
├── scripts/
│   └── verify-bootcamp.ts      # Headless 60Hz physics, determinism, beatability & timing verifier
└── src/
    ├── main.ts                 # Bootstrap entry point & __RIGGED_APP__ debug handle
    ├── style.css               # Responsive desktop/mobile layout, 9:16 Shorts frame, safe areas
    ├── engine/
    │   ├── types.ts            # 14×9 grid constants, 11 Tile types (6 Lie Triggers), input bitmasks
    │   ├── simulation.ts       # Pure deterministic 60Hz fixed-timestep physics & trap state machines
    │   ├── renderer.ts         # Native-DPR Canvas 2D renderer, sub-frame interpolation, decals, previews
    │   ├── input.ts            # Keyboard + multi-touch Pointer Events (Classic Pad & One-Thumb)
    │   └── bots.ts             # 6 staggered Smart Victim archetypes & Fail-Reel runner
    ├── levels/
    │   ├── bootcamp.ts         # 6 "Double-Cross" Bootcamp rooms + 3 cycling Builder starter skeletons
    │   └── codec.ts            # Zero-server Base64URL room serializer (?r= and RIGGED:#CODE:<payload>)
    ├── editor/
    │   └── editor.ts           # RoomEditorState (14×9 painting, undo stack, validation, starter cycling)
    ├── audio/
    │   └── sfx.ts              # Zero-asset procedural Web Audio synthesizer + iOS unlock
    ├── platform/
    │   └── bridge.ts           # Swappable PlatformBridge interface + WebPlatformBridge default
    ├── storage/
    │   └── inbox.ts            # localStorage persistence for verified rooms, clear rates & Fail-Reels
    └── ui/
        └── app.ts              # UI orchestration (Play, Build, Verify, Fail-Reel HUD, Inbox, LOAD modal)
```

### Build & Verification Commands
- `npm run dev` — Local Vite dev server.
- `npm run build` — TypeScript check + production bundle (`tsc && vite build`).
- `npm run verify` — Runs `scripts/verify-bootcamp.ts` (asserts ~2.30-tile peak jump height, first-input timer start, determinism, beatability of Rooms 1–6, Room 2 solid door landing & pit arc, Room 3 rusher bonk).
- `npm run cap:sync` — `npm run build && npx cap sync android`.
- `npm run cap:open` — Opens `android/` in Android Studio.

### TypeScript & Architecture Constraints
- **Zero external image/audio assets:** All visuals are procedural Canvas 2D vector art; all SFX are synthesized via Web Audio API.
- **Decoupled simulation:** Keep `src/engine/simulation.ts` and `src/engine/bots.ts` free of DOM/UI dependencies so headless Node verification (`npm run verify`) and deterministic replays never break.
- **Strict TS compiler flags (`tsconfig.json`):** `erasableSyntaxOnly: true` and `verbatimModuleSyntax: true` are enabled. Use `as const` objects instead of `enum`, explicit class fields instead of constructor parameter properties, and `import type` for type-only imports.

---

## 2. Core Gameplay & Rage-Design Invariants

### Deterministic 60Hz Fixed-Timestep Physics (`src/engine/simulation.ts`)
- Fixed simulation tick: `FIXED_HZ = 60` (`FIXED_DT = 1/60`). Recorded input bitmasks (`INPUT_LEFT`, `INPUT_RIGHT`, `INPUT_JUMP`) must replay with **100% determinism**.
- Precision rage-platformer tuning:
  - Peak jump height: **~2.30 tiles** (`JUMP_SPEED = 672`, `RISE_GRAVITY = 1950`, `TILE_SIZE = 48`).
  - Heavy falling gravity: **`1.55x` rising gravity** (`FALL_GRAVITY = 3022.5`), plus variable short-hop cut (`RELEASE_GRAVITY = 2.55x`).
  - Snappy horizontal turn/stop acceleration, **90ms coyote time**, **100ms jump buffering**.
- **First-input room timer:** The room clock starts on the player's **first movement input**, never on room load.
- **Sub-frame render smoothness:** Store `prevX` / `prevY` snapshots each physics tick and interpolate with `renderAlpha` in `renderer.ts`. Size the canvas backing store to `Math.round(rect.width * Math.min(2, devicePixelRatio))` via `ResizeObserver` to avoid blur or judder.

### 14×9 Single-Screen Grid & Seamless Disguised Traps
- Every room is **`14×9` tiles** (`672×432` logical world, `TILE_SIZE = 48`) with 1-tile outer borders so rooms support vertical platforms, pits, stairs, and low ceilings.
- **100% seamless disguise until triggered (CRITICAL):**
  - `GHOST_FLOOR`: Renders as a seamless solid brick that **completely conceals** any spike pit (and pit blood decals) underneath until it shakes (`~83ms`) and collapses (`~117ms`). Zero visible seams or cutouts beforehand.
  - `CEILING_SLAM` (Anvil): Matches neighboring solid bricks with zero seam until triggered; only reveals angry eyes and drops after its `~133ms` tell. Leaves clean empty cream background behind when vacated (no dark shaft glitch).
  - `DELAYED_SPIKE`: Seamless floor or ceiling brick until glinting (`100ms`) and popping lethal spikes (`up` from floor, `down` from ceiling).
  - `GRAVITY_FLIP`: Invisible in Play Mode (no giant obvious glowing pads).
  - `RUNNING_EXIT`: Indistinguishable from a normal Exit Door until approached, then sprouts legs and bolts with a bouncy arc onto a solid resting tile.
- **Clean reset on death:** Every trap state machine resets cleanly on player respawn (`HIT_STOP_TICKS = 3`, `RESPAWN_TICKS = 9`) so re-entering a room never inherits stale trap states.

### Tactile Juice, Layering & Deadpan Copy
- **Deadpan minimal copy:** Never telegraph traps in room titles or subtitles. Use deadpan labels (`ROOM 01`–`ROOM 06`, short misdirection quips like *"Just walk right."*, *"Normal physics."*).
- **Death feedback:** 3-tick hit-stop freeze frame + bouncing pixel-gibs + `O_O` panic face + **radial red edge vignette** (`rgba(220, 38, 38, 0.30)`) + crisp 2-frame impact ring. Never cover the canvas with an opaque full-screen flash.
- **Blood decal layering:** Never leave floating splats in mid-air after a Ceiling Slam retracts—attach crush stains to the anvil bottom edge or snap decals onto solid surfaces; render spike-pit splats on the pit layer underneath intact Ghost Floors so they stay hidden until the floor collapses again.
- **Play Mode negative space:** Hide tile grid lines in Play Mode (grid is Build Mode only). Render live animated moving ghosts (last attempts + Fail-Reel runners).
- **Mercy Trap X-Ray:** Unlockable hint overlay after repeated deaths via `PlatformBridge.triggerRewardedHint()`.

---

## 3. Builder & Fail-Reel Invariants

### Fast 20-Second Room Editor (`src/editor/editor.ts`, `src/engine/renderer.ts`, `src/ui/app.ts`)
- **Paintable floor/ceiling borders:** All 14×9 cells—including 2-row floor/ceiling borders (e.g., placing `GHOST_FLOOR` over `SPIKE` pits or `CEILING_SLAM` / `DELAYED_SPIKE` into ceiling rows)—are directly paintable with **click-and-drag painting** and **right-click instant erase**, plus a 30-step undo stack.
- **3 cycling starter skeletons (`BUILDER_STARTERS`):** *Flat Pit Corridor*, *Gap Bridge*, and *Low-Ceiling Gauntlet*.
- **Build Mode trajectory previews:** Render faint dashed overlays for placed/hovered traps:
  - `CEILING_SLAM` (`Anvil`): Vertical red drop lane.
  - `RUNNING_EXIT` (`Run Door`): Sprint direction arrow.
  - `GRAVITY_FLIP` (`Grav Flip`): Alternating `FLIP↑` / `FLIP↓` launch lanes computed in traversal order from `START` (since each sequential flip reverses gravity relative to the previous flip).
- **Validation:** Requires exactly 1 `START` tile (re-placing moves it) and at least 1 `EXIT` or `RUNNING_EXIT`.

### Verify-to-Publish Gate & 6 Staggered Smart Victims (`src/engine/bots.ts`)
- **Verify-to-Publish:** Creators must beat their own room in a single verified run before publishing/sharing.
- **6 staggered human archetypes** (`FAIL_REEL_TICKS = 480`, spawned **0.50s / 30 ticks apart** at ticks `0, 30, 60, 90, 120, 150` with non-overlapping nametags):
  1. `Clueless` — Walks straight blind; falls for Trap #1.
  2. `Jumpy` — Proactively bunny-hops open floor; clears Trap #1, hits Trap #2.
  3. `Cautious` — Micro-pauses near hazards/edges; reacts late mid-room.
  4. `Speedrun` — Full-momentum long leaps into deep-room traps/doors.
  5. `Paranoid` — Erratic short hops & hesitation.
  6. `2nd-Try` — Remembers and actively dodges/baits the first 1–2 trap clusters, testing deeper traps for realistic clear rates.
- **Live Suspense HUD:** Starts at `6 RUNNERS LIVE • 0 TRAPPED`, ticks live as victims die or escape, and reveals the final `CLEAR RATE: X% • Y VICTIMS TRAPPED 💀` only once the last runner finishes.

### Zero-Server Shareable Room Format (`src/levels/codec.ts`)
- Compact v2 Base64URL payload encoding the `14×9` grid + room name + 6-character `#CODE`.
- Emits `?r=<payload>` share links on valid HTTP(S) origins and falls back to `RIGGED:#CODE:<payload>` on non-HTTP origins (`blob:`, `file:`, etc.).
- `parseImportedRoomInput()` (used by URL load and the **LOAD** modal) accepts `?r=<payload>` URLs, `RIGGED:#CODE:<payload>`, and raw Base64URL payloads interchangeably.
- **Native note:** Before shipping native share links, configure a canonical `VITE_SHARE_ORIGIN` so Capacitor Android's `https://localhost` doesn't emit unusable localhost URLs.

---

## 4. Mobile & Capacitor Readiness Guardrails

- **Single swappable `PlatformBridge` (`src/platform/bridge.ts`):** All persistence (`rigged_inbox_v1`, `rigged_bootcamp_cleared_v1`, `rigged_sfx_muted_v1`), clipboard copy, native share, haptics, and rewarded-hint triggers route through `getPlatformBridge()` / `setPlatformBridge()`. Swapping in Capacitor plugins (`@capacitor/preferences`, `@capacitor/haptics`, `@capacitor/share`, `@capacitor/clipboard`, AdMob) or web SDKs (Poki/CrazyGames) only requires adding one adapter module.
- **Multi-touch Pointer Events (`src/engine/input.ts`):** Uses Pointer Events with pointer capture and per-action pointer ID tracking so holding Move while tapping Jump works simultaneously across Classic Pad and One-Thumb modes.
- **No mobile browser quirks (`index.html`, `src/style.css`):** Enforces `viewport-fit=cover`, `user-scalable=no`, `100dvh`, `env(safe-area-inset-*)`, `touch-action: none`, `user-select: none`, `-webkit-user-select: none`, and `-webkit-touch-callout: none`.
- **iOS Web Audio unlock (`src/audio/sfx.ts`):** `SoundEngine.unlock()` lazily creates/resumes `AudioContext` inside the first `pointerdown` / `touchstart` / `keydown` gesture so sound works on iOS Safari and `WKWebView`.
- **Retina DPR cap:** Canvas backing store caps DPR at `Math.min(2, window.devicePixelRatio)` for locked 60fps on mid-range Android devices.
- **Future native checklist (when moving beyond initial APK test):** Self-host `Space Grotesk` and `JetBrains Mono` for offline launches, add write-through cache preloading in `CapacitorPlatformBridge.init()` + `soundEngine.syncFromStorage()`, wire `@capacitor/app` (`appStateChange`, hardware `backButton`, `appUrlOpen`), and hide the desktop `#btn-shorts` toggle when `Capacitor.isNativePlatform()`.
