import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = dirname(fileURLToPath(import.meta.url));
const cli = join(scripts, 'ask-package-cli.mjs');
const read = path => JSON.parse(readFileSync(path, 'utf8'));

test('project hooks are explicit, work outside the root and leave unrelated hooks and the managed runner alone', t => {
  const root = mkdtempSync(join(tmpdir(), 'ask chat-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'src');
  const hooks = join(root, '.codex', 'hooks.json');
  const config = join(root, '.ask', 'local', 'codex-metrics.json');
  const collector = join(root, 'scripts', 'codex-metrics-collector.mjs');
  const run = (action, ok = true) => {
    const child = spawnSync(process.execPath, [cli, 'chat-metrics', action, '--target', root], { encoding: 'utf8' });
    assert.equal(child.status, ok ? 0 : 1, child.stderr);
    return ok ? JSON.parse(child.stdout) : child.stderr;
  };
  execFileSync('git', ['init', '-q', root]);
  mkdirSync(cwd);
  run('enable', false);
  assert.ok(!existsSync(config) && !existsSync(hooks));
  for (const name of ['install-kernel', 'install-codex-adapter']) {
    execFileSync(process.execPath, [join(scripts, name + '.mjs'), '--target', root]);
  }
  assert.equal(run('status').configured, false);
  assert.ok(!existsSync(config) && !existsSync(hooks));
  mkdirSync(dirname(hooks));
  mkdirSync(dirname(config), { recursive: true });
  const custom = { description: 'local', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo {}' }] }] } };
  writeFileSync(hooks, JSON.stringify(custom));
  if (process.getuid?.() > 0) {
    for (const dir of [dirname(hooks), dirname(config)]) {
      chmodSync(dir, 0o500);
      try {
        run('enable', false);
        assert.ok(!existsSync(config));
        assert.equal(readFileSync(hooks, 'utf8'), JSON.stringify(custom));
      } finally {
        chmodSync(dir, 0o700);
      }
    }
  }
  assert.equal(run('enable').configured, true);
  execFileSync('git', ['check-ignore', '-q', '--', '.ask/local/codex-metrics.json'], { cwd: root });
  const installed = readFileSync(hooks, 'utf8');
  assert.equal(run('enable').configured, true);
  assert.equal(readFileSync(hooks, 'utf8'), installed);
  const rules = read(hooks).hooks;
  assert.deepEqual(rules.Stop.slice(0, 1), custom.hooks.Stop);
  assert.equal(rules.Stop.length, 2);
  assert.equal(rules.PostToolUse.length, 1);
  assert.ok(new RegExp(rules.PostToolUse[0].matcher).test('apply_patch'));
  assert.deepEqual(read(config), { schema_version: '1.0.0', enabled: true });
  const inspect = () => readEvents().events.length;
  const readEvents = () => JSON.parse(execFileSync(process.execPath, [collector, 'inspect', root], { cwd }));
  for (const hook_event_name of ['PostToolUse', 'Stop']) {
    const input = JSON.stringify({ hook_event_name, cwd, session_id: 'session', turn_id: 'turn', tool_name: 'Bash',
      tool_use_id: 'tool', tool_input: { command: 'npm test' }, last_assistant_message: 'private response' });
    const command = rules[hook_event_name].at(-1).hooks[0].command;
    const fire = managed => JSON.parse(execFileSync('/bin/sh', ['-c', command], {
      input, cwd, env: { ...process.env, ASK_CODEX_MANAGED_RUN: managed },
    }));
    assert.deepEqual(fire('1'), {});
    assert.equal(inspect(), hook_event_name === 'Stop' ? 1 : 0);
    assert.deepEqual(fire(''), {});
  }
  assert.equal(inspect(), 2);
  // A tracked setting must never give other checkouts a personal opt-in.
  const local = '.ask/local/codex-metrics.json';
  execFileSync('git', ['add', '-f', '--', local], { cwd: root });
  assert.equal(run('status').configured, false);
  run('enable', false);
  execFileSync('git', ['rm', '--cached', '-q', '--', local], { cwd: root });
  assert.equal(run('status').configured, true);
  assert.equal(run('disable').configured, false);
  assert.deepEqual(read(hooks), custom);
  assert.equal(read(config).enabled, true);
  run('enable');
  writeFileSync(config, '{broken');
  assert.equal(run('disable').registered_hooks, 0);
  assert.equal(readFileSync(config, 'utf8'), '{broken');
  assert.deepEqual(read(hooks), custom);
  writeFileSync(config, JSON.stringify({ schema_version: '1.0.0', enabled: true }));
  writeFileSync(hooks, '{broken');
  run('enable', false);
  assert.equal(readFileSync(hooks, 'utf8'), '{broken');
  rmSync(hooks);
  symlinkSync(config, hooks);
  run('enable', false);
  assert.equal(read(config).enabled, true);
  rmSync(hooks);
  writeFileSync(collector, '// modified locally');
  run('enable', false);
  assert.ok(!existsSync(hooks));
});
