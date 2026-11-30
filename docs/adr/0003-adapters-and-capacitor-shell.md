# ADR 0003: Platform and backend behind swappable adapters; Capacitor for Android

- **Status:** Accepted
- **Recorded:** December 2026, after the fact. It describes the structure as it exists at version 1.0.1.

## Context

The same game runs in three places: a desktop or mobile browser, itch.io, and an Android app on Google Play. These differ in what the device can do (storage, sharing a file, haptics, the back button). The game also had to work fully offline before any server existed, and later gain accounts, a community room pool and reports through Firebase.

## Decision

**Two seams, each an interface with swappable implementations:**

1. **`PlatformBridge`** (`src/platform/bridge.ts`): storage, clipboard, share, image share, haptics and the rewarded-hint hook. The web implementation uses `localStorage`, the Web Share API and `navigator.vibrate`. On Android, image sharing goes through a small JavaScript interface (`RiggedNative`) exposed by `MainActivity`.
2. **`BackendServices`** (`src/services/`): auth, content, rooms and runs.
   - `LocalAdapter` is the default and makes no network calls.
   - `FirebaseAdapter` is switched on by `initBackendServices()` only when the `VITE_FIREBASE_*` environment variables are present.

**Android shell:** the web build is wrapped with Capacitor 8. Native Java is used only where the WebView can't do the job:
- immersive full-screen mode and display cutouts
- forwarding the system back button into the game's own navigation
- sharing a generated PNG through `FileProvider` and the Android share sheet

## Consequences

- **Good:** the game code doesn't know where it runs. Adding a platform (another web portal, iOS) means writing one adapter, not changing gameplay code.
- **Good:** anyone can clone and run the game with no Firebase project, and the full test suite passes without one.
- **Good:** one codebase and one build for web and Android. The native layer stays small enough to review in one sitting.
- **Cost:** two navigation stacks (Android's and the game's) have to stay in sync through the back-button bridge.
- **Cost:** WebView performance and audio rules apply on Android. The renderer caps the canvas pixel ratio at 2× to hold 60 fps on mid-range phones.
- **Not done yet:** an iOS build. Capacitor supports it, but there is no iOS project in this repo.
