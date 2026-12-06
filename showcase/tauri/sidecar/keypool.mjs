// Multi-key rotation pool and encrypted storage helpers for Gemini API keys.
// Manages round-robin key selection, exponential backoff on quota/transient errors,
// key masking/hashing for status display, baseUrl validation, and OS-encrypted persistence.
import crypto from 'node:crypto';

export const BACKOFF_MIN_MS = 5_000;
export const BACKOFF_MAX_MS = 600_000;
export const POOL_SECRET = 'gemini-pool';

/** Redact a raw API key for safe display in status payloads and logs. */
export function maskKey(key) {
  const s = String(key ?? '').trim();
  if (!s || s.length <= 12) return '****';
  return `${s.slice(0, 8)}\u2026${s.slice(-4)}`;
}

/** Deterministic 12-char lowercase hex SHA-256 identifier for a key. */
export function keyId(key) {
  return crypto.createHash('sha256').update(String(key ?? '').trim()).digest('hex').slice(0, 12);
}

const INVALID_KEY_TEXT = /api_key_invalid|api[ _-]?key (?:not valid|is not valid|expired|invalid)|invalid[ _-]?(?:x-goog-)?api[ _-]?key|permission[ _-]?denied|unauthori[sz]ed|\b40[13]\b/i;
const BAD_400_KEY_TEXT = /(?:api[ _-]?key|key[ _-]?(?:not valid|invalid|expired))/i;
const RETRYABLE_TEXT = /\b(?:429|502|503|504|529)\b|rate[ _-]?limit|too many requests|resource[ _-]?exhausted|quota|overloaded|at capacity|temporarily unavailable|try again/i;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504, 529]);

function errorInfo(errOrStatus) {
  if (errOrStatus == null) return { statuses: [], text: '' };
  if (typeof errOrStatus === 'number') {
    return { statuses: Number.isFinite(errOrStatus) ? [errOrStatus] : [], text: String(errOrStatus) };
  }
  if (typeof errOrStatus !== 'object') return { statuses: [], text: String(errOrStatus) };
  const statuses = [];
  const parts = [];
  for (let e = errOrStatus, n = 0; e != null && n < 4; e = e.cause, n++) {
    if (typeof e !== 'object') { parts.push(String(e)); break; }
    for (const raw of [e.status, e.statusCode, e.error?.status, e.error?.statusCode]) {
      const code = Number(raw);
      if (Number.isInteger(code) && code >= 100 && code <= 599) statuses.push(code);
    }
    const fields = ['status', 'statusCode', 'code', 'reason', 'type']
      .map((k) => (e[k] != null && typeof e[k] !== 'object' ? `${k}=${e[k]}` : ''))
      .filter(Boolean);
    if (e.error && typeof e.error === 'object') {
      if (e.error.message != null) fields.push(String(e.error.message));
      if (e.error.status != null && typeof e.error.status !== 'object') fields.push(`status=${e.error.status}`);
      if (e.error.code != null && typeof e.error.code !== 'object') fields.push(`code=${e.error.code}`);
    }
    parts.push(`${e.message ?? ''} ${fields.join(' ')}`.trim());
  }
  return { statuses, text: parts.filter(Boolean).join(' <- ') };
}

/** Validate and normalize an optional custom Gemini base URL. */
export function validGeminiBaseUrl(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return '';
  let u;
  try { u = new URL(trimmed); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname || u.username || u.password) return null;
  return u.toString().replace(/\/+$/, '');
}

/** Return true when the error or HTTP status indicates an invalid/unauthorized API key. */
export function isInvalidGeminiKeyError(errOrStatus) {
  const { statuses, text } = errorInfo(errOrStatus);
  if (statuses.includes(401) || statuses.includes(403)) return true;
  if (INVALID_KEY_TEXT.test(text)) return true;
  if (statuses.includes(400) && BAD_400_KEY_TEXT.test(text)) return true;
  return false;
}

/** Return true when the error or HTTP status indicates a retryable rate-limit or transient failure. */
export function isRetryableGeminiError(errOrStatus) {
  if (isInvalidGeminiKeyError(errOrStatus)) return false;
  const { statuses, text } = errorInfo(errOrStatus);
  if (statuses.some((s) => RETRYABLE_STATUSES.has(s))) return true;
  return RETRYABLE_TEXT.test(text);
}

function dedupKeys(keys) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(keys) ? keys : []) {
    const k = typeof raw === 'string' ? raw.trim() : '';
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  return out;
}

function makeEntry(key) {
  return {
    key,
    id: keyId(key),
    preview: maskKey(key),
    backoffMs: 0,
    bannedUntil: 0,
    success: 0,
    fail: 0,
    lastError: null,
  };
}

/** Round-robin Gemini API key pool with per-key exponential backoff and redacted status. */
export function createKeyPool({
  keys = [],
  now = () => Date.now(),
  minBackoffMs = BACKOFF_MIN_MS,
  maxBackoffMs = BACKOFF_MAX_MS,
} = {}) {
  let entries = dedupKeys(keys).map(makeEntry);
  let cursor = 0;

  const findEntry = (idOrKey) => {
    const needle = String(idOrKey ?? '').trim();
    if (!needle) return null;
    return entries.find((e) => e.key === needle || e.id === needle) ?? null;
  };

  function setKeys(newKeys) {
    const clean = dedupKeys(newKeys);
    const byKey = new Map(entries.map((e) => [e.key, e]));
    const next = clean.map((k) => byKey.get(k) ?? makeEntry(k));
    const changed = next.length !== entries.length || next.some((e, i) => e.key !== entries[i].key);
    entries = next;
    cursor = entries.length ? cursor % entries.length : 0;
    return changed;
  }

  function syncKeys(extraKeys = []) {
    const before = entries.length;
    setKeys([...entries.map((e) => e.key), ...dedupKeys(extraKeys)]);
    return entries.length - before;
  }

  function addKey(key) {
    const k = typeof key === 'string' ? key.trim() : String(key ?? '').trim();
    if (!k || entries.some((e) => e.key === k)) return false;
    entries.push(makeEntry(k));
    return true;
  }

  function removeKey(idOrKey) {
    const needle = String(idOrKey ?? '').trim();
    if (!needle) return false;
    const idx = entries.findIndex((e) => e.key === needle || e.id === needle);
    if (idx === -1) return false;
    entries.splice(idx, 1);
    if (!entries.length) cursor = 0;
    else if (idx < cursor) cursor--;
    else if (cursor >= entries.length) cursor = 0;
    return true;
  }

  function nextAvailable() {
    if (!entries.length) return null;
    const t = now();
    for (let offset = 0; offset < entries.length; offset++) {
      const idx = (cursor + offset) % entries.length;
      const entry = entries[idx];
      if (t >= entry.bannedUntil) {
        cursor = (idx + 1) % entries.length;
        return { key: entry.key, id: entry.id, preview: entry.preview };
      }
    }
    return null;
  }

  function markSuccess(key) {
    const entry = findEntry(key);
    if (!entry) return false;
    entry.backoffMs = 0;
    entry.bannedUntil = 0;
    entry.lastError = null;
    entry.success++;
    return true;
  }

  function markFailure(key, { reason = '', permanent = false } = {}) {
    const entry = findEntry(key);
    if (!entry) return false;
    entry.fail++;
    let msg = reason ? String(reason) : '';
    if (msg) {
      for (const e of entries) {
        if (e.key && msg.includes(e.key)) msg = msg.split(e.key).join(e.preview);
      }
    }
    entry.lastError = msg ? msg.slice(0, 160) : null;
    entry.backoffMs = permanent
      ? maxBackoffMs
      : (entry.backoffMs > 0 ? Math.min(maxBackoffMs, entry.backoffMs * 2) : minBackoffMs);
    entry.bannedUntil = now() + entry.backoffMs;
    return true;
  }

  const hasAny = () => entries.length > 0;

  const availableCount = () => {
    const t = now();
    let count = 0;
    for (const e of entries) if (t >= e.bannedUntil) count++;
    return count;
  };

  function soonestAvailableAt() {
    if (!entries.length) return null;
    const t = now();
    let soonest = Infinity;
    for (const e of entries) {
      if (t >= e.bannedUntil) return t;
      if (e.bannedUntil < soonest) soonest = e.bannedUntil;
    }
    return soonest;
  }

  const exportKeys = () => entries.map((e) => e.key);

  function status() {
    const t = now();
    let available = 0;
    const keys = entries.map((e) => {
      const isFree = t >= e.bannedUntil;
      if (isFree) available++;
      return {
        id: e.id,
        preview: e.preview,
        available: isFree,
        availableInSec: isFree ? 0 : Math.ceil((e.bannedUntil - t) / 1000),
        backoffSec: Math.round(e.backoffMs / 1000),
        success: e.success,
        fail: e.fail,
        lastError: e.lastError,
      };
    });
    return { count: entries.length, available, keys };
  }

  return {
    setKeys,
    syncKeys,
    addKey,
    removeKey,
    nextAvailable,
    markSuccess,
    markFailure,
    hasAny,
    availableCount,
    soonestAvailableAt,
    exportKeys,
    status,
  };
}

/** Load deduplicated Gemini pool keys from OS-encrypted storage. */
export async function loadPoolKeys(secrets, { secretName = POOL_SECRET } = {}) {
  const raw = await secrets.get(secretName);
  if (!raw) return [];
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  return dedupKeys(parsed);
}

/** Persist deduplicated Gemini pool keys to OS-encrypted storage, or delete when empty. */
export async function savePoolKeys(secrets, keys, { secretName = POOL_SECRET } = {}) {
  const clean = dedupKeys(keys);
  if (!clean.length) {
    await secrets.delete(secretName);
    return [];
  }
  await secrets.set(secretName, JSON.stringify(clean));
  return clean;
}
