// Folder-level access control policy for Jarvis.
// Default-deny strict allowlist with per-folder Read-Only, Read-Write, and Explicit Deny overrides.
// Pure functions so every rule and precedence edge case is tested in test/folderaccess.test.mjs.
import fs from 'node:fs';
import nodePath from 'node:path';

const path = nodePath.posix;
const slash = (p) => String(p ?? '').replace(/\\/g, '/');
const isAbs = (p) => p.startsWith('/') || /^[a-z]:\//i.test(p);
const foldCase = (p) => p.toLowerCase();

export const ACCESS_LEVELS = ['read', 'write', 'deny'];

export const DEFAULT_FOLDER_ACCESS = Object.freeze({
  enabled: false,
  mode: 'strict',
  confineShell: true,
  confineAgents: true,
  allowSecondBrain: true,
  rules: [],
});

/** Normalize a path to forward-slash absolute form with ~ expanded and trailing slash removed. */
export function normPath(p, home) {
  const s = slash(p).trim();
  const h = slash(home).replace(/(.)\/$/, '$1');
  const abs = s === '~' ? h : s.startsWith('~/') ? path.join(h, s.slice(2)) : isAbs(s) ? s : path.join(h, s);
  return path.normalize(abs).replace(/(.)\/$/, '$1');
}

/** Resolve symlinks along an existing or not-yet-created path (up to depth 8). */
export function realPathOf(abs, depth = 0) {
  if (depth > 8) return abs;
  try {
    return slash(fs.realpathSync.native(abs)).replace(/(.)\/$/, '$1');
  } catch {
    // Walk up until an existing parent directory is found so dangling links / new files still resolve symlinks.
  }
  const rest = [];
  let at = abs;
  for (let i = 0; i < 64; i++) {
    try {
      const st = fs.lstatSync(at);
      if (st.isSymbolicLink()) {
        const target = slash(fs.readlinkSync(at));
        const next = isAbs(target) ? target : path.join(path.dirname(at), target);
        return realPathOf(path.join(next, ...rest), depth + 1);
      }
      const realBase = slash(fs.realpathSync.native(at)).replace(/(.)\/$/, '$1');
      return path.join(realBase, ...rest).replace(/(.)\/$/, '$1');
    } catch {
      const up = path.dirname(at);
      if (up === at) return abs;
      rest.unshift(path.basename(at));
      at = up;
    }
  }
  return abs;
}

const samePath = (a, b) => {
  const key = (p) => (process.platform === 'win32' ? p.replace(/^[a-z]:(?=\/)/i, '').toLowerCase() : p);
  return key(a) === key(b);
};

/** Return both the logical normalized path and its symlink-resolved real path when they differ. */
export function bothPaths(abs) {
  const real = realPathOf(abs);
  return samePath(real, abs) ? [abs] : [abs, real];
}

/** True when `candidate` is equal to `root` or strictly inside `root` (trailing-separator safe). */
export function isWithinDir(candidate, root) {
  const c = foldCase(candidate);
  const r = foldCase(root);
  if (r === '/') return c.startsWith('/');
  return c === r || c.startsWith(r + '/');
}

/** Validate and normalize a user-supplied folder rule before saving. */
export function validateFolderRule(rule, home) {
  const raw = String(rule?.path ?? '').trim().replace(/^["']|["']$/g, '');
  if (!raw) return { ok: false, error: 'Folder path is required.' };
  const access = String(rule?.access ?? 'read').toLowerCase();
  if (!ACCESS_LEVELS.includes(access)) return { ok: false, error: 'Access must be read, write, or deny.' };
  if (raw !== '~' && !raw.startsWith('~/') && !raw.startsWith('~\\') && !isAbs(slash(raw))) {
    return { ok: false, error: 'Give a full path or start with ~/ (for example ~/Projects).' };
  }
  const normalized = normPath(raw, home);
  const homeNorm = normPath('~', home);
  if (access !== 'deny' && (normalized === '/' || /^[a-z]:\/?$/i.test(normalized) || isWithinDir(homeNorm, normalized) && foldCase(homeNorm) === foldCase(normalized))) {
    return { ok: false, error: 'Choose specific subfolders instead of granting access to the entire drive or home directory.' };
  }
  return {
    ok: true,
    rule: {
      id: typeof rule?.id === 'string' && rule.id.trim() ? rule.id.trim().slice(0, 48) : `r-${Math.random().toString(36).slice(2, 9)}`,
      path: normalized,
      access,
      label: typeof rule?.label === 'string' ? rule.label.trim().slice(0, 80) : '',
    },
  };
}

/** Normalize a saved folderAccess config object into a safe, predictable shape. */
export function normalizeFolderPolicy(raw, home, { secondBrain = null, own = null } = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  if (!src || !src.enabled) {
    return {
      enabled: false,
      mode: 'strict',
      confineShell: true,
      confineAgents: true,
      allowSecondBrain: true,
      rules: [],
    };
  }
  const rules = [];
  const seen = new Set();
  for (const item of Array.isArray(src.rules) ? src.rules : []) {
    if (!item || typeof item !== 'object') continue;
    const rawPath = String(item.path ?? '').trim();
    const access = String(item.access ?? '').toLowerCase();
    if (!rawPath || !ACCESS_LEVELS.includes(access)) continue;
    const abs = normPath(rawPath, home);
    const key = `${foldCase(abs)}|${access}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rules.push({
      id: typeof item.id === 'string' && item.id ? item.id : `rule-${rules.length + 1}`,
      path: abs,
      access,
      label: typeof item.label === 'string' ? item.label : '',
      source: item.source || 'user',
    });
  }
  const allowSecondBrain = src.allowSecondBrain !== false;
  if (allowSecondBrain && secondBrain?.root) {
    const sbRoot = normPath(secondBrain.root, home);
    rules.push({ id: 'auto-secondbrain-root', path: sbRoot, access: 'write', label: 'Second brain', source: 'secondbrain' });
    if (secondBrain.raw) {
      rules.push({ id: 'auto-secondbrain-raw', path: normPath(secondBrain.raw, home), access: 'read', label: 'Second brain raw (read-only)', source: 'secondbrain' });
    }
  }
  if (own) {
    rules.push({ id: 'auto-agent-own', path: normPath(own, home), access: 'write', label: 'Agent workspace', source: 'agent' });
  }
  return {
    enabled: true,
    mode: 'strict',
    confineShell: src.confineShell !== false,
    confineAgents: src.confineAgents !== false,
    allowSecondBrain,
    rules,
  };
}

const ACCESS_PRIORITY = { deny: 3, read: 2, write: 1 };

/**
 * Evaluate a single resolved path against the normalized ruleset.
 * Precedence:
 *  1. Longest matching folder prefix wins (so a deeper child rule overrides a parent rule).
 *  2. At identical specificity (same folder path), `deny` overrides `read` which overrides `write`.
 *  3. If no rule matches in strict mode, access is denied (default-deny).
 */
function matchSinglePath(candidate, rules, home) {
  let best = null;
  let bestLen = -1;
  let bestPrio = -1;

  for (const rule of rules) {
    const ruleAbs = normPath(rule.path, home);
    const rulePaths = bothPaths(ruleAbs);
    for (const rp of rulePaths) {
      if (!isWithinDir(candidate, rp)) continue;
      const len = foldCase(rp).length;
      const prio = ACCESS_PRIORITY[rule.access] ?? 0;
      if (len > bestLen || (len === bestLen && prio > bestPrio)) {
        best = { ...rule, matchedPath: rp };
        bestLen = len;
        bestPrio = prio;
      }
    }
  }
  return best;
}

/**
 * Check whether `targetPath` is permitted for `op` ('read' | 'write') under `policy`.
 * Every variant of the path (logical + symlink target) must satisfy the policy.
 * Returns { allowed: boolean, level: 'allow' | 'block', reason: string, path: string, matchedRule: object | null }.
 */
export function evaluateFolderAccess(targetPath, home, op, policy, { secondBrain = null, own = null } = {}) {
  const abs = normPath(targetPath, home);
  const pol = normalizeFolderPolicy(policy, home, { secondBrain, own });
  if (!pol.enabled) {
    return { allowed: true, level: 'allow', reason: '', path: abs, matchedRule: null };
  }

  const variants = bothPaths(abs);
  let lastMatched = null;

  for (const variant of variants) {
    const match = matchSinglePath(variant, pol.rules, home);
    if (!match) {
      const hint = pol.rules.length
        ? 'Add this folder in Settings -> Folder Access to allow it.'
        : 'No approved folders are configured yet. Add approved folders in Settings -> Folder Access.';
      return {
        allowed: false,
        level: 'block',
        reason: `${targetPath} is outside your approved folders. ${hint}`,
        path: abs,
        matchedRule: null,
      };
    }
    lastMatched = match;
    if (match.access === 'deny') {
      return {
        allowed: false,
        level: 'block',
        reason: `${targetPath} is blocked by your Deny rule for ${match.path}.`,
        path: abs,
        matchedRule: match,
      };
    }
    if (op === 'write' && match.access === 'read') {
      return {
        allowed: false,
        level: 'block',
        reason: `${targetPath} is inside read-only folder ${match.path}, so Jarvis cannot modify it.`,
        path: abs,
        matchedRule: match,
      };
    }
  }

  return {
    allowed: true,
    level: 'allow',
    reason: '',
    path: abs,
    matchedRule: lastMatched,
  };
}

/** True when `dir` contains any explicit Deny or Read-Only rule underneath it (for recursive/tree operations). */
export function protectedSubdirsUnder(dir, home, op, policy, { secondBrain = null, own = null } = {}) {
  const pol = normalizeFolderPolicy(policy, home, { secondBrain, own });
  if (!pol.enabled) return [];
  const dirVariants = bothPaths(normPath(dir, home));
  const blocked = [];
  for (const rule of pol.rules) {
    const restricts = rule.access === 'deny' || (op === 'write' && rule.access === 'read');
    if (!restricts) continue;
    const ruleVariants = bothPaths(normPath(rule.path, home));
    const inside = dirVariants.some((dv) => ruleVariants.some((rv) => isWithinDir(rv, dv)));
    if (inside) blocked.push(rule);
  }
  return blocked;
}
