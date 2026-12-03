import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FolderLock,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { POLICY_PRESETS } from '../data/auditData';
import {
  buildSettingsJsonSnippet,
  normPath,
  validateFolderRuleInput,
  type AccessLevel,
  type FolderPolicy,
} from '../lib/policyEngine';

interface FolderPolicyViewProps {
  policy: FolderPolicy;
  onChange: (next: FolderPolicy) => void;
}

const ACCESS_OPTIONS: Array<{ value: AccessLevel; label: string }> = [
  { value: 'read', label: 'Read-Only' },
  { value: 'write', label: 'Read-Write' },
  { value: 'deny', label: 'Deny' },
];

export function FolderPolicyView({ policy, onChange }: FolderPolicyViewProps) {
  const [newPath, setNewPath] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newAccess, setNewAccess] = useState<AccessLevel>('read');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const jsonPreview = buildSettingsJsonSnippet(policy);

  function updateToggle(
    key: 'enabled' | 'confineShell' | 'confineAgents' | 'allowSecondBrain',
    value: boolean
  ) {
    onChange({ ...policy, [key]: value });
  }

  function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    const check = validateFolderRuleInput(newPath, newAccess, policy.homeDir);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const existingWithoutDup = policy.rules.filter(
      (r) => normPath(r.path, policy.homeDir).toLowerCase() !== check.normalizedPath.toLowerCase()
    );
    const nextRule = {
      id: `r-${Date.now().toString(36)}`,
      path: newPath.trim(),
      access: newAccess,
      label: newLabel.trim(),
    };
    onChange({ ...policy, rules: [...existingWithoutDup, nextRule] });
    setNewPath('');
    setNewLabel('');
    setError(null);
  }

  function handleAccessChange(id: string, access: AccessLevel) {
    const target = policy.rules.find((r) => r.id === id);
    if (!target) return;
    const check = validateFolderRuleInput(target.path, access, policy.homeDir);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setError(null);
    onChange({
      ...policy,
      rules: policy.rules.map((r) => (r.id === id ? { ...r, access } : r)),
    });
  }

  function handleRemove(id: string) {
    onChange({
      ...policy,
      rules: policy.rules.filter((r) => r.id !== id),
    });
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(jsonPreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  }

  return (
    <div className="space-y-6">
      {/* Preset Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Starter Policy Presets</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Load a baseline allowlist for macOS, Linux, or Windows and customize individual folders below.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {POLICY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onChange(preset.policy);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left Column: Enforcement Controls + Rule Builder */}
        <div className="space-y-6 xl:col-span-7">
          {/* Global Enforcement Toggles */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Enforcement Boundaries</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Mirrors the live Folder Access settings stored in Jarvis settings.json.
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">Strict folder allowlist (default-deny)</p>
                  <p className="text-xs text-slate-500">
                    Block every read, write, list, search, and open outside approved folders.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.enabled}
                  onChange={(e) => updateToggle('enabled', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">Confine shell commands (run_command)</p>
                  <p className="text-xs text-slate-500">
                    Restrict working directory, cd targets, file arguments, redirects, and block subshells or inline scripts.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.confineShell}
                  onChange={(e) => updateToggle('confineShell', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">Confine background agents &amp; external CLIs</p>
                  <p className="text-xs text-slate-500">
                    Propagate folder policy over IPC to subagents, Claude Code, and Codex, validating inputs and deliver_to paths.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.confineAgents}
                  onChange={(e) => updateToggle('confineAgents', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-slate-900">Auto-include configured Second Brain folder</p>
                  <p className="text-xs text-slate-500">
                    Automatically grants Read-Write to your Second Brain root while keeping _raw Read-Only.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={policy.allowSecondBrain}
                  onChange={(e) => updateToggle('allowSecondBrain', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
              </label>

              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="home-dir-input" className="block text-xs font-medium text-slate-700">
                    Local Home Directory (for ~ expansion)
                  </label>
                  <input
                    id="home-dir-input"
                    type="text"
                    value={policy.homeDir}
                    onChange={(e) => onChange({ ...policy, homeDir: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sb-path-input" className="block text-xs font-medium text-slate-700">
                    Second Brain Path (optional)
                  </label>
                  <input
                    id="sb-path-input"
                    type="text"
                    value={policy.secondBrainPath}
                    onChange={(e) => onChange({ ...policy, secondBrainPath: e.target.value })}
                    placeholder="~/SecondBrain"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Add Folder Form */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Add Folder Rule</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Most-specific folder path wins. Broad roots like / or ~ are rejected for Read and Write rules.
              </p>
            </div>

            <form onSubmit={handleAddRule} className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="new-folder-path" className="block text-xs font-medium text-slate-700">
                    Folder Path
                  </label>
                  <input
                    id="new-folder-path"
                    type="text"
                    value={newPath}
                    onChange={(e) => {
                      setNewPath(e.target.value);
                      setError(null);
                    }}
                    placeholder="~/Projects/client-app or C:\Users\you\Work"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-folder-label" className="block text-xs font-medium text-slate-700">
                    Label (optional)
                  </label>
                  <input
                    id="new-folder-label"
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Client repo"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
                  {ACCESS_OPTIONS.map((opt) => {
                    const active = newAccess === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setNewAccess(opt.value);
                          setError(null);
                        }}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? opt.value === 'deny'
                              ? 'bg-red-700 text-white'
                              : opt.value === 'write'
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Folder
                </button>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </form>
          </section>

          {/* Configured Rules Table */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Configured Folders{' '}
                  <span className="ml-1 font-mono text-xs font-normal text-slate-400 tabular-nums">
                    ({policy.rules.length})
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Evaluated by longest path prefix first; Deny beats Read-Only beats Read-Write on ties.
                </p>
              </div>
            </div>

            {policy.rules.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
                <FolderLock className="h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-900">No folders approved yet</p>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  With strict allowlist active, Jarvis blocks all reads and writes to personal files until you add at least one folder rule above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {policy.rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium text-slate-900 break-all">
                        {normPath(rule.path, policy.homeDir)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {rule.label || 'Custom folder rule'} ·{' '}
                        <span
                          className={
                            rule.access === 'deny'
                              ? 'font-medium text-red-700'
                              : rule.access === 'write'
                                ? 'font-medium text-blue-700'
                                : 'font-medium text-slate-700'
                          }
                        >
                          {rule.access === 'deny'
                            ? 'Explicit Deny'
                            : rule.access === 'write'
                              ? 'Read-Write'
                              : 'Read-Only'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
                        {ACCESS_OPTIONS.map((opt) => {
                          const active = rule.access === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => handleAccessChange(rule.id, opt.value)}
                              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                                active
                                  ? opt.value === 'deny'
                                    ? 'bg-red-700 text-white'
                                    : opt.value === 'write'
                                      ? 'bg-blue-700 text-white'
                                      : 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemove(rule.id)}
                        aria-label={`Remove rule for ${rule.path}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Precedence Reference & Live settings.json */}
        <div className="space-y-6 xl:col-span-5">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Live settings.json Block</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Paste inside Jarvis settings.json or configure directly in the native Folder Access tab.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="max-h-[420px] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {jsonPreview}
            </pre>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">How Rule Precedence Works</h3>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 list-decimal pl-4">
              <li>
                <span className="font-medium text-slate-900">Immutable secret &amp; system guards run first:</span>{' '}
                Files such as <code className="text-slate-800">.env</code>, <code className="text-slate-800">~/.ssh</code>,{' '}
                <code className="text-slate-800">~/.kube</code>, Keychains, and Jarvis internal config files are permanently blocked even inside a Read-Write folder.
              </li>
              <li>
                <span className="font-medium text-slate-900">Both logical and symlink-resolved targets are checked:</span>{' '}
                A symlink inside an approved folder pointing outside is immediately blocked.
              </li>
              <li>
                <span className="font-medium text-slate-900">Longest matching folder wins:</span>{' '}
                You can grant Read-Write to <code className="text-slate-800">~/Projects/sandbox</code>, restrict{' '}
                <code className="text-slate-800">~/Projects/sandbox/archive</code> to Read-Only, and Deny{' '}
                <code className="text-slate-800">~/Projects/sandbox/private-keys</code>.
              </li>
              <li>
                <span className="font-medium text-slate-900">Default-deny outside approved scope:</span>{' '}
                Any path not matched by an active rule is blocked with zero file disclosure.
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
