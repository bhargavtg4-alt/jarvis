---
phase: 03-settings-ui-rotation-tests-app-bundle
plan: 02
subsystem: sidecar-bundle
tags: [npm-test, tauri, macos-app, key-rotation]
requires:
  - phase: 03-settings-ui-rotation-tests-app-bundle
    provides: "panel.js Gemini Key Pool UI and keyrotation.test.mjs integration suite"
provides:
  - "Full sidecar npm test pass (all macOS test suites green)"
  - "Zero-new-package verification across package.json, package-lock.json, Cargo.toml, and Cargo.lock"
  - "Built, signed, installed, and running /Applications/Jarvis.app with bundled key rotation"
affects: [Jarvis.app]
tech-stack:
  added: []
  patterns: ["esbuild sidecar bundle embedding keypool.mjs into sidekick.mjs"]
key-files:
  created: []
  modified: []
key-decisions:
  - "Confirmed zero new npm/Cargo packages added; sidecar test/run.mjs and Tauri bundle build cleanly."
requirements-completed: [TEST-01, BUILD-01]
completed: 2026-12-06
---

# Phase 03 Plan 02: Full Test Suite, Bundle Build & App Verification Summary

Verified zero new external packages, passed the full sidecar `npm test` suite, rebuilt `Jarvis.app`, installed it to `/Applications/Jarvis.app`, and confirmed both `jarvis` and `jarvis-node .../sidekick.mjs` run with bundled Gemini key rotation (`syncGeminiPool`).

## Verification

- `git diff --name-only -- showcase/tauri/sidecar/package.json showcase/tauri/sidecar/package-lock.json showcase/tauri/src-tauri/Cargo.toml showcase/tauri/src-tauri/Cargo.lock`: empty (0 package changes).
- `cd showcase/tauri/sidecar && npm test`: exited `0` (all macOS suites passed including `keypool.test.mjs`, `keyrotation.test.mjs`, `speaker.test.mjs`, `gemini.test.mjs`, `live.test.mjs`, `panelpages.test.mjs`, `e2e-classic.test.mjs`, `e2e-live.test.mjs`, `folderaccess.test.mjs`; `winopen.test.mjs` skipped on macOS).
- `cd showcase/tauri && TAURI_BUNDLES=app ./build.sh`: exited `0` (`Jarvis.app`, 173.81 MiB, ad-hoc signed).
- Installed to `/Applications/Jarvis.app` via `ditto`, verified `cmp -s` on `sidekick.mjs` and `panel.js`, verified `syncGeminiPool` present in bundled `sidekick.mjs`, launched `/Applications/Jarvis.app`, and confirmed running PIDs for `jarvis` and `jarvis-node .../sidekick.mjs`.
