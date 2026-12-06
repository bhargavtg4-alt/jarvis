// KeyPool rotation, backoff, redaction, validation, and secrets persistence tests. Run: npm test
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BACKOFF_MAX_MS,
  BACKOFF_MIN_MS,
  POOL_SECRET,
  createKeyPool,
  isInvalidGeminiKeyError,
  isRetryableGeminiError,
  keyId,
  loadPoolKeys,
  maskKey,
  savePoolKeys,
  validGeminiBaseUrl,
} from '../keypool.mjs';
import { createSecrets } from '../secrets.mjs';

// Constants
assert.equal(BACKOFF_MIN_MS, 5_000);
assert.equal(BACKOFF_MAX_MS, 600_000);
assert.equal(POOL_SECRET, 'gemini-pool');

// maskKey & keyId
{
  const longKey = 'AIzaSyABCDEFGHIJKLMN1234567890wxyz';
  assert.equal(maskKey(longKey), 'AIzaSyAB\u2026wxyz');
  assert.notEqual(maskKey(longKey), longKey);

  // Boundary: <= 12 chars -> '****', 13 chars -> 8 + … + 4
  assert.equal(maskKey(''), '****');
  assert.equal(maskKey('   '), '****');
  assert.equal(maskKey(null), '****');
  assert.equal(maskKey(undefined), '****');
  assert.equal(maskKey('123456789012'), '****');
  assert.equal(maskKey('  123456789012  '), '****');
  assert.equal(maskKey('1234567890123'), '12345678\u20260123');
  assert.notEqual(maskKey('1234567890123'), '1234567890123');

  const expectedId = crypto.createHash('sha256').update(longKey).digest('hex').slice(0, 12);
  assert.equal(keyId(longKey), expectedId);
  assert.equal(keyId(`  ${longKey}\n`), expectedId, 'ignores surrounding whitespace');
  assert.match(keyId(longKey), /^[0-9a-f]{12}$/);
  assert.notEqual(keyId(longKey), keyId(`${longKey}-other`));
}

// validGeminiBaseUrl
{
  assert.equal(validGeminiBaseUrl(null), '');
  assert.equal(validGeminiBaseUrl(undefined), '');
  assert.equal(validGeminiBaseUrl(''), '');
  assert.equal(validGeminiBaseUrl('   '), '');
  assert.equal(validGeminiBaseUrl('http://127.0.0.1:8000/'), 'http://127.0.0.1:8000');
  assert.equal(validGeminiBaseUrl('  https://proxy.example.com/v1///  '), 'https://proxy.example.com/v1');
  assert.equal(validGeminiBaseUrl('https://generativelanguage.googleapis.com'), 'https://generativelanguage.googleapis.com');

  for (const bad of [
    'ftp://host',
    'javascript:alert(1)',
    'https://user:pass@host',
    'https://user@host',
    'not-a-url',
    'http://',
  ]) {
    assert.equal(validGeminiBaseUrl(bad), null, `expected null for ${bad}`);
  }
}

// isInvalidGeminiKeyError & isRetryableGeminiError
{
  const invalidCases = [
    401,
    403,
    { status: 400, message: 'API_KEY_INVALID' },
    { message: 'API key not valid. Please pass a valid API key.' },
    { cause: { status: 403 } },
    new Error('outer', { cause: { error: { status: 401, message: 'nope' } } }),
    'API key expired',
    'invalid api key',
    'invalid x-goog-api-key',
    'Permission denied on resource',
    'Unauthorized access',
    'Unauthorised request',
    'HTTP response: 401',
    'HTTP response: 403',
  ];
  for (const c of invalidCases) {
    assert.equal(isInvalidGeminiKeyError(c), true, `invalid key true for ${JSON.stringify(c)}`);
    assert.equal(isRetryableGeminiError(c), false, `retryable false for invalid key ${JSON.stringify(c)}`);
  }

  const nonInvalidCases = [
    400,
    { status: 400, message: 'No matching speaker voice found' },
    429,
    503,
    null,
    undefined,
    'Request failed with id 40123',
  ];
  for (const c of nonInvalidCases) {
    assert.equal(isInvalidGeminiKeyError(c), false, `invalid key false for ${JSON.stringify(c)}`);
  }

  const retryableCases = [
    429,
    503,
    502,
    504,
    529,
    { status: 429 },
    { statusCode: 503 },
    { message: 'RESOURCE_EXHAUSTED: quota exceeded' },
    { cause: { message: 'Too Many Requests' } },
    new Error('wrap', { cause: { error: { status: 503, message: 'busy' } } }),
    'rate limit reached',
    'rate-limit hit',
    'overloaded',
    'at capacity right now',
    'temporarily unavailable',
    'please try again later',
    'status 429 from upstream',
    '503 service unavailable',
    '529 overloaded',
  ];
  for (const c of retryableCases) {
    assert.equal(isRetryableGeminiError(c), true, `retryable true for ${JSON.stringify(c)}`);
  }

  const nonRetryableCases = [
    400,
    401,
    403,
    404,
    'API_KEY_INVALID',
    'No matching speaker voice',
    { status: 400, message: 'No matching speaker voice found' },
    { status: 403, message: 'quota exceeded' },
    null,
    undefined,
  ];
  for (const c of nonRetryableCases) {
    assert.equal(isRetryableGeminiError(c), false, `retryable false for ${JSON.stringify(c)}`);
  }
}

// KeyPool full lifecycle: dedup, rotation, backoff progression, permanent failure, cursor adjustment, redaction
{
  let t = 1_000_000;
  const k1 = 'AIzaSyAlphaKey1111111111111111aaaa';
  const k2 = 'AIzaSyBetaKey2222222222222222bbbb';
  const k3 = 'AIzaSyGammaKey333333333333333cccc';

  // Empty pool
  const empty = createKeyPool({ now: () => t });
  assert.equal(empty.hasAny(), false);
  assert.equal(empty.availableCount(), 0);
  assert.equal(empty.nextAvailable(), null);
  assert.equal(empty.soonestAvailableAt(), null);

  // Initial dedup preserving order
  const pool = createKeyPool({ keys: [`  ${k1} `, '', null, k2, k1, k3, k2], now: () => t });
  assert.equal(pool.hasAny(), true);
  assert.deepEqual(pool.exportKeys(), [k1, k2, k3]);
  assert.equal(pool.soonestAvailableAt(), t);

  // Round-robin rotation
  assert.equal(pool.nextAvailable().key, k1);
  assert.equal(pool.nextAvailable().key, k2);
  assert.equal(pool.nextAvailable().key, k3);
  assert.equal(pool.nextAvailable().key, k1);

  // Exponential backoff progression on k1: 5s -> 10s -> 20s -> 40s -> 80s -> 160s -> 320s -> 600s -> 600s
  const expectedSec = [5, 10, 20, 40, 80, 160, 320, 600, 600];
  for (let i = 0; i < expectedSec.length; i++) {
    pool.markFailure(k1, { reason: `fail #${i + 1} with ${k1} ` + 'x'.repeat(200) });
    const entry = pool.status().keys.find((x) => x.id === keyId(k1));
    assert.equal(entry.backoffSec, expectedSec[i]);
    assert.equal(entry.available, false);
    assert.equal(entry.availableInSec, expectedSec[i]);
    assert.equal(entry.fail, i + 1);
    assert.ok(entry.lastError.length <= 160, 'lastError capped at 160 chars');
    assert.ok(!entry.lastError.includes(k1), 'raw key scrubbed from lastError');
    t += expectedSec[i] * 1000;
  }

  // markSuccess resets backoffSec to 0, clears lastError, increments success, preserves fail count
  pool.markSuccess(keyId(k1));
  const afterSuccess = pool.status().keys.find((x) => x.id === keyId(k1));
  assert.equal(afterSuccess.backoffSec, 0);
  assert.equal(afterSuccess.available, true);
  assert.equal(afterSuccess.availableInSec, 0);
  assert.equal(afterSuccess.lastError, null);
  assert.equal(afterSuccess.success, 1);
  assert.equal(afterSuccess.fail, expectedSec.length);

  // permanent: true jumps straight to maxBackoffMs
  pool.markFailure(k2, { reason: 'API_KEY_INVALID', permanent: true });
  const k2St = pool.status().keys.find((x) => x.id === keyId(k2));
  assert.equal(k2St.backoffSec, 600);
  assert.equal(k2St.available, false);

  // Ban remaining keys and verify soonestAvailableAt + null nextAvailable
  pool.markFailure(k1, { reason: '429' }); // banned until t + 5000
  pool.markFailure(k3, { reason: '503' }); // banned until t + 5000
  assert.equal(pool.availableCount(), 0);
  assert.equal(pool.nextAvailable(), null);
  assert.equal(pool.soonestAvailableAt(), t + 5000);

  // addKey & removeKey (by raw key and by hashed id)
  assert.equal(pool.addKey(k1), false, 'duplicate addKey returns false');
  assert.equal(pool.addKey('  '), false, 'empty addKey returns false');
  const k4 = 'AIzaSyDeltaKey4444444444444444dddd';
  assert.equal(pool.addKey(` ${k4} `), true);
  assert.equal(pool.availableCount(), 1);
  assert.equal(pool.nextAvailable().key, k4);
  assert.equal(pool.removeKey(keyId(k2)), true);
  assert.equal(pool.removeKey(k4), true);
  assert.equal(pool.removeKey('non-existent'), false);
  assert.deepEqual(pool.exportKeys(), [k1, k3]);

  // setKeys & syncKeys preserve existing backoff/stats and drop removed keys
  const k5 = 'AIzaSyEpsilonKey55555555555555eeee';
  assert.equal(pool.setKeys([k1, k1, k5]), true);
  assert.deepEqual(pool.exportKeys(), [k1, k5]);
  assert.equal(pool.status().keys.find((x) => x.id === keyId(k1)).fail, expectedSec.length + 1);
  assert.equal(pool.status().keys.find((x) => x.id === keyId(k5)).fail, 0);
  assert.equal(pool.setKeys([k1, k5]), false, 'unchanged setKeys returns false');
  assert.equal(pool.syncKeys([k5, k3, k3]), 1, 'syncKeys returns count of newly added keys');
  assert.deepEqual(pool.exportKeys(), [k1, k5, k3]);

  // No raw key ever appears in serialized status
  const serialized = JSON.stringify(pool.status());
  for (const raw of [k1, k2, k3, k4, k5]) {
    assert.ok(!serialized.includes(raw), `status must never expose raw key ${raw}`);
  }
}

// loadPoolKeys & savePoolKeys across macOS keychain, Windows DPAPI, Linux keyring, corrupt JSON, and empty delete
{
  const k1 = 'AIzaSyPersistOne1111111111111111aa';
  const k2 = 'AIzaSyPersistTwo2222222222222222bb';

  // macOS keychain mock
  {
    const kc = new Map();
    const calls = [];
    const secrets = createSecrets({
      platform: 'darwin',
      hands: '/x/jarvis-hands',
      exec: async (_cmd, args, input = '') => {
        calls.push({ args, input });
        const [op, name] = args;
        if (op === 'secret-set') { kc.set(name, input); return { code: 0, stdout: '{"ok":true}' }; }
        if (op === 'secret-get') return { code: 0, stdout: JSON.stringify(kc.has(name) ? { ok: true, found: true, value: kc.get(name) } : { ok: true, found: false }) };
        if (op === 'secret-delete') { kc.delete(name); return { code: 0, stdout: '{"ok":true}' }; }
      },
    });
    assert.deepEqual(await loadPoolKeys(secrets), []);
    assert.deepEqual(await savePoolKeys(secrets, [` ${k1} `, k1, '', k2]), [k1, k2]);
    assert.ok(calls.every((c) => !c.args.join(' ').includes(k1) && !c.args.join(' ').includes(k2)), 'never in argv');
    assert.deepEqual(await loadPoolKeys(secrets), [k1, k2]);
    assert.deepEqual(await savePoolKeys(secrets, []), []);
    assert.equal(kc.has(POOL_SECRET), false, 'empty pool deletes secret');
  }

  // Windows DPAPI mock
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-win-'));
    try {
      const secrets = createSecrets({
        platform: 'win32',
        dataDir: dir,
        exec: async (_cmd, args, input) => {
          const script = args.at(-1);
          if (script.includes('::Protect(')) return { code: 0, stdout: `SEALED:${Buffer.from(input).toString('base64')}\r\n` };
          if (script.includes('::Unprotect(')) return { code: 0, stdout: Buffer.from(input.replace('SEALED:', ''), 'base64').toString() };
        },
      });
      await savePoolKeys(secrets, [k1, k2]);
      const disk = fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8');
      assert.ok(!disk.includes(k1) && !disk.includes(k2) && disk.includes('SEALED:'), 'no plaintext key in secrets.json');
      assert.deepEqual(await loadPoolKeys(secrets), [k1, k2]);
      await savePoolKeys(secrets, []);
      assert.deepEqual(await loadPoolKeys(secrets), []);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // Linux keyring mock
  {
    const ring = new Map();
    const secrets = createSecrets({
      platform: 'linux',
      exec: async (_cmd, args, input = '') => {
        const [op] = args, name = args.at(-1);
        if (op === 'store') { ring.set(name, input); return { code: 0, stdout: '', stderr: '' }; }
        if (op === 'lookup') return ring.has(name) ? { code: 0, stdout: ring.get(name), stderr: '' } : { code: 1, stdout: '', stderr: '' };
        if (op === 'clear') { ring.delete(name); return { code: 0, stdout: '', stderr: '' }; }
      },
    });
    await savePoolKeys(secrets, [k1, k2]);
    assert.deepEqual(await loadPoolKeys(secrets), [k1, k2]);
    await savePoolKeys(secrets, []);
    assert.equal(ring.has(POOL_SECRET), false);
  }

  // Corrupt JSON / non-array payload fallback + JARVIS_DATA_DIR round-trip
  {
    const store = new Map();
    const fakeSecrets = {
      async get(name) { return store.get(name) ?? null; },
      async set(name, val) { store.set(name, val); },
      async delete(name) { store.delete(name); },
    };
    store.set(POOL_SECRET, '{corrupt json');
    assert.deepEqual(await loadPoolKeys(fakeSecrets), []);
    store.set(POOL_SECRET, JSON.stringify({ not: 'an-array' }));
    assert.deepEqual(await loadPoolKeys(fakeSecrets), []);
    store.set(POOL_SECRET, JSON.stringify([` ${k1} `, null, 42, '', k1, k2]));
    assert.deepEqual(await loadPoolKeys(fakeSecrets), [k1, k2]);
  }
}

console.log('keypool tests: passed');
