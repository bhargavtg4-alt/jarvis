---
milestone: v1.0
name: Jarvis Native Gemini Key Rotation
verified: 2026-12-06T17:26:00Z
status: passed
score: 10/10 requirements verified (Phases 1-3)
phases_verified:
  - 01-native-keypool-engine-encrypted-storage
  - 02-sidecar-classic-tts-live-subagent-wiring
  - 03-settings-ui-rotation-tests-app-bundle
behavior_unverified: 0
overrides_applied: 0
covered_files:
  - showcase/tauri/sidecar/keypool.mjs
  - showcase/tauri/sidecar/secrets.mjs
  - showcase/tauri/sidecar/gemini.mjs
  - showcase/tauri/sidecar/speaker.mjs
  - showcase/tauri/sidecar/live.mjs
  - showcase/tauri/sidecar/sidekick.mjs
  - showcase/tauri/sidecar/agents.mjs
  - showcase/tauri/sidecar/agentrun.mjs
  - showcase/panel/panel.js
  - showcase/tauri/sidecar/test/keypool.test.mjs
  - showcase/tauri/sidecar/test/keyrotation.test.mjs
  - showcase/tauri/sidecar/test/gemini.test.mjs
  - showcase/tauri/sidecar/test/speaker.test.mjs
  - showcase/tauri/sidecar/test/live.test.mjs
  - showcase/tauri/sidecar/test/panelpages.test.mjs
---

# Jarvis Native Gemini Key Rotation — Verification Report

**Milestone:** v1.0 — Jarvis Native Gemini Key Rotation
**Verified:** 2026-12-06T17:26:00Z
**Status:** `passed`
**Score:** 10/10 requirements verified across Phases 1, 2, and 3

## Goal Achievement Summary

All 3 phases of **Jarvis Native Gemini Key Rotation** are verified against `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, the actual working-tree codebase, automated sidecar and Rust test suites, dependency manifests/lockfiles, and the installed `/Applications/Jarvis.app` release bundle.

---

## Requirements Coverage (`KEY-01..03`, `WIRE-01..04`, `UI-01`, `TEST-01`, `BUILD-01`)

| Requirement | Phase | Status | Concrete Codebase & Execution Evidence |
| --- | --- | --- | --- |
| **KEY-01** | Phase 1 | ✓ SATISFIED | `showcase/tauri/sidecar/keypool.mjs` imports only `node:crypto` (L4), defines `BACKOFF_MIN_MS = 5_000` (L6) and `BACKOFF_MAX_MS = 600_000` (L7), implements cursor round-robin `nextAvailable()` skipping cooling keys (L158-170), doubles backoff up to `600s` (or immediate `maxBackoffMs` when `permanent: true`) in `markFailure()` (L182-198), and resets `backoffMs`/`bannedUntil`/`lastError` in `markSuccess()` (L172-180). `isInvalidGeminiKeyError()` and `isRetryableGeminiError()` classify `401`/`403`/`API_KEY_INVALID` vs `429`/`502`/`503`/`504`/`529`/quota errors (L22-80). |
| **KEY-02** | Phase 1 | ✓ SATISFIED | `keypool.mjs` implements `maskKey()` (`****` for `<= 12` chars, `${8}…${4}` otherwise, L11-15), deterministic 12-char SHA-256 `keyId()` (L18-20), scrubs raw keys from `lastError` in `markFailure()` (L188-191), and exposes `status()` returning `{ count, available, keys: [{ id, preview, available, availableInSec, backoffSec, success, fail, lastError }] }` (L222-240) with zero raw key logging. |
| **KEY-03** | Phase 1 | ✓ SATISFIED | `keypool.mjs` exports `POOL_SECRET = 'gemini-pool'` (L8), `loadPoolKeys()` (L259-266), and `savePoolKeys()` (L269-277) backed by OS-encrypted `secrets.mjs` (`keychain` via `jarvis-hands`, Windows `dpapi`, Linux `keyring`, `JARVIS_DATA_DIR` test file; L43-141, with serialized `fileStore` writes and random `.tmp` suffixes at L69-89). `sidekick.mjs` defines `syncGeminiPool()` / `syncGeminiPoolNow()` (L293-340) merging `loadPoolKeys(secrets)`, `brainGeminiKey()` (`auth.resolveApiKey('gemini')`, L258), and `secrets.get('gemini-tts')` (L307), executed at startup (`await syncGeminiPool()`, L3345) and inside `voiceKeysLoaded = retryLoad(...)` (L386). |
| **WIRE-01** | Phase 2 | ✓ SATISFIED | `sidekick.mjs` `credsFor()` (L736-758) selects `geminiPool.nextAvailable()?.key` (or `exportKeys()[0]` under `peek: true`), throws `429` with `retryAfter` once all keys are cooling down (L749-755). `makeAgent()` captures `activeTurnGeminiKey` inside `resolveCredentials` (L1157-1161). `prompt()` calls `geminiPool.markSuccess(activeTurnGeminiKey)` on clean completion (L1735-1737), rotates via `retryNext` (`keyRotate: true`) on `isRetryableGeminiError(err) || isInvalidGeminiKeyError(err)` while `geminiPool.availableCount() > 0` (L1754-1766), bypasses handoff notes in `routeForTurn()` when `retryInfo?.keyRotate` is set (L716), and only evaluates `limitFrom(err)` / `limits.mark(...)` when `retryNext` is null (L1769-1777). Background subagents call `config.creds(a.model)` (`agents.mjs` L417 -> `sidekick.mjs` L821 `credsFor`) and receive `baseUrl` via `agentModel()` (`credsFor(..., { peek: true })`, L1098-1103) into `agentrun.mjs` (L124-129). |
| **WIRE-02** | Phase 2 | ✓ SATISFIED | `gemini.mjs` adds `apiBase(baseUrl)` (L9), `baseUrl` support in `geminiAccount()` (L72-82) and `GeminiVoice` (L91-93, L133), `{ status, headers }` attachment on HTTP errors (L139), and SSE `m.error` `status` attachment (L150-151). `speaker.mjs` adds `setBaseUrl()` (L420-423), `setKeyPool()` (L424-435), `explicitKey` tracking in `setKey()` (L412-419), `resolveKey()`/`fallbackKey()`/`geminiOpts()` (L92-95), pre-audio pool rotation across untried keys replaying `said`/`ended` (L360-381), and `markSuccess`/`markFailure` calls (L347-366). `sidekick.mjs` wires `speech.setBaseUrl` and `speech.setKeyPool` in `syncGeminiPoolNow()` (L335-338) and `useTts()` (L360-374) without `setKey()` when `key === undefined` and `geminiPool.hasAny()`. |
| **WIRE-03** | Phase 2 | ✓ SATISFIED | `live.mjs` classifies `\b429\b` and `too many requests` as `'quota'` in `reasonFor()` (L29-34), accepts function `key` + `onKeySuccess` + `onKeyFailure` in `createLive()` (L44), invokes `onKeySuccess(activeKey)` once per connection on the first server message in `onMessage()` (L84), and rotates across untried keys (`triedKeys.size < 10`, clearing `handle = null`) in `handleKeyFailure()` (L120-134) from both `onClose()` (L136-142) and `open()` catch (L169-174). `sidekick.mjs` `makeLiveBrain()` (L1534-1551) wires dynamic `geminiPool.nextAvailable()?.key`, `geminiPool.markSuccess`, and `geminiPool.markFailure` into `createLiveBrain`. |
| **WIRE-04** | Phase 2 | ✓ SATISFIED | `keypool.mjs` `validGeminiBaseUrl()` (L55-63) validates `http://`/`https://` URLs, rejects userinfo/missing host, and trims trailing slashes. `sidekick.mjs` defines `DEFAULTS.geminiBaseUrl = ''` (L157), normalizes it on config load (L215), forwards `customBase` from `credsFor()` (L745, L757) to `makeAgent()` (L1162), `agentModel()` (L1102), and `speech.setBaseUrl()` (L336, L362, L2518), exposes `panelState().geminiPool.baseUrl` (L2578), and handles `geminipool` IPC (`add`, `remove`, `baseurl`) in `onGeminiPool()` (L2436-2522, L3289). |
| **UI-01** | Phase 3 | ✓ SATISFIED | `showcase/panel/panel.js` implements `gpState()` (L578-581) and `geminiPoolGroup()` (L582-656) mounted in `modelPage()` Default tab (L691), rendering ready/cooldown LED badges, masked `k.preview`, `Ready` / `Cooldown Xs (backoff Ys)` counters, `k.lastError`, `Remove` links, `#gp-key` password input + `Add key`, `#gp-baseurl` + `Save URL`/`Clear`, inline `[role="alert"]` errors via `window.__panel` `geminipool_error` (L1475-1480), and `preview()` simulation (L1648-1670). `PANES` keys (L1308) remain identical to `showcase/panel/index.html`, verified by `test/panelpages.test.mjs` and `test/keyrotation.test.mjs` Block 1. |
| **TEST-01** | Phase 3 | ✓ SATISFIED | `showcase/tauri/sidecar/test/keypool.test.mjs` (329 lines), `test/keyrotation.test.mjs` (829 lines, 5 E2E integration blocks across `panel.js` UI/IPC, `sidekick.mjs` startup sync, Classic + subagent 429 failover & `limits.mjs` gating, Gemini TTS 429 + `baseUrl`, and Gemini Live quota failover), `test/gemini.test.mjs`, `test/speaker.test.mjs`, and `test/live.test.mjs` all pass. Full `cd showcase/tauri/sidecar && npm test` (106 `*.test.mjs` files; `winopen.test.mjs` skipped on macOS) exited `0` in `2m15s`. |
| **BUILD-01** | Phase 3 | ✓ SATISFIED | `/Applications/Jarvis.app` exists (`2026-12-06 22:51`), passes `codesign -v /Applications/Jarvis.app`, embeds `showcase/panel/panel.js` matching `showcase/tauri/dist/panel/panel.js` (`cmp -s` exit 0), ships bundled `/Applications/Jarvis.app/Contents/Resources/sidecar/sidekick.mjs` matching `showcase/tauri/sidecar/dist/sidekick.mjs` and `showcase/tauri/src-tauri/target/release/bundle/macos/Jarvis.app/Contents/Resources/sidecar/sidekick.mjs` (`cmp -s` exit 0) with `createKeyPool` (2 matches) and `syncGeminiPool`/`onGeminiPool`/`validGeminiBaseUrl` (35 matches), passes `jarvis-node --check` (exit 0), and is actively running (`jarvis` PID `31748`, `jarvis-node .../sidekick.mjs` PID `31758`, `jarvis-voice` PID `31850`). |

---

## Phase-by-Phase Verification

### Phase 1: Native KeyPool Engine & Encrypted Storage (`KEY-01..03`)
- **Success Criterion 1 (Round-robin, backoff escalation `5s..600s`, reset on success):** Verified in `showcase/tauri/sidecar/keypool.mjs` (`BACKOFF_MIN_MS = 5_000`, `BACKOFF_MAX_MS = 600_000`, `nextAvailable`, `markFailure`, `markSuccess`) and exercised step-by-step (`5 -> 10 -> 20 -> 40 -> 80 -> 160 -> 320 -> 600 -> 600` seconds) in `showcase/tauri/sidecar/test/keypool.test.mjs` (L176-198).
- **Success Criterion 2 (Encrypted `gemini-pool` persistence & startup merge without duplicates/leaks):** Verified in `keypool.mjs` (`loadPoolKeys`, `savePoolKeys`), `secrets.mjs` (serialized `fileStore` + OS keystores), and `sidekick.mjs` (`syncGeminiPoolNow`), plus `test/keypool.test.mjs` (L242-327) and `test/keyrotation.test.mjs` Block 2 (L284-375).
- **Success Criterion 3 (`node test/keypool.test.mjs` passes):** Verified via `npm test` (`keypool tests: passed`, exit 0).

### Phase 2: Sidecar, Classic, TTS, Live & Subagent Wiring (`WIRE-01..04`)
- **Success Criterion 1 (Automatic startup hydration of `geminiPool`):** Verified in `sidekick.mjs` (`await syncGeminiPool()` at L3345 and in `voiceKeysLoaded` at L386) and `test/keyrotation.test.mjs` Block 2 (spawns `sidekick.mjs` with seeded `auth.json` + `gemini-tts`, confirms `panelState().geminiPool.count === 2` immediately on `panel_open`).
- **Success Criterion 2 (429/quota rotation across Classic, subagents, TTS, Live before fallback):** Verified in `sidekick.mjs` (`credsFor`, `prompt()`, `makeLiveBrain`), `agents.mjs` / `agentrun.mjs`, `gemini.mjs`, `speaker.mjs`, and `live.mjs`, and proven end-to-end in `test/keyrotation.test.mjs` Blocks 3, 4, and 5 plus `test/speaker.test.mjs` and `test/live.test.mjs`.
- **Success Criterion 3 (`geminiBaseUrl` routing):** Verified in `keypool.mjs` (`validGeminiBaseUrl`), `gemini.mjs` (`apiBase`), `speaker.mjs` (`setBaseUrl`), `sidekick.mjs` (`credsFor`, `makeAgent`, `agentModel`, `useTts`, `onGeminiPool`), and `test/keyrotation.test.mjs` Blocks 2, 3, and 4.

### Phase 3: Settings UI, Rotation Tests & App Bundle (`UI-01`, `TEST-01`, `BUILD-01`)
- **Success Criterion 1 (Settings → Model UI & `panelpages.test.mjs`):** Verified `geminiPoolGroup()` in `showcase/panel/panel.js`, `panel pages tests: passed`, and `test/keyrotation.test.mjs` Block 1 (`linkedom` + `node:vm` DOM/IPC verification with zero raw keys in DOM).
- **Success Criterion 2 (Full `npm test` pass):** Verified `cd showcase/tauri/sidecar && npm test` exited `0` (106 test files discovered by `test/run.mjs`; `winopen.test.mjs` skipped on macOS).
- **Success Criterion 3 (Zero new packages & `/Applications/Jarvis.app` bundle):** Verified zero changes to `package.json`, `package-lock.json`, `Cargo.toml`, and `Cargo.lock`, verified bundle artifacts match `/Applications/Jarvis.app`, `codesign -v` passes, `jarvis-node --check` exits `0`, and `Jarvis.app` + `sidekick.mjs` processes are running.

---

## Zero New Dependencies & Anti-Pattern Check

- **Dependency manifests & lockfiles (`git status` / `git diff HEAD`):**
  - `showcase/tauri/sidecar/package.json`: clean (unmodified)
  - `showcase/tauri/sidecar/package-lock.json`: clean (unmodified)
  - `showcase/tauri/src-tauri/Cargo.toml`: clean (unmodified)
  - `showcase/tauri/src-tauri/Cargo.lock`: clean (unmodified)
  - `showcase/tauri/sidecar/keypool.mjs` imports only `node:crypto` (L4).
- **Debt markers scan:** `grep -n -E "TBD|FIXME|XXX|TODO|HACK|PLACEHOLDER"` across `keypool.mjs`, `gemini.mjs`, `speaker.mjs`, `live.mjs`, `secrets.mjs`, and `showcase/panel/panel.js` returned zero matches.

## Automated Checks Run During Verification

| Check | Command | Result |
| --- | --- | --- |
| Full Sidecar Test Suite | `cd showcase/tauri/sidecar && npm test` | Exit `0` (`2m15s`; all 106 `test/*.test.mjs` suites executed; `winopen.test.mjs` skipped on macOS) |
| Rust Shell Unit Tests | `cargo test --locked --manifest-path showcase/tauri/src-tauri/Cargo.toml` | Exit `0` (`27 passed; 0 failed`) |
| Bundle Parity & Code Signature | `cmp -s` (`dist/sidekick.mjs`, `dist/panel/panel.js`, bundle vs `/Applications/Jarvis.app`) & `codesign -v /Applications/Jarvis.app` | Exit `0` (`sidekick.mjs matches dist`, `panel.js matches dist`, `Applications Jarvis.app matches bundle`, `codesign OK`) |
| Bundled Sidekick Syntax & Runtime | `/Applications/Jarvis.app/Contents/MacOS/jarvis-node --check /Applications/Jarvis.app/Contents/Resources/sidecar/sidekick.mjs` & `pgrep -fl "Jarvis.app"` | Exit `0`; running PIDs `31748` (`jarvis`), `31758` (`jarvis-node .../sidekick.mjs`), `31850` (`jarvis-voice`) |

---

_Verified: 2026-12-06T17:26:00Z_
_Verifier: gsd-verifier_
