export type AccessLevel = 'read' | 'write' | 'deny';

export interface FolderRule {
  id: string;
  path: string;
  access: AccessLevel;
  label: string;
}

export interface FolderPolicy {
  enabled: boolean;
  mode: 'strict';
  confineShell: boolean;
  confineAgents: boolean;
  allowSecondBrain: boolean;
  secondBrainPath: string;
  homeDir: string;
  rules: FolderRule[];
}

export type DecisionLevel = 'allow' | 'ask' | 'block';

export type SimulatorTool =
  | 'read_file'
  | 'write_file'
  | 'list_files'
  | 'search_files'
  | 'open'
  | 'run_command'
  | 'background_agent';

export interface SimulatedSymlink {
  id: string;
  linkPath: string;
  targetPath: string;
  description: string;
}

export interface SimulationResult {
  decision: DecisionLevel;
  layer: string;
  reason: string;
  normalizedPath: string;
  resolvedSymlinkTarget?: string;
  matchedRule?: { path: string; access: AccessLevel; label: string } | null;
  details: string[];
}

const ACCESS_PRIORITY: Record<AccessLevel, number> = {
  deny: 3,
  read: 2,
  write: 1,
};

const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /(^|\/)\.ssh(\/|$)/i, label: 'SSH private keys and config' },
  { re: /(^|\/)\.aws(\/|$)/i, label: 'AWS credentials' },
  { re: /(^|\/)\.kube(\/|$)/i, label: 'Kubernetes cluster credentials' },
  { re: /(^|\/)\.gnupg(\/|$)/i, label: 'GPG keyrings' },
  { re: /(^|\/)\.gg(\/|$)/i, label: 'OAuth / provider auth store' },
  { re: /(^|\/)\.env($|\.(?!example\b|sample\b|template\b)[^/]*$)/i, label: 'Environment secret file (.env)' },
  { re: /(^|\/)Library\/Keychains(\/|$)/i, label: 'macOS Keychain database' },
  { re: /(^|\/)Jarvis\/Data\/(secrets|test-secrets|settings|mcp)\.json$/i, label: 'Jarvis internal security config/secrets' },
  { re: /(^|\/)\.config\/gh\/hosts\.yml$/i, label: 'GitHub CLI token store' },
  { re: /(^|\/)\.npmrc$/i, label: 'npm registry token file' },
  { re: /\.(pem|key|p12|pfx|kdbx)$/i, label: 'Private key or password vault' },
];

const SYSTEM_WRITE_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /^\/(etc|usr|bin|sbin|System|Library)(\/|$)/i, label: 'Protected system directory' },
  { re: /(^|\/)\.(zshrc|bashrc|bash_profile|profile|gitconfig)$/i, label: 'Shell startup or Git config' },
  { re: /(^|\/)Library\/LaunchAgents(\/|$)/i, label: 'Persistence startup agent' },
];

const RUNNABLE_EXT = /\.(app|pkg|dmg|command|sh|bash|zsh|exe|bat|cmd|ps1|msi|vbs)$/i;

function slash(p: string): string {
  return String(p ?? '').replace(/\\/g, '/').trim();
}

function isAbs(p: string): boolean {
  return p.startsWith('/') || /^[a-z]:\//i.test(p);
}

/** Browser-safe POSIX path normalization supporting ~ expansion and .. traversal resolution. */
export function normPath(input: string, homeDir: string): string {
  const s = slash(input);
  const h = slash(homeDir || '/Users/you').replace(/(.)\/$/, '$1');
  if (!s) return h;

  let raw = s;
  if (s === '~') raw = h;
  else if (s.startsWith('~/')) raw = `${h}/${s.slice(2)}`;
  else if (!isAbs(s)) raw = `${h}/${s}`;

  const driveMatch = raw.match(/^([a-z]:)\/(.*)$/i);
  const prefix = driveMatch ? `${driveMatch[1]}/` : raw.startsWith('/') ? '/' : '';
  const body = driveMatch ? driveMatch[2] : raw.replace(/^\/+/, '');

  const stack: string[] = [];
  for (const part of body.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length > 0) stack.pop();
    } else {
      stack.push(part);
    }
  }

  const joined = `${prefix}${stack.join('/')}`;
  return joined.length > 1 && joined.endsWith('/') && !/^[a-z]:\/$/i.test(joined)
    ? joined.slice(0, -1)
    : joined || '/';
}

export function isWithinDir(candidate: string, root: string): boolean {
  const c = candidate.toLowerCase();
  const r = root.toLowerCase();
  if (r === '/') return c.startsWith('/');
  return c === r || c.startsWith(`${r}/`);
}

export function validateFolderRuleInput(
  rawPath: string,
  access: AccessLevel,
  homeDir: string
): { ok: true; normalizedPath: string } | { ok: false; error: string } {
  const trimmed = rawPath.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return { ok: false, error: 'Enter a folder path such as ~/Projects or /Users/you/Work.' };
  const s = slash(trimmed);
  if (s !== '~' && !s.startsWith('~/') && !isAbs(s)) {
    return { ok: false, error: 'Use an absolute path or start with ~/ (for example ~/Projects/sandbox).' };
  }
  const normalized = normPath(s, homeDir);
  const homeNorm = normPath('~', homeDir);

  if (access !== 'deny') {
    if (normalized === '/' || /^[a-z]:\/?$/i.test(normalized)) {
      return { ok: false, error: 'Granting Read or Write access to the entire drive root is blocked.' };
    }
    if (normalized.toLowerCase() === homeNorm.toLowerCase()) {
      return { ok: false, error: 'Granting Read or Write access to your entire home folder is blocked. Choose specific subfolders instead.' };
    }
    const secretHit = SECRET_PATTERNS.find((p) => p.re.test(normalized));
    if (secretHit) {
      return { ok: false, error: `Cannot grant access to protected credential path (${secretHit.label}).` };
    }
  }
  return { ok: true, normalizedPath: normalized };
}

function effectiveRules(policy: FolderPolicy): FolderRule[] {
  const list: FolderRule[] = policy.rules.map((r) => ({
    ...r,
    path: normPath(r.path, policy.homeDir),
  }));
  if (policy.allowSecondBrain && policy.secondBrainPath.trim()) {
    const sbRoot = normPath(policy.secondBrainPath, policy.homeDir);
    list.push({
      id: 'auto-secondbrain',
      path: sbRoot,
      access: 'write',
      label: 'Second Brain (auto-included)',
    });
  }
  return list;
}

function matchSinglePath(candidate: string, rules: FolderRule[]): FolderRule | null {
  let best: FolderRule | null = null;
  let bestLen = -1;
  let bestPrio = -1;

  for (const rule of rules) {
    if (!isWithinDir(candidate, rule.path)) continue;
    const len = rule.path.toLowerCase().length;
    const prio = ACCESS_PRIORITY[rule.access];
    if (len > bestLen || (len === bestLen && prio > bestPrio)) {
      best = rule;
      bestLen = len;
      bestPrio = prio;
    }
  }
  return best;
}

function resolveSimulatedSymlinks(
  absPath: string,
  homeDir: string,
  symlinks: SimulatedSymlink[]
): { variants: string[]; resolvedTarget?: string } {
  for (const sym of symlinks) {
    const linkNorm = normPath(sym.linkPath, homeDir);
    const targetNorm = normPath(sym.targetPath, homeDir);
    if (absPath.toLowerCase() === linkNorm.toLowerCase()) {
      return { variants: [absPath, targetNorm], resolvedTarget: targetNorm };
    }
    if (isWithinDir(absPath, linkNorm)) {
      const suffix = absPath.slice(linkNorm.length);
      const resolved = normPath(`${targetNorm}${suffix}`, homeDir);
      return { variants: [absPath, resolved], resolvedTarget: resolved };
    }
  }
  return { variants: [absPath] };
}

function checkImmutableBlock(absPath: string, op: 'read' | 'write'): string | null {
  for (const s of SECRET_PATTERNS) {
    if (s.re.test(absPath)) {
      return `Protected secret location (${s.label}) is always blocked, even inside approved folders.`;
    }
  }
  if (op === 'write') {
    for (const sys of SYSTEM_WRITE_PATTERNS) {
      if (sys.re.test(absPath)) {
        return `Protected system or startup file (${sys.label}) cannot be modified by Jarvis.`;
      }
    }
  }
  return null;
}

function evaluatePathOp(
  rawPath: string,
  op: 'read' | 'write',
  policy: FolderPolicy,
  symlinks: SimulatedSymlink[]
): SimulationResult {
  const abs = normPath(rawPath, policy.homeDir);
  const { variants, resolvedTarget } = resolveSimulatedSymlinks(abs, policy.homeDir, symlinks);
  const details: string[] = [`Canonical path: ${abs}`];
  if (resolvedTarget) {
    details.push(`Symlink resolved to real target: ${resolvedTarget}`);
  }

  // 1. Immutable secrets/system rules ALWAYS run first on both logical and symlink-resolved targets.
  for (const v of variants) {
    const imm = checkImmutableBlock(v, op);
    if (imm) {
      return {
        decision: 'block',
        layer: 'Immutable Secret & System Guard',
        reason: imm,
        normalizedPath: abs,
        resolvedSymlinkTarget: resolvedTarget,
        matchedRule: null,
        details: [...details, 'Blocked before allowlist evaluation by immutable secret/system protection.'],
      };
    }
  }

  if (!policy.enabled) {
    return {
      decision: op === 'write' ? 'ask' : 'allow',
      layer: 'Legacy Baseline (Strict Allowlist Disabled)',
      reason: 'Strict folder allowlist is currently turned off.',
      normalizedPath: abs,
      resolvedSymlinkTarget: resolvedTarget,
      matchedRule: null,
      details: [...details, 'Strict folder allowlist is disabled; only baseline secret/system blocklists apply.'],
    };
  }

  const rules = effectiveRules(policy);
  let lastMatch: FolderRule | null = null;

  for (const v of variants) {
    const match = matchSinglePath(v, rules);
    if (!match) {
      const viaLink = resolvedTarget && v === resolvedTarget;
      return {
        decision: 'block',
        layer: viaLink ? 'Symlink Target Confinement' : 'Strict Default-Deny Allowlist',
        reason: viaLink
          ? `Symlink resolves outside approved folders to ${resolvedTarget}.`
          : `${abs} is outside all approved folders.`,
        normalizedPath: abs,
        resolvedSymlinkTarget: resolvedTarget,
        matchedRule: null,
        details: [
          ...details,
          viaLink
            ? 'Logical path appeared inside an approved folder, but real target escapes the boundary.'
            : 'No matching allow rule found; strict mode blocks all unapproved paths.',
        ],
      };
    }
    lastMatch = match;
    if (match.access === 'deny') {
      return {
        decision: 'block',
        layer: 'Explicit Deny Override',
        reason: `Blocked by Deny rule on ${match.path}${match.label ? ` (${match.label})` : ''}.`,
        normalizedPath: abs,
        resolvedSymlinkTarget: resolvedTarget,
        matchedRule: match,
        details: [...details, `Matched most-specific rule: ${match.path} [Deny]`],
      };
    }
    if (op === 'write' && match.access === 'read') {
      return {
        decision: 'block',
        layer: 'Read-Only Folder Enforcement',
        reason: `${match.path} is configured as Read-Only; creating, modifying, or deleting files is blocked.`,
        normalizedPath: abs,
        resolvedSymlinkTarget: resolvedTarget,
        matchedRule: match,
        details: [...details, `Matched most-specific rule: ${match.path} [Read-Only]`],
      };
    }
  }

  return {
    decision: 'allow',
    layer: 'Folder Allowlist',
    reason: `Permitted under ${lastMatch?.path} (${lastMatch?.access === 'write' ? 'Read-Write' : 'Read-Only'}).`,
    normalizedPath: abs,
    resolvedSymlinkTarget: resolvedTarget,
    matchedRule: lastMatch,
    details: [...details, `Matched most-specific rule: ${lastMatch?.path} [${lastMatch?.access === 'write' ? 'Read-Write' : 'Read-Only'}]`],
  };
}

function protectedSubdirsUnder(dir: string, op: 'read' | 'write', policy: FolderPolicy): FolderRule[] {
  if (!policy.enabled) return [];
  const rules = effectiveRules(policy);
  return rules.filter((r) => {
    const restricts = r.access === 'deny' || (op === 'write' && r.access === 'read');
    return restricts && isWithinDir(r.path, dir) && r.path.toLowerCase() !== dir.toLowerCase();
  });
}

function tokenizeCommand(cmd: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

const WRITE_CMDS = new Set(['rm', 'rmdir', 'mv', 'cp', 'touch', 'mkdir', 'chmod', 'chown', 'tee', 'truncate']);
const READ_CMDS = new Set(['ls', 'cat', 'head', 'tail', 'less', 'more', 'grep', 'rg', 'find', 'du', 'wc', 'stat', 'file', 'diff', 'git']);
const INLINE_EXEC = new Set(['python', 'python3', 'node', 'ruby', 'perl', 'php', 'bash', 'sh', 'zsh', 'pwsh', 'powershell']);
const RECURSIVE_CMDS = new Set(['find', 'rg', 'du', 'tree']);

export function simulateShellCommand(
  command: string,
  cwdInput: string,
  policy: FolderPolicy,
  symlinks: SimulatedSymlink[]
): SimulationResult {
  const trimmed = command.trim();
  const startCwd = normPath(cwdInput || policy.homeDir, policy.homeDir);

  if (!trimmed) {
    return {
      decision: 'block',
      layer: 'Command Parser',
      reason: 'Command cannot be empty.',
      normalizedPath: startCwd,
      matchedRule: null,
      details: [],
    };
  }

  // Always block high-risk primitives regardless of folder policy
  if (/(^|\s|&&|\|\||;)sudo\b/i.test(trimmed)) {
    return {
      decision: 'block',
      layer: 'Immutable Shell Guard',
      reason: 'Elevated privilege commands (sudo) are permanently blocked.',
      normalizedPath: startCwd,
      matchedRule: null,
      details: [`Command: ${trimmed}`],
    };
  }

  if (policy.enabled && policy.confineShell) {
    // 1. Validate starting cwd
    const cwdCheck = evaluatePathOp(startCwd, 'read', policy, symlinks);
    if (cwdCheck.decision === 'block') {
      return {
        ...cwdCheck,
        layer: 'Shell Working Directory Confinement',
        reason: `Starting working directory (${startCwd}) is not approved: ${cwdCheck.reason}`,
      };
    }

    // 2. Block subshells / command substitution
    if (/\$\(|`/.test(trimmed)) {
      return {
        decision: 'block',
        layer: 'Shell Confinement (Subshell Guard)',
        reason: 'Command substitution ($(...) or backticks) is blocked while shell confinement is active because targets cannot be verified safely.',
        normalizedPath: startCwd,
        matchedRule: cwdCheck.matchedRule,
        details: [`Working dir: ${startCwd}`, 'Blocked subshell substitution syntax.'],
      };
    }

    // Split on &&, ||, ;, |
    const segments = trimmed.split(/\s*(?:&&|\|\||;|\|)\s*/).filter(Boolean);
    let currentDir = startCwd;
    let needsApproval = false;
    const notes: string[] = [`Initial cwd: ${startCwd}`];

    for (const seg of segments) {
      // Check output redirects (> or >>)
      const redirectMatch = seg.match(/(?:>>?)\s*([^\s;&|]+)/);
      if (redirectMatch) {
        const rawDest = redirectMatch[1].replace(/^["']|["']$/g, '');
        if (rawDest !== '/dev/null') {
          const destAbs = isAbs(slash(rawDest)) || rawDest.startsWith('~') ? rawDest : `${currentDir}/${rawDest}`;
          const destCheck = evaluatePathOp(destAbs, 'write', policy, symlinks);
          if (destCheck.decision === 'block') {
            return {
              ...destCheck,
              layer: 'Shell Redirect Confinement',
              reason: `Redirect target ${destCheck.normalizedPath} blocked: ${destCheck.reason}`,
              details: [...notes, ...destCheck.details],
            };
          }
          needsApproval = true;
          notes.push(`Redirect write target verified: ${destCheck.normalizedPath}`);
        }
      }

      const cleanSeg = seg.replace(/(?:2?>|>>?)\s*[^\s;&|]+/g, '').trim();
      const tokens = tokenizeCommand(cleanSeg);
      if (!tokens.length) continue;
      const bin = tokens[0].toLowerCase();
      const args = tokens.slice(1);

      if (bin === 'eval' || bin === 'source' || bin === '.') {
        return {
          decision: 'block',
          layer: 'Shell Confinement (Dynamic Execution Guard)',
          reason: `Dynamic shell evaluation (${bin}) is blocked while shell confinement is active.`,
          normalizedPath: currentDir,
          matchedRule: null,
          details: [...notes, `Blocked dynamic command: ${seg}`],
        };
      }

      if (INLINE_EXEC.has(bin) && args.some((a) => a === '-c' || a === '-e' || a === '-Command')) {
        return {
          decision: 'block',
          layer: 'Shell Confinement (Inline Script Guard)',
          reason: `Inline interpreter execution (${bin} -c / -e) is blocked while shell confinement is active because it can read arbitrary files outside approved folders.`,
          normalizedPath: currentDir,
          matchedRule: null,
          details: [...notes, `Blocked inline interpreter call: ${seg}`],
        };
      }

      if (bin === 'cd') {
        const target = args[0] || '~';
        const nextDir = isAbs(slash(target)) || target.startsWith('~') ? normPath(target, policy.homeDir) : normPath(`${currentDir}/${target}`, policy.homeDir);
        const cdCheck = evaluatePathOp(nextDir, 'read', policy, symlinks);
        if (cdCheck.decision === 'block') {
          return {
            ...cdCheck,
            layer: 'Shell Directory Change (cd) Confinement',
            reason: `Cannot change directory to ${nextDir}: ${cdCheck.reason}`,
            details: [...notes, ...cdCheck.details],
          };
        }
        currentDir = cdCheck.resolvedSymlinkTarget || nextDir;
        notes.push(`cd target verified: ${currentDir}`);
        continue;
      }

      const isWriteCmd = WRITE_CMDS.has(bin);
      if (isWriteCmd) needsApproval = true;

      // Extract path-like arguments
      const pathArgs = args.filter((a) => !a.startsWith('-'));
      const checkTargets: Array<{ raw: string; op: 'read' | 'write' }> = [];

      if (bin === 'cp' || bin === 'mv') {
        pathArgs.forEach((arg, idx) => {
          const isDest = idx === pathArgs.length - 1;
          checkTargets.push({ raw: arg, op: isDest || bin === 'mv' ? 'write' : 'read' });
        });
      } else if (isWriteCmd) {
        pathArgs.forEach((arg) => checkTargets.push({ raw: arg, op: 'write' }));
      } else if (READ_CMDS.has(bin)) {
        // For grep/rg skip the search pattern (first positional arg when >= 2 args)
        const skipFirst = (bin === 'grep' || bin === 'rg') && pathArgs.length >= 2;
        const candidates = skipFirst ? pathArgs.slice(1) : pathArgs;
        candidates.forEach((arg) => {
          if (arg.includes('/') || arg.startsWith('~') || arg.startsWith('.') || /\.[a-z0-9]{1,8}$/i.test(arg)) {
            checkTargets.push({ raw: arg, op: 'read' });
          }
        });
      }

      if (checkTargets.length === 0 && (isWriteCmd || RECURSIVE_CMDS.has(bin))) {
        checkTargets.push({ raw: currentDir, op: isWriteCmd ? 'write' : 'read' });
      }

      for (const item of checkTargets) {
        if (/\$[A-Za-z_{]/.test(item.raw)) {
          return {
            decision: 'block',
            layer: 'Shell Confinement (Dynamic Variable Guard)',
            reason: `Unresolved shell variable path (${item.raw}) is blocked under strict shell confinement.`,
            normalizedPath: currentDir,
            matchedRule: null,
            details: [...notes, `Blocked dynamic path argument: ${item.raw}`],
          };
        }
        const resolvedArg = isAbs(slash(item.raw)) || item.raw.startsWith('~')
          ? normPath(item.raw, policy.homeDir)
          : normPath(`${currentDir}/${item.raw}`, policy.homeDir);

        const res = evaluatePathOp(resolvedArg, item.op, policy, symlinks);
        if (res.decision === 'block') {
          return {
            ...res,
            layer: 'Shell Argument Confinement',
            reason: `${bin} ${item.op} target blocked: ${res.reason}`,
            details: [...notes, ...res.details],
          };
        }

        // Check recursive traversal over Deny or Read-Only subdirs
        const isRec = RECURSIVE_CMDS.has(bin) || args.some((a) => /^-[a-z]*[rR]/.test(a));
        if (isRec) {
          const protectedChildren = protectedSubdirsUnder(res.normalizedPath, item.op, policy);
          if (protectedChildren.length > 0) {
            return {
              decision: 'block',
              layer: 'Recursive Subfolder Confinement',
              reason: `Recursive ${bin} over ${res.normalizedPath} would traverse protected child folder ${protectedChildren[0].path} (${protectedChildren[0].access === 'deny' ? 'Deny' : 'Read-Only'}).`,
              normalizedPath: res.normalizedPath,
              matchedRule: protectedChildren[0],
              details: [...notes, `Protected child rule: ${protectedChildren[0].path} [${protectedChildren[0].access}]`],
            };
          }
        }
        notes.push(`Verified ${bin} (${item.op}): ${res.normalizedPath}`);
      }
    }

    return {
      decision: needsApproval ? 'ask' : 'allow',
      layer: 'Confined Shell Execution',
      reason: needsApproval
        ? 'All command paths stay inside approved folders; modifying action requires user confirmation.'
        : 'Read-only command is confined within approved folders.',
      normalizedPath: currentDir,
      matchedRule: cwdCheck.matchedRule,
      details: notes,
    };
  }

  return {
    decision: 'ask',
    layer: 'Legacy Shell Classifier (Confinement Off)',
    reason: 'Shell confinement is disabled; command falls back to legacy confirmation rules.',
    normalizedPath: startCwd,
    matchedRule: null,
    details: ['Enable Confine Shell Commands to enforce folder boundaries on run_command.'],
  };
}

export function simulateToolAccess(params: {
  tool: SimulatorTool;
  targetPath: string;
  command: string;
  cwd: string;
  deliverTo: string;
  policy: FolderPolicy;
  symlinks: SimulatedSymlink[];
}): SimulationResult {
  const { tool, targetPath, command, cwd, deliverTo, policy, symlinks } = params;

  if (tool === 'run_command') {
    return simulateShellCommand(command, cwd, policy, symlinks);
  }

  if (tool === 'background_agent') {
    const inputCheck = targetPath.trim()
      ? evaluatePathOp(targetPath, 'read', policy, symlinks)
      : null;
    if (policy.enabled && policy.confineAgents && inputCheck && inputCheck.decision === 'block') {
      return {
        ...inputCheck,
        layer: 'Background Agent Input Confinement',
        reason: `Agent input file blocked: ${inputCheck.reason}`,
      };
    }
    const deliverCheck = deliverTo.trim()
      ? evaluatePathOp(deliverTo, 'write', policy, symlinks)
      : null;
    if (policy.enabled && policy.confineAgents && deliverCheck && deliverCheck.decision === 'block') {
      return {
        ...deliverCheck,
        layer: 'Background Agent Output Confinement',
        reason: `Agent deliver_to target blocked: ${deliverCheck.reason}`,
      };
    }
    if (!policy.confineAgents) {
      return {
        decision: 'ask',
        layer: 'Unconfined Background Agent Warning',
        reason: 'Agent confinement is disabled; background subagents are not restricted to approved folders.',
        normalizedPath: deliverTo || targetPath || policy.homeDir,
        matchedRule: null,
        details: ['Enable Confine Background Agents to enforce allowlist on subagents, Claude Code, and Codex.'],
      };
    }
    return {
      decision: 'allow',
      layer: 'Confined Background Agent',
      reason: 'Agent inputs and delivery destination are both within approved folder permissions.',
      normalizedPath: deliverCheck?.normalizedPath || inputCheck?.normalizedPath || policy.homeDir,
      matchedRule: deliverCheck?.matchedRule || inputCheck?.matchedRule || null,
      details: [
        ...(inputCheck ? [`Input verified (read): ${inputCheck.normalizedPath}`] : []),
        ...(deliverCheck ? [`Delivery target verified (write): ${deliverCheck.normalizedPath}`] : []),
        'Policy is also forwarded over IPC to forked subagent tools.',
      ],
    };
  }

  if (tool === 'open') {
    if (/^https?:\/\//i.test(targetPath.trim())) {
      return {
        decision: 'allow',
        layer: 'URL Safety Guard',
        reason: 'Public web URLs are validated by the URL safety checker rather than folder rules.',
        normalizedPath: targetPath.trim(),
        matchedRule: null,
        details: ['Localhost, private network, file://, and javascript: links remain blocked.'],
      };
    }
    if (RUNNABLE_EXT.test(targetPath.trim())) {
      return {
        decision: 'block',
        layer: 'Immutable Executable Guard',
        reason: 'Executable files, scripts, and installers cannot be launched via open.',
        normalizedPath: normPath(targetPath, policy.homeDir),
        matchedRule: null,
        details: ['Blocked executable extension before allowlist check.'],
      };
    }
    return evaluatePathOp(targetPath, 'read', policy, symlinks);
  }

  if (tool === 'write_file') {
    const res = evaluatePathOp(targetPath, 'write', policy, symlinks);
    if (res.decision === 'allow') {
      return {
        ...res,
        details: [...res.details, 'New files create without prompt; overwriting existing files still asks for confirmation.'],
      };
    }
    return res;
  }

  if (tool === 'list_files' || tool === 'search_files') {
    const res = evaluatePathOp(targetPath, 'read', policy, symlinks);
    if (res.decision === 'allow') {
      const deniedKids = protectedSubdirsUnder(res.normalizedPath, 'read', policy);
      if (deniedKids.length > 0) {
        return {
          ...res,
          details: [
            ...res.details,
            tool === 'list_files'
              ? `Explicitly denied child folder(s) automatically hidden from listing: ${deniedKids.map((d) => d.path).join(', ')}`
              : `Search automatically excludes denied child folder(s) via --glob / --exclude-dir: ${deniedKids.map((d) => d.path).join(', ')}`,
          ],
        };
      }
    }
    return res;
  }

  return evaluatePathOp(targetPath, 'read', policy, symlinks);
}

export function buildSettingsJsonSnippet(policy: FolderPolicy): string {
  const payload = {
    folderAccess: {
      enabled: policy.enabled,
      mode: 'strict',
      confineShell: policy.confineShell,
      confineAgents: policy.confineAgents,
      allowSecondBrain: policy.allowSecondBrain,
      rules: policy.rules.map((r) => ({
        id: r.id,
        path: normPath(r.path, policy.homeDir),
        access: r.access,
        ...(r.label.trim() ? { label: r.label.trim() } : {}),
      })),
    },
  };
  return JSON.stringify(payload, null, 2);
}
