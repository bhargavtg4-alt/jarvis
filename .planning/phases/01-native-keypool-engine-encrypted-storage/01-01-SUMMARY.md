---
phase: 01-native-keypool-engine-encrypted-storage
plan: "01"
subsystem: api
tags: [gemini, keypool, secrets, backoff, zero-dependencies]

# Dependency graph
requires: []
provides:
  - "Zero-dependency Gemini KeyPool rotation engine (createKeyPool, maskKey, keyId)"
  - "Gemini baseUrl validator and error classifiers (validGeminiBaseUrl, isInvalidGeminiKeyError, isRetryableGeminiError)"
  - "OS-encrypted Gemini pool persistence helpers (loadPoolKeys, savePoolKeys)"
affects:
  - phase-02-sidecar-integration
  - phase-03-ui-verification-bundle

# Actuals (#2632)
actuals:
  tokens: 5562
  tasks: 2
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Zero-dependency ESM module importing only node:crypto"
    - "Round-robin cursor rotation with per-key exponential backoff (5s to 600s)"
    - "Redacted status() snapshots using 12-char SHA-256 keyId and maskKey previews"

key-files:
  created:
    - showcase/tauri/sidecar/keypool.mjs
    - showcase/tauri/sidecar/test/keypool.test.mjs
  modified: []

key-decisions:
  - "Scrub any matching raw key substrings from lastError inside markFailure() to enforce zero raw-key leakage in status()"
  - "Filter non-string entries in dedupKeys() so malformed JSON array items cannot be coerced into fake API keys"
  - "Check isInvalidGeminiKeyError() before isRetryableGeminiError() so 401/403 or API_KEY_INVALID errors are never retried as transient limits"

patterns-established:
  - "Inject deterministic now() clock into createKeyPool() for unit testing cooldowns and backoff escalation"
  - "Store deduplicated pool keys under POOL_SECRET ('gemini-pool') via secrets.mjs and delete secret when pool empties"

requirements-completed:
  - KEY-01
  - KEY-02
  - KEY-03

coverage:
  - id: D1
    description: "Round-robin KeyPool rotation, exponential backoff (5s -> 600s), permanent max backoff, and success reset with zero external packages"
    requirement: KEY-01
    verification:
      - kind: unit
        ref: "showcase/tauri/sidecar/test/keypool.test.mjs#KeyPool full lifecycle"
        status: pass
    human_judgment: false
  - id: D2
    description: "Redacted status(), maskKey(), and deterministic SHA-256 keyId() with zero raw key exposure"
    requirement: KEY-02
    verification:
      - kind: unit
        ref: "showcase/tauri/sidecar/test/keypool.test.mjs#maskKey & keyId"
        status: pass
    human_judgment: false
  - id: D3
    description: "OS-encrypted loadPoolKeys() and savePoolKeys() persistence via secrets.mjs under 'gemini-pool'"
    requirement: KEY-03
    verification:
      - kind: integration
        ref: "showcase/tauri/sidecar/test/keypool.test.mjs#loadPoolKeys & savePoolKeys"
        status: pass
    human_judgment: false
  - id: D4
    description: "validGeminiBaseUrl(), isInvalidGeminiKeyError(), and isRetryableGeminiError() validation and error classification"
    requirement: KEY-01
    verification:
      - kind: unit
        ref: "showcase/tauri/sidecar/test/keypool.test.mjs#validGeminiBaseUrl & classifiers"
        status: pass
    human_judgment: false

# Metrics
duration: 4min
completed: 2026-12-06
status: complete
---

# Phase 01 Plan 01: Native KeyPool Engine & Encrypted Storage Summary

**Zero-dependency Gemini API key rotation engine (`keypool.mjs`) with round-robin selection, 5s-600s exponential backoff, SHA-256 redaction, URL/error classifiers, and OS-encrypted `secrets.mjs` persistence.**

## Performance

- **Duration:** ~4 min
- **Completed:** 2026-12-06T16:54:21Z
- **Tasks:** 2
- **Files created:** 2 (`showcase/tauri/sidecar/keypool.mjs`, `showcase/tauri/sidecar/test/keypool.test.mjs`)

## Accomplishments

- Implemented `showcase/tauri/sidecar/keypool.mjs` (277 lines) importing only `node:crypto` and exporting all 11 required symbols (`BACKOFF_MIN_MS`, `BACKOFF_MAX_MS`, `POOL_SECRET`, `maskKey`, `keyId`, `validGeminiBaseUrl`, `isRetryableGeminiError`, `isInvalidGeminiKeyError`, `createKeyPool`, `loadPoolKeys`, `savePoolKeys`).
- Built `createKeyPool()` with insertion-ordered deduplication, cursor-based round-robin `nextAvailable()` skipping keys in backoff, doubling backoff (`5s -> 10s -> ... -> 600s`) on retryable errors, immediate `600s` jump on `permanent: true`, backoff reset on `markSuccess()`, key retention across `setKeys()` / `syncKeys()`, and fully redacted `status()` snapshots.
- Implemented `validGeminiBaseUrl()` (HTTP/HTTPS only, userinfo rejection, trailing-slash stripping) and Gemini error classifiers (`isInvalidGeminiKeyError()`, `isRetryableGeminiError()`) distinguishing `401`/`403`/`API_KEY_INVALID` from `429`/`502`/`503`/`504`/`529`/quota errors and unrelated `400` errors.
- Implemented `loadPoolKeys()` and `savePoolKeys()` backed by `secrets.mjs` (`POOL_SECRET = 'gemini-pool'`) with corrupt/non-array JSON guards and secret deletion when empty.
- Created `showcase/tauri/sidecar/test/keypool.test.mjs` (329 lines) covering all exports, edge cases, backoff progression, redaction invariants, and macOS/Windows DPAPI/Linux keyring/`JARVIS_DATA_DIR` persistence via `createSecrets`.

## Task Commits

Git commits are deferred to the orchestrator after wave verification per execution rules (`actuals.commits: 0`).

## Files Created/Modified

- `showcase/tauri/sidecar/keypool.mjs` - Standalone Gemini KeyPool engine, masking/ID helpers, base URL validator, error classifiers, and encrypted pool storage helpers.
- `showcase/tauri/sidecar/test/keypool.test.mjs` - Unit and `secrets.mjs` integration test suite for `keypool.mjs`.

## Decisions Made

- Scrubbed raw key strings from `lastError` in `markFailure()` so upstream errors containing a key cannot leak through `status()`.
- Filtered non-string values in `dedupKeys()` to prevent malformed payloads from coercing objects/numbers into bogus keys.
- Checked `isInvalidGeminiKeyError()` ahead of `isRetryableGeminiError()` so key errors with overlapping status/text (e.g., `403` + `quota`) are never classified as retryable.

## Deviations from Plan

None - plan executed as written (with git commits omitted per orchestrator rule).

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- `showcase/tauri/sidecar/keypool.mjs` exports and behavioral contracts are verified and ready for Phase 2 wiring into `sidekick.mjs`, `agents.mjs`, `gemini.mjs`, `speaker.mjs`, and `live.mjs`.

## Self-Check: PASSED

- Verified `showcase/tauri/sidecar/keypool.mjs` exists (277 lines) and imports only `node:crypto`.
- Verified `showcase/tauri/sidecar/test/keypool.test.mjs` exists (329 lines).
- Verified `showcase/tauri/sidecar/package.json` is unmodified.
- Verified `node showcase/tauri/sidecar/test/keypool.test.mjs`, `cd showcase/tauri/sidecar && node test/secrets.test.mjs && node test/limits.test.mjs`, and `npm --prefix showcase/tauri/sidecar test` all exited 0.
