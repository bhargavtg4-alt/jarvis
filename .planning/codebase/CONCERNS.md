---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
# Codebase Concerns

**Analysis Date:** 2026-12-06

## Tech Debt

**Monolithic Sidecar Orchestrator:**
- Issue: `showcase/tauri/sidecar/sidekick.mjs` (3,249 lines) combines config migration, auth/model routing, prompt assembly, Classic and Live session orchestration, compaction, background memory/skill extraction, reminders, scheduled jobs, focus mode, sync scheduling, onboarding state, tray menu dispatching, and stdio IPC in a single file. It also executes top-level side effects on import (`mkdirSync(WORKDIR)`, `openAuth()`, `loadLatestSession()`, `createInterface({ input: process.stdin })`, `setInterval` timers), preventing direct module import in unit tests.
- Files: `showcase/tauri/sidecar/sidekick.mjs`
- Impact: Any change to IPC handlers, routing, or session lifecycle risks regressions across unrelated features and cannot be unit-tested in isolation.
- Fix approach: Extract IPC dispatch, model routing/failover, compaction/memory passes, and scheduled jobs/reminders into standalone modules initialized via explicit `start()` entrypoints.

**Large Monolithic Shell, Helper, and UI Files:**
- Issue: Core components exceed 1,000–2,300 lines per file with tightly coupled state and rendering/FFI logic: `showcase/jarvis/ink.js` (2,386 lines), `showcase/tauri/src-tauri/hands/main.swift` (2,274 lines), `showcase/tauri/src-tauri/src/main.rs` (2,093 lines), `showcase/tauri/src-tauri/voice/main.swift` (1,792 lines), `showcase/onboarding/onboarding.js` (1,605 lines), `showcase/panel/panel.js` (1,568 lines), `showcase/jarvis/agent.js` (1,328 lines), `showcase/tauri/sidecar/tools.mjs` (1,280 lines), `showcase/tauri/src-tauri/voice-win/src/main.rs` (1,239 lines), and `showcase/tauri/src-tauri/hands-win/src/act.rs` (1,011 lines).
- Files: `showcase/jarvis/ink.js`, `showcase/tauri/src-tauri/hands/main.swift`, `showcase/tauri/src-tauri/src/main.rs`, `showcase/tauri/src-tauri/voice/main.swift`, `showcase/onboarding/onboarding.js`, `showcase/panel/panel.js`, `showcase/jarvis/agent.js`, `showcase/tauri/sidecar/tools.mjs`, `showcase/tauri/src-tauri/voice-win/src/main.rs`, `showcase/tauri/src-tauri/hands-win/src/act.rs`
- Impact: High cognitive load, merge conflicts, and difficulty isolating platform-specific bugs.
- Fix approach: Split `main.rs` by window/domain (`overlays.rs`, `panel.rs`, `onboarding.rs`, `ipc.rs`, `macos_notch.rs`) and split `ink.js` card renderers from canvas geometry/animation loops.

**Duplicated Safety Rules Across Languages:**
- Issue: `RISKY_CLICK` and `HANDS_OFF` lists are manually duplicated across JS, Swift, and Rust. Comments explicitly note they must be kept in sync by hand.
- Files: `showcase/tauri/sidecar/safety.mjs`, `showcase/tauri/src-tauri/hands/main.swift`, `showcase/tauri/src-tauri/hands-win/src/logic.rs`
- Impact: Adding a risky click keyword or protected terminal/password manager in one language leaves the other platform helper unprotected or inconsistent.
- Fix approach: Generate the Swift/Rust constants from a shared JSON definition at build time (via `showcase/tauri/src-tauri/build.rs` or a pre-build script) and add a cross-language parity check to CI.

**Legacy "Roamies" & `~/.gg` Migration Residue:**
- Issue: Pre-rename migration and compatibility logic (`~/Roamies` → `~/Jarvis`, `~/.gg/sidekick` → `~/Jarvis/Data`, `@roamies-secret`, `Roamies Sync`, Windows `Roamies` Run key) is spread across multiple layers.
- Files: `showcase/tauri/sidecar/datadir.mjs`, `showcase/tauri/sidecar/mcp.mjs`, `showcase/tauri/sidecar/sync.mjs`, `showcase/tauri/src-tauri/src/main.rs`, `get.ps1`
- Impact: Complicates reasoning about data directory resolution and log paths (e.g., `log_path` in `main.rs` writes to `~/.gg` if `Jarvis/Data` does not exist yet).
- Fix approach: Consolidate migration version tracking into a single manifest marker once the transition window closes.

**Disabled Updater Scaffolding & Documentation Drift:**
- Issue: In-app auto-updating is disabled (`UPDATES_ENABLED: bool = false`, `tauri_plugin_updater` unregistered from `tauri::Builder`, `createUpdaterArtifacts: false`, `.github/workflows/update-feed.yml` restricted to `workflow_dispatch`), yet `tauri-plugin-updater = "=2.14.1"` remains in `Cargo.toml`, update polling runs every 6 hours in `sidekick.mjs`, and `AGENTS.md` still describes active `latest.json` / `updates` branch behavior.
- Files: `showcase/tauri/src-tauri/src/main.rs`, `showcase/tauri/src-tauri/Cargo.toml`, `showcase/tauri/src-tauri/tauri.conf.json`, `showcase/tauri/sidecar/sidekick.mjs`, `.github/workflows/update-feed.yml`, `AGENTS.md`
- Impact: Dead binary bloat, misleading developer documentation, and wasted periodic update checks that always return `{ state: "off" }`.
- Fix approach: Either re-enable signed updater artifacts with `TAURI_SIGNING_PRIVATE_KEY` or feature-gate `tauri-plugin-updater` and remove the 6-hour polling timer when `UPDATES_ENABLED` is `false`.

**No Linter or Static Formatter Configured:**
- Issue: No ESLint, Biome, Prettier, or CI `cargo clippy` gate exists (`AGENTS.md` confirms no linter is configured).
- Files: `.github/workflows/ci.yml`, `showcase/tauri/sidecar/package.json`, `AGENTS.md`
- Impact: Unused code, inconsistent formatting, and subtle Rust/JS lint issues can land in `main`.
- Fix approach: Add `biome` or `eslint` for `showcase/` and `cargo clippy -- -D warnings` to `.github/workflows/ci.yml`.

## Known Bugs

**Silent Error Swallowing in Persistence and IPC:**
- Issue: `writeJson` in `showcase/tauri/sidecar/store.mjs` catches all errors and returns a resolved promise after logging to `console.error`. Similarly, `logLine` and `logUsage` in `showcase/tauri/sidecar/sidekick.mjs` swallow errors via `.catch(() => {})`, and `showcase/tauri/src-tauri/src/main.rs` ignores errors on `w.eval(...)`, `writeln!(stdin, ...)`, and `set_ignore_cursor_events(...)` with `let _ = ...`.
- Symptoms: Disk-full/permission failures on `settings.json`, `memory.json`, or session saves appear to succeed to callers; dead webviews or broken sidecar stdin pipes fail silently.
- Files: `showcase/tauri/sidecar/store.mjs`, `showcase/tauri/sidecar/sidekick.mjs`, `showcase/tauri/src-tauri/src/main.rs`
- Trigger: Disk quota exhaustion, read-only filesystem, or webview teardown mid-IPC.
- Workaround: Inspect `~/Jarvis/Data/logs/` or `sidekick.log` manually.

**Unawaited Session Writes Before Exit:**
- Issue: `syncSession()` in `showcase/tauri/sidecar/sidekick.mjs` invokes `saveSession(session)` without awaiting completion, and stdin close races `flushWrites()` against a fixed 3,000 ms timeout before `process.exit(0)`.
- Symptoms: Under heavy disk I/O at shutdown, the latest session turn or `memory.json` write can be truncated or dropped if `flushWrites()` exceeds 3 seconds.
- Files: `showcase/tauri/sidecar/sidekick.mjs`, `showcase/tauri/sidecar/store.mjs`
- Trigger: Rapidly quitting Jarvis immediately after a long conversation turn or compaction.
- Workaround: `.bak` recovery in `readJson` mitigates total file loss for `memory.json` and `settings.json`, but session files have `backup: false`.

**Private WebKit Selector Reliance on macOS:**
- Issue: `full_frame_rate` in `showcase/tauri/src-tauri/src/main.rs` uses `objc2` `msg_send!` to call private `WKPreferences` selectors (`_features`, `_setEnabled:forFeature:`) to disable `PreferPageRenderingUpdatesNear60FPSEnabled`.
- Symptoms: Future macOS/WebKit updates can rename or remove these private selectors, silently reverting ProMotion (120 Hz) overlays to 60 fps or risking crashes if selector signatures change.
- Files: `showcase/tauri/src-tauri/src/main.rs`
- Trigger: Running on macOS/WebKit versions that alter internal `WKPreferences` SPI.
- Workaround: `respondsToSelector:` guards prevent crashes if selectors disappear, falling back to 60 fps.

**Linux XWayland / COSMIC / X11 Hotkey Workarounds:**
- Issue: `showcase/tauri/src-tauri/src/linux.rs` forces `GDK_BACKEND=x11` on Wayland (failing overlay positioning if `DISPLAY` is unset), toggles `override_redirect` by hiding and re-showing the overlay window on COSMIC every time typing starts/stops (`set_unmanaged`), and `showcase/tauri/src-tauri/src/voice.rs` permanently binds `Ctrl+Alt+Shift+Super+F12` on Linux to flush `global-hotkey`'s queued X11 `Escape` ungrab.
- Symptoms: Visible window flicker and focus races when opening the ask bubble on COSMIC; pure Wayland sessions without XWayland cannot position overlays; phantom F12 shortcut remains grabbed on X11.
- Files: `showcase/tauri/src-tauri/src/linux.rs`, `showcase/tauri/src-tauri/src/voice.rs`
- Trigger: Running on Wayland without XWayland, COSMIC desktop, or dismissing Jarvis overlays on Linux X11.
- Workaround: `JARVIS_UNMANAGED=0|1` overrides COSMIC behavior; `jarvis --ask`/`--talk` CLI flags bypass X11 global hotkeys on Wayland.

## Security Considerations

**No Content Security Policy (`csp: null`) and Unrestricted Global Tauri Bridge:**
- Risk: `showcase/tauri/src-tauri/tauri.conf.json` sets `"csp": null` and `"withGlobalTauri": true`, and there is no `showcase/tauri/src-tauri/capabilities/` directory defining per-window Tauri 2 ACL permissions. Any XSS or script injection in any webview window gains full access to `window.__TAURI__.core.invoke`, including `sidecar_send`, `pick_folder`, `open_settings`, and `relaunch`.
- Files: `showcase/tauri/src-tauri/tauri.conf.json`, `showcase/tauri/src-tauri/src/main.rs`
- Current mitigation: Webviews load bundled local HTML (`desktop.html`, `panel/index.html`, `onboarding/index.html`) and `markdown.js` parses replies into structured AST nodes rather than raw HTML.
- Recommendations: Define strict Tauri 2 capability files in `src-tauri/capabilities/` scoping commands per window (`overlay-*`, `panel`, `onboarding`), and set a restrictive `csp` (`default-src 'self'; ...`) in `tauri.conf.json`.

**Unvalidated `sidecar_send` IPC Forwarding:**
- Risk: `sidecar_send` in `showcase/tauri/src-tauri/src/main.rs` forwards any JSON payload from any webview straight to the Node sidecar stdin without validating message `type` or checking which window sent it (`overlay-*` vs. `panel` vs. `onboarding`).
- Files: `showcase/tauri/src-tauri/src/main.rs`, `showcase/tauri/sidecar/sidekick.mjs`
- Current mitigation: `sidekick.mjs` checks individual fields on specific message branches (e.g., `BIND` whitelist for `copy_bind`, `checkLink` for `open_link`, `MCP_NAME` regex for `mcp:*`).
- Recommendations: Validate `sidecar_send` payloads against an explicit Zod/Rust schema and restrict privileged actions (`ob_*`, `panel_*`, `folderaccess`, `menu`) to their respective window labels.

**Shell Command Classification and TOCTOU File Write Risks:**
- Risk: `classifyCommand` in `showcase/tauri/sidecar/safety.mjs` relies on custom regex/token splitting (`splitCommand`, `words`) across POSIX shells and Windows `cmd.exe` (`windowsVerbatimArguments: true` in `showcase/tauri/sidecar/tools.mjs`). Subtle shell syntax (heredocs, process substitution, nested quoting, aliases/functions) can evade static parsing, and `ASK` protections are bypassed whenever the user enables both `allowActions` and `skipAllow`. Additionally, `write_file` in `tools.mjs` checks `fs.stat` and `checkWrite` before calling `fs.writeFile`, leaving a TOCTOU race if a symlink changes between check and write.
- Files: `showcase/tauri/sidecar/safety.mjs`, `showcase/tauri/sidecar/folderaccess.mjs`, `showcase/tauri/sidecar/tools.mjs`
- Current mitigation: `BLOCK` verdicts (secrets, startup scripts, system roots, `folderAccess` strict allowlist) cannot be bypassed by `skipAllow`, and `realOf` walks parent directories to resolve symlinks at check time.
- Recommendations: Open/create files with `O_NOFOLLOW` or re-verify `realpath` post-open for `write_file`, and consider OS-level sandbox profiles (e.g., macOS `sandbox-exec` / Seatbelt or Linux bubblewrap) when `folderAccess.confineShell` is enabled.

**Broad macOS JIT Entitlements:**
- Risk: `showcase/tauri/src-tauri/Jarvis.entitlements` enables `com.apple.security.cs.allow-jit` and `com.apple.security.cs.allow-unsigned-executable-memory` on the app bundle so the bundled `jarvis-node` V8 runtime can execute under Hardened Runtime.
- Files: `showcase/tauri/src-tauri/Jarvis.entitlements`, `showcase/tauri/src-tauri/tauri.macos.conf.json`
- Current mitigation: Required for Node.js V8 JIT on macOS hardened runtime.
- Recommendations: Sign `jarvis-node` separately with its own minimal entitlements rather than granting JIT/unsigned-executable-memory entitlements to the main Tauri shell and native Swift helpers.

**Unverified One-Line Installers (`get.sh`, `get.ps1`):**
- Risk: `get.sh` and `get.ps1` fetch `releases/latest/download/<asset>` over HTTPS and immediately install/run the bundle or NSIS `/S` silent installer without verifying SHA-256 checksums or release signatures.
- Files: `get.sh`, `get.ps1`
- Current mitigation: Relies on GitHub TLS transport security.
- Recommendations: Publish a signed/hashed `SHA256SUMS` manifest alongside release assets in `.github/workflows/release.yml` and verify hashes in `get.sh` and `get.ps1` before mounting or executing installers.

**Hand-Rolled MessagePack Prototype Assignment & UI `innerHTML`:**
- Risk: `decode()` in `showcase/tauri/sidecar/msgpack.mjs` populates a plain `{}` (`o[key] = get()`), which could pollute `Object.prototype` if a `__proto__` key is ever decoded from an untrusted source. Separately, several UI scripts (`showcase/jarvis/agent-home.js`, `showcase/jarvis/core.js`, `showcase/jarvis/notch.js`, `showcase/panel/panel.js`, `showcase/onboarding/onboarding.js`) use `innerHTML` for static SVG/markup snippets.
- Files: `showcase/tauri/sidecar/msgpack.mjs`, `showcase/jarvis/agent-home.js`, `showcase/jarvis/core.js`, `showcase/jarvis/notch.js`, `showcase/panel/panel.js`, `showcase/onboarding/onboarding.js`
- Current mitigation: `msgpack.mjs` only decodes frames from Fish Audio's WSS endpoint; current `innerHTML` sites use hardcoded SVGs or static strings.
- Recommendations: Use `Object.create(null)` or guard `__proto__`/`constructor`/`prototype` keys in `msgpack.mjs`, and replace `innerHTML` SVG templates with `DOMParser` or `createElementNS` helpers.

## Performance Bottlenecks

**120 Hz Cursor Polling and `webview.eval()` Loop:**
- Problem: `pump_cursor` in `showcase/tauri/src-tauri/src/main.rs` wakes every 8 ms (~120 Hz), queries `cursor_position()`, checks modifier state (`mods_down()`, `other_input_down()`), and calls `w.eval("window.__jarvisPtr&&__jarvisPtr(...)")` for every cursor movement across overlay webviews, plus `current_monitor()` + `safe_js` every ~2 seconds.
- Files: `showcase/tauri/src-tauri/src/main.rs`, `showcase/jarvis/host.js`
- Cause: Polling-based cursor tracking and `eval`-based IPC rather than native mouse-tracking/channel events, compounded by main-thread round-trips inside Tauri's monitor/window getters.
- Improvement path: Throttle or pause `pump_cursor` when overlays are hidden/idle and `TYPING`/`INK_WAIT` are false, and batch or switch from `w.eval` string formatting to Tauri `emit_to` events or shared channels.

**Continuous Background OS Polling on macOS:**
- Problem: Three separate threads poll macOS CoreGraphics/AppKit APIs continuously: `watch_screenshots` (`snapshot.rs`, every 100 ms), `fullscreen::watch` (`fullscreen.rs`, every 500 ms), and `watch_screens` (`main.rs`, every 3 s, rebuilding all overlay webviews on display changes).
- Files: `showcase/tauri/src-tauri/src/snapshot.rs`, `showcase/tauri/src-tauri/src/fullscreen.rs`, `showcase/tauri/src-tauri/src/main.rs`
- Cause: Polling `CGWindowListCopyWindowInfo` and `available_monitors()` instead of subscribing to OS notifications (`CGDisplayRegisterReconfigurationCallback`, `NSWorkspace.didActivateApplicationNotification`).
- Improvement path: Replace display polling with display reconfiguration callbacks and coalesce workspace activation events to cut idle wakeups.

**Synchronous Filesystem Globs & Skill Directory Scans on Turn Hot Paths:**
- Problem: `globHits` in `showcase/tauri/sidecar/safety.mjs` runs synchronous `fs.globSync` (up to 5,000 entries) during `run_command` classification, and `listSkills` in `showcase/tauri/sidecar/skills.mjs` synchronously reads and parses every `SKILL.md` in `~/Jarvis/Skills` and the second brain folder on every `livePrompt()` build.
- Files: `showcase/tauri/sidecar/safety.mjs`, `showcase/tauri/sidecar/skills.mjs`, `showcase/tauri/sidecar/sidekick.mjs`
- Cause: Synchronous `node:fs` calls inside turn preparation and safety checks.
- Improvement path: Cache parsed skill index metadata by directory/file `mtime` and enforce depth/entry timeouts on `globHits`.

**Local Speech Re-Transcription & Warm CLI Memory:**
- Problem: On Windows/Linux, `voice-win` runs non-streaming NVIDIA Parakeet TDT 0.6B v3 (`~670 MB` ONNX model) and re-transcribes the growing audio buffer roughly once per second during speech (`showcase/tauri/src-tauri/voice-win/src/main.rs`), while warm Claude Code subprocesses hold `~250 MB` RAM for up to 5 minutes (`showcase/tauri/sidecar/claudecode.mjs`).
- Files: `showcase/tauri/src-tauri/voice-win/src/main.rs`, `showcase/tauri/sidecar/claudecode.mjs`, `showcase/tauri/sidecar/voicemodel.mjs`
- Cause: Architecture of Parakeet TDT (full-utterance encoder/decoder) and warm-process caching for fast TTFT.
- Improvement path: Cap partial re-transcription frequency on low-core CPUs and expose memory/idle timeout tuning for warm subprocesses.

## Fragile Areas

**Upstream GG Coder Bundle String Patching (`rebrand.mjs`):**
- Files: `showcase/tauri/sidecar/rebrand.mjs`, `showcase/tauri/sidecar/bundle.sh`
- Why fragile: `bundle.sh` runs `rebrand.mjs` against the esbuild output (`dist/sidekick.mjs`, `dist/agentrun.mjs`) and throws if two exact HTML strings from `@kenkaiiii/gg-core` / `@kenkaiiii/ggcoder` are missing. Any minor upstream copy change breaks all builds.
- Safe modification: Pin `@kenkaiiii/*` versions carefully and run `npm run build` whenever updating them.
- Test coverage: `rebrand.test.mjs` tests `rebrandFiles` on synthetic strings, not against actual bundled `dist/` output in `npm test`.

**Headless Codex CLI Flag & Schema Coupling:**
- Files: `showcase/tauri/sidecar/codex.mjs`
- Why fragile: Hardcodes CLI flags (`--json`, `--skip-git-repo-check`, `--ignore-user-config`), feature disable flags (`FEATURES_OFF`), `CODEX_MODELS` fallback slugs, and TOML config injection tuned to `codex-rs` `rust-v0.155.1` (noting `apply_patch_freeform` was already removed upstream).
- Safe modification: Verify `codex exec` behavior against new `@openai/codex` releases before changing flags; keep `FEATURES_OFF` updated if Codex introduces new built-in tools.
- Test coverage: `test/codexrun.test.mjs` and `test/fakecodex.mjs` test against a fake CLI script, not real `@openai/codex`.

**Cross-App Accessibility & OCR Automation:**
- Files: `showcase/tauri/src-tauri/hands/main.swift`, `showcase/tauri/src-tauri/hands-win/src/uia.rs`, `showcase/tauri/src-tauri/hands-win/src/act.rs`, `showcase/tauri/sidecar/tools.mjs`, `showcase/tauri/sidecar/pointing.mjs`
- Why fragile: Window resolution matches by ±2 pt bounds and title (`axWindow`), ignores floating overlays via a 5% area heuristic (`mainWindow`), and falls back to OCR (`ocrFind`) when accessibility trees are empty (e.g., canvas apps like Google Docs). Browser/OS UI changes or window animations between `read_window` and `act_in_app` break control matching.
- Safe modification: Preserve `partial: true` error tagging in `runAct` so failed multi-step plans are never re-run from step 1, and keep `STALE_ID` / `shotProblem` guards intact.
- Test coverage: Sidecar tests stub `JARVIS_HANDS`; Windows real-app `--smoke` runs only on Notepad in CI, and macOS `jarvis-hands --self-test` does not drive third-party apps in CI.

**Prompt-Cache Keying & Memory Growth in `liveBlocks`:**
- Files: `showcase/tauri/sidecar/sidekick.mjs`
- Why fragile: `liveBlocks` (lines 899–930) caches generated `<live-state>` blocks keyed by `textOf(clean).slice(0, 300)` (timestamp + prefix). Repeated identical prefixes within a long session collide, and the `Map` is never pruned except on `freshSession()`.
- Safe modification: Key by full message identity/hash or WeakMap on message objects rather than a 300-char prefix, and prune entries dropped by `fitContext`/`applyFold`.
- Test coverage: No dedicated unit test exercises `withLive` cache invalidation in `sidekick.mjs`.

**Windows VC++ Runtime DLL Redistribution:**
- Files: `showcase/tauri/build.sh`, `showcase/tauri/src-tauri/tauri.windows.conf.json`
- Why fragile: `build.sh` copies `msvcp140.dll`, `msvcp140_1.dll`, `vcruntime140.dll`, and `vcruntime140_1.dll` directly from the build host's `System32` directory for bundling beside `jarvis-voice.exe` (required by ONNX Runtime).
- Safe modification: Ensure Windows CI runner images stay compatible with the `parakeet-rs` / `ort` binary ABI.
- Test coverage: Verified only when the Windows release/CI build executes on `windows-latest`.

## Scaling Limits

**Single-File JSON Storage & Fixed Caps:**
- Current capacity: `store.mjs` retains `KEEP_SESSIONS = 60` sessions (rewriting full JSON per turn), `200` commitments, and `FACT_CAP = 150` facts (picking top `40` per prompt); `skills.mjs` caps user skills at `MAX_SKILLS = 60` (`MAX_STEPS = 6,000` chars).
- Limit: Beyond these caps, oldest finished commitments, oldest facts, and oldest sessions are silently pruned, and `memory.json` rewrites scale linearly on every save/sync.
- Scaling path: Migrate session/fact storage to SQLite (e.g., `node:sqlite` on Node 24) with indexed full-text/vector lookup for facts and append-only turn storage.

**Background Agent Process & Local Model Limits:**
- Current capacity: `agents.mjs` caps concurrent agents at `LIMITS.running = 3` (`LIMITS.local = 1` for local models), `turns = 80`, and `workMs = 30 * 60_000`, forking one Node OS process (`agentrun.mjs`) per active agent.
- Limit: Concurrent agents beyond 3 are rejected; local models with `< 32k` context (`< 16k` in Lite mode) fail or degrade because the system prompt + tool schemas require `~12.6k` tokens (`local.mjs`).
- Scaling path: Introduce a queued agent scheduler instead of hard rejection, and dynamically trim tool schemas / prompt sections for constrained local context windows.

**Linux Input-Shape Rectangle Limit:**
- Current capacity: `hit_rects` in `showcase/tauri/src-tauri/src/linux.rs` caps overlay click-through regions at `MAX = 600` rectangles.
- Limit: Overlays displaying more than 600 simultaneous hit-tested regions silently drop extra click targets.
- Scaling path: Merge adjacent/overlapping hit rects in `core.js` (`Jarvis.hitRects`) before sending them over `set_hit_rects`.

## Dependencies at Risk

**Tight Coupling to `@kenkaiiii/gg-*` Ecosystem & Exact Version Pins:**
- Package: `@kenkaiiii/gg-agent`, `@kenkaiiii/gg-ai`, `@kenkaiiii/gg-core`, `@kenkaiiii/ggcoder` (`5.108.0`), plus exact `=` pins in `Cargo.toml` (`tauri = "=2.12.5"`, `parakeet-rs = "=0.4.3"`, `gtk = "=0.18.2"`, `windows = "=0.62.2"`) and `package.json` `overrides` (`undici: 7.30.1`, `@huggingface/transformers: 4.3.2`, `zod: 4.6.7`).
- Impact: `gtk = "=0.18.2"` targets GTK3 (maintenance-only upstream); `@kenkaiiii/gg-*` updates require verifying `rebrand.mjs` string patches and `claudecode.mjs` / `mcp.mjs` bridge compatibility; `fetch-node.sh` pins `NODE_VERSION="v24.22.2"` externally from `nodejs.org`.
- Migration plan: Maintain lockfiles (`package-lock.json`, `Cargo.lock`), automate `npm audit` / `cargo audit` checks in CI, and plan eventual Linux shell migration to GTK4 if Tauri's Linux stack moves off WebKitGTK 4.1.

**External Model & API Version Dependencies:**
- Package: `@google/genai` (`3.6.1`), `parakeet-rs` (`=0.4.3`), and HuggingFace model repo `istupakov/parakeet-tdt-0.6b-v3-onnx` (pinned commit `8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce` in `voicemodel.mjs`).
- Impact: `live.mjs` relies on `apiVersion: 'v1alpha'` for Gemini Live WebSockets; if HuggingFace removes or moves the pinned commit, Windows/Linux voice model downloads (`~670 MB`) fail.
- Migration plan: Mirror or host verified Parakeet ONNX artifacts on project-controlled releases/CDN as a fallback.

**Linux Runtime Environment Constraints:**
- Package: glibc 2.38+ (Ubuntu 24.04 / Fedora 39 / Debian 13+), FUSE 2 (`libfuse2`), XWayland, and `secret-tool` (`libsecret`).
- Impact: Older Linux distributions fail to run `jarvis-voice` (ONNX Runtime glibc symbol requirements) or AppImage (`libfuse2`), and headless/minimal desktops without a Secret Service daemon cannot store Fish/Gemini/Sync keys (`secrets.mjs` intentionally has no plaintext fallback).
- Migration plan: Document minimum distro versions prominently and consider static/older-glibc ONNX builds or portal-based secret storage if broadening Linux support.

## Missing Critical Features

**Disabled In-App Auto-Updater:**
- Problem: Signed in-app updates (`UPDATES_ENABLED` in `showcase/tauri/src-tauri/src/main.rs`, `createUpdaterArtifacts` in `tauri.conf.json`, `.github/workflows/update-feed.yml`) are turned off.
- Blocks: Automatic background updates and one-click "Install and Restart" on macOS, Windows, and Linux AppImage; users must manually re-run `get.sh` / `get.ps1` or download new releases.

**No Linux Screen/App Control (`jarvis-hands`):**
- Problem: Linux ships without a `jarvis-hands` binary (`tauri.linux.conf.json`, `AGENTS.md`).
- Blocks: `list_windows`, `read_window`, `act_in_app`, `find-text`, `ocr-find`, and per-window screenshots on Linux; only whole-desktop screenshots (via X11 or `xdg-desktop-portal`) work.

**Wayland Parity Gaps:**
- Problem: Wayland sessions lack global hotkeys, cursor-following buddy mode, interactive click/hover walkthrough waits (`draw`), and window placement without XWayland (`showcase/tauri/src-tauri/src/linux.rs`, `showcase/tauri/sidecar/tools.mjs`).
- Blocks: Out-of-the-box push-to-talk chord and Cursor-sized companion mode on Wayland without manual desktop shortcut bindings to `jarvis --talk` / `--ask` / `--summon`.

## Test Coverage Gaps

**Main Sidecar Entrypoint (`sidekick.mjs`) Not Unit-Tested Directly:**
- What's not tested: `showcase/tauri/sidecar/sidekick.mjs` (3,249 lines) has no corresponding unit or integration test importing it directly; `onGuide`, `onMenu`, `readyAgent()`, `prompt()` streaming/retry/compaction wiring, `liveBlocks` caching, `remindTick()`, `jobTick()`, and `stdin` close/flush handling are untested as a cohesive unit.
- Files: `showcase/tauri/sidecar/sidekick.mjs`, `showcase/tauri/sidecar/test/`
- Risk: High — regressions in message dispatch, compaction triggers, failover retries, or graceful shutdown can ship undetected by `npm test`.
- Priority: High

**Frontend Browser / Canvas Rendering & End-to-End Webview Integration:**
- What's not tested: `showcase/jarvis/` (`ink.js`, `agent.js`, `agent-cards.js`, `agent-home.js`, `agent-panel.js`, `ask-bar.js`, `notch.js`, `10-dither.js`, `12-sidekick.js`), `showcase/panel/panel.js`, and `showcase/onboarding/onboarding.js` lack real browser/WebKit rendering and click/animation tests. Existing tests like `arabic.test.mjs`, `looks.test.mjs`, `mindmap.test.mjs`, `cardsize.test.mjs`, and `efforthint.test.mjs` perform regex/substring assertions on source files or `vm.runInNewContext` mocks rather than real DOM/Canvas execution.
- Files: `showcase/jarvis/`, `showcase/panel/panel.js`, `showcase/onboarding/onboarding.js`, `showcase/tauri/sidecar/test/`
- Risk: Medium-High — CSS layout regressions, canvas drawing bugs, or Tauri webview IPC mismatches can pass all unit tests.
- Priority: High

**Tauri Shell Commands, macOS App Smoke Test, & Native Helper E2E:**
- What's not tested: `showcase/tauri/src-tauri/src/main.rs` tests only 5 pure helper functions; `build_overlays`, `pump_cursor`, `show_panel`/`hide_panel`, `sidecar_send`, `set_typing`, `full_frame_rate`, `over_fullscreen`, and `login_item` have no automated tests. `.github/workflows/ci.yml` runs smoke tests on Linux and Windows, but has no macOS app smoke test, and `voice-win/tests/wake_e2e.rs` (`e2e` feature) is skipped by default.
- Files: `showcase/tauri/src-tauri/src/main.rs`, `showcase/tauri/src-tauri/voice-win/tests/`, `.github/workflows/ci.yml`
- Risk: Medium — macOS overlay/panel regressions or packaging issues are caught only during manual testing.
- Priority: Medium

**Live Provider & Multi-Device Sync Concurrency:**
- What's not tested: `test/e2e-classic.test.mjs`, `test/e2e-live.test.mjs`, `test/regress-live.test.mjs`, and `test/cp13-providers.test.mjs` stub network transports and subprocess CLIs (`fakeagent.mjs`, `fakecodex.mjs`, `cp13-fakeclaude.mjs`, `fakemcpserver.mjs`); real provider APIs, Fish Audio WSS, and simultaneous multi-host cloud-drive sync conflicts in `sync.mjs` are not exercised in CI.
- Files: `showcase/tauri/sidecar/test/e2e-classic.test.mjs`, `showcase/tauri/sidecar/test/e2e-live.test.mjs`, `showcase/tauri/sidecar/test/sync.test.mjs`
- Risk: Medium — protocol drift from Anthropic/OpenAI/Google/Codex updates can break live runs despite green CI.
- Priority: Medium

---

*Concerns audit: 2026-12-06*
