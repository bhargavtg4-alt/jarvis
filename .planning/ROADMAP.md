# Roadmap: Jarvis Native Gemini Key Rotation

## Overview

Port the Gemini API key rotation and exponential backoff engine natively into Jarvis's Node sidecar as an isolated, zero-dependency module (`keypool.mjs`) that starts automatically inside `Jarvis.app`, wires across Classic chat, subagents, Gemini TTS, and Gemini Live, exposes controls in Settings, and is verified by unit/integration tests and a fresh `Jarvis.app` bundle.

## Phases

- [x] **Phase 1: Native KeyPool Engine & Encrypted Storage** - Create `keypool.mjs` with round-robin rotation, backoff, OS-encrypted multi-key storage, and unit tests.
- [x] **Phase 2: Sidecar, Classic, TTS, Live & Subagent Wiring** - Integrate `KeyPool` across all Gemini request paths in `sidekick.mjs`, `gemini.mjs`, `speaker.mjs`, and `live.mjs` with automatic startup sync and optional custom `baseUrl`.
- [x] **Phase 3: Settings UI, Rotation Tests & App Bundle** - Add Gemini Key Pool management in `showcase/panel/panel.js`, add end-to-end rotation tests, run full `npm test`, and rebuild `/Applications/Jarvis.app`.

## Phase Details

### Phase 1: Native KeyPool Engine & Encrypted Storage
**Goal**: Provide a standalone, zero-dependency `keypool.mjs` module that rotates Gemini API keys round-robin, tracks per-key exponential backoff (`5s..600s`), masks keys in status output, and persists keys via `secrets.mjs`.
**Depends on**: Nothing (first phase)
**Requirements**: [KEY-01, KEY-02, KEY-03]
**Success Criteria** (what must be TRUE):
  1. `KeyPool` selects keys round-robin, skips keys in backoff, escalates backoff `5s -> 10s -> ... -> 600s` on retryable errors, and resets backoff on success.
  2. Multi-key lists persist via `secrets.mjs` (`gemini-pool`) and merge existing `gemini` / `gemini-tts` keys without duplicates or plaintext leaks.
  3. `node test/keypool.test.mjs` passes all assertions.
**Plans**: 1 plan

Plans:
- [x] 01-01: Implement `showcase/tauri/sidecar/keypool.mjs` and `showcase/tauri/sidecar/test/keypool.test.mjs`

### Phase 2: Sidecar, Classic, TTS, Live & Subagent Wiring
**Goal**: Automatically activate Gemini key rotation on sidecar startup across Classic chat turns, subagents, Gemini TTS, and Gemini Live WebSocket sessions, plus optional custom Gemini `baseUrl`.
**Depends on**: Phase 1
**Requirements**: [WIRE-01, WIRE-02, WIRE-03, WIRE-04]
**Success Criteria** (what must be TRUE):
  1. On `sidekick.mjs` startup, `geminiPool` automatically loads saved Gemini keys (from `gemini-pool`, `auth`, and `gemini-tts`) with rotation active.
  2. On a `429`/quota error in Classic chat, TTS, or Live, the failing key enters backoff and the next available key is selected automatically before falling back to backup providers.
  3. Optional `geminiBaseUrl` routes Gemini REST requests to a custom endpoint (e.g. `http://127.0.0.1:8000`) when configured.
**Plans**: 2 plans

Plans:
- [x] 02-01: Update `gemini.mjs`, `speaker.mjs`, and `live.mjs` to support key rotation hooks and custom `baseUrl`
- [x] 02-02: Wire `geminiPool`, automatic startup sync, Classic retry rotation, Live/TTS rotation, and panel IPC into `sidekick.mjs`

### Phase 3: Settings UI, Rotation Tests & App Bundle
**Goal**: Expose Gemini Key Pool controls in the Settings panel, prove automatic key rotation end-to-end across Classic/TTS/Live in tests, pass the full sidecar suite, and rebuild `/Applications/Jarvis.app`.
**Depends on**: Phase 2
**Requirements**: [UI-01, TEST-01, BUILD-01]
**Success Criteria** (what must be TRUE):
  1. Settings → Model page renders Gemini Key Pool add/remove/status and optional custom base URL controls while `panelpages.test.mjs` passes.
  2. Full `npm test` in `showcase/tauri/sidecar` passes (including key rotation integration checks across Classic, TTS, and Live).
  3. `./build.sh` produces `Jarvis.app` with zero new packages and `/Applications/Jarvis.app` launches cleanly with the updated sidecar.
**Plans**: 2 plans

Plans:
- [x] 03-01: Add Gemini Key Pool UI to `showcase/panel/panel.js` and end-to-end rotation integration tests
- [x] 03-02: Run full `npm test`, rebuild `Jarvis.app`, install to `/Applications`, and verify startup

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Native KeyPool Engine & Encrypted Storage | 1/1 | Complete | 2026-12-06 |
| 2. Sidecar, Classic, TTS, Live & Subagent Wiring | 2/2 | Complete | 2026-12-06 |
| 3. Settings UI, Rotation Tests & App Bundle | 2/2 | Complete | 2026-12-06 |
