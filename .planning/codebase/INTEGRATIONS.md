---
last_mapped_commit: 43d9b3cfc7b4d713324a1ce6727a3a4c3936041e
last_mapped_at: 2026-12-06
---
<External Integrations>
**Analysis Date:** 2026-12-06

## APIs & External Services

**LLM & Agent Providers:**
- Multi-provider LLM streaming via `@kenkaiiii/gg-ai` `5.108.0` and `@kenkaiiii/gg-core` `5.108.0` (`showcase/tauri/sidecar/providers.mjs`, `showcase/tauri/sidecar/sidekick.mjs`)
  - Supported API key & OAuth providers: Anthropic (`claude-agent-sdk` `0.3.321` in `showcase/tauri/sidecar/claudecode.mjs`, plus API key), OpenAI (ChatGPT OAuth via `loginChatGPT` and API key), Google Gemini, xAI, Moonshot / Kimi Code, GLM (`z.ai`), MiniMax, Xiaomi MiMo, DeepSeek, Sakana, OpenRouter, Hugging Face, OpenCode / OpenCode Go
  - Credentials/tokens stored in `~/.gg/auth.json` (`AuthStorage`) shared with GG Coder
- OpenAI Codex CLI (optional local CLI integration for background subagents in `showcase/tauri/sidecar/codex.mjs`)
  - Invokes user-installed `@openai/codex` (`codex exec --json`) over a local Unix socket / Windows named pipe MCP bridge (`mcp_servers.jarvis`)
- Local OpenAI-compatible LLM servers (`showcase/tauri/sidecar/local.mjs`):
  - Ollama (default `DEFAULT_LOCAL_ENDPOINTS`), LM Studio (`http://127.0.0.1:1234/v1`), and up to 8 user-configured endpoints (e.g., llama.cpp, vLLM, oMLX) probed via `probeEndpoint`

**Real-Time Voice & Speech-to-Speech:**
- Google Gemini Live API (`showcase/tauri/sidecar/live.mjs`, `showcase/tauri/sidecar/livebrain.mjs`)
  - SDK: `@google/genai` `3.6.1` (`GoogleGenAI` with `apiVersion: 'v1alpha'` WebSocket `live.connect`)
  - Auth: User's Google AI Studio API key (`~/.gg/auth.json`)
  - Streams 16 kHz input PCM / 24 kHz output PCM with function calling (`NON_BLOCKING` for slow tools) and session resumption handles

**Text-to-Speech (TTS):**
- Fish Audio Live TTS (`showcase/tauri/sidecar/fish.mjs`)
  - Endpoints: `wss://api.fish.audio/v1/tts/live` (MessagePack binary WebSocket via `showcase/tauri/sidecar/msgpack.mjs`, 44.1 kHz PCM) and `https://api.fish.audio/wallet/self/api-credit`
  - Models: `drama-3`, `s2.1-pro`, `s2.1-pro-free`
  - Auth: User's Fish Audio API key stored in OS secret store (`secrets.mjs` key `fish`)
- Google Gemini Interactions TTS (`showcase/tauri/sidecar/gemini.mjs`)
  - Endpoint: `https://generativelanguage.googleapis.com/v1beta/interactions` (SSE streaming base64 24 kHz PCM) and `/models?pageSize=1`
  - Models: `gemini-3.8-flash-lite-tts`, `gemini-3.8-flash-tts`
  - Auth: `x-goog-api-key` header (reuses Gemini AI Studio key)
- VoiceStudio Local TTS (`showcase/tauri/sidecar/voicestudio.mjs`)
  - Endpoints: `http://127.0.0.1:3900` (or loopback `JARVIS_VOICESTUDIO_URL`) `/health` (verified via `x-omnivoice-backend` header), `/engines/tts`, `/v1/audio/voices`, and `ws://127.0.0.1:3900/ws/tts`
  - Auth: None (loopback only)

**Speech-to-Text (STT) & Model Hosting:**
- Hugging Face Hub (`showcase/tauri/sidecar/voicemodel.mjs`)
  - Downloads NVIDIA Parakeet TDT 0.6B v3 int8 ONNX model (`encoder-model.int8.onnx`, `decoder_joint-model.int8.onnx`, `vocab.txt`) from `https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce/` with HTTP Range resume and SHA-256 verification
  - Auth: None (public model artifacts); macOS uses on-device/Apple `Speech` framework (`showcase/tauri/src-tauri/voice/main.swift`)

**Web, Knowledge & Skills:**
- Web Search & Web Fetch (`@kenkaiiii/ggcoder/web` in `showcase/tauri/sidecar/tools.mjs`)
  - `createWebSearchTool` / `createWebFetchTool` with `linkedom`, `@mozilla/readability`, `turndown`, `turndown-plugin-gfm`, and `unpdf`; all URLs gated by `checkFetch` SSRF/private-network protection (`showcase/tauri/sidecar/safety.mjs`)
- Wikipedia REST API & Site Favicons (`showcase/tauri/sidecar/draw.mjs`)
  - Fetches summaries from `https://en.wikipedia.org/api/rest_v1/page/summary/...` and `https://<host>/favicon.ico` for visual drawing cards
- GitHub API & Raw Content / `skills.sh` (`showcase/tauri/sidecar/skills.mjs`)
  - Fetches installable `SKILL.md` bundles from `https://api.github.com/repos/<owner>/<repo>`, `https://raw.githubusercontent.com/...`, and `skills.sh` references
- Todoist (`showcase/tauri/sidecar/brief.mjs`)
  - Reads desktop app window or opens `https://app.todoist.com/app/today` via browser/UI automation (`read_window`) for morning briefings (no Todoist API integration)

**Model Context Protocol (MCP):**
- External MCP Client (`showcase/tauri/sidecar/mcp.mjs`)
  - Uses `MCPClientManager` from `@kenkaiiii/ggcoder/mcp` to connect to user-configured stdio commands or remote SSE / Streamable HTTP MCP servers defined in `~/Jarvis/Data/mcp.json`
  - Can import server configurations from `~/.gg/mcp.json` and Claude Desktop (`claude_desktop_config.json`)
  - Supports OAuth sign-in flows via `MCPClientManager.login` and secret substitution via `@jarvis-secret` markers resolved from `secrets.mjs`
  - Every MCP addition and tool call is checked by `checkMcpServer` / `checkMcpCall` (`showcase/tauri/sidecar/safety.mjs`) and `McpToolGuard`
- In-Process MCP Tool Bridges:
  - Serves Jarvis tools to Claude Agent SDK (`showcase/tauri/sidecar/claudecode.mjs`) and Codex CLI (`showcase/tauri/sidecar/codex.mjs`)

## Data Storage

**Databases:**
- None (no SQL/NoSQL database or ORM; all persistence is local atomic JSON files and Markdown files)

**File Storage:**
- Local filesystem (`showcase/tauri/sidecar/datadir.mjs`, `showcase/tauri/sidecar/store.mjs`):
  - `~/Jarvis/Data/settings.json` (user settings, `.bak` backup, atomic temp+`fsync`+rename writes with `0o600` permissions)
  - `~/Jarvis/Data/memory.json` (facts, reminders, commitments), `~/Jarvis/Data/sessions/*.json` (up to 60 session transcripts), `~/Jarvis/Data/mcp.json`, `~/Jarvis/Data/jobs.json`, `~/Jarvis/Data/logs/sidekick.log`
  - `~/Jarvis/Skills/`, `~/Jarvis/Agents/`, and user-selected Second Brain folder (`showcase/tauri/sidecar/secondbrain.mjs`, e.g., Obsidian vault / Markdown repo)
  - Speech model weights in `LOCALAPPDATA/Jarvis/models/parakeet-tdt-0.6b-v3-int8` on Windows or `~/Jarvis/Data/models/...` on Linux (`showcase/tauri/sidecar/voicemodel.mjs`)
- Cross-Device Memory Sync (`showcase/tauri/sidecar/sync.mjs`):
  - Zero-server file-based sync via user-synced cloud folders (iCloud Drive, OneDrive, Dropbox, Google Drive) under `<folder>/Jarvis Sync/<device>.json`
  - Encrypted end-to-end with AES-256-GCM using a key derived from user passphrase via `scrypt` (`sync.json` holds salt + check ciphertext; key stored in OS secret store as `sync-key`)

**Caching:**
- In-memory caches in sidecar (`showcase/tauri/sidecar/catalogs.mjs`, `secondbrain.mjs` rules mtime cache, `datadir.mjs` path cache)
- On-disk binary caches: Parakeet ONNX model weights (`voicemodel.mjs`) and GG Coder/model catalogs

## Authentication & Identity

**Auth Provider:**
- Shared local credential store `~/.gg/auth.json` managed by `@kenkaiiii/gg-core` `AuthStorage` (`showcase/tauri/sidecar/providers.mjs`) supporting provider OAuth flows (Anthropic Claude Code / OpenAI ChatGPT) and provider API keys
- OS-native secret storage for Jarvis-managed secrets (Fish Audio key, MCP server env/header secrets, Memory Sync key) via `showcase/tauri/sidecar/secrets.mjs`:
  - macOS: Login Keychain via signed `jarvis-hands` Swift helper (`secret-get`, `secret-set`, `secret-delete` using `Security` framework)
  - Windows: DPAPI (`System.Security.Cryptography.ProtectedData` CurrentUser) stored in `~/Jarvis/Data/secrets.json`
  - Linux: Desktop Secret Service (`GNOME Keyring`, `KWallet`, `KeePassXC`) via `secret-tool` (`libsecret-tools` / `libsecret`)

## Monitoring & Observability

**Error Tracking:**
- None (no Sentry, Crashlytics, or remote telemetry; `onboarding/index.html` and `PRIVACY.md` confirm no data goes to the developer)

**Logs:**
- Local file logging: Rust shell redirects sidecar `stderr` to `~/Jarvis/Data/logs/sidekick.log` (`showcase/tauri/src-tauri/src/sidecar.rs`)
- User-triggered diagnostic export: `showcase/tauri/sidecar/diagnostics.mjs` bundles redacted logs, system info, and microphone details into a `.log` file in Downloads for manual GitHub issue attachment

## CI/CD & Deployment

**Hosting:**
- GitHub Releases (`EricTechPro/jarvis` on `github.com`) and raw GitHub content (`raw.githubusercontent.com`) for one-line installers (`get.sh`, `get.ps1`)
- In-app updater (`tauri-plugin-updater` `=2.14.1` and `.github/workflows/update-feed.yml` `updates` branch `latest.json` feed) is implemented in `showcase/tauri/src-tauri/src/main.rs` but currently disabled (`UPDATES_ENABLED = false`, `createUpdaterArtifacts: false` in `tauri.conf.json`)

**CI Pipeline:**
- GitHub Actions:
  - `.github/workflows/ci.yml` - Runs on `ubuntu-latest`, `macos-latest`, `windows-latest` (sidecar `npm test`, Rust `cargo test`, native helper `--self-test`/`--smoke`, Xvfb Linux & Windows sidecar launch smoke tests)
  - `.github/workflows/release.yml` - Multi-target release builds on `v*` tags (`aarch64-apple-darwin`, `x86_64-apple-darwin`, `x86_64-pc-windows-msvc`, `x86_64-unknown-linux-gnu`), optional Apple Developer ID / self-signed macOS code-signing & `notarytool` notarization, NSIS prefetch from `tauri-apps/binary-releases`, draft GitHub Release upload, and `latest.json` manifest generation
  - `.github/workflows/pr-title.yml` - Enforces conventional emoji commit/PR title format via `.githooks/commit-msg`
  - `.github/dependabot.yml` - Weekly dependency updates for GitHub Actions, npm (`/showcase/tauri/sidecar`), and Cargo (`/showcase/tauri/src-tauri`)

## Environment Configuration

**Required env vars:**
- None required for end users (credentials are entered interactively via OAuth/API key UI and saved in `~/.gg/auth.json` or OS secret store)
- Optional runtime/dev overrides: `JARVIS_DATA_DIR`, `JARVIS_NODE`, `JARVIS_VOICESTUDIO_URL`, `JARVIS_TEST_AUDIO`, `JARVIS_TRACE`
- CI/Release secrets (`.github/workflows/release.yml`): `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `KEYCHAIN_PASSWORD`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`, `MACOS_CERT_P12`, `MACOS_CERT_PASSWORD`, `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

**Secrets location:**
- End-user AI provider keys/tokens: `~/.gg/auth.json`
- End-user TTS / MCP / Sync secrets: macOS Login Keychain (`jarvis-hands`), Windows DPAPI (`~/Jarvis/Data/secrets.json`), or Linux Secret Service (`secret-tool`)
- Build/signing secrets: GitHub Actions encrypted repository secrets

## Webhooks & Callbacks

**Incoming:**
- Local OAuth HTTP callbacks handled by `@kenkaiiii/gg-core` (ChatGPT sign-in) and `@kenkaiiii/ggcoder/mcp` (MCP server OAuth), rebranded by `showcase/tauri/sidecar/rebrand.mjs`

**Outgoing:**
- None

---

*Integration audit: 2026-12-06*
