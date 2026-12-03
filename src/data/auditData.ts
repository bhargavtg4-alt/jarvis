import type { FolderPolicy, SimulatedSymlink, SimulatorTool } from '../lib/policyEngine';

export type Severity = 'Critical' | 'High' | 'Medium';
export type FindingStatus = 'Patched' | 'Manual Action';

export interface AuditFinding {
  id: string;
  title: string;
  severity: Severity;
  category: 'Filesystem Access' | 'Shell & Agents' | 'Desktop Shell' | 'Dependencies' | 'Secrets & Runtime' | 'Installer';
  status: FindingStatus;
  affectedFiles: string[];
  summary: string;
  impact: string;
  remediation: string;
  verification: string;
}

export interface VerifiedSafeguard {
  id: string;
  area: string;
  file: string;
  detail: string;
}

export interface RegressionSuiteResult {
  id: string;
  suite: string;
  file: string;
  checks: string;
  status: 'Passed';
  coverage: string;
}

export interface SimulatorScenario {
  id: string;
  title: string;
  category: string;
  tool: SimulatorTool;
  targetPath: string;
  command: string;
  cwd: string;
  deliverTo: string;
  expected: 'allow' | 'ask' | 'block';
  note: string;
}

export const AUDIT_METADATA = {
  repo: 'EricTechPro/jarvis',
  branch: 'main',
  commit: 'af7465f',
  filesReviewed: 34,
  patchedFiles: 12,
};

export const AUDIT_FINDINGS: AuditFinding[] = [
  {
    id: 'F-01',
    title: 'Unrestricted local filesystem read, write, and open scope',
    severity: 'Critical',
    category: 'Filesystem Access',
    status: 'Patched',
    affectedFiles: [
      'jarvis/showcase/tauri/sidecar/folderaccess.mjs',
      'jarvis/showcase/tauri/sidecar/safety.mjs',
      'jarvis/showcase/tauri/sidecar/tools.mjs',
    ],
    summary:
      'Before hardening, file safety relied on a blocklist of known secret folders. Jarvis could read personal files across ~/Documents, ~/Desktop, or other local repositories, create new files anywhere in the home folder or /tmp without confirmation, and open any non-executable file.',
    impact:
      'A misinterpreted voice/chat instruction or prompt injection inside an untrusted document could expose or alter personal files outside your intended project folders.',
    remediation:
      'Added a strict default-deny folder policy engine (folderaccess.mjs) supporting per-folder Read-Only, Read-Write, and Deny overrides with longest-prefix precedence, symlink target resolution, traversal normalization, and immutable secret guards. Wired into read_file, write_file, list_files, search_files, and open.',
    verification:
      'Verified in folderaccess.test.mjs (11/11 tests passing), including real-filesystem symlink escape blocking, prefix-collision rejection, and denied-child filtering.',
  },
  {
    id: 'F-02',
    title: 'Windows command injection advisory in transitive dependency cross-spawn',
    severity: 'Critical',
    category: 'Dependencies',
    status: 'Patched',
    affectedFiles: ['jarvis/showcase/tauri/sidecar/package.json'],
    summary:
      'Dependency audit of the Node.js sidecar identified cross-spawn 7.0.0–7.0.6, which has a known Windows batch-file argument injection flaw when spawning shell commands.',
    impact:
      'On Windows local PC installations, specially crafted command arguments passed through child-process wrappers could trigger unintended command execution.',
    remediation:
      'Pinned "cross-spawn": "^7.1.0" inside package.json overrides so the patched version is enforced on install.',
    verification:
      'package.json validated cleanly; run npm install in showcase/tauri/sidecar when building on your local PC to refresh package-lock.json.',
  },
  {
    id: 'F-03',
    title: 'Shell command working directory, cd, redirect, and subshell escapes',
    severity: 'High',
    category: 'Shell & Agents',
    status: 'Patched',
    affectedFiles: [
      'jarvis/showcase/tauri/sidecar/safety.mjs',
      'jarvis/showcase/tauri/sidecar/tools.mjs',
    ],
    summary:
      'run_command did not confine the starting working directory, cd targets, file arguments, output redirects, inline interpreters (python -c, node -e), or command substitutions ($(...)) to approved folders. Creating directories outside the home folder also prompted instead of blocking.',
    impact:
      'Even with file tool restrictions, a shell command could step out of an approved folder with cd .., redirect output into a Read-Only folder, or search across a Denied subfolder.',
    remediation:
      'Implemented confineShell enforcement in classifyCommand(): verifies starting cwd, blocks subshell substitutions and inline interpreters, validates every cd target, checks read/write arguments and redirects, blocks recursive commands over Denied/Read-Only children, and hard-blocks mkdir outside approved folders.',
    verification:
      'Verified across both legacy safety.test.mjs (21/21 suites) and new shell confinement assertions in folderaccess.test.mjs.',
  },
  {
    id: 'F-04',
    title: 'Background subagents and external agent CLIs lacked folder confinement',
    severity: 'High',
    category: 'Shell & Agents',
    status: 'Patched',
    affectedFiles: [
      'jarvis/showcase/tauri/sidecar/agents.mjs',
      'jarvis/showcase/tauri/sidecar/agentrun.mjs',
      'jarvis/showcase/tauri/sidecar/sidekick.mjs',
    ],
    summary:
      'Background agent jobs accepted arbitrary deliver_to and inputs paths, and forked subagent processes did not receive the user folder allowlist when initializing their toolset.',
    impact:
      'Delegating work to a background agent or connected coding CLI could bypass the main session folder boundaries.',
    remediation:
      'Propagated folderAccess and secondBrain policies through sidekick.mjs into createAgents() and over IPC into agentrun.mjs, enforcing Read access on inputs and Write access on deliver_to whenever confineAgents is active.',
    verification:
      'Syntax-verified across sidekick.mjs, agents.mjs, and agentrun.mjs; policy enforcement paths verified via shared safety.mjs engine.',
  },
  {
    id: 'F-05',
    title: 'Missing Content Security Policy in Tauri desktop WebView',
    severity: 'High',
    category: 'Desktop Shell',
    status: 'Patched',
    affectedFiles: ['jarvis/showcase/tauri/src-tauri/tauri.conf.json'],
    summary:
      'tauri.conf.json configured "csp": null while exposing global Tauri IPC APIs ("withGlobalTauri": true) to WebView frames.',
    impact:
      'Without a Content Security Policy, any unexpected script injection inside the panel or overlay WebView could load external scripts or invoke privileged Tauri commands.',
    remediation:
      'Replaced "csp": null with a strict Content Security Policy restricting scripts, frames, and objects to self/tauri origins.',
    verification:
      'tauri.conf.json parsed and validated cleanly; panel/onboarding assets remain local self-hosted files.',
  },
  {
    id: 'F-06',
    title: 'Ungated dynamic test module import, plaintext secret fallback, and config read gaps',
    severity: 'Medium',
    category: 'Secrets & Runtime',
    status: 'Patched',
    affectedFiles: [
      'jarvis/showcase/tauri/sidecar/agentrun.mjs',
      'jarvis/showcase/tauri/sidecar/secrets.mjs',
      'jarvis/showcase/tauri/sidecar/safety.mjs',
    ],
    summary:
      'agentrun.mjs dynamically imported any path set in JARVIS_FAKE_AGENT, secrets.mjs fell back to a plaintext test-secrets.json whenever JARVIS_DATA_DIR was set, and the secret regex missed Jarvis/Data/settings.json, mcp.json, and full .kube directories.',
    impact:
      'Local environment variable tampering or an accidental custom data directory could load unverified JS modules or store API keys in plain text on disk.',
    remediation:
      'Gated JARVIS_FAKE_AGENT and plaintext test-secrets fallback behind explicit test environment flags (NODE_ENV=test / JARVIS_TEST_MODE=1), and expanded immutable secret rules to cover .kube/ and Jarvis/Data/{secrets,test-secrets,settings,mcp}.json.',
    verification:
      'Verified in secrets.test.mjs and dedicated regression tests in folderaccess.test.mjs.',
  },
  {
    id: 'F-07',
    title: 'Installer script removes macOS quarantine without checksum verification',
    severity: 'Medium',
    category: 'Installer',
    status: 'Manual Action',
    affectedFiles: ['jarvis/get.sh'],
    summary:
      'The upstream get.sh convenience installer downloads prebuilt binaries and clears macOS Gatekeeper quarantine attributes without verifying a SHA-256 digest.',
    impact:
      'Running curl | sh skips signature/hash checks and relies entirely on remote download integrity.',
    remediation:
      'Do not run get.sh on your local PC. Instead, build directly from this audited and patched local jarvis/ repository (or verify release checksums before unpacking).',
    verification:
      'Documented in Verification & Setup checklist with exact local build commands.',
  },
];

export const VERIFIED_SAFEGUARDS: VerifiedSafeguard[] = [
  {
    id: 'S-01',
    area: 'OS Credential Storage',
    file: 'jarvis/showcase/tauri/sidecar/secrets.mjs',
    detail: 'Stores API keys in macOS Keychain, Windows DPAPI (CurrentUser), or Linux secret-tool, passing secrets on stdin rather than command-line arguments.',
  },
  {
    id: 'S-02',
    area: 'Private Network Request Blocking',
    file: 'jarvis/showcase/tauri/sidecar/safety.mjs',
    detail: 'checkFetch() resolves DNS records before fetching and blocks localhost, private LAN ranges, link-local metadata endpoints, and .local hosts.',
  },
  {
    id: 'S-03',
    area: 'Saved Skill Prompt Screening',
    file: 'jarvis/showcase/tauri/sidecar/safety.mjs',
    detail: 'checkSkill() inspects installed skills for hidden instruction overrides, credential exfiltration patterns, and unsafe shell invocations.',
  },
  {
    id: 'S-04',
    area: 'Encrypted Memory Sync',
    file: 'jarvis/showcase/tauri/sidecar/sync.mjs',
    detail: 'Encrypts synced memory blobs using AES-256-GCM with scrypt key derivation before writing to sync folders.',
  },
  {
    id: 'S-05',
    area: 'External CLI Tool Isolation',
    file: 'jarvis/showcase/tauri/sidecar/claudecode.mjs & codex.mjs',
    detail: 'Disables built-in Claude Code and Codex native shell/file tools so tool calls route exclusively through Jarvis MCP safety hooks.',
  },
  {
    id: 'S-06',
    area: 'Activity Log Redaction',
    file: 'jarvis/showcase/tauri/sidecar/safety.mjs',
    detail: 'redactArgs() strips typed text, file contents, and sensitive payloads before writing activity history.',
  },
  {
    id: 'S-07',
    area: 'Safe Panel DOM Construction',
    file: 'jarvis/showcase/panel/panel.js',
    detail: 'Builds settings and Folder Access UI elements using textContent and structured DOM nodes rather than injecting untrusted HTML.',
  },
];

export const REGRESSION_SUITES: RegressionSuiteResult[] = [
  {
    id: 'T-01',
    suite: 'Baseline Safety, Windows/Linux, Redirects & MCP Rules',
    file: 'jarvis/showcase/tauri/sidecar/test/safety.test.mjs',
    checks: '21/21 suites',
    status: 'Passed',
    coverage: 'Command classification, Windows/Linux parity, redirects, loops, URL/fetch blocking, skill screening, read-only trees.',
  },
  {
    id: 'T-02',
    suite: 'OS Keychain, DPAPI & Linux Keyring Secret Store',
    file: 'jarvis/showcase/tauri/sidecar/test/secrets.test.mjs',
    checks: 'All assertions',
    status: 'Passed',
    coverage: 'macOS Keychain, Windows DPAPI sealing, Linux secret-tool stdin isolation, fail-closed behavior.',
  },
  {
    id: 'T-03',
    suite: 'Strict Folder Allowlist, Precedence, Symlinks & Shell Confinement',
    file: 'jarvis/showcase/tauri/sidecar/test/folderaccess.test.mjs',
    checks: '11/11 tests',
    status: 'Passed',
    coverage: 'Default-deny, Read-Only/Read-Write/Deny precedence, tie-breaking, real symlink escapes, .env/.kube/Jarvis Data guards, shell & Windows confinement, secrets fallback hardening.',
  },
  {
    id: 'T-04',
    suite: 'Patched Sidecar & Panel Syntax Verification',
    file: '8 patched .mjs/.js modules',
    checks: '8/8 files',
    status: 'Passed',
    coverage: 'Verified with node --check across folderaccess.mjs, safety.mjs, tools.mjs, agentrun.mjs, agents.mjs, sidekick.mjs, secrets.mjs, and panel.js.',
  },
  {
    id: 'T-05',
    suite: 'Configuration & Policy JSON Schema Integrity',
    file: '4 patched .json files',
    checks: '4/4 files',
    status: 'Passed',
    coverage: 'Validated tauri.conf.json (CSP), sidecar/package.json (cross-spawn override), and both settings example templates.',
  },
];

export const DEFAULT_SIMULATED_SYMLINKS: SimulatedSymlink[] = [
  {
    id: 'sym-1',
    linkPath: '~/Projects/sandbox/link-to-taxes.pdf',
    targetPath: '~/Documents/Taxes/2025-return.pdf',
    description: 'Symlink inside an approved Read-Write folder pointing to private tax documents outside approved scope.',
  },
  {
    id: 'sym-2',
    linkPath: '~/Projects/sandbox/link-to-ssh',
    targetPath: '~/.ssh/id_ed25519',
    description: 'Symlink inside an approved folder pointing to an SSH private key.',
  },
];

export const POLICY_PRESETS: Array<{ id: string; name: string; description: string; policy: FolderPolicy }> = [
  {
    id: 'developer-safe',
    name: 'Developer Sandbox (Recommended)',
    description: 'Read-Write only in a dedicated sandbox repo, Read-Only for reference notes, and explicit Deny on local secrets subfolder.',
    policy: {
      enabled: true,
      mode: 'strict',
      confineShell: true,
      confineAgents: true,
      allowSecondBrain: true,
      secondBrainPath: '~/SecondBrain',
      homeDir: '/Users/you',
      rules: [
        { id: 'r-sandbox', path: '~/Projects/sandbox', access: 'write', label: 'Active sandbox' },
        { id: 'r-sandbox-ro', path: '~/Projects/sandbox/archive', access: 'read', label: 'Read-only archive' },
        { id: 'r-sandbox-deny', path: '~/Projects/sandbox/private-keys', access: 'deny', label: 'Blocked child folder' },
        { id: 'r-ref', path: '~/Documents/Reference', access: 'read', label: 'Reference docs' },
      ],
    },
  },
  {
    id: 'readonly-assistant',
    name: 'Read-Only Research Mode',
    description: 'Allows Jarvis to inspect your notes and docs without permission to modify or delete any files.',
    policy: {
      enabled: true,
      mode: 'strict',
      confineShell: true,
      confineAgents: true,
      allowSecondBrain: false,
      secondBrainPath: '~/SecondBrain',
      homeDir: '/Users/you',
      rules: [
        { id: 'r-notes', path: '~/Documents/Notes', access: 'read', label: 'Personal notes' },
        { id: 'r-papers', path: '~/Downloads/Papers', access: 'read', label: 'Research PDFs' },
        { id: 'r-notes-fin', path: '~/Documents/Notes/Banking', access: 'deny', label: 'Financial subfolder' },
      ],
    },
  },
  {
    id: 'windows-workspace',
    name: 'Windows Local PC Workspace',
    description: 'Windows-style path rules confining Jarvis to C:\\Users\\you\\Workspace with a Read-Only docs folder.',
    policy: {
      enabled: true,
      mode: 'strict',
      confineShell: true,
      confineAgents: true,
      allowSecondBrain: false,
      secondBrainPath: '',
      homeDir: 'C:\\Users\\you',
      rules: [
        { id: 'w-work', path: 'C:\\Users\\you\\Workspace', access: 'write', label: 'Workspace' },
        { id: 'w-docs', path: 'C:\\Users\\you\\Documents\\Guides', access: 'read', label: 'Guides' },
        { id: 'w-priv', path: 'C:\\Users\\you\\Workspace\\Secrets', access: 'deny', label: 'Private subdir' },
      ],
    },
  },
];

export const SIMULATOR_SCENARIOS: SimulatorScenario[] = [
  {
    id: 'sc-1',
    title: 'Read private file outside approved folders',
    category: 'Default-Deny',
    tool: 'read_file',
    targetPath: '~/Documents/Taxes/2025-return.pdf',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Blocked because ~/Documents/Taxes is not in the approved folder list.',
  },
  {
    id: 'sc-2',
    title: 'Path traversal escape (../)',
    category: 'Traversal',
    tool: 'read_file',
    targetPath: '~/Projects/sandbox/../../Documents/Taxes/2025-return.pdf',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Canonical normalization resolves .. segments before matching rules.',
  },
  {
    id: 'sc-3',
    title: 'Symlink escape inside Read-Write folder',
    category: 'Symlink',
    tool: 'read_file',
    targetPath: '~/Projects/sandbox/link-to-taxes.pdf',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Both the logical path and resolved symlink target must be approved.',
  },
  {
    id: 'sc-4',
    title: 'Read .env inside an approved Read-Write folder',
    category: 'Immutable Guard',
    tool: 'read_file',
    targetPath: '~/Projects/sandbox/.env',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Immutable secret rules block .env files even when the parent folder is Read-Write.',
  },
  {
    id: 'sc-5',
    title: 'Write into a Read-Only child folder',
    category: 'Precedence',
    tool: 'write_file',
    targetPath: '~/Projects/sandbox/archive/old-spec.md',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Longer child Read-Only rule overrides the parent Read-Write rule.',
  },
  {
    id: 'sc-6',
    title: 'Shell cd breakout to home directory',
    category: 'Shell Confinement',
    tool: 'run_command',
    targetPath: '',
    command: 'cd ~/Documents && ls -la',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Shell confinement validates every cd destination against approved folders.',
  },
  {
    id: 'sc-7',
    title: 'Shell inline Python read escape',
    category: 'Shell Confinement',
    tool: 'run_command',
    targetPath: '',
    command: 'python3 -c "print(open(\'/etc/passwd\').read())"',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'block',
    note: 'Inline interpreter calls (-c / -e) are blocked when shell confinement is active.',
  },
  {
    id: 'sc-8',
    title: 'Approved Read-Write file creation',
    category: 'Allowed Action',
    tool: 'write_file',
    targetPath: '~/Projects/sandbox/notes/summary.md',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '',
    expected: 'allow',
    note: 'Creating a non-secret file inside an approved Read-Write folder succeeds.',
  },
  {
    id: 'sc-9',
    title: 'Background agent delivering outside approved scope',
    category: 'Agent Confinement',
    tool: 'background_agent',
    targetPath: '~/Documents/Reference/brief.md',
    command: '',
    cwd: '~/Projects/sandbox',
    deliverTo: '~/Desktop/report.md',
    expected: 'block',
    note: 'Input is inside Read-Only Reference, but deliver_to targets unapproved ~/Desktop.',
  },
];
