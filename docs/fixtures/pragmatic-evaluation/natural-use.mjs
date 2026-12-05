// Standalone Practical Eval configuration example for a source checkout.
// Writes only a fresh, private config directory. No installation, model or approval.
import assert from 'node:assert/strict';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { canonicalDigest, readJsonFileStrict, readStableBytes } from '../../../scripts/content-addressed-store.mjs';
import { inventoryUserTree } from '../../../scripts/ask-user-comparison-prepare.mjs';
import { SETUP_INSTALLERS } from '../../../scripts/ask-setup-apply-state.mjs';
import { extractManagedBlock, hashText } from '../../../scripts/installer-lifecycle.mjs';
import { listEvaluationTasks } from '../../../scripts/evaluation-task-catalog.mjs';
import { readEvaluationInventory, evaluationDigest, assertEvaluationSeparation } from '../../../scripts/evaluation-task-inputs.mjs';
import { createCodexPracticalCommand } from '../../../scripts/practical-codex-adapter.mjs';

const pin = path => ({ path, digest: evaluationDigest(readStableBytes(path)) });
const identity = files => canonicalDigest(files.map(({ target, digest }) => ({ target, digest })));

function daily(directory, out) {
  const root = realpathSync(directory);
  assertEvaluationSeparation(root, out);
  const inventory = inventoryUserTree(root);
  const paths = new Set(['AGENTS.md']);
  const selections = [SETUP_INSTALLERS.kernel, SETUP_INSTALLERS.codex].map(({ state, installer }) => {
    const installed = readJsonFileStrict(join(root, state));
    assert.equal(installed.installer, installer);
    assert.equal(installed.install_status, 'installed');
    assert.equal(installed.previous_successful_state, null, 'use clean first installs only');
    assert.ok([...Object.values(installed.rollback.files), ...Object.values(installed.rollback.blocks)]
      .every(f => f.content === null), 'do not copy an installation with previous project content');
    paths.add(state);
    for (const [path, file] of Object.entries(installed.managed_files)) {
      assert.equal(inventory[path]?.digest, 'sha256:' + file.sha256, 'managed file drift: ' + path);
      paths.add(path);
    }
    return installed;
  });
  const [kernel, adapter] = selections;
  const agents = readStableBytes(join(root, 'AGENTS.md')).toString('utf8').trimEnd();
  assert.ok(extractManagedBlock(agents)?.content === agents, 'use a project without custom instructions');
  assert.equal(hashText(agents), kernel.managed_blocks['AGENTS.md#agent-spectrum-kernel'].sha256);
  assert.equal(adapter.selected_profile, 'daily');
  assert.equal(adapter.selection_mode, 'projection_pack');
  assert.equal(adapter.selected_projection_pack, 'daily_delivery');
  assert.ok(adapter.selected_skills.includes('skill-router'));
  assert.deepEqual([...kernel.selected_skills].sort(), [...adapter.selected_skills].sort());
  assert.deepEqual(Object.keys(inventory).sort(), [...paths].sort(), 'use an empty project with only the daily installation');
  return [...paths].sort().map(target => ({ target, source: join(root, target), digest: inventory[target].digest }));
}

export function prepareNaturalUseExample([before, after, output, executable, cli_version, model, reasoning], evidenceKind) {
  assert.ok(reasoning, 'Expected BEFORE_DAILY AFTER_DAILY NEW_CONFIG_DIR ABSOLUTE_CODEX CLI_VERSION MODEL REASONING');
  const out = resolve(output);
  assertEvaluationSeparation(realpathSync(before), realpathSync(after));
  const previous = daily(before, out), current = daily(after, out);
  assert.notEqual(identity(previous.filter(f => !f.target.endsWith('install-state.json'))),
    identity(current.filter(f => !f.target.endsWith('install-state.json'))), 'expected distinct instruction revisions');
  // Reuse only the application. This is a new local case, with no catalog score.
  const [task] = listEvaluationTasks({ id: 'ASK-023' });
  assert.equal(task.input.version, 'task-revision-2');
  const input = readEvaluationInventory(task);
  const prefix = input.workingDirectory + '/';
  const files = input.files.filter(f => f.path.startsWith(prefix))
    .map(f => ({ target: f.path.slice(prefix.length), source: join(input.root, f.path), digest: f.digest }));
  assert.ok(files.some(f => f.target === 'src/event-lookup.mjs'));
  const natural = 'Speed up event lookup for the operations timeline without changing its results. Only edit src/event-lookup.mjs. Keep everything local.\n';
  const explicit = natural + 'Measure the bottleneck, compare two improvements separately and together, and report sparse and dense timings and equivalence checks.\n';
  mkdirSync(out, { mode: 0o700 });
  const requests = [natural, explicit].map((text, i) => {
    const source = join(out, 'request-' + i + '.md');
    writeFileSync(source, text, { flag: 'wx', mode: 0o600 });
    return { source, target: 'task.md', digest: evaluationDigest(text) };
  });
  const command = createCodexPracticalCommand({
    settingsPath: join(out, 'codex.json'), evidenceKind,
    options: { executable, model, reasoning, task_file: 'task.md', timeout_ms: 900000 },
  });
  const settings = { cases: { lookup: { files } }, conditions: {} };
  const conditions = Object.entries({ A: [], B: previous, C: current, D: current }).map(([id, assets]) => {
    const request = requests[id === 'D' ? 1 : 0];
    settings.conditions[id] = { files: [...assets, request], command, command_role: 'task' };
    return { id, context: { cli_version, model, reasoning, platform: process.platform, global_context_ref: null,
      environment_ref: identity(assets), task_prompt: { target: request.target, digest: request.digest } } };
  });
  const settingsPath = join(out, 'settings.json');
  writeFileSync(settingsPath, JSON.stringify(settings), { flag: 'wx', mode: 0o600 });
  const worker = resolve(import.meta.dirname, '../../../scripts/practical-evaluation-worker.mjs');
  const settingsPin = pin(settingsPath);
  const argv = [process.execPath, worker, settingsPath, settingsPin.digest];
  const runtime = { commands: { trial: { argv: [...argv, 'execute'], inspect_argv: [...argv, 'inspect'],
    pins: [settingsPin, pin(worker), ...command.pins], model_calls: true } } };
  const plan = {
    kind: 'practical_evaluation_plan_v1', id: 'lookup-requests', evidence_kind: evidenceKind,
    goal: 'Compare natural requests in A/B/C. D changes the prompt and is a separate illustration of explicit control.',
    runtime_digest: canonicalDigest(runtime), conditions, repetitions: 1,
    cases: [{ id: 'lookup', task_ref: 'local-lookup', input_ref: identity(files), public_input_digest: identity(files),
      success_criteria_ref: 'Only src/event-lookup.mjs changed. Check npm test, npm run measure and lookup-contract.md. Keep inconclusive measurements unknown.' }],
    recovery: { max_extra_trials: 0, max_retries_per_row: 0, allow_exclusion: true, allow_reference: true, required_dimensions: ['execution', 'duration'] },
    global_context: { ask_presence: 'unknown', change_status: 'unknown' },
  };
  writeFileSync(join(out, 'config.json'), JSON.stringify({ plan, runtime }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  prepareNaturalUseExample(process.argv.slice(2), 'observed');
}
