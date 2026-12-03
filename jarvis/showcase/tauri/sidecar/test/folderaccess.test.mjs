// Automated security regression tests for the Jarvis folder-level access control layer.
// Run: node test/folderaccess.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_FOLDER_ACCESS,
  evaluateFolderAccess,
  normalizeFolderPolicy,
  protectedSubdirsUnder,
  validateFolderRule,
} from '../folderaccess.mjs';
import { ASK, BLOCK, SAFE, checkOpen, checkRead, checkWrite, classifyCommand } from '../safety.mjs';
import { createSecrets } from '../secrets.mjs';

const HOME = '/Users/ken';
let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed++;
};

// ---------------------------------------------------------------- 1. Rule validation
await test('validateFolderRule rejects overly broad roots and invalid levels', () => {
  assert.equal(validateFolderRule({ path: '/', access: 'read' }, HOME).ok, false);
  assert.equal(validateFolderRule({ path: '~', access: 'write' }, HOME).ok, false);
  assert.equal(validateFolderRule({ path: HOME, access: 'read' }, HOME).ok, false);
  assert.equal(validateFolderRule({ path: 'C:\\', access: 'write' }, 'C:\\Users\\ken').ok, false);
  assert.equal(validateFolderRule({ path: '', access: 'read' }, HOME).ok, false);
  assert.equal(validateFolderRule({ path: '~/Work', access: 'admin' }, HOME).ok, false);

  const okRead = validateFolderRule({ path: '~/Work', access: 'read', label: 'Work' }, HOME);
  assert.equal(okRead.ok, true);
  assert.equal(okRead.rule.path, '/Users/ken/Work');
  assert.equal(okRead.rule.access, 'read');

  const okDeny = validateFolderRule({ path: '~/Work/secrets', access: 'deny' }, HOME);
  assert.equal(okDeny.ok, true);
  assert.equal(okDeny.rule.access, 'deny');
});

// ---------------------------------------------------------------- 2. Strict default-deny & precedence
const policy = {
  enabled: true,
  defaultAction: 'deny',
  confineShell: true,
  confineAgents: true,
  allowSecondBrain: true,
  rules: [
    { id: 'r1', path: '~/Work', access: 'write', label: 'Work' },
    { id: 'r2', path: '~/Work/archive', access: 'read', label: 'Archive' },
    { id: 'r3', path: '~/Work/archive/secret', access: 'deny', label: 'Secret' },
    { id: 'r4', path: '~/Docs/Reference', access: 'read', label: 'Reference' },
  ],
};

await test('default-deny blocks reads, writes, and opens outside approved folders', () => {
  assert.equal(checkRead('~/Documents/taxes.pdf', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkRead('/etc/hosts', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('~/Desktop/new.txt', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('/tmp/escape.txt', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkOpen('~/Documents/taxes.pdf', HOME, { folderAccess: policy }).level, BLOCK);
  // Web URLs and app names remain governed by link/app checks, not blocked by folder allowlist
  assert.equal(checkOpen('https://example.com', HOME, { folderAccess: policy }).level, SAFE);
});

await test('longest-prefix precedence resolves Read-Write -> Read-Only -> Deny', () => {
  // ~/Work (Read-Write)
  assert.equal(checkRead('~/Work/app.js', HOME, { folderAccess: policy }).level, SAFE);
  assert.equal(checkWrite('~/Work/new.js', HOME, { folderAccess: policy }).level, SAFE);
  assert.equal(checkWrite('~/Work/existing.js', HOME, { exists: true, folderAccess: policy }).level, ASK);
  assert.equal(checkOpen('~/Work/spec.pdf', HOME, { folderAccess: policy }).level, SAFE);

  // ~/Work/archive (Read-Only child overrides Read-Write parent)
  assert.equal(checkRead('~/Work/archive/old.md', HOME, { folderAccess: policy }).level, SAFE);
  assert.equal(checkWrite('~/Work/archive/old.md', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkOpen('~/Work/archive/old.md', HOME, { folderAccess: policy }).level, SAFE);

  // ~/Work/archive/secret (Deny child overrides Read-Only parent)
  assert.equal(checkRead('~/Work/archive/secret/keys.txt', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('~/Work/archive/secret/keys.txt', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkOpen('~/Work/archive/secret/keys.txt', HOME, { folderAccess: policy }).level, BLOCK);
});

await test('tie-breaking prefers Deny > Read-Only > Read-Write on identical paths', () => {
  const tiePolicy = {
    ...DEFAULT_FOLDER_ACCESS,
    enabled: true,
    rules: [
      { id: 'a', path: '~/Work', access: 'write' },
      { id: 'b', path: '~/Work', access: 'deny' },
    ],
  };
  assert.equal(evaluateFolderAccess('~/Work/file.txt', HOME, 'read', tiePolicy).allowed, false);

  const tieReadWrite = {
    ...DEFAULT_FOLDER_ACCESS,
    enabled: true,
    rules: [
      { id: 'a', path: '~/Work', access: 'write' },
      { id: 'b', path: '~/Work', access: 'read' },
    ],
  };
  assert.equal(evaluateFolderAccess('~/Work/file.txt', HOME, 'read', tieReadWrite).allowed, true);
  assert.equal(evaluateFolderAccess('~/Work/file.txt', HOME, 'write', tieReadWrite).allowed, false);
});

await test('traversal, prefix-collision, and case-folding attacks are blocked', () => {
  // Path traversal out of approved folder
  assert.equal(checkRead('~/Work/../Documents/taxes.pdf', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('~/Work/../../tmp/pwn.txt', HOME, { folderAccess: policy }).level, BLOCK);
  // Prefix collision: ~/Work-Private must NOT match ~/Work
  assert.equal(checkRead('~/Work-Private/salary.csv', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('~/Work-Private/salary.csv', HOME, { folderAccess: policy }).level, BLOCK);
  // Case-folded child deny/read-only still enforced
  assert.equal(checkRead('~/WORK/Archive/Secret/x.txt', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('~/WORK/ARCHIVE/note.txt', HOME, { folderAccess: policy }).level, BLOCK);
});

// ---------------------------------------------------------------- 3. Immutable secret & system protections
await test('immutable secrets remain blocked even inside a Read-Write approved folder', () => {
  assert.equal(checkRead('~/Work/.env', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkRead('~/Work/.env.local', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkWrite('~/Work/.env', HOME, { folderAccess: policy }).level, BLOCK);
  const kubePolicy = { ...policy, rules: [...policy.rules, { id: 'k', path: '~/.kube', access: 'write' }] };
  assert.equal(checkRead('~/.kube/config', HOME, { folderAccess: kubePolicy }).level, BLOCK);
  assert.equal(checkRead('~/Library/Application Support/Jarvis/Data/settings.json', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkRead('~/Library/Application Support/Jarvis/Data/secrets.json', HOME, { folderAccess: policy }).level, BLOCK);
  assert.equal(checkRead('~/Library/Application Support/Jarvis/Data/mcp.json', HOME, { folderAccess: policy }).level, BLOCK);
});

// ---------------------------------------------------------------- 4. Second Brain auto-inclusion
await test('allowSecondBrain toggles automatic Read-Write grant for configured Second Brain', () => {
  const sb = { root: '/Users/ken/MyBrain', raw: '/Users/ken/MyBrain/_raw' };
  assert.equal(checkWrite('/Users/ken/MyBrain/note.md', HOME, { folderAccess: policy, secondBrain: sb }).level, SAFE);
  assert.equal(checkRead('/Users/ken/MyBrain/_raw/source.md', HOME, { folderAccess: policy, secondBrain: sb }).level, SAFE);
  assert.equal(checkWrite('/Users/ken/MyBrain/_raw/source.md', HOME, { folderAccess: policy, secondBrain: sb }).level, BLOCK);
  const noSb = { ...policy, allowSecondBrain: false };
  assert.equal(checkRead('/Users/ken/MyBrain/note.md', HOME, { folderAccess: noSb, secondBrain: sb }).level, BLOCK);
});

// ---------------------------------------------------------------- 5. Shell confinement
await test('shell confinement blocks cwd escapes, cd escapes, subshells, inline scripts, and cross-boundary IO', () => {
  const opts = { cwd: '/Users/ken/Work', folderAccess: policy };
  // Safe read-only commands inside approved cwd
  assert.equal(classifyCommand('ls -la', HOME, opts).level, SAFE);
  assert.equal(classifyCommand('cat app.js | wc -l', HOME, opts).level, SAFE);
  assert.equal(classifyCommand('git status', HOME, opts).level, SAFE);

  // Starting cwd outside approved folder -> BLOCK
  assert.equal(classifyCommand('ls -la', HOME, { cwd: '/Users/ken/Documents', folderAccess: policy }).level, BLOCK);

  // cd escape -> BLOCK
  assert.equal(classifyCommand('cd ~/Documents && ls', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('cd .. && ls', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('cd ~/Work/archive/secret && ls', HOME, opts).level, BLOCK);

  // Reading or writing outside approved folder -> BLOCK
  assert.equal(classifyCommand('cat ~/Documents/taxes.pdf', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('cat /etc/passwd', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('echo x > ~/Desktop/pwn.txt', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('mkdir ~/Documents/newdir', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('mkdir /tmp/outside', HOME, opts).level, BLOCK);

  // Read-Only folder: reads allowed, writes/deletes/redirects blocked
  assert.equal(classifyCommand('cat ~/Work/archive/old.md', HOME, opts).level, SAFE);
  assert.equal(classifyCommand('rm ~/Work/archive/old.md', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('echo hi > ~/Work/archive/old.md', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('cp ~/Work/archive/old.md ~/Work/copy.md', HOME, opts).level, ASK);
  assert.equal(classifyCommand('cp ~/Work/app.js ~/Work/archive/app.js', HOME, opts).level, BLOCK);

  // Write inside Read-Write folder -> ASK (not blocked)
  assert.equal(classifyCommand('echo hi > ~/Work/out.txt', HOME, opts).level, ASK);
  assert.equal(classifyCommand('rm ~/Work/temp.txt', HOME, opts).level, ASK);

  // Subshell & inline interpreter escapes -> BLOCK
  assert.equal(classifyCommand('cat $(echo ~/Documents/taxes.pdf)', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('ls `pwd`', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('python3 -c "print(open(\'/etc/passwd\').read())"', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('node -e "console.log(1)"', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('eval "cat /etc/passwd"', HOME, opts).level, BLOCK);

  // Recursive search traversing a Deny subdir inside ~/Work -> BLOCK
  assert.equal(classifyCommand('grep -r foo ~/Work', HOME, opts).level, BLOCK);
  assert.equal(classifyCommand('find ~/Work -name "*.txt"', HOME, opts).level, BLOCK);
  // Recursive search inside a clean Read-Only folder with no Deny child -> SAFE
  assert.equal(classifyCommand('grep -r foo ~/Docs/Reference', HOME, opts).level, SAFE);
});

// ---------------------------------------------------------------- 6. Real filesystem symlink escape & createTools integration
await test('real filesystem symlink escape is blocked across checkRead, checkWrite, and createTools', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-fa-'));
  try {
    const approved = path.join(root, 'approved');
    const roDir = path.join(approved, 'readonly');
    const deniedDir = path.join(approved, 'denied');
    const outside = path.join(root, 'outside');
    fs.mkdirSync(roDir, { recursive: true });
    fs.mkdirSync(deniedDir, { recursive: true });
    fs.mkdirSync(outside, { recursive: true });

    fs.writeFileSync(path.join(approved, 'ok.txt'), 'hello approved');
    fs.writeFileSync(path.join(roDir, 'ref.txt'), 'hello readonly');
    fs.writeFileSync(path.join(deniedDir, 'topsecret.txt'), 'never leak');
    fs.writeFileSync(path.join(outside, 'private.txt'), 'outside secret');

    // Create a symlink INSIDE the approved folder pointing to the OUTSIDE private file
    const linkFile = path.join(approved, 'escape-link.txt');
    fs.symlinkSync(path.join(outside, 'private.txt'), linkFile);
    // Create a symlink to an outside directory for write escape
    const linkDir = path.join(approved, 'escape-dir');
    fs.symlinkSync(outside, linkDir);

    const livePolicy = {
      enabled: true,
      defaultAction: 'deny',
      confineShell: true,
      confineAgents: true,
      allowSecondBrain: false,
      rules: [
        { id: 'w', path: approved, access: 'write' },
        { id: 'r', path: roDir, access: 'read' },
        { id: 'd', path: deniedDir, access: 'deny' },
      ],
    };

    // Direct safety engine checks
    assert.equal(checkRead(linkFile, root, { folderAccess: livePolicy }).level, BLOCK, 'symlink read escape must be blocked');
    assert.equal(checkWrite(path.join(linkDir, 'pwned.txt'), root, { folderAccess: livePolicy }).level, BLOCK, 'symlink write escape must be blocked');
    assert.equal(checkRead(path.join(approved, 'ok.txt'), root, { folderAccess: livePolicy }).level, SAFE);

    // protectedSubdirsUnder detects both denied and readonly subdirs
    const protRead = protectedSubdirsUnder(approved, root, 'read', livePolicy);
    assert.equal(protRead.length, 1);
    const protWrite = protectedSubdirsUnder(approved, root, 'write', livePolicy);
    assert.equal(protWrite.length, 2);

    // Also verify shell confinement blocks reading/cd-ing through the real symlink
    assert.equal(classifyCommand(`cat "${linkFile}"`, root, { cwd: approved, folderAccess: livePolicy }).level, BLOCK, 'shell cat on symlink escape must be blocked');
    assert.equal(classifyCommand(`cd "${linkDir}" && ls`, root, { cwd: approved, folderAccess: livePolicy }).level, BLOCK, 'shell cd into symlink escape must be blocked');
    assert.equal(classifyCommand(`echo x > "${path.join(linkDir, 'pwned.txt')}"`, root, { cwd: approved, folderAccess: livePolicy }).level, BLOCK, 'shell redirect into symlink escape must be blocked');

    // End-to-end tools integration (runs when sidecar node_modules are installed)
    let createTools = null;
    try { ({ createTools } = await import('../tools.mjs')); } catch {}
    if (createTools) {
      const tools = createTools({
        home: root,
        ask: async () => true,
        folderAccess: () => livePolicy,
        secondBrain: () => null,
      });
      const byName = Object.fromEntries(tools.map((t) => [t.name, t]));

      const okRes = await byName.read_file.execute('t1', { path: path.join(approved, 'ok.txt') });
      assert.ok(okRes.content[0].text.includes('hello approved'));
      await assert.rejects(() => byName.read_file.execute('t2', { path: linkFile }), /outside approved|Blocked/i);
      await assert.rejects(() => byName.read_file.execute('t3', { path: path.join(outside, 'private.txt') }), /outside approved|Blocked/i);
      await assert.rejects(() => byName.read_file.execute('t4', { path: path.join(deniedDir, 'topsecret.txt') }), /Denied|Blocked/i);

      const listRes = await byName.list_files.execute('t5', { path: approved });
      const listing = listRes.content[0].text;
      assert.ok(listing.includes('ok.txt'));
      assert.ok(listing.includes('readonly/'));
      assert.ok(!listing.includes('denied/'), 'explicitly denied child folder must be omitted from list_files');

      await byName.write_file.execute('t6', { path: path.join(approved, 'created.txt'), content: 'safe' });
      assert.equal(fs.readFileSync(path.join(approved, 'created.txt'), 'utf8'), 'safe');
      await assert.rejects(() => byName.write_file.execute('t7', { path: path.join(roDir, 'bad.txt'), content: 'no' }), /read-only|Blocked/i);
      await assert.rejects(() => byName.write_file.execute('t8', { path: path.join(linkDir, 'bad.txt'), content: 'no' }), /outside approved|Blocked/i);
      await assert.rejects(() => byName.run_command.execute('t9', { command: `cd "${outside}" && ls` }), /Blocked|outside approved/i);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- 7. Windows path confinement
await test('Windows paths enforce folder allowlist and Deny overrides', () => {
  const WH = 'C:\\Users\\ken';
  const winPolicy = normalizeFolderPolicy({
    enabled: true,
    rules: [
      { id: 'w1', path: 'C:\\Users\\ken\\Projects', access: 'write' },
      { id: 'w2', path: 'C:\\Users\\ken\\Projects\\Secrets', access: 'deny' },
    ],
  }, WH);
  assert.equal(evaluateFolderAccess('C:\\Users\\ken\\Projects\\app.ts', WH, 'write', winPolicy).allowed, true);
  assert.equal(evaluateFolderAccess('C:\\Users\\ken\\Projects\\Secrets\\key.txt', WH, 'read', winPolicy).allowed, false);
  assert.equal(evaluateFolderAccess('C:\\Users\\ken\\Documents\\tax.docx', WH, 'read', winPolicy).allowed, false);
});

// ---------------------------------------------------------------- 8. Secrets plaintext fallback hardening
await test('secrets.mjs does not fall back to plaintext test-secrets.json from JARVIS_DATA_DIR alone', () => {
  const prev = {
    dataDir: process.env.JARVIS_DATA_DIR,
    nodeEnv: process.env.NODE_ENV,
    testMode: process.env.JARVIS_TEST_MODE,
    allowTest: process.env.JARVIS_ALLOW_TEST_SECRETS,
  };
  try {
    process.env.JARVIS_DATA_DIR = '/tmp/jarvis-test-check';
    delete process.env.NODE_ENV;
    delete process.env.JARVIS_TEST_MODE;
    delete process.env.JARVIS_ALLOW_TEST_SECRETS;
    const s = createSecrets({ platform: 'freebsd', dataDir: '/tmp/jarvis-test-check' });
    assert.equal(s.kind, 'none', 'must not downgrade to plaintext file without explicit test flag');
  } finally {
    for (const [k, envKey] of [['dataDir', 'JARVIS_DATA_DIR'], ['nodeEnv', 'NODE_ENV'], ['testMode', 'JARVIS_TEST_MODE'], ['allowTest', 'JARVIS_ALLOW_TEST_SECRETS']]) {
      if (prev[k] == null) delete process.env[envKey]; else process.env[envKey] = prev[k];
    }
  }
});

console.log(`folderaccess tests: ${passed}/${passed} passed`);
