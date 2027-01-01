#!/usr/bin/env node
// Project-owned opt-in. Never approve a hook or write to the user's Codex home.
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { assertNoSymlinkPathSegments } from './content-addressed-store.mjs';

const collector = 'scripts/codex-metrics-collector.mjs';
const handler = {
  type: 'command',
  command: 'root=$(git rev-parse --show-toplevel) && test -f "$root/scripts/codex-metrics-collector.mjs" && node "$root/scripts/codex-metrics-collector.mjs" chat-hook || printf "{}"',
  timeout: 5,
};
const registrations = {
  PostToolUse: { matcher: '^(Bash|apply_patch)$', hooks: [handler] },
  Stop: { hooks: [handler] },
};
const json = value => JSON.stringify(value, null, 2) + '\n';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');

function read(path) {
  assertNoSymlinkPathSegments(path, 'project file', { allowMissingLeaf: true });
  if (!existsSync(path)) return null;
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.nlink === 1, 'expected a regular project file');
  return readFileSync(path, 'utf8');
}

function save(path, original, contents) {
  mkdirSync(dirname(path), { recursive: true });
  assert.ok(read(path) === original, 'project file changed during setup');
  if (original === null) return writeFileSync(path, contents, { flag: 'wx', mode: 0o600 });
  const tmp = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(tmp, contents, { flag: 'wx', mode: lstatSync(path).mode & 0o777 });
    assert.ok(read(path) === original, 'project file changed during setup');
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
}

function configure(args) {
  const [action, flag, target] = args;
  assert.ok(args.length === 3 && ['enable', 'disable', 'status'].includes(action) && flag === '--target' && target,
    'Usage: ask chat-metrics <status|enable|disable> --target <git-project>');
  const root = realpathSync(target);
  const file = join(root, '.codex/hooks.json');
  const configFile = join(root, '.ask/local/codex-metrics.json');
  const original = read(file);
  const config = action === 'disable' ? null : read(configFile);
  const settings = original === null ? {} : JSON.parse(original);
  assert.ok(object(settings) && (settings.hooks === undefined || object(settings.hooks)), 'invalid project hooks');
  const hooks = settings.hooks ??= {};
  let changed = false;
  let installed = 0;
  for (const [event, entry] of Object.entries(registrations)) {
    const groups = hooks[event] === undefined ? [] : hooks[event];
    assert.ok(Array.isArray(groups) && groups.every(group => Array.isArray(group?.hooks)), 'invalid hook group');
    const ours = group => isDeepStrictEqual(group, entry);
    const matches = groups.filter(ours);
    if (action === 'enable') {
      const related = groups.flatMap(group => group.hooks).filter(h => h?.command?.includes(collector));
      assert.ok(related.length === matches.length && matches.length <= 1, 'conflicting ASK hook; review .codex/hooks.json');
      if (!matches.length) {
        hooks[event] = [...groups, entry];
        changed = true;
      }
    } else if (action === 'disable' && matches.length) {
      hooks[event] = groups.filter(group => !ours(group));
      if (!hooks[event].length) delete hooks[event];
      changed = true;
    }
    if (hooks[event]?.some(ours)) installed++;
  }

  const enabled = { schema_version: '1.0.0', enabled: true };
  const optedIn = config !== null && isDeepStrictEqual(JSON.parse(config), enabled);
  if (action === 'enable') {
    assert.ok(existsSync(join(root, '.git')), 'target must be a Git project root');
    const state = JSON.parse(read(join(root, '.agent-spectrum-kernel/codex-install-state.json')));
    const path = join(root, collector);
    assertNoSymlinkPathSegments(path, 'installed collector');
    assert.ok(state?.install_status === 'installed' && state.managed_files?.[collector]?.sha256 === digest(path)
      && digest(path) === digest(new URL('./codex-metrics-collector.mjs', import.meta.url)),
    'install or refresh this version of the Codex adapter with its runner first');
    assert.ok(config === null || optedIn, 'existing codex-metrics.json must explicitly enable collection');
    const ignore = join(root, '.ask/.gitignore');
    if (read(ignore) === null) save(ignore, null, '/local/\n/cache/\n*.tmp\n');
  }
  const ignored = action !== 'disable' && existsSync(join(root, '.git'))
    && spawnSync('git', ['check-ignore', '-q', '--', '.ask/local/codex-metrics.json'], { cwd: root }).status === 0;
  if (action === 'enable') assert.ok(ignored,
    'Personal metrics config must be untracked and ignored. Review .ask/.gitignore.');
  const updated = json(settings);
  if (changed) save(file, original, updated);
  // Enable recording last. A failed hook install must not opt the runner in.
  if (action === 'enable' && config === null) {
    try {
      save(configFile, null, json(enabled));
    } catch (error) {
      if (changed && read(file) === updated) {
        if (original === null) rmSync(file);
        else save(file, updated, original);
      }
      throw error;
    }
  }
  return { configured: ignored && installed === 2 && (optedIn || action === 'enable'), registered_hooks: installed,
    trust: 'not_checked', next: installed ? 'Review project hooks in Codex with /hooks before using them.' : null };
}

try {
  console.log(JSON.stringify(configure(process.argv.slice(2))));
} catch (error) {
  console.error('ask chat-metrics:', error instanceof SyntaxError ? 'invalid project JSON' : error.message);
  process.exitCode = 1;
}
