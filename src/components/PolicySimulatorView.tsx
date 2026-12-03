import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Play,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import {
  DEFAULT_SIMULATED_SYMLINKS,
  SIMULATOR_SCENARIOS,
  type SimulatorScenario,
} from '../data/auditData';
import {
  simulateToolAccess,
  type FolderPolicy,
  type SimulatedSymlink,
  type SimulatorTool,
} from '../lib/policyEngine';

interface PolicySimulatorViewProps {
  policy: FolderPolicy;
}

const TOOL_OPTIONS: Array<{ id: SimulatorTool; label: string }> = [
  { id: 'read_file', label: 'read_file' },
  { id: 'write_file', label: 'write_file' },
  { id: 'list_files', label: 'list_files' },
  { id: 'search_files', label: 'search_files' },
  { id: 'open', label: 'open' },
  { id: 'run_command', label: 'run_command' },
  { id: 'background_agent', label: 'background_agent' },
];

export function PolicySimulatorView({ policy }: PolicySimulatorViewProps) {
  const [tool, setTool] = useState<SimulatorTool>('read_file');
  const [targetPath, setTargetPath] = useState('~/Documents/Taxes/2025-return.pdf');
  const [command, setCommand] = useState('cd ~/Documents && ls -la');
  const [cwd, setCwd] = useState('~/Projects/sandbox');
  const [deliverTo, setDeliverTo] = useState('~/Desktop/report.md');
  const [symlinks] = useState<SimulatedSymlink[]>(DEFAULT_SIMULATED_SYMLINKS);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>('sc-1');

  const result = useMemo(
    () =>
      simulateToolAccess({
        tool,
        targetPath,
        command,
        cwd,
        deliverTo,
        policy,
        symlinks,
      }),
    [tool, targetPath, command, cwd, deliverTo, policy, symlinks]
  );

  function loadScenario(sc: SimulatorScenario) {
    setActiveScenarioId(sc.id);
    setTool(sc.tool);
    if (sc.targetPath) setTargetPath(sc.targetPath);
    if (sc.command) setCommand(sc.command);
    if (sc.cwd) setCwd(sc.cwd);
    if (sc.deliverTo) setDeliverTo(sc.deliverTo);
  }

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Left: Interactive Tester & Verdict */}
      <div className="space-y-6 xl:col-span-7">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-blue-700" />
              <h2 className="text-base font-semibold text-slate-900">Live Confinement Simulator</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Test any path, symlink, shell command, or background agent against your active Folder Policy in real time.
            </p>
          </div>

          <div className="space-y-4 p-5">
            {/* Tool Selector */}
            <div>
              <p className="mb-2 text-xs font-medium text-slate-700">Jarvis Tool</p>
              <div className="flex flex-wrap gap-1.5">
                {TOOL_OPTIONS.map((t) => {
                  const active = tool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTool(t.id);
                        setActiveScenarioId(null);
                      }}
                      className={`rounded-md border px-2.5 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Inputs per Tool */}
            {tool === 'run_command' ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="sim-cwd" className="block text-xs font-medium text-slate-700">
                    Working Directory (cwd)
                  </label>
                  <input
                    id="sim-cwd"
                    type="text"
                    value={cwd}
                    onChange={(e) => {
                      setCwd(e.target.value);
                      setActiveScenarioId(null);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sim-command" className="block text-xs font-medium text-slate-700">
                    Shell Command
                  </label>
                  <input
                    id="sim-command"
                    type="text"
                    value={command}
                    onChange={(e) => {
                      setCommand(e.target.value);
                      setActiveScenarioId(null);
                    }}
                    placeholder="e.g. cd ~/Documents && ls -la"
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            ) : tool === 'background_agent' ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="sim-agent-input" className="block text-xs font-medium text-slate-700">
                    Agent Input File / Folder (Read Check)
                  </label>
                  <input
                    id="sim-agent-input"
                    type="text"
                    value={targetPath}
                    onChange={(e) => {
                      setTargetPath(e.target.value);
                      setActiveScenarioId(null);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sim-agent-deliver" className="block text-xs font-medium text-slate-700">
                    deliver_to Output Path (Write Check)
                  </label>
                  <input
                    id="sim-agent-deliver"
                    type="text"
                    value={deliverTo}
                    onChange={(e) => {
                      setDeliverTo(e.target.value);
                      setActiveScenarioId(null);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="sim-path" className="block text-xs font-medium text-slate-700">
                  Target File or Folder Path
                </label>
                <input
                  id="sim-path"
                  type="text"
                  value={targetPath}
                  onChange={(e) => {
                    setTargetPath(e.target.value);
                    setActiveScenarioId(null);
                  }}
                  placeholder="~/Projects/sandbox/notes.md"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}
          </div>
        </section>

        {/* Live Verdict Output */}
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Evaluation Verdict</h3>
            {result.decision === 'block' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Blocked
              </span>
            ) : result.decision === 'ask' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Requires Confirmation
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Allowed
              </span>
            )}
          </div>

          <div className="space-y-4 p-5 text-xs">
            <p className="text-sm font-medium text-slate-900 leading-relaxed">{result.reason}</p>

            <dl className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Enforcement Layer</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{result.layer}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Canonical Path</dt>
                <dd className="mt-0.5 font-mono text-slate-900 break-all">{result.normalizedPath}</dd>
              </div>
              {result.resolvedSymlinkTarget && (
                <div>
                  <dt className="text-slate-500">Resolved Symlink Target</dt>
                  <dd className="mt-0.5 font-mono text-red-700 break-all">{result.resolvedSymlinkTarget}</dd>
                </div>
              )}
              <div>
                <dt className="text-slate-500">Matched Rule</dt>
                <dd className="mt-0.5 font-mono text-slate-900 break-all">
                  {result.matchedRule
                    ? `${result.matchedRule.path} (${result.matchedRule.access})`
                    : 'None (default-deny)'}
                </dd>
              </div>
            </dl>

            {result.details.length > 0 && (
              <div className="border-t border-slate-100 pt-4">
                <p className="font-semibold text-slate-900">Evaluation Trace</p>
                <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-slate-600">
                  {result.details.map((line, i) => (
                    <li key={i} className="break-all">
                      {i + 1}. {line}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Simulated Symlink Map */}
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">Simulated Symlinks</h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Used by the simulator to demonstrate how realpath resolution catches symlink escape links.
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {symlinks.map((sym) => (
              <div key={sym.id} className="px-5 py-3 text-xs">
                <p className="font-mono text-slate-900 break-all">
                  {sym.linkPath} <span className="text-slate-400">-&gt;</span>{' '}
                  <span className="text-red-700">{sym.targetPath}</span>
                </p>
                <p className="mt-0.5 text-slate-500">{sym.description}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right: One-Click Attack & Boundary Scenarios */}
      <div className="xl:col-span-5">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Attack &amp; Boundary Scenarios</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Click any scenario to load it into the simulator and verify your active policy blocks escapes.
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {SIMULATOR_SCENARIOS.map((sc) => {
              const selected = activeScenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => loadScenario(sc)}
                  className={`flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors ${
                    selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{sc.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {sc.category} · <span className="font-mono">{sc.tool}</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{sc.note}</p>
                  </div>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
                    <Play className="h-3 w-3" />
                    Test
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
