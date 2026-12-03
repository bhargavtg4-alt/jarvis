import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { buildSettingsJsonSnippet, type FolderPolicy } from '../lib/policyEngine';

interface ExportPolicyModalProps {
  open: boolean;
  policy: FolderPolicy;
  onClose: () => void;
}

export function ExportPolicyModal({ open, policy, onClose }: ExportPolicyModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const jsonText = buildSettingsJsonSnippet(policy);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  }

  function handleDownload() {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jarvis-folder-access-policy.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="export-modal-title" className="text-base font-semibold text-slate-900">
              Export Jarvis Folder Access Policy
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Merge the <code className="text-slate-700">folderAccess</code> object into your local Jarvis{' '}
              <code className="text-slate-700">settings.json</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <pre className="max-h-80 overflow-auto rounded-md bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            {jsonText}
          </pre>

          <p className="mt-3 text-xs text-slate-500">
            Settings file paths — macOS:{' '}
            <code className="text-slate-700">~/Library/Application Support/Jarvis/Data/settings.json</code> · Windows:{' '}
            <code className="text-slate-700">%APPDATA%\Jarvis\Data\settings.json</code>
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied JSON' : 'Copy JSON'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download Policy JSON
          </button>
        </div>
      </div>
    </div>
  );
}
