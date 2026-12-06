// End-to-end Gemini key rotation integration tests covering:
// 1. Settings -> Model page UI <-> IPC (panel.js in linkedom + node:vm, zero raw keys in DOM)
// 2. Automatic startup sync in sidekick.mjs (auth + gemini-tts -> panelState().geminiPool)
// 3. Classic chat 429 failover & rotation in sidekick.mjs (+ limits.mjs exhaustion + subagent pass-through)
// 4. Gemini TTS 429 failover & custom baseUrl (createSpeaker + GeminiVoice over local HTTP server)
// 5. Gemini Live quota failover (createLiveCall + createLiveBrain + createLive)
// Zero external network calls, zero touches to real HOME, zero extra dependencies. Run: node test/keyrotation.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

import { createAgents } from '../agents.mjs';
import { createLiveBrain } from '../livebrain.mjs';
import { createLiveCall, liveErrorText, SWITCH_TO_CLASSIC } from '../livecall.mjs';
import { createKeyPool, keyId, loadPoolKeys, maskKey, savePoolKeys } from '../keypool.mjs';
import { createLimits, limitFrom } from '../limits.mjs';
import { checkOpen, checkRead, checkWrite } from '../safety.mjs';
import { createSecrets } from '../secrets.mjs';
import { createSpeaker } from '../speaker.mjs';

const SIDEKICK = fileURLToPath(new URL('../sidekick.mjs', import.meta.url));
const AGENT_RUNNER = fileURLToPath(new URL('../agentrun.mjs', import.meta.url));
const PANEL_ROOT = new URL('../../../panel/', import.meta.url);
const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));
const cleanups = [];

function startSidekick(home, data, extraEnv = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, JARVIS_DATA_DIR: data, ...extraEnv };
  for (const k of Object.keys(env)) {
    if (/^(?:GEMINI|GOOGLE|ANTHROPIC|OPENAI)_API_KEY$|^JARVIS_HANDS$|^JARVIS_AGENT$/.test(k)) delete env[k];
  }
  const child = spawn(process.execPath, [SIDEKICK], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = [];
  const waiters = [];
  let buf = '';
  let raw = '';
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.on('data', (d) => {
    raw += d;
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      let m;
      try { m = JSON.parse(line); } catch { continue; }
      out.push(m);
      for (const w of [...waiters]) {
        if (w.pred(m)) {
          waiters.splice(waiters.indexOf(w), 1);
          w.res(m);
        }
      }
    }
  });
  return {
    out,
    get raw() { return raw; },
    get err() { return err; },
    send: (m) => child.stdin.write(`${JSON.stringify(m)}\n`),
    next(pred, what, from = out.length, ms = 15000) {
      const seen = out.slice(from).find(pred);
      if (seen) return Promise.resolve(seen);
      return new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error(`timed out waiting for ${what}\nstdout tail:\n${raw.slice(-2000)}\nstderr:\n${err.slice(-2000)}`)), ms);
        waiters.push({ pred, res: (m) => { clearTimeout(t); res(m); } });
      });
    },
    async stop() {
      child.stdin.end();
      child.kill();
      await new Promise((r) => (child.exitCode != null ? r() : child.once('exit', r)));
    },
  };
}

async function createTempHome(prefix) {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  const data = path.join(home, 'data');
  const jarvisData = path.join(data, 'Jarvis', 'Data');
  fs.mkdirSync(path.join(home, '.gg'), { recursive: true, mode: 0o700 });
  fs.mkdirSync(jarvisData, { recursive: true, mode: 0o700 });
  cleanups.push(() => fs.rmSync(home, { recursive: true, force: true }));

  // Provide an isolated secret-tool shim on Linux CI runners where no keyring daemon is running.
  let extraEnv = {};
  if (process.platform === 'linux') {
    const binDir = path.join(home, 'bin');
    const ringFile = path.join(jarvisData, 'linux-test-keyring.json');
    fs.mkdirSync(binDir, { recursive: true });
    const shim = path.join(binDir, 'secret-tool');
    fs.writeFileSync(shim, `#!/usr/bin/env node
import fs from 'node:fs';
const file = ${JSON.stringify(ringFile)};
const args = process.argv.slice(2);
const op = args[0], name = args.at(-1);
let db = {};
try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
if (op === 'store') {
  db[name] = fs.readFileSync(0, 'utf8');
  fs.writeFileSync(file, JSON.stringify(db, null, 2));
  process.exit(0);
}
if (op === 'lookup') {
  if (Object.hasOwn(db, name)) { process.stdout.write(String(db[name])); process.exit(0); }
  process.exit(1);
}
if (op === 'clear') {
  delete db[name];
  fs.writeFileSync(file, JSON.stringify(db, null, 2));
  process.exit(0);
}
process.exit(1);
`, { mode: 0o755 });
    extraEnv = { PATH: `${binDir}${path.delimiter}${process.env.PATH}` };
  }

  const seedSecret = async (name, value) => {
    if (process.platform === 'linux') {
      const ringFile = path.join(jarvisData, 'linux-test-keyring.json');
      let db = {};
      try { db = JSON.parse(fs.readFileSync(ringFile, 'utf8')); } catch {}
      db[name] = value;
      fs.writeFileSync(ringFile, JSON.stringify(db, null, 2));
      return;
    }
    if (process.platform === 'win32') {
      const secrets = createSecrets({ platform: 'win32', dataDir: jarvisData });
      await secrets.set(name, value);
      return;
    }
    const file = path.join(jarvisData, 'test-secrets.json');
    let db = {};
    try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    db[name] = value;
    fs.writeFileSync(file, JSON.stringify(db, null, 2), { mode: 0o600 });
  };

  return { home, data, jarvisData, extraEnv, seedSecret };
}

function listenServer(handler) {
  const srv = http.createServer(handler);
  cleanups.push(() => new Promise((r) => srv.close(r)));
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      resolve({ server: srv, port, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

try {
  // ---------------------------------------------------------------------------
  // 1. Settings -> Model page UI <-> IPC (panel.js in linkedom + node:vm)
  // ---------------------------------------------------------------------------
  {
    const html = fs.readFileSync(new URL('index.html', PANEL_ROOT), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    const w = parseHTML(html);
    const noop = new Proxy(function () {}, {
      get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : noop),
      apply: () => noop,
      construct: () => noop,
    });
    const sent = [];
    const capture = (...a) => {
      const s = a.map(String).join(' ');
      const m = s.match(/^\[preview\] would send (.*)$/);
      if (m) sent.push(JSON.parse(m[1]));
    };
    const page = {
      matchMedia: () => ({ matches: true, addEventListener() {} }),
      innerWidth: 800,
      innerHeight: 600,
      devicePixelRatio: 1,
      Jarvis: noop,
      requestAnimationFrame: () => 0,
      cancelAnimationFrame() {},
      performance,
      Date,
      Math,
      JSON,
      Promise,
      Map,
      Set,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      URLSearchParams,
      URL,
      location: { search: '?tab=model' },
      navigator: { platform: 'MacIntel', userAgent: 'Macintosh' },
      console: { log: capture, info() {}, warn() {}, error() {}, debug() {} },
      fetch: () => Promise.resolve({ json: () => ({ updates: [] }) }),
      CSS: { escape: (s) => String(s).replace(/["\\]/g, '\\$&') },
      getComputedStyle: () => ({ rowGap: '0', getPropertyValue: () => '' }),
      document: w.document,
    };
    for (const k of ['Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'Node', 'HTMLElement']) {
      if (k in w.window) page[k] = w.window[k];
    }
    page.window = page;
    page.self = page;
    page.addEventListener = () => {};
    page.removeEventListener = () => {};
    w.window.HTMLCanvasElement.prototype.getContext = () => noop;
    w.window.HTMLElement.prototype.focus = function () {};
    w.window.HTMLElement.prototype.getClientRects = () => [];
    w.window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 });
    w.window.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve(), cancel() {} });

    vm.runInContext(fs.readFileSync(new URL('panel.js', PANEL_ROOT), 'utf8'), vm.createContext(page));
    await tick(30);

    const $ = (q) => w.document.querySelector(q);
    const paneText = () => $('#pane-model').textContent;

    assert.match(paneText(), /Gemini key rotation/, 'Model Default tab renders Gemini key rotation group');
    assert.match(paneText(), /1 of 2 ready/, 'shows ready/total summary');
    assert.match(paneText(), /AIza\.\.\.9xQp/, 'renders masked preview for ready key');
    assert.match(paneText(), /AIza\.\.\.4mRt/, 'renders masked preview for cooldown key');
    assert.match(paneText(), /Cooldown 18s \(backoff 10s\)/, 'renders cooldown status');

    // Add a raw key and verify IPC, input clearing, and zero raw-key exposure in DOM.
    const uiRawKey = 'AIzaSyPanelUiSecretKey1111222233334444';
    const keyInput = $('#gp-key');
    assert.ok(keyInput, 'add-key input exists');
    assert.equal(keyInput.getAttribute('type'), 'password', 'key input is masked');
    keyInput.value = `  ${uiRawKey}  `;
    keyInput.dispatchEvent(new page.Event('input'));
    $('[data-k="gp-add"]').dispatchEvent(new page.Event('click'));
    await tick(120);

    const addMsg = sent.find((m) => m.type === 'geminipool' && m.op === 'add');
    assert.deepEqual(addMsg, { type: 'geminipool', op: 'add', key: uiRawKey });
    assert.equal($('#gp-key').value, '', 'key input clears on submit');
    assert.ok(!w.document.body.textContent.includes(uiRawKey), 'raw key never appears in DOM text');
    assert.match(paneText(), /2 of 3 ready/, 'updated state increments pool count');

    // Remove a key via its button.
    $('[data-k="gp-rm:gp2"]').dispatchEvent(new page.Event('click'));
    await tick(120);
    const rmMsg = sent.find((m) => m.type === 'geminipool' && m.op === 'remove' && m.id === 'gp2');
    assert.deepEqual(rmMsg, { type: 'geminipool', op: 'remove', id: 'gp2' });
    assert.ok(!$('[data-k="gp-rm:gp2"]'), 'removed key row disappears after state update');

    // Save and clear custom Gemini base URL.
    const urlInput = $('#gp-baseurl');
    assert.ok(urlInput, 'base URL input exists');
    urlInput.value = 'http://127.0.0.1:8787/v1beta';
    urlInput.dispatchEvent(new page.Event('input'));
    $('[data-k="gp-url-save"]').dispatchEvent(new page.Event('click'));
    await tick(120);

    const saveUrlMsg = sent.find((m) => m.type === 'geminipool' && m.op === 'baseurl' && m.url === 'http://127.0.0.1:8787/v1beta');
    assert.ok(saveUrlMsg, 'save baseUrl sends geminipool baseurl IPC');
    const clearBtn = $('[data-k="gp-url-clear"]');
    assert.ok(clearBtn, 'Clear button renders once custom baseUrl is set');
    clearBtn.dispatchEvent(new page.Event('click'));
    await tick(120);
    assert.ok(sent.some((m) => m.type === 'geminipool' && m.op === 'baseurl' && m.url === ''), 'Clear sends empty baseUrl');

    // Inline error handling via geminipool_error.
    page.__panel({ kind: 'geminipool_error', error: 'Invalid base URL' });
    await tick(20);
    const alertEl = $('#pane-model [role="alert"]');
    assert.ok(alertEl, 'geminipool_error renders inline alert');
    assert.equal(alertEl.textContent, 'Invalid base URL');
    assert.ok(!w.document.body.textContent.includes(uiRawKey), 'raw key still never appears in DOM');
    console.log('  ok  1. panel.js Model page Gemini pool UI <-> IPC & zero raw keys in DOM');
  }

  // ---------------------------------------------------------------------------
  // 2. Automatic startup sync in sidekick.mjs + encrypted pool & geminipool IPC
  // ---------------------------------------------------------------------------
  {
    const K1 = 'AIzaSyStartupAuthKey1111111111111111';
    const K2 = 'AIzaSyStartupTtsKey22222222222222222';
    const K3 = 'AIzaSyAddedViaIpcKey3333333333333333';
    const { home, data, jarvisData, extraEnv, seedSecret } = await createTempHome('jarvis-kr-sync-');

    fs.writeFileSync(path.join(home, '.gg', 'auth.json'), JSON.stringify({
      'gemini-api': { accessToken: K1, refreshToken: '', expiresAt: Date.now() + 86400_000 },
    }), { mode: 0o600 });
    await seedSecret('gemini-tts', K2);
    fs.writeFileSync(path.join(jarvisData, 'settings.json'), JSON.stringify({
      onboarded: true,
      setupVersion: 2,
      voice: false,
      replies: 'text',
      geminiKeySaved: true,
    }), { mode: 0o600 });

    const s = startSidekick(home, data, extraEnv);
    try {
      const from = s.out.length;
      s.send({ type: 'panel_open' });
      const stMsg = await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.geminiPool?.count >= 2,
        'startup sync populates geminiPool with >= 2 keys',
        from,
      );
      const pool = stMsg.msg.state.geminiPool;
      assert.equal(pool.count, 2, 'startup sync merged auth + gemini-tts without manual toggle');
      assert.equal(pool.available, 2, 'both synced keys start ready');
      assert.deepEqual(pool.keys.map((k) => k.preview), [maskKey(K1), maskKey(K2)]);
      assert.equal(pool.baseUrl, '');

      // Add a 3rd key via geminipool IPC, validate baseUrl rejection -> geminipool_error, and remove K3.
      const addFrom = s.out.length;
      s.send({ type: 'geminipool', op: 'add', key: K3 });
      const afterAdd = await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.geminiPool?.count === 3,
        'geminipool add increments count to 3',
        addFrom,
      );
      assert.equal(afterAdd.msg.state.geminiPool.keys[2].preview, maskKey(K3));

      const errFrom = s.out.length;
      s.send({ type: 'geminipool', op: 'baseurl', url: 'ftp://invalid.example.com' });
      const errMsg = await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'geminipool_error',
        'invalid baseUrl emits geminipool_error',
        errFrom,
      );
      assert.match(errMsg.msg.error, /http:\/\/ or https:\/\//);

      const urlFrom = s.out.length;
      s.send({ type: 'geminipool', op: 'baseurl', url: 'http://127.0.0.1:9999/v1beta/' });
      const afterUrl = await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.geminiPool?.baseUrl === 'http://127.0.0.1:9999/v1beta',
        'valid baseUrl normalized and saved in panelState',
        urlFrom,
      );
      assert.equal(afterUrl.msg.state.geminiPool.baseUrl, 'http://127.0.0.1:9999/v1beta');

      const rmFrom = s.out.length;
      s.send({ type: 'geminipool', op: 'remove', id: keyId(K3) });
      const afterRm = await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.geminiPool?.count === 2,
        'geminipool remove drops K3',
        rmFrom,
      );
      assert.deepEqual(afterRm.msg.state.geminiPool.keys.map((k) => k.id), [keyId(K1), keyId(K2)]);

      // Verify zero raw keys leaked in stdout/stderr/settings.json.
      const settingsText = fs.readFileSync(path.join(jarvisData, 'settings.json'), 'utf8');
      for (const rawKey of [K1, K2, K3]) {
        assert.ok(!s.raw.includes(rawKey), `raw key must not appear in sidekick stdout`);
        assert.ok(!s.err.includes(rawKey), `raw key must not appear in sidekick stderr`);
        assert.ok(!settingsText.includes(rawKey), `raw key must not appear in settings.json`);
      }

      // Also verify deduplicated encrypted persistence via loadPoolKeys/savePoolKeys.
      const storeMap = new Map();
      const fakeSecrets = {
        async get(name) { return storeMap.get(name) ?? null; },
        async set(name, val) { storeMap.set(name, val); },
        async delete(name) { storeMap.delete(name); },
      };
      await savePoolKeys(fakeSecrets, [K1, K2, K1]);
      assert.deepEqual(await loadPoolKeys(fakeSecrets), [K1, K2]);
    } finally {
      await s.stop();
    }
    console.log('  ok  2. sidekick.mjs automatic startup sync & geminipool IPC');
  }

  // ---------------------------------------------------------------------------
  // 3. Classic chat 429 failover & rotation in sidekick.mjs + subagent routing
  // ---------------------------------------------------------------------------
  {
    const K1 = 'AIzaSyClassicOne1111111111111111111';
    const K2 = 'AIzaSyClassicTwo2222222222222222222';
    const seenRequests = [];
    let exhaustAll = false;

    const mock = await listenServer((req, res) => {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        const apiKey = req.headers['x-goog-api-key'];
        seenRequests.push({ url: req.url, apiKey, body });
        if (exhaustAll || apiKey === K1) {
          res.writeHead(429, { 'content-type': 'application/json' });
          res.end(JSON.stringify({
            error: {
              code: 429,
              message: 'Resource has been exhausted (e.g. check quota).',
              status: 'RESOURCE_EXHAUSTED',
            },
          }));
          return;
        }
        if (apiKey === K2) {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
          const payload = {
            candidates: [{
              content: { parts: [{ text: 'Rotated cleanly to K2.' }], role: 'model' },
              finishReason: 'STOP',
            }],
            usageMetadata: { promptTokenCount: 8, candidatesTokenCount: 5 },
          };
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 401, message: 'API_KEY_INVALID' } }));
      });
    });

    const { home, data, jarvisData, extraEnv, seedSecret } = await createTempHome('jarvis-kr-classic-');
    fs.writeFileSync(path.join(home, '.gg', 'auth.json'), JSON.stringify({
      'gemini-api': { accessToken: K1, refreshToken: '', expiresAt: Date.now() + 86400_000 },
    }), { mode: 0o600 });
    await seedSecret('gemini-tts', K2);
    fs.writeFileSync(path.join(jarvisData, 'settings.json'), JSON.stringify({
      onboarded: true,
      setupVersion: 2,
      provider: 'gemini',
      model: 'gemini-3.8-flash',
      geminiBaseUrl: `${mock.baseUrl}/v1beta`,
      backups: true,
      fallbacks: ['', ''],
      voice: false,
      replies: 'text',
      geminiKeySaved: true,
    }), { mode: 0o600 });

    const s = startSidekick(home, data, extraEnv);
    try {
      // Wait for startup sync via panel_open.
      let from = s.out.length;
      s.send({ type: 'panel_open' });
      await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.geminiPool?.count === 2,
        'Classic test startup sync',
        from,
      );

      // 3a. Trigger Classic chat turn: K1 returns 429, sidekick rotates automatically to K2 and succeeds.
      from = s.out.length;
      s.send({ type: 'write_tap' });
      const askMsg = await s.next(
        (m) => m.type === 'ui' && m.msg?.kind === 'ask' && m.msg?.id,
        'Classic write_tap ask bubble',
        from,
      );
      const replyFrom = s.out.length;
      s.send({ type: 'answer', id: askMsg.msg.id, text: 'Hello Gemini pool' });
      await s.next(
        (m) => m.type === 'ui' && m.msg?.kind === 'agent' && m.msg?.e?.type === 'text' && String(m.msg.e.text).includes('Rotated cleanly to K2'),
        'Classic reply after 429 rotation to K2',
        replyFrom,
      );
      await s.next(
        (m) => m.type === 'ui' && m.msg?.kind === 'agent' && m.msg?.e?.type === 'done' && !m.msg?.e?.error,
        'Classic turn done after rotation',
        replyFrom,
      );

      assert.deepEqual(
        seenRequests.map((r) => r.apiKey),
        [K1, K2],
        'Classic tried K1 first, rotated on 429 to K2',
      );
      assert.match(seenRequests[0].url, /^\/v1beta\/models\/gemini-3\.8-flash:streamGenerateContent/);

      // Inspect panelState().geminiPool and limits after partial 429.
      const stFrom = s.out.length;
      s.send({ type: 'panel_open' });
      const stAfterOne = (await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.geminiPool?.keys?.[1]?.success === 1,
        'panelState reflects K1 cooldown and K2 success',
        stFrom,
      )).msg.state;

      assert.equal(stAfterOne.geminiPool.count, 2);
      assert.equal(stAfterOne.geminiPool.available, 1);
      assert.equal(stAfterOne.geminiPool.keys[0].available, false, 'K1 entered cooldown');
      assert.equal(stAfterOne.geminiPool.keys[0].fail, 1);
      assert.ok(stAfterOne.geminiPool.keys[0].backoffSec >= 5, 'K1 backoff is >= 5s');
      assert.equal(stAfterOne.geminiPool.keys[1].available, true, 'K2 remains ready');
      assert.equal(stAfterOne.geminiPool.keys[1].success, 1);
      assert.equal(stAfterOne.geminiPool.keys[1].fail, 0);
      assert.deepEqual(stAfterOne.fallbacks.limited, [], 'limits.mjs is NOT marked while K2 is available');

      // 3b. Now exhaust the pool (K2 also returns 429) -> limits.mjs marks Gemini limited.
      exhaustAll = true;
      from = s.out.length;
      s.send({ type: 'write_tap' });
      const ask2 = await s.next(
        (m) => m.type === 'ui' && m.msg?.kind === 'ask' && m.msg?.id,
        'second Classic write_tap ask bubble',
        from,
      );
      const failFrom = s.out.length;
      s.send({ type: 'answer', id: ask2.msg.id, text: 'Exhaust pool now' });
      await s.next(
        (m) => m.type === 'ui' && m.msg?.kind === 'agent' && m.msg?.e?.type === 'error',
        'Classic emits error once all keys in pool are exhausted',
        failFrom,
      );

      const stFrom2 = s.out.length;
      s.send({ type: 'panel_open' });
      const stExhausted = (await s.next(
        (m) => m.type === 'panel' && m.msg?.kind === 'state' && m.msg.state?.fallbacks?.limited?.some((l) => l.label === 'Gemini'),
        'limits.mjs marks Gemini limited only after pool exhaustion',
        stFrom2,
      )).msg.state;
      assert.equal(stExhausted.geminiPool.available, 0);
      assert.ok(stExhausted.fallbacks.limited.some((l) => l.label === 'Gemini'), 'Gemini is marked limited in limits.mjs');
    } finally {
      await s.stop();
    }

    // 3c. Subagent (agents.mjs + agentrun.mjs) baseUrl & rotating key pass-through + limits gating.
    let subTime = 500_000;
    const subPool = createKeyPool({ keys: [K1, K2], now: () => subTime });
    const subLimits = createLimits({ now: () => subTime });
    const subRequests = [];
    const subMock = await listenServer((req, res) => {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        subRequests.push({ url: req.url, apiKey: req.headers['x-goog-api-key'] });
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        if (subRequests.length === 1) {
          res.write(`data: ${JSON.stringify({
            candidates: [{
              content: {
                role: 'model',
                parts: [{
                  functionCall: {
                    id: 'call_fin_1',
                    name: 'finish',
                    args: { outcome: 'Subagent completed with pool key.', report: 'Used pool key and custom baseUrl.' },
                  },
                }],
              },
              finishReason: 'STOP',
            }],
          })}\n\n`);
        } else {
          res.write(`data: ${JSON.stringify({
            candidates: [{
              content: { role: 'model', parts: [{ text: 'Done.' }] },
              finishReason: 'STOP',
            }],
          })}\n\n`);
        }
        res.write('data: [DONE]\n\n');
        res.end();
      });
    });

    // Simulate K1 hitting 429 first: subagent should skip K1, pick K2, and NOT mark limits.
    subPool.markFailure(K1, { reason: '429 RESOURCE_EXHAUSTED' });
    assert.equal(subPool.availableCount(), 1);
    assert.equal(subLimits.isLimited('gemini'), false);

    const { home: subHome } = await createTempHome('jarvis-kr-subagent-');
    const subUi = [];
    const agents = createAgents({
      fork: (await import('node:child_process')).fork,
      ui: (m) => subUi.push(m),
      root: path.join(subHome, 'Jarvis'),
      userName: 'Tester',
      runner: AGENT_RUNNER,
      safety: { checkRead, checkWrite, checkOpen },
      config: {
        allowActions: () => true,
        model: async () => ({
          provider: 'gemini',
          model: 'gemini-3.8-flash',
          route: 'api',
          baseUrl: `${subMock.baseUrl}/sub-v1beta`,
          budget: 80_000,
        }),
        creds: async () => {
          const picked = subPool.nextAvailable()?.key;
          assert.ok(picked, 'subagent gets available key from pool');
          return { apiKey: picked };
        },
      },
    });
    const launched = await agents.start({
      type: 'researcher',
      title: 'Pool subagent',
      brief: 'Verify pool key and baseUrl reach agentrun.',
      returns: 'answer',
    });
    for (let i = 0; i < 200; i++) {
      if (subUi.some((m) => m.kind === 'agents' && m.e?.agent?.id === launched.id && m.e?.type === 'done')) break;
      await tick(25);
    }
    agents.stopAll();
    const doneEvt = subUi.find((m) => m.kind === 'agents' && m.e?.agent?.id === launched.id && m.e?.type === 'done');
    assert.ok(doneEvt, 'subagent completed via local HTTP mock using custom baseUrl');
    assert.equal(doneEvt.e.agent.result.outcome, 'Subagent completed with pool key.');
    assert.ok(subRequests.length >= 1);
    assert.equal(subRequests[0].apiKey, K2, 'subagent skipped cooled-down K1 and used K2');
    assert.match(subRequests[0].url, /^\/sub-v1beta\/models\/gemini-3\.8-flash:streamGenerateContent/);

    // Verify limits.mjs cooldown is only marked after all keys in pool are exhausted.
    const err429 = Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
    subPool.markFailure(K2, { reason: err429.message });
    assert.equal(subPool.availableCount(), 0);
    const lim = limitFrom(err429, subTime);
    assert.ok(lim && lim.kind === 'limit');
    subLimits.mark('gemini', lim.until, lim.kind);
    assert.equal(subLimits.isLimited('gemini'), true);

    console.log('  ok  3. Classic & subagent 429 failover, limits.mjs gating, and baseUrl pass-through');
  }

  // ---------------------------------------------------------------------------
  // 4. Gemini TTS 429 failover & custom baseUrl (createSpeaker + GeminiVoice)
  // ---------------------------------------------------------------------------
  {
    const K1 = 'AIzaSyTtsKeyOne11111111111111111111';
    const K2 = 'AIzaSyTtsKeyTwo22222222222222222222';
    const ttsPool = createKeyPool({ keys: [K1, K2] });
    const ttsHits = [];
    const pcmSample = Buffer.from([1, 0, 2, 0, 3, 0, 4, 0]).toString('base64');

    const ttsMock = await listenServer((req, res) => {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        const apiKey = req.headers['x-goog-api-key'];
        ttsHits.push({ url: req.url, apiKey });
        if (req.url === '/custom-gemini/v1beta/interactions') {
          if (apiKey === K1) {
            res.writeHead(429, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'Quota exceeded', code: 429 } }));
            return;
          }
          if (apiKey === K2) {
            res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
            const delta = {
              index: 0,
              delta: { mime_type: 'audio/l16', data: pcmSample, channels: 1, sample_rate: 24000, type: 'audio' },
              event_type: 'step.delta',
            };
            res.write(`event: step.delta\ndata: ${JSON.stringify(delta)}\n\n`);
            res.write('event: done\ndata: [DONE]\n\n');
            res.end();
            return;
          }
        }
        res.writeHead(404);
        res.end('not found');
      });
    });

    const emitted = [];
    const problems = [];
    const sp = createSpeaker({
      emit: (m) => emitted.push(m),
      onProblem: (p) => problems.push(p),
      beatPhrases: [],
      bundled: () => null,
    });
    sp.setProvider('gemini');
    sp.setBaseUrl(`${ttsMock.baseUrl}/custom-gemini/v1beta///`);
    sp.setKeyPool(ttsPool);
    assert.equal(sp.on, true, 'speaker is active with key pool');

    const r = sp.start();
    assert.ok(r, 'speaker started reply');
    r.say('Hello with rotating Gemini TTS.');
    r.end();

    for (let i = 0; i < 100; i++) {
      if (emitted.some((m) => m.kind === 'speech' && m.id === r.id && m.end)) break;
      await tick(20);
    }

    assert.deepEqual(problems, [], 'no problem reported after 429 rotation succeeds on K2');
    assert.deepEqual(
      ttsHits,
      [
        { url: '/custom-gemini/v1beta/interactions', apiKey: K1 },
        { url: '/custom-gemini/v1beta/interactions', apiKey: K2 },
      ],
      'requests targeted normalized custom baseUrl and rotated K1 -> K2 on 429',
    );
    const audioMsg = emitted.find((m) => m.kind === 'speech' && m.id === r.id && m.pcm);
    const endMsg = emitted.find((m) => m.kind === 'speech' && m.id === r.id && m.end);
    assert.ok(audioMsg && audioMsg.pcm === pcmSample, 'PCM audio emitted from K2');
    assert.ok(endMsg && endMsg.chars > 0, 'ended with spoken chars (did not fall back to text)');

    const ttsStatus = ttsPool.status();
    assert.equal(ttsStatus.keys[0].available, false, 'K1 is in cooldown');
    assert.equal(ttsStatus.keys[0].fail, 1);
    assert.equal(ttsStatus.keys[1].available, true, 'K2 is ready');
    assert.equal(ttsStatus.keys[1].success, 1);
    console.log('  ok  4. Gemini TTS 429 rotation & custom baseUrl');
  }

  // ---------------------------------------------------------------------------
  // 5. Gemini Live quota failover (createLiveCall + createLiveBrain + createLive)
  // ---------------------------------------------------------------------------
  {
    let tNow = 1_000_000;
    const K1 = 'AIzaSyLiveKeyOne1111111111111111111';
    const K2 = 'AIzaSyLiveKeyTwo2222222222222222222';
    const livePool = createKeyPool({ keys: [K1, K2], now: () => tNow });

    const connectCalls = [];
    let currentKey = null;
    let failConnectWithQuota = false;

    const fakeConnect = async (params) => {
      const usedKey = currentKey;
      if (failConnectWithQuota) {
        connectCalls.push({ key: usedKey, params, failed: true });
        throw new Error('You exceeded your current quota, RESOURCE_EXHAUSTED');
      }
      const sess = {
        key: usedKey,
        params,
        closed: false,
        sendRealtimeInput() {},
        sendToolResponse() {},
        close() { sess.closed = true; },
        server: (msg) => params.callbacks.onmessage(msg),
        drop: (code = 1011, reason = '') => params.callbacks.onclose?.({ code, reason }),
      };
      connectCalls.push(sess);
      return sess;
    };

    const liveUi = [];
    const asked = [];
    let toClassicCount = 0;

    const liveCall = createLiveCall({
      makeBrain: async (emit) => createLiveBrain({
        emit,
        key: () => {
          const picked = livePool.nextAvailable()?.key ?? null;
          currentKey = picked;
          return picked;
        },
        onKeySuccess: (k) => { if (k) livePool.markSuccess(k); },
        onKeyFailure: (k, info) => {
          if (k) livePool.markFailure(k, { reason: String(info?.message ?? info?.reason ?? ''), permanent: info?.reason === 'key' });
        },
        connect: fakeConnect,
        tools: [],
        system: () => 'You are Jarvis.',
      }),
      ui: (m) => liveUi.push(m),
      send: () => {},
      ask: async (o) => { asked.push(o); return true; },
      toClassic: () => { toClassicCount++; },
      now: () => tNow,
    });

    // 5a. Start call on K1 -> drop with RESOURCE_EXHAUSTED -> rotates automatically to K2 and reaches listening.
    await liveCall.toggle();
    assert.equal(liveCall.open, true);
    assert.equal(connectCalls.length, 1);
    assert.equal(connectCalls[0].key, K1);

    connectCalls[0].drop(1011, 'RESOURCE_EXHAUSTED: quota exceeded');
    await tick(20);

    assert.equal(connectCalls.length, 2, 'Live reconnected automatically using K2 after K1 quota drop');
    assert.equal(connectCalls[1].key, K2);
    assert.equal(asked.length, 0, 'no Switch to Classic prompt while K2 is available');
    assert.equal(toClassicCount, 0);

    // Server sends a message on K2 -> triggers onKeySuccess(K2) and keeps call open in listening state.
    connectCalls[1].server({ serverContent: { inputTranscription: { text: 'Hello' } } });
    await tick(10);

    const st1 = livePool.status();
    assert.equal(st1.keys[0].available, false, 'K1 is in cooldown after quota failure');
    assert.equal(st1.keys[0].fail, 1);
    assert.equal(st1.keys[1].available, true, 'K2 recorded success');
    assert.equal(st1.keys[1].success, 1);
    assert.ok(liveUi.some((m) => m.kind === 'live' && m.state === 'listening'), 'Live call reached listening state on K2');

    liveCall.hangUp('tap');

    // 5b. When all keys fail quota, Live prompts Switch to Classic; once cooldown expires, next toggle() reconnects cleanly.
    failConnectWithQuota = true;
    await liveCall.toggle();
    await tick(20);
    assert.equal(asked.length, 1, 'exhausting all keys surfaces quota prompt');
    assert.equal(asked[0].placeholder, liveErrorText('quota'));
    assert.deepEqual(asked[0].choices, [SWITCH_TO_CLASSIC, 'Not now']);
    assert.equal(toClassicCount, 1);
    assert.equal(livePool.availableCount(), 0);

    // Advance virtual clock past K2's 5s backoff -> next toggle() picks available key and reaches listening.
    tNow += 6_000;
    failConnectWithQuota = false;
    const beforeLen = connectCalls.length;
    await liveCall.toggle();
    await tick(10);
    assert.equal(connectCalls.length, beforeLen + 1);
    assert.equal(liveCall.open, true);
    liveCall.hangUp('tap');
    console.log('  ok  5. Gemini Live quota failover (createLiveCall + createLiveBrain + createLive)');
  }
} finally {
  while (cleanups.length) {
    const fn = cleanups.pop();
    try { await fn(); } catch {}
  }
}

console.log('keyrotation tests: passed');
process.exit(0);
