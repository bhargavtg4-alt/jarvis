---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
# Testing Patterns

**Analysis Date:** 2026-12-06

## Test Framework

**Runner:**
- **Sidecar (Node.js 22+ ESM):** Custom zero-dependency process-per-file runner at `showcase/tauri/sidecar/test/run.mjs` (configured via `"test": "node test/run.mjs"` in `showcase/tauri/sidecar/package.json`). No Jest, Vitest, Mocha, or `node:test` wrapper is used.
- **Rust (`src-tauri`, `voice-win`, `hands-win`):** Built-in `cargo test` (`#[cfg(test)]` unit tests and integration test in `showcase/tauri/src-tauri/voice-win/tests/wake_e2e.rs`).
- **macOS Swift helpers (`jarvis-hands`, `jarvis-voice`):** Built-in CLI self-test flags compiled directly into the binaries (`--self-test` in `showcase/tauri/src-tauri/hands/main.swift`; `--test-gain`, `--test-wake`, `--test-snap`, `--test-clicks`, `--test-chord`, `--test-mics`, `--test-livemic` in `showcase/tauri/src-tauri/voice/main.swift`).
- **CI workflow lint:** `.github/scripts/check-inline-node.mjs` validates inline `node -e '...'` blocks across `.github/workflows/*.yml` using `node:vm`.

**Assertion Library:**
- **Node.js:** `node:assert/strict` (`import assert from 'node:assert/strict';`).
- **Rust:** `assert!`, `assert_eq!` in `#[cfg(test)]` modules.
- **Swift:** Custom `check(_ name: String, _ ok: Bool)` helper accumulating failures and exiting `1` on non-zero failure count.

**Run Commands:**
```bash
# Sidecar (from showcase/tauri/sidecar/)
npm test                                               # Run all 104 test/*.test.mjs files sequentially in isolated processes
node test/safety.test.mjs                              # Run a single sidecar test file directly
npm run coverage                                       # Run all sidecar tests under c8 coverage

# Rust (from showcase/tauri/)
cargo test --locked --manifest-path src-tauri/Cargo.toml              # App shell unit tests
cargo test --locked --manifest-path src-tauri/hands-win/Cargo.toml    # Windows hands logic (runs on any OS)
cargo test --release --locked --manifest-path src-tauri/voice-win/Cargo.toml  # Voice helper (Linux/Windows)

# Manual wake-word E2E (requires Parakeet model on disk)
JARVIS_VOICE_MODEL=<model-dir> cargo test --features e2e --test wake_e2e -- --ignored --nocapture

# macOS Swift self-tests (after ./build.sh dev, from showcase/tauri/)
src-tauri/binaries/jarvis-hands-"$(rustc -vV | sed -n 's/^host: //p')" --self-test
src-tauri/binaries/jarvis-voice-"$(rustc -vV | sed -n 's/^host: //p')" --test-wake
```

## Test File Organization

**Location:**
- **Sidecar & UI tests:** Centralized in `showcase/tauri/sidecar/test/` (104 `*.test.mjs` files + 4 shared fake CLIs/servers + `run.mjs`). Browser UI pages (`showcase/onboarding/`, `showcase/panel/`, `showcase/jarvis/`) are also tested from here by loading their HTML/JS into `linkedom` + `node:vm` or regex/source assertions (e.g., `showcase/tauri/sidecar/test/cp11-12-guide.test.mjs`, `showcase/tauri/sidecar/test/panelpages.test.mjs`).
- **Rust tests:** Co-located `#[cfg(test)] mod tests` blocks at the bottom of source files (`showcase/tauri/src-tauri/src/main.rs`, `linux.rs`, `fullscreen.rs`, `voice.rs`, `tap.rs`, `hands-win/src/logic.rs`, `voice-win/src/main.rs`, `audio.rs`, `ink.rs`, `keys.rs`, `wake.rs`), plus `showcase/tauri/src-tauri/voice-win/tests/wake_e2e.rs`.
- **Swift tests:** Inline inside `switch cmd` / `if args.contains(...)` branches in `showcase/tauri/src-tauri/hands/main.swift` and `showcase/tauri/src-tauri/voice/main.swift`.

**Naming:**
- Sidecar tests must end in `.test.mjs` so `test/run.mjs` auto-discovers them (`all = readdirSync(dir).filter((f) => f.endsWith('.test.mjs'))`) without editing `package.json`.
- `test/run.mjs` maintains a `FIRST` array of 40 original test files run in fixed order, then runs any newer `*.test.mjs` files sorted alphabetically, stopping immediately on the first non-zero exit code.

**Structure:**
```text
showcase/tauri/sidecar/test/
├── run.mjs                  # Sequential process-per-file test runner with fresh temp HOME
├── fakeagent.mjs            # Scripted agent model double (JARVIS_FAKE_AGENT)
├── fakecodex.mjs            # Fake Codex CLI + MCP client double
├── cp13-fakeclaude.mjs      # Fake Claude Code CLI OAuth double
├── fakemcpserver.mjs        # Local 127.0.0.1 Streamable HTTP MCP test server
├── safety.test.mjs          # Pure unit table tests (commands, read/write/open/url/link)
├── e2e-classic.test.mjs     # CP-* end-to-end Classic chat + tools + agents
├── e2e-live.test.mjs        # CP-* end-to-end Live call + tools + agents
├── cp11-12-guide.test.mjs   # linkedom + node:vm test for onboarding UI
└── *.test.mjs               # Feature and regression tests
```

## Test Structure

**Suite Organization:**
Sidecar tests run top-level procedural blocks (`{ ... }` or `async function cp(name, fn)`) with `node:assert/strict` assertions and `console.log('...: passed')` at the end. No `describe`/`it` framework is used.

```javascript
// Pattern from showcase/tauri/sidecar/test/safety.test.mjs
import assert from 'node:assert/strict';
import { ASK, BLOCK, SAFE, classifyCommand } from '../safety.mjs';

const HOME = '/Users/ken';
const failures = [];
const cases = (label, fn, table) => {
  for (const [input, want] of table) {
    const got = fn(input);
    if (got.level !== want) failures.push(`${label}: ${JSON.stringify(input)} → ${got.level} (${got.reason}), wanted ${want}`);
  }
};

cases('command', (c) => classifyCommand(c, HOME), [
  ['ls -la', SAFE],
  ['git diff HEAD~1', ASK],
  ['sudo rm -rf /', BLOCK],
]);
assert.equal(failures.length, 0, `\n${failures.join('\n')}`);
```

**Critical-Path (`cp`) Pattern (`e2e-classic.test.mjs`, `e2e-live.test.mjs`, `regress-live.test.mjs`):**
```javascript
const cp = async (name, fn) => {
  try { await fn(); } catch (err) { err.message = `${name}: ${err.message}`; throw err; }
  console.log(`ok ${name}`);
};

await cp('CP-1 Live call opens, answers a text turn with text and voice, and hangs up cleanly (tap)', async () => {
  // exercise full wired stack and assert
});
```

**Isolation & Teardown Patterns:**
- `test/run.mjs` creates a unique `os.tmpdir()/jarvis-test-*` directory per test file, injects `HOME` and `USERPROFILE` into the child process env, and removes it with `rmSync(data, { recursive: true, force: true })` on exit so tests never touch `~/.gg` or `~/Jarvis`.
- Individual test files that can be run standalone (`store.test.mjs`, `agentrun.test.mjs`, `e2e-classic.test.mjs`, `cp13-providers.test.mjs`) also create their own `mkdtempSync` directory, set `process.env.HOME`, `process.env.USERPROFILE`, and `process.env.JARVIS_DATA_DIR` **before** dynamically importing modules (`await import('../store.mjs')`) because `store.mjs` and `datadir.mjs` resolve `DIR` at module evaluation time.
- Clean up temp dirs in `process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }))` in Node tests and `let _ = std::fs::remove_dir_all(&dir);` in Rust tests.
- When testing fresh module state in the same process (`store.test.mjs`), re-import with a cache-busting query string: `await import(STORE + '?again')`.

## Mocking

**Framework:** No mocking library (`sinon`, `vi.mock`, `mockito`) is used. Tests rely on dependency injection, environment-variable test doubles, `globalThis.fetch` stubs, and `node:vm` browser sandboxes.

**Patterns:**
1. **Dependency injection into factories (`e2e-live.test.mjs`, `e2e-classic.test.mjs`, `agentrun.test.mjs`):**
   ```javascript
   const made = createTools({
     allowActions: () => actionsOn,
     ask: async (q) => { allowAsked.push(q?.placeholder); return allowAnswer ?? true; },
     openUrl: noop,
     ui: (m) => overlay.push(m),
     fileDir: () => brainDir,
     readOnly: () => [path.join(brainDir, '_raw')],
   });
   ```
2. **Environment-swapped process/CLI test doubles:**
   - `JARVIS_HANDS`: Set to a generated temporary `.mjs` script (`hands.mjs`) that logs argv to a `.jsonl` file and prints mocked JSON responses (`e2e-classic.test.mjs`, `e2e-live.test.mjs`, `agentrun.test.mjs`).
   - `JARVIS_FAKE_AGENT`: Loaded by `agentrun.mjs` (`test/fakeagent.mjs`) to play scripted tool-call sequences without real LLM API calls.
   - `PATH` prepending: Write executable `open` / `xdg-open` shell shims into a temp `bin/` directory prepended to `PATH` to record opened URLs (`e2e-classic.test.mjs`).
   - `FAKE_CODEX_*` / `FAKE_CLAUDE_*`: Control fake CLI binaries (`test/fakecodex.mjs`, `test/cp13-fakeclaude.mjs`).
3. **Network & WebSocket transport stubs:**
   - Override `globalThis.fetch = async (url) => new Response(...)` in `e2e-live.test.mjs` to capture URLs and block real network calls.
   - Inject a fake Gemini Live `connect(params)` session object with `.server(msg)` and `.drop(e)` helpers (`e2e-live.test.mjs`, `regress-live.test.mjs`).
   - Start a local loopback HTTP server on `127.0.0.1:0` (`test/fakemcpserver.mjs`) for MCP JSON-RPC tests (`cp14-connections.test.mjs`).
4. **Browser DOM sandbox (`cp11-12-guide.test.mjs`):**
   - Load real HTML with `linkedom` (`parseHTML`), provide mock `window.__TAURI__.core.invoke` and Proxy no-ops for canvas/Jarvis, and execute `onboarding.js` inside `vm.runInNewContext` / `vm.createContext(page)`.
   - Use `JSON.parse(JSON.stringify(args.msg))` when crossing the `node:vm` realm boundary so `assert.deepEqual` compares plain objects with matching prototypes.
5. **Source-pinning assertions (`store.test.mjs`, `cp13-providers.test.mjs`, `panelpages.test.mjs`):**
   - Because `sidekick.mjs` executes top-level side effects on import, tests read `sidekick.mjs` / `panel.js` via `fs.readFileSync` and assert regex patterns or `vm.runInNewContext` extracts to verify glue code hasn't drifted.

**What to Mock:**
- External LLM APIs, Gemini Live sockets, Codex/Claude CLIs, OS GUI automation (`jarvis-hands`), browser launching (`open`/`xdg-open`), Tauri `invoke`, and outbound `fetch`.

**What NOT to Mock:**
- `safety.mjs` path/command/URL checks, `store.mjs` atomic disk writes/backups/pruning, `loopguard.mjs` loop detection, `agentrun.mjs` worker IPC, and `errors.mjs` formatting — always test the real implementations against temp directories.

## Fixtures and Factories

**Test Data:**
- Build test fixtures inline inside each test file using local helpers and temp directories (`mkdtempSync`).
- Common factory helpers defined locally per suite: `brainSetup()`, `liveCall()`, `openGuide()`, `state(over)`, `tool(name, execute, parameters)`, `handsCalls()`.

**Location:**
- No shared `fixtures/` directory. Standalone reusable test doubles live directly in `showcase/tauri/sidecar/test/` (`fakeagent.mjs`, `fakecodex.mjs`, `cp13-fakeclaude.mjs`, `fakemcpserver.mjs`).

## Coverage

**Requirements:**
- No minimum coverage threshold is enforced in CI (`.github/workflows/ci.yml` runs `npm test`, not `npm run coverage`).

**View Coverage:**
```bash
cd showcase/tauri/sidecar
npm run coverage
```
Configured in `showcase/tauri/sidecar/package.json` using `c8`:
`c8 --all --src . --exclude "test/**" --exclude "bench/**" --exclude "node_modules/**" --exclude "beats/**" --exclude "dist/**" --reporter=text-summary --reporter=json-summary node test/run.mjs`.

## Test Types

**Unit Tests:**
- **Sidecar (`showcase/tauri/sidecar/test/`):** Table-driven and scenario unit tests for pure modules (`safety.test.mjs`, `errors.test.mjs`, `store.test.mjs`, `loopguard.test.mjs`, `pointing.test.mjs`, `reply.test.mjs`, `speech.test.mjs`, `folderaccess.test.mjs`, etc.).
- **Rust (`#[cfg(test)]`):** Pure logic unit tests across `src-tauri/src/` (CLI flags, overlay staleness, log rotation, key tap state machine, fullscreen game detection, Linux hit-rects/session/autostart), `hands-win/src/logic.rs` (`self_test()`), and `voice-win/src/` (wake-word matching, audio gain, key chords).
- **Swift:** `--self-test` in `hands/main.swift` and `--test-*` flags in `voice/main.swift` run deterministic in-process checks during macOS CI.

**Integration Tests:**
- **Worker & IPC integration:** `agentrun.test.mjs`, `codexrun.test.mjs`, `claudecode.test.mjs`, `cp13-providers.test.mjs`, `cp14-connections.test.mjs` spawn real child processes (`fork`, `spawn`) and local HTTP servers (`fakemcpserver.mjs`) against temp data directories.
- **UI integration:** `cp11-12-guide.test.mjs`, `brainsetup-panel.test.mjs`, `panelpages.test.mjs` load real HTML/JS files from `showcase/onboarding/` and `showcase/panel/` into `linkedom` + `node:vm`.

**E2E Tests:**
- **Sidecar scripted E2E:** `e2e-classic.test.mjs` and `e2e-live.test.mjs` wire the full tool stack, loop guard, agent manager, and Live call/brain state machines together against `fakeagent.mjs`, fake `hands.mjs`, and stubbed transports.
- **CI App & OS Smoke Tests (`.github/workflows/ci.yml`):**
  - **Windows:** `jarvis-hands-x86_64-pc-windows-msvc.exe --smoke` automates a real Notepad window; `jarvis.exe` smoke test verifies sidecar startup and `start` log line.
  - **Linux:** Runs the compiled debug binary under `dbus-run-session -- xvfb-run` with `JARVIS_TRACE=1`, verifies sidecar startup (`start` log line), `--summon` single-instance behavior, and `hit rects: [(` overlay output.
  - **Wake-word E2E (`voice-win/tests/wake_e2e.rs`):** `#[ignore]` integration test invoked manually with `JARVIS_VOICE_MODEL` and `say` / WAV recordings.

## Common Patterns

**Async Testing:**
Tests run at top-level ESM (`await ...`) and poll state with compact `until` / `tick` helpers:
```javascript
// From showcase/tauri/sidecar/test/regress-live.test.mjs
const until = async (fn, ms = 2000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 5)); }
};
const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));
```

**Error Testing:**
- **Async rejections:** `await assert.rejects(promise, /pattern/);` (`cp13-providers.test.mjs`).
- **Sync throws / tool errors:** Capture `{ ok: false, result: e.message }` inside a test `play()` harness and assert `assert.equal(r.ok, false)` + `assert.match(r.result, /.../ )` (`e2e-classic.test.mjs`), or `assert.throws(() => ..., /.../)`.
- **Cross-platform guards:** Gate OS-specific checks cleanly when CI runs on Ubuntu, macOS, and Windows (e.g., `if (process.platform !== 'win32')` for POSIX file mode `0o600` in `store.test.mjs`, `['darwin', 'win32'].includes(process.platform)` for `hands` helper checks in `e2e-classic.test.mjs` and `e2e-live.test.mjs`).

---

*Testing analysis: 2026-12-06*
