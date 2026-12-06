# Jarvis (with Native Gemini Key Rotation & Folder Access)

## What This Is

Jarvis is a Tauri 2 desktop AI companion (macOS, Windows, Linux) backed by a Node.js 22 sidecar (`showcase/tauri/sidecar/sidekick.mjs`), native OS helpers (`jarvis-voice`, `jarvis-hands`), and local WebView UIs (`showcase/panel`, `showcase/onboarding`, `showcase/jarvis`). It supports Classic text/tool turns, Gemini Live voice calls, spoken replies (Fish Audio, Gemini TTS, VoiceStudio), subagents, and strict folder-level access control.

## Core Value

Automatic, zero-dependency Google Gemini API key rotation built directly into the Jarvis sidecar so Classic chat, subagents, Gemini TTS, and Gemini Live start rotating immediately when Jarvis launches without running any separate background server or adding external packages.

## Requirements

### Validated

- ✓ Strict opt-in Folder Access policy engine (`folderaccess.mjs`), shell/subagent confinement, Settings UI, and tests — `c1d043d`
- ✓ `cross-spawn` security override (`^7.1.1`) and lockfile update — `43d9b3c`

### Active

- [ ] Native `KeyPool` rotation and exponential backoff engine in `showcase/tauri/sidecar/keypool.mjs` with zero external packages
- [ ] Encrypted multi-key storage via `secrets.mjs` with automatic sync of existing single Gemini keys on startup
- [ ] Automatic Gemini key rotation wired into Classic chat, background subagents, Gemini TTS (`gemini.mjs`), and Gemini Live (`live.mjs`), plus optional custom Gemini `baseUrl` support
- [ ] Settings UI (`showcase/panel/panel.js`) to add/remove Gemini keys and view live active/cooldown key status
- [ ] Comprehensive unit and integration tests proving automatic rotation on 429/quota errors and verified `Jarvis.app` bundle build

### Out of Scope

- Embedding or spawning Python/FastAPI (`gemini-api-key-rotator-proxy-server`) inside `Jarvis.app` — adds Python/port dependencies and lacks WebSocket support for Gemini Live
- Adding new npm, Cargo, or Python packages — must use existing Node 22 built-ins and installed sidecar modules only

## Context

- Porting the key rotation & exponential backoff design (`5s` to `600s`) from `/Users/bhargavtamarapalli/Softwares/gemini-api-key-rotator-proxy-server/main.py` natively into Node ESM keeps startup automatic inside `sidekick.mjs` while keeping `keypool.mjs` cleanly isolated as its own module.
- `@kenkaiiii/gg-ai` already honors `options.baseUrl` for Gemini REST calls, `gemini.mjs` uses `GEMINI_API` (`fetch`), and `live.mjs` uses `@google/genai` `live.connect` (`v1alpha` WebSocket).

## Constraints

- **Zero New Packages**: Must not add dependencies to `package.json`, `Cargo.toml`, or Python environments.
- **Security**: Keys must stay in OS-encrypted storage (`secrets.mjs` / `AuthStorage`), never written in plaintext config files or logs (`safety.mjs`).
- **Tests**: All sidecar tests (`npm test` in `showcase/tauri/sidecar`) must remain green on macOS.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Native `keypool.mjs` inside Node sidecar instead of spawning Python proxy | Automatic startup via `jarvis-node`, works for Gemini Live WebSockets + TTS + Classic, encrypted OS storage, zero extra runtime | — Pending |
| Keep optional `geminiBaseUrl` override | Allows users to still point Gemini REST calls at an external proxy (e.g. `http://127.0.0.1:8000`) when desired | — Pending |

---
*Last updated: 2026-12-06 after GSD project initialization*
