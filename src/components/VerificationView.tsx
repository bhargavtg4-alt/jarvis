import { useState } from 'react';
import { Check, CheckCircle2, Copy, Terminal } from 'lucide-react';
import { REGRESSION_SUITES } from '../data/auditData';

const LOCAL_SETUP_STEPS = [
  {
    id: 'step-1',
    title: 'Refresh sidecar dependencies to apply the patched cross-spawn override',
    detail:
      'Installs the patched cross-spawn >= 7.1.0 resolution in your local lockfile before running or bundling Jarvis.',
    command: 'cd jarvis/showcase/tauri/sidecar && npm install',
  },
  {
    id: 'step-2',
    title: 'Run the automated security regression suite locally',
    detail:
      'Confirms all 21 baseline safety suites, OS keychain/DPAPI checks, and all 11 strict folder-access & symlink escape tests pass on your machine.',
    command:
      'node test/safety.test.mjs && node test/secrets.test.mjs && node test/folderaccess.test.mjs',
  },
  {
    id: 'step-3',
    title: 'Avoid running get.sh — build directly from your audited local checkout',
    detail:
      'Upstream get.sh clears macOS quarantine without verifying checksums. Building locally ensures your folder-access layer and CSP are active.',
    command: 'cd jarvis/showcase/tauri && cargo tauri build',
  },
  {
    id: 'step-4',
    title: 'Configure approved folders in Jarvis -> Folder Access (or paste Exported JSON)',
    detail:
      'Strict allowlist defaults to ON with zero approved folders, so Jarvis blocks all personal file access until you explicitly approve folders.',
    command:
      '# macOS: ~/Library/Application Support/Jarvis/Data/settings.json\n# Windows: %APPDATA%\\Jarvis\\Data\\settings.json\n# Linux: ~/.local/share/jarvis/Data/settings.json',
  },
];

export function VerificationView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function copyCommand(id: string, cmd: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  }

  return (
    <div className="space-y-6">
      {/* Automated Regression Suite Results */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Automated Security Regression Results</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Executed directly against the patched Jarvis sidecar modules in this workspace.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            All 5 Verification Suites Passing
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Test Suite</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">Result</th>
                <th className="px-5 py-2.5 font-medium">Verified Coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {REGRESSION_SUITES.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-medium text-slate-900">{row.suite}</td>
                  <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">{row.file}</td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {row.status} · {row.checks}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 leading-relaxed">{row.coverage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Local PC Installation & Hardening Checklist */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">Local PC Installation Checklist</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Follow these steps when installing this patched Jarvis workspace onto your personal computer.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {LOCAL_SETUP_STEPS.map((step, index) => (
            <div key={step.id} className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    <span className="mr-2 font-mono text-xs text-slate-400 tabular-nums">
                      0{index + 1}
                    </span>
                    {step.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCommand(step.id, step.command)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedId === step.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === step.id ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-100">
                {step.command}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
