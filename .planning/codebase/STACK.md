---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
<Technology Stack>
**Analysis Date:** 2026-12-06

## Languages

**Primary:**
- JavaScript (ESM, Node.js `>=22`) - Agent sidecar (`showcase/tauri/sidecar/*.mjs`) and bundled browser UI (`showcase/desktop.html`, `showcase/jarvis/*.js`, `showcase/panel/*.js`, `showcase/onboarding/*.js`)
- Rust (Edition 2021) - Tauri 2 desktop shell (`showcase/tauri/src-tauri/src/*.rs`), cross-platform voice helper (`showcase/tauri/src-tauri/voice-win/src/*.rs`), and Windows desktop automation helper (`showcase/tauri/src-tauri/hands-win/src/*.rs`)
- Swift (Swift 5, targeting `macos11.0+`) - macOS native voice/speech/overlay helper (`showcase/tauri/src-tauri/voice/*.swift`), macOS accessibility/UI automation/OCR helper (`showcase/tauri/src-tauri/hands/main.swift`), and shared screen capture (`showcase/tauri/src-tauri/shared/shot.swift`)

**Secondary:**
- HTML / CSS - Desktop stage (`showcase/desktop.html`), settings panel (`showcase/panel/index.html`, `showcase/panel/panel.css`), onboarding wizard (`showcase/onboarding/index.html`, `showcase/onboarding/onboarding.css`), and static presentation deck (`slides/index.html`)
- Bash / PowerShell - Build orchestration (`showcase/tauri/build.sh`, `showcase/tauri/sidecar/bundle.sh`, `showcase/tauri/sidecar/fetch-node.sh`), one-line installers (`get.sh`, `get.ps1`), and OS command execution (`showcase/tauri/sidecar/tools.mjs`)

## Runtime

**Environment:**
- Node.js `>=22` required (`showcase/tauri/sidecar/package.json`); ships bundled Node.js `v24.22.2` as `jarvis-node-<triple>` (`showcase/tauri/sidecar/fetch-node.sh`) and runs CI on Node `24` (`.github/workflows/ci.yml`, `.github/workflows/release.yml`)
- Tauri 2 WebView runtime (WKWebView on macOS, WebView2 on Windows, WebKitGTK 4.1 on Linux via `libwebkit2gtk-4.1-dev`) configured in `showcase/tauri/src-tauri/tauri.conf.json`
- Stable Rust toolchain (`dtolnay/rust-toolchain@stable` in `.github/workflows/ci.yml`)

**Package Manager:**
- npm (sidecar dependencies in `showcase/tauri/sidecar/package.json`)
  - Lockfile: `showcase/tauri/sidecar/package-lock.json` (present; `.npmrc` present in `showcase/tauri/sidecar/`)
- Cargo (Rust workspaces in `showcase/tauri/src-tauri/Cargo.toml`, `showcase/tauri/src-tauri/voice-win/Cargo.toml`, `showcase/tauri/src-tauri/hands-win/Cargo.toml`)
  - Lockfile: `showcase/tauri/src-tauri/Cargo.lock` (present; `voice-win` and `hands-win` also built with `--locked` in `showcase/tauri/build.sh`)

## Frameworks

**Core:**
- `tauri` `=2.12.5` (with `tray-icon` and `macos-private-api` features) - Menu-bar/tray desktop shell, multi-monitor transparent overlays, IPC (`showcase/tauri/src-tauri/Cargo.toml`, `showcase/tauri/src-tauri/src/main.rs`)
- `@kenkaiiii/gg-agent` `5.108.0` - LLM agent loop, tool execution, streaming, and steering (`showcase/tauri/sidecar/sidekick.mjs`, `showcase/tauri/sidecar/agentrun.mjs`)
- `@kenkaiiii/gg-ai` `5.108.0` - Unified streaming LLM client across providers, secret redaction, and tool schema resolution (`showcase/tauri/sidecar/brain.mjs`, `showcase/tauri/sidecar/claudecode.mjs`)
- `@kenkaiiii/gg-core` `5.108.0` - Model registry, provider catalog, OAuth/credential storage (`AuthStorage`), and local model endpoint probing (`showcase/tauri/sidecar/providers.mjs`, `showcase/tauri/sidecar/local.mjs`, `showcase/tauri/sidecar/catalogs.mjs`)
- `@kenkaiiii/ggcoder` `5.108.0` - Web search/fetch tools (`@kenkaiiii/ggcoder/web`) and MCP client manager (`@kenkaiiii/ggcoder/mcp`) (`showcase/tauri/sidecar/tools.mjs`, `showcase/tauri/sidecar/mcp.mjs`)
- Vanilla Browser Canvas / DOM JS (no React/Vue/Svelte framework) - Custom HTML5 Canvas stage, markdown parser (`showcase/jarvis/markdown.js`), dithering/3D ink (`showcase/jarvis/10-dither.js`, `showcase/jarvis/ink3d.js`), and Web Audio/DOM UI

**Testing:**
- Node.js built-in test runner orchestrated by `showcase/tauri/sidecar/test/run.mjs` (`npm test` in `showcase/tauri/sidecar/package.json`)
- `c8` `12.0.0` - JavaScript test coverage reporting (`npm run coverage` in `showcase/tauri/sidecar/package.json`)
- `cargo test` - Rust unit and integration checks for `showcase/tauri/src-tauri/Cargo.toml`, `showcase/tauri/src-tauri/voice-win/Cargo.toml` (including optional `e2e` feature for `wake_e2e`), and `showcase/tauri/src-tauri/hands-win/Cargo.toml` (cross-platform `logic.rs` tests)
- Native helper self-tests & smoke tests - `jarvis-voice` flags (`--test-gain`, `--test-wake`, `--test-snap`, `--test-clicks`, `--test-chord`, `--test-mics`, `--test-livemic`) and `jarvis-hands --self-test` / `--smoke` (`.github/workflows/ci.yml`)

**Build/Dev:**
- `esbuild` `0.28.2` - Bundles `sidekick.mjs` and `agentrun.mjs` into ESM single-file targets (`--platform=node --format=esm --target=node22`) in `showcase/tauri/sidecar/bundle.sh`
- `tauri-build` `=2.7.6` & `tauri-cli` `^2` - Tauri Rust build script (`showcase/tauri/src-tauri/build.rs`) and release bundler (`.github/workflows/release.yml`)
- `swiftc` - Invoked by `showcase/tauri/src-tauri/build.rs` on macOS to compile `jarvis-voice` and `jarvis-hands` with `-weak_framework ScreenCaptureKit`

## Key Dependencies

**Critical:**
- `@anthropic-ai/claude-agent-sdk` `0.3.321` - Drives Claude Code sessions via in-process MCP bridge (`showcase/tauri/sidecar/claudecode.mjs`)
- `@google/genai` `3.6.1` - Google Gemini Live API (`v1alpha` WebSocket) for bidirectional real-time audio calls (`showcase/tauri/sidecar/live.mjs`)
- `zod` `4.6.7` - Schema validation for agent tools and subagent contracts (`showcase/tauri/sidecar/package.json`, `showcase/tauri/sidecar/tools.mjs`, `showcase/tauri/sidecar/agents.mjs`)
- `parakeet-rs` `=0.4.3` - Local ONNX Runtime speech-to-text transcription using NVIDIA Parakeet TDT 0.6B v3 on Windows and Linux (`showcase/tauri/src-tauri/voice-win/Cargo.toml`, `showcase/tauri/src-tauri/voice-win/src/main.rs`)
- `serde_json` `=1.0.154` - JSON-lines IPC serialization across Rust shell, Node sidecar, and native Swift/Rust helpers

**Infrastructure & Native Helpers:**
- Tauri plugins (`showcase/tauri/src-tauri/Cargo.toml`): `global-hotkey` `=0.10.0`, `tauri-plugin-single-instance` `=2.5.5`, `tauri-plugin-dialog` `=2.8.4`, `tauri-plugin-updater` `=2.14.1` (compiled in Cargo, disabled at runtime via `UPDATES_ENABLED = false` in `showcase/tauri/src-tauri/src/main.rs`)
- macOS Rust bindings (`showcase/tauri/src-tauri/Cargo.toml`): `objc2` `=0.6.5`, `objc2-service-management` `=0.3.2` (`SMAppService` login item management)
- macOS Swift frameworks (`showcase/tauri/src-tauri/voice/*.swift`, `hands/main.swift`, `shared/shot.swift`): `AppKit`, `ApplicationServices`, `AVFoundation`, `CoreAudio`, `CoreGraphics`, `ImageIO`, `QuartzCore`, `ScreenCaptureKit`, `Security`, `Speech`, `UniformTypeIdentifiers`, `Vision`
- Windows Rust crates: `windows` `=0.62.2` (Win32, UI Automation, `Media.Ocr`, `Graphics.Imaging`, DWM), `windows-sys` `=0.61.2`, `image` `=0.25.10`, `cpal` `=0.18.2`, `hound` `=3.5.1`, `png` `=0.18.1`
- Linux Rust crates: `gtk` `=0.18.2`, `x11rb` `=0.14.0` (shell) / `=0.13.2` (`voice-win`), `zbus` `=6.5.0`, `futures-core` `=0.3.34`, `cpal` `=0.18.2`
- Sidecar external runtime deps copied into `dist/node_modules/` by `showcase/tauri/sidecar/bundle.sh` for dynamic `web_fetch` imports: `linkedom`, `@mozilla/readability`, `turndown`, `turndown-plugin-gfm`, `unpdf`
- Package overrides (`showcase/tauri/sidecar/package.json`): `undici` `7.30.1`, `cross-spawn` `^7.1.1`, `@huggingface/transformers` `4.3.2` (kept external by `esbuild` in `bundle.sh`)

## Configuration

**Environment:**
- No `.env` files detected in workspace root, `showcase/tauri`, or `showcase/tauri/sidecar`
- Runtime configuration persisted in `~/Jarvis/Data/settings.json` (`showcase/tauri/sidecar/datadir.mjs`), overridable via `JARVIS_DATA_DIR` for isolated tests/benchmarks
- Sidecar/shell env vars: `JARVIS_VERSION`, `JARVIS_HANDS`, `JARVIS_NODE`, `JARVIS_EXE` (Windows), `JARVIS_SESSION` / `JARVIS_LAUNCH` / `JARVIS_TRACE` (Linux), `JARVIS_TEST_AUDIO`, `JARVIS_VOICESTUDIO_URL`, `JARVIS_COMPACT_AT`, `JARVIS_THINKING`, `JARVIS_USAGE`, `JARVIS_AGENT`, `JARVIS_BG`, `JARVIS_TEST_MODE`, `JARVIS_FAKE_AGENT`

**Build:**
- `showcase/tauri/build.sh` - Top-level build orchestrator (copies web assets to `showcase/tauri/dist/`, runs `bundle.sh`, runs `fetch-node.sh`, compiles platform helpers, invokes `cargo build` or `cargo tauri build`)
- `showcase/tauri/src-tauri/tauri.conf.json` - Core Tauri 2 config (`com.erictech.jarvis`, `frontendDist: "../dist"`, `resources: {"../sidecar/dist/": "sidecar/"}`, `externalBin: ["binaries/jarvis-node"]`, `csp: null`)
- Platform Tauri overrides: `showcase/tauri/src-tauri/tauri.macos.conf.json` (hardened runtime, `dmg` layout, `Jarvis.entitlements`), `showcase/tauri/src-tauri/tauri.windows.conf.json` (VC++ runtime DLLs), `showcase/tauri/src-tauri/tauri.linux.conf.json` (AppImage `bundleMediaFramework`, `.deb`/`.rpm` dependencies)
- `showcase/tauri/src-tauri/Jarvis.entitlements` & `showcase/tauri/src-tauri/Info.plist` - macOS hardened runtime (`audio-input`, `allow-jit`, `allow-unsigned-executable-memory` for bundled V8/Node) and `LSUIElement` menu-bar-only privacy descriptions
- `.github/scripts/check-inline-node.mjs` - Validates inline Node scripts embedded in GitHub Actions workflows

## Platform Requirements

**Development:**
- Node.js `>=22` (CI uses Node 24) and Rust stable toolchain with Cargo
- macOS: Xcode Command Line Tools (`swiftc`, macOS 13.5+ deployment target in `tauri.conf.json`)
- Linux: `libwebkit2gtk-4.1-dev`, `libxdo-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libasound2-dev`, `patchelf`, `libfuse2t64`, `gstreamer1.0-plugins-base`, `gstreamer1.0-plugins-good` (`.github/workflows/ci.yml`, `.github/workflows/release.yml`)
- Windows: MSVC toolchain (`x86_64-pc-windows-msvc`), NSIS 3.13 + Visual C++ redistributable DLLs (`msvcp140.dll`, `msvcp140_1.dll`, `vcruntime140.dll`, `vcruntime140_1.dll` copied in `showcase/tauri/build.sh`)

**Production:**
- macOS 13.5+ (`aarch64-apple-darwin` Apple Silicon & `x86_64-apple-darwin` Intel `.dmg` / `.app`)
- Windows 10/11 64-bit (`x86_64-pc-windows-msvc` NSIS `.exe` installer; bundles VC++ runtime DLLs)
- Linux `x86_64` beta (`x86_64-unknown-linux-gnu` `.AppImage`, `.deb`, `.rpm`; requires glibc `>=2.38` such as Ubuntu 24.04+, Fedora 39+, Debian 13+ for ONNX Runtime in `jarvis-voice`)

---

*Stack analysis: 2026-12-06*
