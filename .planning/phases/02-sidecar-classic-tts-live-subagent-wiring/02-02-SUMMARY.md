---
phase: 02-sidecar-classic-tts-live-subagent-wiring
plan: "02"
subsystem: sidecar-orchestration
tags: [gemini, keypool, classic, tts, live, subagents, ipc, zero-dependencies]

# Dependency graph
requires:
  - phase: 01-native-keypool-engine-encrypted-storage
    provides: "createKeyPool, loadPoolKeys, savePoolKeys, validGeminiBaseUrl, isRetryableGeminiError, isInvalidGeminiKeyError, POOL_SECRET in keypool.mjs"
  - phase: 02-sidecar-classic-tts-live-subagent-wiring
    plan: "01"
    provides: "Custom baseUrl and keyPool rotation hooks in gemini.mjs, speaker.mjs, and live.mjs"
provides:
  - "Automatic startup and delayed-unlock hydration of geminiPool from gemini-pool, auth, and gemini-tts in sidekick.mjs"
  - "Async credsFor() with round-robin key rotation, 429 cooldown errors, peek mode for metadata reads, and config.geminiBaseUrl override"
  - "Classic prompt() per-turn key-rotation retry before limits.mark() or backup provider fallback"
  - "Gemini TTS (speech) and Gemini Live (liveCall) pool wiring without explicitKey override"
  - "Redacted panelState().geminiPool status and geminipool stdin IPC (add, remove, baseurl)"
affects:
  - phase-03-ui-verification-bundle

# Actuals (#2632)
actuals:
  tokens: 6451
  tasks: 3
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "syncGeminiPool() deduplicating gemini-pool, auth, and gemini-tts while preserving KeyState backoff entries"
    - "credsFor(..., { peek: true }) in readyAgent and agentModel so round-robin selection advances once per execution turn"
    - "useTts('gemini') skipping speech.setKey() when key === undefined and geminiPool.hasAny() to keep explicitKey=false"

key-files:
  created: []
  modified:
    - showcase/tauri/sidecar/sidekick.mjs

key-decisions:
  - "Track poolReadOk in syncGeminiPool() so a locked keychain read failure does not overwrite stored gemini-pool keys"
  - "Pass { peek: true } from readyAgent() and agentModel() when reading baseUrl/accountId ahead of execution"
  - "Keep retryInfo.keyRotate retries free of handoff notes in routeForTurn() and preserve retryCount for backup fallback if all keys exhaust"

patterns-established:
  - "Capture activeTurnGeminiKey inside makeAgent()'s resolveCredentials callback for exact markSuccess/markFailure attribution in prompt()"
  - "Run key-rotation retry in prompt() catch block before limitFrom()/limits.mark() regardless of config.backups or config.hybrid"

requirements-completed:
  - WIRE-01
  - WIRE-02
  - WIRE-03
  - WIRE-04

# Metrics
duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 02 Plan 02: Sidekick Gemini KeyPool & Base URL Wiring Summary

**Startup `geminiPool` hydration, `credsFor`/`prompt()` rotation retries, TTS/Live pool integration, and redacted `geminipool` panel IPC wired into `sidekick.mjs`.**

## Performance

- **Duration:** ~5 min
- **Completed:** 2026-12-06
- **Tasks:** 3
- **Files modified:** 1 (`showcase/tauri/sidecar/sidekick.mjs`)

## Accomplishments

- Added `geminiBaseUrl: ''` to `DEFAULTS` (normalized with `validGeminiBaseUrl()` on load) and created `geminiPool` + `syncGeminiPool()` in `showcase/tauri/sidecar/sidekick.mjs`, hydrating on startup after `refreshAuth()` and on `voiceKeysLoaded` `retryLoad` retries.
- Updated `credsFor()` to `async` with `{ peek = false }` support, `geminiPool` round-robin key selection, `429` + `retryAfter` error throwing when all pool keys are cooling down, and `validGeminiBaseUrl(config.geminiBaseUrl)` forwarding across Classic, subagents (`agents.mjs`), and `sideRoute()`.
- Updated `useTts('gemini')` to configure `speech.setBaseUrl` and `speech.setKeyPool(geminiPool)` without calling `speech.setKey()` when `key === undefined` and `geminiPool.hasAny()`, preserving `explicitKey = false`, and wired `liveCall.makeBrain` with dynamic `key`, `onKeySuccess`, and `onKeyFailure` callbacks.
- Implemented Classic `prompt()` per-turn key tracking (`activeTurnGeminiKey`), `geminiPool.markSuccess()` on clean completion, and bounded pre-`limits.mark` key-rotation retries (`retryInfo.keyRotate`) with `routeForTurn()` returning `null`, plus `syncGeminiPool` hooks in `apiKeyLogin`, `signOut`, `voiceKeyLogin`, and `removeVoiceKey`.
- Added redacted `panelState().geminiPool` (`{ ...geminiPool.status(), baseUrl: config.geminiBaseUrl || '' }`) and `onGeminiPool(m)` IPC handling `add`, `remove` (primary `m.id` with `m.preview`/`m.index` fallbacks), and `baseurl` (`m.url` with `m.baseUrl` fallback).

## Task Commits

Git commits are omitted per execution rules (`actuals.commits: 0`).

## Files Created/Modified

- `showcase/tauri/sidecar/sidekick.mjs` - Startup `geminiPool` hydration, `credsFor` / `prompt()` rotation retry, TTS/Live pool integration, `auth`/`secrets` sync hooks, and `geminipool` panel state & IPC.

## Decisions Made

- Guarded `syncGeminiPool()` persistence with `poolReadOk` when `loadPoolKeys(secrets)` throws (e.g., locked keychain) so transient read failures do not overwrite saved keys.
- Used `credsFor(..., { peek: true })` in `readyAgent()` and `agentModel()` so preflight `baseUrl`/`accountId` reads do not advance the round-robin cursor ahead of the actual turn or subagent request.
- Checked `retryInfo?.keyRotate` in `routeForTurn()` before `because(...)` so rotating keys within Gemini injects no model-handoff note.

## Deviations from Plan

None - plan executed as written (with git commits omitted per caller instructions).

## Issues Encountered

None.

## User Setup Required

None.

## Next Phase Readiness

- `sidekick.mjs` now integrates `geminiPool` and `config.geminiBaseUrl` across Classic, subagents, TTS, Live, and panel IPC, ready for Phase 3 UI/integration tests and bundle verification.

## Self-Check: PASSED

- Verified `showcase/tauri/sidecar/sidekick.mjs` syntax (`node --check sidekick.mjs`) and rotation wiring (`geminiPool.markFailure`, `geminiPool.markSuccess`, `keyRotate`).
- Verified `showcase/tauri/sidecar/package.json` is untouched.
- Verified `cd showcase/tauri/sidecar && node test/cp11-12-sidecar.test.mjs && node test/brainsetup-sidecar.test.mjs && node test/e2e-classic.test.mjs && node test/e2e-live.test.mjs && node test/panelpages.test.mjs` exited with code 0.
