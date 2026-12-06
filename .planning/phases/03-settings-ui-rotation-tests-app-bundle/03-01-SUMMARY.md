---
phase: 03-settings-ui-rotation-tests-app-bundle
plan: "01"
subsystem: panel-ui-and-integration-tests
tags: [gemini, keypool, panel, ui, ipc, integration-tests, classic, tts, live, zero-dependencies]

# Dependency graph
requires:
  - phase: 01-native-keypool-engine-encrypted-storage
    provides: "createKeyPool, loadPoolKeys, savePoolKeys, maskKey, keyId, validGeminiBaseUrl in keypool.mjs"
  - phase: 02-sidecar-classic-tts-live-subagent-wiring
    provides: "sidekick.mjs geminiPool startup sync, Classic/TTS/Live/subagent rotation, and geminipool IPC"
provides:
  - "Settings -> Model page Gemini key rotation controls (geminiPoolGroup), geminipool_error handler, and browser preview mock IPC in showcase/panel/panel.js"
  - "End-to-end integration test suite in showcase/tauri/sidecar/test/keyrotation.test.mjs covering panel UI/IPC, startup sync, Classic/subagent 429 failover, TTS 429 + custom baseUrl, and Live quota failover"
  - "Serialized fileStore writes in secrets.mjs and serialized syncGeminiPool() + gemini-api auth storage key fix in sidekick.mjs"
affects:
  - phase-03-app-bundle-verification

# Actuals (#2632)
actuals:
  tokens: 12000
  tasks: 2
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "gpState() draft/error cache on ui.gp preserving inputs across background state renders in panel.js"
    - "Local node:http SSE mocks for Classic (:streamGenerateContent) and Gemini TTS (/interactions) integration tests"
    - "Serialized secret-store read-modify-write chain in secrets.mjs and serialized syncGeminiPool() in sidekick.mjs"

key-files:
  created:
    - showcase/tauri/sidecar/test/keyrotation.test.mjs
  modified:
    - showcase/panel/panel.js
    - showcase/tauri/sidecar/secrets.mjs
    - showcase/tauri/sidecar/sidekick.mjs

key-decisions:
  - "Mount geminiPoolGroup() on the scrolling Default tab of modelPage() to keep PANES identical to panel/index.html and avoid .pane.paged overflow on Accounts"
  - "Use apiKeyStorageKeys('gemini')[0] ('gemini-api') in sidekick.mjs pool sync/add/remove handlers so auth.json credentials match resolveApiKey('gemini')"
  - "Serialize fileStore operations in secrets.mjs with unique pid+random tmp filenames and serialize syncGeminiPool() in sidekick.mjs to prevent startup ENOENT races"

patterns-established:
  - "linkedom + node:vm panel UI harness driving preview IPC and window.__panel state/error updates"
  - "Full sidekick.mjs child-process integration testing against local HTTP mock servers with isolated temp HOME and JARVIS_DATA_DIR"

requirements-completed:
  - UI-01
  - TEST-01

# Metrics
duration: 18min
completed: 2026-12-06
status: complete
---

# Phase 03 Plan 01: Settings UI & Key Rotation Integration Tests Summary

**Settings → Model page Gemini key rotation UI (`showcase/panel/panel.js`), comprehensive end-to-end rotation integration test suite (`showcase/tauri/sidecar/test/keyrotation.test.mjs`), and Rule 1 startup concurrency/auth-key fixes in `secrets.mjs` and `sidekick.mjs`.**

## Performance

- **Duration:** ~18 min
- **Completed:** 2026-12-06
- **Tasks:** 2
- **Files created/modified:** 4 (`showcase/panel/panel.js`, `showcase/tauri/sidecar/test/keyrotation.test.mjs`, `showcase/tauri/sidecar/secrets.mjs`, `showcase/tauri/sidecar/sidekick.mjs`)

## Accomplishments

- **Task 1 (`showcase/panel/panel.js`):**
  - Added `gpState()` backed by `ui.gp` and `geminiPoolGroup()` mounted on the `Default` tab of `modelPage()`, keeping `PANES` keys identical to `showcase/panel/index.html`.
  - Rendered ready/cooldown LED indicators, masked `k.preview` strings, `Ready` / `Cooldown Xs (backoff Ys)` status counters, optional `k.lastError`, `Remove` action links (`geminipool` `remove`), password `#gp-key` input + `Add key` submit (`geminipool` `add`), optional `#gp-baseurl` + `Save URL` / `Clear` (`geminipool` `baseurl`), and inline `[role="alert"]` errors.
  - Added `geminipool_error` handling in `window.__panel` and interactive `geminipool` state/error simulation in `preview()`.
- **Task 2 (`showcase/tauri/sidecar/test/keyrotation.test.mjs`):**
  - **Block 1 (`panel.js` UI↔IPC):** Drives `panel/index.html` + `panel.js` in `linkedom` + `node:vm`, verifying `geminipool` `add`, `remove`, `baseurl` (save + clear), `geminipool_error` inline `[role="alert"]`, password input clearing, and zero raw keys in DOM text.
  - **Block 2 (Automatic startup sync):** Spawns `sidekick.mjs` with seeded `auth.json` (`gemini-api`) and `gemini-tts` secrets before launch (with zero manual toggle), confirming `panelState().geminiPool` starts with `count === 2` and `available === 2`, verifying `geminipool` `add`/`baseurl`/`remove` + `geminipool_error` IPC, and asserting zero raw keys in stdout/stderr/`settings.json`.
  - **Block 3 (Classic & subagent `429` failover):** Spawns `sidekick.mjs` against a local `node:http` `:streamGenerateContent` server where `K1` returns HTTP `429` `RESOURCE_EXHAUSTED` and `K2` streams a `200` SSE reply, confirming automatic rotation to `K2` without `limits.mjs` cooldown (`fallbacks.limited === []`), `panelState().geminiPool` cooldown/success updates, `limits.mjs` marking once all keys exhaust, and `agents.mjs` + `agentrun.mjs` subagent `baseUrl` + pool key pass-through.
  - **Block 4 (Gemini TTS `429` + custom `baseUrl`):** Drives `createSpeaker` + `GeminiVoice` against a local `node:http` `/custom-gemini/v1beta/interactions` server, verifying normalized custom `baseUrl`, `429` failover `K1 -> K2`, PCM audio emission with `end: true` (`chars > 0`, no text fallback), and pool fail/success counters.
  - **Block 5 (Gemini Live quota failover):** Drives `createLiveCall` + `createLiveBrain` + `createLive`, verifying automatic reconnect from `K1` to `K2` on `RESOURCE_EXHAUSTED` without triggering `Switch to Classic`, `onKeySuccess`/`onKeyFailure` pool updates, quota prompt upon full exhaustion, and recovery after backoff expiry.

## Task Commits

Git commits are omitted per execution rules (`actuals.commits: 0`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Serialized `fileStore` writes in `secrets.mjs` and `syncGeminiPool()` in `sidekick.mjs`**
- **Found during:** Task 2 (Block 2 startup sync test)
- **Issue:** On startup, `voiceKeysLoaded` (`retryLoad`) and top-level `await syncGeminiPool()` in `sidekick.mjs` executed concurrently, calling `secrets.set('gemini-pool', ...)` simultaneously. Because `fileStore` in `secrets.mjs` used `${file}.${process.pid}.tmp` without serialization or a random suffix, both writes raced on the same `.tmp` file and threw `ENOENT` on `fs.rename`.
- **Fix:** Added a per-store promise serialization chain and `randomBytes(4)` temp filenames in `secrets.mjs`, and serialized `syncGeminiPool()` via `syncPoolChain` in `sidekick.mjs`.
- **Files modified:** `showcase/tauri/sidecar/secrets.mjs`, `showcase/tauri/sidecar/sidekick.mjs`

**2. [Rule 1 - Bug] Fixed Gemini auth storage key and `voicemode.test.mjs` source-match formatting in `sidekick.mjs`**
- **Found during:** Task 2 (Block 2 startup sync and regression testing)
- **Issue:** `sidekick.mjs` wrote/cleared `'gemini'` instead of `apiKeyStorageKeys('gemini')[0]` (`'gemini-api'`) in `syncGeminiPool()` and `onGeminiPool()`, whereas `auth.resolveApiKey('gemini')` reads `'gemini-api'`. Additionally, `createLiveBrain` formatting across multiple lines broke `voicemode.test.mjs`'s single-line regex check.
- **Fix:** Switched those four `auth.setCredentials`/`auth.clearCredentials` calls in `sidekick.mjs` to `GEMINI_AUTH_KEY` (`apiKeyStorageKeys('gemini')[0] ?? 'gemini-api'`) and restored the single-line `voice: liveVoiceOf(config, geminiVoice()), tools, system: liveSystem,` formatting.
- **Files modified:** `showcase/tauri/sidecar/sidekick.mjs`

## Issues Encountered

None beyond the two Rule 1 bugs resolved above.

## User Setup Required

None.

## Next Phase Readiness

- UI-01 and TEST-01 are complete and verified. Ready for Plan 03-02 (`./build.sh` bundle verification).

## Self-Check: PASSED

- Verified `showcase/panel/panel.js`, `showcase/tauri/sidecar/test/keyrotation.test.mjs`, `showcase/tauri/sidecar/secrets.mjs`, and `showcase/tauri/sidecar/sidekick.mjs` exist on disk.
- Verified `showcase/tauri/sidecar/package.json` and `showcase/tauri/src-tauri/Cargo.toml` remain unchanged (zero new packages).
- Verified `cd showcase/tauri/sidecar && node test/keyrotation.test.mjs && node test/panelpages.test.mjs && node test/keypool.test.mjs` and regression tests (`brainsetup-panel.test.mjs`, `voicemode.test.mjs`, `efforthint.test.mjs`, `looks.test.mjs`, `gemini.test.mjs`, `speaker.test.mjs`, `live.test.mjs`, `secrets.test.mjs`) all exited with code 0.
