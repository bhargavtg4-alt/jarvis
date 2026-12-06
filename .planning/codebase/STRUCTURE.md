---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
<Codebase Structure>
**Analysis Date:** 2026-12-06

## Directory Layout

```text
Jarvis/
├── .github/                  # CI, release, PR-title, and update-feed workflows + scripts
├── .githooks/                # Conventional emoji commit-msg hook
├── .planning/                # GSD planning and codebase analysis documents
├── docs/                     # README artwork and example settings JSONs
├── showcase/                 # Application code (shared web UI, Tauri shell, sidecar, helpers)
│   ├── desktop.html          # Transparent full-screen overlay entry HTML
│   ├── jarvis/               # Overlay JS modules (Canvas 2D engine, characters, ink, host bridge)
│   ├── panel/                # Tray popover settings/status UI (HTML, CSS, JS, release notes)
│   ├── onboarding/           # First-run setup guide & get-to-know-you chat UI + fonts
│   └── tauri/                # Tauri 2 build wrapper, Rust shell, Node sidecar, native helpers
│       ├── build.sh          # Cross-platform dev/release build script
│       ├── sidecar/          # Node.js agent brain, tools, safety, persistence, tests
│       │   ├── beats/        # Pre-recorded spoken filler PCM beats + generator
│       │   └── test/         # Sidecar unit/integration test suite (`npm test`)
│       └── src-tauri/        # Tauri Rust crate and platform-native helper subprojects
│           ├── src/          # Rust shell (`main.rs`, `sidecar.rs`, `voice.rs`, `linux.rs`, ...)
│           ├── voice/        # macOS Swift voice helper (`jarvis-voice`)
│           ├── hands/        # macOS Swift GUI automation & capture helper (`jarvis-hands`)
│           ├── shared/       # Shared macOS Swift utilities (`shot.swift`)
│           ├── voice-win/    # Rust voice helper for Windows & Linux (`jarvis-voice`)
│           ├── hands-win/    # Rust GUI automation & OCR helper for Windows (`jarvis-hands`)
│           ├── binaries/     # Build output dir for bundled `jarvis-node` and native helpers
│           ├── dmg/          # macOS DMG background asset
│           └── icons/        # App icons for macOS, Windows, and Linux
├── slides/                   # Offline DevFest Vancouver 2026 talk slide deck & assets
├── get.sh                    # macOS / Linux one-line installer script
├── get.ps1                   # Windows PowerShell one-line installer script
├── AGENTS.md                 # Repository developer & agent rules
├── CONTRIBUTING.md           # Contribution guidelines
├── PRIVACY.md                # Privacy documentation
├── SECURITY.md               # Security policy
└── THIRD_PARTY_NOTICES.md    # Third-party license notices
```

## Directory Purposes

**`showcase/jarvis/`:**
- Purpose: Browser-side Canvas 2D overlay runtime rendered inside `showcase/desktop.html`.
- Contains: Character physics (`core.js`), dithered sprites & looks (`10-dither.js`, `jarvis.js`, `people.js`, `12-sidekick.js`, `world.js`), agent bubbles/cards/tools/panel (`agent.js`, `agent-cards.js`, `agent-tools.js`, `agent-panel.js`, `agent-home.js`, `minis.js`), screen annotation & drawing (`ink.js`, `ink3d.js`, `pen.js`, `sidebar.js`), audio/TTS (`sfx.js`, `voice-out.js`), cursor ask bar (`ask-bar.js`), Mac notch capsule (`notch.js`), markdown renderer (`markdown.js`), and Tauri bridge (`host.js`).
- Key files: `showcase/jarvis/host.js`, `showcase/jarvis/core.js`, `showcase/jarvis/agent.js`, `showcase/jarvis/ink.js`.

**`showcase/panel/`:**
- Purpose: Tray/menu-bar popover control center (12 pages: Home, Memory, Abilities, Model, Appearance, Speaking, Listening, Shortcuts, General, Second brain, Folder access, What's new).
- Contains: `index.html`, `panel.css`, `panel.js`, `whatsnew.json`.
- Key files: `showcase/panel/index.html`, `showcase/panel/panel.js`.

**`showcase/onboarding/`:**
- Purpose: Multi-step first-run onboarding wizard and "Get to know you" voice/text chat window, plus self-hosted `.woff2` fonts shared with `desktop.html` and `panel/`.
- Contains: `index.html`, `onboarding.css`, `onboarding.js`, `fonts/`.
- Key files: `showcase/onboarding/index.html`, `showcase/onboarding/onboarding.js`.

**`showcase/tauri/sidecar/`:**
- Purpose: Node.js (>=22) ESM agent sidecar that owns all AI execution, safety enforcement, storage, voice/Live orchestration, and tray/panel state.
- Contains: `sidekick.mjs` (main process), `agentrun.mjs` (forked worker), 40+ single-responsibility `.mjs` modules, `package.json`, `bundle.sh`, `fetch-node.sh`.
- Key files: `showcase/tauri/sidecar/sidekick.mjs`, `showcase/tauri/sidecar/safety.mjs`, `showcase/tauri/sidecar/tools.mjs`, `showcase/tauri/sidecar/agents.mjs`, `showcase/tauri/sidecar/store.mjs`.

**`showcase/tauri/sidecar/test/`:**
- Purpose: Self-contained Node test suite run via `npm test` (`test/run.mjs`), giving each `*.test.mjs` file an isolated temporary `HOME`/`USERPROFILE`.
- Contains: `run.mjs` (test runner), `*.test.mjs` specs, fake test harnesses (`fakeagent.mjs`, `fakecodex.mjs`, `fakemcpserver.mjs`, `cp13-fakeclaude.mjs`).
- Key files: `showcase/tauri/sidecar/test/run.mjs`, `showcase/tauri/sidecar/test/safety.test.mjs`.

**`showcase/tauri/src-tauri/src/`:**
- Purpose: Tauri 2 Rust desktop shell crate (`jarvis`).
- Contains: `main.rs`, `sidecar.rs`, `voice.rs`, `tap.rs`, `linux.rs`, `fullscreen.rs`, `snapshot.rs`.
- Key files: `showcase/tauri/src-tauri/src/main.rs`, `showcase/tauri/src-tauri/src/sidecar.rs`, `showcase/tauri/src-tauri/src/voice.rs`.

**`showcase/tauri/src-tauri/voice/` & `showcase/tauri/src-tauri/hands/` (macOS):**
- Purpose: Native macOS Swift helper binaries compiled by `showcase/tauri/src-tauri/build.rs` into `src-tauri/binaries/jarvis-{voice,hands}-<triple>`.
- Contains: `voice/{main,buddy,ink,livemic,screens,wave}.swift`, `hands/main.swift`, `shared/shot.swift`.
- Key files: `showcase/tauri/src-tauri/voice/main.swift`, `showcase/tauri/src-tauri/hands/main.swift`.

**`showcase/tauri/src-tauri/voice-win/` & `showcase/tauri/src-tauri/hands-win/` (Windows & Linux):**
- Purpose: Standalone Rust helper crates compiled by `showcase/tauri/build.sh`. `voice-win` builds for both Windows and Linux (ALSA/cpal + Parakeet ONNX); `hands-win` builds for Windows (Win32, UIA, Windows OCR).
- Contains: `voice-win/src/{main,audio,ink,keys,wake}.rs`, `voice-win/tests/wake_e2e.rs`, `hands-win/src/{main,logic,act,capture,ocr,select,uia,win}.rs`.
- Key files: `showcase/tauri/src-tauri/voice-win/src/main.rs`, `showcase/tauri/src-tauri/hands-win/src/main.rs`, `showcase/tauri/src-tauri/hands-win/src/logic.rs`.

**`.github/` & `.githooks/`:**
- Purpose: CI matrix (`ubuntu-latest`, `macos-latest`, `windows-latest`), release bundling, update-feed publishing, PR title linting, and commit message validation.
- Contains: `.github/workflows/{ci,release,pr-title,update-feed}.yml`, `.github/scripts/check-inline-node.mjs`, `.githooks/commit-msg`.

## Key File Locations

**Entry Points:**
- `showcase/tauri/src-tauri/src/main.rs`: Desktop binary entry point (`fn main()`).
- `showcase/tauri/sidecar/sidekick.mjs`: Sidecar process entry point.
- `showcase/tauri/sidecar/agentrun.mjs`: Forked background agent process entry point.
- `showcase/desktop.html`: Transparent monitor overlay WebView.
- `showcase/panel/index.html`: Tray/menu-bar control panel WebView.
- `showcase/onboarding/index.html`: First-run onboarding WebView.

**Configuration:**
- `showcase/tauri/src-tauri/tauri.conf.json`: Base Tauri 2 config (version, identifier, `frontendDist`, bundled `sidecar/dist/`).
- `showcase/tauri/src-tauri/tauri.{macos,windows,linux}.conf.json`: Platform-specific `externalBin`, DMG, VC++ runtime DLLs, and `.deb`/`.rpm`/AppImage settings.
- `showcase/tauri/src-tauri/Cargo.toml`: Rust shell dependencies and release LTO profile.
- `showcase/tauri/sidecar/package.json`: Sidecar dependencies (`@kenkaiiii/gg-*`, `@anthropic-ai/claude-agent-sdk`, `@google/genai`, `zod`) and scripts.
- `showcase/tauri/build.sh` & `showcase/tauri/sidecar/bundle.sh`: Build and esbuild bundling scripts.
- `docs/settings.classic.example.json` & `docs/settings.live.example.json`: Reference user settings examples.

**Core Logic:**
- `showcase/tauri/sidecar/safety.mjs` & `showcase/tauri/sidecar/folderaccess.mjs`: Security & permission policy engine.
- `showcase/tauri/sidecar/tools.mjs`: Agent tool definitions and `jarvis-hands` invocation.
- `showcase/tauri/sidecar/route.mjs`, `showcase/tauri/sidecar/limits.mjs`, `showcase/tauri/sidecar/effort.mjs`: Model routing, fallback limits, and thinking effort resolution.
- `showcase/tauri/sidecar/livecall.mjs`, `showcase/tauri/sidecar/livebrain.mjs`, `showcase/tauri/sidecar/live.mjs`: Gemini Live voice call pipeline.
- `showcase/tauri/sidecar/store.mjs` & `showcase/tauri/sidecar/datadir.mjs`: Atomic storage and user data root (`~/Jarvis/Data/`).
- `showcase/jarvis/host.js`: WebView-to-Tauri bridge and overlay message dispatcher.

**Testing:**
- `showcase/tauri/sidecar/test/run.mjs`: Sidecar test runner (`npm test` inside `showcase/tauri/sidecar`).
- `showcase/tauri/src-tauri/src/*.rs`: Inline `#[cfg(test)]` Rust unit tests (`cargo test --locked --manifest-path showcase/tauri/src-tauri/Cargo.toml`).
- `showcase/tauri/src-tauri/hands-win/src/logic.rs`: Cross-platform testable Windows logic (`--self-test` and `cargo test`).
- `showcase/tauri/src-tauri/voice-win/tests/wake_e2e.rs`: Voice wake-word integration test.

## Naming Conventions

**Files:**
- Sidecar modules: lowercase concatenated or single-word `.mjs` (`sidekick.mjs`, `livecall.mjs`, `folderaccess.mjs`, `secondbrain.mjs`).
- Sidecar tests: `<topic>.test.mjs` in `showcase/tauri/sidecar/test/`; fake test binaries named `fake*.mjs`.
- Overlay browser scripts: kebab-case `.js` (`agent-home.js`, `ask-bar.js`, `voice-out.js`), with numeric prefixes only where load order in `showcase/desktop.html` is visual/layer-critical (`10-dither.js`, `12-sidekick.js`).
- Rust & Swift modules: lowercase `snake_case.rs` and lowercase `.swift` (`fullscreen.rs`, `livemic.swift`).

**Directories:**
- Lowercase single-word or hyphenated (`sidecar/`, `src-tauri/`, `voice-win/`, `hands-win/`, `onboarding/`).

## Where to Add New Code

**New Agent Tool or Safety Rule:**
- Policy check: Add pure validation rules in `showcase/tauri/sidecar/safety.mjs` (and `showcase/tauri/sidecar/folderaccess.mjs` if folder-scoped).
- Tool implementation: Register the Zod schema and `execute` handler in `showcase/tauri/sidecar/tools.mjs` (and add to `WORK_TOOLS` / `OPERATOR_TOOLS` / `SCREEN_TOOLS` in `showcase/tauri/sidecar/agents.mjs` or `LITE_TOOLS` in `showcase/tauri/sidecar/lite.mjs` as appropriate).
- UI animation tag: Map tool name in `anim()` inside `showcase/tauri/sidecar/sidekick.mjs` and `showcase/jarvis/agent-tools.js`.
- Tests: Add rule tests to `showcase/tauri/sidecar/test/safety.test.mjs` and tool tests in `showcase/tauri/sidecar/test/`.

**New Sidecar Domain Module:**
- Implementation: Create a lowercase `.mjs` module in `showcase/tauri/sidecar/` and wire it into `showcase/tauri/sidecar/sidekick.mjs` (and `showcase/tauri/sidecar/agentrun.mjs` if background agents use it). If it introduces dynamic `import()` packages, update `showcase/tauri/sidecar/bundle.sh`.
- Tests: Add `showcase/tauri/sidecar/test/<module>.test.mjs` (automatically discovered by `test/run.mjs`).

**New Overlay Visual / Interactive Feature:**
- Implementation: Add a module in `showcase/jarvis/<feature>.js`, include `<script src="jarvis/<feature>.js"></script>` in `showcase/desktop.html` before `jarvis/host.js`, and wire message dispatch in `showcase/jarvis/host.js`. For Linux click-through, include its bounding rects in the `LINUX` hit-rect collector in `showcase/jarvis/host.js`.

**New Settings Panel Page or Control:**
- Implementation: Add navigation/section markup in `showcase/panel/index.html`, styles in `showcase/panel/panel.css`, UI logic in `showcase/panel/panel.js`, and state/mutation handlers in `showcase/tauri/sidecar/sidekick.mjs` (`panelState()` and `stdin` message handler).

**New Tauri Shell / Native Helper Capability:**
- Rust shell IPC: Add `#[tauri::command]` in `showcase/tauri/src-tauri/src/main.rs` and register it in `tauri::generate_handler![...]`; add Linux-specific X11/Wayland behavior to `showcase/tauri/src-tauri/src/linux.rs`.
- Voice helper: Implement matching protocol handling in both `showcase/tauri/src-tauri/voice/main.swift` (macOS) and `showcase/tauri/src-tauri/voice-win/src/main.rs` (Windows/Linux).
- Hands helper: Implement matching CLI subcommands and JSON output in both `showcase/tauri/src-tauri/hands/main.swift` (macOS) and `showcase/tauri/src-tauri/hands-win/src/main.rs` (Windows).

## Special Directories

**`showcase/tauri/dist/`:**
- Purpose: Staged `frontendDist` assets (`desktop.html`, `jarvis/`, `onboarding/`, `panel/`) read by Tauri during build.
- Generated: Yes (rebuilt by `showcase/tauri/build.sh`).
- Committed: No (gitignored).

**`showcase/tauri/sidecar/dist/`:**
- Purpose: Bundled single-file sidecar (`sidekick.mjs`, `agentrun.mjs`), copied dynamic-import `node_modules/`, and `beats/` copied into Tauri app resources.
- Generated: Yes (rebuilt by `showcase/tauri/sidecar/bundle.sh`).
- Committed: No (gitignored).

**`showcase/tauri/src-tauri/binaries/` & `showcase/tauri/src-tauri/vcruntime/`:**
- Purpose: Target-triple-suffixed `jarvis-node`, `jarvis-voice`, `jarvis-hands` binaries and Windows VC++ runtime DLLs bundled by Tauri.
- Generated: Yes (`fetch-node.sh`, `build.rs`, `build.sh`).
- Committed: No (gitignored).

**`showcase/tauri/src-tauri/target/` & `showcase/tauri/src-tauri/{voice-win,hands-win}/target/`:**
- Purpose: Cargo build artifacts.
- Generated: Yes.
- Committed: No (gitignored).

**Runtime User Data (`~/Jarvis/` & `~/.gg/auth.json`, outside repo):**
- Purpose: User workspace (`~/Jarvis/`), background agent outputs (`~/Jarvis/Agents/`), saved skills (`~/Jarvis/Skills/`), and private app data (`~/Jarvis/Data/{settings.json,memory.json,sessions/,logs/,mcp.json,secrets.json,models/}`).
- Generated: Yes, at runtime by `showcase/tauri/sidecar/datadir.mjs` and `showcase/tauri/src-tauri/src/main.rs`.
- Committed: No (user home directory).

---

*Structure analysis: 2026-12-06*
