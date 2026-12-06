---
phase: 02-sidecar-classic-tts-live-subagent-wiring
plan: "01"
subsystem: speech-and-live
tags: [gemini, tts, live, keypool, baseUrl, zero-dependencies]

# Dependency graph
requires:
  - phase: 01-native-keypool-engine-encrypted-storage
    provides: "createKeyPool, isInvalidGeminiKeyError, isRetryableGeminiError in keypool.mjs"
provides:
  - "Custom baseUrl support and HTTP status/headers error metadata in geminiAccount and GeminiVoice (gemini.mjs)"
  - "setBaseUrl, setKeyPool, pre-audio Gemini key rotation, and markSuccess/markFailure lifecycle in createSpeaker (speaker.mjs)"
  - "onKeySuccess/onKeyFailure hooks, 429/too-many-requests quota classification, and per-connection key rotation in createLive (live.mjs)"
affects:
  - phase-02-wave-02-sidekick-wiring
  - phase-03-ui-verification-bundle

# Actuals (#2632)
actuals:
  tokens: 9464
  tasks: 3
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "apiBase(baseUrl) normalization stripping whitespace and trailing slashes with GEMINI_API fallback"
    - "Explicit single-key override (explicitKey) preserving voiceKeyLogin probe semantics alongside pool rotation"
    - "Per-call/per-turn triedKeys set preventing infinite rotation loops across speaker.mjs and live.mjs"

key-files:
  created: []
  modified:
    - showcase/tauri/sidecar/gemini.mjs
    - showcase/tauri/sidecar/speaker.mjs
    - showcase/tauri/sidecar/live.mjs
    - showcase/tauri/sidecar/test/gemini.test.mjs
    - showcase/tauri/sidecar/test/speaker.test.mjs
    - showcase/tauri/sidecar/test/live.test.mjs

key-decisions:
  - "Do not auto-call check() inside setKeyPool(pool) so setting the pool does not advance the round-robin cursor or trigger unrequested network calls before the first reply"
  - "Clear handle = null on Live key rotation so the new key opens a fresh session without an incompatible resumption handle"
  - "Pass baseUrl to P.Voice and P.account only when P.id === 'gemini' so Fish Audio transport never receives Gemini base URLs"

patterns-established:
  - "Track keyMarked per speech connection in speaker.mjs so markSuccess() fires at most once across onAudio and onEnd"
  - "Track reportedOk per WebSocket connection in live.mjs so onKeySuccess() fires once on the first server message rather than socket handshake"

requirements-completed:
  - WIRE-02
  - WIRE-03
  - WIRE-04

# Metrics
duration: 6min
completed: 2026-12-06
status: complete
---

# Phase 02 Plan 01: Gemini TTS & Live Key-Rotation and Base URL Wiring Summary

**Custom `baseUrl` routing and HTTP status/headers preservation in `gemini.mjs`, pre-audio `keyPool` rotation and lifecycle reporting in `speaker.mjs`, and 429 quota classification with `onKeySuccess`/`onKeyFailure` key rotation in `live.mjs`.**

## Performance

- **Duration:** ~6 min
- **Completed:** 2026-12-06
- **Tasks:** 3
- **Files modified:** 6

## Accomplishments

- Updated `showcase/tauri/sidecar/gemini.mjs` with `apiBase(baseUrl)` normalization, `baseUrl` support in `geminiAccount()` and `GeminiVoice`, `{ status, headers }` error attachment on non-OK HTTP responses, and `status` attachment from `m.error.code ?? m.error.status` on SSE error events.
- Updated `showcase/tauri/sidecar/speaker.mjs` with `setBaseUrl(url)`, `setKeyPool(pool)`, `explicitKey` preservation in `setKey(k)`, `resolveKey()` / `fallbackKey()` key resolution, `baseUrl` forwarding to Gemini `Voice`/`account`, pre-audio retryable/invalid-key rotation with sentence/end replay on the same model, and `markSuccess`/`markFailure` lifecycle reporting.
- Updated `showcase/tauri/sidecar/live.mjs` to classify `\b429\b` and `too many requests` as `'quota'`, emit `onKeySuccess(activeKey)` once per socket on the first server message in `onMessage`, and rotate across untried keys (bounded by `triedKeys.size < 10`, clearing stale resumption `handle`) on `'key'`/`'quota'` failures when `key` is a function.
- Expanded unit tests in `showcase/tauri/sidecar/test/gemini.test.mjs`, `showcase/tauri/sidecar/test/speaker.test.mjs`, and `showcase/tauri/sidecar/test/live.test.mjs` covering custom `baseUrl`, 429/quota classification, pre-audio TTS key rotation, Live key-pool rotation, handle clearing, retry bounds, and exhaustion error reporting.

## Task Commits

Git commits are omitted per execution rules (`actuals.commits: 0`).

## Files Created/Modified

- `showcase/tauri/sidecar/gemini.mjs` - Custom `baseUrl` routing and HTTP/SSE error metadata.
- `showcase/tauri/sidecar/speaker.mjs` - `setBaseUrl`, `setKeyPool`, `resolveKey`, pre-audio Gemini key rotation, and `markSuccess`/`markFailure` hooks.
- `showcase/tauri/sidecar/live.mjs` - `429` quota classification, `onKeySuccess`/`onKeyFailure` hooks, and per-connection key rotation.
- `showcase/tauri/sidecar/test/gemini.test.mjs` - Tests for normalized `baseUrl` and error `status`/`headers`.
- `showcase/tauri/sidecar/test/speaker.test.mjs` - Tests for `setBaseUrl`, `setKeyPool`, explicit `setKey` override, pre-audio 429 rotation, and pool exhaustion.
- `showcase/tauri/sidecar/test/live.test.mjs` - Tests for `reasonFor` 429 classification, `onKeySuccess`, `onKeyFailure`, rotation with handle clearing, and max-10 bound.

## Decisions Made

- Kept `setKeyPool(pool)` free of implicit `check()` calls so initializing the pool does not advance `nextAvailable()` cursor ahead of the first TTS reply.
- Scoped `baseUrl` forwarding in `speaker.mjs` to `P.id === 'gemini'` so Fish Audio calls remain unaffected.
- Returned `open(false, next)` from `handleKeyFailure` in `live.mjs` so `await live.start()` waits through handshake-time key rotations until a connection succeeds or keys exhaust.

## Deviations from Plan

None - plan executed as written (with git commits omitted per caller instructions).

## Issues Encountered

None.

## User Setup Required

None.

## Next Phase Readiness

- `gemini.mjs`, `speaker.mjs`, and `live.mjs` are ready for Wave 2 (`sidekick.mjs`) to wire `geminiPool` and `config.geminiBaseUrl`.

## Self-Check: PASSED

- Verified all 6 target files exist and `showcase/tauri/sidecar/package.json` is untouched.
- Verified `cd showcase/tauri/sidecar && node test/gemini.test.mjs && node test/speaker.test.mjs && node test/live.test.mjs && node test/livebrain.test.mjs && node test/livecall.test.mjs` exited with code 0.
