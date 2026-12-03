import { useState } from 'react';
import {
  CheckSquare,
  Download,
  FolderLock,
  Menu,
  Shield,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import { AUDIT_METADATA, POLICY_PRESETS } from './data/auditData';
import type { FolderPolicy } from './lib/policyEngine';
import { AuditFindingsView } from './components/AuditFindingsView';
import { FolderPolicyView } from './components/FolderPolicyView';
import { PolicySimulatorView } from './components/PolicySimulatorView';
import { VerificationView } from './components/VerificationView';
import { ExportPolicyModal } from './components/ExportPolicyModal';

type NavView = 'audit' | 'policy' | 'simulator' | 'verification';

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  subtitle: string;
  icon: typeof ShieldAlert;
}> = [
  {
    id: 'audit',
    label: 'Security Audit',
    subtitle: '7 workspace findings & 7 verified safeguards',
    icon: ShieldAlert,
  },
  {
    id: 'policy',
    label: 'Folder Policy',
    subtitle: 'Strict allowlist, Read-Only / Read-Write / Deny',
    icon: FolderLock,
  },
  {
    id: 'simulator',
    label: 'Policy Simulator',
    subtitle: 'Dry-run paths, symlinks, shell & agent confinement',
    icon: Terminal,
  },
  {
    id: 'verification',
    label: 'Verification & Setup',
    subtitle: 'Regression test evidence & local PC checklist',
    icon: CheckSquare,
  },
];

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('audit');
  const [policy, setPolicy] = useState<FolderPolicy>(POLICY_PRESETS[0].policy);
  const [exportOpen, setExportOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeView) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white shrink-0">
              <Shield className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">Jarvis Security</p>
              <p className="truncate font-mono text-[11px] text-slate-500">Folder Confinement</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Compact Policy Posture Summary */}
        <div className="border-t border-slate-200 p-4 text-xs">
          <p className="font-semibold text-slate-900">Active Policy Posture</p>
          <dl className="mt-2 space-y-1.5 text-slate-600">
            <div className="flex items-center justify-between gap-2">
              <dt>Strict Allowlist</dt>
              <dd className={`font-medium ${policy.enabled ? 'text-emerald-700' : 'text-red-700'}`}>
                {policy.enabled ? 'Enabled' : 'Disabled'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Shell Confinement</dt>
              <dd className={`font-medium ${policy.confineShell ? 'text-emerald-700' : 'text-amber-700'}`}>
                {policy.confineShell ? 'Enforced' : 'Off'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Agent Confinement</dt>
              <dd className={`font-medium ${policy.confineAgents ? 'text-emerald-700' : 'text-amber-700'}`}>
                {policy.confineAgents ? 'Enforced' : 'Off'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>Folder Rules</dt>
              <dd className="font-mono font-medium text-slate-900 tabular-nums">{policy.rules.length}</dd>
            </div>
          </dl>
          <p className="mt-3 border-t border-slate-100 pt-2.5 font-mono text-[11px] text-slate-400">
            {AUDIT_METADATA.repo}@{AUDIT_METADATA.commit}
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Single-Row Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                {currentNav.label}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Policy JSON
          </button>
        </header>

        {/* Active View Canvas */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {activeView === 'audit' && <AuditFindingsView />}
          {activeView === 'policy' && <FolderPolicyView policy={policy} onChange={setPolicy} />}
          {activeView === 'simulator' && <PolicySimulatorView policy={policy} />}
          {activeView === 'verification' && <VerificationView />}
        </main>
      </div>

      <ExportPolicyModal open={exportOpen} policy={policy} onClose={() => setExportOpen(false)} />
    </div>
  );
}
