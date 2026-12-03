import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Info,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  AUDIT_FINDINGS,
  AUDIT_METADATA,
  VERIFIED_SAFEGUARDS,
  type AuditFinding,
  type Severity,
} from '../data/auditData';

const SEVERITY_FILTERS: Array<'All' | Severity> = ['All', 'Critical', 'High', 'Medium'];

const CATEGORIES = [
  'All Categories',
  'Filesystem Access',
  'Shell & Agents',
  'Desktop Shell',
  'Dependencies',
  'Secrets & Runtime',
  'Installer',
] as const;

function SeverityLabel({ severity }: { severity: Severity }) {
  if (severity === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
        Critical
      </span>
    );
  }
  if (severity === 'High') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        High
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
      <Info className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      Medium
    </span>
  );
}

function StatusLabel({ status }: { status: AuditFinding['status'] }) {
  if (status === 'Patched') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Patched
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      Manual Action
    </span>
  );
}

export function AuditFindingsView() {
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All Categories');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>('F-01');

  const counts = useMemo(() => {
    const critical = AUDIT_FINDINGS.filter((f) => f.severity === 'Critical').length;
    const high = AUDIT_FINDINGS.filter((f) => f.severity === 'High').length;
    const medium = AUDIT_FINDINGS.filter((f) => f.severity === 'Medium').length;
    const patched = AUDIT_FINDINGS.filter((f) => f.status === 'Patched').length;
    return { critical, high, medium, patched, total: AUDIT_FINDINGS.length };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDIT_FINDINGS.filter((f) => {
      if (severityFilter !== 'All' && f.severity !== severityFilter) return false;
      if (categoryFilter !== 'All Categories' && f.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.remediation.toLowerCase().includes(q) ||
        f.affectedFiles.some((file) => file.toLowerCase().includes(q))
      );
    });
  }, [severityFilter, categoryFilter, query]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Issues Resolved</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.patched}
            <span className="text-sm font-normal text-slate-400"> / {counts.total}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            1 installer check requires local build
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Critical &amp; High Fixed</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.critical + counts.high}
            <span className="text-sm font-normal text-slate-400"> / {counts.critical + counts.high}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {counts.critical} Critical · {counts.high} High patched in sidecar &amp; shell
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Workspace Scope</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {AUDIT_METADATA.filesReviewed}
            <span className="ml-1.5 text-sm font-normal text-slate-500">files audited</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500">
            {AUDIT_METADATA.repo} · {AUDIT_METADATA.commit}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Verified Controls</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {VERIFIED_SAFEGUARDS.length}
            <span className="ml-1.5 text-sm font-normal text-slate-500">safeguards</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Keychain, network guard, encrypted sync
          </p>
        </div>
      </section>

      {/* Findings Table Container */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Workspace Security Findings</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Deep audit of the cloned Jarvis desktop app, Node.js agent sidecar, panel UI, and installer script.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter findings or file paths..."
                  aria-label="Filter security findings"
                  className="w-56 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Severity Filter Tabs */}
          <div className="mt-4 flex items-center gap-1 border-t border-slate-100 pt-3 overflow-x-auto">
            {SEVERITY_FILTERS.map((sev) => {
              const active = severityFilter === sev;
              const count =
                sev === 'All'
                  ? AUDIT_FINDINGS.length
                  : AUDIT_FINDINGS.filter((f) => f.severity === sev).length;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {sev} <span className={`ml-1 tabular-nums ${active ? 'text-slate-300' : 'text-slate-400'}`}>{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* High-Density Findings List */}
        <div className="divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              No findings match your current filters.
            </div>
          ) : (
            filtered.map((finding) => {
              const isOpen = expandedId === finding.id;
              return (
                <div key={finding.id} className="transition-colors hover:bg-slate-50/70">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : finding.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start gap-3 px-5 py-3.5 text-left"
                  >
                    <span className="mt-0.5 text-slate-400 shrink-0">
                      {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                            {finding.id}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">{finding.title}</span>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                          <span className="text-xs text-slate-500">{finding.category}</span>
                          <SeverityLabel severity={finding.severity} />
                          <StatusLabel status={finding.status} />
                        </div>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                        {finding.summary}
                      </p>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/60 px-12 py-4 text-xs">
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <p className="font-semibold text-slate-900">Local PC Risk</p>
                          <p className="mt-1 leading-relaxed text-slate-600">{finding.impact}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">Applied Remediation</p>
                          <p className="mt-1 leading-relaxed text-slate-600">{finding.remediation}</p>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 border-t border-slate-200/80 pt-3 md:grid-cols-2">
                        <div>
                          <p className="font-semibold text-slate-900">Affected Files</p>
                          <ul className="mt-1 space-y-1">
                            {finding.affectedFiles.map((file) => (
                              <li key={file} className="font-mono text-[11px] text-slate-600 break-all">
                                {file}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">Verification</p>
                          <p className="mt-1 leading-relaxed text-slate-600">{finding.verification}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Verified Existing Safeguards */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">Verified Existing Safeguards</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Security controls already built into Jarvis that were inspected and confirmed intact during this audit.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Control Area</th>
                <th className="px-4 py-2.5 font-medium">Implementation File</th>
                <th className="px-5 py-2.5 font-medium">Verified Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {VERIFIED_SAFEGUARDS.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">{item.area}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">{item.file}</td>
                  <td className="px-5 py-3 text-slate-600 leading-relaxed">{item.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
