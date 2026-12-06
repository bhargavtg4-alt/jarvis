# Requirements: Jarvis Native Gemini Key Rotation

**Defined:** 2026-12-06
**Core Value:** Automatic, zero-dependency Google Gemini API key rotation built directly into the Jarvis sidecar on startup across Classic chat, subagents, Gemini TTS, and Gemini Live.

## v1 Requirements

### Core KeyPool & Encrypted Storage (Phase 1)

- [x] **KEY-01**: `keypool.mjs` implements round-robin selection across configured Gemini keys with per-key exponential backoff (`5s` min, `2x` growth, `600s` cap) on retryable failures and reset on success, using zero external dependencies.
- [x] **KEY-02**: `keypool.mjs` exposes `status()` with redacted key previews (`AIza...` masked), `availableIn` seconds, `backoff`, `success`, and `fail` counts, and never logs raw keys.
- [x] **KEY-03**: Multi-key pool persistence uses existing OS-encrypted `secrets.mjs` (`gemini-pool` JSON array) and automatically seeds/syncs existing `auth.resolveApiKey('gemini')` and `secrets.get('gemini-tts')` keys on Jarvis startup so rotation is active automatically without manual setup.

### Sidecar, Classic, TTS, Live & Subagent Integration (Phase 2)

- [x] **WIRE-01**: Classic chat (`sidekick.mjs` `credsFor` / `prompt()`) and background subagents (`agents.mjs`) pick the next available key from `geminiPool`, immediately rotate and retry on retryable Gemini quota/429 errors while other keys remain available, and only mark `limits.mjs` provider cooldown when all keys are in backoff.
- [x] **WIRE-02**: Gemini TTS (`gemini.mjs` + `speaker.mjs` + `sidekick.mjs`) rotates keys from `geminiPool` on `429`/quota failures before audio playback and honors optional custom `baseUrl`.
- [x] **WIRE-03**: Gemini Live (`live.mjs` + `sidekick.mjs` `liveCall`) selects an available key from `geminiPool` per connection and updates key success/failure state on session quota/auth failure or active speech.
- [x] **WIRE-04**: Optional `geminiBaseUrl` setting (`http://127.0.0.1:8000` etc., validated as HTTP(S) URL) is supported for Gemini REST calls (`gg-ai` `baseUrl` and `gemini.mjs`) and exposed via panel IPC (`geminipool`).

### UI, Verification & Bundle (Phase 3)

- [x] **UI-01**: Settings → Model page (`showcase/panel/panel.js`) displays the Gemini key pool (add key, remove key, redacted status badges, and optional custom Gemini base URL) without breaking existing `PANES` checks.
- [x] **TEST-01**: `test/keypool.test.mjs` and sidecar integration tests verify round-robin rotation, backoff/recovery, encrypted persistence, automatic startup sync, and simulated 429 rotation across Classic, TTS, and Live, and full `npm test` passes.
- [x] **BUILD-01**: Release bundle `Jarvis.app` builds cleanly with `./build.sh` and installs/runs at `/Applications/Jarvis.app` with `sidekick.mjs` loading `keypool.mjs` automatically.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Bundling Python FastAPI proxy inside `Jarvis.app` | Adds Python/uvicorn dependencies, port conflicts, plaintext `api_keys.txt`, and cannot proxy Gemini Live WebSockets |
| New npm or Cargo packages | User requested zero extra packages |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| KEY-01 | Phase 1 | Complete |
| KEY-02 | Phase 1 | Complete |
| KEY-03 | Phase 1 | Complete |
| WIRE-01 | Phase 2 | Complete |
| WIRE-02 | Phase 2 | Complete |
| WIRE-03 | Phase 2 | Complete |
| WIRE-04 | Phase 2 | Complete |
| UI-01 | Phase 3 | Complete |
| TEST-01 | Phase 3 | Complete |
| BUILD-01 | Phase 3 | Complete |

**Coverage:**
- v1 requirements: 10 total
- Mapped to phases: 10
- Unmapped: 0

---
*Requirements defined: 2026-12-06*
*Last updated: 2026-12-06 after roadmap creation*
