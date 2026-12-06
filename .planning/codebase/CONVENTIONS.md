---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
# Coding Conventions

**Analysis Date:** 2026-12-06

## Naming Patterns

**Files:**
- **Sidecar Node.js modules (`showcase/tauri/sidecar/*.mjs`):** Use lowercase single-word or concatenated `flatcase` `.mjs` filenames (e.g., `sidekick.mjs`, `agentrun.mjs`, `agentstream.mjs`, `folderaccess.mjs`, `livebrain.mjs`, `livecall.mjs`, `loopguard.mjs`, `secondbrain.mjs`, `voicemode.mjs`, `voicemodel.mjs`, `voicestudio.mjs`). Keep every module flat in `showcase/tauri/sidecar/`.
- **Sidecar test files (`showcase/tauri/sidecar/test/*.test.mjs`):** Match the module or feature name in `flatcase` or `kebab-case` with `.test.mjs` (e.g., `safety.test.mjs`, `store.test.mjs`, `e2e-classic.test.mjs`, `e2e-live.test.mjs`, `cp13-providers.test.mjs`). Name standalone test doubles without `.test` (e.g., `fakeagent.mjs`, `fakecodex.mjs`, `fakemcpserver.mjs`, `cp13-fakeclaude.mjs`).
- **Desktop overlay browser scripts (`showcase/jarvis/*.js`):** Use `kebab-case.js` (e.g., `agent-cards.js`, `agent-home.js`, `agent-panel.js`, `agent-tools.js`, `ask-bar.js`, `voice-out.js`). When script load order matters in `showcase/desktop.html`, prefix with a two-digit number (`10-dither.js`, `12-sidekick.js`).
- **Rust modules (`showcase/tauri/src-tauri/`):** Use standard `snake_case.rs` (e.g., `main.rs`, `sidecar.rs`, `fullscreen.rs`, `logic.rs`, `wake_e2e.rs`).
- **Swift helpers (`showcase/tauri/src-tauri/hands/`, `voice/`, `shared/`):** Use lowercase single-word `.swift` filenames (`main.swift`, `buddy.swift`, `ink.swift`, `livemic.swift`, `screens.swift`, `wave.swift`, `shot.swift`).

**Functions:**
- **JavaScript / ESM (`*.mjs`, `*.js`):** Use `camelCase` for functions and methods (`writeJson`, `checkRead`, `classifyCommand`, `createTools`, `guardTools`, `panelOpenJs` on JS side). Prefix factory functions with `create` (`createTools`, `createAgents`, `createLiveCall`, `createLiveBrain`, `createMcp`, `createActivity`) and boolean predicates with `is`, `has`, `can`, or `sees` (`isYes`, `isRiskyClick`, `isSmallModel`, `hasHands`, `canCircle`, `seesPointer`).
- **Rust (`*.rs`):** Use `snake_case` (`spawn_sidecar`, `cli_action`, `overlays_stale`, `rotate_log`, `log_path`, `is_game_window`, `hide_console`).
- **Swift (`*.swift`):** Use `camelCase` (`mainWindow`, `newerWindows`, `currentWindow`, `appMatches`, `mayType`, `typingTook`, `typeVerdict`, `boxLabelMatch`).
- **Tauri IPC / bridge globals:** Name Tauri commands in `snake_case` (`sidecar_send`, `set_typing`, `set_hot`, `set_hit_rects`, `panel_hide`, `perm_status`, `screen_check`, `pick_folder`) and window callbacks injected by Rust with a `__jarvis` or `__panel`/`__onboard` prefix (`window.__jarvisPtr`, `window.__jarvisSafe`, `window.__jarvisClick`, `window.__jarvisBuddy`, `window.__jarvisGame`, `window.__panelOpen`, `window.__onboard`).

**Variables:**
- **Module-level constants:** Use `UPPER_SNAKE_CASE` across JS, Rust, and Swift (`SAFE`, `ASK`, `BLOCK`, `MAX_LINE`, `KEEP_SESSIONS`, `SLOW_TOOLS`, `RISKY_CLICK` in `showcase/tauri/sidecar/`; `PANEL_LABEL`, `PANEL_SHUT_MS`, `GENERATION`, `OVERLAY_HOT` in `showcase/tauri/src-tauri/src/main.rs`; `BROWSERS`, `BG` in `showcase/tauri/src-tauri/hands/main.swift`).
- **Locals and parameters:** Use `camelCase` in JS/Swift and `snake_case` in Rust. Short single-letter or compact identifiers (`s`, `m`, `p`, `e`, `t`, `w`, `h`, `dir`, `tmp`) are idiomatic inside small lambdas and helpers.

**Types & Data Shapes:**
- **JavaScript:** No TypeScript. Define runtime schemas with `zod` (`z.object({...})`) for tool parameters in `showcase/tauri/sidecar/tools.mjs` and `showcase/tauri/sidecar/agentrun.mjs`, and validate/normalize plain objects via pure helper functions (e.g., `normalizeFolderPolicy` in `showcase/tauri/sidecar/folderaccess.mjs`).
- **Rust:** Use `PascalCase` for structs and enums (`Sidecar`, `Voice`, `TalkChord`, `Screen`, `Rect`, `Tap`, `State`, `WakeWord`). Wrap shared mutable state in unit/tuple structs holding `Mutex<T>` or `Atomic*` (`struct Sidecar(Mutex<Option<ChildStdin>>);`, `static OVERLAY_HOT: AtomicBool = AtomicBool::new(false);`).
- **Swift:** Use `PascalCase` for structs/enums (`Win`, `TextRank`) and `camelCase` for enum cases (`.unconfirmed`, `.took`, `.dropped`).

## Code Style

**Formatting:**
- **No automated formatter or linter is configured:** There is no `.eslintrc*`, `eslint.config.*`, `.prettierrc*`, `biome.json`, `rustfmt.toml`, or `clippy.toml` in the repository (`AGENTS.md` confirms "There is no linter configured yet").
- **Indentation:** 2 spaces in `.mjs`, `.js`, `.json`, `.yml`, and shell scripts; 4 spaces in `.rs` and `.swift`.
- **Strings & Quotes:** Use single quotes `'...'` in `.mjs`/`.js` (double quotes when strings contain apostrophes or for JSON), double quotes `"..."` in Rust/Swift. Use template literals for string interpolation in JS.
- **Semicolons:** Always terminate statements with `;` in `.mjs` and `.js` (and Rust). Omit semicolons in Swift unless separating multiple statements on one line.
- **Compact expressions:** Short related helpers, regex arrays, or guard clauses are often written compactly on single lines (e.g., `const slash = (p) => String(p ?? '').replace(/\\/g, '/');` in `showcase/tauri/sidecar/safety.mjs`).

**Linting & Static Checks:**
- **Shell scripts:** Run `shellcheck` before opening a PR on any modified `.sh` script (`CONTRIBUTING.md`). All `.sh` scripts start with `set -euo pipefail`.
- **Workflow inline scripts:** CI enforces `.github/scripts/check-inline-node.mjs` on Linux, which parses every `node -e '...'` block in `.github/workflows/*.yml` via `node:vm` to ensure no stray single quote breaks the shell string.
- **Commit & PR subject lint:** `.githooks/commit-msg` (and `.github/workflows/pr-title.yml` for PR titles) enforces `<emoji> [type] scope: subject` using `LC_ALL=C` matching against:
  `✨ [feat]`, `🐛 [fix]`, `🔧 [chore]`, `♻️ [refactor]`, `🧪 [test]`, `⚡️ [perf]`, `📝 [docs]`, `👷 [ci]`, `💄 [ui]`, `🔒 [security]`, `⏪ [revert]`, `🚧 [wip]`.

## Import Organization

**Order in Sidecar ESM (`showcase/tauri/sidecar/*.mjs`):**
1. Local module imports (`./datadir.mjs`, `./safety.mjs`, `./store.mjs`, etc.) or external packages (`@kenkaiiii/gg-agent`, `@kenkaiiii/gg-core`, `@kenkaiiii/ggcoder/web`, `zod`) — note: `sidekick.mjs` mixes local and `@kenkaiiii/*` imports at the top, followed by `node:*` built-ins, then remaining local modules and `zod`.
2. Always use the explicit `node:` protocol for Node built-ins (`node:child_process`, `node:crypto`, `node:fs`, `node:fs/promises`, `node:os`, `node:path`, `node:url`, `node:http`, `node:assert/strict`, `node:vm`).
3. Always include the `.mjs` extension on relative imports (`import { SAFE } from './safety.mjs';`).

**Order in Rust (`showcase/tauri/src-tauri/`):**
1. Module declarations (`#[cfg(target_os = "...")] mod ...;` then unconditional `mod ...;`).
2. `std::*` imports.
3. External crate imports (`serde_json`, `tauri`, etc.).
4. Crate-local `use` imports (`use sidecar::spawn_sidecar;`).

**Path Aliases:**
- None configured. Use relative paths (`./foo.mjs`, `../safety.mjs`) in Node ESM and `new URL('...', import.meta.url)` when resolving files relative to the current module (`showcase/tauri/sidecar/test/panelpages.test.mjs`, `showcase/tauri/sidecar/test/e2e-classic.test.mjs`).

## Error Handling

**User-Facing Error Translation (`showcase/tauri/sidecar/errors.mjs`):**
- Never surface raw exceptions or stack traces to the UI. Route every user-visible failure through `explain(area, err, ctx)` in `showcase/tauri/sidecar/errors.mjs`.
- `AREAS` maps subsystem keys (`sign-in`, `reply`, `key`, `update`, `hearing`, `screen`, `diagnostics`) to area fallback codes (`E10`–`E70`) and ordered regex/predicate matchers (`E11`–`E72`) that produce single-line plain-English messages capped at `MAX_LINE` (`60` chars, or `GUIDE_LINE` `55` / `GUIDE_LINKED` `41` in onboarding).
- Always run diagnostic text and reports through `redact()` or `scrubConfig()` in `showcase/tauri/sidecar/diagnostics.mjs` before displaying or saving logs.

**Tool & IPC Error Handling:**
- **Sidecar tools (`showcase/tauri/sidecar/tools.mjs`, `agentrun.mjs`):** Return structured error strings or throw `new Error(...)` with actionable guidance (e.g., `safety.mjs` returns `{ level: 'block' | 'ask' | 'safe', reason }` and tools throw/reject with `Blocked for safety: ...` or clear recovery steps).
- **Non-critical side effects & cleanup:** Catch and intentionally discard errors on best-effort cleanup or optional probes using empty catch blocks (`try { renameSync(file, aside); } catch {}` in `store.mjs`, `.catch(() => {})` on UI `invoke(...)` calls in `showcase/jarvis/host.js` and `showcase/panel/panel.js`).
- **Tauri / Rust shell (`showcase/tauri/src-tauri/src/`):** Use `let _ = ...` for non-fatal pipe writes (`let _ = writeln!(stdin, "{msg}");` in `main.rs`) and `unwrap_or_default()` / pattern matching for IPC payload parsing.
- **Swift helpers (`hands/main.swift`):** Print one JSON object to stdout via `out(["ok": false, "error": msg])` / `fail(msg)` and exit `0` so the Node sidecar can always parse structured JSON failures.

## Logging

**Framework:** Plain `console.error`, `eprintln!`, and stderr/stdout line protocols — no external logging library.

**Patterns:**
- **Stdout is reserved for protocol messages:** Both `showcase/tauri/sidecar/sidekick.mjs` and `showcase/tauri/sidecar/agentrun.mjs` immediately redirect `console.log` and `console.info` to `console.error` (`console.log = console.info = (...a) => console.error(...a);`) so `process.stdout` carries only newline-delimited JSON (`send = (o) => process.stdout.write(JSON.stringify(o) + '\n')`).
- **Tag stderr logs with bracketed module prefixes:** Use `[store] ...`, `[sidekick] ...` style prefixes (`console.error(\`[store] write \${path.basename(file)} failed\`, e)` in `showcase/tauri/sidecar/store.mjs`).
- **Activity log redaction:** Before writing tool arguments to the activity log, always pass them through `redactArgs(name, args)` / `toolLog(...)` in `showcase/tauri/sidecar/safety.mjs` so typed text, file contents, and briefs are replaced with `[N chars]`.
- **Log rotation & paths:** Rust (`showcase/tauri/src-tauri/src/main.rs`) writes helper logs to `~/Jarvis/Data/logs/` (`sidekick.log`, `sidekick-voice.log`) and rotates them with `rotate_log` keeping one `.old` copy past `LOG_MAX`.
- **Trace flag:** On Linux, `JARVIS_TRACE=1` prints overlay hit-rect updates to aid debugging (`showcase/tauri/src-tauri/src/linux.rs`, `AGENTS.md`).

## Comments

**When to Comment:**
- **File headers:** Every `.mjs`, `.js`, `.rs`, `.swift`, `.sh`, and `.test.mjs` file opens with a concise 2–6 line comment block explaining what the module owns, its IPC/stdio contract (e.g., `// in: ...` / `// out: ...` in `sidekick.mjs` and `agentrun.mjs`), or how to run it (`Run: npm test`).
- **Why over what:** Comments explain non-obvious invariants, OS quirks (macOS privacy prompts, Windows `cmd.exe` quoting, Wayland click-through), and regression history (`// Regression: ...`, `// Regression (v0.2.9, ...): ...`).
- **Section dividers:** Major logical regions inside long files use `// ---------- section name ----------` (`store.mjs`, `host.js`, `hands/main.swift`, `tools.mjs`).

**JSDoc / TSDoc / Doc Comments:**
- **JSDoc (`/** ... */`):** Used selectively on exported functions, constants, and key contracts across `showcase/tauri/sidecar/*.mjs` (e.g., `/** Atomic JSON write. \`backup\` keeps the previous version as <file>.bak. */` in `store.mjs`, `/** read_file / list_files / search_files. Returns { level, reason, path }. */` in `safety.mjs`). Type annotations inside JSDoc (`@param`, `@returns`) are generally omitted; plain prose is preferred.
- **Rustdoc (`///`):** Used on statics, structs, and functions in `showcase/tauri/src-tauri/src/main.rs` and `tests/wake_e2e.rs`.
- **Swift doc comments (`///`):** Used on helper functions in `showcase/tauri/src-tauri/hands/main.swift`.

## Function Design

**Size & Decomposition:**
- Keep pure domain logic (safety rules, error mapping, storage, path resolution, loop detection, markdown parsing, wake-word matching) in small, single-responsibility functions inside dedicated `.mjs` or `.rs` modules so they can be imported and unit-tested without starting Tauri or the sidecar process.
- Entry-point orchestrators (`showcase/tauri/sidecar/sidekick.mjs` ~3,249 lines, `showcase/tauri/src-tauri/src/main.rs` ~2,093 lines, `showcase/tauri/src-tauri/hands/main.swift` ~2,274 lines, `showcase/panel/panel.js` ~1,568 lines, `showcase/onboarding/onboarding.js` ~1,605 lines) remain large monolithic coordinators; avoid adding new pure business logic directly inside them — extract it to a focused module first.

**Parameters:**
- Use an options object with defaults (`{ backup = false } = {}` in `store.mjs`, `{ recursive = false, folderAccess = null } = {}` in `safety.mjs`) when a JS function accepts optional flags or dependency callbacks.
- Inject environment dependencies (like `fork`, `ask`, `ui`, `openUrl`, `fileDir`, `platform`, `env`) as explicit parameters on factories (`createTools(deps)`, `createAgents(deps)`, `createLiveCall(deps)`, `shellFor(command, platform, env)`) to keep modules testable without module-mocking libraries.

**Return Values:**
- Return explicit, uniform result objects (`{ level, reason, path }` in `safety.mjs`, `{ ok: true | false, ... }` in `hands/main.swift`, `Option` / `Result` in Rust) rather than mixed sentinel types.

## Module Design

**Exports:**
- Use named exports (`export function ...`, `export const ...`) for all library modules in `showcase/tauri/sidecar/*.mjs`. Reserve `export default` for standalone fake agent classes loaded dynamically (`showcase/tauri/sidecar/test/fakeagent.mjs`).
- Browser scripts in `showcase/jarvis/*.js`, `showcase/panel/panel.js`, and `showcase/onboarding/onboarding.js` are non-module scripts wrapped in an IIFE `(() => { 'use strict'; ... })();` that attach public APIs to `window.Jarvis` (`const R = (window.Jarvis = ...)` in `showcase/jarvis/core.js`).

**Barrel Files:**
- Do not use `index.mjs` barrel files. Import directly from the specific module (`import { checkRead } from './safety.mjs';`).

## Safety & Repository Conventions

**Mandatory Safety Gate (`AGENTS.md`, `CONTRIBUTING.md`):**
- Every tool touching files, commands, URLs, or external apps must route through `showcase/tauri/sidecar/safety.mjs` (`checkRead`, `checkWrite`, `checkOpen`, `checkLink`, `checkUrl`, `checkFetch`, `classifyCommand`, `checkDrawAction`, `checkMcpCall`), and risky click keywords must stay synchronized with `RISKY` in `showcase/tauri/src-tauri/hands/main.swift` and `HANDS_OFF` in `hands/main.swift` / `hands-win/src/logic.rs`.
- Every rule change in `safety.mjs` requires a matching test case in `showcase/tauri/sidecar/test/safety.test.mjs`.

**Git Discipline:**
- Never pass `--no-verify` when committing.
- Never commit local experiments or prototypes (listed in `.git/info/exclude`).

---

*Convention analysis: 2026-12-06*
