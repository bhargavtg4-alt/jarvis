---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
<!-- refreshed: 2026-12-06 -->
<Architecture>
**Analysis Date:** 2026-12-06

## System Overview

Jarvis is a multi-process desktop AI companion built on a Tauri 2 Rust shell, an esbuild-bundled Node.js agent sidecar, transparent WebView overlays (and companion windows), and platform-native voice and desktop-automation helpers.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                         UI Layer (Tauri WebViews)                             │
├─────────────────────────┬──────────────────────────┬─────────────────────────┤
│   Transparent Overlays  │    Tray Control Panel    │    Onboarding Guide     │
│  `showcase/desktop.html`│`showcase/panel/index.html`│`showcase/onboarding/`   │
│  `showcase/jarvis/*.js` │`showcase/panel/panel.js` │ `onboarding.js`         │
└────────────┬────────────┴─────────────┬────────────┴────────────┬────────────┘
             │ Tauri invoke() / eval()  │                         │
             ▼                          ▼                         ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                    Desktop Shell (`showcase/tauri/src-tauri/`)                │
│  `src/main.rs` (windowing, cursor loop, tray, hotkeys, message router)       │
│  `src/sidecar.rs` · `src/voice.rs` · `src/tap.rs` · `src/linux.rs`           │
│  `src/fullscreen.rs` (macOS) · `src/snapshot.rs` (macOS)                     │
└────────────┬───────────────────────────────────────┬─────────────────────────┘
             │ NDJSON stdio                          │ NDJSON stdio / CLI JSON
             ▼                                       ▼
┌──────────────────────────────────────┐  ┌────────────────────────────────────┐
│  Agent Sidecar (`showcase/tauri/sidecar/`)│  Native OS Helpers                 │
│  `sidekick.mjs` (main brain & router)│  │ Voice (`jarvis-voice`):            │
│  `tools.mjs` · `safety.mjs`          │  │   `voice/main.swift` (macOS)       │
│  `livecall.mjs` · `livebrain.mjs`    │  │   `voice-win/src/main.rs` (Win/Lin)│
│  `claudecode.mjs` · `codex.mjs`      │  │ Hands (`jarvis-hands`):            │
│  `store.mjs` · `datadir.mjs`         │  │   `hands/main.swift` (macOS)       │
│         │ Node IPC (fork)            │  │   `hands-win/src/main.rs` (Windows)│
│         ▼                            │  └────────────────────────────────────┘
│  Background Workers (`agentrun.mjs`) │
└──────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Tauri Shell Core | Tray icon, multi-monitor overlay creation, 8 ms cursor/click/tap loop, window management, IPC routing | `showcase/tauri/src-tauri/src/main.rs` |
| Sidecar Supervisor | Locates bundled Node (`jarvis-node`), spawns `sidekick.mjs`, restarts with backoff on crash, cleans process groups on macOS | `showcase/tauri/src-tauri/src/sidecar.rs` |
| Voice & Hotkey Bridge | Manages `jarvis-voice` lifecycle, routes live PCM/highlights directly to sidecar, registers global hotkeys via `global-hotkey` | `showcase/tauri/src-tauri/src/voice.rs` |
| Modifier Tap Detector | Pure state machine detecting clean two-modifier quick taps (type-to-ask shortcut) without extra permissions | `showcase/tauri/src-tauri/src/tap.rs` |
| Linux Session Adapter | Forces `GDK_BACKEND=x11` on Wayland, applies GTK input-shape click-through rects, XDG portal screenshots/clipboard | `showcase/tauri/src-tauri/src/linux.rs` |
| macOS Fullscreen & Capture Watchers | Fades overlays during `screencapture` (`snapshot.rs`); disables click capture over fullscreen games (`fullscreen.rs`) | `showcase/tauri/src-tauri/src/snapshot.rs`, `showcase/tauri/src-tauri/src/fullscreen.rs` |
| Sidecar Brain & Orchestrator | Owns config, sessions, memory, model routing, tool execution, voice/TTS coordination, panel/onboarding state | `showcase/tauri/sidecar/sidekick.mjs` |
| Safety Policy Gate | Enforces default-deny secret/private/startup path rules, command classification, URL checks, folder allowlists, risky clicks | `showcase/tauri/sidecar/safety.mjs`, `showcase/tauri/sidecar/folderaccess.mjs` |
| Agent Tool Suite | Implements screen, app automation (`jarvis-hands`), file, shell, web, drawing, reminder, MCP, and skill tools | `showcase/tauri/sidecar/tools.mjs` |
| Background Worker Manager | Forks isolated `agentrun.mjs` child processes for background tasks (`maker`, `researcher`, `organizer`, `operator`) | `showcase/tauri/sidecar/agents.mjs`, `showcase/tauri/sidecar/agentrun.mjs` |
| Gemini Live Call Controller | Bridges bidirectional 16 kHz PCM audio, local barge-in detection, tool calls, and draw synchronization | `showcase/tauri/sidecar/livecall.mjs`, `showcase/tauri/sidecar/livebrain.mjs`, `showcase/tauri/sidecar/live.mjs` |
| Persistence & Data Migration | Atomic `0600` JSON writes with `.bak` fallback, session pruning, context compaction, `~/Roamies` / `~/.gg/sidekick` migration | `showcase/tauri/sidecar/store.mjs`, `showcase/tauri/sidecar/datadir.mjs` |
| Overlay Host & Canvas Engine | Bridges Tauri events to Canvas 2D rendering, animated characters, markdown bubbles, drawings, ask bar, and notch capsule | `showcase/jarvis/host.js`, `showcase/jarvis/core.js`, `showcase/jarvis/ink.js` |
| Native Voice Helpers | Captures mic, watches talk/highlight modifier chords, runs on-device ASR (Apple Speech / Parakeet ONNX), draws native buddy/wave/ink | `showcase/tauri/src-tauri/voice/main.swift`, `showcase/tauri/src-tauri/voice-win/src/main.rs` |
| Native Hands Helpers | Single-shot CLI for window enumeration, capture, UI Automation/AX inspection, OCR, area selection, and GUI actions | `showcase/tauri/src-tauri/hands/main.swift`, `showcase/tauri/src-tauri/hands-win/src/main.rs` |

## Pattern Overview

**Overall:** Multi-process hub-and-spoke desktop architecture with NDJSON stdio IPC and a strict safety boundary.

**Key Characteristics:**
- **Thin Rust Shell, Thick Node Brain:** `showcase/tauri/src-tauri/src/main.rs` handles OS windowing, global hotkeys, tray icon, and 8 ms cursor polling, while `showcase/tauri/sidecar/sidekick.mjs` owns all application state, AI model routing, tool execution, persistence, and even the tray menu JSON schema.
- **Line-Delimited JSON (NDJSON) IPC:** All cross-process streams (`shell ↔ sidekick.mjs`, `shell ↔ jarvis-voice`) exchange one JSON object per newline over `stdin`/`stdout`, reserving `stderr` strictly for logs (and `@`-prefixed live progress in `hands-win`).
- **One-Way WebView Injection:** Rather than heavy Tauri event listeners across multiple transparent windows, the Rust shell pushes cursor frames (`window.__jarvisPtr`), clicks (`window.__jarvisClick`), and sidecar messages (`window.__jarvisHost`, `window.__panel`, `window.__onboard`) via `WebviewWindow::eval()`, while pages call back via Tauri `invoke()`.
- **Multi-Engine Agent Abstraction:** Both `sidekick.mjs` and `agentrun.mjs` normalize `@kenkaiiii/gg-agent` (`Agent`), `ClaudeCodeAgent` (`showcase/tauri/sidecar/claudecode.mjs`), and `CodexAgent` (`showcase/tauri/sidecar/codex.mjs`) behind a uniform `agentEvents()` async iterable (`showcase/tauri/sidecar/agentstream.mjs`).
- **Defense-in-Depth Safety:** Every file, command, URL, MCP call, drawing action, and GUI click passes through `showcase/tauri/sidecar/safety.mjs` (plus `HANDS_OFF` app exclusions inside `hands/main.swift` and `hands-win/src/logic.rs`).

## Layers

**Presentation Layer (WebViews & Native HUD):**
- Purpose: Renders transparent full-screen companion overlays, the tray popover panel, and the onboarding/setup window, plus native macOS cursor-follower (`voice/buddy.swift`) and ink trail (`voice/ink.swift`).
- Location: `showcase/desktop.html`, `showcase/jarvis/*.js`, `showcase/panel/`, `showcase/onboarding/`
- Contains: Vanilla IIFE browser modules attaching to `window.Jarvis` (`core.js`), Canvas 2D sprite/dither renderers (`10-dither.js`, `jarvis.js`, `people.js`), drawing/annotation engine (`ink.js`), audio/TTS playback (`sfx.js`, `voice-out.js`), and DOM UIs (`panel.js`, `onboarding.js`).
- Depends on: Tauri `window.__TAURI__.core.invoke` (`host.js`) and injected `window.__jarvis*` callbacks.
- Used by: Rust shell (`main.rs`) via `eval()`.

**Native Shell & OS Integration Layer (Rust):**
- Purpose: Manages window lifecycles, click-through hit testing, global shortcuts, display hot-plugging, auto-launch, and process supervision.
- Location: `showcase/tauri/src-tauri/src/`
- Contains: `main.rs`, `sidecar.rs`, `voice.rs`, `tap.rs`, `linux.rs`, `fullscreen.rs`, `snapshot.rs`, and `build.rs` (Swift compilation on macOS).
- Depends on: Tauri 2 (`tauri`, `global-hotkey`, `tauri-plugin-single-instance`, `tauri-plugin-dialog`), `objc2` (macOS), `gtk`/`x11rb`/`zbus` (Linux).
- Used by: WebViews (`invoke`) and `sidekick.mjs` (stdio).

**Agent Orchestration & Domain Layer (Node.js Sidecar):**
- Purpose: Runs conversational turns, hybrid/fallback model routing, background agent workers, Gemini Live calls, memory compaction, skills, scheduled jobs, and MCP client connections.
- Location: `showcase/tauri/sidecar/*.mjs`
- Contains: `sidekick.mjs` (entry point), `tools.mjs`, `safety.mjs`, `agents.mjs`, `agentrun.mjs`, `livecall.mjs`, `livebrain.mjs`, `brain.mjs`, `route.mjs`, `store.mjs`, `datadir.mjs`.
- Depends on: `@kenkaiiii/gg-agent`, `@kenkaiiii/gg-core`, `@kenkaiiii/gg-ai`, `@kenkaiiii/ggcoder`, `@anthropic-ai/claude-agent-sdk`, `@google/genai`, `zod`, and `jarvis-hands`.
- Used by: Rust shell (`sidecar.rs`) over stdio.

**Native OS Helper Layer (Swift & Rust Subprocesses):**
- Purpose: Executes privileged or low-level OS tasks (microphone capture, on-device speech recognition, keyboard chord polling, screen/window capture, Accessibility/UI Automation, OCR).
- Location: `showcase/tauri/src-tauri/voice/`, `showcase/tauri/src-tauri/hands/`, `showcase/tauri/src-tauri/shared/`, `showcase/tauri/src-tauri/voice-win/`, `showcase/tauri/src-tauri/hands-win/`
- Contains: Long-lived `jarvis-voice` daemon and single-shot `jarvis-hands` CLI.
- Depends on: Apple AVFoundation/Speech/Vision/ApplicationServices/ScreenCaptureKit (macOS), `parakeet-rs`/ONNX Runtime/`cpal`/`x11rb` (Windows/Linux voice), `windows` crate Win32/UIA/OCR (`hands-win`).
- Used by: `voice.rs` (`jarvis-voice`) and `tools.mjs` (`jarvis-hands`).

## Data Flow

### Primary Request Path (Classic Voice or Type-to-Ask Turn)

1. **Input Capture:** User holds/taps the talk chord (`jarvis-voice` in `voice/main.swift` or `voice-win/src/main.rs`) or double-taps the write chord (`tap.rs` inside `pump_cursor` in `main.rs:1447-1450`), or presses the area-snap hotkey (`voice.rs:136-166`).
2. **Shell Forwarding:** `voice.rs` (`handle_voice` at `voice.rs:278-342`) forwards interim states/levels to overlays (`to_overlays`) and sends `{type: 'voice', text, area, ...}` to `sidekick.mjs` stdin via `to_sidecar` (`main.rs:94-98`). For `write_tap`, `sidekick.mjs` sends `{bar: true}` ask UI to `host.js`, which collects text and invokes `sidecar_send` with `{type: 'answer', id, text}`.
3. **Routing & Agent Execution:** `sidekick.mjs` (`enqueue` -> `prompt` at `sidekick.mjs:1076-1679`) selects the model via `routeForTurn` (`route.mjs`), builds `Agent` / `ClaudeCodeAgent` (`makeAgent` at `sidekick.mjs:1026-1071`), and streams `agentEvents(agent.prompt(content))`.
4. **Tool Safety & Execution:** Tool calls in `tools.mjs` validate targets against `safety.mjs` (`checkRead`, `checkWrite`, `classifyCommand`, `checkOpen`, `checkFetch`, `checkMcpCall`) and `folderaccess.mjs`, optionally prompting the user via an overlay Yes/No bubble (`ask` -> `sidekick.mjs:1687`). Screen/app tools invoke `jarvis-hands` via `execFile` (`runHands` at `tools.mjs:143`).
5. **Streaming Response & Speech:** Text deltas pass through `ThoughtFilter`, `EchoFilter`, `ReplyStream`, and `CueFilter` (`reply.mjs`, `speech.mjs`) to `ui({kind: 'agent', e})`, which `main.rs` evaluates into `window.__jarvisHost(...)` in `host.js`. When voice replies are enabled, `speech.mjs` (`speaker.mjs`) streams TTS audio chunks (`{kind: 'speech'}`) to `voice-out.js`.
6. **Post-Turn Compaction & Learning:** After the turn settles, `sidekick.mjs` persists `session` atomically (`store.mjs`), runs `maybeCompact()` / `brain.mjs` (`memoryFacts`, `skillPrompt`), and syncs if configured (`sync.mjs`).

### Live Voice Call Path (Gemini Live)

1. **Call Activation:** Talk-chord tap or wake word in Live mode causes `jarvis-voice` to emit `live_toggle` / `live_wake`, which `voice.rs` (`live_line` at `voice.rs:253-270`) passes directly to `sidekick.mjs`.
2. **Streaming Audio:** `sidekick.mjs` calls `liveCall.toggle()` (`livecall.mjs:52`), which sends `{type: 'live_capture', on: true}` back to `jarvis-voice` via `main.rs` (`handle_sidecar` at `main.rs:1835`). `jarvis-voice` streams base64 16 kHz PCM frames (`type: 'pcm'`), converted by `live_line` to `live_pcm` without touching the main UI thread (`voice.rs:68-71`).
3. **Realtime Brain & Tools:** `livebrain.mjs` wraps `live.mjs` (`@google/genai` Live WebSocket), executes blocking and `NON_BLOCKING` (`SLOW_TOOLS`) tool calls through `tools.mjs`, pushes image crops (`pushImage`), holds `draw` animations until voice playback begins, and detects local cut-in (`CUT_IN` RMS threshold in `livecall.mjs:28`) to stop `voice-out.js` playback immediately.

### Overlay Click-Through & Multi-Monitor Rendering

1. **Overlay Creation:** `build_overlays` (`main.rs:1071-1139`) creates one transparent, borderless, non-focusable `desktop.html` WebView per monitor, assigning `window.JARVIS_ONLY` round-robin so each companion lives on one screen.
2. **macOS & Windows Click-Through:** `pump_cursor` (`main.rs:1426-1521`) polls cursor position every 8 ms and evaluates `window.__jarvisPtr(x, y, t)` into overlays. `host.js` calls `Jarvis.ptr(x, y, t)` to hit-test characters, cards, and buttons, and invokes `set_hot` (`main.rs:256`) to toggle `window.set_ignore_cursor_events(!hot)`.
3. **Linux Input Shaping:** Because Wayland hides global pointer coordinates over other apps, `host.js` computes bounding rectangles (`inkRects`, `panelRect`, `askBarRect`, `homeRects`, `hitBox`) every 120 ms and invokes `set_hit_rects` (`main.rs:271`), which applies X11/XWayland `gtk::cairo::Region` via `input_shape_combine_region` (`linux.rs:78-98`).

**State Management:**
- **Sidecar Authority:** `sidekick.mjs` is the single source of truth for config (`~/Jarvis/Data/settings.json`), sessions (`~/Jarvis/Data/sessions/*.json`), memory (`~/Jarvis/Data/memory.json`), jobs (`jobs.mjs`), skills (`skills.mjs`), and secrets (`secrets.mjs` / `~/.gg/auth.json`).
- **Shell Runtime State:** `main.rs` holds ephemeral Tauri-managed `Mutex`/atomic states (`Sidecar`, `Roster`, `Voice`, `TalkChord`, `HighlightChord`, `VoiceModel`, `PermGuide`, `TYPING`, `INK_WAIT`, `OVERLAY_HOT`, `BUDDY_ON`).

## Key Abstractions

**Unified Agent Event Stream (`agentEvents`):**
- Purpose: Normalizes streaming events (`text_delta`, `thinking_delta`, `toolcall_delta`, `tool_call_start`, `tool_call_end`, `turn_end`, `error`) across GG Agent, Claude Code SDK, and Codex CLI.
- Examples: `showcase/tauri/sidecar/agentstream.mjs`, `showcase/tauri/sidecar/claudecode.mjs`, `showcase/tauri/sidecar/codex.mjs`
- Pattern: Adapter/facade returning an async iterable consumed identically by `sidekick.mjs` and `agentrun.mjs`.

**Tool Bridge (`createToolBridge`):**
- Purpose: Exposes Jarvis's Zod-validated `tools.mjs` suite (with `safety.mjs` and `ask` prompts intact) as an in-process MCP server (`ClaudeCodeAgent`) or local Unix/TCP socket MCP relay (`CodexAgent`).
- Examples: `showcase/tauri/sidecar/claudecode.mjs`, `showcase/tauri/sidecar/codex.mjs`
- Pattern: MCP tool bridge ensuring external agent CLIs cannot bypass `safety.mjs`.

**Safety Verdict Pipeline (`SAFE` / `ASK` / `BLOCK`):**
- Purpose: Classifies filesystem reads/writes, shell commands, URLs, links, drawings, MCP servers/calls, and risky GUI button clicks before execution.
- Examples: `showcase/tauri/sidecar/safety.mjs`, `showcase/tauri/sidecar/folderaccess.mjs`
- Pattern: Pure functions resolving symlink targets (`realOf`) and normalizing Windows/POSIX paths before applying regex and policy checks.

**Data Root & Atomic Store:**
- Purpose: Isolates all Jarvis state under `~/Jarvis/Data/` (`JARVIS_DATA_DIR` in tests) with crash-safe atomic `tmp` + `fsync` + `rename` writes and per-file promise serialization.
- Examples: `showcase/tauri/sidecar/datadir.mjs`, `showcase/tauri/sidecar/store.mjs`
- Pattern: Serialized per-path promise chain (`chains` Map) with `.bak` recovery and `.corrupt-<ts>` quarantine.

**Cross-Platform Helper Contract (`jarvis-voice` & `jarvis-hands`):**
- Purpose: Keeps `sidekick.mjs` and `voice.rs` mostly OS-agnostic by implementing identical NDJSON stdio (`jarvis-voice`) and CLI JSON (`jarvis-hands`) protocols across macOS Swift and Windows/Linux Rust binaries.
- Examples: `showcase/tauri/src-tauri/voice/main.swift`, `showcase/tauri/src-tauri/voice-win/src/main.rs`, `showcase/tauri/src-tauri/hands/main.swift`, `showcase/tauri/src-tauri/hands-win/src/main.rs`
- Pattern: Twin native binaries behind a shared protocol.

## Entry Points

**Desktop Application Shell:**
- Location: `showcase/tauri/src-tauri/src/main.rs` (`fn main()`)
- Triggers: OS app launch or second-instance CLI invocation (`--summon`, `--list`, `--talk`, `--ask`, `--panel`).
- Responsibilities: Initializes Linux X11/XWayland env, single-instance plugin, tray icon, global hotkeys, multi-monitor overlays, cursor/screen/fullscreen/screenshot threads, and spawns the Node sidecar.

**Agent Sidecar:**
- Location: `showcase/tauri/sidecar/sidekick.mjs`
- Triggers: Spawned by `sidecar.rs` (`spawn_sidecar`) using bundled `jarvis-node` (or system `node`).
- Responsibilities: Migrates/loads data from `~/Jarvis/Data/`, initializes auth/catalogs/MCP/reminders/jobs, and enters the `readline` NDJSON stdin loop.

**Background Agent Worker:**
- Location: `showcase/tauri/sidecar/agentrun.mjs`
- Triggers: Forked via `node:child_process.fork` from `showcase/tauri/sidecar/agents.mjs`.
- Responsibilities: Executes an isolated single-purpose background task (`maker`, `researcher`, `organizer`, `operator`) and communicates progress, prompts, and final `finish` artifacts over Node IPC.

**WebView Entry Points:**
- Location: `showcase/desktop.html` (overlay), `showcase/panel/index.html` (tray panel), `showcase/onboarding/index.html` (setup guide)
- Triggers: Loaded by Tauri `WebviewWindowBuilder` from `showcase/tauri/dist/` (copied by `showcase/tauri/build.sh`).
- Responsibilities: Boots Canvas 2D overlay (`Jarvis.bootDesktop`) or DOM control surfaces and registers `window.__jarvis*` / `window.__panel` / `window.__onboard` handlers.

**Native Helper Binaries:**
- Location: `showcase/tauri/src-tauri/voice/main.swift` (macOS voice), `showcase/tauri/src-tauri/voice-win/src/main.rs` (Win/Linux voice), `showcase/tauri/src-tauri/hands/main.swift` (macOS hands), `showcase/tauri/src-tauri/hands-win/src/main.rs` (Win hands)
- Triggers: `jarvis-voice` spawned by `voice.rs`; `jarvis-hands` invoked per-tool-call by `tools.mjs`.
- Responsibilities: Mic/ASR/chord monitoring and native buddy/wave/ink overlays (`jarvis-voice`); window capture, UI Automation, OCR, and input synthesis (`jarvis-hands`).

## Architectural Constraints

- **Single-Threaded Main UI / Stdout Protocol Purity:** `sidekick.mjs` and `agentrun.mjs` redirect `console.log` and `console.info` to `console.error` (`sidekick.mjs:77`, `agentrun.mjs:19`); writing non-JSON to `stdout` breaks shell-sidecar NDJSON parsing.
- **Global Mutable State in Sidecar:** `showcase/tauri/sidecar/sidekick.mjs` concentrates mutable session, config, auth, and turn state at module scope (`config`, `session`, `agent`, `busy`, `controller`, `routed`, `pending`). Concurrent turns are prevented only by serializing through the `enqueue()` promise chain (`sidekick.mjs:1076`).
- **Tauri Threading Constraints:** `global_hotkey::GlobalHotKeyManager` (`voice.rs:17-22`), macOS AppKit/WebKit calls (`main.rs`), and GTK window calls (`linux.rs`) must execute on the main thread (`app.run_on_main_thread`), whereas `sidecar.rs`, `voice.rs`, `snapshot.rs`, `fullscreen.rs`, and `pump_cursor` run on dedicated background OS threads.
- **Wayland XWayland Dependency:** On Linux Wayland, `linux::init()` (`linux.rs:44-55`) forces `GDK_BACKEND=x11` before GTK initializes because native Wayland forbids programmatic window positioning, always-on-top overlays, and global cursor tracking.
- **Bundled vs. Dynamic-Import Dependencies:** `showcase/tauri/sidecar/bundle.sh` bundles `sidekick.mjs` and `agentrun.mjs` into single ESM files in `dist/`, explicitly keeping `@huggingface/transformers`, `ogg-opus-decoder` external (unused) and copying `@mozilla/readability`, `turndown`, `turndown-plugin-gfm`, `unpdf`, and `linkedom` into `dist/node_modules/` because GG Coder dynamically imports them.

## Anti-Patterns

### Bypassing `safety.mjs` in Tools or Child Processes

**What happens:** Allowing an LLM backend (Claude Code, Codex, or a new tool) to use built-in shell/file/web tools or write directly to disk without passing through `safety.mjs` and `folderaccess.mjs`.
**Why it's wrong:** Exposes secrets (`~/.ssh`, `~/.gg/auth.json`, `~/Jarvis/Data/settings.json`), shell startup scripts, and read-only second-brain raw folders to exfiltration or corruption.
**Do this instead:** Route every file, command, URL, open, and MCP call through `showcase/tauri/sidecar/safety.mjs` and disable built-in agent CLI tools via `createToolBridge` (`showcase/tauri/sidecar/claudecode.mjs`, `showcase/tauri/sidecar/codex.mjs`, `FEATURES_OFF`).

### Writing Logs or Debug Output to `stdout`

**What happens:** Using `console.log` or raw `print()` in the sidecar or `jarvis-voice` / `jarvis-hands` helpers for diagnostics.
**Why it's wrong:** `stdout` is the structured NDJSON/JSON IPC channel read by `sidecar.rs`, `voice.rs`, and `tools.mjs`; stray text corrupts or drops protocol frames.
**Do this instead:** Write all logs to `stderr` (`console.error` in JS, `eprintln!` in Rust, `FileHandle.standardError` in Swift).

### Importing External Node Packages Without Updating `bundle.sh`

**What happens:** Adding a dependency in `showcase/tauri/sidecar/` that uses dynamic `import()` or native `.node` addons without accounting for esbuild bundling.
**Why it's wrong:** Release builds bundle `sidekick.mjs` and `agentrun.mjs` via `showcase/tauri/sidecar/bundle.sh` and copy only `sidecar/dist/` into the Tauri bundle (`tauri.conf.json:27-29`), so unbundled dynamic imports fail at runtime in packaged apps even though `./build.sh dev` passes.
**Do this instead:** Verify static bundling in `showcase/tauri/sidecar/bundle.sh` or copy required dynamic packages into `dist/node_modules/`, and test bundled execution.

## Error Handling

**Strategy:** Graceful user-facing translation with scrubbed diagnostics and bounded automatic process recovery.

**Patterns:**
- **Process Supervision & Backoff:** `sidecar.rs` restarts a crashed sidecar up to 3 times with `[1, 3, 10]` second backoff (`BACKOFF_SECS` at `sidecar.rs:40`), falling back to an error tray menu (`fallback_menu`) if exhausted. `voice.rs` retries `jarvis-voice` up to 3 times (`voice.rs:92`).
- **Scrubbed Error Translation:** `showcase/tauri/sidecar/errors.mjs` translates provider/network/auth errors into plain-English user messages; `showcase/tauri/sidecar/diagnostics.mjs` redacts tokens, keys, and secrets before writing support bundles.
- **Model Quota Fallback:** When a model hits rate/quota limits during a turn, `sidekick.mjs` (`sidekick.mjs:1644-1652`, `limits.mjs`) records the cooldown and automatically retries the turn on the next configured backup/chain model.
- **Atomic File Recovery:** `store.mjs` (`readJson` at `store.mjs:43-57`) quarantines corrupt JSON files to `*.corrupt-<timestamp>` and falls back to `*.bak` copies.

## Cross-Cutting Concerns

**Logging:**
- Rust shell redirects sidecar and voice `stderr` to rotating logs (`sidekick.log`, `sidekick-voice.log`, capped with `.old` rotation in `main.rs:1579-1632`) inside `~/Jarvis/Data/logs/`.
- Sidecar writes structured JSONL activity and usage logs via `activity.mjs` and `sidekick.mjs` (`logLine`, `logUsage`) with argument lengths redacted via `redactArgs` (`safety.mjs:90-101`).

**Validation:**
- Tool parameter schemas are defined and validated with `zod` (`tools.mjs`, `agentrun.mjs`, `livebrain.mjs`).
- Native inputs (hit rects in `linux.rs:66`, folder rules in `folderaccess.mjs`, second-brain paths in `secondbrain.mjs`, IPC payloads in `sidekick.mjs:2981-3095`) validate bounds, types, and symlink-resolved containment.

**Authentication:**
- AI provider credentials and OAuth tokens live in `~/.gg/auth.json` (`AuthStorage` from `@kenkaiiii/gg-core`), shared with GG Coder.
- Voice/MCP/sync API keys and passphrases live in `~/Jarvis/Data/secrets.json` (via `secrets.mjs`, marked with `@jarvis-secret` in `mcp.json`).
- macOS code signing uses `Jarvis.entitlements`, `Info.plist`, and keychain identities (`build.sh:41-45`); Windows/Linux/macOS bundle configs live in `tauri.*.conf.json`.

---

*Architecture analysis: 2026-12-06*
